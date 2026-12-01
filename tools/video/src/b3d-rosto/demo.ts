// Frente "rosto montável" na demo interativa: as 12 pessoas da folha-12-rostos e cada peça do rosto
// num ajuste próprio. "Do personagem" (id "_") = a peça da própria pessoa; qualquer outra opção troca
// SÓ aquela peça (com as réguas zeradas) e o resto do rosto fica como está.
import * as M from './motor';
import { CONTORNO } from './motor/kit';
import type { Look, RostoMontado } from './motor';
import type { Ajuste, Escolha, Personagem, Variante } from '../b3d-demo/contrato';
import { montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

// ------------------------------------------------------------------ as 12 pessoas
// Espelho de DOZE em FolhasRosto.tsx (lá elas vivem num .tsx com React; aqui o visor é three puro).

const COR = { saude: '#FF6B7A', corpo: '#FF8A3D', mente: '#B07BFF', prosperidade: '#FFC83D', vinculos: '#4DD0FF', oficio: '#2EC4B6', marinho: '#283272', jeans: '#3E5BA8', branco: '#F4F5FF', grafite: '#2B3050', cinza: '#9AA0C4', violeta: '#7B5CFF' };
const BASE: Look = {
  corpo: M.CORPOS.medio,
  pele: '#c98c63',
  olhos: '#3b2416',
  cabelo: 'curto',
  corCabelo: '#3b2416',
  expr: 'ok',
  cima: 'camiseta',
  corCima: COR.violeta,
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
const FEM = { ...M.CORPOS.medio, busto: 0.36, quadril: 0.66, ombro: 0.38 };
type Pessoa = { id: string; nome: string; look: Look };
const P = (id: string, nome: string, l: Partial<Look>, r: RostoMontado): Pessoa => ({ id, nome, look: { ...BASE, cima: 'camiseta', ...l, corCima2: l.corCima2 ?? l.corCima, rosto: r } as Look });

const DOZE: Pessoa[] = [
  P('ana', 'Ana', { pele: '#f6d3b8', cabelo: 'longo', corCabelo: '#b4532a', olhos: '#3f7a4a', corCima: COR.saude, corpo: FEM }, { forma: 'oval', olho: { tipo: 'amendoa' }, sobr: { tipo: 'arco' }, nariz: { tipo: 'pontudo', tam: -0.3 }, boca: { tipo: 'labios' }, sardas: 0.8 }),
  P('bruno', 'Bruno', { pele: '#7a4a2c', cabelo: 'fade', corCabelo: '#1d1310', olhos: '#2a1810', corCima: COR.marinho, barba: 'cheia' }, { forma: 'quadrada', olho: { tipo: 'redondo', tam: -0.3 }, sobr: { tipo: 'grossa' }, nariz: { tipo: 'largo' }, boca: { tipo: 'reta' } }),
  P('carla', 'Carla', { pele: '#c98c63', cabelo: 'chanel', corCabelo: '#2a1a12', olhos: '#3b2416', corCima: COR.mente, corpo: FEM, brinco: 'ponto' }, { forma: 'coracao', olho: { tipo: 'cilios' }, sobr: { tipo: 'fina' }, nariz: { tipo: 'botao' }, boca: { tipo: 'sorriso' }, oculos: { tipo: 'gatinho' } }),
  P('davi', 'Davi', { pele: '#e8b48f', cabelo: 'cacheado', corCabelo: '#5a3420', olhos: '#3b2416', corCima: COR.prosperidade }, { forma: 'larga', olho: { tipo: 'botao', dist: 0.3 }, sobr: { tipo: 'curta' }, nariz: { tipo: 'bolinha' }, boca: { tipo: 'onda' }, bochecha: 0.5 }),
  P('elisa', 'Elisa', { pele: '#a86a45', cabelo: 'black', corCabelo: '#1d1310', olhos: '#2a1810', corCima: COR.vinculos, corpo: FEM, brinco: 'argola' }, { forma: 'bochechuda', olho: { tipo: 'sorridente' }, sobr: { tipo: 'arco' }, nariz: { tipo: 'arrebitado' }, boca: { tipo: 'dentinho' }, bochecha: 0.55 }),
  P('fabio', 'Fábio', { pele: '#f0c8a8', cabelo: 'ondulado', corCabelo: '#8a7a6a', olhos: '#4a6a8a', cima: 'camisa', corCima: COR.grafite, barba: 'bigode' }, { forma: 'comprida', olho: { tipo: 'sonolento' }, sobr: { tipo: 'reta', rot: -0.3 }, nariz: { tipo: 'comprido' }, boca: { tipo: 'travessa' }, rugas: 0.5, oculos: { tipo: 'quadrado' } }),
  P('gabi', 'Gabi', { pele: '#5e3824', cabelo: 'trancas', corCabelo: '#2a1a14', olhos: '#2a1810', corCima: COR.corpo, corpo: FEM, brinco: 'argola' }, { forma: 'oval', olho: { tipo: 'delineado' }, sobr: { tipo: 'angulada' }, nariz: { tipo: 'traco' }, boca: { tipo: 'labios' } }),
  P('hugo', 'Hugo', { pele: '#c98c63', cabelo: 'curto', corCabelo: '#3b2416', olhos: '#3b2416', corCima: COR.oficio, barba: 'cavanhaque' }, { forma: 'quadrada', olho: { tipo: 'quadradinho' }, sobr: { tipo: 'cheia' }, nariz: { tipo: 'largo' }, boca: { tipo: 'larga' } }),
  P('iris', 'Íris', { pele: '#f6d3b8', cabelo: 'rabo', corCabelo: '#d9b26a', olhos: '#2d5d9b', corCima: COR.saude, corpo: FEM }, { forma: 'coracao', olho: { tipo: 'grande' }, sobr: { tipo: 'arco' }, nariz: { tipo: 'pontinhos' }, boca: { tipo: 'pequena' }, pinta: 'boca', oculos: { tipo: 'redondo' } }),
  P('joao', 'Seu João', { pele: '#e8b48f', cabelo: 'calvo', corCabelo: '#d6d6de', olhos: '#4a6a8a', cima: 'camisa', corCima: COR.cinza, barba: 'bigode' }, { forma: 'larga', olho: { tipo: 'redondo', tam: -0.4 }, sobr: { tipo: 'cheia' }, nariz: { tipo: 'botao', tam: 0.6 }, boca: { tipo: 'reta' }, rugas: 1, oculos: { tipo: 'meioaro' } }),
  P('katia', 'Kátia', { pele: '#7a4a2c', cabelo: 'coque', corCabelo: '#2a1a12', olhos: '#3b2416', corCima: COR.violeta, corpo: FEM }, { forma: 'redonda', olho: { tipo: 'cilios', tam: -0.2 }, sobr: { tipo: 'curta' }, nariz: { tipo: 'bolinha' }, boca: { tipo: 'sorriso' }, sardas: 0.6, oculos: { tipo: 'grandao' } }),
  P('lia', 'Lia', { pele: '#a86a45', cabelo: 'longo', corCabelo: '#2a1a14', olhos: '#3b2416', corCima: COR.oficio, corpo: FEM }, { forma: 'oval', olho: { tipo: 'pontinho', tam: 0.7, dist: 0.2 }, sobr: { tipo: 'reta', tam: -0.3 }, nariz: { tipo: 'traco' }, boca: { tipo: 'pequena', tam: 0.3 }, bochecha: 0.6 }),
];

const receita = (r: RostoMontado) =>
  [M.FORMAS[r.forma ?? 'redonda']?.nome, M.OLHOS[r.olho?.tipo ?? 'grande']?.nome, M.SOBRANCELHAS[r.sobr?.tipo ?? 'reta']?.nome, M.NARIZES[r.nariz?.tipo ?? 'botao']?.nome, M.BOCAS[r.boca?.tipo ?? 'sorriso']?.nome].join(' · ');

const PERSONAGENS: Personagem[] = DOZE.map((p) => ({ id: p.id, nome: p.nome, detalhe: receita(p.look.rosto ?? {}) }));

// ------------------------------------------------------------------ ajustes

const DO_PERSONAGEM: Escolha = { id: '_', nome: 'Do personagem' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const daBiblioteca = (lib: Record<string, { nome: string }>): Escolha[] => Object.entries(lib).map(([id, d]) => ({ id, nome: cap(d.nome) }));
const ajuste = (id: string, nome: string, opcoes: Escolha[], padrao = '_'): Ajuste => ({ id, nome, opcoes, padrao });

/** extras: a opção escolhida entra SOZINHA (os extras da pessoa saem), pra cada um ler limpo */
const EXTRAS: Record<string, { nome: string; r?: Partial<RostoMontado>; barba?: Look['barba'] }> = {
  nenhum: { nome: 'Nenhum' },
  sardas: { nome: 'Sardas', r: { sardas: 0.8 } },
  pinta: { nome: 'Pinta', r: { pinta: 'boca' } },
  bochecha: { nome: 'Bochecha', r: { bochecha: 0.7 } },
  rugas: { nome: 'Ruguinhas', r: { rugas: 0.9 } },
  rala: { nome: 'Barba rala', barba: 'rala' },
  cheia: { nome: 'Barba cheia', barba: 'cheia' },
  bigode: { nome: 'Bigode', barba: 'bigode' },
  cavanhaque: { nome: 'Cavanhaque', barba: 'cavanhaque' },
};
const SEM_EXTRAS: Partial<RostoMontado> = { sardas: 0, pinta: 'nada', bochecha: 0.32, rugas: 0 };

const PELES: Record<string, { nome: string; cor: string }> = {
  p1: { nome: 'Muito clara', cor: '#f6d3b8' },
  p2: { nome: 'Clara', cor: '#e8b48f' },
  p3: { nome: 'Média', cor: '#c98c63' },
  p4: { nome: 'Morena', cor: '#a86a45' },
  p5: { nome: 'Escura', cor: '#7a4a2c' },
  p6: { nome: 'Muito escura', cor: '#5e3824' },
};

/** as cores de íris do mock do editor */
const IRIS: Record<string, { nome: string; cor: string }> = {
  castanhoEscuro: { nome: 'Castanho escuro', cor: '#3b2416' },
  castanho: { nome: 'Castanho', cor: '#5a3a22' },
  mel: { nome: 'Mel', cor: '#7a5230' },
  verde: { nome: 'Verde', cor: '#3f7a4a' },
  azul: { nome: 'Azul', cor: '#2d5d9b' },
  cinza: { nome: 'Cinza-azul', cor: '#4a6a8a' },
  violeta: { nome: 'Violeta', cor: '#6a4a8a' },
  ambar: { nome: 'Âmbar', cor: '#8a6a2a' },
};

const AJUSTES: Ajuste[] = [
  ajuste('cabeca', 'Cabeça', [DO_PERSONAGEM, ...daBiblioteca(M.FORMAS)]),
  ajuste('olho', 'Olhos', [DO_PERSONAGEM, ...daBiblioteca(M.OLHOS)]),
  ajuste('sobr', 'Sobrancelha', [DO_PERSONAGEM, ...daBiblioteca(M.SOBRANCELHAS)]),
  ajuste('nariz', 'Nariz', [DO_PERSONAGEM, ...daBiblioteca(M.NARIZES)]),
  ajuste('boca', 'Boca', [DO_PERSONAGEM, ...daBiblioteca(M.BOCAS)]),
  ajuste('oculos', 'Óculos', [DO_PERSONAGEM, { id: 'nada', nome: 'Sem óculos' }, ...daBiblioteca(M.OCULOS)]),
  ajuste('extra', 'Extras', [DO_PERSONAGEM, ...daBiblioteca(EXTRAS)]),
  ajuste('pele', 'Pele', [DO_PERSONAGEM, ...daBiblioteca(PELES)]),
  ajuste('corOlho', 'Cor do olho', [DO_PERSONAGEM, ...daBiblioteca(IRIS)]),
  // régua relativa: soma ao tamanho que o olho já tem (0 = como está)
  ajuste(
    'tamOlho',
    'Tamanho do olho',
    [
      { id: '-2', nome: '−2' },
      { id: '-1', nome: '−1' },
      { id: '0', nome: '0' },
      { id: '1', nome: '+1' },
      { id: '2', nome: '+2' },
    ],
    '0',
  ),
];

// ------------------------------------------------------------------ montagem

/** o look da pessoa com as peças escolhidas trocadas */
export function lookDe(personagem: string, aj: Record<string, string>): Look {
  const pessoa = DOZE.find((d) => d.id === personagem) ?? DOZE[0];
  const r: RostoMontado = { ...(pessoa.look.rosto ?? {}) };
  const look: Look = { ...pessoa.look, rosto: r };
  const escolha = (k: string) => (aj[k] && aj[k] !== '_' ? aj[k] : null);
  const forma = escolha('cabeca');
  if (forma) r.forma = forma;
  // trocar a peça zera as réguas dela (o "tam 0,7" do pontinho da Lia não vale pro olho grande)
  for (const k of ['olho', 'sobr', 'nariz', 'boca', 'oculos'] as const) {
    const id = escolha(k);
    if (id) r[k] = { tipo: id };
  }
  const ex = escolha('extra');
  if (ex && EXTRAS[ex]) {
    Object.assign(r, SEM_EXTRAS, EXTRAS[ex].r ?? {});
    look.barba = EXTRAS[ex].barba ?? 'nada';
  }
  const pele = escolha('pele');
  if (pele && PELES[pele]) look.pele = PELES[pele].cor;
  const iris = escolha('corOlho');
  if (iris && IRIS[iris]) look.olhos = IRIS[iris].cor;
  // régua relativa ao olho que está no rosto: ±1 anda metade do que falta até a ponta, ±2 vai até ela
  // (a régua do motor é −1..1; assim os 5 degraus ficam sempre diferentes, mesmo num olho já grande)
  const passo = Math.max(-2, Math.min(2, Number(aj.tamOlho ?? 0) || 0));
  if (passo) {
    const o = r.olho ?? { tipo: 'grande' };
    const t0 = Math.max(-1, Math.min(1, o.tam ?? 0));
    r.olho = { ...o, tam: passo > 0 ? t0 + ((1 - t0) * passo) / 2 : t0 + ((1 + t0) * passo) / 2 };
  }
  return look;
}

export const variante: Variante = {
  id: 'rosto',
  grupo: 'Rosto',
  titulo: 'Rosto montável',
  resumo: 'A mecânica do Mii: cada peça do rosto troca sozinha e o resto do rosto continua igual.',
  personagens: PERSONAGENS,
  ajustes: AJUSTES,
  expressoes: [
    { id: 'ok', nome: 'Neutro' },
    { id: 'feliz', nome: 'Feliz' },
    { id: 'triste', nome: 'Triste' },
    { id: 'surpreso', nome: 'Surpresa' },
    { id: 'piscar', nome: 'Piscar' },
    { id: 'bravo', nome: 'Bravo' },
  ],
  monta(p, aj) {
    return montaPadrao(M as unknown as MotorPadrao, CONTORNO, lookDe(p, aj));
  },
};
