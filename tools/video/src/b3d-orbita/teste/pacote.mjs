// Empacota bancada.ts com o motor de agora e com o de antes (pasta em ANTES=...), sem gravar nada fora de out/b3d-troca.
import { build } from 'esbuild';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const SRC = resolve(AQUI, '..', '..');
export const OUT = resolve(SRC, '..', 'out', 'b3d-troca');
const MOTOR = join(SRC, 'b3d-orbita');
const dentro = (p, dir) => normalize(p).toLowerCase().startsWith(normalize(dir + sep).toLowerCase());

/** todo import que cairia em src/b3d-orbita (menos a pasta de teste) vai pra cópia guardada */
const antigo = (ANTES) => ({
  name: 'motor-antigo',
  setup(b) {
    b.onResolve({ filter: /.*/ }, async (a) => {
      if (a.pluginData === 'ja' || a.kind === 'entry-point') return;
      const deAntes = dentro(a.importer, ANTES);
      const base = deAntes ? join(MOTOR, a.resolveDir.slice(ANTES.length)) : a.resolveDir;
      const r = await b.resolve(a.path, { resolveDir: base, importer: a.importer, kind: a.kind, pluginData: 'ja' });
      if (r.errors.length) return r;
      if (dentro(r.path, MOTOR) && !dentro(r.path, join(MOTOR, 'teste'))) {
        const p = join(ANTES, r.path.slice(MOTOR.length));
        if (existsSync(p)) return { path: p };
      }
      return r;
    });
  },
});

export async function pacote(nome, { antes = null, minify = false } = {}) {
  const r = await build({
    entryPoints: [join(AQUI, 'bancada.ts')],
    bundle: true,
    minify,
    keepNames: !minify,
    format: 'iife',
    globalName: nome,
    target: 'es2020',
    write: false,
    logLevel: 'warning',
    metafile: true,
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: antes ? [antigo(resolve(antes))] : [],
  });
  const usados = Object.keys(r.metafile.inputs);
  mkdirSync(OUT, { recursive: true });
  return { js: r.outputFiles[0].text, usados };
}
export function pagina(arq, scripts) {
  const p = join(OUT, arq);
  writeFileSync(p, `<!doctype html><meta charset=utf8><meta name=viewport content="width=device-width"><body>${scripts.map((s) => `<script>${s.replace(/<\/script/gi, '<\\/script')}</script>`).join('')}</body>`);
  return p;
}
