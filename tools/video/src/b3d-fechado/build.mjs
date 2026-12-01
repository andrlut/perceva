// Empacota a página "O boneco fechado" (26/11): o molde da demo com uma frente só, o cabeçalho próprio e
// as seções desta pasta. Uso (de tools/video): node src/b3d-fechado/build.mjs → out/b3d-fechado/index.html
// As imagens ficam em out/b3d-fechado/m/ (Folhas.tsx renderiza em png; a página usa jpg).
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const OUT = join(AQUI, '..', '..', 'out', 'b3d-fechado');

const r = await build({
  entryPoints: [join(AQUI, 'main.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\/script');
const TOPO = `<header class="topo">
    <span class="eyebrow">Perceva · o boneco · o que já fechamos</span>
    <h1>Boneco Perceva</h1>
    <p class="lede">Só o que já está decidido. Troque a pessoa, a cabeça, a roupa e os acessórios; arraste pra girar.</p>
    <nav class="links" aria-label="Outros artefatos">
      <a href="https://claude.ai/artifact/DFjcbyczm1eUxSzJamN66Z">Laboratório do boneco</a>
      <a href="https://claude.ai/artifact/7qGtYw2zBzmRL7z9S9sxSX">Jornada do Boneco</a>
      <a href="https://claude.ai/artifact/98wafGzwvLhYwbxqLFgGyZ">Social · Perceva Juntos</a>
    </nav>
  </header>`;
const molde = readFileSync(join(AQUI, '..', 'b3d-demo', 'molde.html'), 'utf8');
const antes = molde.length;
const html = molde
  .replace('<title>Boneco 3D</title>', '<title>Boneco Perceva</title>')
  .replace(/<header class="topo">[\s\S]*?<\/header>/, () => TOPO)
  // uma frente só: sem a lista de frentes nem o resumo dela
  .replace('/*__ESTILO_EXTRA__*/', '#frentes, #resumo { display: none !important; }')
  .replace('/*__DEMO__*/', () => js)
  .replace('<!--__SECOES__-->', () => readFileSync(join(AQUI, 'secoes.html'), 'utf8'));
if (html.length <= antes || !html.includes('Boneco Perceva</h1>')) throw new Error('o molde mudou: o cabeçalho não foi trocado');
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'index.html'), html);
console.log(`${join(OUT, 'index.html')}  ${(html.length / 1e6).toFixed(2)} MB`);
