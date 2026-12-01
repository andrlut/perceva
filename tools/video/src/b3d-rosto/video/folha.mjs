// Folha de contato e render do vídeo do molde com o boneco 3D (o molde.mjs não repassa --gl, e o
// WebGL só roda no Chrome do Remotion com gl=angle nesta máquina).
//
//   node src/boneco3d/video/folha.mjs                       stills (fim de cada fala) + sheet.png
//   node src/boneco3d/video/folha.mjs --at 0.2,0.6,1         vários quadros por fala
//   node src/boneco3d/video/folha.mjs --frames 120,480       quadros avulsos
//   node src/boneco3d/video/folha.mjs --render               o mp4 inteiro (h264, com a voz)
//   node src/boneco3d/video/folha.mjs --render --range 0-149 um trecho (pra medir)
// Opções: --key <specKey> (padrão: o da creatina 3D), --out <pasta> (padrão out/boneco3d/video),
//         --scale 0.5 (stills), --concurrency N (render).
// Mede o tempo de cada desenho 3D pelo log do navegador ("[b3d] x ms") e o tempo por quadro do render.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const key = arg('key', 'paker-health-energia-pele-forca.creatina-alem-da-musculacao-3d.pt');
const out = path.resolve(root, arg('out', 'out/boneco3d/video'));
const scale = Number(arg('scale', '0.5'));
const chromiumOptions = { gl: 'angle' };
const inputProps = { specKey: key, spec: null, scenes: [] };

const { bundle } = await import('@remotion/bundler');
const { renderStill, renderMedia, selectComposition, openBrowser } = await import('@remotion/renderer');

let t = Date.now();
const serveUrl = await bundle({ entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public') });
console.log(`bundle: ${((Date.now() - t) / 1000).toFixed(1)} s`);
const browser = await openBrowser('chrome', { chromiumOptions });
const composition = await selectComposition({ serveUrl, id: 'Molde', inputProps, chromiumOptions, puppeteerInstance: browser });
const scenes = composition.props.scenes;
fs.mkdirSync(out, { recursive: true });

const ms3d = [];
let quadroAtual = null;
const onBrowserLog = (l) => {
  const m = /\[b3d\] ([\d.]+) ms (\d+)x(\d+) mao ([\d.]+)% pe ([\d.]+)% (\S+)/.exec(l.text);
  if (m) ms3d.push({ ms: Number(m[1]), w: Number(m[2]), h: Number(m[3]), mao: Number(m[4]), pe: Number(m[5]), vista: m[6], quadro: quadroAtual });
  else if (l.type === 'error') console.log(`  navegador: ${l.text.slice(0, 300)}`);
};
const resumo3d = () => {
  if (!ms3d.length) return 'nenhum desenho 3D medido';
  const v = ms3d.map((x) => x.ms).sort((a, b) => a - b);
  const q = (f) => v[Math.min(v.length - 1, Math.floor(f * v.length))];
  const px = ms3d.reduce((a, x) => a + x.w * x.h, 0) / ms3d.length;
  const enc = ['frente', 'tres-quartos', 'perfil']
    .map((vi) => {
      const xs = ms3d.filter((x) => x.vista === vi);
      if (!xs.length) return null;
      const mx = (k) => Math.max(...xs.map((x) => x[k])).toFixed(2);
      const md = (k) => (xs.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(xs.length / 2)]).toFixed(2);
      return `${vi}: mão ${md('mao')}% (máx ${mx('mao')}%), tornozelo ${md('pe')}% (máx ${mx('pe')}%)`;
    })
    .filter(Boolean)
    .join(' · ');
  return `${v.length} desenhos 3D · mediana ${q(0.5).toFixed(1)} ms · p90 ${q(0.9).toFixed(1)} ms · máx ${v[v.length - 1].toFixed(1)} ms · canvas médio ${(px / 1e6).toFixed(2)} Mpx
encaixe 3D × fk 2D (% da altura; mediana e máx): ${enc}`;
};

if (argv.includes('--render')) {
  const range = arg('range');
  const frameRange = range ? range.split('-').map(Number) : null;
  const file = path.join(out, frameRange ? `trecho-${frameRange[0]}-${frameRange[1]}.mp4` : 'video.mp4');
  const n = frameRange ? frameRange[1] - frameRange[0] + 1 : composition.durationInFrames;
  t = Date.now();
  let shown = -1;
  await renderMedia({
    serveUrl,
    composition,
    codec: 'h264',
    imageFormat: 'jpeg',
    jpegQuality: 92,
    outputLocation: file,
    inputProps,
    chromiumOptions,
    puppeteerInstance: browser,
    onBrowserLog,
    ...(frameRange ? { frameRange } : {}),
    ...(arg('concurrency') ? { concurrency: Number(arg('concurrency')) } : {}),
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== shown) process.stdout.write(`${(shown = pct)}% `);
    },
  });
  const s = (Date.now() - t) / 1000;
  console.log(`\nrender: ${n} quadros em ${s.toFixed(1)} s · ${((s * 1000) / n).toFixed(0)} ms/quadro de parede · ${path.relative(root, file)}`);
  console.log(resumo3d());
} else {
  const dir = path.join(out, 'stills');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const fracs = arg('at') ? arg('at').split(',').map(Number) : null;
  const avulsos = arg('frames') ? arg('frames').split(',').map(Number) : null;
  const lista = [];
  if (avulsos) for (const f of avulsos) lista.push({ frame: f, id: scenes.find((s) => f >= s.start && f < s.start + s.frames)?.id ?? '?' });
  else
    for (const s of scenes) {
      const fs_ = fracs ? fracs.map((f) => s.start + s.lead + Math.round(f * Math.max(1, s.speech - 6))) : [s.start + s.lead + s.speech - 6];
      for (const frame of fs_) lista.push({ frame, id: s.id, scene: s.scene, caption: s.caption });
    }
  const files = [];
  const tempos = [];
  let n = 0;
  for (const it of lista) {
    const f = path.join(dir, `${String(++n).padStart(2, '0')}.png`);
    t = Date.now();
    quadroAtual = it.frame;
    await renderStill({ serveUrl, composition, frame: it.frame, output: f, scale, inputProps, chromiumOptions, puppeteerInstance: browser, onBrowserLog });
    tempos.push(Date.now() - t);
    files.push(f);
    console.log(`  ${String(n).padStart(2, '0')} · q${it.frame} · ${it.id} · ${tempos[tempos.length - 1]} ms`);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(lista.map((x, i) => ({ n: i + 1, ...x })), null, 1));
  const cols = fracs ? fracs.length : Math.min(5, files.length);
  const sheet = path.join(out, 'sheet.png');
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', '1', '-start_number', '1', '-i', path.join(dir, '%02d.png'), '-vf', `tile=${cols}x${Math.ceil(files.length / cols)}:padding=12:color=0x0A0E26`, '-frames:v', '1', sheet]);
  console.log(`✓ ${files.length} quadros · folha ${path.relative(root, sheet)} · still médio ${(tempos.reduce((a, b) => a + b, 0) / tempos.length).toFixed(0)} ms`);
  console.log(resumo3d());
  const ruins = ms3d.filter((x) => x.mao > 1 || x.pe > 1);
  if (ruins.length) console.log(`encaixe > 1% da altura: ${ruins.map((x) => `q${x.quadro} (${x.vista}: mão ${x.mao}%, pé ${x.pe}%)`).join(' · ')}`);
}
await browser.close({ silent: true });
