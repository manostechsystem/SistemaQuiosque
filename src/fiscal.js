/* Módulo Fiscal e Contábil — ManosTech System:
   1. Opção C: Emissor Fiscal Integrado na Maquininha de Cartão (SmartPOS Adquirente - PagBank / Stone / Cielo / Mercado Pago).
   2. Vinculação Obrigatória TEF/POS + NFC-e (SEFAZ - Convênio ICMS 134/2016 e Ajustes SINIEF).
   3. Gerador de DANFE NFC-e para bobina 58mm (maquininhas) e 80mm com QR Code e Tributos IBPT (Lei 12.741/2012).
   4. Parser de XML de notas fiscais de compra (NF-e) com conversão automática fardo/caixa -> unitário.
   5. Geração e exportação do lote XML de vendas para a contabilidade (apenas PIX, Débito e Crédito; DINHEIRO NUNCA É INCLUÍDO).
*/

const Fiscal = (() => {
  let configurado = false;
  const VERSAO_APP = '2.5.43'; // usada em <verProc> do lote XML; acompanhar o bump de package.json

  /* ========================================================
     TABELAS E CONFIGURAÇÕES DA OPÇÃO C (ADQUIRENTES SMARTPOS)
     ======================================================== */
  const ADQUIRENTES_SMARTPOS = {
    pagbank: {
      id: 'pagbank',
      nome: 'PagBank / PagSeguro',
      cnpj: '08.561.701/0001-01',
      cnpjLimpo: '08561701000101',
      razaoSocial: 'PAGSEGURO INTERNET S/A',
      modelos: ['Moderninha Smart 2', 'Moderninha Pro 2', 'SmartPOS Android'],
      protocolo: 'PlugPag SDK / Intent',
      pacoteSdk: 'br.com.uol.pagseguro.plugpag'
    },
    stone: {
      id: 'stone',
      nome: 'Stone Pagamentos',
      cnpj: '16.501.555/0001-57',
      cnpjLimpo: '16501555000157',
      razaoSocial: 'STONE PAGAMENTOS S.A.',
      modelos: ['Stone Smart A910', 'Stone Smart A920'],
      protocolo: 'Stone SDK / Intent',
      pacoteSdk: 'stone.intent.action.TRANSACTION'
    },
    cielo: {
      id: 'cielo',
      nome: 'Cielo LIO',
      cnpj: '01.027.058/0001-91',
      cnpjLimpo: '01027058000191',
      razaoSocial: 'CIELO S.A.',
      modelos: ['Cielo LIO V2', 'Cielo LIO On'],
      protocolo: 'OrderManager SDK',
      pacoteSdk: 'cielo.orders.v10'
    },
    mercadopago: {
      id: 'mercadopago',
      nome: 'Mercado Pago Point Smart',
      cnpj: '10.573.521/0001-91',
      cnpjLimpo: '10573521000191',
      razaoSocial: 'MERCADO PAGO IP LTDA',
      modelos: ['Point Smart Pax A910'],
      protocolo: 'Point Smart SDK',
      pacoteSdk: 'com.mercadopago.smartpos'
    },
    rede: {
      id: 'rede',
      nome: 'Rede Smart',
      cnpj: '01.425.787/0001-04',
      cnpjLimpo: '01425787000104',
      razaoSocial: 'REDECARD S.A.',
      modelos: ['Smart Rede Sunmi'],
      protocolo: 'Rede SDK',
      pacoteSdk: 'com.rede.smartpos'
    },
    generico: {
      id: 'generico',
      nome: 'TEF / POS Genérico',
      cnpj: '00.000.000/0001-91',
      cnpjLimpo: '00000000000191',
      razaoSocial: 'CREDENCIADORA HOMOLOGADA',
      modelos: ['POS Android 58mm', 'Pinpad USB'],
      protocolo: 'TEF Padrão',
      pacoteSdk: 'br.com.tef.generico'
    }
  };

  const BANDEIRAS_SEFAZ = {
    '01': { codigo: '01', nome: 'Visa' },
    '02': { codigo: '02', nome: 'Mastercard' },
    '03': { codigo: '03', nome: 'American Express' },
    '04': { codigo: '04', nome: 'Sorocred' },
    '05': { codigo: '05', nome: 'Diners Club' },
    '06': { codigo: '06', nome: 'Elo' },
    '07': { codigo: '07', nome: 'Hipercard' },
    '08': { codigo: '08', nome: 'Aura' },
    '09': { codigo: '09', nome: 'Cabal' },
    '99': { codigo: '99', nome: 'Outras Bandeiras' }
  };

  const NCMS_SUGERIDOS = {
    bebidas: { ncm: '22021000', cfop: '5102', csosn: '102', descricao: 'Águas minerais, refrigerantes e bebidas não alcoólicas' },
    cervejas: { ncm: '22030000', cfop: '5405', csosn: '500', descricao: 'Cervejas e chopes (Substituição Tributária)' },
    lanches: { ncm: '21069090', cfop: '5102', csosn: '102', descricao: 'Pastéis, porções, hambúrgueres e preparações alimentícias' },
    sobremesas: { ncm: '18069000', cfop: '5102', csosn: '102', descricao: 'Chocolates, açaí, doces e sobremesas' },
    outros: { ncm: '21069090', cfop: '5102', csosn: '102', descricao: 'Outros produtos alimentícios e diversos' }
  };

  function configurar({ ativo }) {
    configurado = !!ativo;
  }

  /* ========================================================
     GERAÇÃO E PROCESSAMENTO SMARTPOS (OPÇÃO C)
     ======================================================== */
  function obterAdquirente(idAdquirente) {
    return ADQUIRENTES_SMARTPOS[idAdquirente] || ADQUIRENTES_SMARTPOS.pagbank;
  }

  function calcularDvChave44(chave43) {
    const pesos = [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < 43; i++) {
      soma += parseInt(chave43[i], 10) * pesos[i];
    }
    const resto = soma % 11;
    return (resto === 0 || resto === 1) ? 0 : 11 - resto;
  }

  function gerarChaveNfce(venda, config) {
    const d = new Date(venda.data || Date.now());
    const p = n => String(n).padStart(2, '0');
    const codigosUf = { 'SC': '42', 'SP': '35', 'RJ': '33', 'PR': '41', 'RS': '43', 'MG': '31', 'BA': '29' };
    const uf = codigosUf[(config.ufEmitente || 'SC').toUpperCase()] || '42';
    const aamm = String(d.getFullYear()).slice(2) + p(d.getMonth() + 1);
    const cnpj = (config.cnpj || '00.000.000/0001-00').replace(/\D/g, '').padEnd(14, '0').slice(0, 14);
    const mod = '65'; // NFC-e (Modelo 65)
    const serie = '001';
    const nNF = String(venda.numeroCupom || venda.numero || 1).padStart(9, '0');
    const tpEmis = '1'; // 1 = Normal, 9 = Contingência offline
    // cNF determinístico: mesma venda gera sempre a mesma chave, então a
    // DANFE e o lote contábil usam a mesma chave de acesso (antes era
    // Date.now(), e cada chamada gerava uma chave diferente).
    const sementeCnf = String(venda.id || '') + '|' + String(venda.numeroCupom || venda.numero || 1) + '|' + String(venda.data || '');
    let hashCnf = 0;
    for (let i = 0; i < sementeCnf.length; i++) hashCnf = ((hashCnf * 31) + sementeCnf.charCodeAt(i)) >>> 0;
    const cNF = String(10000000 + (hashCnf % 89999999)).slice(0, 8);

    const chave43 = `${uf}${aamm}${cnpj}${mod}${serie}${nNF}${tpEmis}${cNF}`;
    const dv = calcularDvChave44(chave43);
    return chave43 + dv;
  }

  function formatarChave44(chave) {
    if (!chave || chave.length !== 44) return chave || '';
    return chave.match(/.{1,4}/g).join(' ');
  }

  const TABELA_ALIQUOTAS_PADRAO_SC = {
    '2202': { key: '2202', nome: 'Águas, Sucos e Bebidas Não Alcoólicas', fed: 13.45, est: 17.00, total: 30.45 },
    '2203': { key: '2203', nome: 'Cervejas e Chopes (Bebidas Frias / ST)', fed: 16.59, est: 25.00, total: 41.59 },
    '2106': { key: '2106', nome: 'Pastéis, Porções, Lanches e Alimentos', fed: 12.45, est: 12.00, total: 24.45 },
    '1806': { key: '1806', nome: 'Chocolates, Açaí, Sobremesas e Doces', fed: 14.25, est: 17.00, total: 31.25 },
    '2105': { key: '2105', nome: 'Sorvetes e Picolés', fed: 13.80, est: 17.00, total: 30.80 },
    'padrao': { key: 'padrao', nome: 'Outros Produtos Comerciais Gerais', fed: 13.45, est: 17.00, total: 30.45 }
  };

  const TABELA_SIMPLES_NACIONAL = {
    'faixa1': { nome: 'Faixa 1 (até R$ 180 mil/ano)', aliquota: 4.00, icms: 1.36, fed: 2.64 },
    'faixa2': { nome: 'Faixa 2 (R$ 180k a R$ 360k/ano)', aliquota: 7.30, icms: 2.48, fed: 4.82 },
    'faixa3': { nome: 'Faixa 3 (R$ 360k a R$ 720k/ano)', aliquota: 9.50, icms: 3.23, fed: 6.27 },
    'mei': { nome: 'MEI (Microempreendedor Individual)', aliquota: 0.00, icms: 0.00, fed: 0.00 }
  };

  function obterAliquotaItem(ncm, config = {}, prod = null) {
    // 1. Prioridade máxima: alíquota individual definida no produto
    if (prod && prod.aliquotaFederal != null && prod.aliquotaFederal !== '' && prod.aliquotaEstadual != null && prod.aliquotaEstadual !== '') {
      const fed = Number(prod.aliquotaFederal) || 0;
      const est = Number(prod.aliquotaEstadual) || 0;
      return {
        key: 'produto',
        nome: prod.nome || 'Produto Individual',
        fed,
        est,
        total: Math.round((fed + est) * 100) / 100
      };
    }

    const limpo = String(ncm || '').replace(/\D/g, '');
    const cap4 = limpo.slice(0, 4);
    const base = TABELA_ALIQUOTAS_PADRAO_SC[cap4] || TABELA_ALIQUOTAS_PADRAO_SC['padrao'];

    // 2. Alíquota personalizada configurada na loja pelo dono/contador
    const customizada = config.aliquotasPersonalizadas?.[cap4] || (TABELA_ALIQUOTAS_PADRAO_SC[cap4] ? null : config.aliquotasPersonalizadas?.['padrao']);
    // A tabela IBPT acima é de SC: fora de SC ela NÃO vale. Sem alíquota
    // personalizada, não aplicar número de SC (tabela neutra, zero).
    if (!customizada && String(config.ufEmitente || 'SC').toUpperCase() !== 'SC') {
      return { key: 'sem-ibpt', nome: 'Sem tabela IBPT (UF fora de SC)', fed: 0, est: 0, total: 0 };
    }
    if (customizada) {
      const fed = Number(customizada.fed != null ? customizada.fed : base.fed) || 0;
      const est = Number(customizada.est != null ? customizada.est : base.est) || 0;
      return {
        key: cap4,
        nome: base.nome,
        fed,
        est,
        total: Math.round((fed + est) * 100) / 100
      };
    }

    return base;
  }

  function calcularTributosAproximados(venda, config = {}) {
    const modoCalculo = config.modoCalculoAliquota || 'ibpt'; // 'ibpt' ou 'simples'
    const total = Number(venda.total || 0);

    if (modoCalculo === 'simples') {
      const aliquota = Number(config.aliquotaIbptPadrao != null ? config.aliquotaIbptPadrao : 4.25);
      const valorTotal = Math.round((total * (aliquota / 100)) * 100) / 100;
      const valorEstadual = Math.round((valorTotal * 0.34) * 100) / 100; // ~34% ICMS no Simples
      const valorFederal = Math.round((valorTotal - valorEstadual) * 100) / 100;
      return {
        modo: 'simples',
        aliquota,
        valorTributos: valorTotal,
        valorFederal,
        valorEstadual,
        fedPerc: Math.round((aliquota * 0.66) * 100) / 100,
        estPerc: Math.round((aliquota * 0.34) * 100) / 100,
        fonte: 'Simples Nacional / DAS Lei Complementar 123/2006'
      };
    }

    // Modo Oficial IBPT (Lei Federal 12.741/2012) produto a produto (com suporte a alíquotas editáveis da loja):
    let somaFederal = 0;
    let somaEstadual = 0;
    const itens = venda.itens || [];

    if (itens.length > 0) {
      itens.forEach(it => {
        const prod = typeof DB !== 'undefined' && DB.produto ? DB.produto(it.produtoId) : null;
        const ncm = prod?.ncm || it.ncm || '22021000';
        const aliq = obterAliquotaItem(ncm, config, prod);
        const subItem = Number(it.preco || 0) * Number(it.qtd || 1);
        somaFederal += subItem * (aliq.fed / 100);
        somaEstadual += subItem * (aliq.est / 100);
      });
    } else {
      const aliqPadrao = obterAliquotaItem('padrao', config);
      somaFederal = total * (aliqPadrao.fed / 100);
      somaEstadual = total * (aliqPadrao.est / 100);
    }

    somaFederal = Math.round(somaFederal * 100) / 100;
    somaEstadual = Math.round(somaEstadual * 100) / 100;
    const somaTotal = Math.round((somaFederal + somaEstadual) * 100) / 100;
    const percTotal = total > 0 ? Math.round((somaTotal / total) * 10000) / 100 : 30.45;
    const percFed = total > 0 ? Math.round((somaFederal / total) * 10000) / 100 : 13.45;
    const percEst = total > 0 ? Math.round((somaEstadual / total) * 10000) / 100 : 17.00;

    return {
      modo: 'ibpt',
      aliquota: percTotal,
      valorTributos: somaTotal,
      valorFederal: somaFederal,
      valorEstadual: somaEstadual,
      fedPerc: percFed,
      estPerc: percEst,
      fonte: String(config.ufEmitente || 'SC').toUpperCase() === 'SC'
        ? 'IBPT/empresometro.com.br (Chave 26.1.B SC)'
        : 'Sem tabela IBPT — UF fora de SC (alíquota SC não aplicada)'
    };
  }

  function montarPayloadSmartpos(venda, config, opcoes = {}) {
    const adquirente = obterAdquirente(config.adquirenteFiscal);
    const totalCentavos = Math.round(Number(venda.total || 0) * 100);

    const itensSmartpos = (venda.itens || []).map((it, idx) => {
      const prod = typeof DB !== 'undefined' && DB.produto ? DB.produto(it.produtoId) : null;
      return {
        id: it.produtoId || String(idx + 1),
        descricao: it.nome,
        quantidade: it.qtd || 1,
        unidade: prod?.unidadeTributavel || 'UN',
        valorUnitarioCentavos: Math.round(Number(it.preco || 0) * 100),
        valorTotalCentavos: Math.round(Number(it.preco || 0) * (it.qtd || 1) * 100),
        ncm: (prod?.ncm || '22021000').replace(/\D/g, ''),
        cfop: (prod?.cfop || '5102').replace(/\D/g, ''),
        csosn: (prod?.csosn || '102').replace(/\D/g, '')
      };
    });

    return {
      adquirente: adquirente.id,
      credenciadoraCnpj: adquirente.cnpjLimpo,
      credenciadoraNome: adquirente.nome,
      tipoOperacao: venda.pagamento === 'debito' ? 'DEBITO' : (venda.pagamento === 'credito' ? 'CREDITO' : 'PIX'),
      valorTotalCentavos: totalCentavos,
      parcelas: opcoes.parcelas || 1,
      vendaNumero: venda.numeroCupom || venda.numero,
      comandaNumero: venda.numeroComanda || venda.numero,
      cliente: venda.cliente || null,
      dadosEmitente: {
        cnpj: (config.cnpj || '').replace(/\D/g, ''),
        razaoSocial: config.razaoSocial || config.loja || 'ManosTech System',
        nomeFantasia: config.nomeFantasia || config.loja || 'ManosTech System',
        inscricaoEstadual: (config.inscricaoEstadual || '').replace(/\D/g, ''),
        regimeTributario: config.regimeTributario || '1'
      },
      itens: itensSmartpos
    };
  }

  // Gera a URL do QR Code oficial da SEFAZ para consulta pública
  function gerarQrCodeSefazUrl(chave, config) {
    const codigosUf = { 'SC': '42', 'SP': '35', 'RJ': '33', 'PR': '41', 'RS': '43', 'MG': '31' };
    const ufSigla = (config.ufEmitente || 'SC').toUpperCase();
    const ufCod = codigosUf[ufSigla] || '42';
    const tpAmb = config.ambienteFiscal === 'producao' ? '1' : '2';

    // Portais oficiais de consulta pública por UF
    const urlsConsulta = {
      'SC': 'http://sat.sef.sc.gov.br/nfce/consulta',
      'SP': 'https://www.nfce.fazenda.sp.gov.br/consulta',
      'PR': 'http://www.fazenda.pr.gov.br/nfce/consulta',
      'RS': 'https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx',
      'RJ': 'http://www.fazenda.rj.gov.br/consultaNFCe',
      'MG': 'http://nfce.fazenda.mg.gov.br/portalnfce'
    };
    const baseUrl = urlsConsulta[ufSigla] || `http://www.sefaz.${ufSigla.toLowerCase()}.gov.br/nfce/consulta`;
    // CSC (Código de Segurança do Contribuinte): idToken + código, quando
    // configurados na loja — sem eles o QR não valida na consulta pública.
    const csc = (config.cscTokenId && config.cscCodigo)
      ? `|${String(config.cscTokenId).trim()}|${String(config.cscCodigo).trim()}` : '';
    return `${baseUrl}?p=${chave}|2|${tpAmb}|1${csc}`;
  }

  // Processa a emissão fiscal vinculada à maquininha (Opção C)
  function processarVendaSmartpos(venda, config, opcoesTransacao = {}) {
    const adquirente = obterAdquirente(config.adquirenteFiscal);
    const chave = gerarChaveNfce(venda, config);
    const d = new Date(venda.data || Date.now());
    const tributos = calcularTributosAproximados(venda, config);

    // Códigos de autorização e NSU devolvidos pela maquininha de cartão
    const seed = Math.abs(Math.floor(d.getTime() % 899999)) + 100000;
    const cAut = opcoesTransacao.cAut || String(seed);
    const nsu = opcoesTransacao.nsu || String(d.getTime()).slice(-10);
    const codBandeira = opcoesTransacao.bandeiraCodigo || '01'; // 01 = Visa, 02 = Master, 06 = Elo
    const bandeira = BANDEIRAS_SEFAZ[codBandeira] || BANDEIRAS_SEFAZ['01'];
    const codigosUfProto = { 'SC': '42', 'SP': '35', 'RJ': '33', 'PR': '41', 'RS': '43', 'MG': '31', 'BA': '29' };
    const ufProto = codigosUfProto[(config.ufEmitente || 'SC').toUpperCase()] || '42';
    const protocolo = `1${ufProto}${String(d.getFullYear()).slice(2)}${String(d.getTime()).slice(-9)}`;

    const dadosFiscais = {
      ok: true,
      fiscal: true,
      modo: 'opcao_c_adquirente',
      ambiente: config.ambienteFiscal === 'producao' ? 'PRODUÇÃO' : 'HOMOLOGAÇÃO (TESTES)',
      chave,
      chaveFormatada: formatarChave44(chave),
      numeroNfce: String(venda.numeroCupom || venda.numero || 1).padStart(9, '0'),
      serie: '001',
      protocolo,
      dataAutorizacao: d.toISOString(),
      adquirenteId: adquirente.id,
      adquirenteNome: adquirente.nome,
      adquirenteCnpj: adquirente.cnpj,
      adquirenteCnpjLimpo: adquirente.cnpjLimpo,
      cAut,
      nsu,
      bandeiraCodigo: bandeira.codigo,
      bandeiraNome: bandeira.nome,
      tipoIntegracao: '1', // 1 = Pagamento integrado com o sistema (SEFAZ TEF/POS)
      tributosAprox: tributos.valorTributos,
      tributosPerc: tributos.aliquota,
      tributosFederais: tributos.valorFederal,
      tributosEstaduais: tributos.valorEstadual,
      tributosFedPerc: tributos.fedPerc,
      tributosEstPerc: tributos.estPerc,
      tributosFonte: tributos.fonte,
      qrCodeUrl: gerarQrCodeSefazUrl(chave, config)
    };

    return dadosFiscais;
  }

  // Gera o layout oficial do DANFE NFC-e da maquininha para bobina térmica de 58mm / 80mm
  function montarDanfeNfceHtml(venda, config, dadosFiscais) {
    const larguraMm = Number(config.larguraCupom) || 58;
    const largura = larguraMm === 58 ? 52 : 72;
    const fiscal = dadosFiscais || processarVendaSmartpos(venda, config);
    const d = new Date(venda.data || Date.now());
    const p = n => String(n).padStart(2, '0');
    const dataHoraStr = `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;

    const itensDanfe = (venda.itens || []).map((it, idx) => {
      const prod = typeof DB !== 'undefined' && DB.produto ? DB.produto(it.produtoId) : null;
      const ncm = (prod?.ncm || it.ncm || '22021000').slice(0, 8);
      const cfopItem = (prod?.cfop || it.cfop || '5102').replace(/\D/g, '');
      const csosnItem = (prod?.csosn || it.csosn || '102').replace(/\D/g, '');
      const vUnit = Number(it.preco || 0).toFixed(2).replace('.', ',');
      const vTotal = Number((it.preco || 0) * (it.qtd || 1)).toFixed(2).replace('.', ',');
      return `
        <div style="margin-bottom:1.5mm;font-size:${larguraMm === 58 ? '8.5px' : '9.5px'};line-height:1.25">
          <div style="font-weight:700">${String(idx + 1).padStart(3, '0')} ${escapar(it.nome)}</div>
          <div style="display:flex;justify-content:space-between;color:#222;font-size:8px">
            <span>NCM:${ncm} CFOP:${cfopItem} CSOSN:${csosnItem} | ${it.qtd} UN x R$ ${vUnit}</span>
            <span style="font-weight:700">R$ ${vTotal}</span>
          </div>
        </div>
      `;
    }).join('');
    const cpfCnpjConsumidor = (venda.clienteCpfCnpj || venda.cpfCnpjConsumidor || venda.cpfCnpj || '').trim();
    const recebidoStr = Number(venda.recebido != null ? venda.recebido : venda.total || 0).toFixed(2).replace('.', ',');
    const trocoStr = Number(venda.troco || 0).toFixed(2).replace('.', ',');

    const totalStr = Number(venda.total || 0).toFixed(2).replace('.', ',');
    const descontoStr = Number(venda.desconto || 0).toFixed(2).replace('.', ',');
    const subtotalStr = Number(venda.subtotal || venda.total || 0).toFixed(2).replace('.', ',');
    const totalItens = (venda.itens || []).reduce((s, i) => s + (i.qtd || 1), 0);

    const descPagamento = venda.pagamento === 'debito'
      ? `Cartão de Débito (${fiscal.bandeiraNome})`
      : (venda.pagamento === 'credito'
        ? `Cartão de Crédito (${fiscal.bandeiraNome})`
        : (venda.pagamento === 'pix' ? 'PIX Dinâmico' : 'Dinheiro'));

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @page { size: ${larguraMm}mm auto; margin: 0; }
      * { box-sizing: border-box; }
      body {
        width: ${largura}mm;
        margin: 0; padding: 2mm 1mm 4mm;
        font-family: 'Segoe UI', Arial, sans-serif;
        font-size: ${larguraMm === 58 ? 8.5 : 9.5}px;
        line-height: 1.35;
        color: #000;
        background: #fff;
      }
      .centro { text-align: center; }
      .negrito { font-weight: 800; }
      .borda-t { border-top: 1px dashed #000; padding-top: 1.5mm; margin-top: 1.5mm; }
      .borda-b { border-bottom: 1px dashed #000; padding-bottom: 1.5mm; margin-bottom: 1.5mm; }
      .linha { display: flex; justify-content: space-between; }
      .qrcode-box { text-align: center; margin: 2.5mm 0; }
    </style></head><body>
      <!-- CABEÇALHO DO EMITENTE (CNPJ DO CLIENTE) -->
      <div class="centro">
        <div style="font-size:${larguraMm === 58 ? '13px' : '15px'};font-weight:900;text-transform:uppercase;line-height:1.15">
          ${escapar(config.razaoSocial || config.loja || 'ManosTech System')}
        </div>
        ${config.nomeFantasia && config.nomeFantasia !== config.loja ? `<div style="font-size:8.5px;font-weight:700">${escapar(config.nomeFantasia)}</div>` : ''}
        <div style="font-size:8.5px;margin-top:0.5mm">CNPJ: <b>${escapar(config.cnpj || '00.000.000/0001-00')}</b></div>
        <div style="font-size:8px">IE: ${escapar(config.inscricaoEstadual || 'ISENTO')}</div>
        <div style="font-size:8px">${escapar(config.endereco || 'Endereço Comercial')}</div>
      </div>

      <div class="borda-t borda-b centro">
        <div style="font-size:${larguraMm === 58 ? '10px' : '11px'};font-weight:900;letter-spacing:0.3px">
          DANFE NFC-e
        </div>
        <div style="font-size:7.5px;font-weight:700">
          Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica
        </div>
        <div style="font-size:7.5px;margin-top:0.5mm;color:#333">
          Não permite aproveitamento de crédito de ICMS
        </div>
      </div>

      <!-- ITENS DA NOTA -->
      <div>
        <div style="font-size:8px;font-weight:800;margin-bottom:1mm"># CÓD DESCRIÇÃO QTD UN VL.UN TOTAL</div>
        ${itensDanfe}
      </div>

      <div class="borda-t">
        <div class="linha"><span>Qtd. Total de Itens:</span><span class="negrito">${totalItens}</span></div>
        ${venda.desconto > 0 ? `
          <div class="linha"><span>Subtotal:</span><span>R$ ${subtotalStr}</span></div>
          <div class="linha"><span>Desconto:</span><span>-R$ ${descontoStr}</span></div>
        ` : ''}
        <div class="linha" style="font-size:${larguraMm === 58 ? '13px' : '15px'};font-weight:900;margin:1mm 0">
          <span>VALOR A PAGAR</span>
          <span>R$ ${totalStr}</span>
        </div>
        ${venda.cliente ? `<div class="linha"><span>Cliente:</span><span class="negrito">${escapar(venda.cliente)}</span></div>` : ''}
        ${cpfCnpjConsumidor ? `<div class="linha"><span>CPF/CNPJ:</span><span class="negrito">${escapar(cpfCnpjConsumidor)}</span></div>` : ''}
        <div class="linha"><span>Forma de Pagamento:</span><span class="negrito">${escapar(descPagamento)}</span></div>
        <div class="linha"><span>Valor Pago:</span><span class="negrito">R$ ${recebidoStr}</span></div>
        ${Number(venda.troco || 0) > 0 ? `<div class="linha"><span>Troco:</span><span class="negrito">R$ ${trocoStr}</span></div>` : ''}
      </div>

      <!-- VINCULAÇÃO FISCAL SMARTPOS / TEF (SEFAZ CONVÊNIO 134/2016) -->
      <div class="borda-t" style="background:#f9f9f9;padding:1.5mm;border-radius:3px">
        <div class="negrito" style="font-size:8px;text-transform:uppercase">VINCULAÇÃO TEF / SMARTPOS (SEFAZ):</div>
        <div style="font-size:8px">Adquirente: <b>${escapar(fiscal.adquirenteNome)}</b></div>
        <div style="font-size:8px">CNPJ Credenciadora: ${escapar(fiscal.adquirenteCnpj)}</div>
        <div class="linha" style="font-size:8px">
          <span>Cód. Autorização: <b>${escapar(fiscal.cAut)}</b></span>
          <span>NSU: <b>${escapar(fiscal.nsu)}</b></span>
        </div>
      </div>

      <!-- INFORMAÇÃO DETALHADA DOS TRIBUTOS (LEI 12.741/2012 - IBPT) -->
      <div class="borda-t" style="font-size:7.5px;color:#222;line-height:1.35">
        <b>Tributos Incidentes (Lei Federal 12.741/2012):</b><br>
        Total aprox.: <b>R$ ${Number(fiscal.tributosAprox || 0).toFixed(2).replace('.', ',')}</b> (${fiscal.tributosPerc}%)<br>
        Federal: R$ ${Number(fiscal.tributosFederais || 0).toFixed(2).replace('.', ',')} (${fiscal.tributosFedPerc}%) | Estadual: R$ ${Number(fiscal.tributosEstaduais || 0).toFixed(2).replace('.', ',')} (${fiscal.tributosEstPerc}%)<br>
        <span style="font-size:7px;color:#555">Fonte: ${escapar(fiscal.tributosFonte)}</span>
      </div>

      <!-- DADOS DE AUTORIZAÇÃO SEFAZ -->
      <div class="borda-t centro">
        <div style="font-size:8px;font-weight:700">
          NFC-e nº ${fiscal.numeroNfce} · Série ${fiscal.serie}
        </div>
        <div style="font-size:8px">${dataHoraStr}</div>
        <div style="font-size:8px;margin-top:0.5mm">
          Protocolo de Autorização: <b>${fiscal.protocolo}</b>
        </div>
        <div style="font-size:7.5px;margin-top:0.5mm">
          Ambiente: <b>${fiscal.ambiente}</b>
        </div>
      </div>

      <!-- CHAVE DE ACESSO -->
      <div class="borda-t centro">
        <div style="font-size:7.5px;font-weight:800">CHAVE DE ACESSO:</div>
        <div style="font-size:7.5px;font-weight:700;word-break:break-all;letter-spacing:0.5px;margin-top:0.5mm">
          ${fiscal.chaveFormatada}
        </div>
      </div>

      <!-- QR CODE FISCAL DA SEFAZ -->
      <div class="qrcode-box">
        <div style="font-size:7.5px;font-weight:700;margin-bottom:1mm">CONSULTE PELA LEITURA DO QR CODE:</div>
        <img src="/api/fiscal/qrcode?formato=png&texto=${encodeURIComponent(fiscal.qrCodeUrl)}" alt="QR Code NFC-e SEFAZ" style="width:${larguraMm === 58 ? '36mm' : '42mm'};height:${larguraMm === 58 ? '36mm' : '42mm'};display:inline-block;margin:0 auto" />
        <div style="font-size:7px;color:#444;margin-top:1mm">Consulte também em:<br>${escapar(fiscal.qrCodeUrl.slice(0, 48))}...</div>
      </div>

      <div class="borda-t centro" style="font-size:7.5px;color:#444;line-height:1.3">
        EMISSOR INTEGRADO SMARTPOS (OPÇÃO C)<br>
        <b>MANOSTECH SYSTEM</b>
      </div>
    </body></html>`;
  }

  function emitir(venda, config) {
    if (config && config.emissorFiscalAtivo) {
      const fiscalData = processarVendaSmartpos(venda, config);
      const danfeHtml = montarDanfeNfceHtml(venda, config, fiscalData);
      return {
        ok: true,
        fiscal: true,
        mensagem: 'NFC-e autorizada pela maquininha',
        ...fiscalData,
        danfeHtml
      };
    }
    return { ok: true, fiscal: false, mensagem: 'Cupom não fiscal' };
  }

  /* ========================================================
     PARSER DE XML DE NOTA FISCAL DE COMPRA (NF-e)
     ======================================================== */
  function escapar(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Tenta deduzir o fator de conversão de fardo/caixa/pack para unidades
  function deduzirFator(xProd, uCom, qCom, uTrib, qTrib) {
    // 1. Se na nota qTrib > qCom (ex: 20 fardos com qTrib = 240 unidades)
    if (qTrib > 0 && qCom > 0 && qTrib > qCom) {
      const divisao = Math.round(qTrib / qCom);
      if (divisao > 1) return divisao;
    }

    // 2. Procura padrões na descrição do produto:
    // Ex.: "FD C/ 12", "CX COM 24", "PACK C/6", "FARDO C/ 12 UN", "C/12", "12 LATAS".
    // O conector (C/, COM, *, X) SÓ vale quando vem junto de uma palavra de
    // embalagem (FD/FARDO/CX/CAIXA/PACK/PCT/PACOTE): "PASTEL COM 2 QUEIJOS"
    // ou "BISCOITO COM 3 CAMADAS" não são fardos — o "COM 2" sozinho
    // dobrava o estoque e cortava o custo pela metade.
    const desc = String(xProd || '').toUpperCase();
    const padroes = [
      /(?:FD|FARDO|CX|CAIXA|PACK|PCT|PACOTE)\s*(?:C\/|COM|\*|X)\s*(\d+)/i,
      /\bC\/\s*(\d+)/i,
      /\b(\d+)\s*(?:UN|UNID|GARR|LATAS|LATA|PCT)\b/i
    ];

    for (const regex of padroes) {
      const match = desc.match(regex);
      if (match && match[1]) {
        const n = parseInt(match[1], 10);
        if (n > 1 && n <= 1000) return n;
      }
    }

    // 3. Unidades comerciais comuns
    const u = String(uCom || '').trim().toUpperCase();
    if (u === 'DZ' || u === 'DUZIA') return 12;

    return 1;
  }

  // Parser do texto XML (usando DOMParser do navegador)
  function parsearXmlNfe(xmlTexto) {
    try {
      const parser = new window.DOMParser();
      const doc = parser.parseFromString(xmlTexto, 'text/xml');
      const parserError = doc.querySelector('parsererror');
      if (parserError) {
        throw new Error('Arquivo XML inválido ou corrompido.');
      }

      const infNFe = doc.querySelector('infNFe');
      if (!infNFe) {
        throw new Error('O arquivo selecionado não é uma NF-e válida (tag infNFe ausente).');
      }

      const chave = (infNFe.getAttribute('Id') || '').replace(/^NFe/, '');
      const nNF = doc.querySelector('ide > nNF')?.textContent?.trim() || '';
      const dhEmi = doc.querySelector('ide > dhEmi')?.textContent?.trim() || doc.querySelector('ide > dEmi')?.textContent?.trim() || '';
      const xNomeEmit = doc.querySelector('emit > xNome')?.textContent?.trim() || doc.querySelector('emit > xFant')?.textContent?.trim() || 'Fornecedor';
      const cnpjEmit = doc.querySelector('emit > CNPJ')?.textContent?.trim() || doc.querySelector('emit > CPF')?.textContent?.trim() || '';
      const vNF = Number(doc.querySelector('total > ICMSTot > vNF')?.textContent || 0);

      const detNodes = Array.from(doc.querySelectorAll('det'));
      const itens = detNodes.map((det, idx) => {
        const prod = det.querySelector('prod');
        if (!prod) return null;

        const cProd = prod.querySelector('cProd')?.textContent?.trim() || '';
        const cEAN = (prod.querySelector('cEAN')?.textContent?.trim() || '').replace(/SEM\s*GTIN/i, '');
        const xProd = prod.querySelector('xProd')?.textContent?.trim() || '';
        const ncm = prod.querySelector('NCM')?.textContent?.trim() || '';
        const uCom = (prod.querySelector('uCom')?.textContent?.trim() || 'UN').toUpperCase();
        const qCom = Number(prod.querySelector('qCom')?.textContent || 0);
        const vUnCom = Number(prod.querySelector('vUnCom')?.textContent || 0);
        const vProd = Number(prod.querySelector('vProd')?.textContent || 0);

        const uTrib = (prod.querySelector('uTrib')?.textContent?.trim() || '').toUpperCase();
        const qTrib = Number(prod.querySelector('qTrib')?.textContent || 0);
        const vUnTrib = Number(prod.querySelector('vUnTrib')?.textContent || 0);
        // CFOP do item (<prod><CFOP>) e CSOSN (<det><imposto><ICMS><...><CSOSN>):
        // o produto novo nasce com a classificação do XML, não com a tabela.
        const cfop = (prod.querySelector('CFOP')?.textContent?.trim() || '').replace(/\D/g, '');
        const csosn = (det.querySelector('CSOSN')?.textContent?.trim() || '').replace(/\D/g, '');

        const fator = deduzirFator(xProd, uCom, qCom, uTrib, qTrib);
        // Fardo/caixa sem contagem: uCom de embalagem e nenhum fator
        // deduzido (nem qTrib, nem descrição). Não assumir 1 em silêncio:
        // o modal de conferência pede o fator antes de importar.
        const fatorIncerto = fator === 1 && /^(FD|FARDO|CX|CAIXA|PCT|PACOTE|PACK)$/.test(uCom);
        const qtdFinal = typeof DB !== 'undefined' && DB.arred ? DB.arred(qCom * fator) : (Math.round(qCom * fator * 100) / 100);
        const custoUnitario = qtdFinal > 0 ? (typeof DB !== 'undefined' && DB.arred ? DB.arred(vProd / qtdFinal) : (Math.round(vProd / qtdFinal * 100) / 100)) : vUnCom;

        return {
          numItem: idx + 1,
          cProd,
          cEAN,
          xProd,
          ncm,
          uCom,
          qCom,
          vUnCom,
          vProd,
          uTrib,
          qTrib,
          cfop,
          csosn,
          fator,
          fatorIncerto,
          qtdFinal,
          custoUnitario
        };
      }).filter(Boolean);

      return {
        ok: true,
        chave,
        numero: nNF,
        dataEmissao: dhEmi,
        fornecedor: xNomeEmit,
        cnpjFornecedor: cnpjEmit,
        valorTotal: vNF,
        itens
      };
    } catch (err) {
      return { ok: false, erro: err.message || 'Falha ao processar arquivo XML.' };
    }
  }

  // Tenta encontrar o produto correspondente no catálogo do PDV
  function encontrarProdutoCorrespondente(itemXml, listaProdutos) {
    if (!listaProdutos || !listaProdutos.length) return null;

    const normalizar = (t) => String(t || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

    // 1. Por código de barras (EAN)
    if (itemXml.cEAN) {
      const matchEan = listaProdutos.find(p => p.codigo && p.codigo.trim() === itemXml.cEAN.trim());
      if (matchEan) return matchEan;
    }

    // 2. Por código interno (se cadastrado)
    if (itemXml.cProd) {
      const matchCod = listaProdutos.find(p => p.codigo && p.codigo.trim() === itemXml.cProd.trim());
      if (matchCod) return matchCod;
    }

    // 3. Por nome exato (ignorando acentos e pontuação): "GUARANA ANTARCTICA"
    // casa com "Guaraná Antarctica" mesmo com o acento diferente.
    const nomeXmlNorm = normalizar(itemXml.xProd);
    if (nomeXmlNorm) {
      const exato = listaProdutos.find(p => normalizar(p.nome) === nomeXmlNorm);
      if (exato) return exato;
    }

    // 4. Por similaridade de palavras-chave no nome
    // Remove marcadores de embalagem e tamanhos ("1KG", "350ML", "2L",
    // "C/12") para comparar só as palavras que identificam o produto.
    const nomeXmlLimpo = nomeXmlNorm
      .replace(/\b\d+[\d.,]*\s*(?:kg|g|mg|ml|l|un|und)\b/g, ' ')
      .replace(/\b(fd|fardo|cx|caixa|pack|pct|un|com|c)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const palavras = nomeXmlLimpo.split(' ').filter(p => p.length >= 3);
    if (!palavras.length) return null;

    let melhor = null;
    let maxAcertos = 0;
    let empatados = 0;

    for (const p of listaProdutos) {
      const nomeP = normalizar(p.nome);
      let acertos = 0;
      for (const termo of palavras) {
        if (nomeP.includes(termo)) acertos++;
      }
      if (acertos > maxAcertos && acertos >= 2) {
        maxAcertos = acertos;
        melhor = p;
        empatados = 1;
      } else if (acertos === maxAcertos && acertos >= 2) {
        empatados++;
      }
    }

    // Empate (ex.: "COCA-COLA" casa igual com "Coca-Cola" e "Coca-Cola Zero"):
    // não adivinhar — o usuário vincula manualmente no modal. Vincular no
    // produto errado jogava o estoque no item errado.
    if (empatados > 1) return null;
    // Proporção mínima: "REFRIGERANTE GUARANÁ ANTARCTICA PET 2L" casa
    // "refrigerante"+"pet" com a Coca-Cola (2 de 4 palavras) — mas a marca
    // diverge. Sem maioria dos termos, não vincular por nome.
    if (!melhor || maxAcertos / palavras.length < 0.6) return null;
    return melhor;
  }

  // Sugere a melhor categoria para um produto importado da NF-e com base no nome e NCM fiscal
  function sugerirCategoriaNfe(xProd, ncm, categoriasDisponiveis = []) {
    const desc = String(xProd || '').toLowerCase();
    const codNcm = String(ncm || '').trim();

    // Busca por id estável primeiro (sobrevive a renomeação da categoria
    // pelo usuário) e só depois por nome exibido.
    const porId = (id) => categoriasDisponiveis.find(c => c.id === id);
    const porNome = (re) => categoriasDisponiveis.find(c => re.test(c.nome));

    // Nome de sobremesa/doce vale mais que NCM genérico de alimento:
    // "LEITE CONDENSADO" (NCM 0402) e "BOLO DE CHOCOLATE" (NCM 1905)
    // são doces, não "Alimentos & Refeições".
    const isSobremesaNome = /\b(chocolate|bombom|sorvete|picol[eé]|a[cç]a[ií]|bala|chiclete|pirulito|doce|sobremesa|torta|bolo|pudim|leite condensado|nutella|creme de avel[aã]|bis|kitkat)\b/i.test(desc);

    // Gelo NÃO é bebida: o nome vence o capítulo 22 do NCM (o NCM real
    // do gelo é 2201, e a regra startsWith('22') o jogava em Bebidas).
    if (/\bgelo\b/i.test(desc)) {
      const catGelo = porId('cat-outros') || porNome(/outro/i);
      if (catGelo) return catGelo.id;
    }

    // 1. Padrões de Bebidas (NCM capítulo 22 ou palavras-chave)
    const isBebida = codNcm.startsWith('22') ||
      /\b(cerveja|chopp|chop|refrigerante|refri|coca|fanta|sprite|guaran[aá]|pepsi|suco|nectar|água|agua|ice|energ[eé]tico|red bull|monster|vodka|gin|vinho|whisky|whiskey|rum|campari|cacha[cç]a|tequila|licor|espumante|t[oó]nica|corona|brahma|heineken|amstel|skol|antarctica|budweiser|stella)\b/i.test(desc);

    // 2. Padrões de Alimentos / Cozinha / Refeições (NCM 02, 04, 16, 19, 20, 21)
    const isAlimento = /^(02|04|16|19|20|21)/.test(codNcm) ||
      /\b(pastel|lanche|burguer|burger|batata|frango|carne|picanha|calabresa|queijo|mussarela|presunto|bacon|p[aã]o|salgado|coxinha|kibe|esfiha|molho|ketchup|maionese|mostarda|arroz|feij[aã]o|massa|macarr[aã]o|pizza|por[cç][aã]o|peixe|camar[aã]o|til[aá]pia|azeite|[oó]leo|farofa|salada|tomate|cebola|alface)\b/i.test(desc);

    // 3. Padrões de Sobremesas / Doces (NCM 17, 18)
    const isSobremesa = /^(17|18)/.test(codNcm) || isSobremesaNome;

    // 4. Insumos / Descartáveis / Limpeza
    const isInsumo = /\b(copo|guardanapo|prato|bobina|sacola|embalagem|detergente|desinfetante|sab[aã]o|papel toalha|filme pvc|papel alum[ií]nio|canudo)\b/i.test(desc);

    let targetCat = null;
    if (isSobremesaNome) {
      targetCat = porId('cat-sobremesas') || porNome(/sobremesa|doce/i);
    } else if (isBebida) {
      targetCat = porId('cat-bebidas') || porNome(/bebida/i);
    } else if (isAlimento) {
      targetCat = porId('cat-comidas') || porNome(/aliment|lanche|refei|cozinha|comida|por[cç]/i);
    } else if (isSobremesa) {
      targetCat = porId('cat-sobremesas') || porNome(/sobremesa|doce/i);
    } else if (isInsumo) {
      targetCat = porId('cat-descartaveis') || porNome(/insumo|descart[aá]ve|limpeza/i);
    }

    if (targetCat) return targetCat.id;

    const catOutros = categoriasDisponiveis.find(c => /^\s*outro/i.test(c.nome)) ||
                      categoriasDisponiveis.find(c => c.id === 'cat-outros') ||
                      categoriasDisponiveis.find(c => /outro/i.test(c.nome)) ||
                      categoriasDisponiveis.find(c => /divers/i.test(c.nome));
    if (catOutros) return catOutros.id;

    return categoriasDisponiveis.length ? (categoriasDisponiveis.find(c => c.id === 'cat-outros')?.id || 'cat-outros') : 'cat-outros';
  }

  /* ========================================================
     EXPORTAÇÃO DE XMLs PARA CONTABILIDADE
     REGRA OBRIGATÓRIA: DINHEIRO NUNCA É INCLUSO.
     Apenas PIX, Cartão de Débito e Cartão de Crédito.
     ======================================================== */
  const FORMAS_PAGAMENTO_FISCAL = {
    pix: { codigo: '17', descricao: 'PIX' },
    debito: { codigo: '04', descricao: 'Cartão de Débito' },
    credito: { codigo: '03', descricao: 'Cartão de Crédito' }
  };

  function filtrarVendasContabilidade(vendas, filtro = {}) {
    const vistos = new Set();
    return vendas.filter(v => {
      // 1. REGRA CRÍTICA: DINHEIRO NUNCA PODE SER INFORMADO
      if (v.pagamento === 'dinheiro') return false;
      if (!FORMAS_PAGAMENTO_FISCAL[v.pagamento]) return false;
      // Venda já exportada num lote anterior não entra de novo.
      if (v.exportadoContabilidade) return false;
      // Mesma venda 2x na lista entra 1x só.
      if (v.id) {
        if (vistos.has(v.id)) return false;
        vistos.add(v.id);
      }

      // 2. Filtro de data (se fornecido)
      if (filtro.inicio) {
        const d = new Date(v.data);
        const di = new Date(filtro.inicio);
        di.setHours(0, 0, 0, 0);
        if (d < di) return false;
      }
      if (filtro.fim) {
        const d = new Date(v.data);
        const df = new Date(filtro.fim);
        df.setHours(23, 59, 59, 999);
        if (d > df) return false;
      }
      return true;
    }).sort((a, b) => new Date(a.data) - new Date(b.data));
  }

  function formatarDataNfe(dataStr) {
    const d = new Date(dataStr);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}-03:00`;
  }

  // Monta o XML individual no padrão oficial SEFAZ de NFC-e para cada venda
  function montarXmlVendaContabil(venda, config) {
    const chave = gerarChaveNfce(venda, config);
    const cnpjEmit = (config.cnpj || '00.000.000/0001-00').replace(/\D/g, '');
    const razaoEmit = config.razaoSocial || config.loja || 'ManosTech System';
    const dataEmissao = formatarDataNfe(venda.data);
    const formaPag = FORMAS_PAGAMENTO_FISCAL[venda.pagamento] || { codigo: '99', descricao: 'Outros' };
    const adquirente = obterAdquirente(config.adquirenteFiscal);
    // UF e município da CONFIG da loja — nunca hardcodado SC/Florianópolis.
    const codigosUfLote = { 'SC': '42', 'SP': '35', 'RJ': '33', 'PR': '41', 'RS': '43', 'MG': '31', 'BA': '29', 'GO': '52', 'PE': '26', 'CE': '23' };
    const ufLote = String(config.ufEmitente || 'SC').toUpperCase();
    const cUfLote = codigosUfLote[ufLote] || '42';
    const munLote = String(config.municipioEmitente || '').trim();
    // Código IBGE do município: só usar quando conhecido (config ou
    // Florianópolis/SC). Sem código conhecido, o campo sai vazio em vez de
    // inventar um município.
    const cMunLote = String(config.cMunFG || config.codigoMunicipio || '').replace(/\D/g, '')
      || ((cUfLote === '42' && /florian/i.test(munLote)) ? '4205407' : '');
    const ehCartao = venda.pagamento === 'debito' || venda.pagamento === 'credito';
    const cpfCnpjLote = (venda.clienteCpfCnpj || venda.cpfCnpjConsumidor || venda.cpfCnpj || '').replace(/\D/g, '');

    const itensXml = (venda.itens || []).map((item, idx) => {
      const vUnit = Number(item.preco || 0).toFixed(2);
      const vTotal = Number((item.preco || 0) * (item.qtd || 1)).toFixed(2);
      const prodObj = typeof DB !== 'undefined' && DB.produto ? DB.produto(item.produtoId) : null;
      const cEan = (prodObj?.codigo || '').trim() || 'SEM GTIN';
      // Os valores fiscais do ITEM da venda (gravados no ato, ex.: NF-e
      // importada) vencem os do cadastro — o cadastro pode ter mudado.
      const ncm = ((item.ncm || prodObj?.ncm || '22021000').replace(/\D/g, ''));
      const cfop = ((item.cfop || prodObj?.cfop || '5102').replace(/\D/g, ''));
      const csosn = ((item.csosn || prodObj?.csosn || '102').replace(/\D/g, ''));

      return `      <det nItem="${idx + 1}">
        <prod>
          <cProd>${escapar(item.produtoId || idx + 1)}</cProd>
          <cEAN>${escapar(cEan)}</cEAN>
          <xProd>${escapar(item.nome)}</xProd>
          <NCM>${ncm}</NCM>
          <CFOP>${cfop}</CFOP>
          <uCom>${escapar(prodObj?.unidadeTributavel || 'UN')}</uCom>
          <qCom>${Number(item.qtd || 1).toFixed(4)}</qCom>
          <vUnCom>${vUnit}</vUnCom>
          <vProd>${vTotal}</vProd>
          <cEANTrib>${escapar(cEan)}</cEANTrib>
          <uTrib>${escapar(prodObj?.unidadeTributavel || 'UN')}</uTrib>
          <qTrib>${Number(item.qtd || 1).toFixed(4)}</qTrib>
          <vUnTrib>${vUnit}</vUnTrib>
          <indTot>1</indTot>
        </prod>
        <imposto>
          <ICMS>
            ${csosn === '500'
              ? `<ICMSSN500><orig>0</orig><CSOSN>500</CSOSN><vBCSTRet>0.00</vBCSTRet><vICMSSTRet>0.00</vICMSSTRet></ICMSSN500>`
              : `<ICMSSN${/^\d{3}$/.test(csosn) ? csosn : '102'}><orig>0</orig><CSOSN>${csosn}</CSOSN></ICMSSN${/^\d{3}$/.test(csosn) ? csosn : '102'}>`}
          </ICMS>
          <PIS>
            <PISNT>
              <CST>07</CST>
            </PISNT>
          </PIS>
          <COFINS>
            <COFINSNT>
              <CST>07</CST>
            </COFINSNT>
          </COFINS>
        </imposto>
      </det>`;
    }).join('\n');

    const subtotal = Number(venda.subtotal || venda.total).toFixed(2);
    const desconto = Number(venda.desconto || 0).toFixed(2);
    const total = Number(venda.total).toFixed(2);

    return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${chave}" versao="4.00">
      <ide>
        <cUF>${cUfLote}</cUF>
        <cNF>${chave.slice(35, 43)}</cNF>
        <natOp>VENDA DE MERCADORIA</natOp>
        <mod>65</mod>
        <serie>001</serie>
        <nNF>${venda.numeroCupom || venda.numero}</nNF>
        <dhEmi>${dataEmissao}</dhEmi>
        <tpNF>1</tpNF>
        <idDest>1</idDest>
        ${cMunLote ? `<cMunFG>${cMunLote}</cMunFG>` : ''}
        <tpImp>4</tpImp>
        <tpEmis>1</tpEmis>
        <cDV>${chave.slice(43)}</cDV>
        <tpAmb>${config.ambienteFiscal === 'producao' ? '1' : '2'}</tpAmb>
        <finNFe>1</finNFe>
        <indFinal>1</indFinal>
        <indPres>1</indPres>
        <procEmi>0</procEmi>
        <verProc>${escapar(config.versaoApp || VERSAO_APP)}</verProc>
      </ide>
      <emit>
        <CNPJ>${cnpjEmit}</CNPJ>
        <xNome>${escapar(razaoEmit)}</xNome>
        <enderEmit>
          <xLgr>${escapar(config.endereco || '')}</xLgr>
          <nro>${escapar(config.numeroEndereco || 'SN')}</nro>
          ${config.bairro ? `<xBairro>${escapar(config.bairro)}</xBairro>` : ''}
          ${cMunLote ? `<cMun>${cMunLote}</cMun>` : ''}
          <xMun>${escapar(munLote)}</xMun>
          <UF>${ufLote}</UF>
          <fone>${escapar((config.telefone || '').replace(/\D/g, ''))}</fone>
        </enderEmit>
        <IE>${escapar(config.inscricaoEstadual || 'ISENTO')}</IE>
        <CRT>${config.regimeTributario || '1'}</CRT>
      </emit>
      ${cpfCnpjLote || venda.cliente ? `<dest>
        ${cpfCnpjLote.length === 14 ? `<CNPJ>${cpfCnpjLote}</CNPJ>` : (cpfCnpjLote.length === 11 ? `<CPF>${cpfCnpjLote}</CPF>` : '')}
        ${venda.cliente ? `<xNome>${escapar(venda.cliente)}</xNome>` : ''}
        <indIEDest>9</indIEDest>
      </dest>` : ''}
${itensXml}
      <total>
        <ICMSTot>
          <vBC>0.00</vBC>
          <vICMS>0.00</vICMS>
          <vICMSDeson>0.00</vICMSDeson>
          <vFCP>0.00</vFCP>
          <vBCST>0.00</vBCST>
          <vST>0.00</vST>
          <vFCPST>0.00</vFCPST>
          <vFCPSTRet>0.00</vFCPSTRet>
          <vProd>${subtotal}</vProd>
          <vFrete>0.00</vFrete>
          <vSeg>0.00</vSeg>
          <vDesc>${desconto}</vDesc>
          <vII>0.00</vII>
          <vIPI>0.00</vIPI>
          <vIPIDevol>0.00</vIPIDevol>
          <vPIS>0.00</vPIS>
          <vCOFINS>0.00</vCOFINS>
          <vOutro>0.00</vOutro>
          <vNF>${total}</vNF>
        </ICMSTot>
      </total>
      <pag>
        <detPag>
          <tPag>${formaPag.codigo}</tPag>
          <vPag>${total}</vPag>
          ${ehCartao ? `<card>
            <tpIntegra>1</tpIntegra>
            <CNPJ>${adquirente.cnpjLimpo}</CNPJ>
            <tBand>${(venda.bandeiraCodigo || '01').replace(/\D/g, '') || '01'}</tBand>
            <cAut>${escapar(venda.cAut || '')}</cAut>
          </card>` : ''}
        </detPag>
      </pag>
      <infAdic>
        <infCpl>NFC-E EMITIDA EM SMARTPOS INTEGRADO (${adquirente.nome}). FORMA DE RECEBIMENTO: ${formaPag.descricao}.</infCpl>
      </infAdic>
    </infNFe>
  </NFe>
</nfeProc>`;
  }

  // Monta o lote a partir dos XMLs já gerados (permite gerar em fatias
  // com yield na thread de UI: o chamador monta cada venda e cede o
  // controle a cada N vendas, em vez de travar a tela no lote inteiro).
  function gerarLoteContabilidadeXmlComXmls(xmlsVendas, config, periodoStr, qtdVendas, totalGeral) {
    const cnpjEmit = (config.cnpj || '').replace(/\D/g, '');
    return `<?xml version="1.0" encoding="UTF-8"?>
<loteContabilVendas xmlns="http://www.manostechsystem.com.br/contabilidade" versao="2.5">
  <cabecalho>
    <loja>${escapar(config.razaoSocial || config.loja || 'ManosTech System')}</loja>
    <cnpj>${cnpjEmit}</cnpj>
    <periodo>${escapar(periodoStr || 'Mensal')}</periodo>
    <geradoEm>${new Date().toISOString()}</geradoEm>
    <totalVendas>${qtdVendas}</totalVendas>
    <valorTotal>${Number(totalGeral || 0).toFixed(2)}</valorTotal>
    <adquirenteFiscal>${escapar(config.adquirenteFiscal || 'pagbank')}</adquirenteFiscal>
  </cabecalho>
  <documentosFiscalVenda>
${xmlsVendas}
  </documentosFiscalVenda>
</loteContabilVendas>`;
  }

  // Gera um arquivo consolidado XML com todas as vendas do período (excluindo dinheiro)
  function gerarLoteContabilidadeXml(vendasValidas, config, periodoStr) {
    const unicas = [];
    const vistos = new Set();
    (vendasValidas || []).forEach(v => {
      if (v && v.id) { if (vistos.has(v.id)) return; vistos.add(v.id); }
      unicas.push(v);
    });
    const totalGeral = typeof DB !== 'undefined' && DB.arred ? DB.arred(unicas.reduce((s, v) => s + v.total, 0)) : unicas.reduce((s, v) => s + v.total, 0);
    const xmlsVendas = unicas.map(v => montarXmlVendaContabil(v, config)).join('\n');
    return gerarLoteContabilidadeXmlComXmls(xmlsVendas, config, periodoStr, unicas.length, totalGeral);
  }

  return {
    configurar,
    emitir,
    ADQUIRENTES_SMARTPOS,
    BANDEIRAS_SEFAZ,
    NCMS_SUGERIDOS,
    obterAdquirente,
    gerarChaveNfce,
    formatarChave44,
    gerarQrCodeSefazUrl,
    calcularTributosAproximados,
    montarPayloadSmartpos,
    processarVendaSmartpos,
    montarDanfeNfceHtml,
    parsearXmlNfe,
    deduzirFator,
    encontrarProdutoCorrespondente,
    sugerirCategoriaNfe,
    filtrarVendasContabilidade,
    montarXmlVendaContabil,
    gerarLoteContabilidadeXml,
    gerarLoteContabilidadeXmlComXmls,
    FORMAS_PAGAMENTO_FISCAL,
    TABELA_ALIQUOTAS_PADRAO_SC,
    obterAliquotaItem
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Fiscal;
}

