// Cronometra cada tipo de troca a 1×, 4× e 6× de lentidão do processador (o mesmo método nos dois motores).
// "antes" = soltar e montar do zero no motor guardado (o que o editor faria hoje); "do zero" = o mesmo no
// motor de agora; "troca" = b.troca(). Cada número é a mediana. Uso: ANTES=<pasta> node src/b3d-orbita/teste/tempo.mjs [filtro]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { abreChrome } from './chrome.mjs';
import { GENTE } from './casos.mjs';
import { OUT, pacote, pagina } from './pacote.mjs';

const N = Number(process.env.N ?? 9);
// uma cor de cabelo diferente por passo: a textura nunca vem pronta da rodada anterior
let semente = 0;
const cor = () => '#' + (0x3a2010 + ((semente += 7919) % 0x5fffff)).toString(16).padStart(6, '0').slice(-6);
const L = (f) => Array.from({ length: N + 1 }, (_, i) => f(i));
const CAB = ['longo', 'curto', 'black', 'chanel', 'trancas', 'rabo', 'fade', 'cacheado', 'coque', 'ondulado', 'calvo', 'cachinhos', 'raspado', 'grisalho'];
const CIMA = ['camiseta', 'moletom', 'jaqueta', 'manga-longa', 'blusa', 'vestido'];
const BAIXO = ['jeans', 'calca', 'bermuda', 'saia', 'legging', 'short'];
const PES = ['tenis', 'sapato', 'bota', 'chinelo'];
const CORES = ['#F4F5FF', '#9AA0C4', '#2B3050', '#283272', '#4DD0FF', '#2EC4B6', '#FF6B7A', '#FFC83D'];
const m = (ambos, base = 'marina') => ({ base, ctx: 'casa', ambos: { cabeca: 'nada', ...ambos } });
const OPS = {
  'pessoa (a conta da página)': [['bia', 'esporte'], ['caio', 'rua'], ['marina', 'rua'], ['bia', 'esporte'], ['caio', 'rua'], ['marina', 'rua'], ['bia', 'esporte'], ['caio', 'rua'], ['marina', 'rua'], ['bia', 'esporte']].slice(0, N + 1).map(([p, contexto]) => ({ p, aj: { contexto } })),
  'pessoa (as nove, cabelo sempre novo)': L((i) => ({ base: GENTE[i % 9], ctx: 'casa', ambos: { corCabelo: cor() } })),
  'cabeça de outra pessoa': L((i) => ({ base: 'bia', ctx: 'casa', cabeca: {}, cabecaDe: GENTE[(i * 2) % 9], corC: cor() })),
  'penteado': L((i) => m({ cabelo: CAB[i % 14], corCabelo: cor() })),
  'cor do cabelo (longo)': L(() => m({ cabelo: 'longo', corCabelo: cor() })),
  'cor do cabelo (tranças)': L(() => m({ cabelo: 'trancas', corCabelo: cor() })),
  'pele': L((i) => m({ cabelo: 'longo', pele: 'p' + ((i % 6) + 1) })),
  'pele (tranças)': L((i) => m({ cabelo: 'trancas', corCabelo: '#2b1a12', pele: 'p' + ((i % 6) + 1) })),
  'olhos': L((i) => m({ olhos: i % 2 ? '#3f8f5f' : '#3b2416' })),
  'barba': L((i) => m({ barba: ['nada', 'rala', 'cheia', 'bigode'][i % 4] }, 'caio')),
  'óculos': L((i) => m({ oculos: ['nada', 'redondo', 'quadrado'][i % 3] })),
  'brinco': L((i) => m({ brinco: ['nada', 'argola', 'ponto'][i % 3], cabelo: 'black' })),
  'expressão': L((i) => m({ expr: ['ok', 'feliz', 'serio'][i % 3] })),
  'roupa de cima': L((i) => m({ cima: CIMA[i % 6] })),
  'cor de cima': L((i) => m({ cima: 'moletom', corCima: CORES[i % 8] })),
  'roupa de baixo': L((i) => m({ baixo: BAIXO[i % 6], cima: 'camiseta' })),
  'cor de baixo': L((i) => m({ baixo: 'calca', cima: 'camiseta', corBaixo: CORES[i % 8] })),
  'calçado': L((i) => m({ pes: PES[i % 4] })),
  'prótese e robótico': L((i) => ({ p: 'caio', aj: { contexto: 'casa', ...[{}, { pernaD: 'protese' }, { bracoE: 'robotico' }, { pernaE: 'robotica' }][i % 4] } })),
  'objeto da mão (1ª vez)': ['nada', 'garrafa', 'halter', 'copo', 'coqueteleira', 'suco', 'livro', 'xicara', 'maleta', 'planta'].slice(0, N + 1).map((x) => ({ base: 'theo', ctx: 'casa', corpo: { maoD: x } })),
  'chapéu': L((i) => m({ cabeca: ['nada', 'bone', 'gorro', 'chapeu', 'faixa', 'fone'][i % 6], corCabelo: cor() })),
  'mochila e bolsa': L((i) => m({ costas: ['nada', 'mochila', 'bolsa'][i % 3] }, 'caio')),
};
const mediana = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const filtro = process.argv[2] ?? '';
const lentos = (process.env.LENTO ?? '1,4,6').split(',').map(Number);
const [velho, novo] = [await pacote('ANTES', { antes: process.env.ANTES, minify: true }), await pacote('AGORA', { minify: true })];
const c = await abreChrome(9346);
const linhas = [];
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina('tempo.html', [velho.js, novo.js])).href });
  await new Promise((r) => setTimeout(r, 2500));
  await c.js('document.body.appendChild(AGORA.renderer().domElement)');
  // quanto a lentidão pedida vale de verdade: o mesmo laço puro de código em cada uma
  await c.js(`window.carga=()=>{let s=0;const t=performance.now();for(let i=0;i<3e6;i++)s+=Math.sqrt(i)*Math.sin(i);window.x=s;return performance.now()-t}`);
  const regua = {};
  for (const k of [1, ...lentos]) {
    await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
    regua[k] = mediana(await c.js(`(async()=>{const o=[];for(let i=0;i<9;i++){await new Promise(r=>requestAnimationFrame(r));o.push(carga())}return o})()`));
  }
  console.log('lentidão de verdade:', lentos.map((k) => `${k}× pedido = ${(regua[k] / regua[1]).toFixed(1)}×`).join(', '));
  await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  // aquece o compilador do navegador nos dois motores antes de medir
  for (const X of ['ANTES', 'AGORA']) await c.js(`${X}.cronometra(${JSON.stringify(OPS['pessoa (as nove, cabelo sempre novo)'].slice(0, 6))},false)`);
  await c.js(`AGORA.cronometra(${JSON.stringify(OPS['pessoa (as nove, cabelo sempre novo)'].slice(0, 6))},true)`);
  for (const [nome, lista0] of Object.entries(OPS)) {
    if (!nome.includes(filtro)) continue;
    const linha = { nome };
    for (const k of lentos) {
      await c.cdp('Emulation.setCPUThrottlingRate', { rate: k });
      for (const [col, X, troca] of [['antes', 'ANTES', false], ['zero', 'AGORA', false], ['troca', 'AGORA', true]]) {
        // cabeça de outra pessoa: o look da cabeça vem do elenco
        const r = await c.js(`(async()=>{const l=${JSON.stringify(lista0)}.map(c=>c.cabecaDe?{...c,cabeca:{...${X}.M.lookDoElenco(c.cabecaDe,'casa'),acab:'polido',orbita:true,corCabelo:c.corC}}:c);return ${X}.cronometra(l,${troca})})()`);
        linha[`${col}${k}`] = [Math.round(mediana(r.js)), Math.round(mediana(r.total)), Math.round(Math.max(...r.total))];
      }
    }
    linhas.push(linha);
    console.log(nome.padEnd(38), lentos.map((k) => `${k}×  ` + ['antes', 'zero', 'troca'].map((q) => `${q} ${linha[q + k][0]}/${linha[q + k][1]} (pior ${linha[q + k][2]})`).join('  ')).join('\n' + ' '.repeat(39)));
  }
  await c.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  writeFileSync(join(OUT, 'tempo.json'), JSON.stringify({ n: N, regua, linhas }, null, 1));
  console.log('cada par é: só o código / o código mais o próximo quadro, em ms (mediana de', N + ')');
  console.log('erros na página:', c.erros.length, c.erros.slice(0, 3));
} finally {
  await c.fecha();
}
