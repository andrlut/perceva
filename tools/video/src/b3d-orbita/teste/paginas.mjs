// Confere que as páginas que usam o motor ainda empacotam, sem gravar nada (as saídas publicadas ficam como estão).
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SRC } from './pacote.mjs';
for (const p of ['b3d-fechado/main.ts', 'b3d-app/main.ts', 'b3d-demo/main.ts']) {
  const entrada = join(SRC, p);
  if (!existsSync(entrada)) {
    console.log('não existe', p);
    continue;
  }
  const r = await build({ entryPoints: [entrada], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none', logLevel: 'warning', metafile: true, define: { 'process.env.NODE_ENV': '"production"' } });
  const usa = Object.keys(r.metafile.inputs).filter((x) => /b3d-orbita\//.test(x) && !/b3d-orbita-v/.test(x));
  console.log(p, (r.outputFiles[0].contents.length / 1e6).toFixed(2), 'MB, avisos', r.warnings.length, '| arquivos do motor novo:', usa.length, '| de teste:', usa.filter((x) => /teste/.test(x)).length);
}
