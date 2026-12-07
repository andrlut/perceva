// Compara pixel a pixel o motor de antes e o de agora. Uso: ANTES=<pasta> node src/b3d-orbita/teste/pixels.mjs [filtro]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SEM_PLACA, abreChrome } from './chrome.mjs';
import { CASOS } from './casos.mjs';
import { OUT, pacote, pagina } from './pacote.mjs';

const filtro = process.argv[2] ?? '';
const [velho, novo] = [await pacote('ANTES', { antes: process.env.ANTES }), await pacote('AGORA')];
const conta = (pk) => pk.usados.filter((u) => /troca-antes/.test(u)).length;
console.log(`arquivos do motor guardado: ANTES usa ${conta(velho)}, AGORA usa ${conta(novo)}`);
if (!conta(velho) || conta(novo)) throw new Error('os pacotes não estão separados');
const c = await abreChrome(9342, process.env.PLACA ? [] : SEM_PLACA);
const pasta = join(OUT, 'pixels');
mkdirSync(pasta, { recursive: true });
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina('pixels.html', [velho.js, novo.js])).href });
  await new Promise((r) => setTimeout(r, 2500));
  const itens = JSON.parse(await c.js('JSON.stringify(AGORA.Itens.ITENS.map((i) => i.id))'));
  let casos = [...CASOS, ...itens.flatMap((id) => [{ nome: `peça ${id}`, item: id, peca: true }, { nome: `peça ${id} no boneco`, item: id, peca: false }])];
  if (filtro) casos = casos.filter((x) => x.nome.includes(filtro));
  console.log(`${casos.length} casos`);
  const ruins = [];
  let piorRuido = { max: 0 },
    pior = { max: 0 },
    vazios = 0,
    minCheios = Infinity,
    ruidosos = 0,
    iguais = 0;
  for (let i = 0; i < casos.length; i++) {
    const k = JSON.stringify(casos[i]);
    const r = JSON.parse(
      await c.js(`(()=>{const k=${k};const a=ANTES.roda(k),a2=ANTES.roda(k),b=AGORA.roda(k);window.__a=a;window.__b=b;return JSON.stringify({ruido:AGORA.compara(a,a2),dif:AGORA.compara(a,b)})})()`),
    );
    if (r.ruido.max > piorRuido.max) piorRuido = { ...r.ruido, nome: casos[i].nome };
    if (r.ruido.max) ruidosos++;
    if (r.dif.max > pior.max) pior = { ...r.dif, nome: casos[i].nome };
    if (!r.dif.max) iguais++;
    if (r.dif.cheios < 500) (vazios++, console.log('VAZIO?', casos[i].nome, r.dif.cheios));
    minCheios = Math.min(minCheios, r.dif.cheios);
    if (r.dif.max > 0) {
      ruins.push({ nome: casos[i].nome, ...r.dif, ruido: r.ruido.max });
      if (ruins.length <= 12) for (const q of ['a', 'b']) writeFileSync(join(pasta, `dif${ruins.length}-${q}.jpg`), Buffer.from((await c.js(`AGORA.imagem(window.__${q})`)).split(',')[1], 'base64'));
    }
    if (i % 23 === 0) writeFileSync(join(pasta, `amostra${String(i).padStart(3, '0')}.jpg`), Buffer.from((await c.js('AGORA.imagem(window.__b)')).split(',')[1], 'base64'));
    if (i % 60 === 59) console.log(`  ${i + 1}/${casos.length}  diferentes: ${ruins.length}`);
  }
  console.log(`\n${casos.length} comparações | idênticas: ${iguais} | diferentes: ${ruins.length} | quase vazias: ${vazios} (menor: ${minCheios} pixels com desenho)`);
  console.log('ruído do próprio motor antigo (duas montagens):', ruidosos, 'casos com diferença; pior', JSON.stringify(piorRuido));
  console.log('maior diferença antes × agora:', JSON.stringify(pior));
  for (const x of ruins.slice(0, 40)) console.log('  ', JSON.stringify(x));
  console.log('erros na página:', c.erros.length, c.erros.slice(0, 3));
} finally {
  await c.fecha();
}
