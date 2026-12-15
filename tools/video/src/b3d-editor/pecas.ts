// As 53 peças da vitrine (b3d-fechado/itens.ts) divididas em GRÁTIS e PREMIUM (14/12, decisão do André: as 18
// básicas são de todos; as 35 guardadas são Premium, com cadeado dourado). Módulo PÚBLICO e puro: a divisão
// está escrita aqui em listas explícitas, e não deduzida por expressão como em b3d-app/build.mjs (interno).
// O build (app.mjs) e o teste conferem que as listas batem com itens.ts e com aquela regra.
//
// Cada peça diz onde ela mora no boneco do editor (catalogo.ts): a parte, o campo e o id da opção. O `tenis-liso`
// (o tênis grátis padrão) não é uma das 53: é uma variante do motor e não entra nesta conta.

export type Lugar = { parte: 'cabeca' | 'corpo'; campo: string; valor: string };

/** as 18 grátis, pelo id de itens.ts */
export const GRATIS: Record<string, Lugar> = {
  camiseta: { parte: 'corpo', campo: 'cima', valor: 'camiseta' },
  moletom: { parte: 'corpo', campo: 'cima', valor: 'moletom' },
  jaqueta: { parte: 'corpo', campo: 'cima', valor: 'jaqueta' },
  'manga-longa': { parte: 'corpo', campo: 'cima', valor: 'manga-longa' },
  blusa: { parte: 'corpo', campo: 'cima', valor: 'blusa' },
  vestido: { parte: 'corpo', campo: 'cima', valor: 'vestido' },
  jeans: { parte: 'corpo', campo: 'baixo', valor: 'jeans' },
  calca: { parte: 'corpo', campo: 'baixo', valor: 'calca' },
  bermuda: { parte: 'corpo', campo: 'baixo', valor: 'bermuda' },
  saia: { parte: 'corpo', campo: 'baixo', valor: 'saia' },
  legging: { parte: 'corpo', campo: 'baixo', valor: 'legging' },
  sapato: { parte: 'corpo', campo: 'pes', valor: 'sapato' },
  bota: { parte: 'corpo', campo: 'pes', valor: 'bota' },
  chinelo: { parte: 'corpo', campo: 'pes', valor: 'chinelo' },
  'oculos-redondo': { parte: 'cabeca', campo: 'oculos', valor: 'redondo' },
  'oculos-quadrado': { parte: 'cabeca', campo: 'oculos', valor: 'quadrado' },
  'brinco-ponto': { parte: 'cabeca', campo: 'brinco', valor: 'ponto' },
  'brinco-argola': { parte: 'cabeca', campo: 'brinco', valor: 'argola' },
};

/** as 35 Premium, pelo id de itens.ts */
export const PREMIUM: Record<string, Lugar> = {
  regata: { parte: 'corpo', campo: 'cima', valor: 'regata' },
  camisa: { parte: 'corpo', campo: 'cima', valor: 'camisa' },
  blazer: { parte: 'corpo', campo: 'cima', valor: 'blazer' },
  pijama: { parte: 'corpo', campo: 'cima', valor: 'pijama' },
  short: { parte: 'corpo', campo: 'baixo', valor: 'short' },
  tenis: { parte: 'corpo', campo: 'pes', valor: 'tenis' },
  meia: { parte: 'corpo', campo: 'pes', valor: 'meia' },
  bone: { parte: 'cabeca', campo: 'chapeu', valor: 'bone' },
  gorro: { parte: 'cabeca', campo: 'chapeu', valor: 'gorro' },
  chapeu: { parte: 'cabeca', campo: 'chapeu', valor: 'chapeu' },
  faixa: { parte: 'cabeca', campo: 'chapeu', valor: 'faixa' },
  fone: { parte: 'cabeca', campo: 'chapeu', valor: 'fone' },
  'oculos-sol': { parte: 'cabeca', campo: 'oculos', valor: 'sol' },
  corrente: { parte: 'corpo', campo: 'colar', valor: 'corrente' },
  perolas: { parte: 'corpo', campo: 'colar', valor: 'perolas' },
  medalha: { parte: 'corpo', campo: 'colar', valor: 'medalha' },
  'fone-pescoco': { parte: 'corpo', campo: 'colar', valor: 'fone' },
  relogio: { parte: 'corpo', campo: 'pulso', valor: 'relogio' },
  smartwatch: { parte: 'corpo', campo: 'pulso', valor: 'smartwatch' },
  pulseira: { parte: 'corpo', campo: 'pulso', valor: 'pulseira' },
  mochila: { parte: 'corpo', campo: 'costas', valor: 'mochila' },
  bolsa: { parte: 'corpo', campo: 'costas', valor: 'bolsa' },
  cinto: { parte: 'corpo', campo: 'quadril', valor: 'cinto' },
  pochete: { parte: 'corpo', campo: 'quadril', valor: 'pochete' },
  'blusa-amarrada': { parte: 'corpo', campo: 'quadril', valor: 'blusa' },
  chaveiro: { parte: 'corpo', campo: 'quadril', valor: 'chaveiro' },
  garrafa: { parte: 'corpo', campo: 'mao', valor: 'garrafa' },
  halter: { parte: 'corpo', campo: 'mao', valor: 'halter' },
  copo: { parte: 'corpo', campo: 'mao', valor: 'copo' },
  coqueteleira: { parte: 'corpo', campo: 'mao', valor: 'coqueteleira' },
  suco: { parte: 'corpo', campo: 'mao', valor: 'suco' },
  livro: { parte: 'corpo', campo: 'mao', valor: 'livro' },
  xicara: { parte: 'corpo', campo: 'mao', valor: 'xicara' },
  maleta: { parte: 'corpo', campo: 'mao', valor: 'maleta' },
  planta: { parte: 'corpo', campo: 'mao', valor: 'planta' },
};

export const N_GRATIS = 18;
export const N_PREMIUM = 35;
if (Object.keys(GRATIS).length !== N_GRATIS || Object.keys(PREMIUM).length !== N_PREMIUM) throw new Error(`as peças mudaram: ${Object.keys(GRATIS).length} grátis e ${Object.keys(PREMIUM).length} Premium (a regra é 18 e 35)`);

const chave = (l: Lugar) => `${l.parte}.${l.campo}:${l.valor}`;
const PREMIUM_POR_LUGAR = new Map(Object.entries(PREMIUM).map(([id, l]) => [chave(l), id]));
/** o id (de itens.ts) da peça Premium que mora neste campo com este valor, ou '' */
export const pecaPremium = (parte: 'cabeca' | 'corpo', campo: string, valor: string) => PREMIUM_POR_LUGAR.get(`${parte}.${campo}:${valor}`) ?? '';
