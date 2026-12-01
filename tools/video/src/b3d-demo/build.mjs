// Empacota a demo: gera variantes.ts com as frentes que têm demo.ts, roda o esbuild (three junto) e
// injeta o JS no molde HTML. Uso (de tools/video):
//   node src/b3d-demo/build.mjs            → out/b3d-demo/index.html (todas as frentes)
//   node src/b3d-demo/build.mjs --so rosto → out/b3d-demo/so-rosto.html (Hoje + uma frente, pra testar)
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const SRC = join(AQUI, '..');
const OUT = join(AQUI, '..', '..', 'out', 'b3d-demo');
const so = process.argv.includes('--so') ? process.argv[process.argv.indexOf('--so') + 1] : null;

// a ordem do painel
const ORDEM = ['orbita', 'estilo-redonda', 'corpo-construcao', 'corpo-tipos', 'bichos', 'abacate', 'conserto-mao', 'conserto-cabelo'];
// reprovados pelo André em 23/11: o código fica, só saem do painel
// orbita-v5: a órbita de 24/11 congelada, só pro "antes" das folhas de antes e depois (25/11)
// orbita-v6base: a de 25/11 com o tronco inteiro e ANTES do detalhe das roupas (o "antes" do moletom)
// fechado: a página própria (src/b3d-fechado/build.mjs), não uma frente do laboratório
const FORA = ['estilo-serie', 'estilo-anime', 'rosto', 'orbita-v5', 'orbita-v6base', 'fechado'];
const tem = readdirSync(SRC)
  .filter((d) => d.startsWith('b3d-') && d !== 'b3d-demo' && d !== 'b3d-pagina' && existsSync(join(SRC, d, 'demo.ts')))
  .map((d) => d.slice(4));
const frentes = ORDEM.filter((f) => tem.includes(f)).concat(tem.filter((f) => !ORDEM.includes(f))).filter((f) => (so ? f === so : !FORA.includes(f)));
if (so && !frentes.length) throw new Error(`src/b3d-${so}/demo.ts não existe`);

const nomeVar = (f) => 'v_' + f.replace(/[^a-z0-9]/gi, '_');
writeFileSync(
  join(AQUI, so ? `variantes.${so}.ts` : 'variantes.ts'),
  `// GERADO por build.mjs — não edite\nimport type { Variante } from './contrato';\nimport { variante as hoje } from './hoje';\n` +
    frentes.map((f) => `import { variante as ${nomeVar(f)} } from '../b3d-${f}/demo';`).join('\n') +
    `\n\nexport const VARIANTES: Variante[] = [${so ? 'hoje, ' : ''}${frentes.map((f) => nomeVar(f)).join(', ')}];\nvoid hoje;\n`,
);
let entrada = join(AQUI, 'main.ts');
if (so) {
  entrada = join(AQUI, `main.${so}.ts`);
  writeFileSync(entrada, `// GERADO por build.mjs — não edite\nimport { VARIANTES } from './variantes.${so}';\nimport { iniciaVisor } from './visor';\n\niniciaVisor(VARIANTES);\n`);
}

const r = await build({
  entryPoints: [entrada],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const molde = readFileSync(join(AQUI, 'molde.html'), 'utf8');
const secoes = so ? '' : readFileSync(join(AQUI, 'secoes.html'), 'utf8');
const html = molde
  .replace('/*__DEMO__*/', () => js)
  .replace('<!--__SECOES__-->', () => secoes);
mkdirSync(OUT, { recursive: true });
const arq = join(OUT, so ? `so-${so}.html` : 'index.html');
writeFileSync(arq, html);
console.log(`${arq}  ${(html.length / 1e6).toFixed(2)} MB  frentes: hoje${frentes.map((f) => ', ' + f).join('')}`);
