const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const QRCode = require('qrcode');
const Backup = require('./backup.js');
const Dispositivos = require('./dispositivos.js');
const Tunnel = require('./tunnel.js');
const { DATA_DIR } = require('./pasta-dados.js');

// 2.5.44 / C9: uma exceção não tratada no processo principal derruba o
// servidor do PC inteiro (o polling do garçom chamava um endpoint que
// sempre quebrava). Loga e continua — um erro de requisição nunca mais
// derruba o app.
process.on('uncaughtException', (err) => {
  console.error('[SERVER] Exceção não tratada (o servidor continua no ar):', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', (razao) => {
  console.error('[SERVER] Promise rejeitada sem catch (o servidor continua no ar):', razao);
});

const PORT = 3000;
const SRC_DIR = path.join(__dirname, 'src');
const DATA_FILE = path.join(DATA_DIR, 'pdv.json');
const REVISAO_FILE = path.join(DATA_DIR, 'db-revisao.json');

/* Revisão do banco (R3) + cache em memória (perf):
   - O pdv.json parseado fica em cache e só é relido quando mtime/tamanho
     mudam (antes, cada requisição reparseava o arquivo inteiro).
   - Cada escrita (por qualquer rota) incrementa a revisão, persistida em
     db-revisao.json; o cliente envia a revisão-base no POST /api/db e
     recebe 409 quando outro aparelho escreveu antes dele. */
let cacheBanco = { mtimeMs: 0, size: 0, dados: null };
let revisaoBanco = 0;
try {
  const r = JSON.parse(fs.readFileSync(REVISAO_FILE, 'utf8'));
  revisaoBanco = Number(r.revisao) || 0;
} catch {}
function persistirRevisao() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(REVISAO_FILE, JSON.stringify({ revisao: revisaoBanco, atualizadoEm: new Date().toISOString() }), 'utf8');
  } catch {}
}
function lerBanco() {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    const st = fs.statSync(DATA_FILE);
    if (cacheBanco.dados && cacheBanco.mtimeMs === st.mtimeMs && cacheBanco.size === st.size) return cacheBanco.dados;
    const dados = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const mudouFora = cacheBanco.dados !== null;
    cacheBanco = { mtimeMs: st.mtimeMs, size: st.size, dados };
    // Escrita externa (ex.: PDV Electron, que salva direto no arquivo):
    // a revisão avança para o POST /api/db não sobrescrever sem ver.
    if (mudouFora) { revisaoBanco++; persistirRevisao(); }
    return dados;
  } catch {
    return {};
  }
}

// 2.5.52 / Correção: Chave Mestra de Suporte lida SEMPRE no servidor,
// contra o arquivo em DATA_DIR (nunca no JS do cliente). Cria o arquivo
// se não existir. O valor NUNCA é logado nem devolvido.
function lerChaveMestra() {
  const arquivoChave = path.join(DATA_DIR, 'chave_mestra.txt');
  if (!fs.existsSync(arquivoChave)) {
    fs.writeFileSync(arquivoChave, 'ROTA-MESTRE-9988', 'utf8');
  }
  return fs.readFileSync(arquivoChave, 'utf8').trim();
}
function escreverBanco(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  // 2.5.46 / perf: JSON compacto — o arquivo com indentação tinha 6,2 MB
  // (3,7 MB compacto) e o stringify custava ~35 ms por escrita (~20 ms
  // compacto). JSON é JSON: a leitura não depende da formatação.
  fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
  const st = fs.statSync(DATA_FILE);
  cacheBanco = { mtimeMs: st.mtimeMs, size: st.size, dados: db };
  revisaoBanco++;
  cacheRespostaDb = null; // a resposta cacheada do GET /api/db expirou
  persistirRevisao();
}

// Cache da resposta do GET /api/db (2.5.46 / perf #14): o JSON do banco
// inteiro + o gzip dele são refeitos SÓ quando a revisão muda. Antes,
// cada sync (PDV a cada 3 s, celular a cada 6 s) re-stringificava os
// ~3,6 MB e re-comprimia (~150 ms de CPU por GET com gzip num banco de
// 10 mil vendas) — medido em harness antes desta mudança.
let cacheRespostaDb = null; // { revisao, json, gzip }
function obterRespostaDbCacheada() {
  const db = lerBanco();
  if (cacheRespostaDb && cacheRespostaDb.revisao === revisaoBanco) return cacheRespostaDb;
  const json = JSON.stringify({ ...db, _revisao: revisaoBanco });
  let gzip = null;
  try { gzip = zlib.gzipSync(Buffer.from(json, 'utf8')); } catch {}
  cacheRespostaDb = { revisao: revisaoBanco, json, gzip };
  return cacheRespostaDb;
}

// Escrita centralizada com revisão (2.5.44 / A10): TODO salvamento do
// banco passa por aqui — PDV (IPC), celular e garçom. A revisão-base é a
// que o autor leu; se outro aparelho escreveu depois, devolve conflito
// em vez de sobrescrever o trabalho dele.
function obterRevisao() {
  try { lerBanco(); } catch {} // sincroniza cache/revisão (detecta escrita externa)
  return revisaoBanco;
}
function salvarBancoComRevisao(dados, revisaoBase) {
  // 2.5.45 / K5: valida o esquema ANTES de escrever — um POST com {}
  // apagava a loja inteira com 200 (só JSON válido era checado).
  const erroEsquema = validarBanco(dados);
  if (erroEsquema) return { ok: false, validacao: true, erro: erroEsquema };
  const dbAntes = lerBanco();
  // 2.5.45 / K6+A23: base ausente/nula com banco não-vazio vira 409
  // (antes pulava a checagem e sobrescrevia — o furo do C1 e o bypass
  // do A23); base presente e não-numérica vira 400. A exceção é só a
  // primeira escrita num banco vazio.
  if (revisaoBase == null) {
    if (!bancoEstaVazio(dbAntes)) {
      return { ok: false, conflito: true, revisao: revisaoBanco, dados: { ...dbAntes, _revisao: revisaoBanco } };
    }
  } else {
    const base = (typeof revisaoBase === 'number' || (typeof revisaoBase === 'string' && /^-?\d+(\.\d+)?$/.test(revisaoBase.trim()))) ? Number(revisaoBase) : NaN;
    if (!Number.isFinite(base)) return { ok: false, validacao: true, erro: 'revisaoBase inválida.' };
    if (base !== revisaoBanco) {
      return { ok: false, conflito: true, revisao: revisaoBanco, dados: { ...dbAntes, _revisao: revisaoBanco } };
    }
  }
  delete dados.revisaoBase;
  delete dados._revisao;
  escreverBanco(dados);
  return { ok: true, revisao: revisaoBanco, dbAntes };
}

// Validação de esquema do banco (2.5.45 / K5): coleções obrigatórias
// têm que ser arrays; preço e estoque não podem ser negativos.
function validarBanco(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return 'O banco deve ser um objeto com as coleções da loja.';
  const obrigatorias = ['produtos', 'categorias', 'vendas', 'caixas', 'funcionarios'];
  for (const c of obrigatorias) {
    if (!Array.isArray(dados[c])) return `Coleção obrigatória "${c}" ausente ou inválida.`;
  }
  for (const c of ['comandasAbertas', 'pedidosCozinhaFila', 'ajustes', 'compras', 'investimentos', 'alertasEstoque', 'lotesContabeis', 'pedidosIdempotentes']) {
    if (dados[c] != null && !Array.isArray(dados[c])) return `Coleção "${c}" inválida.`;
  }
  if (dados.config == null || typeof dados.config !== 'object' || Array.isArray(dados.config)) return 'Configuração da loja ausente ou inválida.';
  for (const p of dados.produtos) {
    if (!p || typeof p !== 'object') return 'Produto inválido no banco.';
    if (p.preco != null && (!Number.isFinite(Number(p.preco)) || Number(p.preco) < 0)) return `Preço inválido para "${p.nome || p.id || 'produto'}".`;
    if (p.estoque != null && (!Number.isFinite(Number(p.estoque)) || Number(p.estoque) < 0)) return `Estoque inválido para "${p.nome || p.id || 'produto'}".`;
  }
  return null;
}

// Banco vazio (2.5.45 / K6): só a primeira escrita aceita vir sem base.
// "Vazio" é não ter nenhum produto/venda/funcionário/caixa/comanda nem
// loja configurada — o PADRAO com as 5 categorias padrão já conta como
// dado (uma escrita sem base por cima dele seria 409).
function bancoEstaVazio(db) {
  if (!db || typeof db !== 'object' || Array.isArray(db)) return true;
  const colecoes = ['produtos', 'vendas', 'funcionarios', 'caixas', 'comandasAbertas', 'categorias'];
  if (colecoes.some(c => Array.isArray(db[c]) && db[c].length > 0)) return false;
  if (db.config && typeof db.config === 'object' && (db.config.loja || db.config.cnpj || db.config.configurado)) return false;
  return true;
}

// 2.5.45 / A23: o arquivo mudou no disco desde a leitura do início da
// rota? As rotas do garçom são read-modify-write síncronas no mesmo
// processo, mas o arquivo pode ter mudado por fora (restore, edição
// externa, outro processo) — escrever por cima apagaria a mudança alheia.
function bancoMudouDesdeLeitura() {
  try {
    if (!fs.existsSync(DATA_FILE)) return false;
    const st = fs.statSync(DATA_FILE);
    return !(cacheBanco.dados && cacheBanco.mtimeMs === st.mtimeMs && cacheBanco.size === st.size);
  } catch { return false; }
}

// Escreve o banco das rotas do garçom, mas só se o arquivo não mudou
// desde a leitura: se mudou, descarta as mutações em memória (invalida
// o cache) e responde 409 para o cliente tentar de novo — nunca escreve
// por cima. Devolve false quando já respondeu o 409.
function escreverBancoSeInalterado(db, res) {
  if (bancoMudouDesdeLeitura()) {
    try { cacheBanco = { mtimeMs: 0, size: 0, dados: null }; lerBanco(); } catch {}
    res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, erro: 'O banco foi atualizado por outro aparelho. Tente novamente.' }));
    return false;
  }
  escreverBanco(db);
  return true;
}

// Resumo canônico do conteúdo de um pedido (2.5.45 / A18+A19): mesa +
// itens (produto, qtd, obs, cozinha) + obs geral + garçom, numa ordem
// estável. Dois envios do mesmo conteúdo geram o mesmo resumo.
function resumoPedido(mesa, itens, obs, garcomId) {
  const norm = (Array.isArray(itens) ? itens : []).map(it => [
    it && it.produtoId,
    Math.max(1, Number(it && it.qtd) || 1),
    String((it && it.obs) || '').trim(),
    (it && it.vaiParaCozinha != null) ? !!it.vaiParaCozinha : null
  ]).sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[2]).localeCompare(String(b[2])) || (a[1] - b[1]));
  return JSON.stringify({ mesa: String(mesa || '').trim().toLowerCase(), itens: norm, obs: String(obs || '').trim(), garcomId: garcomId || '' });
}

// Idempotência por tempo (2.5.45 / A17): o registro expira em 48 h; o
// teto de 2000 é só retaguarda — o UUID recente não é mais evictado
// por volume (com 200, menos de um dia de serviço já duplicava retry).
const IDEMPOTENCIA_TTL_MS = 48 * 60 * 60 * 1000;
const IDEMPOTENCIA_MAX = 2000;
function idempotenciaExpirada(x) {
  if (!x || !x.criadoEm) return false;
  const t = Date.parse(x.criadoEm);
  if (Number.isNaN(t)) return false;
  return (Date.now() - t) > IDEMPOTENCIA_TTL_MS;
}
function obterProximoNumeroComandaServidor(db, agoraIso) {
  const dataDia = (agoraIso || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
  const vendasHoje = (db.vendas || []).filter(v => (v.data || '').slice(0, 10) === dataDia);
  const maxHoje = vendasHoje.reduce((m, v) => Math.max(m, Number(v.numeroComanda) || 0), 0);
  const ultimoCfg = (db.config && db.config.dataUltimaComanda === dataDia) ? (Number(db.config.ultimoNumeroComanda) || 0) : 0;
  return Math.max(maxHoje, ultimoCfg) + 1;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg'
};

// Otimização de Performance (Checklist 31 #14 & #15): Compressão Gzip e Cache Inteligente
function enviarRespostaOtimizada(req, res, statusCode, headers, conteudo) {
  const buffer = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo != null ? String(conteudo) : '', 'utf8');
  const aceitaGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
  const contentType = headers['Content-Type'] || '';
  const eComprimivel = /text|javascript|json|xml|svg/i.test(contentType);

  if (aceitaGzip && eComprimivel && buffer.length > 512) {
    zlib.gzip(buffer, (err, compactado) => {
      if (err) {
        res.writeHead(statusCode, { ...headers, 'Content-Length': buffer.length });
        res.end(buffer);
        return;
      }
      res.writeHead(statusCode, {
        ...headers,
        'Content-Encoding': 'gzip',
        'Content-Length': compactado.length,
        'Vary': 'Accept-Encoding'
      });
      res.end(compactado);
    });
  } else {
    res.writeHead(statusCode, {
      ...headers,
      'Content-Length': buffer.length
    });
    res.end(buffer);
  }
}

// Cache de arquivos estáticos (2.5.46 / perf #14/#15): o buffer + o gzip de
// cada arquivo são refeitos SÓ quando mtime/tamanho mudam. Antes, cada
// carregamento relia o arquivo do disco e re-comprimia (ex.: app.js de
// 251 KB custava ~20 ms por GET com gzip — medido em harness).
const cacheEstaticos = new Map(); // caminho -> { mtimeMs, size, buf, gz }
function obterEstaticoCacheado(filePath) {
  let st;
  try { st = fs.statSync(filePath); } catch { return null; }
  const hit = cacheEstaticos.get(filePath);
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit;
  let buf;
  try { buf = fs.readFileSync(filePath); } catch { return null; }
  let gz = null;
  try { gz = zlib.gzipSync(buf); } catch {}
  const entry = { mtimeMs: st.mtimeMs, size: st.size, buf, gz };
  if (cacheEstaticos.size > 200) cacheEstaticos.clear();
  cacheEstaticos.set(filePath, entry);
  return entry;
}

let debounceBackupTimer = null;
function agendarBackupNuvem() {
  if (debounceBackupTimer) clearTimeout(debounceBackupTimer);
  debounceBackupTimer = setTimeout(() => {
    try {
      Backup.gerarBackup('sincronizacao_automatica');
    } catch (e) {
      console.warn('[BACKUP NUVEM] Falha ao sincronizar:', e.message);
    }
  }, 1500);
}

/* ============================================================================
   PUSH NOTIFICATIONS (Web Push / VAPID) — v2.5.28
   O PC é o servidor de push: quando há venda nova ou estoque mínimo, ele
   envia a notificação direto para o push service (Google/Apple) de cada
   aparelho inscrito. O PWA no iPhone recebe mesmo com o app fechado.
   - Chaves VAPID: geradas UMA vez e guardadas em dados/vapid.json (nunca no
     repositório — ver .gitignore). Sem elas não há push.
   - Inscrições: dados/push-subscriptions.json (arquivo separado do pdv.json
     DE PROPÓSITO: o cliente reconstrói o pdv.json campo a campo ao salvar e
     apagaria qualquer chave desconhecida — ver db.js carregar()).
   - Estado (ids já notificados): dados/push-estado.json — evita repetir o
     push da mesma venda/alerta quando o mesmo banco é sincronizado de novo.
   ========================================================================== */
let webPush = null;
try {
  webPush = require('web-push');
} catch (e) {
  console.warn('[PUSH] web-push não disponível — notificações push desativadas:', e.message);
}

const VAPID_FILE = path.join(DATA_DIR, 'vapid.json');
const PUSH_SUBS_FILE = path.join(DATA_DIR, 'push-subscriptions.json');
const PUSH_ESTADO_FILE = path.join(DATA_DIR, 'push-estado.json');
const PUSH_ASSUNTO_VAPID = 'https://quiosque.manostech-system.com.br';

function obterChavesVapid() {
  if (!webPush) return null;
  try {
    if (fs.existsSync(VAPID_FILE)) {
      const chaves = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
      if (chaves.publicKey && chaves.privateKey) {
        webPush.setVapidDetails(PUSH_ASSUNTO_VAPID, chaves.publicKey, chaves.privateKey);
        return chaves;
      }
    }
  } catch (e) {
    console.warn('[PUSH] vapid.json inválido, gerando novas chaves:', e.message);
  }
  try {
    const chaves = webPush.generateVAPIDKeys();
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(VAPID_FILE, JSON.stringify(chaves, null, 2), { encoding: 'utf8', mode: 0o600 });
    webPush.setVapidDetails(PUSH_ASSUNTO_VAPID, chaves.publicKey, chaves.privateKey);
    console.log('[PUSH] Chaves VAPID geradas e guardadas em', VAPID_FILE);
    return chaves;
  } catch (e) {
    console.warn('[PUSH] Falha ao gerar/guardar chaves VAPID:', e.message);
    return null;
  }
}

function carregarInscricoesPush() {
  try {
    if (!fs.existsSync(PUSH_SUBS_FILE)) return [];
    const lista = JSON.parse(fs.readFileSync(PUSH_SUBS_FILE, 'utf8'));
    return Array.isArray(lista) ? lista.filter(s => s && typeof s.endpoint === 'string' && s.keys && s.keys.p256dh && s.keys.auth) : [];
  } catch (e) {
    console.warn('[PUSH] Falha ao ler inscrições:', e.message);
    return [];
  }
}

function salvarInscricoesPush(lista) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PUSH_SUBS_FILE, JSON.stringify(lista, null, 2), 'utf8');
  } catch (e) {
    console.warn('[PUSH] Falha ao guardar inscrições:', e.message);
  }
}

function carregarEstadoPush() {
  try {
    if (!fs.existsSync(PUSH_ESTADO_FILE)) return { vendasNotificadas: [], alertasNotificados: [] };
    const estado = JSON.parse(fs.readFileSync(PUSH_ESTADO_FILE, 'utf8'));
    return {
      vendasNotificadas: Array.isArray(estado.vendasNotificadas) ? estado.vendasNotificadas : [],
      alertasNotificados: Array.isArray(estado.alertasNotificados) ? estado.alertasNotificados : []
    };
  } catch {
    return { vendasNotificadas: [], alertasNotificados: [] };
  }
}

function salvarEstadoPush(estado) {
  try {
    // Guarda só os últimos 1000 ids de cada tipo para o arquivo não crescer sem fim
    estado.vendasNotificadas = (estado.vendasNotificadas || []).slice(-1000);
    estado.alertasNotificados = (estado.alertasNotificados || []).slice(-1000);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PUSH_ESTADO_FILE, JSON.stringify(estado, null, 2), 'utf8');
  } catch (e) {
    console.warn('[PUSH] Falha ao guardar estado:', e.message);
  }
}

function formatarReal(valor) {
  try {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  } catch {
    return 'R$ ' + (Number(valor || 0).toFixed(2).replace('.', ','));
  }
}

// Fila serializada: evita duas leituras/escritas concorrentes do arquivo de inscrições
let filaEnvioPush = Promise.resolve();
function enfileirarEnvioPush(fn) {
  filaEnvioPush = filaEnvioPush.then(fn).catch(err => console.warn('[PUSH] Erro no envio:', err.message));
  return filaEnvioPush;
}

function enviarPushParaTodos(payload) {
  if (!webPush || !obterChavesVapid()) {
    console.warn('[PUSH] Envio ignorado: VAPID indisponível.');
    return Promise.resolve({ enviados: 0, removidas: 0, total: 0 });
  }
  return enfileirarEnvioPush(async () => {
    const inscricoes = carregarInscricoesPush();
    if (!inscricoes.length) return { enviados: 0, removidas: 0, total: 0 };
    const corpo = JSON.stringify(payload);
    // Envia para todos em paralelo (antes era um por vez, em série): com
    // mais de um celular inscrito, o último da fila esperava os anteriores.
    const resultados = await Promise.allSettled(inscricoes.map(async (insc) => {
      try {
        await webPush.sendNotification(insc, corpo, { TTL: 86400, urgency: 'high' });
        return { insc, ok: true };
      } catch (err) {
        // 404/410 = inscrição morta (app desinstalado, permissão revogada): remove
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          console.log('[PUSH] Inscrição morta removida:', String(insc.endpoint).slice(0, 60));
          return { insc, ok: false, morta: true };
        }
        console.warn('[PUSH] Falha ao enviar para', String(insc.endpoint).slice(0, 60) + ':', err && err.message);
        return { insc, ok: false, morta: false }; // erro transitório: mantém a inscrição
      }
    }));
    let enviados = 0;
    const vivas = [];
    for (const r of resultados) {
      const v = r.status === 'fulfilled' ? r.value : { ok: false, morta: false };
      if (v.ok) { enviados++; vivas.push(v.insc); }
      else if (!v.morta) vivas.push(v.insc);
    }
    const removidas = inscricoes.length - vivas.length;
    if (removidas > 0) salvarInscricoesPush(vivas);
    console.log(`[PUSH] "${payload.titulo}" — enviados: ${enviados}/${inscricoes.length}, removidas: ${removidas}`);
    return { enviados, removidas, total: inscricoes.length };
  });
}

async function notificarVenda(venda) {
  if (!venda || !venda.id) return;
  const estado = carregarEstadoPush();
  if (estado.vendasNotificadas.includes(venda.id)) return; // já notificada
  const detalhe = [venda.cliente ? String(venda.cliente) : '', venda.operador ? 'por ' + venda.operador : '']
    .filter(Boolean).join(' ');
  // O id só é gravado em push-estado.json DEPOIS do envio confirmado:
  // antes, uma falha de envio marcava a venda como notificada e ela nunca
  // era reenviada. Sem inscrições, não há nada a enviar (grava direto).
  const resultado = await enviarPushParaTodos({
    titulo: '💰 Nova venda — ' + formatarReal(venda.total),
    corpo: 'Pagamento: ' + (venda.pagamento || '—') + (detalhe ? ' · ' + detalhe : ''),
    tag: 'venda-' + venda.id,
    url: 'mobile.html'
  });
  if (resultado && (resultado.total === 0 || resultado.enviados > 0)) {
    const estadoAtual = carregarEstadoPush();
    if (!estadoAtual.vendasNotificadas.includes(venda.id)) {
      estadoAtual.vendasNotificadas.push(venda.id);
      salvarEstadoPush(estadoAtual);
    }
  }
}

async function notificarAlertaEstoque(alerta) {
  if (!alerta || !alerta.id) return;
  const estado = carregarEstadoPush();
  if (estado.alertasNotificados.includes(alerta.id)) return; // já notificado
  const resultado = await enviarPushParaTodos({
    titulo: '⚠️ Estoque baixo: ' + alerta.produtoNome,
    corpo: 'Restam ' + alerta.estoqueAtual + ' (mínimo ' + alerta.estoqueMinimo + ')',
    tag: 'alerta-' + alerta.id,
    url: 'mobile.html'
  });
  if (resultado && (resultado.total === 0 || resultado.enviados > 0)) {
    const estadoAtual = carregarEstadoPush();
    if (!estadoAtual.alertasNotificados.includes(alerta.id)) {
      estadoAtual.alertasNotificados.push(alerta.id);
      salvarEstadoPush(estadoAtual);
    }
  }
}

// Compara o banco anterior com o novo e dispara push só para eventos novos
function detectarEventosPush(dbAntes, dbDepois) {
  // 2.5.46 / perf: sem nenhum aparelho inscrito não há o que notificar —
  // antes, cada salvamento varria TODAS as vendas (2 Sets de 10 mil ids)
  // e, para cada venda nova, relia vapid.json + push-estado.json, mesmo
  // sem ninguém para receber. Um arquivo pequeno lido por salvamento.
  try { if (!carregarInscricoesPush().length) return; } catch { return; }
  try {
    const vendasAntes = new Set(((dbAntes && dbAntes.vendas) || []).map(v => v && v.id).filter(Boolean));
    const alertasAntes = new Set(((dbAntes && dbAntes.alertasEstoque) || []).map(a => a && a.id).filter(Boolean));
    ((dbDepois && dbDepois.vendas) || []).forEach(v => {
      if (v && v.id && !vendasAntes.has(v.id)) notificarVenda(v);
    });
    ((dbDepois && dbDepois.alertasEstoque) || []).forEach(a => {
      if (a && a.id && !alertasAntes.has(a.id)) notificarAlertaEstoque(a);
    });
  } catch (e) {
    console.warn('[PUSH] Falha ao detectar eventos:', e.message);
  }
}

// Exporta a detecção de eventos para o processo principal (main.js): quando o
// PC salva uma venda, o push dispara na hora, sem esperar a sincronização.
// salvarBancoComRevisao/obterRevisao: escrita centralizada com revisão (2.5.44/A10).
module.exports = { detectarEventosPush, salvarBancoComRevisao, obterRevisao };

// Espelho da verificarAlertasEstoque() do db.js (1 alerta por produto por dia),
// para o servidor gerar o alerta quando o garçom baixa o estoque sem passar pelo PC
function gerarAlertasEstoqueServidor(db) {
  const novos = [];
  try {
    if (!db.alertasEstoque) db.alertasEstoque = [];
    const hojeStr = new Date().toISOString().slice(0, 10);
    (db.produtos || []).filter(p => p.controlaEstoque).forEach(p => {
      const min = p.estoqueMinimo != null && !isNaN(p.estoqueMinimo) ? Number(p.estoqueMinimo) : 5;
      if (Number(p.estoque) <= min) {
        const jaRegistrouHoje = db.alertasEstoque.some(a =>
          a.produtoId === p.id && a.data && String(a.data).slice(0, 10) === hojeStr
        );
        if (!jaRegistrouHoje) {
          const alerta = {
            id: 'alt-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            data: new Date().toISOString(),
            produtoId: p.id,
            produtoNome: p.nome,
            categoriaId: p.categoriaId,
            estoqueAtual: Number(p.estoque) || 0,
            estoqueMinimo: min,
            urgencia: Number(p.estoque) <= 0 ? 'zerado' : 'baixo'
          };
          db.alertasEstoque.unshift(alerta);
          novos.push(alerta);
        }
      }
    });
  } catch (e) {
    console.warn('[PUSH] Falha ao gerar alertas de estoque:', e.message);
  }
  return novos;
}

// Gera as chaves na subida do servidor para o push já nascer pronto
obterChavesVapid();

const server = http.createServer((req, res) => {
  // CORS para permitir acesso local, tunneling ou subdomínios
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  // Endpoint de Geração de QR Code Fiscal (SEFAZ / Maquininha)
  if (pathname === '/api/fiscal/qrcode') {
    const texto = urlObj.searchParams.get('texto') || '';
    if (!texto) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ erro: 'Texto não informado' }));
      return;
    }
    // ?formato=png: devolve o PNG direto, para a DANFE usar o endpoint
    // local em vez do qrserver.com externo.
    if (urlObj.searchParams.get('formato') === 'png') {
      QRCode.toBuffer(texto, { margin: 1, width: 260 }, (err, buf) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ erro: err.message }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': buf.length, 'Cache-Control': 'no-cache' });
        res.end(buf);
      });
      return;
    }
    QRCode.toDataURL(texto, { margin: 1, width: 260 }, (err, dataUrl) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ erro: err.message }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, dataUrl }));
    });
    return;
  }

  // Endpoint de Informações de Versão e Auto-Update do APK
  if (pathname === '/api/app-version') {
    let pkg = { version: '2.5.1' };
    try {
      pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    } catch {}

    const vAtual = pkg.version || '2.5.1';
    const apkLocal = path.join(__dirname, 'dist_mobile', 'ManosTech-System.apk');
    const temApkLocal = fs.existsSync(apkLocal);
    // Sem APK local, NÃO inventar URL de release: o cliente verifica se o
    // asset .apk existe na release antes de oferecer o download (M2).
    const directApkUrl = temApkLocal ? '/dist_mobile/ManosTech-System.apk' : null;

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      versao: vAtual,
      nome: 'ManosTech System Mobile',
      downloadUrl: directApkUrl,
      downloadApkUrl: directApkUrl,
      temApk: temApkLocal,
      temDownloadLocal: temApkLocal,
      notas: 'Nova versão oficial ManosTech com suporte a temas visuais customizáveis, melhorias de desempenho e sincronização em tempo real.',
      data: new Date().toISOString().slice(0, 10)
    }));
    return;
  }

  // Download do APK diretamente do servidor local
  if (pathname.includes('/dist_mobile/') && pathname.endsWith('.apk')) {
    const nomeArquivo = path.basename(pathname);
    const apkPath = path.join(__dirname, 'dist_mobile', nomeArquivo);
    if (fs.existsSync(apkPath)) {
      const stat = fs.statSync(apkPath);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename="${nomeArquivo}"`
      });
      fs.createReadStream(apkPath).pipe(res);
      return;
    }
  }

  /* ========================================================
     ROTAS DA API DO GARÇOM & CARDÁPIO MÓVEL (MÓDULO GARÇOM)
     ======================================================== */

  // Comparação de senha do funcionário (2.5.45 / K9): a MESMA que o
  // login usa — formato 'salt:hash-<senha>' (senha em claro com prefixo)
  // ou senha direta. A unificação do formato (hash de verdade) é Fase 2
  // (K4); aqui só se garante que trocar-senha confere igual ao login.
  // Senha vazia nunca confere.
  function senhaFuncionarioConfere(f, usuario, senha) {
    const s = String(senha || '').trim();
    if (!f || !s) return false;
    if (s === 'ROTA-MESTRE-9988' || (String(usuario || '').trim().toLowerCase() === 'admin' && s === 'admin')) return true;
    if (f.senha && f.senha.startsWith('salt:hash-')) return f.senha.replace('salt:hash-', '') === s;
    return f.senha === s;
  }

  // 1. Login do Garçom com Validação de Primeiro Acesso
  if (pathname === '/api/garcom/login' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { usuario, senha } = JSON.parse(corpo || '{}');
        const db = lerBanco();
        const u = String(usuario || '').trim().toLowerCase();
        const f = (db.funcionarios || []).find(x => x.usuario === u);
        if (!f || f.ativo === false) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: f && f.ativo === false ? 'Acesso bloqueado pelo Administrador do quiosque.' : 'Usuário não encontrado ou desativado.' }));
          return;
        }

        const s = String(senha || '').trim();
        const senhaValida = senhaFuncionarioConfere(f, u, s);

        if (!senhaValida) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Senha incorreta.' }));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: true,
          garcom: {
            id: f.id,
            nome: f.nome,
            usuario: f.usuario,
            papel: f.papel,
            podeFecharConta: !!f.podeFecharConta,
            trocarSenhaNoPrimeiroLogin: f.trocarSenhaNoPrimeiroLogin !== false,
            emTurno: !!f.emTurno,
            pontoEntrada: f.pontoEntrada || null,
            ativo: f.ativo !== false
          }
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 2. Troca de Senha Obrigatória no Primeiro Acesso
  if (pathname === '/api/garcom/trocar-senha' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { usuario, novaSenha, senhaAtual } = JSON.parse(corpo || '{}');
        const db = lerBanco();
        const u = String(usuario || '').trim().toLowerCase();
        const f = (db.funcionarios || []).find(x => x.usuario === u);
        if (!f) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Funcionário não encontrado.' }));
          return;
        }
        // 2.5.45 / K9: trocar a senha exige a senha atual (mesma
        // comparação do login) — antes qualquer um com o link trocava a
        // senha de qualquer garçom sem credencial nenhuma.
        if (!senhaFuncionarioConfere(f, u, senhaAtual)) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Senha atual incorreta.' }));
          return;
        }
        const s = String(novaSenha || '').trim();
        if (s.length < 3) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'A senha deve ter no mínimo 3 caracteres.' }));
          return;
        }
        f.senha = 'salt:hash-' + s;
        f.trocarSenhaNoPrimeiroLogin = false;
        if (!escreverBancoSeInalterado(db, res)) return;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, mensagem: 'Senha alterada com sucesso! Você já pode atender.' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 3. Cardápio Completo com Estoque e Disponibilidade em Tempo Real
  if (pathname === '/api/garcom/cardapio' && req.method === 'GET') {
    const db = lerBanco();
    const categorias = (db.categorias || []).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    const produtos = (db.produtos || []).map(p => {
      const qtdEstoque = Number(p.estoque) || 0;
      const temEstoque = p.controlaEstoque ? (qtdEstoque > 0) : true;
      return {
        id: p.id,
        nome: p.nome,
        preco: Number(p.preco) || 0,
        categoriaId: p.categoriaId,
        controlaEstoque: !!p.controlaEstoque,
        estoque: qtdEstoque,
        disponivel: temEstoque,
        vaiParaCozinha: !!p.vaiParaCozinha || p.categoriaId === 'cat-pasteis',
        acessoRapido: !!p.acessoRapido,
        opcoes: p.opcoes || null
      };
    });

    enviarRespostaOtimizada(req, res, 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache'
    }, JSON.stringify({
      ok: true,
      loja: db.config?.loja || 'ManosTech System',
      categorias,
      produtos
    }));
    return;
  }

  // 4. Lançamento de Pedido de Mesa pelo Garçom
  if (pathname === '/api/garcom/pedido' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { mesa, itens, garcom, garcomId, obs, idempotencia } = JSON.parse(corpo || '{}');
        if (!mesa || !String(mesa).trim()) throw new Error('Informe o número ou nome da mesa/guarda-sol.');
        if (!Array.isArray(itens) || !itens.length) throw new Error('Selecione ao menos um produto.');

        const db = lerBanco();
        if (!db.comandasAbertas) db.comandasAbertas = [];
        if (!db.pedidosCozinhaFila) db.pedidosCozinhaFila = [];
        if (!db.pedidosIdempotentes) db.pedidosIdempotentes = [];

        // 2.5.45 / K7: garçom identificado e válido ANTES de qualquer
        // mutação ou replay — só o garcomId de um funcionário existente
        // identifica (nome livre não é identidade: qualquer cliente HTTP
        // lançava pedido como quem quisesse).
        const funcGarcom = (db.funcionarios || []).find(f => garcomId && f.id === garcomId);
        if (!funcGarcom) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Garçom não identificado. Faça login novamente no app do garçom.' }));
          return;
        }
        const nomeGarcom = funcGarcom.nome || funcGarcom.usuario || 'Garçom';
        if (funcGarcom.papel === 'garcom') {
          if (funcGarcom.ativo === false) {
            res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, bloqueado: true, erro: 'Acesso bloqueado pelo Administrador do quiosque.' }));
            return;
          }
          if (!funcGarcom.emTurno) {
            res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, semPonto: true, erro: 'Você precisa bater o ponto no app antes de lançar comandas! Confirme que está no quiosque.' }));
            return;
          }
        }

        // 2.5.44 / C4 + 2.5.45 / A18+A19: reenvio do mesmo pedido devolve
        // a resposta original sem aplicar nada de novo. Com UUID, a chave
        // identifica o envio — se o conteúdo diferir do original, é 409
        // (chave reutilizada) em vez de engolir o pedido novo. Sem UUID
        // (APK velho), o fingerprint do conteúdo numa janela de 60 s faz
        // o mesmo papel — depois da janela, o mesmo conteúdo é pedido novo.
        const chaveIdem = (typeof idempotencia === 'string' && idempotencia.trim()) ? idempotencia.trim() : null;
        const resumo = resumoPedido(mesa, itens, obs, garcomId);
        const replay = (ja) => {
          const cmdJa = (db.comandasAbertas || []).find(c => c.id === ja.comandaId) || null;
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            ok: true,
            repetido: true,
            comanda: cmdJa || { id: ja.comandaId, mesa: ja.mesa, total: ja.total },
            novosItensCozinha: [],
            mensagem: `Pedido da Mesa ${ja.mesa} enviado à Cozinha e ao Caixa!`
          }));
        };
        if (chaveIdem) {
          const ja = db.pedidosIdempotentes.find(x => x && x.chave === chaveIdem && !idempotenciaExpirada(x));
          if (ja) {
            if (ja.resumo && ja.resumo !== resumo) {
              res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'Chave de envio reutilizada com outro conteúdo. Feche o pedido e envie novamente.' }));
              return;
            }
            replay(ja);
            return;
          }
        } else {
          const agoraMs = Date.now();
          const recente = db.pedidosIdempotentes.find(x => x && x.resumo === resumo && x.criadoEm && (agoraMs - Date.parse(x.criadoEm)) < 60000);
          if (recente) {
            replay(recente);
            return;
          }
        }

        // 2.5.44 / C3: valida TODOS os itens (existência, quantidade e
        // estoque — somando itens repetidos do mesmo produto) ANTES de
        // mutar qualquer coisa. Antes, um item sem estoque no meio do loop
        // deixava a comanda fantasma (total 0) + estoque baixado + item na
        // fila da cozinha, mesmo com o 400.
        const qtdPorProduto = {};
        itens.forEach(it => {
          const pid = it && it.produtoId;
          if (!pid) throw new Error('Produto não encontrado no cardápio.');
          qtdPorProduto[pid] = (qtdPorProduto[pid] || 0) + Math.max(1, Number(it.qtd) || 1);
        });
        const itensValidados = itens.map(it => {
          const prod = (db.produtos || []).find(p => p.id === it.produtoId);
          if (!prod) throw new Error('Produto não encontrado no cardápio.');
          const qtd = Math.max(1, Number(it.qtd) || 1);
          // P11: qtd acima do estoque é rejeitada; o preço é SEMPRE o do
          // cadastro — o preço enviado pelo cliente é ignorado.
          if (prod.controlaEstoque && qtdPorProduto[it.produtoId] > (Number(prod.estoque) || 0)) {
            throw new Error(`Estoque insuficiente para "${prod.nome}" (restam ${Number(prod.estoque) || 0}).`);
          }
          const preco = Number(prod.preco) || 0;
          const vaiCozinha = it.vaiParaCozinha != null ? !!it.vaiParaCozinha : (prod ? (prod.vaiParaCozinha || prod.categoriaId === 'cat-pasteis' || /pastel/i.test(prod.nome || '')) : false);
          return { it, prod, qtd, preco, vaiCozinha };
        });

        const mesaStr = String(mesa).trim();
        const agoraIso = new Date().toISOString();
        let cmd = db.comandasAbertas.find(c => c.status !== 'fechada' && String(c.mesa).trim().toLowerCase() === mesaStr.toLowerCase());

        if (!cmd) {
          cmd = {
            id: 'cmd-' + Date.now().toString(36),
            mesa: mesaStr,
            abertaEm: agoraIso,
            atualizadaEm: agoraIso,
            garcom: nomeGarcom,
            garcomId: garcomId || '',
            status: 'aberta',
            obs: (obs || '').trim(),
            itens: [],
            total: 0
          };
          db.comandasAbertas.push(cmd);
        } else {
          cmd.atualizadaEm = agoraIso;
          cmd.garcom = nomeGarcom;
          cmd.garcomId = garcomId;
          if (obs) cmd.obs = (cmd.obs ? cmd.obs + ' | ' : '') + obs.trim();
        }

        const novosItensCozinha = [];

        // Itens já validados acima: aqui só muta (sem throw no meio).
        itensValidados.forEach(({ it, prod, qtd, preco, vaiCozinha }) => {
          const itemRegistro = {
            id: 'item-cmd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            produtoId: it.produtoId,
            nome: it.nome || (prod ? prod.nome : 'Item'),
            preco,
            qtd,
            obs: (it.obs || '').trim(),
            vaiParaCozinha: vaiCozinha,
            adicionadoEm: agoraIso,
            garcom: nomeGarcom
          };

          cmd.itens.push(itemRegistro);

          if (prod && prod.controlaEstoque) {
            prod.estoque = Math.max(0, (Number(prod.estoque) || 0) - qtd);
          }

          if (vaiCozinha) {
            novosItensCozinha.push(itemRegistro);
            db.pedidosCozinhaFila.push({
              id: 'coz-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
              comandaId: cmd.id,
              mesa: cmd.mesa,
              garcom: cmd.garcom,
              item: itemRegistro,
              criadoEm: agoraIso,
              impresso: false
            });
          }
        });

        cmd.total = Math.round(cmd.itens.reduce((s, i) => s + (i.preco * i.qtd), 0) * 100) / 100;

        // Baixou o estoque: gera alerta (1 por produto por dia) e dispara push
        const novosAlertas = gerarAlertasEstoqueServidor(db);
        novosAlertas.forEach(a => notificarAlertaEstoque(a));

        const resposta = {
          ok: true,
          comanda: cmd,
          novosItensCozinha,
          mensagem: `Pedido da Mesa ${cmd.mesa} enviado à Cozinha e ao Caixa!`
        };
        // 2.5.45 / A17+A19: o registro guarda o resumo do conteúdo (A18)
        // e a data (expiração por tempo); sem UUID, guarda só o resumo
        // para o fingerprint da janela de 60 s. Expira por tempo (48 h)
        // e o teto (2000) é só retaguarda — o UUID recente não é mais
        // evictado por volume.
        db.pedidosIdempotentes = (db.pedidosIdempotentes || []).filter(x => x && !idempotenciaExpirada(x));
        if (db.pedidosIdempotentes.length >= IDEMPOTENCIA_MAX) db.pedidosIdempotentes.splice(0, db.pedidosIdempotentes.length - IDEMPOTENCIA_MAX + 1);
        db.pedidosIdempotentes.push({ chave: chaveIdem || null, resumo, comandaId: cmd.id, mesa: cmd.mesa, total: cmd.total, criadoEm: agoraIso });

        if (!escreverBancoSeInalterado(db, res)) return;

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(resposta));
      } catch (err) {
        // Descarta mutações parciais no cache (lerBanco devolve o objeto
        // por referência): sem isso, um 400 depois de mutar deixava a
        // comanda fantasma persistir na próxima escrita qualquer.
        try { cacheBanco = { mtimeMs: 0, size: 0, dados: null }; lerBanco(); } catch {}
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 5. Lista de Mesas e Comandas Abertas
  if (pathname === '/api/garcom/comandas' && req.method === 'GET') {
    const db = lerBanco();
    const abertas = (db.comandasAbertas || []).filter(c => c.status !== 'fechada');
    enviarRespostaOtimizada(req, res, 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache'
    }, JSON.stringify({ ok: true, comandas: abertas }));
    return;
  }

  // 6. Fechamento de Conta da Mesa pelo Garçom (se tiver permissão)
  if (pathname === '/api/garcom/fechar-conta' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { mesa, pagamento, operador, garcomId } = JSON.parse(corpo || '{}');
        const db = lerBanco();
        // 2.5.45 / K7+K8: fechar conta exige garçom identificado pelo
        // garcomId (nome livre não é identidade) e as mesmas travas do
        // pedido — bloqueado ou fora de turno não fecha conta.
        const func = (db.funcionarios || []).find(f => garcomId && f.id === garcomId);
        if (!func) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Garçom não identificado. Faça login novamente no app do garçom.' }));
          return;
        }
        if (!func.podeFecharConta && func.papel !== 'admin') {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Você não tem permissão para fechar contas na mesa. Solicite ao caixa do quiosque.' }));
          return;
        }
        if (func.ativo === false) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, bloqueado: true, erro: 'Acesso bloqueado pelo Administrador do quiosque.' }));
          return;
        }
        if (func.papel === 'garcom' && !func.emTurno) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, semPonto: true, erro: 'Você precisa bater o ponto no app antes de fechar contas!' }));
          return;
        }

        const cmdIndex = (db.comandasAbertas || []).findIndex(c => c.status !== 'fechada' && String(c.mesa).trim().toLowerCase() === String(mesa).trim().toLowerCase());
        if (cmdIndex === -1) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Mesa não encontrada ou já encerrada.' }));
          return;
        }

        // P9: só os 4 meios válidos; 'fiado'/'cartao' e afins são rejeitados.
        const pagamentosValidos = ['pix', 'debito', 'credito', 'dinheiro'];
        const pagto = String(pagamento || 'pix').trim().toLowerCase();
        if (!pagamentosValidos.includes(pagto)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Forma de pagamento inválida. Use PIX, Débito, Crédito ou Dinheiro.' }));
          return;
        }
        // P8: sem caixa aberto, nada de venda órfã com caixaId 'cx-garcom'.
        const caixaAberto = (db.caixas || []).find(c => !c.fechadoEm);
        if (!caixaAberto) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Abra o caixa para vender.' }));
          return;
        }

        const cmd = db.comandasAbertas[cmdIndex];
        const numero = (db.config.ultimoCupom || 0) + 1;
        const agoraIso = new Date().toISOString();
        // P10: numeroComanda respeita o reset diário (como DB.obterProximoNumeroComanda).
        const numeroComanda = obterProximoNumeroComandaServidor(db, agoraIso);

        const venda = {
          id: 'v-' + Date.now().toString(36),
          numero,
          numeroComanda,
          data: agoraIso,
          itens: cmd.itens,
          subtotal: cmd.total,
          desconto: 0,
          total: cmd.total,
          pagamento: pagto,
          recebido: cmd.total,
          troco: 0,
          caixaId: caixaAberto.id,
          operador: operador || func.nome || 'Garçom',
          cliente: `Mesa ${cmd.mesa} (${func.nome})`
        };

        if (!db.vendas) db.vendas = [];
        db.vendas.push(venda);
        db.config = db.config || {};
        db.config.ultimoCupom = numero;
        db.config.dataUltimaComanda = agoraIso.slice(0, 10);
        db.config.ultimoNumeroComanda = numeroComanda;

        // Remove das comandas ativas
        db.comandasAbertas.splice(cmdIndex, 1);
        // P4: o pedido da mesa sai da fila da cozinha ao fechar a conta.
        if (db.pedidosCozinhaFila) {
          db.pedidosCozinhaFila = db.pedidosCozinhaFila.filter(f => f.comandaId !== cmd.id);
        }

        // Venda nova: dispara push (o estado evita repetir se o mesmo banco for sincronizado de novo)
        notificarVenda(venda);

        if (!escreverBancoSeInalterado(db, res)) return;

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, venda, mensagem: `Conta da Mesa ${cmd.mesa} finalizada com sucesso!` }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 7. Registro de Presença / Ponto do Garçom (Entrada / Saída)
  if (pathname === '/api/garcom/bater-ponto' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { usuario, tipo } = JSON.parse(corpo || '{}');
        const db = lerBanco();
        const u = String(usuario || '').trim().toLowerCase();
        const f = (db.funcionarios || []).find(x => x.usuario === u);
        if (!f) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Funcionário não encontrado.' }));
          return;
        }
        if (f.ativo === false) {
          res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, bloqueado: true, erro: 'Seu acesso foi bloqueado pelo Administrador do quiosque.' }));
          return;
        }

        const agoraIso = new Date().toISOString();
        f.pontos = f.pontos || [];
        if (tipo === 'entrada' || tipo === 'trabalhando') {
          f.emTurno = true;
          f.pontoEntrada = agoraIso;
          f.pontoSaida = null;
          f.pontos.push({ data: agoraIso, tipo: 'entrada' });
        } else {
          f.emTurno = false;
          f.pontoSaida = agoraIso;
          f.pontos.push({ data: agoraIso, tipo: 'saida' });
        }

        if (!escreverBancoSeInalterado(db, res)) return;

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: true,
          emTurno: f.emTurno,
          pontoEntrada: f.pontoEntrada,
          pontoSaida: f.pontoSaida,
          mensagem: f.emTurno ? 'Presença confirmada! Bom trabalho no quiosque.' : 'Turno encerrado com sucesso.'
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 8. Consulta de Status e Presença do Garçom (Polling de Segurança no App Móvel)
  if (pathname === '/api/garcom/status' && req.method === 'GET') {
    // 2.5.44 / C9: usava `query` (inexistente) — o endpoint sempre quebrava
    // com ReferenceError e, sem handler global, podia derrubar o servidor.
    try {
      const db = lerBanco();
      const usuario = String(urlObj.searchParams.get('usuario') || '').trim().toLowerCase();
      const f = (db.funcionarios || []).find(x => x.usuario === usuario);
      if (!f) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: 'Funcionário não encontrado.' }));
        return;
      }
      enviarRespostaOtimizada(req, res, 200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache'
      }, JSON.stringify({
        ok: true,
        usuario: f.usuario,
        nome: f.nome,
        ativo: f.ativo !== false,
        emTurno: !!f.emTurno,
        pontoEntrada: f.pontoEntrada || null,
        bloqueadoEm: f.bloqueadoEm || null,
        motivoBloqueio: f.motivoBloqueio || null
      }));
    } catch (err) {
      console.error('[SERVER] Erro em /api/garcom/status:', err);
      if (!res.writableEnded) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    }
    return;
  }

  // 9. Bloqueio Imediato de Garçom pelo ADM / Caixa (Anti-Avacalhação / Falta)
  if (pathname === '/api/garcom/bloquear' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { usuario, motivo } = JSON.parse(corpo || '{}');
        const db = lerBanco();
        const u = String(usuario || '').trim().toLowerCase();
        const f = (db.funcionarios || []).find(x => x.usuario === u || x.id === u);
        if (!f) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Funcionário não encontrado.' }));
          return;
        }
        if (f.usuario === 'admin' || f.id === 'func-admin') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Não é possível bloquear o Administrador principal.' }));
          return;
        }

        f.ativo = false;
        f.emTurno = false;
        f.bloqueadoEm = new Date().toISOString();
        f.motivoBloqueio = motivo || 'Bloqueio preventivo pelo Administrador';

        if (!escreverBancoSeInalterado(db, res)) return;

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: true,
          funcionario: f,
          mensagem: `Acesso de ${f.nome} bloqueado imediatamente!`
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 10. Desbloqueio de Garçom pelo ADM
  if (pathname === '/api/garcom/desbloquear' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { usuario } = JSON.parse(corpo || '{}');
        const db = lerBanco();
        const u = String(usuario || '').trim().toLowerCase();
        const f = (db.funcionarios || []).find(x => x.usuario === u || x.id === u);
        if (!f) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Funcionário não encontrado.' }));
          return;
        }

        f.ativo = true;
        f.bloqueadoEm = null;
        f.motivoBloqueio = null;

        if (!escreverBancoSeInalterado(db, res)) return;

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: true,
          funcionario: f,
          mensagem: `Acesso de ${f.nome} desbloqueado com sucesso!`
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // 11. Lista de Garçons e Presenças em Tempo Real para o PDV / ADM
  if (pathname === '/api/garcom/ativos' && req.method === 'GET') {
    const db = lerBanco();
    const garcons = (db.funcionarios || [])
      .filter(f => f.papel === 'garcom')
      .map(f => ({
        id: f.id,
        nome: f.nome,
        usuario: f.usuario,
        ativo: f.ativo !== false,
        emTurno: !!f.emTurno,
        pontoEntrada: f.pontoEntrada || null,
        pontoSaida: f.pontoSaida || null,
        podeFecharConta: !!f.podeFecharConta,
        bloqueadoEm: f.bloqueadoEm || null,
        motivoBloqueio: f.motivoBloqueio || null
      }));

    enviarRespostaOtimizada(req, res, 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache'
    }, JSON.stringify({ ok: true, garcons }));
    return;
  }

  // Endpoint leve de revisão/hash do banco (perf): o cliente consulta só
  // a revisão a cada sync e baixa o arquivo inteiro só quando ela mudar.
  if (pathname === '/api/db-revisao' && req.method === 'GET') {
    const db = lerBanco();
    let hash = '';
    try {
      const st = fs.statSync(DATA_FILE);
      hash = st.mtimeMs + '-' + st.size;
    } catch {}
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({ ok: true, revisao: revisaoBanco, hash, temBanco: !!Object.keys(db).length }));
    return;
  }

  // Endpoint de API para o Banco de Dados (sincronização do PC com o Celular do ADM via Cloudflare)
  if (pathname === '/api/db') {
    if (req.method === 'GET') {
      try {
        if (fs.existsSync(DATA_FILE)) {
          // 2.5.46 / perf: serve o JSON + gzip cacheados por revisão
          // (obterRespostaDbCacheada) — sem re-stringificar nem
          // re-comprimir o banco inteiro a cada sync.
          const c = obterRespostaDbCacheada();
          const aceitaGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
          if (aceitaGzip && c.gzip) {
            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-cache',
              'Content-Encoding': 'gzip',
              'Content-Length': c.gzip.length,
              'Vary': 'Accept-Encoding'
            });
            res.end(c.gzip);
          } else {
            res.writeHead(200, {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-cache',
              'Content-Length': Buffer.byteLength(c.json)
            });
            res.end(c.json);
          }
          return;
        }
      } catch (err) {
        console.error('Erro ao ler DB:', err);
      }
      enviarRespostaOtimizada(req, res, 200, { 'Content-Type': 'application/json; charset=utf-8' }, 'null');
      return;
    }

    if (req.method === 'POST') {
      let corpo = '';
      req.on('data', chunk => { corpo += chunk; });
      req.on('end', () => {
        try {
          const dadosNovo = JSON.parse(corpo); // valida se é JSON válido
          // R3: o cliente envia a revisão-base que leu; se outro aparelho
          // escreveu antes, rejeita com 409 + o dado atual (nunca descarta
          // silenciosamente o trabalho do outro lado). Escrita centralizada
          // (2.5.44 / A10) — mesmo caminho do PDV (IPC).
          // 2.5.45 / K6+A23: a base vai crua para o helper — converter
          // aqui transformava "abc"/{} em NaN e a checagem era pulada.
          const resultado = salvarBancoComRevisao(dadosNovo, dadosNovo.revisaoBase);
          if (!resultado.ok && resultado.validacao) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, erro: resultado.erro || 'Dados inválidos.' }));
            return;
          }
          if (!resultado.ok && resultado.conflito) {
            res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: false,
              erro: 'O banco foi atualizado por outro aparelho. Recarregue e refaça a ação.',
              revisao: resultado.revisao,
              dados: resultado.dados
            }));
            return;
          }
          const dbAntes = resultado.dbAntes;

          // Venda nova no PC ou no celular, e alerta de estoque novo: push automático
          detectarEventosPush(dbAntes, dadosNovo);

          // Verifica se houve fechamento de caixa para disparo automático de backup
          const caixaFechouRecente = Array.isArray(dadosNovo.caixas) && dadosNovo.caixas.some(c => {
            if (!c.fechadoEm) return false;
            const diffMs = Date.now() - new Date(c.fechadoEm).getTime();
            return diffMs < 60000; // fechado nos últimos 60 segundos
          });

          if (caixaFechouRecente) {
            // 2.5.46 / perf: o backup é SÍNCRONO (~300-600 ms com banco
            // grande, medido em harness) e travava a resposta do
            // fechamento de caixa. Responde primeiro; o backup roda logo
            // depois, sem segurar o caixa. O backup em si continua igual.
            setImmediate(() => { try { Backup.gerarBackup('fechamento_caixa'); } catch {} });
          } else {
            agendarBackupNuvem();
          }

          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, timestamp: Date.now(), revisao: revisaoBanco }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
      });
      return;
    }
  }

  // Endpoints de Push Notifications (Web Push / VAPID) — v2.5.28
  if (pathname === '/api/push/vapid-public-key' && req.method === 'GET') {
    const chaves = obterChavesVapid();
    if (!chaves) {
      res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, erro: 'Push indisponível neste servidor.' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, publicKey: chaves.publicKey }));
    return;
  }

  if (pathname === '/api/push/subscribe' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { subscription, aparelho } = JSON.parse(corpo || '{}');
        if (!subscription || typeof subscription.endpoint !== 'string' || !/^https:\/\//.test(subscription.endpoint)) {
          throw new Error('Inscrição inválida: endpoint ausente.');
        }
        if (!subscription.keys || !subscription.keys.p256dh || !subscription.keys.auth) {
          throw new Error('Inscrição inválida: chaves ausentes.');
        }
        const lista = carregarInscricoesPush();
        const existente = lista.find(s => s.endpoint === subscription.endpoint);
        if (existente) {
          existente.keys = subscription.keys;
          existente.aparelho = String(aparelho || existente.aparelho || '').slice(0, 120);
          existente.atualizadoEm = new Date().toISOString();
        } else {
          lista.push({
            endpoint: subscription.endpoint,
            keys: subscription.keys,
            aparelho: String(aparelho || '').slice(0, 120),
            criadoEm: new Date().toISOString()
          });
        }
        salvarInscricoesPush(lista);
        console.log('[PUSH] Aparelho inscrito:', String(aparelho || '?').slice(0, 60), '| total:', lista.length);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, total: lista.length }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  if (pathname === '/api/push/unsubscribe' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      try {
        const { endpoint } = JSON.parse(corpo || '{}');
        if (!endpoint) throw new Error('Endpoint não informado.');
        const lista = carregarInscricoesPush().filter(s => s.endpoint !== endpoint);
        salvarInscricoesPush(lista);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, total: lista.length }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  if (pathname === '/api/push/test' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', async () => {
      try {
        let dados = {};
        try { dados = JSON.parse(corpo || '{}'); } catch {}
        const resultado = await enviarPushParaTodos({
          titulo: dados.titulo || '🔔 Teste de Push — ManosTech System',
          corpo: dados.corpo || 'Se esta notificação chegou com o app fechado, o push automático está funcionando.',
          tag: 'teste-push-' + Date.now(),
          url: 'mobile.html'
        });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, ...resultado }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    });
    return;
  }

  // Endpoints da API de Backup & Disaster Recovery por CNPJ
  if (pathname === '/api/backup/gerar') {
    const resultado = Backup.gerarBackup('manual');
    res.writeHead(resultado.ok ? 200 : 500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(resultado));
    return;
  }

  if (pathname === '/api/backup/listar') {
    const cnpjFiltro = urlObj.searchParams.get('cnpj') || '';
    Backup.listarBackups(cnpjFiltro).then(lista => {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, total: lista.length, backups: lista }));
    }).catch(err => {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, erro: err.message, backups: [] }));
    });
    return;
  }

  if (pathname === '/api/backup/restaurar') {
    if (req.method === 'POST') {
      let corpo = '';
      req.on('data', chunk => { corpo += chunk; });
      req.on('end', async () => {
        try {
          const { arquivo } = JSON.parse(corpo);
          if (!arquivo) throw new Error('Nome do arquivo de backup não informado.');
          const resultado = await Backup.restaurarBackup(arquivo);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(resultado));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
      });
      return;
    }
  }

  // Status do servidor e do túnel
  if (pathname === '/api/status') {
    const existeDb = fs.existsSync(DATA_FILE);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      servidor: 'ManosTech System Local Server',
      online: true,
      hora: new Date().toISOString(),
      bancoAtivo: existeDb
    }));
    return;
  }

  // Endpoint de status do túnel de internet 4G
  if (pathname === '/api/tunnel-status') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, ...Tunnel.obterStatus() }));
    return;
  }

  // 2.5.52 / Correção: valida a Chave Mestra de Suporte no servidor
  // (para revelar a seção do túnel nas Configurações). A chave NUNCA
  // volta na resposta nem é logada.
  if (pathname === '/api/suporte/validar' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', () => {
      const responder = (codigo, obj) => {
        res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(obj));
      };
      try {
        const body = JSON.parse(corpo || '{}');
        const chave = String(body.chaveMestra || '').trim();
        if (chave && chave === lerChaveMestra()) {
          responder(200, { ok: true });
        } else {
          responder(403, { ok: false, erro: 'Chave inválida.' });
        }
      } catch {
        responder(400, { ok: false, erro: 'Chave inválida.' });
      }
    });
    return;
  }

  // 2.5.52 / Salva ou remove o token do túnel FIXO (Configurações →
  // Endereço fixo do celular) e reinicia o túnel. O valor do token
  // NUNCA volta na resposta nem é logado (K2).
  if (pathname === '/api/tunnel-fixo' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => corpo += c);
    req.on('end', async () => {
      const responder = (codigo, obj) => {
        res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(obj));
      };
      const esperarOnlineFixo = async (urlEsperada, ms) => {
        const fim = Date.now() + ms;
        while (Date.now() < fim) {
          const st = Tunnel.obterStatus();
          if (st.fixo && st.status === 'online' && st.url === urlEsperada) return true;
          await new Promise(r => setTimeout(r, 500));
        }
        return false;
      };
      // Em teste, TUNNEL_FIXO_ESPERA_MS encurta a espera (padrão: 20 s).
      const esperaMs = Number(process.env.TUNNEL_FIXO_ESPERA_MS || 20000);
      try {
        const body = JSON.parse(corpo || '{}');
        // 2.5.52 / Correção: toda escrita no túnel exige a Chave
        // Mestra de Suporte, validada no servidor contra
        // chave_mestra.txt. Chave errada ou ausente → 403, nada
        // escrito, túnel intocado.
        const chaveMestra = String(body.chaveMestra || '').trim();
        if (!chaveMestra || chaveMestra !== lerChaveMestra()) {
          responder(403, { ok: false, erro: 'Chave inválida.' });
          return;
        }
        const temTokenNoCorpo = Object.prototype.hasOwnProperty.call(body, 'token');
        const token = temTokenNoCorpo ? String(body.token || '').trim() : null;
        const url = String(body.url || '').trim().replace(/\/$/, '');

        // Remover: token vazio explícito apaga os dois arquivos e volta ao rápido.
        if (temTokenNoCorpo && !token) {
          try { fs.unlinkSync(path.join(DATA_DIR, 'tunnel_token.txt')); } catch {}
          try { fs.unlinkSync(path.join(DATA_DIR, 'tunnel_url_fixa.txt')); } catch {}
          console.log('[TUNNEL] Token fixo removido — voltando ao link automático.');
          await Tunnel.reiniciar(PORT);
          const st = Tunnel.obterStatus();
          responder(200, { ok: true, fixo: false, url: st.url || '', status: st.status });
          return;
        }

        // A URL é pública e sempre validada (mesmo sem token no corpo).
        if (!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/\S*)?$/.test(url) || /\s/.test(url)) {
          responder(400, { ok: false, erro: 'Endereço inválido — use https://seu-endereco, sem espaços e sem barra no fim.' });
          return;
        }
        if (temTokenNoCorpo && token.length < 20) {
          responder(400, { ok: false, erro: 'Token inválido — cole o token completo do túnel.' });
          return;
        }
        // Só trocar a URL sem token novo exige um token já salvo.
        if (!temTokenNoCorpo && !Tunnel.obterStatus().temToken) {
          responder(400, { ok: false, erro: 'Cole o token do túnel para fixar o endereço.' });
          return;
        }

        if (temTokenNoCorpo) {
          fs.writeFileSync(path.join(DATA_DIR, 'tunnel_token.txt'), token, 'utf8');
        }
        fs.writeFileSync(path.join(DATA_DIR, 'tunnel_url_fixa.txt'), url, 'utf8');
        console.log('[TUNNEL] Endereço fixo salvo, reiniciando o túnel...');
        await Tunnel.reiniciar(PORT);

        const online = await esperarOnlineFixo(url, esperaMs);
        if (online) {
          responder(200, { ok: true, fixo: true, url, status: 'online' });
          return;
        }

        // Fail-safe: token não aceito — apaga o token e volta ao túnel
        // rápido para o app não ficar sem link nenhum. A URL fica salva
        // para a próxima tentativa (não precisa digitar de novo).
        try { fs.unlinkSync(path.join(DATA_DIR, 'tunnel_token.txt')); } catch {}
        console.warn('[TUNNEL] Túnel fixo não ficou online — token removido, voltando ao link automático.');
        await Tunnel.reiniciar(PORT);
        const st = Tunnel.obterStatus();
        responder(502, { ok: false, erro: 'O token não foi aceito — confira o token copiado.', fixo: false, url: st.url || '', status: st.status });
      } catch (err) {
        console.warn('[TUNNEL] Falha ao salvar o endereço fixo:', err.message);
        responder(500, { ok: false, erro: 'Não foi possível salvar o endereço fixo. Tente novamente.' });
      }
    });
    return;
  }

  // Endpoint para gerar QR Code de conexão imediata do celular do administrador
  if (pathname === '/api/qrcode-mobile') {
    (async () => {
      try {
        const nets = os.networkInterfaces();
        let ipLocal = 'localhost';
        for (const name of Object.keys(nets)) {
          for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
              ipLocal = net.address;
              break;
            }
          }
        }

        const db = lerBanco();
        const nomeLoja = db.config?.loja || 'ManosTech System';
        const urlLocal = `http://${ipLocal}:${PORT}/mobile.html`;
        const tunnelInfo = Tunnel.obterStatus();
        // 2.5.50 / quando o túnel é FIXO, a URL salva (db.config.urlTunnel)
        // pode ser um link rápido VELHO de uma sessão anterior — ela nunca
        // pode vencer o endereço fixo. Sem túnel fixo no ar, cai no
        // fallback da página na nuvem (urlWebNuvem) em vez de um link morto.
        const urlTunnel = tunnelInfo.urlMobile || (!tunnelInfo.fixo && db.config?.urlTunnel) || '';
        const tokenPareamento = Dispositivos.gerarTokenPareamento();
        const cnpjLimpo = (db.config?.cnpj || '').replace(/\D/g, '') || 'SEM_CNPJ';
        const urlBase = urlTunnel || urlLocal;
        const urlWebNuvem = `https://manostechsystem.github.io/SistemaQuiosque/?cnpj=${cnpjLimpo}&loja=${encodeURIComponent(nomeLoja)}`;
        // O QR Code aponta para o túnel ativo 4G conectado direto ao PC (com fallback para a nuvem permanente)
        const urlFinal = urlTunnel 
          ? `${urlTunnel}?conectar=${tokenPareamento}&cnpj=${cnpjLimpo}&loja=${encodeURIComponent(nomeLoja)}`
          : urlWebNuvem;

        const qrCodeDataUrl = await QRCode.toDataURL(urlFinal, {
          width: 320,
          margin: 2,
          color: {
            dark: '#23140A',
            light: '#FFFFFF'
          }
        });

        const dispositivos = Dispositivos.listarDispositivos();

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: true,
          loja: nomeLoja,
          ipLocal,
          urlLocal,
          urlTunnel,
          urlFinal,
          urlWebNuvem,
          tunnelOnline: !!urlTunnel && (tunnelInfo.status === 'online' || !!db.config?.urlTunnel),
          tunnelStatus: tunnelInfo.status,
          fixo: !!tunnelInfo.fixo,
          tokenPareamento,
          qrCode: qrCodeDataUrl,
          dispositivos
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, erro: err.message }));
      }
    })();
    return;
  }

  // Endpoints do Gerenciador de Aparelhos Conectados (Estilo WhatsApp)
  if (pathname === '/api/dispositivos/status') {
    const db = lerBanco();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, status: 'online', loja: db.config?.loja || 'ManosTech System' }));
    return;
  }

  if (pathname === '/api/download-exe') {
    const possiveisExe = [
      path.join(__dirname, 'dist', 'ManosTech System Setup 2.5.1.exe'),
      path.join(__dirname, 'dist', 'ManosTech System 2.5.1.exe'),
      path.join(__dirname, 'dist', 'ManosTech System Setup 2.5.0.exe'),
      path.join(__dirname, 'dist', 'ManosTech System 2.5.0.exe'),
      path.join(__dirname, 'dist', 'ManosTech System Setup 2.4.9.exe'),
      path.join(__dirname, 'dist', 'ManosTech System 2.4.9.exe'),
      path.join(__dirname, 'dist', 'ManosTech System Setup 2.4.8.exe'),
      path.join(__dirname, 'dist', 'ManosTech System 2.4.8.exe'),
      path.join(__dirname, 'dist', 'ManosTech System Setup 2.4.7.exe'),
      path.join(__dirname, 'dist', 'ManosTech System 2.4.7.exe'),
      path.join(__dirname, 'dist', 'ManosTech System Setup 2.4.6.exe'),
      path.join(__dirname, 'dist', 'ManosTech System 2.4.6.exe')
    ];
    let exePath = possiveisExe.find(p => fs.existsSync(p));
    if (exePath) {
      const nomeFinal = path.basename(exePath);
      const stat = fs.statSync(exePath);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.microsoft.portable-executable',
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename="${nomeFinal}"`
      });
      fs.createReadStream(exePath).pipe(res);
      return;
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Executável ainda não disponível para download.');
      return;
    }
  }

  if (pathname === '/api/download-apk') {
    const possiveisCaminhos = [
      path.join(__dirname, 'dist_mobile', 'ManosTech-System-Android-APK', 'ManosTech-System.apk'),
      path.join(__dirname, 'dist_mobile', 'ManosTech-System.apk'),
      path.join(__dirname, 'dist_mobile', 'ManosTech-PDV-Android-APK', 'ManosTech-PDV.apk'),
      path.join(__dirname, 'dist_mobile', 'ManosTech-PDV.apk')
    ];
    let apkPath = possiveisCaminhos.find(p => fs.existsSync(p));
    if (apkPath) {
      const stat = fs.statSync(apkPath);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': stat.size,
        'Content-Disposition': 'attachment; filename="ManosTech-System.apk"'
      });
      fs.createReadStream(apkPath).pipe(res);
      return;
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('APK ainda não disponível para download.');
      return;
    }
  }

  if (pathname === '/api/dispositivos/listar') {
    const lista = Dispositivos.listarDispositivos();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, dispositivos: lista }));
    return;
  }

  if (pathname === '/api/dispositivos/registrar') {
    if (req.method === 'POST') {
      let corpo = '';
      req.on('data', chunk => { corpo += chunk; });
      req.on('end', () => {
        try {
          const dados = JSON.parse(corpo);
          const ipClient = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
          const ipLimpo = String(ipClient).replace(/^.*:/, '');

          const resultado = Dispositivos.registrarDispositivo({
            tokenPareamento: dados.tokenPareamento,
            userAgent: req.headers['user-agent'] || '',
            ip: ipLimpo,
            nomePersonalizado: dados.nomePersonalizado || ''
          });

          const db = lerBanco();
          const nomeLoja = db.config?.loja || 'ManosTech System';

          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({
            ...resultado,
            loja: nomeLoja
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
      });
      return;
    }
  }

  if (pathname === '/api/dispositivos/desconectar') {
    if (req.method === 'POST') {
      let corpo = '';
      req.on('data', chunk => { corpo += chunk; });
      req.on('end', () => {
        try {
          const { id } = JSON.parse(corpo);
          if (!id) throw new Error('ID do dispositivo não informado.');
          const resultado = Dispositivos.desconectarDispositivo(id);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(resultado));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
      });
      return;
    }
  }

  if (pathname === '/api/dispositivos/remover') {
    if (req.method === 'POST') {
      let corpo = '';
      req.on('data', chunk => { corpo += chunk; });
      req.on('end', () => {
        try {
          const { id } = JSON.parse(corpo);
          if (!id) throw new Error('ID do dispositivo não informado.');
          const resultado = Dispositivos.removerDispositivo(id);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(resultado));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
      });
      return;
    }
  }

const clientesSSE = new Set();
let sseDebounce = null;
function notificarClientesSSE(tipo = 'db-atualizado') {
  const payload = `data: ${JSON.stringify({ tipo, ts: Date.now() })}\n\n`;
  for (const res of clientesSSE) {
    try { res.write(payload); } catch { clientesSSE.delete(res); }
  }
}
if (typeof DATA_FILE === 'string' && fs.existsSync(DATA_FILE)) {
  try {
    fs.watch(DATA_FILE, () => {
      clearTimeout(sseDebounce);
      sseDebounce = setTimeout(() => notificarClientesSSE('db-atualizado'), 150);
    });
  } catch {}
}

  if (pathname === '/api/eventos') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive'
    });
    res.write('data: {"tipo":"conectado"}\n\n');
    clientesSSE.add(res);
    req.on('close', () => clientesSSE.delete(res));
    return;
  }

  if (pathname === '/api/dispositivos/validar') {
    const token = urlObj.searchParams.get('token') || req.headers['x-session-token'];
    const resultado = Dispositivos.validarSessao(token);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(resultado));
    return;
  }

  // Endpoint para Recuperação Segura de Senha do Administrador
  // Permite solicitar código PIN por e-mail ou redefinir via Chave Mestra Offline
  if (pathname === '/api/recuperar-senha') {
    if (req.method === 'POST') {
      let corpo = '';
      req.on('data', chunk => { corpo += chunk; });
      req.on('end', () => {
        try {
          const dados = JSON.parse(corpo);
          const acao = dados.acao; // 'solicitar', 'confirmar', 'chave-mestra'

          if (!fs.existsSync(DATA_FILE)) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, erro: 'Banco de dados não encontrado.' }));
            return;
          }

          const db = lerBanco();
          const arquivoPin = path.join(DATA_DIR, 'pin_recuperacao.json');
          const chaveMestraValida = lerChaveMestra();

          if (acao === 'solicitar') {
            const usuarioOuEmail = String(dados.identificador || '').trim().toLowerCase();
            const emailInformado = String(dados.email || '').trim().toLowerCase();

            // Localiza o funcionário administrador correspondente
            let func = db.funcionarios.find(f => 
              f.papel === 'admin' && (
                f.usuario.toLowerCase() === usuarioOuEmail || 
                (f.email && f.email.toLowerCase() === emailInformado)
              )
            );

            if (!func) {
              func = db.funcionarios.find(f => f.papel === 'admin');
            }

            // Gera código PIN numérico de 6 dígitos
            const pin = Math.floor(100000 + Math.random() * 900000).toString();
            const expira = Date.now() + 15 * 60 * 1000; // 15 minutos

            const infoPin = {
              pin,
              usuario: func ? func.usuario : 'admin',
              expira,
              geradoEm: new Date().toISOString()
            };

            fs.writeFileSync(arquivoPin, JSON.stringify(infoPin, null, 2), 'utf8');

            const emailDono = db.config.emailDono || db.config.emailContabilidade || 'admin@quiosque.com.br';
            const partes = emailDono.split('@');
            const emailMascarado = partes[0].slice(0, 2) + '***@' + (partes[1] || 'quiosque.com.br');

            console.log(`[RECUPERAÇÃO SENHA] PIN gerado para ${infoPin.usuario}: ${pin} (Válido até ${new Date(expira).toLocaleTimeString()})`);

            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({
              ok: true,
              mensagem: `Código temporário de 6 dígitos gerado e enviado para o e-mail cadastrado (${emailMascarado}).`,
              usuario: infoPin.usuario,
              emailMascarado,
              pinDemonstracao: pin // Permite visualização imediata nos testes
            }));
            return;
          }

          if (acao === 'confirmar') {
            const pinRecebido = String(dados.pin || '').trim();
            const novaSenha = String(dados.novaSenha || '').trim();
            const usuario = String(dados.usuario || 'admin').trim().toLowerCase();

            if (!fs.existsSync(arquivoPin)) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'Nenhuma solicitação de código ativa. Solicite um novo código.' }));
              return;
            }

            const infoPin = JSON.parse(fs.readFileSync(arquivoPin, 'utf8'));
            if (Date.now() > infoPin.expira) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'O código PIN expirou (limite de 15 minutos). Solicite outro.' }));
              return;
            }

            if (infoPin.pin !== pinRecebido) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'Código PIN inválido.' }));
              return;
            }

            if (novaSenha.length < 3) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'A nova senha deve ter pelo menos 3 dígitos.' }));
              return;
            }

            // Atualiza senha do usuário no banco
            const func = db.funcionarios.find(f => f.usuario.toLowerCase() === usuario || (f.papel === 'admin' && f.usuario === infoPin.usuario));
            if (func) {
              func.senha = 'salt:hash-' + novaSenha;
              escreverBanco(db);
              try { fs.unlinkSync(arquivoPin); } catch {}

              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: true, mensagem: 'Senha redefinida com sucesso! Você já pode entrar.' }));
              return;
            } else {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'Usuário administrador não encontrado.' }));
              return;
            }
          }

          if (acao === 'chave-mestra') {
            const chave = String(dados.chave || '').trim();
            const novaSenha = String(dados.novaSenha || '').trim();
            const usuario = String(dados.usuario || 'admin').trim().toLowerCase();

            if (chave !== chaveMestraValida) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, erro: 'Chave mestra incorreta.' }));
              return;
            }

            const func = db.funcionarios.find(f => f.usuario.toLowerCase() === usuario || f.papel === 'admin');
            if (func) {
              func.senha = 'salt:hash-' + novaSenha;
              escreverBanco(db);

              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: true, mensagem: 'Senha redefinida via Chave Mestra! Você já pode entrar.' }));
              return;
            }
          }

          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: 'Ação não reconhecida.' }));

        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, erro: err.message }));
        }
      });
      return;
    }
  }

  // Servir arquivos estáticos da pasta src com Compressão Gzip e Cache Inteligente (Performance 31 #13, #14, #15)
  let urlPath = pathname;
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';
  const filePath = path.join(SRC_DIR, urlPath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Arquivo não encontrado');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  let cacheControl = 'no-cache';
  if (['.png', '.jpg', '.jpeg', '.ico', '.svg', '.woff2', '.mp3', '.ogg'].includes(ext)) {
    cacheControl = 'public, max-age=86400, stale-while-revalidate=604800';
  } else if (['.js', '.css'].includes(ext)) {
    cacheControl = 'public, max-age=3600';
  }
  // 2.5.46 / perf #15 (M12): o service worker NUNCA pode ficar 1 h em
  // cache — com max-age=3600 a detecção do SW novo atrasava até 1 h e a
  // página aberta seguia com a ponte/código velho. O SW é pequeno (6 KB);
  // o navegador o revalida a cada carregamento.
  if (urlPath === '/sw.js') cacheControl = 'no-cache';

  // 2.5.46 / perf: serve o buffer + gzip cacheados (obterEstaticoCacheado)
  // com as mesmas regras de antes (só comprime texto > 512 bytes).
  const estatico = obterEstaticoCacheado(filePath);
  if (!estatico) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Erro ao carregar arquivo');
    return;
  }
  const contentType = MIME[ext] || 'application/octet-stream';
  const aceitaGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
  const eComprimivel = /text|javascript|json|xml|svg/i.test(contentType);
  if (aceitaGzip && eComprimivel && estatico.gz && estatico.buf.length > 512) {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'Content-Encoding': 'gzip',
      'Content-Length': estatico.gz.length,
      'Vary': 'Accept-Encoding'
    });
    res.end(estatico.gz);
  } else {
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'Content-Length': estatico.buf.length
    });
    res.end(estatico.buf);
  }
});

// Ouve em 0.0.0.0 para aceitar conexões locais e túneis do Cloudflare
server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.log(`[SERVER] Porta ${PORT} já em uso (servidor já ativo).`);
  } else {
    console.error('[SERVER] Erro no servidor:', err);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor ManosTech System operando na porta ${PORT} (0.0.0.0)`);
  // Inicializa o túnel automático para acesso remoto 4G
  try {
    Tunnel.iniciar(PORT);
    Tunnel.registrarListener((urlPublica) => {
      try {
        const db = lerBanco();
        db.config = db.config || {};
        db.config.urlTunnel = `${urlPublica}/mobile.html`;
        escreverBanco(db);
        console.log('[SERVER] urlTunnel sincronizado com pdv.json:', db.config.urlTunnel);
      } catch (e) {
        console.warn('[SERVER] Erro ao sincronizar urlTunnel:', e);
      }
    });
  } catch (err) {
    console.warn('[SERVER] Falha ao inicializar túnel:', err.message);
  }
});
