// Perfil de CPU: monta e troca bonecos e soma o tempo próprio por função. Uso: ANTES=<pasta> node src/b3d-orbita/teste/perfil.mjs [antes|agora]
import { pathToFileURL } from 'node:url';
import { abreChrome } from './chrome.mjs';
import { pacote, pagina } from './pacote.mjs';

const qual = process.argv[2] ?? 'agora';
const pk = await pacote('B', { antes: qual === 'antes' ? process.env.ANTES : null });
console.log('motor:', pk.usados.filter((u) => /orbita\/orbita|b3d-orbita\/motor\.ts/.test(u)));
const arq = pagina('perfil.html', [pk.js]);
const c = await abreChrome(9341);
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(arq).href });
  await new Promise((r) => setTimeout(r, 1500));
  console.log('aquece', await c.js(`(()=>{const out=[];for(const p of ['bia','caio','marina','bia','caio','marina']){const t=performance.now();const b=B.monta(p,{contexto:'${process.env.CTX ?? 'rua'}'});const r=B.desenha(b,'parado',0.6);B.termina(r);out.push(Math.round(performance.now()-t));b.dispose();}return out.join(' ')})()`));
  await c.cdp('Profiler.enable');
  await c.cdp('Profiler.setSamplingInterval', { interval: 200 });
  await c.cdp('Profiler.start');
  const ms = await c.js(`(()=>{let tot=0,js=0;const N=6;const P=['bia','caio','marina','lucia','theo','leo'];for(let i=0;i<N;i++){const t=performance.now();const b=B.monta(P[i%P.length],{contexto:'${process.env.CTX ?? 'rua'}'});const t1=performance.now();const r=B.desenha(b,'parado',0.6);B.termina(r);tot+=performance.now()-t;js+=t1-t;b.dispose();}return JSON.stringify({montar:Math.round(js/N),comQuadro:Math.round(tot/N)})})()`);
  const { profile } = await c.cdp('Profiler.stop');
  console.log('por boneco', ms);
  const self = new Map();
  const porId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas;
  profile.samples.forEach((id, i) => {
    const n = porId.get(id);
    const k = n.callFrame.functionName || '(anon ' + n.callFrame.lineNumber + ')';
    self.set(k, (self.get(k) ?? 0) + dt[i] / 1000 / 6);
  });
  // inclusivo
  const pai = new Map();
  for (const n of profile.nodes) for (const ch of n.children ?? []) pai.set(ch, n.id);
  const inc = new Map();
  profile.samples.forEach((id, i) => {
    const vistos = new Set();
    for (let x = id; x !== undefined; x = pai.get(x)) {
      const k = porId.get(x).callFrame.functionName;
      if (!k || vistos.has(k)) continue;
      vistos.add(k);
      inc.set(k, (inc.get(k) ?? 0) + dt[i] / 1000 / 6);
    }
  });
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(1).padStart(7)}  ${k}`).join('\n');
  console.log('\nPRÓPRIO (ms por boneco)\n' + top(self, 32));
  console.log('\nINCLUSIVO (ms por boneco)\n' + top(inc, 60));
} finally {
  await c.fecha();
}
