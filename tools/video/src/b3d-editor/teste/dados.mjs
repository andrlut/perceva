// a) O catálogo e os dados, sem navegador: o módulo puro, a conferência (com lixo de todo tipo) e a conversão.
// Desde 14/12 (catálogo v2) o editor tem as 18 grátis E as 35 Premium (pecas.ts): a fronteira daqui é "só o que o
// catálogo conhece chega ao motor", e um boneco salvo na v1 tem que abrir igual.
// Uso (de tools/video): node src/b3d-editor/teste/dados.mjs
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { placar } from './comum.mjs';

const AQUI = join(dirname(fileURLToPath(import.meta.url)), '..');
/** o motor e a paleta não exportam tudo: `muda` troca um trecho de um arquivo só na memória (nada é gravado) */
const naMemoria = (muda) => ({
  name: 'na-memoria',
  setup(b) {
    for (const [arquivo, de, para] of muda)
      b.onLoad({ filter: arquivo }, (a) => {
        const texto = readFileSync(a.path, 'utf8');
        if (texto.split(de).length !== 2) throw new Error('o trecho mudou em ' + a.path);
        return { contents: texto.replace(de, para), loader: 'ts' };
      });
  },
});
async function carrega(fonte, muda = []) {
  const r = await build({ stdin: { contents: fonte, resolveDir: AQUI, loader: 'ts' }, bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'error', metafile: true, plugins: [naMemoria(muda)] });
  return { m: await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')), arquivos: Object.keys(r.metafile.inputs) };
}
const { ok, fim } = placar();
const C = (await carrega(`export * from './catalogo'; export * from './celulas'; export * as Pecas from './pecas';`)).m;
const T = (
  await carrega(`export * from './converte'; export * from './grupos'; export { resumoDe } from './palco'; export * as Livre from './base'; export { ITENS } from '../b3d-fechado/itens'; export { corDeBaixo } from '../b3d-orbita/motor/corpos/pecas'; export { corDeCabelo } from '../b3d-orbita/motor';`, [
    [/corpos[\\/]pecas\.ts$/, '\nfunction corDeBaixo(', '\nexport function corDeBaixo('],
    [/b3d-orbita[\\/]motor\.ts$/, '\nconst corDeCabelo =', '\nexport const corDeCabelo ='],
  ])
).m;

// ------------------------------------------------------------------ o módulo puro
console.log('módulo puro');
for (const arq of ['catalogo', 'celulas']) {
  const { arquivos } = await carrega(`export * from './${arq}';`);
  ok(arquivos.filter((x) => !/stdin|b3d-editor[\\/](catalogo|celulas|pecas)\.ts$/.test(x)).length === 0, `${arq}.ts não puxa mais nada (nem three, nem tela; só pecas.ts, que também é puro)`, arquivos.length - 1 + ' arquivo(s)');
}

// ------------------------------------------------------------------ as grátis e as Premium
console.log('as grátis e as Premium');
const { CAMPOS } = C;
const ids = (l) => l.map((o) => o.id);
const gratis = (l) => ids(l.filter((o) => !o.premium));
const premium = (l) => ids(l.filter((o) => o.premium));
const igual = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
ok(igual(gratis(C.CIMAS), ['camiseta', 'moletom', 'jaqueta', 'manga-longa', 'blusa', 'vestido']) && igual(premium(C.CIMAS), ['regata', 'camisa', 'blazer', 'pijama']), 'as 6 peças de cima grátis e as 4 Premium');
ok(igual(gratis(C.BAIXOS), ['jeans', 'calca', 'bermuda', 'saia', 'legging']) && igual(premium(C.BAIXOS), ['short']), 'as 5 peças de baixo grátis e o short Premium');
ok(igual(gratis(C.CALCADOS), ['tenis-liso', 'sapato', 'bota', 'chinelo']) && igual(premium(C.CALCADOS), ['tenis', 'meia']), 'os 3 calçados grátis e o tênis liso; o Tênis Perceva e as meias são Premium');
ok(igual(gratis(C.OCULOS), ['nada', 'redondo', 'quadrado']) && igual(premium(C.OCULOS), ['sol']) && igual(gratis(C.BRINCOS), ['nada', 'ponto', 'argola']), 'os óculos (os escuros são Premium) e os brincos');
ok([C.CHAPEUS, C.COLARES, C.PULSOS, C.COSTAS, C.QUADRIS, C.MAOS].every((l) => igual(gratis(l), ['nada'])), 'chapéus e extras: só o "sem nada" é grátis');
const pecas = [...gratis(C.CIMAS), ...gratis(C.BAIXOS), ...gratis(C.CALCADOS).filter((x) => x !== 'tenis-liso'), ...gratis(C.OCULOS).slice(1).map((x) => 'oculos-' + x), ...gratis(C.BRINCOS).slice(1).map((x) => 'brinco-' + x)];
ok(pecas.length === 18 && pecas.every((p) => T.ITENS.some((i) => i.id === p)) && igual(pecas, Object.keys(C.Pecas.GRATIS)), 'são 18 grátis, todas da vitrine, e as mesmas de pecas.ts', pecas.length);
{
  const todas = Object.entries(CAMPOS).flatMap(([parte, campos]) => Object.entries(campos).flatMap(([campo, l]) => l.filter((o) => o.premium).map((o) => C.Pecas.pecaPremium(parte, campo, o.id))));
  ok(todas.length === 35 && todas.every(Boolean) && new Set(todas).size === 35 && todas.every((p) => T.ITENS.some((i) => i.id === p)), 'são 35 Premium, cada uma uma peça da vitrine (pecas.ts)', todas.length);
  ok(Object.values(CAMPOS).flatMap((c) => Object.values(c)).flat().every((o) => typeof o.en === 'string' && o.en.trim()), 'toda opção tem o nome em inglês');
}
{
  const FIXAS = { branco: '#F4F5FF', cinza: '#9AA0C4', grafite: '#2B3050', marinho: '#283272', azul: '#4DD0FF', verde: '#2EC4B6', coral: '#FF6B7A', amarelo: '#FFC83D' };
  ok(JSON.stringify(T.HEX_COR) === JSON.stringify(FIXAS), 'cada nome de cor tem sempre o mesmo hex');
  ok(igual(Object.values(T.HEX_COR), T.Livre.PALETA) && T.Livre.PALETA.length === 8, 'e as 8 são as da paleta grátis (livre.ts)');
  // a prova: com a ordem da paleta trocada em livre.ts (só na memória), nenhum boneco salvo muda de cor
  const { m } = await carrega(`export { HEX_COR } from './converte'; export { PALETA } from './base';`, [[/b3d-editor[\\/]base\.ts$/, "'#4DD0FF', '#2EC4B6'", "'#2EC4B6', '#4DD0FF'"]]);
  ok(m.PALETA[4] === '#2EC4B6' && JSON.stringify(m.HEX_COR) === JSON.stringify(FIXAS), 'mudar a ordem da paleta em outro arquivo não troca a cor de ninguém');
}
{
  // "o corpo da Bia" salvo hoje tem que ser o mesmo amanhã: as medidas vêm de src/boneco/elenco.ts (o dos vídeos)
  const MEDIDAS = {
    bia: [0.64, 0, 0.04, 0.3, 0, 0.35, 0, 0, 0.04, 0, 0, 4],
    caio: [0.56, 1, 0.95, 0, 0.4, 0.45, 0, 1, 0.8, 1, 0, 4],
    marina: [0.5, 0.38, 0.55, 0.4, 0.5, 0.7, 0.3, 0.55, 0.55, 0.05, 0, 4],
    theo: [0.5, 0.5, 0.55, 0, 0.55, 0.5, 0.3, 0.55, 0.55, 0.1, 0, 4],
    lucia: [0.46, 0.6, 0.82, 0.4, 0.95, 1, 1, 0.85, 0.9, 0, 0, 4],
    rafa: [0.46, 0.72, 0.82, 0, 1, 0.9, 1, 0.85, 0.9, 0.05, 0, 4],
    celia: [0.36, 0.38, 0.55, 0.32, 0.5, 0.7, 0.5, 0.55, 0.55, 0, 0.7, 3.74],
    antonio: [0.5, 0.1, 0.04, 0, 0, 0.15, 0.2, 0, 0.04, 0, 0.7, 3.74],
    leo: [0.32, 0.1, 0.04, 0, 0, 0.15, 0, 0, 0.04, 0, 0, 3.13],
  };
  const NOMES = ['altura', 'ombro', 'peito', 'busto', 'cintura', 'quadril', 'barriga', 'braco', 'perna', 'musculo'];
  const mudou = C.PESSOAS.filter(({ id }) => {
    const c = T.paraCfg(C.partida(id)).corpo;
    return Object.keys(c.corpo).sort().join() !== [...NOMES].sort().join() || [...NOMES.map((n) => c.corpo[n]), c.postura, c.cabecas].some((v, i) => Math.abs(v - MEDIDAS[id][i]) > 1e-9);
  });
  ok(!mudou.length, 'as medidas dos nove corpos são as de sempre', mudou.map((x) => x.id).join(', '));
}
ok(ids(C.CABELOS).length === 13 && ids(C.PELES).length === 6, '13 penteados e 6 peles');
const fim_ = (h) => h.toLowerCase();
ok(Object.values(T.HEX_PELE).map(fim_).join() === ['#F6D2B0', '#E9B98F', '#D29A6C', '#B07A4E', '#8A5634', '#5E3824'].map(fim_).join(), 'as 6 peles são as do elenco');
for (const [nome, hex] of [['HEX_COR', C.CORES], ['HEX_PELE', C.PELES], ['HEX_CABELO', C.CORES_CABELO], ['HEX_OLHOS', C.OLHOS]]) ok(igual(Object.keys(T[nome]), ids(hex)) && Object.values(T[nome]).every((x) => /^#[0-9A-F]{6}$/i.test(x)), `${nome} tem exatamente uma cor por nome`);
const todos = [...Object.values(CAMPOS.cabeca), ...Object.values(CAMPOS.corpo)];
ok(todos.every((l) => new Set(ids(l)).size === l.length && l.every((o) => /^[a-z0-9-]+$/.test(o.id) && o.nome.trim())), 'nomes salvos sem repetir, sem acento e sem hex; todo nome da tela preenchido');

// ---- a fronteira: o que a configuração pode ter
const PALETA = new Set(T.Livre.PALETA.map(fim_));
const PERMITIDO = {
  cima: new Set(ids(C.CIMAS)), baixo: new Set([...ids(C.BAIXOS), 'pijama']), pes: new Set(ids(C.CALCADOS)), oculos: new Set(ids(C.OCULOS)), brinco: new Set(ids(C.BRINCOS)),
  cabelo: new Set(ids(C.CABELOS)), barba: new Set(ids(C.BARBAS)),
};
/** os acessórios: o chapéu só na cabeça; o resto só no corpo; a mão esquerda sempre vazia */
const ACESSORIOS = { cabeca: ids(C.CHAPEUS), colar: ids(C.COLARES), costas: ids(C.COSTAS), pulso: ids(C.PULSOS), quadril: ids(C.QUADRIS), maoD: ids(C.MAOS), maoE: ['nada'] };
const JEANS = fim_(T.Livre.JEANS), COURO = fim_(T.Livre.COURO), BOTA = '#6b4a3a', VIOLETA = '#7b5cff';
/** devolve o que está errado numa configuração ('' = só tem o que o catálogo conhece) */
function foraDoGratis(cfg) {
  const r = [];
  const { corpo: c, cabeca } = cfg;
  if (cfg.satelites !== 0 || cfg.enfeite !== 'nada') r.push('satélite');
  if (!PALETA.has(fim_(cfg.cor))) r.push('cor do enfeite ' + cfg.cor);
  if (cfg.cabecas !== 3.45) r.push('tamanho da cabeça ' + cfg.cabecas);
  if (cabeca.tipo !== 'look') r.push('cabeça de comida');
  for (const [parte, l] of [['corpo', c], ['cabeça', cabeca.look]]) {
    if (l.bicho) r.push(parte + ': bicho');
    if (l.expr !== 'ok') r.push(`${parte}: expressão ${l.expr}`);
    for (const [k, v] of Object.entries(ACESSORIOS)) {
      const valor = l[k] ?? 'nada';
      const aqui = parte === 'cabeça' ? k === 'cabeca' : k !== 'cabeca';
      if (aqui ? !v.includes(valor) : valor !== 'nada') r.push(`${parte}: ${k} ${l[k]}`);
    }
    for (const [k, v] of Object.entries(PERMITIDO)) if (!v.has(l[k])) r.push(`${parte}: ${k} ${l[k]}`);
    // o destaque: no corpo, a cor fixa da prótese; na cabeça, a cor do chapéu (sem chapéu, a de sempre)
    if (parte === 'cabeça' ? fim_(l.corChapeu) !== fim_(T.COR_CHAPEU[l.cabeca ?? 'nada']) : fim_(l.corChapeu) !== fim_(T.COR_PECA)) r.push(`${parte}: cor de destaque ${l.corChapeu}`);
    if (!PALETA.has(fim_(l.corCima))) r.push(`${parte}: cor de cima ${l.corCima}`);
    // a segunda cor: igual à primeira, o branco do vestido, do blazer e do pijama, ou o cinza-claro dos detalhes das peças brancas
    const branca = fim_(l.corCima) === fim_(T.HEX_COR.branco);
    const detalhe = branca && ['vestido', 'blusa', 'moletom', 'blazer', 'pijama'].includes(l.cima) ? fim_(T.DETALHE_BRANCO) : ['vestido', 'blazer', 'pijama'].includes(l.cima) ? fim_(T.HEX_COR.branco) : fim_(l.corCima);
    if (fim_(l.corCima2) !== detalhe && parte === 'corpo') r.push(`${parte}: segunda cor ${l.corCima2}`);
    if ((l.cima === 'pijama') !== (l.baixo === 'pijama') && parte === 'corpo') r.push(`${parte}: o pijama sem a calça dele`);
    if (!(PALETA.has(fim_(l.corBaixo)) || (l.baixo === 'jeans' && fim_(l.corBaixo) === JEANS))) r.push(`${parte}: cor de baixo ${l.corBaixo}`);
    if (!(PALETA.has(fim_(l.corPes)) || (l.pes === 'sapato' && fim_(l.corPes) === COURO) || (l.pes === 'bota' && fim_(l.corPes) === BOTA) || (l.pes === 'tenis' && fim_(l.corPes) === VIOLETA))) r.push(`${parte}: cor do calçado ${l.corPes}`);
    if (!Object.values(T.HEX_PELE).includes(l.pele)) r.push(`${parte}: pele ${l.pele}`);
    if (!Object.values(T.HEX_CABELO).includes(l.corCabelo) && parte === 'cabeça') r.push('cor do cabelo ' + l.corCabelo);
    if (!Object.values(T.HEX_OLHOS).includes(l.olhos) && parte === 'cabeça') r.push('cor dos olhos ' + l.olhos);
  }
  const p = c.pecas;
  if (c.corpoNovo !== 'pecas' || p.membros !== 'soltos' || p.torso !== 'enxuto' || p.tronco !== 'padrao') r.push('o corpo aprovado mudou');
  if (![p.bracoD, p.bracoE].every((x) => x === 'padrao' || x === 'robotico')) r.push('braço');
  if (![p.pernaD, p.pernaE].every((x) => x === 'padrao' || x === 'protese' || x === 'robotica')) r.push('perna');
  if (p.realce.peito || p.realce.bunda) r.push('tipo de corpo');
  if (p.protese !== 'haste') r.push('a prótese não é a da miniatura');
  if (c.corChapeu !== T.COR_PECA) r.push('a cor da prótese saiu da fixa');
  return r.join(', ');
}

console.log('todas as opções e as nove pessoas');
let n = 0;
const ruins = [];
const testa = (b, nome) => {
  n++;
  const c = C.confere(b);
  if (c.estado !== 'ok') ruins.push(`${nome}: ${c.estado}`);
  const f = foraDoGratis(T.paraCfg(b));
  if (f) ruins.push(`${nome}: ${f}`);
};
for (const p of C.PESSOAS) {
  const base = C.partida(p.id);
  testa(base, p.id);
  for (const g of T.GRUPOS) for (const o of g.opcoes) testa(g.poe(base, o.id), `${p.id} ${g.id} ${o.id}`);
  for (const cima of C.CIMAS) for (const baixo of C.BAIXOS) for (const pes of C.CALCADOS) for (const pernaD of C.PERNAS) testa({ ...base, corpo: { ...base.corpo, cima: cima.id, baixo: baixo.id, pes: pes.id, pernaD: pernaD.id } }, `${p.id} ${cima.id}+${baixo.id}+${pes.id}+${pernaD.id}`);
}
for (const a of C.CORES) for (const b of C.CORES) for (const d of C.CIMAS) testa({ ...C.partida('marina'), corpo: { ...C.partida('marina').corpo, cima: d.id, corCima: a.id, corBaixo: b.id, bracoD: 'robotico', pernaE: 'protese' } }, `${d.id} ${a.id}/${b.id}`);
ok(!ruins.length, `${n} bonecos válidos, nenhum com peça, cor ou satélite fora do catálogo`, ruins.slice(0, 5).join(' | '));
ok(T.GRUPOS.flatMap((g) => g.opcoes).length === Object.values(CAMPOS.cabeca).concat(Object.entries(CAMPOS.corpo).filter(([k]) => k !== 'pele').map(([, l]) => l)).flat().length, 'toda opção salva tem um lugar na tela');
ok(T.GRUPOS.filter((g) => g.minis).every((g) => g.opcoes.every((o) => C.posicao(`${g.minis}:${o.id}`))), 'toda opção tem miniatura', C.CELULAS.length);
{
  // a prova de que a fronteira acusa quando algo escapa
  const boa = T.paraCfg(C.partida('marina'));
  const estraga = (f) => { const c = structuredClone(boa); f(c); return foraDoGratis(c); };
  const casos = [(c) => (c.corpo.pecas.protese = 'lamina'), (c) => (c.corpo.corCima2 = '#7B5CFF'), (c) => (c.corpo.pes = 'robo'), (c) => (c.corpo.corChapeu = '#7B5CFF'), (c) => (c.satelites = 1), (c) => (c.cabeca.look.oculos = 'coracao'), (c) => (c.corpo.cima = 'colete'), (c) => (c.cabeca.look.expr = 'feliz'), (c) => (c.corpo.corBaixo = '#7B5CFF'), (c) => (c.corpo.cabeca = 'bone'), (c) => (c.cabeca.look.colar = 'medalha'), (c) => (c.corpo.maoE = 'garrafa'), (c) => (c.cabeca.look.corChapeu = '#FF0000')];
  ok(!foraDoGratis(boa) && casos.every((f) => estraga(f)), `a conferência acusa as ${casos.length} trapaças de propósito`);
}

// ------------------------------------------------------------------ as nove são as de livre.ts
console.log('as nove pessoas × cfgLivre');
const CHAVES = ['cima', 'corCima', 'corCima2', 'baixo', 'corBaixo', 'pes', 'corPes', 'oculos', 'brinco', 'barba', 'cabelo', 'pele', 'postura', 'acab', 'orbita', 'cabecas'];
const dist = (a, b) => Math.max(...[1, 3, 5].map((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));
/** a cor que o motor usa de verdade (a função dele): o cabelo escuro é misturado com ameixa */
const cabeloNaTela = T.corDeCabelo;
const mudou = [];
for (const p of C.PESSOAS) {
  const meu = T.paraCfg(C.partida(p.id)), livre = T.Livre.cfgLivre(p.id);
  const l = { ...livre.corpo, pes: livre.corpo.pes === 'tenis' ? 'tenis-liso' : livre.corpo.pes };
  const dif = CHAVES.filter((k) => {
    const v = ['oculos', 'brinco', 'barba', 'cabelo'].includes(k) ? meu.cabeca.look[k] : meu.corpo[k];
    return String(v ?? '').toLowerCase() !== String(l[k] ?? '').toLowerCase();
  });
  ok(!dif.length && JSON.stringify(meu.corpo.corpo) === JSON.stringify(livre.corpo.corpo) && meu.cabeca.look.postura === livre.corpo.postura, `${p.nome}: a mesma roupa, o mesmo corpo e o mesmo rosto`, dif.join(', '));
  for (const [k, nome] of [['corCabelo', 'cabelo'], ['olhos', 'olhos']]) {
    const d = dist(meu.cabeca.look[k], livre.corpo[k]);
    if (!d) continue;
    const naTela = k === 'corCabelo' ? dist(cabeloNaTela(meu.cabeca.look[k]), cabeloNaTela(livre.corpo[k])) : d;
    mudou.push([naTela, `${p.nome}: ${nome} ${livre.corpo[k]} → ${meu.cabeca.look[k]} (${naTela} de 255 na tela)`]);
  }
}
{
  const l = Object.entries(T.HEX_CABELO).map(([id, h]) => [id, cabeloNaTela(h)]);
  const pares = l.flatMap(([a, x], i) => l.slice(i + 1).map(([b, y]) => [dist(x, y), `${a} × ${b}`])).sort((x, y) => x[0] - y[0]);
  const iguais = ([, par]) => par === 'prateado × branco';
  // os dois pretos têm o mesmo escuro e mudam no tom (ameixa × neutro): foi o par que o André viu e escolheu (15/12)
  const pretos = ([, par]) => par === 'preto × preto-neutro';
  const perto = pares.find((x) => !iguais(x) && !pretos(x));
  ok(perto[0] >= 24 && pares.find(iguais)[0] >= 20 && pares.find(pretos)[0] >= 14, 'as 10 cores de cabelo continuam diferentes depois da mistura do motor', `o par mais perto é ${perto[1]}, a ${perto[0]} níveis; prateado e branco, os tons exatos do elenco, ficam a ${pares.find(iguais)[0]}; os dois pretos, a ${pares.find(pretos)[0]}`);
  ok(l.every(([id, h]) => dist(T.BOLA_CABELO[id], h) === 0) && T.GRUPOS.find((g) => g.id === 'corCabelo').cores === T.BOLA_CABELO, 'a bolinha da cor do cabelo é a cor que aparece no boneco');
}
for (const [quem, tom] of [['celia', 'branco'], ['antonio', 'prateado']]) ok(C.partida(quem).cabeca.corCabelo === tom && fim_(T.HEX_CABELO[tom]) === fim_(T.Livre.cfgLivre(quem).corpo.corCabelo), `${quem}: ${tom} é o tom exato do elenco`, T.HEX_CABELO[tom]);
ok(mudou.every(([d]) => d <= 12), 'os tons que viraram um nome só mudam no máximo 12 níveis de 255', Math.max(...mudou.map(([d]) => d)));
console.log('    ' + mudou.map(([, t]) => t).join('\n    '));

// ------------------------------------------------------------------ a conferência
console.log('a conferência aguenta qualquer coisa');
const bom = C.partida('lucia');
const semErro = (x) => { try { return C.confere(x); } catch (e) { return { estado: 'ERRO ' + e }; } };
for (const [nome, x, estado] of [
  ['nada', undefined, 'vazio'], ['null', null, 'vazio'], ['texto', 'oi', 'estranho'], ['número', 7, 'estranho'], ['lista', [1, 2], 'estranho'], ['objeto vazio', {}, 'estranho'],
  ['sem versão', { cabeca: bom.cabeca, corpo: bom.corpo }, 'estranho'], ['versão em texto', { ...bom, v: '1' }, 'estranho'], ['versão 0', { ...bom, v: 0 }, 'estranho'], ['versão 1,5', { ...bom, v: 1.5 }, 'estranho'], ['versão NaN', { ...bom, v: NaN }, 'estranho'],
  ['versão 4', { ...bom, v: 4 }, 'mais-nova'], ['versão 99 sem nada', { v: 99 }, 'mais-nova'], ['sem corpo', { v: 1, cabeca: bom.cabeca }, 'estranho'], ['corpo em lista', { v: 1, cabeca: bom.cabeca, corpo: [] }, 'estranho'],
  ['partes vazias', { v: 1, cabeca: {}, corpo: {} }, 'estranho'], ['tudo trocado por número', { v: 1, cabeca: Object.fromEntries(Object.keys(bom.cabeca).map((k, i) => [k, i])), corpo: Object.fromEntries(Object.keys(bom.corpo).map((k) => [k, null])) }, 'estranho'],
  ['dez valores de 19 que não existem', { v: 1, cabeca: {}, corpo: { ...bom.corpo, de: 'x', cima: 'x', pes: 'x' } }, 'estranho'], ['nove de 19', { v: 1, cabeca: {}, corpo: { ...bom.corpo, de: 'x', cima: 'x' } }, 'ajustado'],
  ['certo', bom, 'ok'], ['com a data, as trocas e campos soltos', { ...bom, em: 'x', trocas: {}, satelites: 6 }, 'ok'],
  ['um campo que não existe aqui, na cabeça', { ...bom, cabeca: { ...bom.cabeca, coroa: 'sim' } }, 'ajustado'], ['e no corpo', { ...bom, corpo: { ...bom.corpo, asa: 'x', toString: 'x' } }, 'ajustado'],
]) {
  const c = semErro(x);
  const limpo = c.boneco && C.confere(c.boneco).estado === 'ok' && !foraDoGratis(T.paraCfg(c.boneco)) && !foraDoGratis(T.paraCfg(x && typeof x === 'object' ? x : c.boneco));
  ok(c.estado === estado && limpo, `${nome} → ${estado}`, c.estado === estado ? '' : c.estado);
}
{
  const c = C.confere({ ...bom, cabeca: { ...bom.cabeca, coroa: 'sim' }, corpo: { ...bom.corpo, asa: 'x' } });
  ok(c.sobras.join() === 'cabeca.coroa,corpo.asa' && !c.trocados.length && C.iguais(c.boneco, bom) && !('coroa' in c.boneco.cabeca), 'o campo desconhecido é contado (pra perguntar antes de apagar), e fica de fora do boneco', c.sobras.join());
}
{
  // um boneco salvo pela v1 (sem os campos da v2) abre igual: 'ok', os campos novos no "sem nada", a mesma imagem
  const NOVOS = { cabeca: ['chapeu'], corpo: ['colar', 'pulso', 'costas', 'quadril', 'mao'] };
  let certos = 0;
  for (const p of C.PESSOAS) {
    const v2 = C.partida(p.id);
    const v1 = { v: 1, cabeca: { ...v2.cabeca }, corpo: { ...v2.corpo } };
    for (const [parte, l] of Object.entries(NOVOS)) for (const k of l) delete v1[parte][k];
    const c = C.confere(JSON.parse(JSON.stringify(v1)));
    if (c.estado === 'ok' && !c.trocados.length && !c.sobras.length && C.iguais(c.boneco, v2) && c.boneco.v === C.VERSAO && JSON.stringify(T.paraCfg(v1)) === JSON.stringify(T.paraCfg(v2))) certos++;
  }
  ok(certos === 9 && C.VERSAO === 3, 'um boneco da v1 abre igual na v3 (ok, sem ajuste, a mesma configuração)', `${certos} de 9`);
  const v2 = C.confere({ ...bom, v: 2 });
  ok(v2.estado === 'ok' && !v2.trocados.length && v2.boneco.v === 3, 'e um da v2 também (o preto neutro não mexe em nada salvo)', v2.estado);
  const neutro = C.confere({ ...bom, cabeca: { ...bom.cabeca, corCabelo: 'preto-neutro' } });
  ok(neutro.estado === 'ok' && T.paraCfg(neutro.boneco).cabeca.look.corCabelo === T.HEX_CABELO['preto-neutro'], 'o preto neutro é aceito e chega ao motor', neutro.estado);
  const v1Chapeu = C.confere({ v: 1, cabeca: { ...bom.cabeca, chapeu: 'bone' }, corpo: bom.corpo });
  ok(v1Chapeu.estado === 'ok' && v1Chapeu.boneco.cabeca.chapeu === 'bone', 'e um campo da v2 num boneco marcado v1 é lido (não é apagado)', v1Chapeu.estado);
}
const PROIBIDOS = ['tenis', 'regata', 'camisa', 'blazer', 'pijama', 'short', 'meia', 'bone', 'gorro', 'sol', 'medalha', 'violeta', '#7B5CFF', '#4DD0FF', 'forte', 'abacate', 'vaca', 'toString', '__proto__', 'constructor', '', ' camiseta', 'Camiseta', 0, 1, true, null, {}, ['camiseta'], { id: 'camiseta' }];
let np = 0;
const furos = [];
for (const [parte, campos] of Object.entries(CAMPOS)) for (const campo of Object.keys(campos)) for (const v of PROIBIDOS) {
  np++;
  const x = { ...bom, [parte]: { ...bom[parte], [campo]: v } };
  const c = semErro(x);
  const conhecido = campos[campo].some((o) => o.id === v);
  if (conhecido ? c.estado !== 'ok' : c.estado !== 'ajustado' || c.trocados.join() !== `${parte}.${campo}`) furos.push(`${parte}.${campo}=${JSON.stringify(v)} → ${c.estado}`);
  const f = foraDoGratis(T.paraCfg(x));
  if (f) furos.push(`${parte}.${campo}=${JSON.stringify(v)} chegou ao motor: ${f}`);
}
ok(!furos.length, `${np} valores proibidos ou tortos viram o valor seguro, e nenhum chega ao motor`, furos.slice(0, 4).join(' | '));
{
  const sujo = JSON.parse('{"v":1,"__proto__":{"cabeca":{},"corpo":{}},"cabeca":{"__proto__":{"pele":"tom-1"}},"corpo":{}}');
  const c = semErro(sujo);
  ok(c.trocados?.includes('cabeca.pele') && {}.pele === undefined, 'valor herdado (__proto__) não conta');
}

// ------------------------------------------------------------------ salvar e ler
console.log('salvar e ler de volta');
let sorteio = 12345;
const sorteia = (l) => l[(sorteio = (sorteio * 1103515245 + 12345) & 0x7fffffff) % l.length];
let iguais = 0;
for (let i = 0; i < 500; i++) {
  let b = C.partida(sorteia(C.PESSOAS).id);
  for (let k = 0; k < 8; k++) { const g = sorteia(T.GRUPOS); b = g.poe(b, sorteia(g.opcoes).id); }
  const lido = C.confere(JSON.parse(JSON.stringify({ ...b, em: new Date().toISOString(), trocas: { n: 1, mediana: 2, maior: 3 } })));
  if (lido.estado === 'ok' && C.iguais(lido.boneco, b) && JSON.stringify(T.paraCfg(lido.boneco)) === JSON.stringify(T.paraCfg(b))) iguais++;
}
ok(iguais === 500, 'ida e volta de 500 bonecos sorteados: o mesmo boneco e a mesma imagem', iguais);
const texto = JSON.stringify(bom);
ok(!/#[0-9a-f]{3,8}/i.test(texto) && !/\d{2,}/.test(texto) && texto.length < 600, 'o que é salvo é curto e só tem nomes', texto.length + ' letras');
ok(Object.keys(bom).join() === 'v,cabeca,corpo' && Object.keys(bom.cabeca).length === 8 && Object.keys(bom.corpo).length === 17, 'versão, cabeça e corpo em partes separadas');
{
  const a = C.partida('lucia'), b = C.partida('caio');
  const mistura = { v: C.VERSAO, cabeca: a.cabeca, corpo: b.corpo };
  const cfg = T.paraCfg(mistura);
  ok(C.confere(mistura).estado === 'ok' && cfg.cabeca.look.cabelo === 'cacheado' && cfg.corpo.corpo.musculo === T.Livre.cfgLivre('caio').corpo.corpo.musculo && cfg.cabeca.look.pele !== cfg.corpo.pele, 'qualquer cabeça em qualquer corpo, cada parte com a sua pele');
}
{
  const a = C.partida('bia'), b = C.partida('bia');
  a.corpo.cima = 'vestido';
  a.cabeca.pele = 'tom-1';
  ok(b.corpo.cima === 'camiseta' && b.cabeca.pele === 'tom-6' && C.partida('bia').corpo.cima === 'camiseta', 'cada boneco de partida é um objeto novo');
  const x = T.paraCfg(b), y = T.paraCfg(b);
  ok(x !== y && x.corpo !== y.corpo && x.cabeca.look !== y.cabeca.look, 'a conversão sempre devolve um objeto novo');
}

// ------------------------------------------------------------------ as regras entre as escolhas
console.log('regras');
const com = (m) => ({ ...bom.corpo, cima: 'camiseta', ...m });
ok(!C.temBaixo(bom.corpo) && C.temBaixo(com({})), 'com vestido não tem peça de baixo');
ok(C.temCalcado(com({})) && C.temCalcado(com({ baixo: 'bermuda', pernaD: 'protese', pernaE: 'protese' })) && C.temCalcado(com({ baixo: 'legging', pernaD: 'protese', pernaE: 'robotica' })) && !C.temCalcado(com({ pernaD: 'robotica', pernaE: 'robotica' })), 'o calçado só some com as duas pernas robóticas');
{
  // a prótese com as 5 peças de baixo e o vestido, os 4 calçados e as 8 cores de cima: nunca muda
  const vistas = new Set();
  let n = 0;
  for (const pessoa of C.PESSOAS) for (const cima of ['camiseta', 'vestido']) for (const b of C.BAIXOS) for (const pe of C.CALCADOS) for (const cor of C.CORES) {
    const base = C.partida(pessoa.id);
    const c = T.paraCfg({ ...base, corpo: { ...base.corpo, cima, baixo: b.id, pes: pe.id, corCima: cor.id, pernaD: 'protese', bracoE: 'robotico' } }).corpo;
    vistas.add(JSON.stringify([c.pecas.protese, c.pecas.pernaD, c.pecas.bracoE, c.corChapeu]));
    n++;
  }
  ok(vistas.size === 1 && [...vistas][0] === JSON.stringify(['haste', 'protese', 'robotico', T.COR_PECA]), `a prótese e a luz robótica são as mesmas nas ${n} combinações de roupa e cor`, [...vistas].join(' '));
}
for (const lado of ['bracoD', 'bracoE', 'pernaD', 'pernaE']) {
  const v = lado.startsWith('braco') ? 'robotico' : 'protese';
  const p = T.paraCfg({ ...bom, corpo: { ...bom.corpo, [lado]: v } }).corpo.pecas;
  ok(p[lado] === v && ['bracoD', 'bracoE', 'pernaD', 'pernaE'].filter((x) => x !== lado).every((x) => p[x] === 'padrao'), `${lado} muda só aquele lado`);
}
ok(T.Livre.cfgLivre('marina').corpo.corChapeu === '#7B5CFF' && Object.values(T.HEX_COR).includes(T.COR_PECA), 'a cor da prótese é uma das 8 (a Marina trazia o violeta do prêmio)', T.COR_PECA);
{
  const aviso = (id, m) => T.GRUPOS.find((g) => g.id === id).recado({ ...bom, corpo: com(m) });
  ok(!aviso('cima', {}) && aviso('cima', { bracoD: 'robotico' }) === 'No braço robótico, a manga não aparece.' && aviso('cima', { bracoD: 'robotico', bracoE: 'robotico' }).startsWith('Nos braços') && !aviso('cima', { cima: 'vestido', bracoD: 'robotico' }), 'avisa da manga no braço robótico (menos no vestido, que não tem manga)');
  ok(!aviso('baixo', { baixo: 'calca' }) && aviso('baixo', { baixo: 'calca', pernaE: 'robotica' }).includes('a peça não aparece') && aviso('baixo', { baixo: 'calca', pernaE: 'robotica', pernaD: 'robotica' }).includes('só o quadril') && !aviso('baixo', { baixo: 'saia', pernaE: 'robotica' }), 'avisa da peça de baixo na perna robótica (menos na saia)');
  ok(['jeans', 'calca', 'legging'].every((b) => aviso('baixo', { baixo: b, pernaE: 'protese' }).includes('dobrada')) && ['bermuda', 'saia'].every((b) => !aviso('baixo', { baixo: b, pernaE: 'protese' })), 'avisa da barra dobrada com a prótese (só nas compridas)');
  ok(aviso('pes', { pes: 'tenis-liso', pernaD: 'robotica' }) === 'A perna robótica não usa calçado.' && !aviso('pes', { pes: 'tenis-liso', pernaD: 'protese', baixo: 'bermuda' }) && aviso('pes', { pernaD: 'robotica', pernaE: 'robotica' }).includes('não usam calçado'), 'avisa do calçado na perna robótica');
}
{
  // o motor muda algumas cores da peça de baixo (corDeBaixo): a tela avisa em TODAS as vezes, e só nelas
  const erradas = [];
  let n = 0,
    avisos = 0;
  for (const pele of C.PELES) for (const cor of C.CORES) for (const b of C.BAIXOS.filter((x) => x.id !== 'jeans')) {
    n++;
    const c = com({ pele: pele.id, corBaixo: cor.id, baixo: b.id, cima: 'camiseta', corCima: cor.id === 'coral' ? 'grafite' : 'coral' });
    const l = T.paraCfg({ ...bom, corpo: c }).corpo;
    const sai = T.corDeBaixo(l.corBaixo, l.pele, l.corCima, l.cima, false);
    const luz = (h) => [1, 3, 5].reduce((t, i) => t + parseInt(h.slice(i, i + 2), 16), 0);
    const certo = fim_(sai) === fim_(l.corBaixo) ? '' : luz(sai) < luz(l.corBaixo) ? 'mostarda' : 'creme';
    const recado = T.GRUPOS.find((g) => g.id === 'corBaixo').recado({ ...bom, corpo: c });
    if (certo) avisos++;
    if (T.amareloMuda(c) !== certo || recado.includes('amarelo') !== !!certo) erradas.push(`${pele.id} ${cor.id} ${b.id}: o motor deixa "${certo}", e a tela diz "${recado}"`);
  }
  ok(!erradas.length && avisos > 0, `${n} combinações de pele, cor e peça de baixo: o aviso do amarelo bate com o motor`, erradas.slice(0, 2).join(' | ') || `${avisos} com aviso`);
}
{
  // os detalhes das peças brancas não podem sair lilás
  const sat = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b); };
  const cor2 = (cima, corCima) => T.paraCfg({ ...bom, corpo: com({ cima, corCima }) }).corpo.corCima2;
  ok(sat(T.DETALHE_BRANCO) < 0.04 && ['vestido', 'blusa', 'moletom'].every((x) => cor2(x, 'branco') === T.DETALHE_BRANCO), 'vestido, blusa e moletom brancos têm detalhe cinza-claro', T.DETALHE_BRANCO);
  ok(['camiseta', 'manga-longa', 'jaqueta'].every((x) => cor2(x, 'branco') === T.HEX_COR.branco) && cor2('vestido', 'coral') === T.HEX_COR.branco && cor2('blusa', 'coral') === T.HEX_COR.coral, 'e o resto continua como estava (sem ligar as listras da camiseta)');
}
{
  const brinco = (cabelo, b) => T.paraCfg({ ...bom, cabeca: { ...bom.cabeca, cabelo, brinco: b } }).cabeca.look.brinco;
  const escondem = C.CABELOS.map((x) => x.id).filter((cabelo) => !C.temBrinco({ ...bom.cabeca, cabelo }));
  ok(escondem.join() === 'black,chanel,longo,cacheado' && brinco('chanel', 'argola') === 'nada' && brinco('longo', 'argola') === 'nada' && brinco('coque', 'argola') === 'argola' && brinco('chanel', 'ponto') === 'ponto', 'em Chanel e Longo, a argola não fica mais presa no cabelo', escondem.join());
}
console.log('a medida das trocas');
ok(T.resumoDe([166, 199]).mediana === 183 && T.resumoDe([10, 30, 20]).mediana === 20 && T.resumoDe([1, 2, 3, 100]).mediana === 3 && T.resumoDe([4, 1, 3, 2]).mediana === 3, 'com número par de trocas, a mediana é a média das duas do meio', JSON.stringify(T.resumoDe([166, 199])));
ok(JSON.stringify(T.resumoDe([])) === '{"n":0,"mediana":0,"maior":0}', 'sem trocas, tudo zero');
fim();
