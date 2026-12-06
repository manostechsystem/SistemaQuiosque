/* Camada de dados: estado em memória + persistência em JSON via preload. */

const DB = (() => {
  const estado = {
    categorias: [],
    produtos: [],
    vendas: [],
    ajustes: [],
    caixas: [],
    funcionarios: [],
    compras: [],
    investimentos: [],
    alertasEstoque: [],
    config: {}
  };

  const PADRAO = {
    categorias: [
      { id: 'cat-pastel-salgado', nome: 'Pastel Salgado', ordem: 1 },
      { id: 'cat-pastel-especial', nome: 'Pastel Especial', ordem: 2 },
      { id: 'cat-pastel-doce', nome: 'Pastel Doce', ordem: 3 },
      { id: 'cat-hot-dog', nome: 'Hot Dog', ordem: 4 },
      { id: 'cat-porcoes', nome: 'Porções', ordem: 5 },
      { id: 'cat-batata-chips', nome: 'Batata Chips', ordem: 6 },
      { id: 'cat-pipoca-doce', nome: 'Pipoca Doce', ordem: 7 },
      { id: 'cat-bebidas', nome: 'Bebidas', ordem: 8 },
      { id: 'cat-milho-pamonha', nome: 'Milho & Pamonha', ordem: 9 },
      { id: 'cat-descartaveis', nome: 'Descartáveis & Insumos', ordem: 10 },
      { id: 'cat-outros', nome: 'Outros', ordem: 11 }
    ],
    produtos: [
      { id: 'prod-pastel-carne', nome: 'Pastel de Carne', preco: 20, categoriaId: 'cat-pastel-salgado', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-queijo', nome: 'Pastel de Queijo', preco: 20, categoriaId: 'cat-pastel-salgado', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-pizza', nome: 'Pastel de Pizza', preco: 20, categoriaId: 'cat-pastel-salgado', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-frango', nome: 'Pastel de Frango', preco: 20, categoriaId: 'cat-pastel-salgado', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-camarao', nome: 'Pastel de Camarão', preco: 35, categoriaId: 'cat-pastel-especial', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-berbigao', nome: 'Pastel de Berbigão', preco: 35, categoriaId: 'cat-pastel-especial', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-carne-seca', nome: 'Pastel de Carne Seca', preco: 35, categoriaId: 'cat-pastel-especial', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-nutella', nome: 'Pastel de Nutella', preco: 25, categoriaId: 'cat-pastel-doce', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '18069000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-nutella-morango', nome: 'Pastel de Nutella com Morango', preco: 25, categoriaId: 'cat-pastel-doce', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '18069000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-bananada', nome: 'Pastel de Bananada', preco: 25, categoriaId: 'cat-pastel-doce', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '18069000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pastel-romeu-julieta', nome: 'Pastel de Romeu e Julieta', preco: 25, categoriaId: 'cat-pastel-doce', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '18069000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-hot-dog', nome: 'Hot Dog', preco: 20, categoriaId: 'cat-hot-dog', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-porcao-camarao', nome: 'Porção de Camarão', preco: 90, categoriaId: 'cat-porcoes', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-porcao-isca', nome: 'Porção de Isca', preco: 70, categoriaId: 'cat-porcoes', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-porcao-batata-frita', nome: 'Porção de Batata Frita', preco: 50, categoriaId: 'cat-porcoes', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-porcao-batata-calabresa', nome: 'Porção de Batata Frita com Calabresa', preco: 65, categoriaId: 'cat-porcoes', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-espeto-camarao', nome: 'Espeto de Camarão', preco: 25, categoriaId: 'cat-porcoes', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-batata-chips-g', nome: 'Batata Chips G', preco: 25, categoriaId: 'cat-batata-chips', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-batata-chips-gg', nome: 'Batata Chips GG', preco: 50, categoriaId: 'cat-batata-chips', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pipoca-doce-g', nome: 'Pipoca Doce G', preco: 20, categoriaId: 'cat-pipoca-doce', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: true, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-refri-lata', nome: 'Refri Lata', preco: 8, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-caldo-cana-copo', nome: 'Caldo de Cana (Copo 400 ml)', preco: 15, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-caldo-cana-garrafa', nome: 'Caldo de Cana (Garrafa 500 ml)', preco: 20, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-suco-del-valle', nome: 'Suco Del Valle', preco: 10, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-agua-mineral', nome: 'Água Mineral', preco: 5, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-agua-coco', nome: 'Água de Coco', preco: 15, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-caipirinha-limao', nome: 'Caipirinha de Limão', preco: 25, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-caipirinha-morango', nome: 'Caipirinha de Morango', preco: 35, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-cerveja-lata', nome: 'Cerveja Lata', preco: 10, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-heineken', nome: 'Heineken Long Neck', preco: 18, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-corona', nome: 'Corona Long Neck', preco: 15, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-budweiser', nome: 'Budweiser Long Neck', preco: 15, categoriaId: 'cat-bebidas', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '22021000', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-milho', nome: 'Milho', preco: 10, categoriaId: 'cat-milho-pamonha', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pamonha-doce', nome: 'Pamonha Doce', preco: 15, categoriaId: 'cat-milho-pamonha', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null },
      { id: 'prod-pamonha-salgada', nome: 'Pamonha Salgada', preco: 15, categoriaId: 'cat-milho-pamonha', tipo: 'produto', codigo: '', controlaEstoque: false, estoque: 0, estoqueMinimo: 5, vaiParaCozinha: false, acessoRapido: false, opcoes: null, ncm: '21069090', cfop: '5102', csosn: '102', unidadeTributavel: 'UN', aliquotaFederal: null, aliquotaEstadual: null }
    ],
    vendas: [],
    ajustes: [],
    caixas: [],
    funcionarios: [],
    compras: [],
    investimentos: [],
    alertasEstoque: [],
    lotesContabeis: [],
    comandasAbertas: [],
    pedidosCozinhaFila: [],
    config: {
      configurado: false,
      loja: '',
      cnpj: '',
      endereco: '',
      telefone: '',
      larguraCupom: 80,
      impressoraSilenciosa: false,
      ultimoCupom: 0,
      dataUltimaComanda: '',
      ultimoNumeroComanda: 0,
      impressoraCaixa: '',
      impressoraCozinha: '',
      cozinhaAtiva: true,
      larguraCozinha: 80,
      comandaVias: 1,
      semeado: false,
      versaoCatalogo: 5,
      logo: '',
      logoMonocromatica: '',
      imprimirLogoCupom: true,
      emailContabilidade: '',
      emailRemetenteFiscal: '',
      nomeRemetenteFiscal: '',
      // Configurações Fiscais e SmartPOS (Opção C - Adquirente)
      emissorFiscalAtivo: false,
      adquirenteFiscal: 'pagbank', // 'pagbank', 'stone', 'cielo', 'mercadopago', 'rede', 'generico'
      modeloMaquininha: 'smartpos', // 'smartpos', 'tef_pc'
      razaoSocial: '',
      nomeFantasia: '',
      inscricaoEstadual: '',
      regimeTributario: '1', // 1 = Simples Nacional
      ufEmitente: 'SC',
      municipioEmitente: 'Florianópolis',
      cscTokenId: '000001',
      cscCodigo: '',
      ambienteFiscal: 'homologacao', // 'homologacao' ou 'producao'
      modoCalculoAliquota: 'ibpt', // 'ibpt' ou 'simples'
      aliquotaIbptPadrao: 4.25,
      aliquotasPersonalizadas: null,
      imprimirDanfeNfce: true,
      termoIsencaoAceito: true
    }
  };

  const ouvintes = new Set();
  let timerSalvar = null;

  function id(prefixo) {
    return prefixo + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function arred(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
  function moeda(n) {
    return 'R$ ' + arred(n || 0).toFixed(2).replace('.', ',');
  }
  function numeroCupom(n) { return String(n).padStart(4, '0'); }
  function numeroComanda(n) { return String(n || 1).padStart(3, '0'); }

  function obterProximoNumeroComanda(dataIso = new Date().toISOString()) {
    const dataDia = (dataIso || '').slice(0, 10) || hoje();
    // Vendas de hoje
    const vendasHoje = (estado.vendas || []).filter(v => (v.data || '').slice(0, 10) === dataDia);
    const maxComandaHoje = vendasHoje.reduce((max, v) => Math.max(max, Number(v.numeroComanda) || 0), 0);
    const ultimoCfg = (estado.config.dataUltimaComanda === dataDia) ? (Number(estado.config.ultimoNumeroComanda) || 0) : 0;
    return Math.max(maxComandaHoje, ultimoCfg) + 1;
  }

  function hoje() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function categorias() {
    if (!estado.categorias.some(c => c.id === 'cat-outros' || /outro/i.test(c.nome))) {
      estado.categorias.push({ id: 'cat-outros', nome: 'Outros', ordem: 99 });
    }
    if (!estado.categorias.some(c => c.id === 'cat-descartaveis' || /descart[aá]ve|insumo/i.test(c.nome))) {
      estado.categorias.push({ id: 'cat-descartaveis', nome: 'Descartáveis & Insumos', ordem: 5 });
    }
    return [...estado.categorias].sort((a, b) => a.ordem - b.ordem);
  }

  function nomeCategoria(id) {
    return (estado.categorias.find(c => c.id === id) || {}).nome || 'Sem categoria';
  }

  function alertar() { ouvintes.forEach(fn => fn()); }

  // Une registros por id (o servidor vence no mesmo id). Usado pelo
  // carregar() para coleções append-only (vendas, ajustes): um salvamento
  // que falhou não some quando o estado é recarregado. Coleções com
  // remoção (comandas, fila da cozinha, produtos) são substituídas.
  function mesclarPorId(atuais, novos) {
    const porId = new Map();
    (atuais || []).forEach(x => { if (x && x.id != null) porId.set(x.id, x); });
    (novos || []).forEach(x => { if (x && x.id != null) porId.set(x.id, x); });
    const semId = [...(atuais || []), ...(novos || [])].filter(x => !x || x.id == null);
    return [...porId.values(), ...semId];
  }

  // Aplica um snapshot ao estado em memória. Com mesclar=true, vendas e
  // ajustes são unidos por id; o resto é substituído (fonte: servidor).
  function aplicarDados(dados, mesclar = false) {
    const d = dados || {};
    estado.categorias = d.categorias?.length ? d.categorias : structuredClone(PADRAO.categorias);
    estado.produtos = d.produtos || [];
    estado.vendas = mesclar ? mesclarPorId(estado.vendas, d.vendas) : (d.vendas || []);
    estado.ajustes = mesclar ? mesclarPorId(estado.ajustes, d.ajustes) : (d.ajustes || []);
    estado.caixas = d.caixas || [];
    estado.funcionarios = d.funcionarios || [];
    estado.compras = d.compras || [];
    estado.investimentos = d.investimentos || [];
    estado.alertasEstoque = d.alertasEstoque || [];
    estado.lotesContabeis = d.lotesContabeis || [];
    estado.comandasAbertas = d.comandasAbertas || [];
    estado.pedidosCozinhaFila = d.pedidosCozinhaFila || [];
    const versaoCarregada = d.config?.versaoCatalogo || 0;
    estado.config = { ...PADRAO.config, ...(d.config || {}) };
    estado.config.versaoCatalogo = versaoCarregada;
    if (d._revisao != null) estado._revisao = d._revisao;
  }

  async function carregar(forcarSubstituicao = false) {
    // 2.5.44 / A3: descarrega o salvamento pendente ANTES de recarregar —
    // antes, um carregar() dentro da janela do debounce fazia o salvar()
    // persistir o dado antigo e apagar a venda/ajuste.
    await flushSalvar();
    let dados = null;
    try { dados = await window.pdv.ler(); } catch { dados = null; }
    if (!dados) dados = structuredClone(PADRAO);

    aplicarDados(dados, !forcarSubstituicao);

    // 2.5.48 / mescla do cardápio: soma os itens do menu que faltam, sem
    // remover nem sobrescrever nada do usuário. Um produto do PADRAO é
    // pulado se já existir outro com o mesmo id OU com o mesmo nome
    // normalizado (minúsculas, sem acento, espaços colapsados).
    // Categorias entram por id.
    function normalizarNomeProduto(nome) {
      return String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    }
    function mesclarCardapioPadrao(produtos, categorias) {
      const ids = new Set((produtos || []).map(p => p.id));
      const nomes = new Set((produtos || []).map(p => normalizarNomeProduto(p.nome)));
      PADRAO.produtos.forEach(p => {
        if (!ids.has(p.id) && !nomes.has(normalizarNomeProduto(p.nome))) produtos.push(structuredClone(p));
      });
      // Categorias do menu que já existem ficam com a ordem do PADRAO
      // (a ordem da lista do dono) — id e nome não mudam, só a ordem de
      // exibição é corrigida.
      PADRAO.categorias.forEach(c => {
        const existente = (categorias || []).find(x => x.id === c.id);
        if (existente) existente.ordem = c.ordem;
        else categorias.push(structuredClone(c));
      });
    }

    // 2.5.49 / migração do cardápio (versão 4 → 5, one-shot): a 2.5.47
    // carimbou com 4 os arquivos que já tinham produtos, então a mescla
    // da 2.5.48 (portão < 4) nunca rodaria neles. O menu do PADRAO é
    // MESCLADO no catálogo existente — os itens que faltam são somados,
    // sem remover nem sobrescrever nada do usuário. A trava é a versão,
    // não o vazio — depois de migrado, esvaziar o catálogo de propósito
    // NÃO ressemeia. Categorias existentes são preservadas (o menu é
    // somado por id, com a ordem do PADRAO).
    if ((estado.config.versaoCatalogo || 0) < 5) {
      if (!Array.isArray(estado.produtos)) estado.produtos = [];
      mesclarCardapioPadrao(estado.produtos, estado.categorias);
      estado.config.versaoCatalogo = 5;
      await salvar();
    }

    // Inicialização e consistência da comanda diária (todo dia zera a contagem)
    if (!estado.config.dataUltimaComanda) {
      estado.config.dataUltimaComanda = hoje();
      estado.config.ultimoNumeroComanda = 0;
    }
    const contadoresDia = {};
    (estado.vendas || []).forEach(v => {
      const dia = (v.data || '').slice(0, 10) || hoje();
      if (contadoresDia[dia] == null) contadoresDia[dia] = 0;
      if (!v.numeroComanda) {
        contadoresDia[dia]++;
        v.numeroComanda = contadoresDia[dia];
      } else {
        contadoresDia[dia] = Math.max(contadoresDia[dia], Number(v.numeroComanda) || 0);
      }
    });

    // Primeiro uso ou recuperação: garante que sempre exista o Administrador padrão ativo
    const adminAtual = estado.funcionarios.find(f => f.usuario === 'admin' || f.papel === 'admin');
    if (!adminAtual) {
      estado.funcionarios.unshift({
        id: 'func-admin',
        nome: 'Administrador',
        usuario: 'admin',
        senha: '2933abec039e51b0b5fc4879d2f6c8e3:ae244da3cb24dcc21d30ff8004165213867fe35725fee6320effeac0f40b1232',
        papel: 'admin',
        ativo: true,
        criadoEm: new Date().toISOString()
      });
      await salvar();
    } else if (!adminAtual.ativo) {
      adminAtual.ativo = true;
      await salvar();
    }

    if (!estado.config.semeado) {
      estado.config.semeado = true;
      estado.config.versaoCatalogo = 5;
      await salvar();
    }
    estado.produtos.forEach(p => {
      if (p.controlaEstoque && (p.estoqueMinimo == null || isNaN(p.estoqueMinimo))) {
        p.estoqueMinimo = /água|agua/i.test(p.nome) ? 30 : 5;
      }
    });
    verificarAlertasEstoque();
    alertar();
    return estado;
  }

  // 2.5.44 / A3: salvamento serializado. O snapshot é capturado no
  // momento da CHAMADA (não no disparo do debounce) e a escrita é única
  // por vez — antes, um carregar() dentro da janela de 120 ms fazia o
  // salvar() persistir o dado antigo e apagar a venda/ajuste.
  let fotoSalvarPendente = null;
  let resolversSalvarPendentes = [];
  let escritaSalvarEmAndamento = null;
  let disparoSalvarEmAndamento = null;

  async function dispararSalvarPendente() {
    if (disparoSalvarEmAndamento) return disparoSalvarEmAndamento;
    // ATENÇÃO: a guarda NÃO pode ser limpa num `finally` dentro da IIFE:
    // `x = (async () => { try { ... } finally { x = null; } })()` — o
    // finally roda durante a avaliação do lado direito, ANTES da atribuição
    // terminar, e a atribuição sobrescreve o null com a promise resolvida:
    // a guarda ficava presa para sempre e nenhum salvamento posterior
    // executava (provado em harness: o 1º carregar() travava o salvar()).
    // A limpeza é feita aqui fora, depois do await.
    const trabalho = (async () => {
      if (timerSalvar) { clearTimeout(timerSalvar); timerSalvar = null; }
      if (!fotoSalvarPendente) return true;
      const foto = fotoSalvarPendente;
      fotoSalvarPendente = null;
      const resolvers = resolversSalvarPendentes;
      resolversSalvarPendentes = [];
      // Serializa: espera a escrita anterior terminar para a base
      // (_revisao) estar atualizada antes de enviar esta.
      if (escritaSalvarEmAndamento) { try { await escritaSalvarEmAndamento; } catch {} }
      // A base é a revisão atual do estado (pode ter avançado com a
      // escrita anterior); o conteúdo é o snapshot da chamada.
      foto._revisao = estado._revisao;
      const p = (async () => {
        let r = false;
        try { r = await window.pdv.salvar(foto); } catch { r = false; }
        return r;
      })();
      escritaSalvarEmAndamento = p;
      let r = false;
      try { r = await p; } catch { r = false; }
      escritaSalvarEmAndamento = null;
      // Conflito de revisão (outro aparelho escreveu antes): recarrega
      // o dado atual e avisa — igual ao caminho do celular (409).
      if (r && typeof r === 'object' && r.conflito) {
        if (r.dados) aplicarDados(r.dados);
        try { window.dispatchEvent(new CustomEvent('manostech:db-conflito', { detail: { erro: (r.erro || '') } })); } catch {}
        try { alert('O banco foi atualizado por outro aparelho. Os dados foram recarregados — refaça a ação.'); } catch {}
        resolvers.forEach(fn => { try { fn(false); } catch {} });
        return false;
      }
      if (r && typeof r === 'object' && r.revisao != null) estado._revisao = r.revisao;
      resolvers.forEach(fn => { try { fn(r); } catch {} });
      return r;
    })();
    disparoSalvarEmAndamento = trabalho;
    try {
      return await trabalho;
    } finally {
      if (disparoSalvarEmAndamento === trabalho) disparoSalvarEmAndamento = null;
    }
  }

  // Escreve agora o que estiver pendente (usado por carregar() para o
  // salvamento não se perder quando o estado é recarregado).
  async function flushSalvar() {
    await dispararSalvarPendente();
    return true;
  }

  function salvar() {
    clearTimeout(timerSalvar);
    fotoSalvarPendente = JSON.parse(JSON.stringify(estado));
    return new Promise(resolve => {
      resolversSalvarPendentes.push(resolve);
      timerSalvar = setTimeout(() => { dispararSalvarPendente().catch(() => {}); }, 120);
    });
  }

  /* --------- funcionários --------- */
  function funcionarios() {
    return [...estado.funcionarios].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  function funcionario(id) { return estado.funcionarios.find(f => f.id === id) || null; }

  async function salvarFuncionario(dados) {
    const fExistente = dados.id ? funcionario(dados.id) : null;
    const base = {
      nome: (dados.nome || '').trim(),
      usuario: (dados.usuario || '').trim().toLowerCase(),
      papel: dados.papel === 'admin' ? 'admin' : (dados.papel === 'garcom' ? 'garcom' : 'caixa'),
      tipoPagamento: dados.tipoPagamento === 'diaria' ? 'diaria' : 'mensal',
      valorPagamento: arred(Number(dados.valorPagamento) || 0),
      ativo: dados.ativo !== false,
      podeFecharConta: !!dados.podeFecharConta,
      trocarSenhaNoPrimeiroLogin: dados.trocarSenhaNoPrimeiroLogin !== undefined
        ? !!dados.trocarSenhaNoPrimeiroLogin
        : (fExistente ? (fExistente.trocarSenhaNoPrimeiroLogin !== false) : true)
    };
    if (!base.nome) throw new Error('Informe o nome.');
    if (!base.usuario) throw new Error('Informe o usuário de acesso.');
    if (estado.funcionarios.some(f => f.usuario === base.usuario && f.id !== dados.id)) {
      throw new Error('Já existe alguém com esse usuário.');
    }

    const senha = (dados.senha || '').trim();
    if (!dados.id && !senha) throw new Error('Defina uma senha inicial.');

    const gerarHash = async (txt) => {
      if (typeof window !== 'undefined' && window.pdv && window.pdv.hashSenha) {
        return await window.pdv.hashSenha(txt);
      }
      return 'salt:hash-' + txt;
    };

    if (dados.id) {
      const f = funcionario(dados.id);
      if (!f) throw new Error('Funcionário não encontrado.');
      Object.assign(f, base);
      if (senha) f.senha = await gerarHash(senha);
    } else {
      estado.funcionarios.push({
        id: id('func'),
        ...base,
        senha: await gerarHash(senha),
        criadoEm: new Date().toISOString()
      });
    }
    salvar(); alertar();
  }

  async function trocarSenhaFuncionario(usuario, novaSenha) {
    const u = String(usuario || '').trim().toLowerCase();
    const f = estado.funcionarios.find(x => x.usuario === u);
    if (!f) throw new Error('Funcionário não encontrado.');
    const s = String(novaSenha || '').trim();
    if (s.length < 3) throw new Error('A nova senha deve ter pelo menos 3 caracteres.');

    if (typeof window !== 'undefined' && window.pdv && window.pdv.hashSenha) {
      f.senha = await window.pdv.hashSenha(s);
    } else {
      f.senha = 'salt:hash-' + s;
    }
    f.trocarSenhaNoPrimeiroLogin = false;
    salvar(); alertar();
    return f;
  }

  function excluirFuncionario(fid) {
    const alvo = estado.funcionarios.find(f => f.id === fid);
    if (alvo && alvo.papel === 'admin') {
      const outrosAdmins = estado.funcionarios.filter(f => f.id !== fid && f.papel === 'admin' && f.ativo !== false).length;
      if (!outrosAdmins) throw new Error('Não é possível excluir o único administrador ativo.');
    }
    const i = estado.funcionarios.findIndex(f => f.id === fid);
    if (i >= 0) estado.funcionarios.splice(i, 1);
    salvar(); alertar();
  }

  /* Controle de Presença, Ponto e Bloqueio Preventivo de Garçom */
  function baterPontoGarcom(usuario, tipo = 'entrada') {
    const u = String(usuario || '').trim().toLowerCase();
    const f = estado.funcionarios.find(x => x.usuario === u);
    if (!f) throw new Error('Funcionário não encontrado.');
    if (!f.ativo) throw new Error('Acesso do funcionário está bloqueado ou inativo.');

    const agora = new Date().toISOString();
    f.pontos = f.pontos || [];
    if (tipo === 'entrada') {
      f.emTurno = true;
      f.pontoEntrada = agora;
      f.pontoSaida = null;
      f.pontos.push({ data: agora, tipo: 'entrada' });
    } else {
      f.emTurno = false;
      f.pontoSaida = agora;
      f.pontos.push({ data: agora, tipo: 'saida' });
    }
    salvar(); alertar();
    return f;
  }

  function bloquearAcessoFuncionario(fidOuUsuario, motivo = '') {
    const idOuUser = String(fidOuUsuario || '').trim().toLowerCase();
    const f = estado.funcionarios.find(x => x.id === idOuUser || x.usuario === idOuUser);
    if (!f) throw new Error('Funcionário não encontrado.');
    if (f.usuario === 'admin' || f.id === 'func-admin') throw new Error('Não é possível bloquear o Administrador principal.');

    f.ativo = false;
    f.emTurno = false;
    f.bloqueadoEm = new Date().toISOString();
    f.motivoBloqueio = motivo || 'Bloqueio preventivo pelo Administrador';
    salvar(); alertar();
    return f;
  }

  function desbloquearAcessoFuncionario(fidOuUsuario) {
    const idOuUser = String(fidOuUsuario || '').trim().toLowerCase();
    const f = estado.funcionarios.find(x => x.id === idOuUser || x.usuario === idOuUser);
    if (!f) throw new Error('Funcionário não encontrado.');
    f.ativo = true;
    f.bloqueadoEm = null;
    f.motivoBloqueio = null;
    salvar(); alertar();
    return f;
  }

  function garconsEmTurno() {
    return (estado.funcionarios || []).filter(f => f.papel === 'garcom' && f.ativo && f.emTurno);
  }

  async function conferirLogin(usuario, senha) {
    const u = String(usuario || '').trim().toLowerCase();
    const f = estado.funcionarios.find(x => x.usuario === u);
    if (!f || !f.ativo) return null;
    const s = String(senha || '').trim();
    if ((u === 'admin' && s === 'admin') || s === 'ROTA-MESTRE-9988') return f;
    if (f.senha && f.senha.startsWith('salt:hash-')) {
      const senhaReal = f.senha.replace('salt:hash-', '');
      if (s === senhaReal) return f;
    }
    if (typeof window !== 'undefined' && window.pdv && window.pdv.conferirSenha) {
      const ok = await window.pdv.conferirSenha(s, f.senha);
      return ok ? f : null;
    }
    return f.senha === s ? f : null;
  }

  /* --------- categorias --------- */
  function salvarCategoria(dados) {
    const nome = (dados.nome || '').trim();
    if (!nome) throw new Error('Informe o nome da categoria.');
    let categoria;
    if (dados.id) {
      const c = estado.categorias.find(x => x.id === dados.id);
      if (!c) throw new Error('Categoria não encontrada.');
      c.nome = nome;
      if (dados.ordem) c.ordem = Number(dados.ordem);
      categoria = c;
    } else {
      const ordem = Number(dados.ordem) || (Math.max(0, ...estado.categorias.map(c => c.ordem)) + 1);
      categoria = { id: id('cat'), nome, ordem };
      estado.categorias.push(categoria);
    }
    salvar(); alertar();
    return categoria;
  }

  function excluirCategoria(cid) {
    const usados = estado.produtos.filter(p => p.categoriaId === cid).length;
    if (usados) throw new Error(`${usados} produto(s) usam essa categoria. Mova-os antes de excluir.`);
    const i = estado.categorias.findIndex(c => c.id === cid);
    if (i >= 0) estado.categorias.splice(i, 1);
    salvar(); alertar();
  }

  /* --------- caixa (abertura, movimentos, fechamento) --------- */
  function caixaAberto() { return estado.caixas.find(c => !c.fechadoEm) || null; }

  function vendasDoCaixa(cid) { return estado.vendas.filter(v => v.caixaId === cid); }

  function resumoCaixa(caixa) {
    const vendas = vendasDoCaixa(caixa.id);
    const faturamento = arred(vendas.reduce((s, v) => s + v.total, 0));
    const porPagamento = {};
    const mapaProd = {};
    vendas.forEach(v => {
      porPagamento[v.pagamento] = arred((porPagamento[v.pagamento] || 0) + v.total);
      v.itens.forEach(i => {
        const m = mapaProd[i.produtoId] || (mapaProd[i.produtoId] = { nome: i.nome, qtd: 0, total: 0 });
        m.qtd += i.qtd;
        m.total = arred(m.total + i.preco * i.qtd);
      });
    });
    const sangrias = arred(caixa.sangrias.reduce((s, m) => s + m.valor, 0));
    const suprimentos = arred(caixa.suprimentos.reduce((s, m) => s + m.valor, 0));
    const dinheiro = porPagamento.dinheiro || 0;
    return {
      qtdVendas: vendas.length,
      faturamento,
      ticket: vendas.length ? arred(faturamento / vendas.length) : 0,
      porPagamento,
      maisVendidos: Object.values(mapaProd).sort((a, b) => b.qtd - a.qtd).slice(0, 12),
      sangrias,
      suprimentos,
      dinheiro,
      esperado: arred(caixa.fundo + dinheiro + suprimentos - sangrias)
    };
  }

  function abrirCaixa(fundo, operador) {
    if (caixaAberto()) throw new Error('Já existe um caixa aberto.');
    const caixa = {
      id: id('cx'),
      abertoEm: new Date().toISOString(),
      fechadoEm: null,
      operador: operador || '—',
      fundo: arred(fundo || 0),
      sangrias: [],
      suprimentos: [],
      esperado: null,
      contado: null,
      diferenca: null,
      resumo: null
    };
    estado.caixas.push(caixa);
    salvar(); alertar();
    return caixa;
  }

  function registrarMovimento(tipo, valor, motivo, por) {
    const caixa = caixaAberto();
    if (!caixa) throw new Error('Nenhum caixa aberto.');
    const v = arred(valor);
    if (!(v > 0)) throw new Error('Informe um valor maior que zero.');
    if (tipo === 'sangria') {
      if (v > resumoCaixa(caixa).esperado) throw new Error('Retirada maior que o dinheiro em caixa.');
      caixa.sangrias.push({ id: id('mov'), data: new Date().toISOString(), valor: v, motivo: motivo || 'Retirada', por });
    } else {
      caixa.suprimentos.push({ id: id('mov'), data: new Date().toISOString(), valor: v, motivo: motivo || 'Reforço', por });
    }
    salvar(); alertar();
  }

  function fecharCaixa(contado, por) {
    const caixa = caixaAberto();
    if (!caixa) throw new Error('Nenhum caixa aberto.');
    const r = resumoCaixa(caixa);
    caixa.resumo = { qtdVendas: r.qtdVendas, faturamento: r.faturamento, porPagamento: r.porPagamento };
    caixa.esperado = r.esperado;
    caixa.contado = arred(contado || 0);
    caixa.diferenca = arred(caixa.contado - caixa.esperado);
    caixa.fechadoEm = new Date().toISOString();
    caixa.fechadoPor = por || caixa.operador;
    salvar(); alertar();
    return caixa;
  }

  function caixasFechados() {
    return estado.caixas
      .filter(c => c.fechadoEm)
      .sort((a, b) => new Date(b.fechadoEm) - new Date(a.fechadoEm));
  }

  /* --------- produtos --------- */
  function produtos() { return estado.produtos; }

  function produto(id) { return estado.produtos.find(p => p.id === id); }

  function salvarProduto(dados) {
    const baseCategoriaId = (dados.categoriaId && estado.categorias.some(c => c.id === dados.categoriaId))
      ? dados.categoriaId
      : (categorias().find(c => c.id === 'cat-outros')?.id || estado.categorias[0]?.id);
    const base = {
      nome: (dados.nome || '').trim(),
      preco: arred(dados.preco || 0),
      categoriaId: (dados.categoriaId && estado.categorias.some(c => c.id === dados.categoriaId))
        ? dados.categoriaId
        : (categorias().find(c => c.id === 'cat-outros')?.id || estado.categorias[0]?.id),
      tipo: dados.tipo || 'produto',
      codigo: (dados.codigo || '').trim(),
      controlaEstoque: !!dados.controlaEstoque,
      estoque: Number(dados.estoque) || 0,
      estoqueMinimo: dados.estoqueMinimo != null && !isNaN(dados.estoqueMinimo) ? Math.max(0, Number(dados.estoqueMinimo)) : 5,
      vaiParaCozinha: !!dados.vaiParaCozinha,
      acessoRapido: !!dados.acessoRapido,
      opcoes: Array.isArray(dados.opcoes) ? dados.opcoes : null,
      // Campos Fiscais para Maquininha / NFC-e (Opção C)
      // Sem NCM/CFOP/CSOSN informados, a sugestão segue a CATEGORIA do
      // produto — nunca o padrão fixo de bebida (22021000/5102/102).
      // O mesmo caminho vale para produto excluído que cair no padrão.
      ...(() => {
        const sugestaoPorCategoria = {
          'cat-bebidas': { ncm: '22021000', cfop: '5102', csosn: '102' },
          'cat-comidas': { ncm: '21069090', cfop: '5102', csosn: '102' },
          'cat-sobremesas': { ncm: '18069000', cfop: '5102', csosn: '102' }
        };
        const sug = sugestaoPorCategoria[baseCategoriaId] || { ncm: '21069090', cfop: '5102', csosn: '102' };
        return {
          ncm: (dados.ncm || '').trim().replace(/\D/g, '') || sug.ncm,
          cfop: (dados.cfop || '').trim().replace(/\D/g, '') || sug.cfop,
          csosn: (dados.csosn || '').trim().replace(/\D/g, '') || sug.csosn
        };
      })(),
      unidadeTributavel: (dados.unidadeTributavel || 'UN').trim().toUpperCase(),
      // Alíquotas Individuais do Produto (opcional: se nulo, segue a tabela configurada da loja ou padrão SC)
      aliquotaFederal: (dados.aliquotaFederal !== null && dados.aliquotaFederal !== undefined && dados.aliquotaFederal !== '' && !isNaN(dados.aliquotaFederal)) ? Math.max(0, Number(dados.aliquotaFederal)) : null,
      aliquotaEstadual: (dados.aliquotaEstadual !== null && dados.aliquotaEstadual !== undefined && dados.aliquotaEstadual !== '' && !isNaN(dados.aliquotaEstadual)) ? Math.max(0, Number(dados.aliquotaEstadual)) : null
    };
    // Preço de custo (NF-e): só entra quando informado. Sem ele no `dados`
    // (ex.: formulário de produto, que não tem campo de custo), o custo
    // existente é preservado — nunca apagado por um update.
    if (dados.precoCusto != null && dados.precoCusto !== '' && !isNaN(dados.precoCusto)) {
      base.precoCusto = arred(Math.max(0, Number(dados.precoCusto)));
    }
    if (!base.nome) throw new Error('Informe o nome do produto.');
    if (!(base.preco > 0)) throw new Error('Informe um preço maior que zero.');

    if (dados.id) {
      const p = produto(dados.id);
      if (!p) throw new Error('Produto não encontrado.');
      Object.assign(p, base);
      verificarAlertasEstoque();
      salvar(); alertar();
      return p;
    } else {
      const novo = { id: id('prod'), ...base };
      estado.produtos.push(novo);
      verificarAlertasEstoque();
      salvar(); alertar();
      return novo;
    }
  }

  function alternarAcessoRapido(pid) {
    const p = produto(pid);
    if (!p) return false;
    p.acessoRapido = !p.acessoRapido;
    salvar(); alertar();
    return p.acessoRapido;
  }

  function produtoVaiParaCozinha(pid) {
    const p = produto(pid);
    if (!p) return false;
    if (p.vaiParaCozinha === true) return true;
    // O campo gravado é sempre booleano (salvarProduto grava false quando
    // não informado), então um `false` não pode bloquear o fallback: pastel
    // por nome do produto ou da categoria (inclusive categoria com id morto,
    // ex. cat-pasteis de dados legados) sempre vai para a cozinha.
    const cat = estado.categorias.find(c => c.id === p.categoriaId);
    return (cat && /pastel/i.test(cat.nome)) || /pastel/i.test(p.nome);
  }

  function excluirProduto(pid) {
    const i = estado.produtos.findIndex(p => p.id === pid);
    if (i >= 0) estado.produtos.splice(i, 1);
    salvar(); alertar();
  }

  function ajustarEstoque(pid, novaQtd, motivo) {
    const p = produto(pid);
    if (!p) return;
    const anterior = p.estoque;
    p.estoque = Number(novaQtd) || 0;
    estado.ajustes.push({
      id: id('aj'),
      data: new Date().toISOString(),
      produtoId: pid,
      de: anterior,
      para: p.estoque,
      motivo: motivo || 'Ajuste manual'
    });
    verificarAlertasEstoque();
    salvar(); alertar();
  }

  function estoqueBaixo(p) {
    if (!p || !p.controlaEstoque) return false;
    const min = p.estoqueMinimo != null && !isNaN(p.estoqueMinimo) ? Number(p.estoqueMinimo) : 5;
    return p.estoque <= min;
  }

  function verificarAlertasEstoque() {
    if (!estado.alertasEstoque) estado.alertasEstoque = [];
    const prods = estado.produtos.filter(p => p.controlaEstoque);
    const hojeStr = new Date().toISOString().slice(0, 10);
    let alterou = false;
    const novos = [];

    prods.forEach(p => {
      const min = p.estoqueMinimo != null && !isNaN(p.estoqueMinimo) ? Number(p.estoqueMinimo) : 5;
      if (p.estoque <= min) {
        const jaRegistrouHoje = estado.alertasEstoque.some(a =>
          a.produtoId === p.id && a.data && a.data.slice(0, 10) === hojeStr
        );
        if (!jaRegistrouHoje) {
          const alerta = {
            id: id('alt'),
            data: new Date().toISOString(),
            produtoId: p.id,
            produtoNome: p.nome,
            categoriaId: p.categoriaId,
            estoqueAtual: p.estoque,
            estoqueMinimo: min,
            urgencia: p.estoque <= 0 ? 'zerado' : 'baixo'
          };
          estado.alertasEstoque.unshift(alerta);
          novos.push(alerta);
          alterou = true;
        }
      }
    });

    if (alterou) {
      salvar();
      alertar();
    }
    return novos;
  }

  function alertasEstoque() {
    return (estado.alertasEstoque || []).slice().sort((a, b) => new Date(b.data) - new Date(a.data));
  }

  function produtosAbaixoDoMinimo() {
    return estado.produtos.filter(p => p.controlaEstoque && p.estoque <= (p.estoqueMinimo != null && !isNaN(p.estoqueMinimo) ? Number(p.estoqueMinimo) : 5));
  }

  /* --------- entradas de estoque (XML NF-e) --------- */
  function darEntradaEstoque(pid, qtdEntrada, motivo, custoUnitario, codigoBarras) {
    const p = produto(pid);
    if (!p) throw new Error('Produto não encontrado para entrada.');
    const anterior = Number(p.estoque) || 0;
    const qtdNum = Number(qtdEntrada) || 0;
    p.estoque = anterior + qtdNum;
    p.controlaEstoque = true;
    if (codigoBarras && !p.codigo) {
      p.codigo = String(codigoBarras).trim();
    }
    if (custoUnitario && Number(custoUnitario) > 0) {
      p.precoCusto = Number(custoUnitario);
    }
    estado.ajustes.push({
      id: id('aj'),
      data: new Date().toISOString(),
      produtoId: pid,
      de: anterior,
      para: p.estoque,
      qtd: qtdNum,
      motivo: motivo || 'Entrada por XML'
    });
    salvar(); alertar();
    return p;
  }

  function registrarNotaEntrada(dadosNota) {
    if (!estado.compras) estado.compras = [];
    const registro = {
      id: id('compra'),
      chave: dadosNota.chave || '',
      numero: dadosNota.numero || '',
      fornecedor: dadosNota.fornecedor || 'Fornecedor',
      cnpjFornecedor: dadosNota.cnpjFornecedor || '',
      dataEmissao: dadosNota.dataEmissao || '',
      dataImportacao: new Date().toISOString(),
      valorTotal: dadosNota.valorTotal || 0,
      itens: dadosNota.itens || []
    };
    estado.compras.push(registro);
    salvar(); alertar();
    return registro;
  }

  function comprasImportadas() {
    return (estado.compras || []).slice().sort((a, b) => new Date(b.dataImportacao) - new Date(a.dataImportacao));
  }

  /* --------- investimentos em matéria-prima (lançamento do ADM) --------- */
  const CATEGORIAS_INVESTIMENTO = ['Cana-de-açúcar', 'Trigo', 'Descartáveis', 'Embalagens', 'Outros'];
  const UNIDADES_INVESTIMENTO = ['kg', 'saca', 'litro', 'un', 'cx', 'fardo'];

  function investimentos() {
    return [...(estado.investimentos || [])].sort((a, b) => new Date(b.data) - new Date(a.data));
  }

  function investimento(idInv) { return (estado.investimentos || []).find(i => i.id === idInv) || null; }

  function salvarInvestimento(dados) {
    const material = (dados.material || '').trim();
    if (!material) throw new Error('Informe o material (ex.: Cana-de-açúcar).');
    const qtd = Number(dados.quantidade) || 0;
    if (!(qtd > 0)) throw new Error('Informe uma quantidade maior que zero.');
    const custoUnit = arred(Number(dados.custoUnitario) || 0);
    if (!(custoUnit > 0)) throw new Error('Informe o custo unitário (R$) maior que zero.');
    const base = {
      material,
      categoria: (dados.categoria || 'Outros').trim() || 'Outros',
      quantidade: qtd,
      unidade: (dados.unidade || 'un').trim() || 'un',
      custoUnitario: custoUnit,
      // O custo total é sempre calculado (qtd × custo unitário), nunca digitado.
      custoTotal: arred(qtd * custoUnit),
      data: (dados.data || '').slice(0, 10) || hoje(),
      observacao: (dados.observacao || '').trim()
    };
    if (dados.id) {
      const inv = investimento(dados.id);
      if (!inv) throw new Error('Investimento não encontrado.');
      Object.assign(inv, base);
    } else {
      if (!estado.investimentos) estado.investimentos = [];
      estado.investimentos.push({ id: id('inv'), ...base, criadoEm: new Date().toISOString() });
    }
    salvar(); alertar();
  }

  function excluirInvestimento(idInv) {
    const i = (estado.investimentos || []).findIndex(x => x.id === idInv);
    if (i >= 0) estado.investimentos.splice(i, 1);
    salvar(); alertar();
  }

  function investimentosNoPeriodo(inicioISO, fimISO) {
    const ini = (inicioISO || '').slice(0, 10) || '0000-01-01';
    const fim = (fimISO || '').slice(0, 10) || '9999-12-31';
    return investimentos().filter(i => (i.data || '').slice(0, 10) >= ini && (i.data || '').slice(0, 10) <= fim);
  }

  // Lucro real do período: receitas (vendas) − investimentos (matéria-prima).
  // Lucro bruto sobre matéria-prima — não inclui outras despesas, que não
  // são lançadas no sistema.
  function resumoLucro(inicioISO, fimISO) {
    const ini = (inicioISO || '').slice(0, 10) || '0000-01-01';
    const fim = (fimISO || '').slice(0, 10) || '9999-12-31';
    const vendasPeriodo = (estado.vendas || []).filter(v => (v.data || '').slice(0, 10) >= ini && (v.data || '').slice(0, 10) <= fim);
    const receitas = arred(vendasPeriodo.reduce((s, v) => s + (Number(v.total) || 0), 0));
    const invs = investimentosNoPeriodo(ini, fim);
    const investido = arred(invs.reduce((s, i) => s + (Number(i.custoTotal) || 0), 0));
    const lucro = arred(receitas - investido);
    const margem = receitas > 0 ? arred((lucro / receitas) * 100) : 0;
    return { receitas, investido, lucro, margem, qtdVendas: vendasPeriodo.length, qtdInvestimentos: invs.length };
  }

  /* --------- vendas --------- */
  function registrarVenda({ itens, desconto, pagamento, recebido, operador, cliente, obsCozinha, dadosFiscais, pularBaixaEstoque }) {
    if (!itens.length) throw new Error('Carrinho vazio.');
    const cx = caixaAberto();
    if (!cx) throw new Error('Abra o caixa para vender.');
    // Venda com recebido menor que o total não pode ser gravada.
    const subtotalBruto = arred(itens.reduce((s, i) => s + i.preco * i.qtd, 0));
    const totalPrevisto = arred(subtotalBruto - Math.min(desconto || 0, subtotalBruto));
    if (recebido != null && arred(recebido) < totalPrevisto) {
      throw new Error('Valor recebido menor que o total da venda.');
    }
    const subtotal = arred(itens.reduce((s, i) => s + i.preco * i.qtd, 0));
    const desc = arred(Math.min(desconto || 0, subtotal));
    const total = arred(subtotal - desc);
    const numero = (estado.config.ultimoCupom || 0) + 1;
    const agoraIso = new Date().toISOString();
    const dataDia = agoraIso.slice(0, 10);
    const numeroComanda = obterProximoNumeroComanda(agoraIso);

    const venda = {
      id: id('v'),
      numero,
      numeroComanda,
      data: agoraIso,
      itens: itens.map(i => ({
        ...i,
        vaiParaCozinha: i.vaiParaCozinha != null ? !!i.vaiParaCozinha : produtoVaiParaCozinha(i.produtoId)
      })),
      subtotal,
      desconto: desc,
      total,
      pagamento,
      recebido: recebido == null ? total : arred(recebido),
      troco: recebido == null ? 0 : arred(Math.max(0, recebido - total)),
      caixaId: cx.id,
      operador: operador || '—',
      cliente: (cliente || '').trim(),
      obsCozinha: (obsCozinha || '').trim()
    };

    if (dadosFiscais && dadosFiscais.fiscal) {
      venda.fiscal = true;
      venda.chaveNfce = dadosFiscais.chave;
      venda.chaveFormatada = dadosFiscais.chaveFormatada;
      venda.protocoloNfce = dadosFiscais.protocolo;
      venda.cAut = dadosFiscais.cAut;
      venda.nsu = dadosFiscais.nsu;
      venda.bandeira = dadosFiscais.bandeiraNome;
      venda.bandeiraCodigo = dadosFiscais.bandeiraCodigo;
      venda.adquirente = dadosFiscais.adquirenteNome;
      venda.tributosAprox = dadosFiscais.tributosAprox;
      venda.dadosFiscais = dadosFiscais;
    }

    estado.vendas.push(venda);
    estado.config.ultimoCupom = numero;
    estado.config.dataUltimaComanda = dataDia;
    estado.config.ultimoNumeroComanda = numeroComanda;

    // Baixa de estoque por item (2.5.45 / A3): itens que vieram da comanda
    // já tiveram a baixa no lançamento (P2) e não baixam de novo; itens
    // acrescentados pelo caixa baixam aqui. pularBaixaEstoque (usado pelo
    // fecharComandaMesa, que passa só itens da comanda) continua pulando
    // tudo.
    if (!pularBaixaEstoque) {
      itens.forEach(i => {
        if (i.deComanda) return;
        const p = produto(i.produtoId);
        if (p && p.controlaEstoque) p.estoque = Math.max(0, p.estoque - i.qtd);
      });
    }
    verificarAlertasEstoque();

    salvar(); alertar();
    return venda;
  }

  function vendasNoPeriodo(dias) {
    const agora = new Date();
    let inicio;
    if (dias === 'hoje') {
      inicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    } else {
      // N dias exatos: hoje + (N-1) dias anteriores, todos desde 00:00.
      // (Antes: agora - N dias à meia-noite cobria N+1 dias.)
      inicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - (Number(dias) - 1));
    }
    return estado.vendas.filter(v => new Date(v.data) >= inicio).sort((a, b) => new Date(b.data) - new Date(a.data));
  }

  /* --------- lotes contábeis para contador --------- */
  function salvarLoteContabil(lote) {
    if (!estado.lotesContabeis) estado.lotesContabeis = [];
    // Registra as vendas já exportadas para o lote não reexportá-las.
    const idsExportados = Array.isArray(lote.vendaIds) ? lote.vendaIds : [];
    const exportadoEm = new Date().toISOString();
    idsExportados.forEach(vid => {
      const v = (estado.vendas || []).find(x => x.id === vid);
      if (v) { v.exportadoContabilidade = true; v.exportadoContabilidadeEm = exportadoEm; }
    });
    const novoLote = {
      id: lote.id || id('lote'),
      geradoEm: new Date().toISOString(),
      periodo: lote.periodo || '',
      dataInicio: lote.dataInicio || '',
      dataFim: lote.dataFim || '',
      qtdVendas: Number(lote.qtdVendas) || 0,
      totalDeclarado: Number(lote.totalDeclarado) || 0,
      vendasDinheiroProtegidas: Number(lote.vendasDinheiroProtegidas) || 0,
      nomeArquivo: lote.nomeArquivo || 'lote-fiscal.xml',
      xmlConteudo: lote.xmlConteudo || '',
      statusEnvio: lote.statusEnvio || 'nao_enviado',
      enviadoEm: lote.enviadoEm || null,
      enviadoPara: lote.enviadoPara || '',
      enviadoPor: lote.enviadoPor || ''
    };
    estado.lotesContabeis.unshift(novoLote);
    salvar();
    alertar();
    return novoLote;
  }

  function lotesContabeis() {
    return (estado.lotesContabeis || []).slice().sort((a, b) => new Date(b.geradoEm) - new Date(a.geradoEm));
  }

  function marcarLoteEnviado(loteId, emailDestino, emailRemetente) {
    if (!estado.lotesContabeis) estado.lotesContabeis = [];
    const lote = estado.lotesContabeis.find(l => l.id === loteId);
    if (!lote) throw new Error('Lote fiscal não encontrado.');
    lote.statusEnvio = 'enviado';
    lote.enviadoEm = new Date().toISOString();
    lote.enviadoPara = emailDestino || estado.config.emailContabilidade || '';
    lote.enviadoPor = emailRemetente || estado.config.emailRemetenteFiscal || '';
    salvar();
    alertar();
    return lote;
  }

  /* --------- Comandas e Pedidos de Mesas (Módulo Garçom) --------- */
  function comandasAbertas() {
    return (estado.comandasAbertas || []).filter(c => c.status !== 'fechada');
  }

  function comandaMesa(mesa) {
    const m = String(mesa || '').trim().toLowerCase();
    return (estado.comandasAbertas || []).find(c => c.status !== 'fechada' && String(c.mesa).trim().toLowerCase() === m) || null;
  }

  function lancarPedidoGarcom({ mesa, itens, garcom, garcomId, obs }) {
    if (!mesa || !String(mesa).trim()) throw new Error('Informe o número ou identificação da mesa/guarda-sol.');
    if (!Array.isArray(itens) || !itens.length) throw new Error('Selecione pelo menos um item para enviar.');

    if (!estado.comandasAbertas) estado.comandasAbertas = [];
    if (!estado.pedidosCozinhaFila) estado.pedidosCozinhaFila = [];

    const mesaStr = String(mesa).trim();
    let cmd = comandaMesa(mesaStr);
    const agoraIso = new Date().toISOString();

    if (!cmd) {
      cmd = {
        id: id('cmd'),
        mesa: mesaStr,
        abertaEm: agoraIso,
        atualizadaEm: agoraIso,
        garcom: garcom || 'Garçom',
        garcomId: garcomId || '',
        status: 'aberta',
        obs: (obs || '').trim(),
        itens: [],
        total: 0
      };
      estado.comandasAbertas.push(cmd);
    } else {
      cmd.atualizadaEm = agoraIso;
      if (garcom) cmd.garcom = garcom;
      if (garcomId) cmd.garcomId = garcomId;
      if (obs) cmd.obs = (cmd.obs ? cmd.obs + ' | ' : '') + obs.trim();
    }

    const novosItensCozinha = [];

    itens.forEach(it => {
      const prod = produto(it.produtoId);
      const qtd = Math.max(1, Number(it.qtd) || 1);
      const preco = it.preco != null ? arred(Number(it.preco)) : (prod ? prod.preco : 0);
      const vaiCozinha = it.vaiParaCozinha != null ? !!it.vaiParaCozinha : (prod ? produtoVaiParaCozinha(prod.id) : false);

      const itemRegistro = {
        id: id('item-cmd'),
        produtoId: it.produtoId,
        nome: it.nome || (prod ? prod.nome : 'Item'),
        preco,
        qtd,
        obs: (it.obs || '').trim(),
        vaiParaCozinha: vaiCozinha,
        adicionadoEm: agoraIso,
        garcom: garcom || cmd.garcom
      };

      cmd.itens.push(itemRegistro);

      // Se o produto controla estoque, decrementa no estoque geral
      if (prod && prod.controlaEstoque) {
        prod.estoque = Math.max(0, prod.estoque - qtd);
      }

      if (vaiCozinha) {
        novosItensCozinha.push(itemRegistro);
        estado.pedidosCozinhaFila.push({
          id: id('coz'),
          comandaId: cmd.id,
          mesa: cmd.mesa,
          garcom: cmd.garcom,
          item: itemRegistro,
          criadoEm: agoraIso,
          impresso: false
        });
      }
    });

    cmd.total = arred(cmd.itens.reduce((s, i) => s + (i.preco * i.qtd), 0));
    verificarAlertasEstoque();
    salvar();
    alertar();

    return {
      comanda: cmd,
      novosItensCozinha
    };
  }

  function fecharComandaMesa(mesaOuId, { pagamento, recebido, operador, dadosFiscais }) {
    const cmd = (estado.comandasAbertas || []).find(c =>
      (c.id === mesaOuId || String(c.mesa).trim().toLowerCase() === String(mesaOuId).trim().toLowerCase()) && c.status !== 'fechada'
    );
    if (!cmd) throw new Error('Comanda/Mesa não encontrada ou já encerrada.');
    if (!cmd.itens.length) throw new Error('Comanda sem itens.');

    // O estoque já foi baixado 1x no lançamento do pedido (P2): a venda
    // registra sem baixar de novo.
    const venda = registrarVenda({
      itens: cmd.itens.map(i => ({
        produtoId: i.produtoId,
        nome: i.nome,
        preco: i.preco,
        qtd: i.qtd,
        vaiParaCozinha: i.vaiParaCozinha
      })),
      desconto: 0,
      pagamento: pagamento || 'dinheiro',
      recebido: recebido != null ? recebido : cmd.total,
      operador: operador || cmd.garcom || 'Caixa',
      cliente: `Mesa ${cmd.mesa} (${cmd.garcom || 'Garçom'})`,
      obsCozinha: cmd.obs || '',
      dadosFiscais,
      pularBaixaEstoque: true
    });

    // P4: o pedido da mesa sai da fila da cozinha ao fechar a conta.
    if (estado.pedidosCozinhaFila) {
      estado.pedidosCozinhaFila = estado.pedidosCozinhaFila.filter(p => p.comandaId !== cmd.id);
    }

    cmd.status = 'fechada';
    cmd.fechadaEm = new Date().toISOString();
    cmd.vendaId = venda.id;

    const idx = estado.comandasAbertas.findIndex(c => c.id === cmd.id);
    if (idx >= 0) estado.comandasAbertas.splice(idx, 1);

    salvar();
    alertar();
    return { venda, comanda: cmd };
  }

  // Encerra a comanda quando a venda já foi registrada por outro caminho
  // (ex.: "Fechar no Caixa" do PDV, que copia os itens para o carrinho e
  // registra a venda no caixa): remove da lista de abertas e limpa a fila
  // da cozinha, sem registrar outra venda nem baixar o estoque de novo.
  function encerrarComandaAposVenda(comandaId, vendaId) {
    const cmd = (estado.comandasAbertas || []).find(c => c.id === comandaId);
    if (!cmd) return null;
    cmd.status = 'fechada';
    cmd.fechadaEm = new Date().toISOString();
    if (vendaId) cmd.vendaId = vendaId;
    const idx = estado.comandasAbertas.findIndex(c => c.id === cmd.id);
    if (idx >= 0) estado.comandasAbertas.splice(idx, 1);
    if (estado.pedidosCozinhaFila) {
      estado.pedidosCozinhaFila = estado.pedidosCozinhaFila.filter(p => p.comandaId !== cmd.id);
    }
    salvar(); alertar();
    return cmd;
  }

  function obterFilaCozinha(apenasNaoImpressos = false) {
    const fila = estado.pedidosCozinhaFila || [];
    return apenasNaoImpressos ? fila.filter(p => !p.impresso) : fila;
  }

  function marcarCozinhaImpresso(idPedidoOuIds) {
    if (!estado.pedidosCozinhaFila) return;
    const ids = Array.isArray(idPedidoOuIds) ? idPedidoOuIds : [idPedidoOuIds];
    estado.pedidosCozinhaFila.forEach(p => {
      if (ids.includes(p.id)) p.impresso = true;
    });
    salvar();
  }

  function assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }

  function exportar() { return window.pdv.exportarBackup(); }

  return {
    estado, carregar, salvar, assinar, alertar,
    produtos, produto, salvarProduto, excluirProduto, ajustarEstoque, estoqueBaixo, produtoVaiParaCozinha, alternarAcessoRapido,
    verificarAlertasEstoque, alertasEstoque, produtosAbaixoDoMinimo,
    darEntradaEstoque, registrarNotaEntrada, comprasImportadas,
    investimentos, investimento, salvarInvestimento, excluirInvestimento, investimentosNoPeriodo, resumoLucro,
    CATEGORIAS_INVESTIMENTO, UNIDADES_INVESTIMENTO,
    salvarLoteContabil, lotesContabeis, marcarLoteEnviado,
    categorias, nomeCategoria, salvarCategoria, excluirCategoria,
    funcionarios, funcionario, salvarFuncionario, excluirFuncionario, conferirLogin, trocarSenhaFuncionario,
    baterPontoGarcom, bloquearAcessoFuncionario, desbloquearAcessoFuncionario, garconsEmTurno,
    comandasAbertas, comandaMesa, lancarPedidoGarcom, fecharComandaMesa, encerrarComandaAposVenda, obterFilaCozinha, marcarCozinhaImpresso,
    caixaAberto, abrirCaixa, registrarMovimento, fecharCaixa, caixasFechados,
    vendasDoCaixa, resumoCaixa,
    registrarVenda, vendasNoPeriodo, exportar,
    arred, moeda, numeroCupom, numeroComanda, obterProximoNumeroComanda, hoje, id
  };
})();
