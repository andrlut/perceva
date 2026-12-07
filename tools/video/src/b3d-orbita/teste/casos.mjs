// Os casos da comparação pixel a pixel (motor de antes × motor de agora).
export const GENTE = ['bia', 'caio', 'marina', 'theo', 'lucia', 'rafa', 'celia', 'antonio', 'leo'];
const CTX = ['esporte', 'rua', 'casa', 'trabalho'];
const CABELOS = ['curto', 'chanel', 'longo', 'coque', 'rabo', 'black', 'trancas', 'fade', 'cacheado', 'ondulado', 'calvo', 'cachinhos', 'raspado', 'grisalho'];
const CHAPEUS = ['bone', 'gorro', 'chapeu', 'faixa', 'fone'];
const PROPS = ['garrafa', 'halter', 'copo', 'coqueteleira', 'suco', 'livro', 'xicara', 'maleta', 'planta'];
const c = [];
// as nove pessoas, nos quatro contextos, e o rosto de perto
for (const p of GENTE) for (const x of CTX) c.push({ nome: `${p}/${x}`, p, aj: { contexto: x } });
for (const p of GENTE) c.push({ nome: `${p} rosto`, p, aj: { contexto: 'rua' }, vista: { modo: 'rosto', yaw: -0.5 } });
for (const p of GENTE) c.push({ nome: `${p} costas`, p, aj: { contexto: 'rua', satelites: '6' }, vista: { modo: 'corpo', yaw: 2.7 } });
// misturas: gente com cabeça de gente, de bicho e de comida; bicho com cabeça de gente
for (const [p, cab] of [['bia', 'caio'], ['caio', 'lucia'], ['caio', 'vaca-malhada'], ['marina', 'gato-listrado'], ['theo', 'abacate'], ['leo', 'brocolis'], ['rafa', 'abacate-inteiro'], ['vaca-malhada', 'lucia'], ['vaca-malhada', '_'], ['vaca-caramelo', 'bia'], ['gato-listrado', '_'], ['gato-malhado', 'theo'], ['gato-liso', 'vaca-caramelo']]) {
  c.push({ nome: `${p}+${cab}`, p, aj: { contexto: 'rua', cabeca: cab } });
  c.push({ nome: `${p}+${cab} gole`, p, aj: { contexto: 'esporte', cabeca: cab }, acao: 'beber', ts: [0, 1.4, 1.9] });
}
// acessórios
for (const h of CHAPEUS) for (const p of ['bia', 'lucia', 'marina', 'antonio']) c.push({ nome: `${p} ${h}`, p, aj: { contexto: 'esporte', chapeu: h }, vista: { modo: 'rosto', yaw: 0.6 } });
for (const h of CHAPEUS) c.push({ nome: `vaca ${h}`, p: 'vaca-malhada', aj: { chapeu: h }, vista: { modo: 'rosto', yaw: 0.4 } });
for (const o of ['redondo', 'quadrado', 'sol']) c.push({ nome: `oculos ${o}`, p: 'theo', aj: { oculos: o }, vista: { modo: 'rosto', yaw: 0.3 } });
for (const [k, vs] of [['pescoco', ['corrente', 'perolas', 'medalha', 'fone']], ['costas', ['mochila', 'bolsa']], ['pulso', ['relogio', 'smartwatch', 'pulseira']], ['quadril', ['cinto', 'pochete', 'blusa', 'chaveiro']]]) for (const v of vs) c.push({ nome: `${k} ${v}`, p: 'caio', aj: { contexto: 'rua', [k]: v }, vista: { modo: 'corpo', yaw: k === 'costas' ? 2.5 : 0.4 } });
for (const b of ['ponto', 'argola']) for (const p of ['lucia', 'celia', 'antonio']) c.push({ nome: `brinco ${b} ${p}`, base: p, ambos: { brinco: b }, vista: { modo: 'rosto', yaw: 0.9 } });
// cada penteado em três cores, com e sem chapéu
for (const h of CABELOS) {
  c.push({ nome: `cabelo ${h} castanho`, base: 'marina', ambos: { cabelo: h, corCabelo: '#3b2416', cabeca: 'nada' }, vista: { modo: 'rosto', yaw: 0.5 } });
  c.push({ nome: `cabelo ${h} claro`, base: 'caio', ambos: { cabelo: h, corCabelo: '#e8c97a', cabeca: 'nada' }, vista: { modo: 'rosto', yaw: 2.6 } });
  c.push({ nome: `cabelo ${h} grisalho gorro`, base: 'lucia', ambos: { cabelo: h, corCabelo: '#d8d8e0', cabeca: 'gorro' }, vista: { modo: 'rosto', yaw: -0.8 } });
  c.push({ nome: `cabelo ${h} faixa`, base: 'bia', ambos: { cabelo: h, corCabelo: '#1c1210', cabeca: 'faixa' }, vista: { modo: 'rosto', yaw: 0.2 } });
}
// corpos e membros
for (const aj of [{ bracoD: 'robotico' }, { bracoE: 'robotico', pernaD: 'robotica' }, { pernaE: 'protese', protese: 'lamina' }, { pernaD: 'protese', protese: 'haste' }, { bracoD: 'forte', pernaE: 'forte', tronco: 'forte' }, { torso: 'inteiro' }, { torso: 'dividido' }, { membros: 'unidos' }, { corpo: 'humano' }, { corpo: 'seixo' }, { tamanho: '4.0' }, { tamanho: '3.1' }, { enfeite: 'lua' }, { enfeite: 'orbita-rastro' }, { enfeite: 'nada' }, { satelites: '0' }, { satelites: '6' }])
  for (const p of ['caio', 'celia']) c.push({ nome: `${p} ${JSON.stringify(aj)}`, p, aj: { contexto: 'casa', ...aj } });
for (const x of CTX) for (const t of ['dividido', 'inteiro']) c.push({ nome: `lucia ${x} ${t}`, p: 'lucia', aj: { contexto: x, torso: t } });
for (const baixo of ['saia', 'short', 'bermuda', 'legging', 'calca']) c.push({ nome: `baixo ${baixo}`, base: 'celia', ambos: { baixo, cima: 'blusa' } });
for (const cima of ['vestido', 'moletom', 'jaqueta', 'camisa', 'blazer', 'pijama', 'regata', 'top', 'manga-longa']) c.push({ nome: `cima ${cima}`, base: 'rafa', ambos: { cima } });
// objetos na mão e ações (a rosca e o gole trocam o objeto; "orbitar" guarda quando começou)
for (const m of PROPS) c.push({ nome: `mao ${m}`, base: 'theo', corpo: { maoD: m }, ts: [0.2, 0.9] });
for (const a of ['orbitar', 'andar', 'correr', 'pular', 'rosca', 'beber', 'acenar', 'comemorar', 'dancar'])
  for (const p of ['bia', 'marina', 'antonio']) for (const t of [0.35, 1.7]) c.push({ nome: `${p} ${a} ${t}`, p, aj: { contexto: 'esporte' }, acao: a, ts: [0, t] });
for (const e of ['feliz', 'surpreso', 'focado', 'cansado', 'serio']) c.push({ nome: `expressao ${e}`, p: 'caio', expr: e, vista: { modo: 'rosto', yaw: 0.2 } });
for (const e of ['feliz', 'surpreso']) c.push({ nome: `expressao vaca ${e}`, p: 'vaca-malhada', expr: e, vista: { modo: 'rosto', yaw: 0.2 } });
for (const t of [1.05, 1.15, 3.9, 4.4]) c.push({ nome: `pisca ${t}`, p: 'bia', ts: [t], vista: { modo: 'rosto', yaw: 0 } });
export const CASOS = c;
