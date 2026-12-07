// A troca de pessoa SEM nada pronto (01/12): a cor do cabelo muda a cada passo, então a pintura nunca vem da
// memória. A linha "pessoa (a conta da página)" de tempo.mjs repete três pessoas e mede a VOLTA a alguém já visto.
// Uso: RAPIDO=1 NUCLEOS=65535 ANTES=<pasta> node src/b3d-orbita/teste/pessoa-nova.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { abreChrome } from './chrome.mjs';
import { GENTE } from './casos.mjs';
import { OUT, pacote, pagina } from './pacote.mjs';

const N = Number(process.env.N ?? 12);
let semente = 12345;
const cor = () => '#' + (0x3a2010 + ((semente += 7919) % 0x5fffff)).toString(16).padStart(6, '0').slice(-6);
const SEM = { cabeca: 'nada', oculos: 'nada', brinco: 'nada', colar: 'nada', costas: 'nada', pulso: 'nada', quadril: 'nada', maoD: 'nada', maoE: 'nada', expr: 'ok' };
const liso = (c) => ({ corCima: c, corCima2: c });
// a roupa de partida da primeira versão (a mesma lista de b3d-app/Fotos.tsx)
const LIVRE = {
  bia: { cima: 'camiseta', ...liso('#FFC83D'), baixo: 'jeans', corBaixo: '#3E5BA8', pes: 'tenis', corPes: '#F4F5FF', brinco: 'argola' },
  caio: { cima: 'moletom', ...liso('#2EC4B6'), baixo: 'calca', corBaixo: '#2B3050', pes: 'tenis', corPes: '#F4F5FF' },
  marina: { cima: 'blusa', ...liso('#FF6B7A'), baixo: 'saia', corBaixo: '#283272', pes: 'bota', corPes: '#6B4A3A', brinco: 'ponto' },
  theo: { cima: 'camiseta', ...liso('#4DD0FF'), baixo: 'bermuda', corBaixo: '#283272', pes: 'chinelo', corPes: '#2EC4B6' },
  lucia: { cima: 'vestido', corCima: '#FF6B7A', corCima2: '#F4F5FF', baixo: 'saia', corBaixo: '#FF6B7A', pes: 'sapato', corPes: '#3A2A22', brinco: 'argola' },
  rafa: { cima: 'jaqueta', ...liso('#283272'), baixo: 'jeans', corBaixo: '#3E5BA8', pes: 'tenis', corPes: '#F4F5FF', oculos: 'redondo' },
  celia: { cima: 'manga-longa', ...liso('#2EC4B6'), baixo: 'calca', corBaixo: '#9AA0C4', pes: 'sapato', corPes: '#3A2A22', oculos: 'redondo' },
  antonio: { cima: 'moletom', ...liso('#9AA0C4'), baixo: 'calca', corBaixo: '#2B3050', pes: 'sapato', corPes: '#3A2A22', oculos: 'quadrado' },
  leo: { cima: 'camiseta', ...liso('#2EC4B6'), baixo: 'bermuda', corBaixo: '#283272', pes: 'tenis', corPes: '#F4F5FF' },
};
const L = (f) => Array.from({ length: N + 1 }, (_, i) => f(i));
const pesadas = [['bia', 'esporte'], ['caio', 'rua'], ['marina', 'rua']];
const LINHAS = {
  'as três do medidor (roupa pesada)': () => L((i) => ({ p: pesadas[i % 3][0], aj: { contexto: pesadas[i % 3][1] } })),
  'as nove, roupa de rua': () => L((i) => ({ p: GENTE[i % 9], aj: { contexto: 'rua' } })),
  'as nove, roupa grátis (1ª versão)': () => L((i) => ({ base: GENTE[i % 9], ctx: 'rua', ambos: { ...SEM, ...LIVRE[GENTE[i % 9]] }, cfg: { satelites: 0 } })),
};
const mediana = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const [velho, novo] = [await pacote('ANTES', { antes: process.env.ANTES, minify: true }), await pacote('AGORA', { minify: true })];
const c = await abreChrome(9351);
const saida = [];
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina('pessoa-nova.html', [velho.js, novo.js])).href });
  await new Promise((r) => setTimeout(r, 2500));
  await c.js('document.body.appendChild(AGORA.renderer().domElement)');
  await c.js(`window.carga=()=>{let s=0;const t=performance.now();for(let i=0;i<3e6;i++)s+=Math.sqrt(i)*Math.sin(i);window.x=s;return performance.now()-t}`);
  const regua = {};
  for (const k of [1, 4, 6]) {
    await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
    regua[k] = mediana(await c.js(`(async()=>{const o=[];for(let i=0;i<9;i++){await new Promise(r=>requestAnimationFrame(r));o.push(carga())}return o})()`));
  }
  console.log('lentidão de verdade:', [4, 6].map((k) => `${k}× pedido = ${(regua[k] / regua[1]).toFixed(1)}×`).join(', '));
  /** a configuração sai do motor de agora e vai igual, em texto, pros dois; a cor nova do cabelo entra aqui */
  const prontas = async (lista) => {
    const cfgs = JSON.parse(await c.js(`JSON.stringify(${JSON.stringify(lista)}.map((x)=>AGORA.configDe(x)))`));
    return cfgs.map((g) => {
      const corCabelo = cor();
      return { nome: '', pronta: { ...g, corpo: { ...g.corpo, corCabelo }, cabeca: { ...g.cabeca, look: { ...g.cabeca.look, corCabelo } } } };
    });
  };
  await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  for (const [X, tr] of [['ANTES', false], ['AGORA', false], ['AGORA', true]]) await c.js(`${X}.cronometra(${JSON.stringify((await prontas(LINHAS['as nove, roupa de rua']())).slice(0, 7))},${tr})`);
  for (const [nome, faz] of Object.entries(LINHAS)) {
    const linha = { nome };
    for (const k of [1, 4, 6]) {
      for (const [col, X, tr] of [['antes', 'ANTES', false], ['troca', 'AGORA', true]]) {
        const lista = await prontas(faz());
        await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
        const r = await c.js(`${X}.cronometra(${JSON.stringify(lista)},${tr})`);
        await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
        linha[col + k] = [Math.round(mediana(r.total)), Math.round(Math.max(...r.total)), r.total.filter((x) => x > 500).length];
      }
    }
    saida.push(linha);
    console.log(nome.padEnd(36), [1, 4, 6].map((k) => `${k}×: antes ${linha['antes' + k][0]} → agora ${linha['troca' + k][0]} (pior ${linha['troca' + k][1]}; ${linha['troca' + k][2]} de ${N} acima de 500)`).join(' | '));
  }
  writeFileSync(join(OUT, 'pessoa-nova.json'), JSON.stringify({ n: N, regua, saida }, null, 1));
  console.log('erros:', c.erros.length, c.erros.slice(0, 2));
} finally {
  await c.fecha();
}
