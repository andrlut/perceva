// c2) O boneco inteiro cabe nos quadros: os 13 cabelos nos 9 corpos (117 bonecos), com o código de verdade do palco
// (palco.ts), no tamanho que ele tem em cada tela. Reprova se o boneco encostar na borda de cima ou dos lados do
// palco, na borda da foto redonda ou na da foto do pulo; e se o cabelo cobrir os braços no pulo.
// Uso (de tools/video): node src/b3d-editor/teste/quadros.mjs
// Pra provar que ele acusa: QUADROS=velhos usa, só na memória, os quadros e o momento do pulo de antes do conserto.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { abreChrome } from '../../b3d-orbita/teste/chrome.mjs';
import { espera, placar } from './comum.mjs';

const AQUI = join(dirname(fileURLToPath(import.meta.url)), '..');
const { ok, fim } = placar();

/** os quadros de antes (01/12, 12h), pra ver o teste acusar */
const VELHOS = [
  ['const CORPO: Quadro = { y: 1.33, alto: 2.88, larg: 1.6 };', 'const CORPO: Quadro = { y: 1.27, alto: 2.74, larg: 1.5 };'],
  ['ROSTO_GRANDE[cabelo] ?? ROSTO', 'ROSTO'],
  ['const PULO: Quadro = { y: 1.53, alto: 3.3, larg: 1.9 };', 'const PULO: Quadro = { y: 1.52, alto: 3.16, larg: 1.9 };'],
  ['FOTO_GRANDE[cabelo] ?? FOTO', 'FOTO'],
  ["const PULO_ABERTO = ['black', 'cacheado'];", 'const PULO_ABERTO: string[] = [];'],
];
const velhos = {
  name: 'velhos',
  setup(b) {
    b.onLoad({ filter: /b3d-editor[\\/]palco\.ts$/ }, (a) => {
      let contents = readFileSync(a.path, 'utf8');
      for (const [de, para] of VELHOS) {
        if (contents.split(de).length !== 2) throw new Error('mudou em palco.ts: ' + de);
        contents = contents.replace(de, para);
      }
      return { contents, loader: 'ts' };
    });
  },
};
const FONTE = `
import { criaPalco } from './palco';
import { CABELOS, PESSOAS, partida } from './catalogo';
import { paraCfg } from './converte';
// a imagem precisa continuar na tela pra ser lida
const pega = HTMLCanvasElement.prototype.getContext;
(HTMLCanvasElement.prototype as any).getContext = function (t: string, a: any) { return (pega as any).call(this, t, t === 'webgl2' ? { ...a, preserveDrawingBuffer: true } : a); };
const caixa = document.getElementById('caixa')!;
const palco = criaPalco(caixa, () => {});
palco.liga(true);
const quadros = (n: number) => new Promise<void>((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); });
export const CAB = CABELOS.map((c) => c.id), GENTE = PESSOAS.map((p) => p.id);
const cfg = (de: string, cabelo: string, corpo: object = {}) => { const b = partida(de as never); return paraCfg({ v: 1, cabeca: { ...b.cabeca, cabelo, pele: 'tom-6' }, corpo: { ...b.corpo, pele: 'tom-6', cima: 'camiseta', corCima: 'coral', ...corpo } } as never); };
export const abre = () => palco.abre(cfg('bia', 'curto'));
/** o mais perto que um ponto opaco chega de cada borda do palco, em pixels */
function bordas() {
  const k = caixa.querySelector('canvas')!, gl = k.getContext('webgl2')!, w = k.width, h = k.height, px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const r = { cima: h, lados: w, baixo: h };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 200) {
    r.cima = Math.min(r.cima, h - 1 - y);
    r.baixo = Math.min(r.baixo, y);
    r.lados = Math.min(r.lados, x, w - 1 - x);
  }
  return r;
}
/** um boneco em todos os tamanhos, abas e ângulos: devolve a menor folga de cada coisa */
export async function palcos(de: string, cabelo: string, tamanhos: [number, number][], voltas: number[]) {
  palco.mostra(cfg(de, cabelo), false);
  const r: Record<string, [number, string]> = {};
  const nota = (k: string, v: number, onde: string) => { if (!r[k] || v < r[k][0]) r[k] = [v, onde]; };
  await quadros(4);
  for (const modo of ['corpo', 'rosto'] as const) {
    palco.modo(modo);
    for (const [w, h] of tamanhos) {
      caixa.style.width = w + 'px';
      caixa.style.height = h + 'px';
      palco.arruma();
      for (const v of voltas) {
        for (let i = 0; i < v; i++) caixa.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await quadros(2);
        const b = bordas(), onde = de + ' ' + cabelo + ' ' + w + 'x' + h + ' +' + v * 15 + '°';
        nota(modo + ' em cima', b.cima / h, onde);
        // nas tranças e no longo, as pontas saem por baixo do quadro do rosto
        nota(modo + ' dos lados', b.lados / w, onde);
        if (modo === 'corpo') nota('corpo embaixo', b.baixo / h, onde);
      }
    }
  }
  return r;
}
async function pixels(url: string) {
  const im = new Image();
  im.src = url;
  await im.decode();
  const k = document.createElement('canvas');
  k.width = im.width;
  k.height = im.height;
  const g = pega.call(k, '2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, k.width, k.height);
}
export async function fotos(de: string, cabelo: string) {
  palco.mostra(cfg(de, cabelo), false);
  const f = palco.fotografa()!;
  const a = await pixels(f.rosto), n = a.width;
  // na foto redonda, do ombro pra baixo o corpo sai do círculo de propósito
  let circulo = n;
  for (let y = 0; y < n * 0.66; y++) for (let x = 0; x < n; x++) if (a.data[(y * n + x) * 4 + 3] > 120) circulo = Math.min(circulo, n / 2 - Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2));
  const p = await pixels(f.pulo), w = p.width, h = p.height;
  let pulo = h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p.data[(y * w + x) * 4 + 3] > 200) pulo = Math.min(pulo, x, w - 1 - x, y, h - 1 - y);
  return { circulo: circulo / n, pulo: pulo / w, rosto: f.rosto, foto: f.pulo };
}
/** quanto dos braços aparece no pulo: os pontos que mudam quando eles viram robóticos */
export async function bracos(de: string, cabelo: string) {
  const tira = async (corpo: object) => { palco.mostra(cfg(de, cabelo, corpo), false); return pixels(palco.fotografa()!.pulo); };
  const a = await tira({}), b = await tira({ bracoD: 'robotico', bracoE: 'robotico' });
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) + Math.abs(a.data[i + 3] - b.data[i + 3]) > 40) n++;
  return n;
}`;
const r = await build({ stdin: { contents: FONTE, resolveDir: AQUI, loader: 'ts' }, bundle: true, format: 'iife', globalName: 'Q', target: 'es2020', write: false, logLevel: 'error', define: { 'process.env.NODE_ENV': '"production"' }, plugins: process.env.QUADROS === 'velhos' ? [velhos] : [] });
const tmp = mkdtempSync(join(tmpdir(), 'quadros-editor-'));
const pagina = join(tmp, 'quadros.html');
writeFileSync(pagina, `<!doctype html><meta charset=utf8><meta name=viewport content="width=device-width"><body style="margin:0"><div id="caixa" style="position:relative;width:358px;height:313px"></div><style>canvas{position:absolute;inset:0;width:100%;height:100%}</style><script>${r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body>`);

const c = await abreChrome(9367);
try {
  await c.cdp('Emulation.setDeviceMetricsOverride', { width: 440, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina).href });
  await espera(2500);
  if (!(await c.js('Q.abre()'))) throw new Error('o palco não abriu');
  const CAB = await c.js('Q.CAB'),
    GENTE = await c.js('Q.GENTE');
  // o palco de 390×844 e o mais estreito de todos, o de 340×844 (nos mais largos, só sobra mais dos lados)
  const TAMANHOS = [[358, 313], [308, 313]];
  // no ângulo de partida, de lado e de costas
  const VOLTAS = [0, 6, 6];
  const piores = {};
  const nota = (k, v, onde) => {
    if (!piores[k] || v < piores[k][0]) piores[k] = [v, onde];
  };
  for (const de of GENTE)
    for (const cab of CAB) {
      for (const [k, [v, onde]] of Object.entries(await c.js(`Q.palcos('${de}', '${cab}', ${JSON.stringify(TAMANHOS)}, ${JSON.stringify(VOLTAS)})`))) nota(k, v, onde);
      const f = await c.js(`Q.fotos('${de}', '${cab}').then((x) => [x.circulo, x.pulo])`);
      nota('foto redonda', f[0], `${de} ${cab}`);
      nota('foto do pulo', f[1], `${de} ${cab}`);
    }
  const pc = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';
  const total = GENTE.length * CAB.length;
  console.log(`${total} bonecos, ${TAMANHOS.length} tamanhos de palco, ${VOLTAS.length} ângulos`);
  // a folga mínima de cada quadro, em parte do tamanho dele (nas pontas das tranças, o lado do rosto é só não cortar)
  const MINIMA = { 'corpo em cima': 0.012, 'corpo dos lados': 0.05, 'corpo embaixo': 0.01, 'rosto em cima': 0.012, 'rosto dos lados': 0.004, 'foto redonda': 0.01, 'foto do pulo': 0.015 };
  for (const [k, min] of Object.entries(MINIMA)) ok(piores[k][0] >= min, `${k}: nenhum dos ${total} encosta na borda`, `a menor folga é ${pc(piores[k][0])} (${piores[k][1]})`);

  console.log('os braços no pulo');
  for (const de of ['bia', 'lucia', 'leo']) {
    const livre = await c.js(`Q.bracos('${de}', 'coque')`);
    for (const cab of ['black', 'cacheado']) {
      const n = await c.js(`Q.bracos('${de}', '${cab}')`);
      ok(n / livre > 0.8, `${de} com ${cab}: os braços aparecem`, `${Math.round((n / livre) * 100)}% do que aparece com o coque`);
    }
  }
  ok(!c.erros.length, 'nenhum erro na página', c.erros.slice(0, 2).join(' | '));
} finally {
  await c.fecha();
  rmSync(tmp, { recursive: true, force: true });
}
fim();
