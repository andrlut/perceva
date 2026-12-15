// O que os testes do editor dividem: um Chrome sem janela (o modelo de b3d-app/teste/cdp.mjs), a MESMA moldura da
// publicação (sem a meta de viewport o "celular" desenha com 980 px), o banco imitado e a leitura dos pixels.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';

/** SAIDA=<pasta> testa outra página pronta (ex.: uma cópia de antes de um conserto, pra provar que o teste acusa) */
const OUT = process.env.SAIDA ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'out', 'b3d-editor');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const MOLDURA = '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>';
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * O banco imitado, com o jeito do de verdade: o eco da própria gravação chega antes (hasPendingWrites), os dados
 * vêm congelados, e o que foi gravado sobrevive a recarregar. `modo`:
 *   ok | sem (sem banco) | sem-claude | nunca (o use nunca responde) | mudo (nunca responde a leitura) | erro-ler |
 *   cache (primeiro a cópia velha) | so-cache (só a cópia deste aparelho)
 * Em tempo de teste: __m.falha (o próximo set dá erro), __m.trava (o set nunca responde; __m.soltas.shift()() solta o
 * mais antigo), __chega(caminho, dado), __cai(código) (a leitura acaba em erro).
 */
const IMITA = (o) => `(() => {
  if (location.protocol !== 'file:') return;
  const o = ${JSON.stringify(o)};
  const guarda = () => localStorage.setItem('docs', JSON.stringify(m.docs));
  const congela = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(congela); Object.freeze(x); } return x; };
  const copia = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const m = (window.__m = { docs: o.docs ?? JSON.parse(localStorage.getItem('docs') ?? '{}'), sets: [], aoMesmoTempo: 0, maxAoMesmoTempo: 0, falha: false, trava: false, atraso: o.atraso ?? 60, ouvintes: [], soltas: [] });
  window.__cai = (code) => m.ouvintes.forEach((x) => x.e?.({ code }));
  // com docs, é uma visita nova: sem o rascunho que a visita anterior deixou no aparelho
  if (o.docs) { guarda(); localStorage.removeItem('perceva-editor-rascunho'); }
  const foto = (p, pend, cache = false) => { const d = congela(copia(m.docs[p])); return Object.freeze({ id: p.split('/').pop(), exists: d !== undefined, data: () => d, metadata: { hasPendingWrites: pend, fromCache: cache } }); };
  const avisa = (p, pend) => m.ouvintes.filter((x) => x.p === p).forEach((x) => x.n(foto(p, pend)));
  window.__chega = (p, d) => { if (d === null) delete m.docs[p]; else m.docs[p] = copia(d); guarda(); avisa(p, false); };
  const db = Object.freeze({ doc: (p) => {
    if (p.split('/').length % 2) throw new TypeError('caminho de documento errado: ' + p);
    return {
      set: async (d) => {
        if (JSON.stringify(copia(d)) !== JSON.stringify(d) || Object.values(d).some((v) => v === undefined)) throw { code: 'invalid_argument' };
        m.sets.push({ p, d: copia(d) });
        m.maxAoMesmoTempo = Math.max(m.maxAoMesmoTempo, ++m.aoMesmoTempo);
        try {
          if (m.trava) await new Promise((r) => m.soltas.push(r));
          else await new Promise((r) => setTimeout(r, m.atraso));
          if (m.falha) throw { code: 'unavailable', message: 'teste' };
          m.docs[p] = copia(d); guarda();
          avisa(p, true);
          await new Promise((r) => setTimeout(r, 10));
        } finally { m.aoMesmoTempo--; }
        setTimeout(() => avisa(p, false), 20);
      },
      onSnapshot: (n, e) => {
        if (o.modo === 'erro-ler') { setTimeout(() => e({ code: 'revoked' }), 40); return () => {}; }
        if (o.modo === 'mudo') { m.ouvintes.push({ p, n }); return () => {}; }
        m.ouvintes.push({ p, n, e });
        if (o.modo === 'so-cache') { setTimeout(() => n(foto(p, false, true)), 20); return () => {}; }
        if (o.modo === 'cache') setTimeout(() => n(foto(p, false, true)), 20);
        setTimeout(() => n(foto(p, false)), o.modo === 'cache' ? 700 : o.demora ?? 40);
        return () => {};
      },
    };
  } });
  if (o.modo === 'sem-claude') return;
  window.claude = { use: async (n) => { if (o.modo === 'nunca') return new Promise(() => {}); await new Promise((r) => setTimeout(r, o.demoraUse ?? 0)); return n === 'db' && o.modo !== 'sem' ? db : null; } };
  if (o.hot) window.claude.hot = { snapshot: (f) => (window.__hot = f), data: o.hot === true ? undefined : o.hot };
})();`;

/** `comDedo`: os toques são de verdade (dedo ou mouse na tela), não cliques por código, que deixam o contorno do teclado */
export async function abreTeste(porta, pasta, { comDedo = false } = {}) {
  const perfil = mkdtempSync(join(tmpdir(), 'chrome-editor-'));
  const local = join(OUT, `teste-${porta}.html`);
  const escreve = () => writeFileSync(local, MOLDURA + readFileSync(join(OUT, 'index.html'), 'utf8') + '</body></html>');
  escreve();
  if (pasta) mkdirSync(pasta, { recursive: true });
  const p = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--disable-features=UseEcoQoSForBackgroundProcess,CalculateNativeWinOcclusion', '--window-size=430,900', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' });
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) {
    await espera(250);
    try {
      alvo = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()).find((x) => x.type === 'page');
    } catch {}
  }
  if (!alvo) throw new Error('o Chrome não abriu');
  // sem janela, o Windows joga o Chrome pros núcleos econômicos e o tempo varia até 2× (ver chrome.mjs, da bancada):
  // com RAPIDO=1, só os processos DESTE perfil ganham prioridade alta (e, com NUCLEOS, ficam nos núcleos rápidos)
  if (process.env.RAPIDO) execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${basename(perfil)}*' } | ForEach-Object { try { $q = Get-Process -Id $_.ProcessId; $q.PriorityClass = 'High'; if (${Number(process.env.NUCLEOS ?? 0)}) { $q.ProcessorAffinity = ${Number(process.env.NUCLEOS ?? 0)} } } catch {} }`]);
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r, f) => ((ws.onopen = r), (ws.onerror = f)));
  let id = 0;
  const esperas = new Map();
  const erros = [],
    avisos = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const { ok, falha } = esperas.get(m.id);
      esperas.delete(m.id);
      if (m.error) falha(new Error(m.error.message));
      else ok(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') erros.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled') {
      const t = m.params.args.map((a) => a.value ?? a.description).join(' ');
      if (m.params.type === 'error') erros.push(t);
      else if (m.params.type === 'warning') avisos.push(t);
    } else if (m.method === 'Log.entryAdded') {
      const l = m.params.entry;
      if (l.level === 'error') erros.push(`${l.text} ${l.url ?? ''}`);
      else if (l.level === 'warning') avisos.push(l.text);
    }
  };
  const cdp = (method, params = {}) => new Promise((ok, falha) => (esperas.set(++id, { ok, falha }), ws.send(JSON.stringify({ id, method, params }))));
  for (const d of ['Runtime', 'Page', 'Log']) await cdp(`${d}.enable`);
  // sem janela, a página não tem o foco, e o contorno do teclado nunca apareceria
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  const js = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}\nem: ${expression.slice(0, 200)}`);
    return r.result.value;
  };
  const ate = async (expression, limite = 15000) => {
    const fim = Date.now() + limite;
    for (;;) {
      if (await js(expression)) return;
      if (Date.now() > fim) throw new Error('não aconteceu em ' + limite + ' ms: ' + expression);
      await espera(40);
    }
  };
  let roteiro = null;
  /** o tamanho da tela; `calma` = reduzir movimento (o boneco fica parado, e dá pra comparar pixels) */
  const tela = async (w, h, { mobile = true, escala = 1, calma = true } = {}) => {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: escala, mobile });
    celular = mobile;
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: calma ? 'reduce' : 'no-preference' }] });
  };
  /** abre a página com o banco imitado; sem `docs`, vale o que já estava gravado */
  const abre = async (o = { docs: {} }, antes = '') => {
    if (roteiro) await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: roteiro });
    roteiro = (await cdp('Page.addScriptToEvaluateOnNewDocument', { source: antes + IMITA(o) })).identifier;
    await cdp('Page.navigate', { url: 'about:blank' });
    await cdp('Page.navigate', { url: pathToFileURL(local).href });
    await ate(`document.readyState === 'complete' && !!document.getElementById('gente')?.children.length`);
    await js('document.fonts.ready.then(() => 1)');
  };
  let celular = true;
  /** depois que a tela muda, a página ignora os toques por 0,7 s (o toque duplo): espera como uma pessoa esperaria */
  const livre = (seletor) => ate(`document.getElementById('app').dataset.toque !== 'espera'${seletor === '#salvar' ? ` && document.getElementById('salvar').getAttribute('aria-disabled') !== 'true'` : ''}`);
  /** um toque de verdade no meio do elemento (rola até ele, se precisar) */
  const dedo = async (seletor) => {
    await livre(seletor);
    const [x, y] = await js(`(() => { const e = document.querySelector(${JSON.stringify(seletor)}), v = e.tagName === 'INPUT' ? e.parentElement : e; v.scrollIntoView({ block: 'nearest' }); const r = v.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    if (celular) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await espera(40);
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await espera(250);
  };
  const clica = async (seletor) => {
    await livre(seletor);
    return js(`(() => { const e = document.querySelector(${JSON.stringify(seletor)}); if (!e) throw new Error('não achei ' + ${JSON.stringify(seletor)}); e.click(); return true; })()`);
  };
  const toca = comDedo ? dedo : clica;
  const umToque = (x, y, timestamp) => Promise.all([cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }], timestamp }), cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: timestamp && timestamp + 0.02 })]);
  /** toques de verdade no mesmo ponto, nas `pausas` (ms) depois do primeiro, sem esperar a página responder (eles ficam na fila) */
  const toques = async (x, y, ...pausas) => {
    const inicio = Date.now();
    const feitos = [];
    for (const p of [0, ...pausas]) {
      await espera(Math.max(0, inicio + p - Date.now()));
      feitos.push(umToque(x, y, Date.now() / 1000));
    }
    await Promise.all(feitos);
    await espera(120);
  };
  /** cinco quadros: a troca entra no segundo e acontece inteira nele */
  const quadros = (n = 5) => js(`new Promise((r) => { let n = ${n}; const f = () => (n-- ? requestAnimationFrame(f) : r(1)); f(); })`);
  const vivo = () => ate(`document.getElementById('sem3d').hidden`, 30000);
  /** escolhe a pessoa, continua e espera o boneco aparecer */
  const comeca = async (quem) => {
    await ate(`!document.getElementById('gente').hidden`);
    await toca('#pessoa-' + quem);
    await toca('#continuar');
    await vivo();
    await livre('#salvar');
    await quadros();
  };
  const foto = async (nome, { png = false, inteira = false } = {}) => {
    let clip;
    if (inteira) {
      const [w, h] = await js('[innerWidth, Math.max(innerHeight, document.documentElement.scrollHeight)]');
      clip = { x: 0, y: 0, width: w, height: h, scale: 1 };
    }
    const { data } = await cdp('Page.captureScreenshot', { ...(png ? { format: 'png' } : { format: 'jpeg', quality: 88 }), captureBeyondViewport: inteira, ...(clip ? { clip } : {}) });
    writeFileSync(join(pasta, `${nome}.${png ? 'png' : 'jpg'}`), Buffer.from(data, 'base64'));
  };
  /** os pixels do palco (a tela 3D, sem o que fica por cima) */
  const palco = async () => {
    const c = await js(`(() => { document.getElementById('dica').hidden = true; const r = document.getElementById('giro').getBoundingClientRect(); return { x: Math.round(r.x) + 8, y: Math.round(r.y) + 8, width: Math.floor(r.width) - 16, height: Math.floor(r.height) - 16, scale: 1 }; })()`);
    const { data } = await cdp('Page.captureScreenshot', { format: 'png', clip: c });
    return lePng(Buffer.from(data, 'base64'));
  };
  const fecha = async () => {
    try {
      await cdp('Browser.close');
    } catch {}
    await espera(900);
    p.kill();
    rmSync(local, { force: true });
    try {
      rmSync(perfil, { recursive: true, force: true });
    } catch {}
  };
  return { cdp, js, ate, tela, abre, toca, dedo, livre, toques, lePng, quadros, vivo, comeca, foto, palco, erros, avisos, fecha };
}

/** lê um PNG de 8 bits sem entrelaçar (o que o Chrome manda) */
function lePng(b) {
  let p = 8,
    w = 0,
    h = 0,
    canais = 4;
  const partes = [];
  while (p < b.length) {
    const n = b.readUInt32BE(p),
      tipo = b.toString('latin1', p + 4, p + 8);
    if (tipo === 'IHDR') {
      w = b.readUInt32BE(p + 8);
      h = b.readUInt32BE(p + 12);
      canais = { 2: 3, 6: 4 }[b[p + 17]];
      if (!canais || b[p + 16] !== 8 || b[p + 20]) throw new Error('PNG de um tipo inesperado');
    } else if (tipo === 'IDAT') partes.push(b.subarray(p + 8, p + 8 + n));
    p += n + 12;
  }
  const cru = inflateSync(Buffer.concat(partes));
  const linha = w * canais;
  const px = new Uint8Array(linha * h);
  for (let y = 0; y < h; y++) {
    const f = cru[y * (linha + 1)];
    for (let x = 0; x < linha; x++) {
      const i = y * linha + x;
      const a = x >= canais ? px[i - canais] : 0,
        c = y ? px[i - linha] : 0,
        d = x >= canais && y ? px[i - linha - canais] : 0;
      let soma = 0;
      if (f === 1) soma = a;
      else if (f === 2) soma = c;
      else if (f === 3) soma = (a + c) >> 1;
      else if (f === 4) {
        const q = a + c - d,
          pa = Math.abs(q - a),
          pc = Math.abs(q - c),
          pd = Math.abs(q - d);
        soma = pa <= pc && pa <= pd ? a : pc <= pd ? c : d;
      }
      px[i] = (cru[y * (linha + 1) + 1 + x] + soma) & 255;
    }
  }
  return { w, h, canais, px };
}
/** quantos pixels mudam mais de `limiar` níveis em algum canal (a placa sozinha muda só 1 ou 2) */
export function diferenca(a, b, limiar = 24) {
  if (a.w !== b.w || a.h !== b.h) return Infinity;
  let n = 0;
  for (let i = 0; i < a.px.length; i += a.canais) {
    for (let k = 0; k < 3; k++)
      if (Math.abs(a.px[i + k] - b.px[i + k]) > limiar) {
        n++;
        break;
      }
  }
  return n;
}

/** junta os resultados e diz no fim se tudo passou */
export function placar() {
  const ruins = [];
  let bons = 0;
  return {
    /** registra uma conferência */
    ok(certo, nome, extra = '') {
      if (certo) {
        bons++;
        console.log('  ok   ' + nome + (extra !== '' ? ` (${extra})` : ''));
      } else {
        ruins.push(nome);
        console.log('  FALHOU  ' + nome + (extra !== '' ? ` (${extra})` : ''));
      }
      return certo;
    },
    fim() {
      console.log(`\n${bons} certas, ${ruins.length} falhas${ruins.length ? ': ' + ruins.join(' | ') : ''}`);
      if (ruins.length) process.exitCode = 1;
    },
  };
}
