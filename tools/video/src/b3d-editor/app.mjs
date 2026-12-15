// Empacota a página do boneco pro APP (14/12): um HTML só, sem nenhum pedido pra fora (as fontes são as do sistema
// e as imagens vão embutidas), que o app carrega num WebView (react-native-webview) com o texto de
// `out/b3d-editor-app/pagina.gen.ts`. O contrato com o app é protocolo.ts (cópia byte a byte do combinado).
// Uso (de tools/video): node src/b3d-editor/app.mjs
//   → out/b3d-editor-app/pagina.gen.ts (pro app) e out/b3d-editor-app/index.html (pro teste: teste/app.mjs)
// Confere antes de escrever:
//  - nada de src/b3d-app (interno) nem dos módulos de laboratório (demo.ts, b3d-demo) no pacote (metafile);
//  - as 18 grátis e as 35 Premium de pecas.ts batem com b3d-fechado/itens.ts e com a regra da divisão;
//  - a folha de miniaturas tem uma célula por opção;
//  - protocolo.ts igual ao contrato, quando BONECO_CONTRATO aponta pra ele.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..');
const OUT = join(RAIZ, 'out', 'b3d-editor-app');
const IMAGENS = join(RAIZ, 'out', 'b3d-editor', 'm');
/** o tamanho que a página deve caber (o app carrega como texto) */
const TETO = 1.8e6;
const comum = { bundle: true, target: 'es2020', write: false, legalComments: 'none', logLevel: 'warning' };
const falha = (m) => {
  throw new Error(m);
};

// ---- o contrato
const protocolo = readFileSync(join(AQUI, 'protocolo.ts'), 'utf8');
const versao = /export const PROTOCOLO = (\d+);/.exec(protocolo)?.[1];
if (!versao) falha('protocolo.ts sem PROTOCOLO');
if (process.env.BONECO_CONTRATO && readFileSync(process.env.BONECO_CONTRATO, 'utf8') !== protocolo) falha(`protocolo.ts não é igual a ${process.env.BONECO_CONTRATO}`);

// ---- módulos puros, pra conferir (catalogo.ts confere sozinho, ao carregar, que as Premium batem com pecas.ts)
async function carrega(arq) {
  const r = await build({ ...comum, entryPoints: [join(AQUI, arq)], format: 'esm' });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
}
const { CELULAS, COLUNAS, LINHAS } = await carrega('celulas.ts');
const { GRATIS, PREMIUM } = await carrega('pecas.ts');
const { VERSAO } = await carrega('catalogo.ts');

// ---- a divisão 18/35: a mesma regra de b3d-app/build.mjs (interno), aplicada em b3d-fechado/itens.ts
const linhas = readFileSync(join(RAIZ, 'src', 'b3d-fechado', 'itens.ts'), 'utf8')
  .split('\n')
  .filter((l) => /^\s*\{ id: '/.test(l) && l.includes('porta:'));
const itens = linhas.map((l) => ({ id: /id: '([^']+)'/.exec(l)[1], grupo: /grupo: '([^']+)'/.exec(l)[1], decidir: /porta: DECIDIR/.test(l) }));
const gratisPelaRegra = itens.filter((x) => (x.decidir && (x.grupo === 'roupas' || x.grupo === 'calcados')) || /^(oculos-redondo|oculos-quadrado|brinco-ponto|brinco-argola)$/.test(x.id)).map((x) => x.id);
const premiumPelaRegra = itens.map((x) => x.id).filter((id) => !gratisPelaRegra.includes(id));
const mesmo = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
if (itens.length !== 53) falha(`itens.ts tem ${itens.length} peças (a divisão é de 53)`);
if (!mesmo(gratisPelaRegra, Object.keys(GRATIS))) falha(`as grátis de pecas.ts não batem com itens.ts: ${gratisPelaRegra.filter((x) => !GRATIS[x]).join(', ')}`);
if (!mesmo(premiumPelaRegra, Object.keys(PREMIUM))) falha(`as Premium de pecas.ts não batem com itens.ts: ${premiumPelaRegra.filter((x) => !PREMIUM[x]).join(', ')}`);

// ---- as imagens (as do protótipo, mais comprimidas: node src/b3d-editor/imagens.mjs faz as duas)
function webp(arq) {
  const b = readFileSync(join(IMAGENS, arq));
  if (b.toString('latin1', 8, 16) !== 'WEBPVP8X') falha(`${arq} não é o webp esperado`);
  return { b, w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
}
const minis = webp('minis-app.webp');
if (minis.w / COLUNAS !== 200 || minis.h / LINHAS !== 200) falha(`minis-app.webp tem ${minis.w}×${minis.h}, e o catálogo pede ${COLUNAS}×${LINHAS} células de 200: rode imagens.mjs`);
const pessoas = webp('pessoas-app.webp');
if (pessoas.w !== 9 * 320 || pessoas.h !== 528) falha(`pessoas-app.webp tem ${pessoas.w}×${pessoas.h}: rode imagens.mjs`);
const dataUrl = (x) => 'data:image/webp;base64,' + x.b.toString('base64');

// ---- o código
const r = await build({
  ...comum,
  entryPoints: [join(AQUI, 'app.ts')],
  minify: true,
  format: 'iife',
  metafile: true,
  define: { 'process.env.NODE_ENV': '"production"', __APP__: 'true' },
});
const entradas = Object.entries(r.metafile.outputs)[0][1].inputs;
const usadas = Object.entries(entradas)
  .filter(([, v]) => v.bytesInOutput > 0)
  .map(([k]) => k.replace(/\\/g, '/'));
const proibidas = usadas.filter((k) => /(^|\/)src\/b3d-app\//.test(k) || /(^|\/)demo\.tsx?$/.test(k) || /(^|\/)src\/b3d-demo\//.test(k) || /(^|\/)b3d-editor\/(banco|Folhas|imagens)\b/.test(k));
if (proibidas.length) falha('o pacote do app puxou o que não devia:\n  ' + proibidas.join('\n  '));
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

// ---- o documento
let molde = readFileSync(join(AQUI, 'molde.html'), 'utf8')
  .replace(/<!--só-artefato-->[\s\S]*?<!--\/só-artefato-->\n?/g, '')
  .replace(/<!--\/?só-app-->\n?/g, '');
if (!molde.includes(`/ ${COLUNAS}00% ${LINHAS}00% no-repeat`)) falha(`o tamanho da folha em molde.html não bate com ${COLUNAS} × ${LINHAS} células`);
for (const [de, para] of [
  ['url("m/minis.webp")', `url("${dataUrl(minis)}")`],
  ['url("m/pessoas.webp")', `url("${dataUrl(pessoas)}")`],
]) {
  if (!molde.includes(de)) falha(`faltou ${de} em molde.html`);
  molde = molde.split(de).join(para);
}
const ini = molde.indexOf('<style>'),
  fim = molde.indexOf('</style>') + '</style>'.length;
if (ini < 0 || fim < ini) falha('molde.html sem <style>');
// Só ASCII na página: o Hermes guarda em UTF-16 (2 bytes por letra) qualquer texto com UM caractere fora
// do ASCII, e a página inteira dobraria de tamanho no app (1,7 → 3,4 MB). Então: CSS sem comentário e com
// escape CSS no que sobrar (o "·"), HTML com entidade numérica, e o JS já sai ASCII do esbuild (conferido).
const ascii = (t, esc) => t.replace(/[^\x00-\x7f]/gu, (c) => esc(c.codePointAt(0).toString(16)));
const estilo = ascii(molde.slice(ini, fim).replace(/\/\*[\s\S]*?\*\//g, ''), (h) => `\\${h} `);
if (/[^\x00-\x7f]/.test(js)) falha('o JS da página saiu com caractere fora do ASCII (o esbuild devia escapar)');
let corpo = ascii(molde.slice(fim).replace(/^\s*<!--[\s\S]*?-->\s*/, ''), (h) => `&#x${h};`);
if (!corpo.includes('/*__JS__*/')) falha('faltou o lugar do script em molde.html');
corpo = corpo.split('/*__JS__*/').join(js);
/** as fontes do sistema no lugar das do Google (a página não pede nada pra fora) */
const FONTES = `<style>:root { --display: Georgia, "Noto Serif", "Times New Roman", serif; --body: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }</style>`;
const html = [
  '<!doctype html>',
  '<html lang="pt-BR">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">',
  '<title>Perceva</title>',
  estilo,
  FONTES,
  '</head>',
  '<body>',
  corpo.trim(),
  '</body>',
  '</html>',
  '',
].join('\n');

// nada de pedido pra fora nem de coisa do claude.ai
for (const [o, re] of [
  ['meta do claude.ai', /claude:/],
  ['Google Fonts', /fonts\.(googleapis|gstatic)\.com/],
  ['imagem por caminho', /url\(\s*["']?(?!data:)[^)"']+\.(webp|png|jpe?g|svg)/i],
  ['<link>', /<link\b/i],
  ['<img src> de fora', /<img[^>]+src=["']?https?:/i],
  ['caractere fora do ASCII (o Hermes dobraria a página)', /[^\x00-\x7f]/],
]) {
  if (re.test(html)) falha(`a página do app tem ${o}`);
}

// ---- pro app: um módulo TypeScript com o texto (JSON, com </script e as quebras de linha do JS escapadas)
const literal = JSON.stringify(html)
  .replace(/<\/script/gi, '<\\/script')
  .replace(/\u2028/g, '\\u2028')
  .replace(/\u2029/g, '\\u2029');
const ts = [
  '// GERADO por tools/video/src/b3d-editor/app.mjs — não edite à mão: rode `node src/b3d-editor/app.mjs` em tools/video.',
  '// A página do boneco 3D (editor + vivo) que o app carrega no WebView. Contrato: protocolo.ts (PROTOCOLO = ' + versao + ').',
  `// Catálogo v${VERSAO}; ${Object.keys(GRATIS).length} peças grátis e ${Object.keys(PREMIUM).length} Premium; ${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB.`,
  `export const BONECO_PAGINA_PROTOCOLO = ${versao};`,
  `export const BONECO_HTML = ${literal};`,
  '',
].join('\n');

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'pagina.gen.ts'), ts);
writeFileSync(join(OUT, 'index.html'), html);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const tamanho = Buffer.byteLength(html);
const partes = { js: Buffer.byteLength(js), minis: Math.ceil((minis.b.length * 4) / 3), pessoas: Math.ceil((pessoas.b.length * 4) / 3) };
console.log(`${relative(RAIZ, join(OUT, 'index.html'))}  ${tamanho} bytes (${(tamanho / 1e6).toFixed(3)} MB; JS ${kb(partes.js)}, miniaturas ${kb(partes.minis)}, pessoas ${kb(partes.pessoas)})`);
console.log(`${relative(RAIZ, join(OUT, 'pagina.gen.ts'))}  ${Buffer.byteLength(ts)} bytes`);
console.log(`${usadas.length} módulos no pacote; nada de b3d-app, demo nem banco. ${CELULAS.length} miniaturas; catálogo v${VERSAO}; 18 grátis + 35 Premium conferidas com itens.ts.`);
if (tamanho > TETO) falha(`a página passou do teto de ${(TETO / 1e6).toFixed(1)} MB`);
writeFileSync(join(OUT, 'pacote.json'), JSON.stringify({ tamanho, partes, modulos: usadas }, null, 1));
