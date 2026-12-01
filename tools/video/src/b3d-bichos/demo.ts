// Frente "bichos" na demo: vaca e gato de pé no motor 3D desta cópia (pelagem, focinho com a boca, rabo).
// Os 5 bichos com um guarda-roupa por contexto (a cor de cada bicho aparece em toda roupa, como no
// elenco) e o que vai na cabeça (chapéu e óculos sobem pros olhos do bicho, ver chapeuDoBicho).
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Look } from './motor/tipos';
import { EXPRESSOES, type Ajuste, type Variante } from '../b3d-demo/contrato';
import { CONTEXTOS, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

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
  jeansClaro: '#6F8FD6',
  bege: '#E9D8B8',
  cinza: '#9AA0C4',
  couro: '#3A2A22',
};

type Especie = 'vaca' | 'gato';
type Ficha = { especie: Especie; pelagem: string; cor: string; roupa?: Partial<Record<string, Partial<Look>>> };

/** os 5 bichos: a pelagem da cópia + a cor "dele" (puxa as roupas, como a cor de cada pessoa do elenco) */
const BICHOS: Record<string, Ficha> = {
  'vaca-malhada': { especie: 'vaca', pelagem: 'malhada', cor: COR.saude, roupa: { trabalho: { cima: 'blazer', corCima: COR.marinho, corCima2: COR.branco } } },
  'vaca-caramelo': { especie: 'vaca', pelagem: 'caramelo', cor: COR.mente },
  'gato-listrado': { especie: 'gato', pelagem: 'listrado', cor: COR.oficio },
  'gato-malhado': { especie: 'gato', pelagem: 'malhado', cor: COR.vinculos, roupa: { rua: { cima: 'vestido', corCima: COR.vinculos, corCima2: COR.branco, baixo: 'saia', corBaixo: COR.vinculos } } },
  'gato-liso': { especie: 'gato', pelagem: 'liso', cor: COR.prosperidade, roupa: { rua: { cima: 'jaqueta', corCima: COR.prosperidade, baixo: 'calca', corBaixo: COR.grafite } } },
};

/** o contexto vira roupa; esporte e casa ficam descalços (casco / pata), que é onde o bicho aparece */
function roupaDe(f: Ficha, contexto: string): Partial<Look> {
  const descalco = f.especie === 'vaca' ? 'casco' : 'pata';
  const base: Record<string, Partial<Look>> = {
    esporte: { cima: 'regata', corCima: f.cor, corCima2: COR.branco, baixo: 'short', corBaixo: COR.marinho, pes: descalco },
    rua: { cima: 'camiseta', corCima: f.cor, corCima2: COR.branco, baixo: 'jeans', corBaixo: COR.jeans, pes: 'tenis', corPes: COR.branco },
    casa: { cima: 'moletom', corCima: f.cor, corCima2: COR.branco, baixo: 'calca', corBaixo: COR.cinza, pes: descalco },
    trabalho: { cima: 'camisa', corCima: COR.branco, corCima2: f.cor, baixo: 'calca', corBaixo: COR.grafite, pes: 'sapato', corPes: COR.couro },
  };
  const r = base[contexto] ?? base.esporte;
  return { ...r, ...(f.roupa?.[contexto] ?? {}) };
}

/** o que vai na cabeça: no bicho o chapéu sobe e encolhe; orelha e chifre furam a copa */
const CABECA: Ajuste = {
  id: 'cabeca',
  nome: 'Cabeça',
  padrao: 'nada',
  opcoes: [
    { id: 'nada', nome: 'Nada' },
    { id: 'bone', nome: 'Boné' },
    { id: 'gorro', nome: 'Gorro' },
    { id: 'chapeu', nome: 'Chapéu' },
    { id: 'oculos', nome: 'Óculos' },
  ],
};

function lookDe(id: string, contexto: string, cabeca: string): Look {
  const f = BICHOS[id] ?? BICHOS['vaca-malhada'];
  const extra: Partial<Look> = { ...roupaDe(f, contexto) };
  if (cabeca === 'oculos') extra.oculos = 'redondo';
  else if (cabeca === 'bone' || cabeca === 'gorro' || cabeca === 'chapeu') {
    extra.cabeca = cabeca;
    // boné e gorro na cor do bicho (como o elenco); o chapéu de aba em palha
    extra.corChapeu = cabeca === 'chapeu' ? COR.bege : f.cor;
  }
  return M.lookDeBicho(f.especie, f.pelagem, extra);
}

export const variante: Variante = {
  id: 'bichos',
  grupo: 'Personagens',
  titulo: 'Vaca e gato',
  resumo: 'Vaca e gato no mesmo boneco: mesmo esqueleto, poses, roupas e objetos, com pelagem, focinho e rabo.',
  personagens: [
    { id: 'vaca-malhada', nome: 'Vaca malhada' },
    { id: 'vaca-caramelo', nome: 'Vaca caramelo' },
    { id: 'gato-listrado', nome: 'Gato listrado' },
    { id: 'gato-malhado', nome: 'Gato tricolor', detalhe: 'malhado' },
    { id: 'gato-liso', nome: 'Gato liso' },
  ],
  ajustes: [CONTEXTOS, CABECA],
  // as 7 do elenco funcionam no focinho, mas "determinado" e "focado" saem iguais: fica a lista padrão
  expressoes: EXPRESSOES,
  monta(p, aj) {
    const look = lookDe(p, aj.contexto ?? 'esporte', aj.cabeca ?? 'nada');
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, look);
  },
};
