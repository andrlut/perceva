// O gole entra e sai sem estalo (14/12, do motor dos vídeos 3D). A mão está num alvo (pesoR = 1) e o gole
// entra em N quadros (7, como no kit3d, e 15) enquanto o alvo sai; depois sai do mesmo jeito e o alvo
// volta. Mede o giro de ombro, cotovelo e punho entre quadros vizinhos: a entrada e a saída do gole não
// podem saltar mais que 1,5× o maior salto do meio dele (era ali que o braço estalava).
// Uso: node src/b3d-orbita/teste/gole.mjs   (com ANTES=<pasta troca-antes>, roda também o motor guardado)
import { pathToFileURL } from 'node:url';
import { SEM_PLACA, abreChrome } from './chrome.mjs';
import { pacote, pagina } from './pacote.mjs';

const pks = [await pacote('AGORA')];
if (process.env.ANTES) pks.unshift(await pacote('ANTES', { antes: process.env.ANTES }));
const c = await abreChrome(9343, SEM_PLACA);
const mede = (G, N) => `(() => {
  const N = ${N};
  const X = ${G}, M = X.M, T = X.THREE;
  const b = M.criaBoneco(M.lookDoElenco('bia', 'esporte'));
  M.segura(b, 'D', 'copo');
  const bebe = M.ANIM.beber, pico = [0, 0.4, 0.8, 1.2, 1.6, 2, 2.4].map((t) => bebe(t).bebeR).filter(Boolean).sort((a, z) => z[0] - a[0])[0];
  const base = (t) => M.ANIM.respirar(t);
  // o alvo: a mão parada, 12 cm pra frente e 8 pra cima, no espaço da cabeça
  M.posa(b, base(0), 0);
  b.rig.wrR.updateMatrixWorld(true);
  const w = b.rig.wrR.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.08, 0.12));
  const alvo = b.rig.head.worldToLocal(w).toArray();
  const fade = (i, a, n) => Math.min(1, Math.max(0, (i - a) / n));
  const quadros = [];
  for (let i = 0; i < 56; i++) {
    const wg = i < 28 ? fade(i, 6, N) : 1 - fade(i, 32, N);
    const p = { ...base(i / 30), alvoR: alvo, pesoR: [1 - wg, 0.6, 0], dicaR: [1, 0.15, -0.05] };
    if (wg > 0) p.bebeR = [wg * pico[0], pico[1], pico[2]];
    M.posa(b, p, i / 30);
    quadros.push({ wg, q: ['shR', 'elR', 'wrR'].map((k) => b.rig[k].quaternion.clone()) });
  }
  const ang = (a, z) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(z)))) * 180 / Math.PI;
  const saltos = quadros.slice(1).map((f, i) => ({ i: i + 1, wg: f.wg, de: Math.max(...f.q.map((q, k) => ang(q, quadros[i].q[k]))) }));
  const pior = saltos.reduce((a, s) => (s.de > a.de ? s : a));
  const entrada = saltos.find((s) => s.wg > 0 && quadros[s.i - 1].wg === 0), saida = saltos.find((s) => s.wg === 0 && quadros[s.i - 1].wg > 0);
  const meio = saltos.filter((s) => s.wg > 0 && quadros[s.i - 1].wg > 0).map((s) => s.de);
  return JSON.stringify({ entrada: +entrada.de.toFixed(2), saida: +saida.de.toFixed(2), maiorNoMeio: +Math.max(...meio).toFixed(2), pior: { quadro: pior.i, graus: +pior.de.toFixed(2) } });
})()`;
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina('gole.html', pks.map((p) => p.js))).href });
  await new Promise((r) => setTimeout(r, 2000));
  let falhou = false;
  for (const N of [7, 15]) for (const G of pks.length === 2 ? ['ANTES', 'AGORA'] : ['AGORA']) {
    const r = JSON.parse(await c.js(mede(G, N)));
    const ok = r.entrada <= r.maiorNoMeio * 1.5 && r.saida <= r.maiorNoMeio * 1.5;
    console.log(`${G}, gole em ${N} quadros: entrada ${r.entrada}°, saída ${r.saida}°, maior salto no meio do gole ${r.maiorNoMeio}°, pior quadro ${r.pior.quadro} (${r.pior.graus}°) → ${ok ? 'sem estalo' : 'ESTALO'}`);
    if (G === 'AGORA' && !ok) falhou = true;
  }
  if (falhou) process.exitCode = 1;
} finally {
  await c.fecha?.();
}
