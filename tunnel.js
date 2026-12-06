const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { DATA_DIR } = require('./pasta-dados.js');

let tunnelProcess = null;
let currentTunnelUrl = '';
let tunnelStatus = 'offline'; // 'offline' | 'conectando' | 'online' | 'baixando'
let listeners = [];
let autoRestartTimeout = null;
let portaServidor = 3000;
let tunnelFixo = false; // true quando há token de túnel fixo (Cloudflare Zero Trust)
let reinicioManual = false; // true enquanto reiniciar() aguarda o close do processo velho
let ultimoPublish = { ok: null, at: null, erro: null }; // último resultado da publicação no GitHub

function encontrarExecutavel() {
  const caminhos = [
    // 1. Recursos empacotados pelo Electron (extraResources)
    process.resourcesPath ? path.join(process.resourcesPath, 'tools', 'cloudflared.exe') : null,
    // 2. Pasta local do projeto (modo dev)
    path.join(__dirname, 'tools', 'cloudflared.exe'),
    // 3. Pasta de dados do usuário (se baixado automaticamente)
    path.join(DATA_DIR, 'tools', 'cloudflared.exe'),
    // 4. No diretório do executável (portable/unpacked)
    process.execPath ? path.join(path.dirname(process.execPath), 'tools', 'cloudflared.exe') : null
  ].filter(Boolean);

  for (const c of caminhos) {
    try {
      if (fs.existsSync(c)) {
        return c;
      }
    } catch {}
  }
  return null;
}

async function baixarExecutavelSeNecessario() {
  const destinoDir = path.join(DATA_DIR, 'tools');
  const destino = path.join(destinoDir, 'cloudflared.exe');

  if (fs.existsSync(destino)) return destino;

  fs.mkdirSync(destinoDir, { recursive: true });
  tunnelStatus = 'baixando';
  console.log('[TUNNEL] Baixando conector de nuvem oficial em segundo plano...');

  const urlDownload = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';

  return new Promise((resolve, reject) => {
    function tentarDownload(urlAtual, redirecionamentos = 0) {
      if (redirecionamentos > 5) {
        return reject(new Error('Muitos redirecionamentos'));
      }

      https.get(urlAtual, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return tentarDownload(res.headers.location, redirecionamentos + 1);
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`Falha no download: HTTP ${res.statusCode}`));
        }

        const stream = fs.createWriteStream(destino);
        res.pipe(stream);
        stream.on('finish', () => {
          stream.close();
          console.log('[TUNNEL] Download do conector concluído com sucesso!');
          resolve(destino);
        });
        stream.on('error', (err) => {
          try { fs.unlinkSync(destino); } catch {}
          reject(err);
        });
      }).on('error', (err) => {
        try { fs.unlinkSync(destino); } catch {}
        reject(err);
      });
    }

    tentarDownload(urlDownload);
  });
}

function obterGitHubToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    const { execSync } = require('child_process');
    const url = execSync('git remote get-url origin', { cwd: __dirname }).toString().trim();
    const m = url.match(/:([a-zA-Z0-9_]+)@github\.com/);
    if (m && m[1]) return m[1];
  } catch {}
  return '';
}

const GITHUB_TOKEN = obterGitHubToken();
const GITHUB_OWNER = 'manostechsystem';
const GITHUB_REPO = 'SistemaQuiosque';

async function publicarTunnelNoGitHub(urlTunnel) {
  if (!urlTunnel) return;
  if (tunnelFixo) return; // Túnel fixo: a URL nunca muda, não há nada para publicar.
  const payloadContent = JSON.stringify({
    url: urlTunnel,
    updatedAt: new Date().toISOString(),
    loja: 'ManosTech System'
  }, null, 2);

  const base64 = Buffer.from(payloadContent, 'utf8').toString('base64');
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const sha = await new Promise(resolve => {
        const getReq = https.get({
          hostname: 'api.github.com',
          path: `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/tunnel_active.json`,
          headers: {
            'User-Agent': 'ManosTech-System',
            'Authorization': `token ${GITHUB_TOKEN}`
          },
          timeout: 10000
        }, res => {
          let b = '';
          res.on('data', c => b += c);
          res.on('end', () => {
            try { resolve(JSON.parse(b).sha || null); } catch { resolve(null); }
          });
        });
        getReq.on('error', () => resolve(null));
        getReq.on('timeout', () => {
          getReq.destroy();
          resolve(null);
        });
      });

      const bodyEnvio = JSON.stringify({
        message: 'sync: atualiza tunnel ativo',
        content: base64,
        sha: sha || undefined
      });

      const statusPut = await new Promise(resolve => {
        const req = https.request({
          hostname: 'api.github.com',
          path: `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/tunnel_active.json`,
          method: 'PUT',
          headers: {
            'User-Agent': 'ManosTech-System',
            'Authorization': `token ${GITHUB_TOKEN}`,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyEnvio)
          },
          timeout: 12000
        }, res => {
          res.on('data', () => {});
          res.on('end', () => resolve(res.statusCode));
        });
        req.on('error', (e) => resolve('ERR:' + e.message));
        req.on('timeout', () => {
          req.destroy();
          resolve('TIMEOUT');
        });
        req.write(bodyEnvio);
        req.end();
      });

      if (typeof statusPut === 'number' && statusPut >= 200 && statusPut < 300) {
        // Verificação: lê o arquivo publicado de volta e confere se a URL é a nova.
        const conferido = await new Promise(resolve => {
          const vReq = https.get(`https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/tunnel_active.json?t=${Date.now()}`, { timeout: 10000 }, res => {
            let b = '';
            res.on('data', c => b += c);
            res.on('end', () => {
              try { resolve(JSON.parse(b).url === urlTunnel); } catch { resolve(false); }
            });
          });
          vReq.on('error', () => resolve(false));
          vReq.on('timeout', () => { vReq.destroy(); resolve(false); });
        });
        if (conferido) {
          ultimoPublish = { ok: true, at: new Date().toISOString(), erro: null };
          console.log('[TUNNEL] Endereço público sincronizado e conferido no GitHub:', urlTunnel);
          return;
        }
        throw new Error('publicação não apareceu na leitura de volta');
      }
      throw new Error('GitHub respondeu HTTP ' + statusPut);
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      console.warn(`[TUNNEL] Publicação no GitHub falhou (tentativa ${tentativa}/3): ${msg}`);
      if (tentativa < 3) {
        await sleep(tentativa === 1 ? 2000 : 5000);
      } else {
        ultimoPublish = { ok: false, at: new Date().toISOString(), erro: msg };
        console.warn('[TUNNEL] Não foi possível publicar o túnel ativo no GitHub. O celular só vai reconectar sozinho depois que o endereço for publicado — escaneie o QR na tela do PC para conectar.');
      }
    }
  }
}

function registrarListener(fn) {
  if (typeof fn === 'function') listeners.push(fn);
}

function notificar(url) {
  for (const fn of listeners) {
    try { fn(url); } catch (e) { console.error('[TUNNEL] Erro no listener:', e); }
  }
}

// URL pública do túnel FIXO (não muda entre reaberturas): env CLOUDFLARE_TUNNEL_URL
// ou arquivo tunnel_url_fixa.txt (mesmos locais do token). Ex.: https://quiosque.exemplo.com
function obterUrlFixa() {
  const deEnv = (process.env.CLOUDFLARE_TUNNEL_URL || '').trim();
  if (deEnv) return deEnv.replace(/\/$/, '');
  for (const p of [path.join(DATA_DIR, 'tunnel_url_fixa.txt'), path.join(__dirname, 'tunnel_url_fixa.txt')]) {
    try {
      if (fs.existsSync(p)) {
        const lida = fs.readFileSync(p, 'utf8').trim().replace(/\/$/, '');
        if (lida) return lida;
      }
    } catch {}
  }
  return '';
}

// Há token de túnel fixo configurado? (env ou arquivo). Só booleano —
// o valor do token NUNCA sai daqui (K2: nunca volta para o cliente).
function temTokenFixo() {
  if ((process.env.CLOUDFLARE_TUNNEL_TOKEN || '').trim()) return true;
  for (const p of [path.join(DATA_DIR, 'tunnel_token.txt'), path.join(__dirname, 'tunnel_token.txt')]) {
    try {
      if (fs.existsSync(p) && fs.readFileSync(p, 'utf8').trim()) return true;
    } catch {}
  }
  return false;
}

async function iniciar(porta = 3000) {
  portaServidor = porta;
  if (tunnelProcess) return;
  // 2.5.52: tunnelFixo nunca voltava a false — todo início re-deriva
  // o modo do token presente (ou da falta dele).
  tunnelFixo = false;

  tunnelStatus = 'conectando';
  let bin = encontrarExecutavel();

  if (!bin) {
    try {
      bin = await baixarExecutavelSeNecessario();
    } catch (err) {
      console.warn('[TUNNEL] Não foi possível obter o executável:', err.message);
      tunnelStatus = 'offline';
      return;
    }
  }

  // Verifica se há token de túnel fixo (Cloudflare Zero Trust)
  let tokenFixo = process.env.CLOUDFLARE_TUNNEL_TOKEN || '';
  if (!tokenFixo) {
    for (const p of [path.join(DATA_DIR, 'tunnel_token.txt'), path.join(__dirname, 'tunnel_token.txt')]) {
      try {
        if (fs.existsSync(p)) {
          tokenFixo = fs.readFileSync(p, 'utf8').trim();
          if (tokenFixo) break;
        }
      } catch {}
    }
  }

  // Túnel FIXO: a URL pública é fixa e conhecida de antemão (não muda a cada abertura).
  // Ela vira a URL corrente desde o início, para o QR e o status usarem.
  if (tokenFixo) {
    tunnelFixo = true;
    const urlFixa = obterUrlFixa();
    if (urlFixa) {
      currentTunnelUrl = urlFixa;
      console.log('[TUNNEL] Túnel fixo configurado:', urlFixa);
    } else {
      console.warn('[TUNNEL] Token de túnel fixo encontrado, mas nenhuma URL fixa configurada. Crie tunnel_url_fixa.txt (ou use CLOUDFLARE_TUNNEL_URL) com o endereço público do túnel.');
    }
  }

  const argsTunnel = tokenFixo
    ? ['tunnel', 'run', '--token', tokenFixo]
    : ['tunnel', '--url', `http://localhost:${porta}`];

  console.log(`[TUNNEL] Iniciando conector ${tokenFixo ? 'FIXO' : 'automático'} para http://localhost:${porta}... (${bin})`);

  try {
    tunnelProcess = spawn(bin, argsTunnel, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    const processarSaida = (data) => {
      const texto = data.toString();
      if (tokenFixo && texto.includes('Registered tunnel connection') && tunnelStatus !== 'online') {
        tunnelStatus = 'online';
        console.log('[TUNNEL] Túnel fixo Cloudflare conectado!' + (currentTunnelUrl ? ' ' + currentTunnelUrl : ''));
        if (currentTunnelUrl) notificar(currentTunnelUrl);
        return;
      }
      if (tunnelFixo) return; // Modo fixo: ignora qualquer outra saída do processo (nunca troca a URL fixa).
      const match = texto.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
      if (match) {
        const urlCapturada = match[0];
        if (urlCapturada !== currentTunnelUrl) {
          currentTunnelUrl = urlCapturada;
          tunnelStatus = 'online';
          console.log('[TUNNEL] Link seguro 4G ativo:', currentTunnelUrl);
          notificar(currentTunnelUrl);
          publicarTunnelNoGitHub(currentTunnelUrl);
        }
      }
    };

    tunnelProcess.stdout.on('data', processarSaida);
    tunnelProcess.stderr.on('data', processarSaida);

    tunnelProcess.on('close', (codigo) => {
      console.log(`[TUNNEL] Conector finalizado (código ${codigo})`);
      tunnelProcess = null;
      tunnelStatus = 'offline';
      currentTunnelUrl = '';

      // Tenta reiniciar após 6 segundos se fechou inesperadamente
      // (não quando um reinício manual já está cuidando da volta).
      if (!reinicioManual && !autoRestartTimeout) {
        autoRestartTimeout = setTimeout(() => {
          autoRestartTimeout = null;
          iniciar(portaServidor);
        }, 6000);
      }
    });

    tunnelProcess.on('error', (err) => {
      console.warn('[TUNNEL] Erro no processo do túnel:', err.message);
      tunnelProcess = null;
      tunnelStatus = 'offline';
    });

  } catch (err) {
    console.error('[TUNNEL] Falha ao disparar processo:', err);
    tunnelStatus = 'offline';
  }
}

function parar() {
  if (autoRestartTimeout) {
    clearTimeout(autoRestartTimeout);
    autoRestartTimeout = null;
  }
  if (tunnelProcess) {
    try {
      tunnelProcess.kill();
    } catch {}
    tunnelProcess = null;
  }
  tunnelStatus = 'offline';
  currentTunnelUrl = '';
  // 2.5.52: tunnelFixo nunca voltava a false — sem ele o status
  // seguiria dizendo "fixo" depois de remover o token.
  tunnelFixo = false;
}

// 2.5.52: reinicia o túnel com a sequência certa — mata o processo
// velho, ESPERA o close (sem deixar o auto-restart de 6 s criar um
// segundo processo) e só então chama iniciar(). Usado ao salvar ou
// remover o token fixo. iniciar() já retorna cedo se tunnelProcess
// existe, então o novo processo nunca disputa com o velho.
async function reiniciar(porta) {
  portaServidor = porta || portaServidor;
  if (autoRestartTimeout) {
    clearTimeout(autoRestartTimeout);
    autoRestartTimeout = null;
  }
  if (!tunnelProcess) {
    tunnelStatus = 'offline';
    currentTunnelUrl = '';
    await iniciar(portaServidor);
    return;
  }
  reinicioManual = true;
  const proc = tunnelProcess;
  const morreu = new Promise(resolve => {
    const t = setTimeout(() => resolve(false), 8000);
    proc.once('close', () => { clearTimeout(t); resolve(true); });
  });
  try { proc.kill(); } catch {}
  const fechou = await morreu;
  if (!fechou) {
    // Processo teimoso: força o fim antes de subir o novo.
    try { proc.kill('SIGKILL'); } catch {}
    await new Promise(r => setTimeout(r, 1000));
  }
  reinicioManual = false;
  tunnelProcess = null;
  tunnelStatus = 'offline';
  currentTunnelUrl = '';
  await iniciar(portaServidor);
}

function obterStatus() {
  return {
    status: tunnelStatus,
    url: currentTunnelUrl,
    urlMobile: currentTunnelUrl ? `${currentTunnelUrl}/mobile.html` : '',
    fixo: tunnelFixo,
    // 2.5.52: só booleanos e a URL pública — o token nunca sai daqui.
    temToken: temTokenFixo(),
    urlFixa: obterUrlFixa(),
    ultimoPublish: { ...ultimoPublish }
  };
}

process.on('exit', parar);
process.on('SIGINT', parar);
process.on('SIGTERM', parar);

module.exports = {
  iniciar,
  parar,
  reiniciar,
  obterStatus,
  registrarListener
};
