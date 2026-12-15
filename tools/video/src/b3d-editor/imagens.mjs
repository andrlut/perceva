// Gera as imagens prontas do editor em out/b3d-editor/m/: desenha as folhas com o motor (Folhas.tsx, no Remotion)
// e converte pra webp (as do protótipo e as `-app`, mais leves, que app.mjs embute na página do app). Precisa rodar de novo quando o catálogo, o manequim ou o motor mudar.
// Uso (de tools/video): node src/b3d-editor/imagens.mjs [porta]
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..');
const OUT = join(RAIZ, 'out', 'b3d-editor', 'm');
const porta = process.argv[2] ?? '3971';
const tmp = mkdtempSync(join(tmpdir(), 'folhas-editor-'));
mkdirSync(OUT, { recursive: true });
try {
  for (const [id, arq] of [['Minis', 'minis'], ['Pessoas', 'pessoas']]) {
    const png = join(tmp, `${id}.png`);
    execFileSync(process.execPath, [join(RAIZ, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'still', 'src/b3d-editor/Folhas.tsx', id, png, '--image-format=png', '--gl=angle', '--bundle-cache=false', '--log=error', '--timeout=180000', `--port=${porta}`], { cwd: RAIZ, stdio: 'inherit' });
    const webp = join(OUT, `${arq}.webp`);
    execFileSync('python', ['-c', 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); im.save(sys.argv[2], quality=88, method=6, alpha_quality=90); print(sys.argv[2], im.size)', png, webp], { stdio: 'inherit' });
    // a do app (app.mjs) vai embutida na página, que tem teto de tamanho: um pouco mais comprimida, da mesma imagem
    const app = join(OUT, `${arq}-app.webp`);
    execFileSync('python', ['-c', 'import sys; from PIL import Image; im = Image.open(sys.argv[1]); im.save(sys.argv[2], quality=80, method=6, alpha_quality=80); print(sys.argv[2], im.size)', png, app], { stdio: 'inherit' });
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
