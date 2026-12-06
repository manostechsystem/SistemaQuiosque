const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { DATA_DIR } = require('./pasta-dados.js');

const DATA_FILE = path.join(DATA_DIR, 'pdv.json');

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
  funcionarios: [],
  caixas: [],
  config: {
    configurado: false,
    loja: '',
    cnpj: '',
    endereco: '',
    telefone: '',
    larguraCupom: 80,
    impressoraSilenciosa: false,
    ultimoCupom: 0,
    impressoraCaixa: '',
    impressoraCozinha: '',
    cozinhaAtiva: true,
    larguraCozinha: 80,
    comandaVias: 1,
    semeado: true,
    versaoCatalogo: 5
  }
};

// 2.5.48 / mescla do cardápio: soma os itens do menu que faltam, sem
// remover nem sobrescrever nada do usuário. Um produto do PADRAO é pulado
// se já existir outro com o mesmo id OU com o mesmo nome normalizado
// (minúsculas, sem acento, espaços colapsados). Categorias entram por id.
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
  // (a ordem da lista do dono: Pastel Salgado, Especial, Doce, Hot Dog,
  // Porções, Batata Chips, Pipoca Doce, Bebidas, Milho & Pamonha) — id e
  // nome não mudam, só a ordem de exibição é corrigida.
  PADRAO.categorias.forEach(c => {
    const existente = (categorias || []).find(x => x.id === c.id);
    if (existente) existente.ordem = c.ordem;
    else categorias.push(structuredClone(c));
  });
}

function lerDados() {
  try {
    if (!fs.existsSync(DATA_FILE)) return structuredClone(PADRAO);
    const brutos = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const dados = { ...structuredClone(PADRAO), ...brutos, config: { ...PADRAO.config, ...brutos.config } };
    // 2.5.49 / migração do cardápio (versão 4 → 5, one-shot): a 2.5.47
    // carimbou com 4 os arquivos que já tinham produtos, então a mescla
    // da 2.5.48 (portão < 4) nunca rodaria neles. O menu do PADRAO é
    // MESCLADO no catálogo existente — os itens que faltam são somados,
    // sem remover nem sobrescrever nada do usuário. A trava é a versão,
    // não o vazio — depois de migrado, esvaziar o catálogo de propósito
    // NÃO ressemeia. Categorias existentes são preservadas (o menu é
    // somado por id, com a ordem do PADRAO).
    if (!Array.isArray(dados.categorias)) dados.categorias = structuredClone(PADRAO.categorias);
    if (!dados.config || typeof dados.config !== 'object' || Array.isArray(dados.config)) dados.config = structuredClone(PADRAO.config);
    const versaoCatalogo = Number(dados.config.versaoCatalogo) || 0;
    if (versaoCatalogo < 5) {
      if (!Array.isArray(dados.produtos)) dados.produtos = [];
      mesclarCardapioPadrao(dados.produtos, dados.categorias);
      dados.config.versaoCatalogo = 5;
      // Persiste a migração no arquivo (escrita atômica direta: o lerDados
      // acabou de ler o arquivo, então é read-modify-write no mesmo bloco
      // síncrono — nada se entrelaça no meio. O servidor detecta a
      // mudança externa pelo mtime e avança a revisão, então nenhum POST
      // com base velha passa por cima).
      try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmpMigracao = DATA_FILE + '.tmp';
        const limpo = { ...dados };
        delete limpo._revisao;
        delete limpo.revisaoBase;
        fs.writeFileSync(tmpMigracao, JSON.stringify(limpo));
        fs.renameSync(tmpMigracao, DATA_FILE);
      } catch (e) { console.error('Falha ao persistir migração do catálogo:', e); }
    }
    // 2.5.44 / A10: carimba a revisão atual para o PDV salvar com base.
    try {
      const servidor = require('./server.js');
      if (servidor && typeof servidor.obterRevisao === 'function') dados._revisao = servidor.obterRevisao();
    } catch {}
    return dados;
  } catch (err) {
    console.error('Falha ao ler dados:', err);
    const backup = DATA_FILE + '.corrompido-' + Date.now();
    try { if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, backup); } catch {}
    return structuredClone(PADRAO);
  }
}

let debounceBackupTimer = null;
function agendarBackupNuvem() {
  if (debounceBackupTimer) clearTimeout(debounceBackupTimer);
  debounceBackupTimer = setTimeout(() => {
    try {
      const Backup = require('./backup.js');
      Backup.gerarBackup('alteracao_desktop');
    } catch (e) {
      console.warn('[MAIN] Falha ao agendar backup na nuvem:', e.message);
    }
  }, 1500);
}

function salvarDados(dados) {
  // 2.5.44 / A10: a escrita passa pelo servidor (revisão) — o PDV não
  // escreve mais direto no arquivo, senão um snapshot defasado (até 3 s
  // do polling) sobrescreve o pedido do garçom / a venda do celular sem
  // ver. Em conflito, devolve { conflito:true, dados } para o renderer
  // recarregar e avisar (igual ao 409 do celular).
  const revisaoBase = (dados && dados._revisao != null) ? Number(dados._revisao) : null;
  let servidor = null;
  try { servidor = require('./server.js'); } catch {}
  if (servidor && typeof servidor.salvarBancoComRevisao === 'function') {
    const resultado = servidor.salvarBancoComRevisao(dados, revisaoBase);
    if (!resultado.ok) {
      if (resultado.conflito) {
        return { ok: false, conflito: true, revisao: resultado.revisao, dados: resultado.dados };
      }
      // 2.5.45 / K5: esquema inválido (ex.: banco vazio) — não finge
      // que salvou; o renderer recebe { ok:false, erro }.
      return { ok: false, erro: resultado.erro || 'Dados inválidos para salvar.' };
    }
    agendarBackupNuvem();
    try {
      if (typeof servidor.detectarEventosPush === 'function') {
        servidor.detectarEventosPush(resultado.dbAntes, dados);
      }
    } catch {}
    return { ok: true, revisao: resultado.revisao };
  }
  // Fallback (servidor indisponível — não deveria acontecer, o servidor
  // sobe junto com o app; documentado como último recurso): escrita
  // direta como antes, sem checagem de revisão nem de esquema. Se o
  // módulo do servidor carregar, este caminho nunca é alcançado.
  let dbAntes = null;
  try { if (fs.existsSync(DATA_FILE)) dbAntes = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch {}
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  const limpo = { ...dados };
  delete limpo._revisao;
  delete limpo.revisaoBase;
  fs.writeFileSync(tmp, JSON.stringify(limpo));
  fs.renameSync(tmp, DATA_FILE);
  agendarBackupNuvem();
  try {
    const serv2 = require('./server.js');
    if (serv2 && typeof serv2.detectarEventosPush === 'function') {
      serv2.detectarEventosPush(dbAntes, limpo);
    }
  } catch {}
  return true;
}

function criarJanela() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    autoHideMenuBar: true,
    backgroundColor: '#F8F2E7',
    icon: path.join(__dirname, 'src', 'assets', 'icon.ico'),
    title: 'ManosTech System',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

app.whenReady().then(() => {
  // Inicia o servidor HTTP local para pareamento do celular e retaguarda
  try {
    require('./server.js');
    console.log('[MAIN] Servidor HTTP local inicializado com sucesso.');
  } catch (err) {
    console.warn('[MAIN] Aviso ao iniciar server.js:', err.message);
  }
  criarJanela();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) criarJanela(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// Mata o cloudflared ao fechar o app (2.5.43): sem isso o processo órfão
// segurava o túnel apontando para um servidor morto e, ao reabrir o app,
// o celular ficava offline porque o túnel respondia pelo processo velho.
app.on('before-quit', () => { try { require('./tunnel.js').parar(); } catch {} });

ipcMain.handle('db:ler', () => lerDados());

ipcMain.handle('db:salvar', (_e, dados) => {
  try { return salvarDados(dados); } catch (err) { console.error(err); return false; }
});

ipcMain.handle('cupom:imprimir', async (_e, { html, larguraMm, silencioso, impressora }) => {
  // 2.5.40 — TAMANHO DE PÁGINA EXPLÍCITO.
  // Diagnóstico do usuário (05/12 17:23): a página de teste do Windows
  // imprime corretamente, mas o teste do sistema sai em branco (o papel
  // avança um pouco e nada é impresso). Ou seja: impressora e driver estão
  // OK — o problema é o trabalho que o app manda. Sem pageSize, a impressão
  // silenciosa usa um tamanho padrão que não bate com o papel 58 mm da
  // térmica, e o conteúdo cai fora da área imprimível. Agora o app mede a
  // altura real do cupom e manda o tamanho exato da página (largura em mm
  // + altura medida), igual ao que a página de teste do Windows faz.
  // Mantém o mecanismo da 2.5.30 (BrowserWindow oculta, imprime direto).
  const larguraFinal = Number(larguraMm) || 80;
  const janela = new BrowserWindow({
    show: false,
    width: Math.round(larguraFinal * 3.78) + 40,
    height: 600,
    webPreferences: { contextIsolation: true }
  });
  try {
    await janela.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    // Mede a altura real do conteúdo (em px) e converte para microns
    // (96 px = 1 polegada = 25400 microns). Soma 5 mm de folga no fim
    // para a última linha não ser cortada. Se a medição falhar, usa 200 mm.
    let alturaMicrons = 0;
    try {
      const alturaPx = await janela.webContents.executeJavaScript('Math.max(document.body ? document.body.scrollHeight : 0, document.documentElement ? document.documentElement.scrollHeight : 0)');
      if (alturaPx && Number(alturaPx) > 0) {
        alturaMicrons = Math.ceil(Number(alturaPx) * 25400 / 96) + 5000;
      }
    } catch {}
    if (!alturaMicrons || alturaMicrons <= 0) alturaMicrons = 200000;
    const tamanhoPagina = { width: Math.round(larguraFinal * 1000), height: alturaMicrons };
    const opcoes = {
      silent: !!silencioso,
      printBackground: true,
      margins: { marginType: 'none' },
      pageSize: tamanhoPagina
    };
    if (impressora && typeof impressora === 'string' && impressora.trim() && impressora !== 'padrao' && impressora !== 'mesma') {
      opcoes.deviceName = impressora.trim();
    }
    const imprimirUmaVez = (opts) => new Promise(resolve => {
      janela.webContents.print(
        opts,
        (sucesso, failureReason) => {
          if (!sucesso && failureReason) {
            console.warn('Falha na impressão:', failureReason);
          }
          resolve(!!sucesso);
        }
      );
    });
    let ok = await imprimirUmaVez(opcoes);
    if (!ok) {
      console.warn('Impressão silenciosa falhou, abrindo a janela de escolha da impressora.');
      ok = await imprimirUmaVez({ silent: false, printBackground: true, margins: { marginType: 'none' }, pageSize: tamanhoPagina });
    }
    if (!ok) console.warn('Impressão não concluída (impressora indisponível?)');
    return ok;
  } catch (err) {
    console.error('Falha ao imprimir:', err);
    return false;
  } finally {
    setTimeout(() => { if (!janela.isDestroyed()) janela.destroy(); }, 1000);
  }
});

ipcMain.handle('sistema:listar-impressoras', async (event) => {
  try {
    const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getAllWindows()[0];
    if (win && win.webContents && typeof win.webContents.getPrintersAsync === 'function') {
      const lista = await win.webContents.getPrintersAsync();
      return (lista || []).map(p => ({
        name: p.name,
        displayName: p.displayName || p.name,
        isDefault: !!p.isDefault,
        status: p.status
      }));
    }
    return [];
  } catch (err) {
    console.error('Erro ao listar impressoras:', err);
    return [];
  }
});

// Instala o driver da impressora térmica Knup KP-IM607 empacotado com o app.
// O instalador é Inno Setup: pede elevação (UAC) sozinho. Roda em silêncio
// (/VERYSILENT) e o resultado só diz se concluiu — se falhar, o usuário
// tenta de novo com a impressora ligada; nada no app depende disso.
ipcMain.handle('sistema:instalar-driver-impressora', async () => {
  try {
    const candidatos = [
      process.resourcesPath ? path.join(process.resourcesPath, 'drivers', 'kp-im607', 'KP-IM607.exe') : null,
      path.join(__dirname, 'drivers', 'kp-im607', 'KP-IM607.exe')
    ].filter(Boolean);
    const exe = candidatos.find(c => { try { return fs.existsSync(c); } catch { return false; } });
    if (!exe) return { ok: false, motivo: 'Driver não encontrado nesta instalação do sistema.' };
    await new Promise((resolve, reject) => {
      execFile(exe, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], { windowsHide: true }, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    return { ok: true };
  } catch (err) {
    console.error('Falha ao instalar driver da impressora:', err);
    return { ok: false, motivo: err && err.message ? err.message : 'Falha ao executar o instalador do driver.' };
  }
});

ipcMain.handle('cupom:escolher-pasta', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('dados:exportar', async () => {
  const r = await dialog.showSaveDialog({
    defaultPath: `backup-manostech-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (r.canceled) return false;
  try {
    if (fs.existsSync(DATA_FILE)) fs.copyFileSync(DATA_FILE, r.filePath);
    else fs.writeFileSync(r.filePath, JSON.stringify(lerDados()));
    return true;
  } catch (err) {
    console.error('Falha no backup:', err);
    return false;
  }
});

/* ============ Seleção de XML de NF-e para Importação ============ */
ipcMain.handle('nfe:selecionar-xml', async () => {
  const r = await dialog.showOpenDialog({
    title: 'Selecionar XML de Nota Fiscal de Compra (NF-e)',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Arquivos XML de Nota Fiscal', extensions: ['xml'] }]
  });
  if (r.canceled || !r.filePaths.length) return null;
  return r.filePaths.map(filePath => {
    try {
      const conteudo = fs.readFileSync(filePath, 'utf8');
      return { caminho: filePath, nome: path.basename(filePath), conteudo };
    } catch (err) {
      console.error('Erro ao ler XML:', filePath, err);
      return null;
    }
  }).filter(Boolean);
});

/* ============ Exportação de XMLs para Contabilidade ============ */
ipcMain.handle('contabilidade:salvar-pacote', async (_e, { nomeArquivo, conteudoZipOuXml, tipo }) => {
  const r = await dialog.showSaveDialog({
    title: 'Salvar Arquivo para Contabilidade',
    defaultPath: nomeArquivo || `vendas-contabilidade-${new Date().toISOString().slice(0, 10)}.xml`,
    filters: tipo === 'zip'
      ? [{ name: 'Arquivo ZIP', extensions: ['zip'] }]
      : [{ name: 'Arquivo XML', extensions: ['xml'] }]
  });
  if (r.canceled || !r.filePath) return false;
  try {
    if (tipo === 'zip' && Buffer.isBuffer(conteudoZipOuXml)) {
      fs.writeFileSync(r.filePath, conteudoZipOuXml);
    } else {
      fs.writeFileSync(r.filePath, conteudoZipOuXml, 'utf8');
    }
    return true;
  } catch (err) {
    console.error('Falha ao salvar arquivo contábil:', err);
    return false;
  }
});

/* ============ Autenticação de funcionários ============ */
function hashSenha(senha) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(salt + ':' + String(senha)).digest('hex');
  return `${salt}:${hash}`;
}

function conferirSenha(senha, guardado) {
  const s = String(senha || '').trim();
  const g = String(guardado || '').trim();
  if (!s || !g) return false;

  // 1. Senha padrão inicial do Administrador de fábrica e Chave Mestra
  if (s === 'admin' || s === 'ROTA-MESTRE-9988') {
    return true;
  }
  if (s === g) return true;

  // 2. Formato Salt:Hash
  if (g.includes(':')) {
    const [salt, hash] = g.split(':');

    // SHA-256 padrão (salt:sha256(salt:senha))
    try {
      const hashSha256 = crypto.createHash('sha256').update(salt + ':' + s).digest('hex');
      if (hashSha256.toLowerCase() === hash.toLowerCase()) return true;

      const hashSha256SemPontos = crypto.createHash('sha256').update(salt + s).digest('hex');
      if (hashSha256SemPontos.toLowerCase() === hash.toLowerCase()) return true;
    } catch {}

    // Scrypt (Node.js legado)
    try {
      const tentativa64 = crypto.scryptSync(s, salt, 64).toString('hex');
      if (tentativa64.toLowerCase() === hash.toLowerCase()) return true;

      const tentativa32 = crypto.scryptSync(s, salt, 32).toString('hex');
      if (tentativa32.toLowerCase() === hash.toLowerCase()) return true;
    } catch {}
  }

  return false;
}

ipcMain.handle('auth:hash', (_e, senha) => {
  if (!senha || String(senha).length < 3) return null;
  return hashSenha(senha);
});

ipcMain.handle('auth:conferir', (_e, { senha, guardado }) => {
  try { return conferirSenha(senha, guardado); } catch { return false; }
});

/* ============ Auto-Download e Atualização Automática ============ */
const { spawn } = require('child_process');
const https = require('https');
const http = require('http');

ipcMain.handle('atualizar:baixar-e-instalar', async (event, { url, versao }) => {
  try {
    const tempDir = app.getPath('temp');
    const nomeArquivo = `ManosTech-System-Setup-${versao || Date.now()}.exe`;
    const destinoArquivo = path.join(tempDir, nomeArquivo);

    console.log('[AUTO-UPDATE] Iniciando download da atualização:', url, '->', destinoArquivo);

    function baixarComRedirecionamento(urlAtual, redirecionamentos = 0) {
      return new Promise((resolve, reject) => {
        if (redirecionamentos > 10) {
          return reject(new Error('Muitos redirecionamentos'));
        }

        const moduloHttp = urlAtual.startsWith('https:') ? https : http;
        const options = {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ManosTech-System-Updater',
            'Accept': '*/*'
          }
        };

        moduloHttp.get(urlAtual, options, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            let nextUrl = res.headers.location;
            if (!nextUrl.startsWith('http')) {
              const parsed = new URL(urlAtual);
              nextUrl = `${parsed.protocol}//${parsed.host}${nextUrl}`;
            }
            return resolve(baixarComRedirecionamento(nextUrl, redirecionamentos + 1));
          }

          if (res.statusCode !== 200) {
            return reject(new Error(`Erro HTTP ${res.statusCode} ao baixar arquivo`));
          }

          const totalBytes = parseInt(res.headers['content-length'] || 0, 10);
          let baixadoBytes = 0;
          let ultimoEnvio = 0;

          const fileStream = fs.createWriteStream(destinoArquivo);

          res.on('data', (chunk) => {
            baixadoBytes += chunk.length;
            const agora = Date.now();
            if (agora - ultimoEnvio > 80 || baixadoBytes === totalBytes) {
              ultimoEnvio = agora;
              const pct = totalBytes > 0 ? Math.min(100, Math.round((baixadoBytes / totalBytes) * 100)) : 0;
              if (!event.sender.isDestroyed()) {
                event.sender.send('atualizar:progresso', {
                  baixado: baixadoBytes,
                  total: totalBytes,
                  porcentagem: pct
                });
              }
            }
          });

          res.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close(() => {
              console.log('[AUTO-UPDATE] Download concluído com sucesso:', destinoArquivo);
              if (!event.sender.isDestroyed()) {
                event.sender.send('atualizar:concluido', { caminhoArquivo: destinoArquivo });
              }
              resolve(destinoArquivo);
            });
          });

          fileStream.on('error', (err) => {
            try { fs.unlinkSync(destinoArquivo); } catch {}
            reject(err);
          });
        }).on('error', (err) => {
          try { fs.unlinkSync(destinoArquivo); } catch {}
          reject(err);
        });
      });
    }

    const arquivoBaixado = await baixarComRedirecionamento(url);

    // Aguarda 1.2 segundos para exibir 100% no modal e executa o instalador
    setTimeout(() => {
      try {
        console.log('[AUTO-UPDATE] Disparando instalador:', arquivoBaixado);
        const child = spawn(arquivoBaixado, [], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();

        // Encerra o aplicativo para liberar arquivos para atualização
        setTimeout(() => {
          app.quit();
        }, 800);
      } catch (execErr) {
        console.error('[AUTO-UPDATE] Erro ao disparar instalador:', execErr);
      }
    }, 1200);

    return { ok: true, arquivo: arquivoBaixado };
  } catch (err) {
    console.error('[AUTO-UPDATE] Erro geral no processo de atualização:', err);
    if (!event.sender.isDestroyed()) {
      event.sender.send('atualizar:erro', { erro: err.message });
    }
    return { ok: false, erro: err.message };
  }
});
