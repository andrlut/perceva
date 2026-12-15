// Os grupos de opções de cada aba, na ordem da tela. Cada um sabe ler e trocar a escolha num boneco, e quando
// não faz sentido aparecer. Sem DOM: quem desenha é main.ts. Os textos saem na língua da tela (textos.ts), que
// já está posta quando este módulo carrega.
import { CAMPOS, baixoTemCor, brincoCoberto, calcadoTemCor, quantos, temBaixo, temBrinco, temCalcado, type Boneco, type Cabeca, type Corpo, type Pessoa } from './catalogo';
import { BOLA_CABELO, HEX_COR, HEX_OLHOS, HEX_PELE, amareloMuda } from './converte';
import { tr } from './textos';

export type Aba = 'rosto' | 'roupa' | 'extras' | 'corpo';
export const ABAS: { id: Aba; nome: string }[] = [
  { id: 'rosto', nome: tr('Rosto', 'Face') },
  { id: 'roupa', nome: tr('Roupa', 'Clothes') },
  { id: 'extras', nome: tr('Extras', 'Extras') },
  { id: 'corpo', nome: tr('Corpo', 'Body') },
];

export type Opcao = { id: string; nome: string; en: string; premium?: true };
export type Grupo = {
  id: string;
  /** onde o valor mora no boneco (pra achar a peça Premium) */
  parte: 'cabeca' | 'corpo';
  campo: string;
  aba: Aba;
  titulo: string;
  /** o nome inteiro, pro leitor de tela, quando o título depende do grupo de cima */
  rotulo?: string;
  opcoes: readonly Opcao[];
  /** bolinhas de cor (o hex de cada id) ou miniaturas (o grupo delas em celulas.ts) */
  cores?: Record<string, string>;
  minis?: string;
  /** o lado esquerdo usa a miniatura do direito, espelhada */
  espelho?: boolean;
  /** cola no grupo de cima (a cor da peça) */
  segue?: boolean;
  /** quantas miniaturas por linha (o padrão é 4) */
  colunas?: number;
  /** miniatura mais alta que larga (o corpo e as pernas) */
  emPe?: boolean;
  /** escreve o nome embaixo de cada miniatura */
  comNomes?: boolean;
  /** o que vai ao lado do título, quando não é só o nome da opção */
  dito?: Record<string, string>;
  /** até quantos graus de giro a escolha ainda aparece: mais virado que isso, o boneco volta pra frente */
  ateGraus?: number;
  /** opções que só se veem de costas: a câmera dá uma espiada */
  deCostas?: string[];
  le(b: Boneco): string;
  poe(b: Boneco, id: string): Boneco;
  /** as opções somem quando isto for falso */
  vale?(b: Boneco): boolean;
  /** uma linha embaixo do título ou das opções ('' = nenhuma); sem opções e sem recado, o grupo inteiro some */
  recado?(b: Boneco): string;
  /** prótese e robótico: a primeira vez passa pela folha */
  inclusao?: boolean;
};

/** junta as frases que valem agora */
const frases = (...f: (string | false)[]) => f.filter(Boolean).join(' ');
function recadoDeCima({ cima, bracoD, bracoE }: Corpo) {
  const n = quantos([bracoD, bracoE], 'robotico');
  // (o vestido e a regata não têm manga)
  return !n || cima === 'vestido' || cima === 'regata' ? '' : n === 2 ? tr('Nos braços robóticos, a manga não aparece.', 'Sleeves don’t show on robotic arms.') : tr('No braço robótico, a manga não aparece.', 'The sleeve doesn’t show on the robotic arm.');
}
function recadoDeBaixo(c: Corpo) {
  if (!temBaixo(c))
    return c.cima === 'pijama'
      ? tr('O pijama já vem com a calça dele. Sua peça de baixo volta quando você trocar.', 'The pajamas come with their own pants. Your bottom comes back when you change.')
      : tr('O vestido já é a roupa toda. Sua peça de baixo volta quando você trocar.', 'The dress is the whole outfit. Your bottom comes back when you change.');
  const pernas = [c.pernaD, c.pernaE];
  return frases(
    c.baixo === 'jeans' && tr('O jeans já vem com a cor dele.', 'Jeans come in their own color.'),
    // (a saia não cobre a perna)
    c.baixo !== 'saia' && quantos(pernas, 'robotica') === 1 && tr('Na perna robótica, a peça não aparece.', 'The piece doesn’t show on the robotic leg.'),
    c.baixo !== 'saia' && quantos(pernas, 'robotica') === 2 && tr('Com as pernas robóticas, só o quadril da peça aparece.', 'With robotic legs, only the hip part shows.'),
    (c.baixo === 'jeans' || c.baixo === 'calca' || c.baixo === 'legging') && quantos(pernas, 'protese') > 0 && tr('Com a prótese, a barra fica dobrada acima do joelho.', 'With the prosthesis, the hem is folded above the knee.'),
  );
}
function recadoDosPes(c: Corpo) {
  if (!temCalcado(c)) return tr('As pernas robóticas não usam calçado. O seu continua guardado.', 'Robotic legs don’t wear shoes. Yours stay saved.');
  const cor = c.pes === 'bota' ? tr('A bota já vem com a cor dela.', 'Boots come in their own color.') : c.pes === 'tenis' ? tr('O Tênis Perceva já vem com a cor dele.', 'Perceva sneakers come in their own color.') : tr('O sapato já vem com a cor dele.', 'Shoes come in their own color.');
  return frases(quantos([c.pernaD, c.pernaE], 'robotica') === 1 && tr('A perna robótica não usa calçado.', 'The robotic leg doesn’t wear a shoe.'), !calcadoTemCor(c) && cor);
}

/** deixa claro que muda só o corpo: ninguém vira outra pessoa */
const DE_QUEM: Record<Pessoa, string> = {
  bia: tr('como o da Bia', 'like Bia’s'),
  caio: tr('como o do Caio', 'like Caio’s'),
  marina: tr('como o da Marina', 'like Marina’s'),
  theo: tr('como o do Theo', 'like Theo’s'),
  lucia: tr('como o da Lúcia', 'like Lúcia’s'),
  rafa: tr('como o do Rafa', 'like Rafa’s'),
  celia: tr('como o da Dona Célia', 'like Célia’s'),
  antonio: tr('como o do Seu Antônio', 'like Antônio’s'),
  leo: tr('como o do Léo', 'like Léo’s'),
};

type Base = Pick<Grupo, 'id' | 'parte' | 'campo' | 'opcoes' | 'le' | 'poe'>;
const daCabeca = (campo: keyof Cabeca): Base => ({
  id: campo,
  parte: 'cabeca',
  campo,
  opcoes: CAMPOS.cabeca[campo],
  le: (b) => b.cabeca[campo],
  poe: (b, id) => ({ ...b, cabeca: { ...b.cabeca, [campo]: id } }),
});
const doCorpo = (campo: keyof Corpo): Base => ({
  id: campo,
  parte: 'corpo',
  campo,
  opcoes: CAMPOS.corpo[campo],
  le: (b) => b.corpo[campo],
  poe: (b, id) => ({ ...b, corpo: { ...b.corpo, [campo]: id } }),
});
/** a pele mora na cabeça e no corpo (cada parte vale sozinha); aqui uma escolha muda as duas */
const pele: Base = {
  ...daCabeca('pele'),
  poe: (b, id) => ({ ...b, cabeca: { ...b.cabeca, pele: id as Cabeca['pele'] }, corpo: { ...b.corpo, pele: id as Corpo['pele'] } }),
};
const cor = tr('Cor', 'Color');

export const GRUPOS: Grupo[] = [
  { ...pele, aba: 'rosto', titulo: tr('Pele', 'Skin'), cores: HEX_PELE },
  { ...daCabeca('cabelo'), aba: 'rosto', titulo: tr('Cabelo', 'Hair'), minis: 'cabelo', colunas: 3 },
  { ...daCabeca('corCabelo'), aba: 'rosto', titulo: tr('Cor do cabelo e da barba', 'Hair and beard color'), cores: BOLA_CABELO },
  { ...daCabeca('olhos'), aba: 'rosto', titulo: tr('Olhos', 'Eyes'), cores: HEX_OLHOS, ateGraus: 60 },
  { ...daCabeca('barba'), aba: 'rosto', titulo: tr('Barba', 'Beard'), minis: 'barba', ateGraus: 60 },
  { ...daCabeca('oculos'), aba: 'rosto', titulo: tr('Óculos', 'Glasses'), minis: 'oculos', ateGraus: 70 },
  {
    ...daCabeca('brinco'),
    aba: 'rosto',
    titulo: tr('Brincos', 'Earrings'),
    minis: 'brinco',
    ateGraus: 110,
    vale: (b) => temBrinco(b.cabeca),
    recado: (b) => (!temBrinco(b.cabeca) ? tr('Este cabelo cobre os brincos. O seu continua guardado.', 'This hair covers the earrings. Yours stay saved.') : brincoCoberto(b.cabeca) ? tr('Este cabelo cobre o ponto. A argola aparece.', 'This hair covers the stud. The hoop shows.') : ''),
  },
  { ...daCabeca('chapeu'), aba: 'rosto', titulo: tr('Na cabeça', 'Headwear'), minis: 'chapeu', colunas: 3, ateGraus: 90 },

  { ...doCorpo('cima'), aba: 'roupa', titulo: tr('Peça de cima', 'Top'), minis: 'cima', colunas: 3, recado: (b) => recadoDeCima(b.corpo) },
  { ...doCorpo('corCima'), aba: 'roupa', titulo: cor, rotulo: tr('Cor da peça de cima', 'Top color'), cores: HEX_COR, segue: true },
  { ...doCorpo('baixo'), aba: 'roupa', titulo: tr('Peça de baixo', 'Bottom'), minis: 'baixo', colunas: 3, emPe: true, vale: (b) => temBaixo(b.corpo), recado: (b) => recadoDeBaixo(b.corpo) },
  {
    ...doCorpo('corBaixo'),
    aba: 'roupa',
    titulo: cor,
    rotulo: tr('Cor da peça de baixo', 'Bottom color'),
    cores: HEX_COR,
    segue: true,
    vale: (b) => temBaixo(b.corpo) && baixoTemCor(b.corpo),
    recado: (b) => {
      const m = amareloMuda(b.corpo);
      return m ? tr(`Com este tom de pele, este amarelo sai ${m}.`, `With this skin tone, this yellow comes out ${m === 'mostarda' ? 'mustard' : 'cream'}.`) : '';
    },
  },
  { ...doCorpo('pes'), aba: 'roupa', titulo: tr('Calçado', 'Shoes'), minis: 'pes', colunas: 3, vale: (b) => temCalcado(b.corpo), recado: (b) => recadoDosPes(b.corpo) },
  { ...doCorpo('corPes'), aba: 'roupa', titulo: cor, rotulo: tr('Cor do calçado', 'Shoe color'), cores: HEX_COR, segue: true, vale: (b) => temCalcado(b.corpo) && calcadoTemCor(b.corpo) },

  { ...doCorpo('colar'), aba: 'extras', titulo: tr('No pescoço', 'Neck'), minis: 'colar', colunas: 3 },
  { ...doCorpo('pulso'), aba: 'extras', titulo: tr('No pulso', 'Wrist'), minis: 'pulso' },
  { ...doCorpo('costas'), aba: 'extras', titulo: tr('Bolsa', 'Bag'), minis: 'costas', colunas: 3, deCostas: ['mochila'] },
  { ...doCorpo('quadril'), aba: 'extras', titulo: tr('Na cintura', 'Waist'), minis: 'quadril', colunas: 3 },
  { ...doCorpo('mao'), aba: 'extras', titulo: tr('Na mão', 'In hand'), minis: 'mao', colunas: 5 },

  { ...doCorpo('de'), aba: 'corpo', titulo: tr('Corpo', 'Body'), minis: 'de', colunas: 5, emPe: true, comNomes: true, dito: DE_QUEM },
  { ...doCorpo('bracoD'), aba: 'corpo', titulo: tr('Braço direito', 'Right arm'), minis: 'braco', inclusao: true },
  { ...doCorpo('bracoE'), aba: 'corpo', titulo: tr('Braço esquerdo', 'Left arm'), minis: 'braco', espelho: true, inclusao: true },
  { ...doCorpo('pernaD'), aba: 'corpo', titulo: tr('Perna direita', 'Right leg'), minis: 'perna', inclusao: true },
  { ...doCorpo('pernaE'), aba: 'corpo', titulo: tr('Perna esquerda', 'Left leg'), minis: 'perna', espelho: true, inclusao: true },
];
