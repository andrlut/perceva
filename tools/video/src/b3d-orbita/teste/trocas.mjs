// Confere a troca parcial: A → B → A, pixel a pixel, contra o motor de ANTES montando B (e A) do zero.
// Uso: ANTES=<pasta> node src/b3d-orbita/teste/trocas.mjs [filtro]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SEM_PLACA, abreChrome } from './chrome.mjs';
import { GENTE } from './casos.mjs';
import { OUT, pacote, pagina } from './pacote.mjs';

const R = { modo: 'rosto', yaw: 0.4 };
const par = (nome, de, para) => ({ nome, de, para });
const t = [];
// a mesma pessoa, uma coisa por vez (o editor)
const ed = (nome, base, campo, a, b, extra = {}) => t.push(par(nome, { base, ambos: { ...campo, ...a }, ...extra }, { base, ambos: { ...campo, ...b }, ...extra }));
const CABELOS = ['curto', 'chanel', 'longo', 'coque', 'rabo', 'black', 'trancas', 'fade', 'cacheado', 'ondulado', 'calvo', 'cachinhos', 'raspado', 'grisalho'];
CABELOS.forEach((h, i) => ed(`cabelo ${h} > ${CABELOS[(i + 5) % 14]}`, GENTE[i % 9], { cabeca: 'nada' }, { cabelo: h }, { cabelo: CABELOS[(i + 5) % 14] }, { vista: i % 2 ? R : undefined }));
for (const h of ['longo', 'black', 'trancas', 'fade']) ed(`cor do cabelo ${h}`, 'marina', { cabelo: h, cabeca: 'nada' }, { corCabelo: '#3b2416' }, { corCabelo: '#c9572f' }, { vista: R });
for (const h of ['curto', 'trancas', 'fade', 'raspado']) ed(`pele ${h}`, 'caio', { cabelo: h }, { pele: 'p2' }, { pele: 'p5' });
for (const h of ['nada', 'bone', 'gorro', 'chapeu', 'faixa', 'fone']) ed(`chapeu ${h} > bone`, 'antonio', {}, { cabeca: h }, { cabeca: h === 'bone' ? 'fone' : 'bone' }, { ctx: 'rua', vista: { modo: 'corpo', yaw: 2.7 } });
ed('oculos', 'theo', {}, { oculos: 'nada' }, { oculos: 'quadrado' }, { vista: R });
ed('brinco', 'marina', { cabelo: 'coque' }, { brinco: 'ponto' }, { brinco: 'argola' }, { vista: { modo: 'rosto', yaw: 0.9 } });
ed('tira o brinco', 'theo', { cabelo: 'curto' }, { brinco: 'argola' }, { brinco: 'nada' }, { vista: { modo: 'rosto', yaw: 0.9 } });
ed('olhos', 'bia', {}, { olhos: '#3b2416' }, { olhos: '#3f8f5f' }, { vista: R });
ed('barba', 'caio', {}, { barba: 'nada' }, { barba: 'cheia' }, { vista: R });
ed('expressao', 'rafa', {}, { expr: 'ok' }, { expr: 'feliz' }, { vista: R });
const CIMA = ['camiseta', 'moletom', 'jaqueta', 'manga-longa', 'blusa', 'vestido', 'camisa', 'blazer', 'regata'];
CIMA.forEach((x, i) => ed(`cima ${x} > ${CIMA[(i + 4) % 9]}`, GENTE[i], {}, { cima: x }, { cima: CIMA[(i + 4) % 9] }));
const BAIXO = ['jeans', 'calca', 'bermuda', 'saia', 'legging', 'short'];
BAIXO.forEach((x, i) => ed(`baixo ${x} > ${BAIXO[(i + 1) % 6]}`, GENTE[i + 1], {}, { baixo: x }, { baixo: BAIXO[(i + 1) % 6] }));
ed('cor de cima', 'celia', {}, { corCima: '#2EC4B6' }, { corCima: '#FF6B7A' });
ed('cor de baixo', 'celia', {}, { corBaixo: '#283272' }, { corBaixo: '#9AA0C4' });
for (const p of ['sapato', 'bota', 'chinelo', 'meia']) ed(`pes tenis > ${p}`, 'leo', {}, { pes: 'tenis' }, { pes: p });
for (const [k, v] of [['colar', 'perolas'], ['colar', 'fone'], ['costas', 'mochila'], ['costas', 'bolsa'], ['pulso', 'smartwatch'], ['quadril', 'pochete'], ['quadril', 'blusa']]) ed(`${k} ${v}`, 'caio', {}, { [k]: 'nada' }, { [k]: v }, { vista: { modo: 'corpo', yaw: k === 'costas' ? 2.5 : 0.4 } });
// só a cabeça, só o corpo e só a mão
const MAOS = ['garrafa', 'halter', 'copo', 'coqueteleira', 'suco', 'livro', 'xicara', 'maleta', 'planta', 'nada'];
MAOS.forEach((m, i) => t.push(par(`mao ${m} > ${MAOS[(i + 3) % 10]}`, { base: 'theo', corpo: { maoD: m }, ts: [0.9] }, { base: 'theo', corpo: { maoD: MAOS[(i + 3) % 10] } })));
t.push(par('mao esquerda no meio do gole', { base: 'theo', corpo: { maoE: 'livro' }, acao: 'beber', ts: [0, 1.6] }, { base: 'theo', corpo: { maoE: 'planta' } }));
t.push(par('pele so do corpo', { base: 'bia', corpo: { pele: 'p3' } }, { base: 'bia', corpo: { pele: 'p6' } }));
// pela demo: pessoa, cabeça de outro, membros, tamanho, satélites, com ações no meio
const d = (nome, p1, aj1, p2, aj2, o = {}) => t.push(par(nome, { p: p1, aj: aj1, ...o }, { p: p2, aj: aj2, ...o }));
GENTE.forEach((p, i) => d(`pessoa ${p} > ${GENTE[(i + 4) % 9]}`, p, { contexto: 'rua' }, GENTE[(i + 4) % 9], { contexto: 'rua' }, i % 3 === 1 ? { acao: 'dancar', ts: [0, 1.3] } : {}));
d('pessoa > vaca', 'bia', {}, 'vaca-malhada', {});
d('gato > pessoa no gole', 'gato-listrado', {}, 'lucia', {}, { acao: 'beber', ts: [0, 1.6] });
for (const c of ['caio', 'vaca-caramelo', 'gato-liso', 'abacate', 'brocolis']) d(`cabeca _ > ${c}`, 'marina', { contexto: 'casa' }, 'marina', { contexto: 'casa', cabeca: c }, c === 'caio' ? { acao: 'orbitar', ts: [0, 1.1] } : {});
d('corpo de outro, mesma cabeca', 'bia', { cabeca: 'lucia' }, 'caio', { cabeca: 'lucia' }, { acao: 'orbitar', ts: [0, 2.2] });
d('corpo de outro no gole (boca)', 'caio', { cabeca: 'celia' }, 'vaca-malhada', { cabeca: 'celia' }, { acao: 'beber', ts: [0, 1.7] });
d('contexto', 'theo', { contexto: 'esporte' }, 'theo', { contexto: 'trabalho' }, { acao: 'acenar', ts: [0, 0.8] });
for (const aj of [{ bracoD: 'robotico' }, { pernaD: 'robotica', bracoE: 'robotico' }, { pernaE: 'protese', protese: 'lamina' }, { pernaD: 'protese', protese: 'haste' }, { tronco: 'forte', bracoD: 'forte' }, { torso: 'dividido' }, { corpo: 'humano' }, { corpo: 'seixo' }, { membros: 'unidos' }]) d(`membros ${JSON.stringify(aj)}`, 'caio', { contexto: 'casa' }, 'caio', { contexto: 'casa', ...aj }, { acao: 'rosca', ts: [0, 0.9] });
for (const [a, b] of [['3.45', '3.1'], ['4.0', '3.45']]) d(`tamanho ${a} > ${b}`, 'lucia', { tamanho: a }, 'lucia', { tamanho: b });
for (const [a, b] of [['0', '6'], ['3', '1']]) d(`satelites ${a} > ${b}`, 'rafa', { satelites: a }, 'rafa', { satelites: b });
for (const [a, b] of [['orbita', 'lua'], ['anel', 'orbita-rastro'], ['nada', 'orbita']]) d(`enfeite ${a} > ${b}`, 'bia', { enfeite: a }, 'bia', { enfeite: b });

const filtro = process.argv[2] ?? '';
const casos = t.filter((x) => x.nome.includes(filtro));
const [velho, novo] = [await pacote('ANTES', { antes: process.env.ANTES }), await pacote('AGORA')];
const c = await abreChrome(9345, SEM_PLACA);
const pasta = join(OUT, 'trocas');
mkdirSync(pasta, { recursive: true });
try {
  await c.cdp('Page.navigate', { url: pathToFileURL(pagina('trocas.html', [velho.js, novo.js])).href });
  await new Promise((r) => setTimeout(r, 2500));
  console.log(`${casos.length} trocas, ida e volta, 1º e 3º quadro: ${casos.length * 4} comparações`);
  let ruins = 0,
    n = 0,
    proprios = 0,
    pior = { max: 0 };
  const tipos = {};
  for (let i = 0; i < casos.length; i++) {
    const { nome, de, para } = casos[i];
    const r = JSON.parse(
      await c.js(`(()=>{const de=${JSON.stringify(de)},para={...${JSON.stringify(para)},acao:${JSON.stringify(de.acao ?? null)}??undefined,ts:${JSON.stringify(de.ts ?? null)}??undefined,vista:${JSON.stringify(de.vista ?? null)}??undefined};
        const alvoB=ANTES.roda(para),alvoA=ANTES.roda(de),alvoB3=ANTES.roda({...para,mais:3}),alvoA3=ANTES.roda({...de,mais:3});const x=AGORA.rodaTroca(de,para);window.__a=alvoB;window.__b=x.ida.p1;
        const q=AGORA.compara;return JSON.stringify({refez:[x.ida.refez,x.volta.refez],d:[q(alvoB,x.ida.p1),q(alvoB3,x.ida.p3),q(alvoA,x.volta.p1),q(alvoA3,x.volta.p3)],proprio:[q(alvoB,alvoB3).max,q(alvoA,alvoA3).max],mudou:q(alvoA,alvoB).n16})})()`),
    );
    const tipo = Object.entries(r.refez[0]).filter(([, v]) => v).map(([k]) => k).join('+') || 'nada';
    tipos[tipo] = (tipos[tipo] ?? 0) + 1;
    const mau = r.d.filter((x) => x.max > 0);
    if (Math.max(...r.proprio) > 0) proprios++;
    n += 4;
    for (const x of r.d) if (x.max > pior.max) pior = { ...x, nome };
    // (a troca tem que mudar alguma coisa à vista, senão o teste não provou nada)
    if (r.mudou < 5) console.log('  quase não muda na tela:', nome, r.mudou, tipo);
    if (mau.length) {
      ruins++;
      console.log('  DIFERE', nome, tipo, JSON.stringify(r.d.map((x) => [x.max, x.n, x.n16])), 'o próprio motor antigo, 1º × 4º quadro:', JSON.stringify(r.proprio));
      if (ruins <= 8) for (const q of ['a', 'b']) writeFileSync(join(pasta, `dif${ruins}-${q}.jpg`), Buffer.from((await c.js(`AGORA.imagem(window.__${q})`)).split(',')[1], 'base64'));
    }
    if (i % 17 === 0) for (const q of ['a', 'b']) writeFileSync(join(pasta, `amostra${String(i).padStart(3, '0')}-${q}.jpg`), Buffer.from((await c.js(`AGORA.imagem(window.__${q})`)).split(',')[1], 'base64'));
    if (i % 30 === 29) console.log(`  ${i + 1}/${casos.length}`);
  }
  console.log(`\n${n} comparações | trocas com diferença: ${ruins} | maior diferença: ${JSON.stringify(pior)}`);
  console.log('casos em que o motor antigo muda sozinho do 1º pro 4º quadro:', proprios);
  console.log('o que cada troca refez:', JSON.stringify(tipos));
  if (!filtro) {
    const V = (p, aj = {}) => ({ p, aj: { contexto: 'rua', ...aj } });
    const lista = [V('bia'), V('caio'), V('lucia', { cabeca: 'marina' }), V('marina'), V('marina', { chapeu: 'gorro' }), V('marina', { oculos: 'sol' }), V('theo', { cabeca: 'vaca-malhada' }), V('leo'), V('leo', { satelites: '6' }), V('celia', { bracoD: 'robotico' })];
    console.log('memória, 12 voltas de 10 trocas:', await c.js(`JSON.stringify(AGORA.rodaMemoria(${JSON.stringify(lista)},12))`));
    const E = (ambos) => ({ base: 'caio', ambos });
    const listaE = ['#FF6B7A', '#2EC4B6', '#283272', '#FFC83D', '#9AA0C4'].flatMap((x, i) => [E({ corCima: x }), E({ corCima: x, corCabelo: ['#3b2416', '#c9572f', '#e8c97a', '#1c1210', '#8a4b22'][i] }), E({ corCabelo: ['#3b2416', '#c9572f', '#e8c97a', '#1c1210', '#8a4b22'][i], cabelo: CABELOS[i * 2] })]);
    console.log('memória no editor, 8 voltas de 15 trocas:', await c.js(`JSON.stringify(AGORA.rodaMemoria(${JSON.stringify(listaE)},8))`));
    console.log('60 trocas sem desenhar entre elas:', await c.js(`JSON.stringify(AGORA.rodaSemQuadro(${JSON.stringify(listaE)},4))`));
  }
  console.log('erros na página:', c.erros.length, c.erros.slice(0, 3));
} finally {
  await c.fecha();
}
