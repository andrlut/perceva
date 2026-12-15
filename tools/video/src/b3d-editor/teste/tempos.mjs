// Os tempos das trocas, medidos pela PRÓPRIA página (os números que ela grava junto com o boneco): do toque até
// a imagem nova desenhada, por tipo de escolha, com o processador normal e mais lento de propósito. Cada tipo
// usa uma página nova, então quase tudo é a primeira vez (o caso lento). É uma simulação no PC, não um celular.
// Uso (de tools/video, depois do build): RAPIDO=1 NUCLEOS=65535 node src/b3d-editor/teste/tempos.mjs [1,4,6]
// (sem RAPIDO e NUCLEOS, o Windows muda o Chrome de núcleo no meio, e os números não servem)
import { abreTeste, espera } from './comum.mjs';

const lentos = (process.argv[2] ?? '1,4,6').split(',').map(Number);
const c = await abreTeste(9365);
const { js, ate, tela, abre, toca, quadros, comeca } = c;
const TIPOS = {
  'pele': ['rosto', 'pele'],
  'cabelo (13)': ['rosto', 'cabelo'],
  'cor do cabelo': ['rosto', 'corCabelo', 'cabelo-longo'],
  'olhos, barba, óculos e brincos': ['rosto', 'olhos,barba,oculos,brinco'],
  'peça de cima': ['roupa', 'cima'],
  'peça de baixo': ['roupa', 'baixo'],
  'calçado': ['roupa', 'pes'],
  'cores da roupa': ['roupa', 'corCima,corPes'],
  'corpo (9)': ['corpo', 'de'],
  'braços e pernas': ['corpo', 'bracoD,bracoE,pernaD,pernaE'],
};
try {
  // a lentidão pedida não é exata: mede quanto ela vale de verdade, com um laço puro de código
  const carga = () => js(`(async () => { const o = []; for (let k = 0; k < 9; k++) { await new Promise((r) => requestAnimationFrame(r)); let s = 0; const t = performance.now(); for (let i = 0; i < 3e6; i++) s += Math.sqrt(i) * Math.sin(i); window.lixo = s; o.push(performance.now() - t); } return o.sort((a, b) => a - b)[4]; })()`);
  await tela(390, 844, { escala: 2 });
  await abre();
  const base = await carga();
  for (const k of lentos) {
    await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
    const real = (await carga()) / base;
    console.log(`\nprocessador ${k}× pedido (${real.toFixed(1)}× de verdade)`);
    const todas = [];
    for (const [nome, [aba, grupos, antes]] of Object.entries(TIPOS)) {
      await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
      await abre();
      await comeca('leo');
      await toca('#aba-' + aba);
      if (antes) await toca('#' + antes);
      await quadros(8);
      // o que foi feito até aqui fica fora da conta: só interessa o que vem agora
      const antesN = antes ? 1 : 0;
      await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
      for (const g of grupos.split(',')) {
        for (const id of await js(`[...document.querySelectorAll('#grupo-${g} input')].map((i) => i.id)`)) {
          await toca('#' + id);
          if (await js(`document.getElementById('folha').open`)) await toca('#f-ouro');
          await quadros(6);
          await espera(60);
        }
      }
      await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
      await toca('#salvar');
      await ate(`!document.getElementById('aparece').hidden`);
      const t = await js(`JSON.parse(JSON.stringify(__m.sets[0].d.trocas))`);
      todas.push(t.maior);
      console.log(`  ${nome.padEnd(32)} ${String(t.n - antesN).padStart(2)} trocas   mediana ${String(t.mediana).padStart(4)} ms   a mais lenta ${String(t.maior).padStart(4)} ms${t.maior > 500 ? '   acima da meta de 500' : ''}`);
    }
    console.log(`  a mais lenta de todas: ${Math.max(...todas)} ms (meta: 500)`);
  }
  console.log('\nerros no console:', c.erros.length);
} finally {
  await c.fecha();
}
