// Empacota o protótipo do editor do boneco (o do claude.ai). Uso (de tools/video): node src/b3d-editor/build.mjs → out/b3d-editor/index.html
// A página do APP é outro build: app.mjs (sem banco, sem parecer, offline, com a ponte pro app).
// As imagens ficam em out/b3d-editor/m/ (node src/b3d-editor/imagens.mjs). O HTML sai sem doctype, html, head e
// body: a publicação põe a moldura (o teste põe a mesma, ver teste/pagina.mjs).
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const OUT = join(AQUI, '..', '..', 'out', 'b3d-editor');
const comum = { bundle: true, target: 'es2020', write: false, legalComments: 'none', logLevel: 'warning' };

// ---- a folha de miniaturas tem que ter uma célula pra cada opção do catálogo
const r0 = await build({ ...comum, entryPoints: [join(AQUI, 'celulas.ts')], format: 'esm' });
const { CELULAS, COLUNAS, LINHAS } = await import('data:text/javascript;base64,' + Buffer.from(r0.outputFiles[0].contents).toString('base64'));
/** largura e altura de um webp com transparência (cabeçalho VP8X) */
function medida(arq) {
  const b = readFileSync(join(OUT, 'm', arq));
  if (b.toString('latin1', 8, 16) !== 'WEBPVP8X') throw new Error(`${arq} não é o webp esperado`);
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}
const [w, h] = medida('minis.webp');
if (w / COLUNAS !== 200 || h / LINHAS !== 200) throw new Error(`minis.webp tem ${w}×${h}, e o catálogo pede ${COLUNAS}×${LINHAS} células de 200: rode imagens.mjs`);
const [wp, hp] = medida('pessoas.webp');
if (wp !== 9 * 320 || hp !== 528) throw new Error(`pessoas.webp tem ${wp}×${hp}: rode imagens.mjs`);

// o que é só do app sai daqui
let html = readFileSync(join(AQUI, 'molde.html'), 'utf8').replace(/<!--só-app-->[\s\S]*?<!--\/só-app-->\n?/g, '');
if (!html.includes(`/ ${COLUNAS}00% ${LINHAS}00% no-repeat`)) throw new Error(`o tamanho da folha em molde.html não bate com ${COLUNAS} × ${LINHAS} células`);

const r = await build({ ...comum, entryPoints: [join(AQUI, 'main.ts')], minify: true, format: 'iife', define: { 'process.env.NODE_ENV': '"production"', __APP__: 'false' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
if (!html.includes('/*__JS__*/')) throw new Error('faltou o lugar do script em molde.html');
html = html.split('/*__JS__*/').join(js);
mkdirSync(join(OUT, 'm'), { recursive: true });
writeFileSync(join(OUT, 'index.html'), html);
console.log(`${join(OUT, 'index.html')}  ${(html.length / 1e6).toFixed(2)} MB, ${CELULAS.length} miniaturas`);
