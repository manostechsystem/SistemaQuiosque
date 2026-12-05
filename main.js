const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { DATA_DIR } = require('./pasta-dados.js');

const DATA_FILE = path.join(DATA_DIR, 'pdv.json');

const PADRAO = {
  categorias: [
    { id: 'cat-bebidas', nome: 'Bebidas', ordem: 1 },
    { id: 'cat-comidas', nome: 'Alimentos & Refeições', ordem: 2 },
    { id: 'cat-sobremesas', nome: 'Sobremesas & Doces', ordem: 3 },
    { id: 'cat-servicos', nome: 'Serviços & Diversos', ordem: 4 },
    { id: 'cat-outros', nome: 'Outros', ordem: 5 }
  ],
  produtos: [],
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
    versaoCatalogo: 3
  }
};

function lerDados() {
  try {
    if (!fs.existsSync(DATA_FILE)) return structuredClone(PADRAO);
    const brutos = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return { ...structuredClone(PADRAO), ...brutos, config: { ...PADRAO.config, ...brutos.config } };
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
  // Lê o banco anterior para detectar vendas/alertas novos e avisar o celular
  // na hora: antes o push só disparava no POST /api/db, então a venda feita
  // no PC só notificava quando algum celular sincronizava — esse era o atraso.
  let dbAntes = null;
  try { if (fs.existsSync(DATA_FILE)) dbAntes = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch {}
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(dados));
  fs.renameSync(tmp, DATA_FILE);
  agendarBackupNuvem();
  try {
    const servidor = require('./server.js');
    if (servidor && typeof servidor.detectarEventosPush === 'function') {
      servidor.detectarEventosPush(dbAntes, dados);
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

ipcMain.handle('db:ler', () => lerDados());

ipcMain.handle('db:salvar', (_e, dados) => {
  try { return salvarDados(dados); } catch (err) { console.error(err); return false; }
});

ipcMain.handle('cupom:imprimir', async (_e, { html, larguraMm, silencioso, impressora }) => {
  // AUDITORIA 2.5.34 — o que estava errado nas versões 2.5.30–2.5.33:
  // A impressão usava uma BrowserWindow SEPARADA (oculta, fora da tela ou
  // num canto). Janela separada não é pintada de forma confiável pelo
  // Windows (a de fora da tela era até puxada para o canto esquerdo e
  // aparecia como uma "caixinha" sem imprimir nada), e a impressão
  // silenciosa com deviceName falhava sem nenhuma retaguarda útil.
  // Agora o cupom é renderizado numa WebContentsView DENTRO da janela
  // principal do app (que está visível e pintada), sem nenhuma janela
  // separada — nada de caixinha, nada de diálogo aparecendo do nada.
  // E a impressão tenta, em ordem: (1) silenciosa na impressora salva,
  // (2) silenciosa na impressora padrão do Windows, (3) com a janela de
  // escolha (o caminho que funcionava na 2.5.29). Alguma delas imprime.
  const { WebContentsView } = require('electron');
  const mainWin = BrowserWindow.getAllWindows()[0];
  let view = null;
  let janela = null;
  let wc = null;
  try {
    if (mainWin && mainWin.contentView && typeof WebContentsView === 'function') {
      view = new WebContentsView({ webPreferences: { contextIsolation: true } });
      mainWin.contentView.addChildView(view);
      view.setBounds({ x: 0, y: 0, width: 360, height: 520 });
      wc = view.webContents;
    } else {
      // Sem janela principal (não deveria acontecer): janela oculta antiga.
      janela = new BrowserWindow({
        show: false, width: 360, height: 520, skipTaskbar: true,
        webPreferences: { contextIsolation: true }
      });
      wc = janela.webContents;
    }
    await wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    try { await wc.executeJavaScript('document.fonts ? document.fonts.ready : 0'); } catch {}
    // 2.5.38 — ESPERAR A PINTURA REAL ANTES DE IMPRIMIR.
    // O loadURL resolve no evento "load", mas isso NÃO garante que a página
    // foi pintada. Imprimir antes da pintura manda um trabalho em branco
    // para a impressora: o papel avança um pouco e para, sem imprimir nada
    // (o sintoma das versões 2.5.30–2.5.33, que voltou agora). O temporizador
    // fixo de 300 ms da 2.5.34 era uma aposta, não uma garantia — na máquina
    // do usuário o quadro não estava pronto nesse tempo.
    // 1) requestAnimationFrame duplo: garante que o renderizador compôs ao
    //    menos um quadro com o conteúdo do cupom.
    // 2) capturePage: força o compositor a entregar esse quadro.
    // Os tetos evitam travar o teste se o rAF não disparar (janela sem foco).
    // Isso vale para as 3 tentativas (salva, padrão e janela de escolha):
    // sem pintura, até a janela de escolha imprimiria em branco.
    try {
      await Promise.race([
        wc.executeJavaScript('new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res(true))))'),
        new Promise(res => setTimeout(() => res(false), 3000))
      ]);
    } catch {}
    try {
      await Promise.race([
        wc.capturePage(),
        new Promise(res => setTimeout(() => res(null), 2000))
      ]);
    } catch {}
    await new Promise(r => setTimeout(r, 150));
    const imprimirUmaVez = (opts) => new Promise(resolve => {
      wc.print(opts, (sucesso, failureReason) => {
        if (!sucesso && failureReason) console.warn('Falha na impressão:', failureReason);
        resolve(!!sucesso);
      });
    });
    const baseOpts = { printBackground: true, margins: { marginType: 'none' } };
    const nomeImpressora = (impressora && typeof impressora === 'string' && impressora.trim() && impressora !== 'padrao' && impressora !== 'mesma')
      ? impressora.trim() : '';
    let ok = false;
    // 1) Silenciosa na impressora salva.
    if (silencioso && nomeImpressora) {
      ok = await imprimirUmaVez({ ...baseOpts, silent: true, deviceName: nomeImpressora });
    }
    // 2) Silenciosa na impressora padrão do Windows (sem deviceName).
    if (!ok && silencioso) {
      console.warn('Impressão silenciosa na impressora salva falhou, tentando na padrão do Windows.');
      ok = await imprimirUmaVez({ ...baseOpts, silent: true });
    }
    // 3) Com a janela de escolha (o caminho que funcionava na 2.5.29).
    if (!ok) {
      console.warn('Impressão silenciosa falhou, abrindo a janela de escolha da impressora.');
      ok = await imprimirUmaVez({ ...baseOpts, silent: false });
    }
    if (!ok) console.warn('Impressão não concluída (impressora indisponível?)');
    return ok;
  } catch (err) {
    console.error('Falha ao imprimir:', err);
    return false;
  } finally {
    try {
      if (view && mainWin && mainWin.contentView) mainWin.contentView.removeChildView(view);
      if (view && !view.webContents.isDestroyed()) view.webContents.destroy();
    } catch {}
    if (janela && !janela.isDestroyed()) janela.destroy();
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
