// Frente "Órbita" na demo: a redonda polida com a cabeça flutuando, e qualquer cabeça em qualquer corpo.
import type * as Comida from '../b3d-abacate/motor';
import { ACOES, EXPRESSOES, type Ajuste, type Escolha, type Variante } from '../b3d-demo/contrato';
import { CONTEXTOS, ELENCO } from '../b3d-demo/padrao';
import * as M from './motor';
import { montaOrbita, type CabecaCfg } from './orbita';

const COR = {
  saude: '#FF6B7A',
  mente: '#B07BFF',
  vinculos: '#4DD0FF',
  oficio: '#2EC4B6',
  prosperidade: '#FFC83D',
  branco: '#F4F5FF',
  grafite: '#2B3050',
  marinho: '#283272',
  jeans: '#3E5BA8',
  cinza: '#9AA0C4',
  couro: '#3A2A22',
};

type Ficha = { especie: 'vaca' | 'gato'; pelagem: string; cor: string };
const BICHOS: Record<string, Ficha> = {
  'vaca-malhada': { especie: 'vaca', pelagem: 'malhada', cor: COR.saude },
  'vaca-caramelo': { especie: 'vaca', pelagem: 'caramelo', cor: COR.mente },
  'gato-listrado': { especie: 'gato', pelagem: 'listrado', cor: COR.oficio },
  'gato-malhado': { especie: 'gato', pelagem: 'malhado', cor: COR.vinculos },
  'gato-liso': { especie: 'gato', pelagem: 'liso', cor: COR.prosperidade },
};
const NOMES_BICHOS: Escolha[] = [
  { id: 'vaca-malhada', nome: 'Vaca malhada' },
  { id: 'vaca-caramelo', nome: 'Vaca caramelo' },
  { id: 'gato-listrado', nome: 'Gato listrado' },
  { id: 'gato-malhado', nome: 'Gato tricolor' },
  { id: 'gato-liso', nome: 'Gato liso' },
];

function roupaBicho(f: Ficha, ctx: string): Partial<M.Look> {
  const pe = f.especie === 'vaca' ? 'casco' : 'pata';
  const R: Record<string, Partial<M.Look>> = {
    esporte: { cima: 'regata', corCima: f.cor, corCima2: COR.branco, baixo: 'short', corBaixo: COR.marinho, pes: pe },
    rua: { cima: 'camiseta', corCima: f.cor, corCima2: COR.branco, baixo: 'jeans', corBaixo: COR.jeans, pes: 'tenis', corPes: COR.branco },
    casa: { cima: 'moletom', corCima: f.cor, corCima2: COR.branco, baixo: 'calca', corBaixo: COR.cinza, pes: pe },
    trabalho: { cima: 'camisa', corCima: COR.branco, corCima2: f.cor, baixo: 'calca', corBaixo: COR.grafite, pes: 'sapato', corPes: COR.couro },
  };
  return R[ctx] ?? R.esporte;
}

const lookDe = (id: string, ctx: string): M.Look => {
  const b = BICHOS[id];
  const l = b ? M.lookDeBicho(b.especie, b.pelagem, roupaBicho(b, ctx)) : M.lookDoElenco(id, ctx as never);
  return { ...l, acab: 'polido', orbita: true };
};

const BASE_COMIDA = {
  corpo: M.CORPOS.medio,
  olhos: '#3b2416',
  cabelo: 'curto',
  corCabelo: '#3b2416',
  expr: 'ok',
  cima: 'camiseta',
  corCima: '#7B5CFF',
  baixo: 'jeans',
  corBaixo: COR.jeans,
  pes: 'tenis',
  corPes: COR.branco,
  cabeca: 'nada',
  oculos: 'nada',
  brinco: 'nada',
  colar: 'nada',
  costas: 'nada',
  pulso: 'nada',
};
const COMIDAS: Record<string, Comida.Look> = {
  abacate: { ...BASE_COMIDA, especie: 'abacate', corte: 'metade', pele: '#5a8a2c' } as Comida.Look,
  'abacate-inteiro': { ...BASE_COMIDA, especie: 'abacate', corte: 'inteiro', pele: '#5a8a2c' } as Comida.Look,
  brocolis: { ...BASE_COMIDA, especie: 'brocolis', pele: '#6f9a3c' } as Comida.Look,
};

const CABECA: Ajuste = {
  id: 'cabeca',
  nome: 'Cabeça',
  padrao: '_',
  opcoes: [
    { id: '_', nome: 'A do corpo' },
    ...ELENCO.map((p) => ({ id: p.id, nome: p.nome })),
    ...NOMES_BICHOS,
    { id: 'abacate', nome: 'Abacate' },
    { id: 'abacate-inteiro', nome: 'Abacate inteiro' },
    { id: 'brocolis', nome: 'Brócolis' },
  ],
};
const TAMANHO: Ajuste = {
  id: 'tamanho',
  nome: 'Tamanho da cabeça',
  padrao: '3.45',
  opcoes: [
    { id: '4.0', nome: 'Normal' },
    { id: '3.45', nome: 'Grande' },
    { id: '3.1', nome: 'Planeta' },
  ],
};
// 25/11 (o André): os satélites soltos, sem o rastro de pontinhos, ficam mais harmônicos; o rastro vira opção
const ENFEITE: Ajuste = {
  id: 'enfeite',
  nome: 'Órbita',
  padrao: 'orbita',
  opcoes: [
    { id: 'nada', nome: 'Só flutua' },
    { id: 'orbita', nome: 'Satélites' },
    { id: 'orbita-rastro', nome: 'Satélites e anel' },
    { id: 'anel', nome: 'Anel' },
    { id: 'lua', nome: 'Anel e lua' },
  ],
};
const SATELITES: Ajuste = {
  id: 'satelites',
  nome: 'Satélites desbloqueados',
  padrao: '3',
  opcoes: ['0', '1', '2', '3', '4', '5', '6'].map((n) => ({ id: n, nome: n })),
};

// ---- corpo novo (24/11): na linha da cabeça, com peças trocáveis. 25/11: Peças com membros flutuando
// é o modelo definido (o André: "braço e perna flutuante tá batido"); Humano e Seixo ficam como opção.
const CORPO: Ajuste = {
  id: 'corpo',
  nome: 'Corpo',
  padrao: 'pecas',
  opcoes: [
    { id: 'humano', nome: 'Humano' },
    { id: 'seixo', nome: 'Seixo' },
    { id: 'pecas', nome: 'Peças' },
  ],
};
const MEMBROS: Ajuste = {
  id: 'membros',
  nome: 'Braços e pernas',
  padrao: 'soltos',
  opcoes: [
    { id: 'soltos', nome: 'Flutuando' },
    { id: 'unidos', nome: 'Presos' },
  ],
};
const TRONCO: Ajuste = { id: 'tronco', nome: 'Tronco', padrao: 'padrao', opcoes: [{ id: 'padrao', nome: 'Padrão' }, { id: 'forte', nome: 'Forte' }] };
const TORSO: Ajuste = {
  id: 'torso',
  nome: 'Tronco em',
  padrao: 'inteiro',
  opcoes: [
    { id: 'inteiro', nome: 'Uma peça' },
    { id: 'dividido', nome: 'Peito e quadril' },
  ],
};

// ---- acessórios (25/11). '_' = o que a pessoa do elenco já usa
const DO_ELENCO = { id: '_', nome: 'Do elenco' };
const NADA = { id: 'nada', nome: 'Nada' };
const CHAPEU: Ajuste = {
  id: 'chapeu',
  nome: 'Na cabeça',
  padrao: '_',
  opcoes: [DO_ELENCO, NADA, { id: 'bone', nome: 'Boné' }, { id: 'gorro', nome: 'Gorro' }, { id: 'chapeu', nome: 'Chapéu' }, { id: 'faixa', nome: 'Faixa' }, { id: 'fone', nome: 'Fone' }],
};
const OCULOS: Ajuste = {
  id: 'oculos',
  nome: 'Óculos',
  padrao: '_',
  opcoes: [DO_ELENCO, NADA, { id: 'redondo', nome: 'Redondo' }, { id: 'quadrado', nome: 'Quadrado' }, { id: 'sol', nome: 'De sol' }],
};
const PESCOCO: Ajuste = {
  id: 'pescoco',
  nome: 'No pescoço',
  padrao: '_',
  opcoes: [DO_ELENCO, NADA, { id: 'corrente', nome: 'Corrente' }, { id: 'perolas', nome: 'Pérolas' }, { id: 'medalha', nome: 'Medalha' }, { id: 'fone', nome: 'Fone' }],
};
const COSTAS: Ajuste = {
  id: 'costas',
  nome: 'Nas costas',
  padrao: '_',
  opcoes: [DO_ELENCO, NADA, { id: 'mochila', nome: 'Mochila' }, { id: 'bolsa', nome: 'Bolsa transversal' }],
};
const PULSO: Ajuste = {
  id: 'pulso',
  nome: 'No pulso',
  padrao: '_',
  opcoes: [DO_ELENCO, NADA, { id: 'relogio', nome: 'Relógio' }, { id: 'smartwatch', nome: 'Smartwatch' }, { id: 'pulseira', nome: 'Pulseira' }],
};
const QUADRIL: Ajuste = {
  id: 'quadril',
  nome: 'Na cintura',
  padrao: '_',
  opcoes: [DO_ELENCO, NADA, { id: 'cinto', nome: 'Cinto' }, { id: 'pochete', nome: 'Pochete' }, { id: 'blusa', nome: 'Blusa amarrada' }, { id: 'chaveiro', nome: 'Chaveiro' }],
};
/** os acessórios escolhidos no painel por cima do look ('_' = mantém o do elenco) */
export function comAcessorios(l: M.Look, aj: Record<string, string>): M.Look {
  const o: M.Look = { ...l };
  const usa = (k: string) => aj[k] && aj[k] !== '_';
  if (usa('chapeu')) o.cabeca = aj.chapeu;
  if (usa('oculos')) o.oculos = aj.oculos;
  if (usa('pescoco')) o.colar = aj.pescoco;
  if (usa('costas')) o.costas = aj.costas;
  if (usa('pulso')) o.pulso = aj.pulso;
  if (usa('quadril')) o.quadril = aj.quadril;
  return o;
}
const OP_BRACO = [
  { id: 'padrao', nome: 'Padrão' },
  { id: 'forte', nome: 'Forte' },
  { id: 'robotico', nome: 'Robótico' },
];
const OP_PERNA = [
  { id: 'padrao', nome: 'Padrão' },
  { id: 'forte', nome: 'Forte' },
  { id: 'protese', nome: 'Prótese' },
  { id: 'robotica', nome: 'Robótica' },
];
const BRACO_D: Ajuste = { id: 'bracoD', nome: 'Braço direito', padrao: 'padrao', opcoes: OP_BRACO };
const BRACO_E: Ajuste = { id: 'bracoE', nome: 'Braço esquerdo', padrao: 'padrao', opcoes: OP_BRACO };
const PERNA_D: Ajuste = { id: 'pernaD', nome: 'Perna direita', padrao: 'padrao', opcoes: OP_PERNA };
const PERNA_E: Ajuste = { id: 'pernaE', nome: 'Perna esquerda', padrao: 'padrao', opcoes: OP_PERNA };
const PROTESE: Ajuste = {
  id: 'protese',
  nome: 'Tipo de prótese',
  padrao: 'auto',
  opcoes: [
    { id: 'auto', nome: 'Pela roupa' },
    { id: 'lamina', nome: 'Lâmina' },
    { id: 'haste', nome: 'Haste' },
  ],
};

/** o corpo escolhido no painel vira corpoNovo + peças do Look */
export function comCorpo(l: M.Look, aj: Record<string, string>): M.Look {
  const c = aj.corpo ?? 'pecas';
  if (c === 'humano') return l;
  return {
    ...l,
    corpoNovo: c,
    pecas: {
      membros: aj.membros ?? 'soltos',
      tronco: (aj.tronco ?? 'padrao') as M.Pecas['tronco'],
      torso: aj.torso === 'dividido' ? 'dividido' : 'inteiro',
      bracoD: (aj.bracoD ?? 'padrao') as M.Braco,
      bracoE: (aj.bracoE ?? 'padrao') as M.Braco,
      pernaD: (aj.pernaD ?? 'padrao') as M.Perna,
      pernaE: (aj.pernaE ?? 'padrao') as M.Perna,
      protese: aj.protese === 'lamina' || aj.protese === 'haste' ? aj.protese : undefined,
    },
  };
}

const CORES: Record<string, string> = { marina: '#7B5CFF', caio: '#FF8A3D', bia: '#2EC4B6', theo: '#4DD0FF', lucia: '#FF6B7A', rafa: '#FFC83D', celia: '#B07BFF', antonio: '#3DD68C', leo: '#3DD68C' };

export const variante: Variante = {
  id: 'orbita',
  grupo: 'Órbita',
  titulo: 'Cabeça em órbita',
  resumo: 'A redonda polida com a cabeça flutuando como um planeta. Troque a cabeça e o corpo à vontade.',
  personagens: [...ELENCO, ...NOMES_BICHOS.map((b) => ({ id: b.id, nome: b.nome }))],
  ajustes: [CORPO, MEMBROS, TORSO, TRONCO, BRACO_D, BRACO_E, PERNA_D, PERNA_E, PROTESE, CABECA, TAMANHO, ENFEITE, SATELITES, CONTEXTOS, CHAPEU, OCULOS, PESCOCO, COSTAS, PULSO, QUADRIL],
  acoes: [{ id: 'parado', nome: 'Flutuar' }, { id: 'orbitar', nome: 'Dar a volta' }, ...ACOES.filter((a) => a.id !== 'parado')],
  expressoes: EXPRESSOES,
  monta(p, aj) {
    const ctx = aj.contexto ?? 'esporte';
    const corpo = comAcessorios(comCorpo(lookDe(p, ctx), aj), aj);
    const idC = aj.cabeca && aj.cabeca !== '_' ? aj.cabeca : p;
    // o que é da cabeça (chapéu, óculos) vai na cabeça que flutua, seja de quem for
    const cabeca: CabecaCfg = COMIDAS[idC] ? { tipo: 'comida', look: COMIDAS[idC] } : { tipo: 'look', look: comAcessorios(lookDe(idC, ctx), aj) };
    return montaOrbita({
      corpo,
      cabeca,
      cabecas: Number(aj.tamanho ?? 3.45),
      enfeite: aj.enfeite ?? 'orbita',
      satelites: Number(aj.satelites ?? 3),
      cor: CORES[p] ?? BICHOS[p]?.cor ?? '#7B5CFF',
    });
  },
};
