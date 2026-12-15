// O boneco da pessoa: o que dá pra escolher e o que fica salvo (01/12; Premium em 14/12). Módulo PURO (sem three e
// sem DOM), pra servir igual no protótipo, no app e numa conferência do servidor. A conversão pra imagem fica em
// converte.ts.
//
// Regras:
//  - Toda opção tem nome em português (`nome`) e em inglês (`en`).
//  - As 35 peças guardadas são opções `premium` (pecas.ts diz quais são). Elas SÃO salvas e desenhadas: quem
//    decide se a pessoa pode VESTIR uma é a tela (sem a assinatura, ela não troca pra uma Premium nova; a que já
//    estava vestida fica).
//  - Um id salvo NUNCA muda de sentido. Pra trocar, crie um id novo; pra aposentar, ponha o velho em `confere`.
//  - Campo novo ou opção nova SEMPRE aumenta a VERSAO, mesmo pequeno. A página velha não conhece o que é novo: sem
//    a versão maior, ela leria o boneco sem aquilo e apagaria a escolha no próximo Salvar.
//  - Nada de cor em hex nem de medida: só nomes. O hex de cada nome mora em converte.ts.
//  - Cabeça e corpo são partes separadas (cada uma com a sua pele): qualquer cabeça entra em qualquer corpo.
import { GRATIS, PREMIUM, type Lugar } from './pecas';

/** 1 = as 18 grátis (01/12) · 2 = as 35 Premium e os campos novos (14/12) · 3 = o preto neutro (15/12) */
export const VERSAO = 3;

type Opcao<I extends string> = { readonly id: I; readonly nome: string; readonly en: string; readonly premium?: true };
const lista = <const I extends string>(...o: Opcao<I>[]): readonly Opcao<I>[] => o;
/** uma opção Premium */
const pr = <const I extends string>(id: I, nome: string, en: string): Opcao<I> => ({ id, nome, en, premium: true });
type IdDe<L extends readonly Opcao<string>[]> = L[number]['id'];

/** as nove pessoas de partida (e os nove corpos), na ordem da tela */
export const PESSOAS = lista(
  { id: 'bia', nome: 'Bia', en: 'Bia' },
  { id: 'caio', nome: 'Caio', en: 'Caio' },
  { id: 'marina', nome: 'Marina', en: 'Marina' },
  { id: 'theo', nome: 'Theo', en: 'Theo' },
  { id: 'lucia', nome: 'Lúcia', en: 'Lúcia' },
  { id: 'rafa', nome: 'Rafa', en: 'Rafa' },
  { id: 'celia', nome: 'Dona Célia', en: 'Célia' },
  { id: 'antonio', nome: 'Seu Antônio', en: 'Antônio' },
  { id: 'leo', nome: 'Léo', en: 'Léo' },
);

// ---- rosto
export const PELES = lista(
  { id: 'tom-1', nome: 'Tom 1', en: 'Tone 1' },
  { id: 'tom-2', nome: 'Tom 2', en: 'Tone 2' },
  { id: 'tom-3', nome: 'Tom 3', en: 'Tone 3' },
  { id: 'tom-4', nome: 'Tom 4', en: 'Tone 4' },
  { id: 'tom-5', nome: 'Tom 5', en: 'Tone 5' },
  { id: 'tom-6', nome: 'Tom 6', en: 'Tone 6' },
);
/** os 13 penteados do motor */
export const CABELOS = lista(
  { id: 'raspado', nome: 'Raspado', en: 'Buzz cut' },
  { id: 'fade', nome: 'Degradê', en: 'Fade' },
  { id: 'curto', nome: 'Curto', en: 'Short' },
  { id: 'calvo', nome: 'Calvo', en: 'Bald' },
  { id: 'cachinhos', nome: 'Cachinhos', en: 'Coils' },
  { id: 'black', nome: 'Black power', en: 'Afro' },
  { id: 'ondulado', nome: 'Ondulado', en: 'Wavy' },
  { id: 'chanel', nome: 'Chanel', en: 'Bob' },
  { id: 'longo', nome: 'Longo', en: 'Long' },
  { id: 'cacheado', nome: 'Cacheado', en: 'Curly' },
  { id: 'trancas', nome: 'Tranças', en: 'Braids' },
  { id: 'coque', nome: 'Coque', en: 'Bun' },
  { id: 'rabo', nome: 'Rabo de cavalo', en: 'Ponytail' },
);
/** a mesma cor vale pro cabelo e pra barba */
export const CORES_CABELO = lista(
  { id: 'preto', nome: 'Preto', en: 'Black' },
  { id: 'preto-neutro', nome: 'Preto neutro', en: 'Jet black' },
  { id: 'castanho-escuro', nome: 'Castanho-escuro', en: 'Dark brown' },
  { id: 'castanho', nome: 'Castanho', en: 'Brown' },
  { id: 'castanho-claro', nome: 'Castanho-claro', en: 'Light brown' },
  { id: 'ruivo', nome: 'Ruivo', en: 'Red' },
  { id: 'loiro', nome: 'Loiro', en: 'Blond' },
  { id: 'grisalho', nome: 'Grisalho', en: 'Graying' },
  { id: 'prateado', nome: 'Prateado', en: 'Silver' },
  { id: 'branco', nome: 'Branco', en: 'White' },
);
export const OLHOS = lista(
  { id: 'castanho-escuro', nome: 'Castanho-escuro', en: 'Dark brown' },
  { id: 'castanho', nome: 'Castanho', en: 'Brown' },
  { id: 'mel', nome: 'Mel', en: 'Hazel' },
  { id: 'verde', nome: 'Verde', en: 'Green' },
  { id: 'azul', nome: 'Azul', en: 'Blue' },
  { id: 'cinza', nome: 'Cinza-azulado', en: 'Blue-gray' },
);
export const BARBAS = lista({ id: 'nada', nome: 'Sem barba', en: 'No beard' }, { id: 'rala', nome: 'Rala', en: 'Stubble' }, { id: 'cheia', nome: 'Cheia', en: 'Full' }, { id: 'bigode', nome: 'Bigode', en: 'Mustache' });
export const OCULOS = lista({ id: 'nada', nome: 'Sem óculos', en: 'No glasses' }, { id: 'redondo', nome: 'Redondo', en: 'Round' }, { id: 'quadrado', nome: 'Quadrado', en: 'Square' }, pr('sol', 'Escuros', 'Sunglasses'));
export const BRINCOS = lista({ id: 'nada', nome: 'Sem brinco', en: 'No earrings' }, { id: 'ponto', nome: 'Ponto', en: 'Stud' }, { id: 'argola', nome: 'Argola', en: 'Hoop' });
/** o que vai na cabeça (no motor, `cabeca`): tudo Premium */
export const CHAPEUS = lista(
  { id: 'nada', nome: 'Sem chapéu', en: 'No hat' },
  pr('bone', 'Boné', 'Cap'),
  pr('gorro', 'Gorro', 'Beanie'),
  pr('chapeu', 'Chapéu panamá', 'Panama hat'),
  pr('faixa', 'Faixa', 'Headband'),
  pr('fone', 'Fone', 'Headphones'),
);

// ---- roupa
/** as 8 cores da roupa, sem violeta e sem estampa */
export const CORES = lista(
  { id: 'branco', nome: 'Branco', en: 'White' },
  { id: 'cinza', nome: 'Cinza', en: 'Gray' },
  { id: 'grafite', nome: 'Grafite', en: 'Graphite' },
  { id: 'marinho', nome: 'Marinho', en: 'Navy' },
  { id: 'azul', nome: 'Azul', en: 'Blue' },
  { id: 'verde', nome: 'Verde', en: 'Green' },
  { id: 'coral', nome: 'Coral', en: 'Coral' },
  { id: 'amarelo', nome: 'Amarelo', en: 'Yellow' },
);
export const CIMAS = lista(
  { id: 'camiseta', nome: 'Camiseta', en: 'T-shirt' },
  { id: 'manga-longa', nome: 'Manga longa', en: 'Long sleeve' },
  { id: 'blusa', nome: 'Blusa', en: 'Blouse' },
  { id: 'moletom', nome: 'Moletom', en: 'Sweatshirt' },
  { id: 'jaqueta', nome: 'Jaqueta', en: 'Jacket' },
  { id: 'vestido', nome: 'Vestido', en: 'Dress' },
  pr('regata', 'Regata de treino', 'Tank top'),
  pr('camisa', 'Camisa social', 'Dress shirt'),
  pr('blazer', 'Blazer', 'Blazer'),
  pr('pijama', 'Pijama', 'Pajamas'),
);
export const BAIXOS = lista(
  { id: 'jeans', nome: 'Jeans', en: 'Jeans' },
  { id: 'calca', nome: 'Calça', en: 'Pants' },
  { id: 'legging', nome: 'Legging', en: 'Leggings' },
  { id: 'bermuda', nome: 'Bermuda', en: 'Bermudas' },
  { id: 'saia', nome: 'Saia', en: 'Skirt' },
  pr('short', 'Short de corrida', 'Running shorts'),
);
export const CALCADOS = lista(
  { id: 'tenis-liso', nome: 'Tênis', en: 'Sneakers' },
  { id: 'sapato', nome: 'Sapato', en: 'Shoes' },
  { id: 'bota', nome: 'Bota', en: 'Boots' },
  { id: 'chinelo', nome: 'Chinelo', en: 'Flip-flops' },
  pr('tenis', 'Tênis Perceva', 'Perceva sneakers'),
  pr('meia', 'Meias de lã', 'Wool socks'),
);

// ---- extras (tudo Premium)
export const COLARES = lista({ id: 'nada', nome: 'Sem colar', en: 'No necklace' }, pr('corrente', 'Corrente', 'Chain'), pr('perolas', 'Colar de pérolas', 'Pearl necklace'), pr('medalha', 'Medalha', 'Medal'), pr('fone', 'Fone no pescoço', 'Neck headphones'));
export const PULSOS = lista({ id: 'nada', nome: 'Nada no pulso', en: 'Nothing' }, pr('relogio', 'Relógio', 'Watch'), pr('smartwatch', 'Smartwatch', 'Smartwatch'), pr('pulseira', 'Pulseira da amizade', 'Friendship bracelet'));
export const COSTAS = lista({ id: 'nada', nome: 'Sem bolsa', en: 'No bag' }, pr('mochila', 'Mochila', 'Backpack'), pr('bolsa', 'Bolsa transversal', 'Crossbody bag'));
export const QUADRIS = lista({ id: 'nada', nome: 'Nada na cintura', en: 'Nothing' }, pr('cinto', 'Cinto', 'Belt'), pr('pochete', 'Pochete', 'Belt bag'), pr('blusa', 'Blusa amarrada', 'Tied sweater'), pr('chaveiro', 'Chaveiro', 'Keychain'));
export const MAOS = lista(
  { id: 'nada', nome: 'Mãos livres', en: 'Empty hands' },
  pr('garrafa', 'Garrafinha', 'Water bottle'),
  pr('halter', 'Halter', 'Dumbbell'),
  pr('copo', 'Copo', 'Glass'),
  pr('coqueteleira', 'Coqueteleira', 'Shaker'),
  pr('suco', 'Suco', 'Juice'),
  pr('livro', 'Livro', 'Book'),
  pr('xicara', 'Caneca de chá', 'Tea mug'),
  pr('maleta', 'Pasta executiva', 'Briefcase'),
  pr('planta', 'Planta', 'Plant'),
);

// ---- corpo
export const BRACOS = lista({ id: 'sem', nome: 'Sem peça', en: 'None' }, { id: 'robotico', nome: 'Robótico', en: 'Robotic' });
export const PERNAS = lista({ id: 'sem', nome: 'Sem peça', en: 'None' }, { id: 'protese', nome: 'Prótese', en: 'Prosthesis' }, { id: 'robotica', nome: 'Robótica', en: 'Robotic' });

export type Pessoa = IdDe<typeof PESSOAS>;
export type Cor = IdDe<typeof CORES>;
type Pele = IdDe<typeof PELES>;
type Braco = IdDe<typeof BRACOS>;
type Perna = IdDe<typeof PERNAS>;

export type Cabeca = {
  pele: Pele;
  cabelo: IdDe<typeof CABELOS>;
  corCabelo: IdDe<typeof CORES_CABELO>;
  olhos: IdDe<typeof OLHOS>;
  barba: IdDe<typeof BARBAS>;
  oculos: IdDe<typeof OCULOS>;
  brinco: IdDe<typeof BRINCOS>;
  /** v2 */
  chapeu: IdDe<typeof CHAPEUS>;
};
export type Corpo = {
  /** de quem é o corpo */
  de: Pessoa;
  pele: Pele;
  cima: IdDe<typeof CIMAS>;
  corCima: Cor;
  /** com vestido ou pijama, a peça de baixo (e a cor) fica guardada e volta quando ele sai */
  baixo: IdDe<typeof BAIXOS>;
  corBaixo: Cor;
  pes: IdDe<typeof CALCADOS>;
  corPes: Cor;
  /** direita e esquerda são as da PESSOA (na tela, de frente, ficam trocadas) */
  bracoD: Braco;
  bracoE: Braco;
  pernaD: Perna;
  pernaE: Perna;
  /** v2 */
  colar: IdDe<typeof COLARES>;
  pulso: IdDe<typeof PULSOS>;
  costas: IdDe<typeof COSTAS>;
  quadril: IdDe<typeof QUADRIS>;
  mao: IdDe<typeof MAOS>;
};
export type Boneco = { v: typeof VERSAO; cabeca: Cabeca; corpo: Corpo };

/** todos os campos salvos e o catálogo de cada um: é daqui que saem a conferência, a tela e os testes */
export const CAMPOS = {
  cabeca: { pele: PELES, cabelo: CABELOS, corCabelo: CORES_CABELO, olhos: OLHOS, barba: BARBAS, oculos: OCULOS, brinco: BRINCOS, chapeu: CHAPEUS },
  corpo: { de: PESSOAS, pele: PELES, cima: CIMAS, corCima: CORES, baixo: BAIXOS, corBaixo: CORES, pes: CALCADOS, corPes: CORES, bracoD: BRACOS, bracoE: BRACOS, pernaD: PERNAS, pernaE: PERNAS, colar: COLARES, pulso: PULSOS, costas: COSTAS, quadril: QUADRIS, mao: MAOS },
} as const satisfies { cabeca: Record<keyof Cabeca, readonly Opcao<string>[]>; corpo: Record<keyof Corpo, readonly Opcao<string>[]> };

/**
 * A versão em que cada campo nasceu (o que não está aqui é da v1). Num boneco salvo por uma versão anterior, o
 * campo que ela não conhecia entra com o valor seguro SEM contar como ajuste: o boneco v1 abre igual, `ok`.
 */
const NASCEU: Record<string, number> = { 'cabeca.chapeu': 2, 'corpo.colar': 2, 'corpo.pulso': 2, 'corpo.costas': 2, 'corpo.quadril': 2, 'corpo.mao': 2 };

// ---- a conferência das peças: as opções Premium são exatamente as 35 de pecas.ts, e as 18 grátis estão aqui
(() => {
  const achadas = new Set<string>();
  for (const parte of ['cabeca', 'corpo'] as const)
    for (const [campo, ops] of Object.entries(CAMPOS[parte]) as [string, readonly Opcao<string>[]][])
      for (const o of ops) if (o.premium) achadas.add(`${parte}.${campo}:${o.id}`);
  const chave = (l: Lugar) => `${l.parte}.${l.campo}:${l.valor}`;
  const tem = (l: Lugar, premium: boolean) => (CAMPOS[l.parte] as Record<string, readonly Opcao<string>[]>)[l.campo]?.some((o) => o.id === l.valor && !!o.premium === premium);
  const premium = Object.values(PREMIUM);
  // (os campos que se repetem, como corCima/corBaixo, não têm peça: a conta é por lugar)
  if (premium.length !== achadas.size || !premium.every((l) => achadas.has(chave(l)) && tem(l, true)) || !Object.values(GRATIS).every((l) => tem(l, false))) throw new Error('as opções Premium do catálogo não batem com pecas.ts');
})();

/** o valor seguro de cada campo: entra no lugar do que faltar ou for desconhecido */
const SEGURO: Boneco = {
  v: VERSAO,
  cabeca: { pele: 'tom-3', cabelo: 'curto', corCabelo: 'preto', olhos: 'castanho', barba: 'nada', oculos: 'nada', brinco: 'nada', chapeu: 'nada' },
  corpo: { de: 'bia', pele: 'tom-3', cima: 'camiseta', corCima: 'azul', baixo: 'calca', corBaixo: 'grafite', pes: 'tenis-liso', corPes: 'branco', bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem', colar: 'nada', pulso: 'nada', costas: 'nada', quadril: 'nada', mao: 'nada' },
};

// ------------------------------------------------------------------ as nove de partida

const MEMBROS = { bracoD: 'sem', bracoE: 'sem', pernaD: 'sem', pernaE: 'sem' } as const;
const EXTRAS = { colar: 'nada', pulso: 'nada', costas: 'nada', quadril: 'nada', mao: 'nada' } as const;
const SEM_NADA = { barba: 'nada', oculos: 'nada', brinco: 'nada', chapeu: 'nada' } as const;
type Partida = { cabeca: Cabeca; roupa: Omit<Corpo, 'de' | 'pele' | keyof typeof MEMBROS | keyof typeof EXTRAS> };
/**
 * A roupa grátis de cada pessoa (a de base.ts, com o tênis liso). Onde a peça não usa cor (jeans, sapato, bota, e a
 * de baixo com vestido), a cor é só a que aparece se a pessoa trocar de peça.
 */
const PARTIDAS: Record<Pessoa, Partida> = {
  bia: {
    cabeca: { pele: 'tom-6', cabelo: 'trancas', corCabelo: 'preto', olhos: 'castanho-escuro', ...SEM_NADA, brinco: 'argola' },
    roupa: { cima: 'camiseta', corCima: 'amarelo', baixo: 'jeans', corBaixo: 'grafite', pes: 'tenis-liso', corPes: 'branco' },
  },
  caio: {
    cabeca: { pele: 'tom-5', cabelo: 'fade', corCabelo: 'preto', olhos: 'castanho-escuro', ...SEM_NADA, barba: 'rala' },
    roupa: { cima: 'moletom', corCima: 'verde', baixo: 'calca', corBaixo: 'grafite', pes: 'tenis-liso', corPes: 'branco' },
  },
  marina: {
    cabeca: { pele: 'tom-2', cabelo: 'chanel', corCabelo: 'castanho-escuro', olhos: 'castanho', ...SEM_NADA, brinco: 'ponto' },
    roupa: { cima: 'blusa', corCima: 'coral', baixo: 'saia', corBaixo: 'marinho', pes: 'bota', corPes: 'branco' },
  },
  theo: {
    cabeca: { pele: 'tom-3', cabelo: 'ondulado', corCabelo: 'preto', olhos: 'verde', ...SEM_NADA, barba: 'cheia' },
    roupa: { cima: 'camiseta', corCima: 'azul', baixo: 'bermuda', corBaixo: 'marinho', pes: 'chinelo', corPes: 'verde' },
  },
  lucia: {
    cabeca: { pele: 'tom-4', cabelo: 'cacheado', corCabelo: 'preto', olhos: 'castanho', ...SEM_NADA, brinco: 'argola' },
    roupa: { cima: 'vestido', corCima: 'coral', baixo: 'saia', corBaixo: 'marinho', pes: 'sapato', corPes: 'branco' },
  },
  rafa: {
    cabeca: { pele: 'tom-1', cabelo: 'curto', corCabelo: 'preto', olhos: 'azul', ...SEM_NADA, oculos: 'redondo' },
    roupa: { cima: 'jaqueta', corCima: 'marinho', baixo: 'jeans', corBaixo: 'grafite', pes: 'tenis-liso', corPes: 'branco' },
  },
  celia: {
    cabeca: { pele: 'tom-5', cabelo: 'cachinhos', corCabelo: 'branco', olhos: 'castanho', ...SEM_NADA, oculos: 'redondo' },
    roupa: { cima: 'manga-longa', corCima: 'verde', baixo: 'calca', corBaixo: 'cinza', pes: 'sapato', corPes: 'branco' },
  },
  antonio: {
    cabeca: { pele: 'tom-2', cabelo: 'calvo', corCabelo: 'prateado', olhos: 'cinza', ...SEM_NADA, barba: 'bigode', oculos: 'quadrado' },
    roupa: { cima: 'moletom', corCima: 'cinza', baixo: 'calca', corBaixo: 'grafite', pes: 'sapato', corPes: 'branco' },
  },
  leo: {
    cabeca: { pele: 'tom-3', cabelo: 'curto', corCabelo: 'preto', olhos: 'castanho', ...SEM_NADA },
    roupa: { cima: 'camiseta', corCima: 'verde', baixo: 'bermuda', corBaixo: 'marinho', pes: 'tenis-liso', corPes: 'branco' },
  },
};
/** o boneco de partida de uma pessoa (sempre um objeto novo) */
export function partida(p: Pessoa): Boneco {
  const { cabeca, roupa } = PARTIDAS[p];
  return { v: VERSAO, cabeca: { ...cabeca }, corpo: { de: p, pele: cabeca.pele, ...roupa, ...MEMBROS, ...EXTRAS } };
}

// ------------------------------------------------------------------ regras entre as escolhas

/** com vestido ou pijama não tem peça de baixo (o pijama traz a calça dele) */
export const temBaixo = (c: Corpo) => c.cima !== 'vestido' && c.cima !== 'pijama';
/** jeans, sapato, bota e o Tênis Perceva têm a cor deles */
export const baixoTemCor = (c: Corpo) => c.baixo !== 'jeans';
export const calcadoTemCor = (c: Corpo) => c.pes === 'tenis-liso' || c.pes === 'chinelo' || c.pes === 'meia';
/** algum pé usa calçado? (só a perna robótica não usa: ela tem o pé dela) */
export const temCalcado = (c: Corpo) => [c.pernaD, c.pernaE].some((p) => p !== 'robotica');
/** quantos lados têm uma peça (ex.: quantos braços robóticos) */
export const quantos = (lados: readonly string[], peca: string) => lados.filter((x) => x === peca).length;
/**
 * O cabelo que cobre a orelha (medido em 01/12 girando o boneco): com estes, o boneco fica sem brinco. Black power
 * e Cacheado escondem tudo; em Chanel e Longo a argola saía POR CIMA do cabelo, presa nele (ver converte.ts).
 * Cachinhos esconde só o ponto. A escolha continua salva; a tela só avisa.
 */
const COBRE_BRINCOS: Cabeca['cabelo'][] = ['black', 'cacheado', 'chanel', 'longo'];
export const temBrinco = (c: Cabeca) => !COBRE_BRINCOS.includes(c.cabelo);
export const brincoCoberto = (c: Cabeca) => c.brinco === 'ponto' && c.cabelo === 'cachinhos';
/** as escolhas de inclusão: pedem a folha na primeira vez */
export const MEMBROS_DO_CORPO = ['bracoD', 'bracoE', 'pernaD', 'pernaE'] as const;
export const temInclusao = (b: Boneco) => MEMBROS_DO_CORPO.some((m) => b.corpo[m] !== 'sem');

export const iguais = (a: Boneco, b: Boneco) =>
  (Object.keys(CAMPOS.cabeca) as (keyof Cabeca)[]).every((k) => a.cabeca[k] === b.cabeca[k]) && (Object.keys(CAMPOS.corpo) as (keyof Corpo)[]).every((k) => a.corpo[k] === b.corpo[k]);

/** a opção de um campo (ou undefined) */
export const opcaoDe = (parte: 'cabeca' | 'corpo', campo: string, id: string): Opcao<string> | undefined => (CAMPOS[parte] as Record<string, readonly Opcao<string>[]>)[campo]?.find((o) => o.id === id);
/**
 * As peças Premium do boneco, pelo id de itens.ts. Por padrão só as que aparecem (a peça de baixo guardada sob o
 * vestido não conta); `guardadas` = também as que estão salvas sem aparecer.
 */
export function premiumVestidas(b: Boneco, guardadas = false): string[] {
  const fora = new Set<string>();
  if (!guardadas && !temBaixo(b.corpo)) fora.add('corpo.baixo');
  if (!guardadas && !temCalcado(b.corpo)) fora.add('corpo.pes');
  return Object.entries(PREMIUM)
    .filter(([, l]) => !fora.has(`${l.parte}.${l.campo}`) && (b[l.parte] as Record<string, string>)[l.campo] === l.valor)
    .map(([id]) => id);
}

// ------------------------------------------------------------------ a conferência

export type Conferido = {
  /** sempre um boneco válido */
  boneco: Boneco;
  /**
   * vazio = não tem nada salvo · ok = tudo certo · ajustado = algum valor virou o seguro, ou sobrou um campo
   * que esta versão não conhece · mais-nova = salvo por uma versão que esta não conhece · estranho = não parece
   * um boneco (ou mais da metade dos valores não existe aqui).
   * Fora de vazio e ok, gravar por cima perde alguma coisa: ninguém grava sozinho, e a tela pergunta antes.
   * Em mais-nova e estranho, `boneco` é o seguro: não é o da pessoa.
   */
  estado: 'vazio' | 'ok' | 'ajustado' | 'mais-nova' | 'estranho';
  /** os campos trocados pelo valor seguro (ex.: 'corpo.cima') */
  trocados: string[];
  /** os campos de `cabeca` e `corpo` que esta versão não conhece (ex.: 'corpo.asa'): ficam de fora */
  sobras: string[];
};

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** confere uma parte campo a campo: copia só o que o catálogo conhece, e o resto vira o valor seguro */
function parte<P extends Record<string, string>>(x: Record<string, unknown>, campos: Record<keyof P, readonly Opcao<string>[]>, seguro: P, nome: string, versao: number, trocados: string[]): P {
  const o = {} as Record<string, string>;
  for (const k of Object.keys(campos)) {
    const tem = Object.prototype.hasOwnProperty.call(x, k);
    const v = tem ? x[k] : undefined;
    const ok = typeof v === 'string' && campos[k].some((op) => op.id === v);
    // o campo nasceu depois da versão que salvou: não é ajuste, é só o valor de partida
    const novo = !tem && (NASCEU[`${nome}.${k}`] ?? 1) > versao;
    if (!ok && !novo) trocados.push(`${nome}.${k}`);
    o[k] = ok ? v : seguro[k];
  }
  return o as P;
}

/** recebe qualquer coisa (o documento do banco, um texto já lido, lixo) e nunca lança erro */
export function confere(x: unknown): Conferido {
  const trocados: string[] = [];
  const so = (estado: Conferido['estado']): Conferido => ({ boneco: { v: VERSAO, cabeca: { ...SEGURO.cabeca }, corpo: { ...SEGURO.corpo } }, estado, trocados, sobras: [] });
  if (x === undefined || x === null) return so('vazio');
  if (!objeto(x) || typeof x.v !== 'number' || !Number.isInteger(x.v) || x.v < 1) return so('estranho');
  if (x.v > VERSAO) return so('mais-nova');
  if (!objeto(x.cabeca) || !objeto(x.corpo)) return so('estranho');
  const versao = x.v;
  const boneco: Boneco = {
    v: VERSAO,
    cabeca: parte<Cabeca>(x.cabeca, CAMPOS.cabeca, SEGURO.cabeca, 'cabeca', versao, trocados),
    corpo: parte<Corpo>(x.corpo, CAMPOS.corpo, SEGURO.corpo, 'corpo', versao, trocados),
  };
  // (só contam os campos que a versão que salvou conhecia)
  const total = [...Object.keys(CAMPOS.cabeca).map((k) => 'cabeca.' + k), ...Object.keys(CAMPOS.corpo).map((k) => 'corpo.' + k)].filter((k) => (NASCEU[k] ?? 1) <= versao).length;
  if (trocados.length > total / 2) return so('estranho');
  const sobra = (nome: 'cabeca' | 'corpo', o: object) => Object.keys(o).filter((k) => !Object.prototype.hasOwnProperty.call(CAMPOS[nome], k)).map((k) => `${nome}.${k}`);
  const sobras = [...sobra('cabeca', x.cabeca), ...sobra('corpo', x.corpo)];
  return { boneco, estado: trocados.length || sobras.length ? 'ajustado' : 'ok', trocados, sobras };
}

/** o nome que aparece na tela de um valor salvo, na língua da tela */
export const nomeDe = (opcoes: readonly Opcao<string>[], id: string, lang: 'pt' | 'en' = 'pt') => {
  const o = opcoes.find((x) => x.id === id);
  return o ? (lang === 'en' ? o.en : o.nome) : '';
};
