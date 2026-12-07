// O primeiro boneco de uma página recém-aberta (código frio, shaders por compilar), nos dois motores.
// Cada medida é uma página nova; o número é a mediana. Uso: ANTES=<pasta> node src/b3d-orbita/teste/abrir.mjs
import { pathToFileURL } from 'node:url';
import { abreChrome } from './chrome.mjs';
import { pacote, pagina } from './pacote.mjs';
const N = 7;
const mediana = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const arq = {};
for (const [nome, antes] of [['antes', process.env.ANTES], ['agora', null]]) arq[nome] = pathToFileURL(pagina(`abrir-${nome}.html`, [(await pacote('B', { antes, minify: true })).js])).href;
const c = await abreChrome(9348);
try {
  for (const k of [1, 4, 6]) {
    for (const nome of ['antes', 'agora']) {
      const js = [],
        total = [];
      for (let i = 0; i < N + 1; i++) {
        await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
        await c.cdp('Page.navigate', { url: 'about:blank' });
        await c.cdp('Page.navigate', { url: arq[nome] });
        await new Promise((r) => setTimeout(r, 900));
        await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
        const [a, b] = await c.js(`(async()=>{B.renderer(760,1000);await new Promise(r=>requestAnimationFrame(r));const t=performance.now();const b=B.monta('bia',{contexto:'esporte'});const t1=performance.now();B.termina(B.desenha(b,'parado',0.6,undefined,760,1000));return [t1-t,performance.now()-t]})()`);
        // a primeira de cada motor aquece o cache de shaders do disco: não conta
        if (i) (js.push(a), total.push(b));
      }
      console.log(`${k}×  ${nome}: só o código ${Math.round(mediana(js))} ms, até o primeiro quadro ${Math.round(mediana(total))} ms`);
    }
  }
  console.log('erros', c.erros.length);
} finally {
  await c.fecha();
}
