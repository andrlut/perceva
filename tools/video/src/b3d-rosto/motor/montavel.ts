// ROSTO MONTÁVEL (frente "rosto", 18/11): a mecânica de montar o rosto peça por peça — formato de
// cabeça, olho, sobrancelha, nariz, boca, óculos e extras —, cada peça com réguas (tamanho, altura,
// distância e, pro olho e a sobrancelha, rotação). Visual nosso: toon de vinil, traço grosso, cor chapada.
//
// EXPRESSÃO POR PARÂMETRO: nenhuma combinação olho × boca é desenhada à mão. Cada olho é uma forma
// (borda de cima e de baixo, em função de u ∈ [−1, 1], u > 0 = canto de fora); a expressão aplica
// pálpebra de cima (fecha + inclina), pálpebra de baixo (sobe em arco = olho sorrindo), escala e íris
// — a região visível é calculada (forma ∩ pálpebras) e o delineado segue a borda dela. A boca é uma
// curva (cantos × meio) com abertura; a sobrancelha é uma linha central com espessura, altura,
// inclinação da ponta de dentro e arco. Qualquer peça + qualquer expressão = um rosto coerente.
//
// FORMATO DA CABEÇA: uma deformação suave do espaço da cabeça (radial, por direção), aplicada a TUDO o
// que é filho da cabeça — crânio, decalque do rosto, orelhas, nariz, cabelo, chapéu, óculos —, então
// nada atravessa: cabelo e chapéu acompanham a cabeça nova. A metade de cima (onde mora o cabelo) muda
// pouco; o que muda é bochecha, mandíbula e queixo.
import * as THREE from 'three';
import { HA, HB, HB_BAIXO, HC } from './corpo';
import { Kit, TAU, clamp, lerp, luma, mix, shade, smooth } from './kit';

// ================================================================ decalque (janela da textura)

/** ±80° em volta; de +60° a −76° de altura (desceu de −60°: queixo comprido e barba não cortam) */
export const PHI = (80 * Math.PI) / 180;
export const T0 = (30 * Math.PI) / 180,
  T1 = (166 * Math.PI) / 180;
export const TW = 1024,
  TH = Math.round((TW * (T1 - T0)) / (2 * PHI));
export const PX = TW / (2 * PHI);
export const cx = (yaw: number) => (yaw + PHI) * PX;
export const cy = (pitch: number) => (Math.PI / 2 - pitch - T0) * PX;

/** layout de base (rad, no elipsoide da cabeça) — as réguas mexem a partir daqui */
export const BASE = { olhoYaw: 0.4, olhoPitch: -0.06, sobrYaw: 0.42, sobrPitch: 0.205, narizPitch: -0.25, bocaPitch: -0.44 } as const;

// ================================================================ tipos

/** uma peça escolhida + as réguas (todas −1..1, 0 = padrão) */
export type Peca = { tipo: string; tam?: number; alt?: number; dist?: number; rot?: number; cor?: string };

export type RostoMontado = {
  /** formato da cabeça: id de FORMAS */
  forma?: string;
  olho?: Peca;
  sobr?: Peca;
  nariz?: Peca;
  boca?: Peca;
  oculos?: Peca;
  /** 0..1 */
  sardas?: number;
  pinta?: 'nada' | 'boca' | 'bochecha' | 'olho';
  /** 0..1 (rubor de base; a expressão soma por cima) */
  bochecha?: number;
  /** 0..1 — pé de galinha, bigode chinês e testa, leves */
  rugas?: number;
  /** cor da sobrancelha (sem ela, deriva do cabelo com contraste contra a pele) */
  corSobr?: string;
};

export type Rosto = Required<Omit<RostoMontado, 'corSobr'>> & { corSobr?: string };

const n1 = (x: number | undefined) => clamp(x ?? 0, -1, 1);

/** posições e escalas finais de cada peça, a partir das réguas */
export function layoutDe(R: Rosto) {
  const o = R.olho,
    s = R.sobr,
    n = R.nariz,
    b = R.boca,
    c = R.oculos;
  const olho = { yaw: BASE.olhoYaw * (1 + 0.22 * n1(o.dist)), pitch: BASE.olhoPitch + 0.085 * n1(o.alt), k: 1 + 0.3 * n1(o.tam), rot: 0.3 * n1(o.rot) };
  return {
    olho,
    sobr: { yaw: BASE.sobrYaw * (1 + 0.22 * n1(s.dist)), pitch: BASE.sobrPitch + 0.08 * n1(s.alt), k: 1 + 0.3 * n1(s.tam), rot: 0.38 * n1(s.rot) },
    nariz: { pitch: BASE.narizPitch + 0.075 * n1(n.alt), k: 1 + 0.38 * n1(n.tam), larg: 1 + 0.32 * n1(n.dist) },
    boca: { pitch: BASE.bocaPitch + 0.075 * n1(b.alt), k: 1 + 0.3 * n1(b.tam), larg: 1 + 0.3 * n1(b.dist) },
    // os óculos seguem o olho e têm réguas próprias por cima
    oculos: { yaw: olho.yaw * (1 + 0.16 * n1(c.dist)), pitch: olho.pitch + 0.06 * n1(c.alt), k: (1 + 0.24 * n1(c.tam)) * (0.65 + 0.35 * olho.k) },
  };
}
export type Layout = ReturnType<typeof layoutDe>;

// ================================================================ bibliotecas

const elip = (u: number) => Math.sqrt(Math.max(0, 1 - u * u));
const pot = (u: number, e: number) => Math.pow(Math.max(0, 1 - u * u), e);
const supE = (u: number, n: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), n)), 1 / n);

/**
 * OLHO = forma (borda de cima `top` ≤ 0 e de baixo `bot` ≥ 0, em unidades de h, u > 0 = canto de fora)
 * + como pinta (esclera branca com íris, ou chapado) + delineado + repouso das pálpebras.
 */
export type OlhoDef = {
  nome: string;
  w: number;
  h: number;
  top: (u: number) => number;
  bot: (u: number) => number;
  esclera: boolean;
  /** raio da íris em h; `asp` = largura/altura da íris */
  iris: number;
  asp: number;
  irisY: number;
  /** delineado: espessura em cima / embaixo (rad) */
  linhaT: number;
  linhaB: number;
  cilios: number;
  /** delineado com "asinha" pra fora */
  asa?: boolean;
  /** pálpebra de cima e de baixo em repouso (0..1) */
  palp: number;
  palpB: number;
  /** inclinação de fábrica (canto de fora pra cima), rad */
  inc: number;
  brilho: number;
};
const olhoBase = { esclera: true, iris: 0.8, asp: 0.78, irisY: 0.1, linhaT: 0.034, linhaB: 0.012, cilios: 0, palp: 0, palpB: 0, inc: 0, brilho: 1, top: (u: number) => -elip(u), bot: elip };
export const OLHOS: Record<string, OlhoDef> = {
  grande: { ...olhoBase, nome: 'grande', w: 0.17, h: 0.205, cilios: 1 },
  botao: { ...olhoBase, nome: 'botão', w: 0.092, h: 0.118, esclera: false, linhaT: 0, linhaB: 0, brilho: 1.25 },
  pontinho: { ...olhoBase, nome: 'pontinho', w: 0.06, h: 0.07, esclera: false, linhaT: 0, linhaB: 0, brilho: 0.9 },
  amendoa: { ...olhoBase, nome: 'amêndoa', w: 0.18, h: 0.135, top: (u) => -pot(u, 0.72) * (1 + 0.12 * u), bot: (u) => pot(u, 1.15) * 0.88, iris: 0.98, asp: 0.9, irisY: 0.05, linhaT: 0.038, linhaB: 0.01, cilios: 1, inc: 0.04 },
  redondo: { ...olhoBase, nome: 'redondo', w: 0.148, h: 0.152, iris: 0.6, asp: 0.95, irisY: 0.04, linhaT: 0.026, linhaB: 0.018 },
  sonolento: { ...olhoBase, nome: 'sonolento', w: 0.17, h: 0.18, iris: 0.82, asp: 0.8, palp: 0.36, linhaT: 0.038, linhaB: 0.01 },
  cilios: { ...olhoBase, nome: 'cílios', w: 0.152, h: 0.186, cilios: 3, linhaT: 0.032 },
  delineado: { ...olhoBase, nome: 'delineado', w: 0.178, h: 0.13, top: (u) => -pot(u, 0.66) * (1 + 0.1 * u), bot: (u) => pot(u, 1.25) * 0.82, iris: 1.0, asp: 0.9, irisY: 0.04, linhaT: 0.044, linhaB: 0.008, asa: true, inc: 0.13 },
  sorridente: { ...olhoBase, nome: 'sorridente', w: 0.162, h: 0.172, palpB: 0.3, cilios: 1 },
  quadradinho: { ...olhoBase, nome: 'quadradinho', w: 0.1, h: 0.122, top: (u) => -supE(u, 4), bot: (u) => supE(u, 4), esclera: false, linhaT: 0, linhaB: 0, brilho: 1.15 },
};

/** SOBRANCELHA = linha central (arco em cima) com espessura ao longo dela (u > 0 = ponta de fora) */
export type SobrDef = { nome: string; half: number; esp: (u: number) => number; arco: number; perfil?: (u: number) => number; pelos?: boolean };
export const SOBRANCELHAS: Record<string, SobrDef> = {
  reta: { nome: 'reta', half: 0.1, esp: (u) => 0.054 - 0.008 * u, arco: 0.022 },
  arco: { nome: 'arco', half: 0.106, esp: (u) => 0.037 - 0.013 * u, arco: 0.05 },
  grossa: { nome: 'grossa', half: 0.112, esp: (u) => 0.08 - 0.03 * u, arco: 0.02 },
  fina: { nome: 'fina', half: 0.1, esp: (u) => 0.021 - 0.004 * u, arco: 0.038 },
  curta: { nome: 'curta', half: 0.054, esp: (u) => 0.062 * (0.5 + 0.5 * elip(u * 0.92)), arco: 0.008 },
  angulada: { nome: 'angulada', half: 0.108, esp: (u) => 0.046 - 0.014 * u, arco: 0.055, perfil: (u) => (u < 0.3 ? Math.pow((u + 1) / 1.3, 1.25) : Math.pow((1 - u) / 0.7, 0.9)) },
  cheia: { nome: 'cheia', half: 0.114, esp: (u) => 0.074 - 0.02 * u, arco: 0.022, pelos: true },
};

/** NARIZ: geometria pequena (lê no 3/4) ou só textura (traço/pontinhos, lê no 2D) */
export type NarizDef = { nome: string; geo?: 'botao' | 'bolinha' | 'pontudo' | 'largo' | 'arrebitado' | 'comprido'; tex?: 'traco' | 'pontinhos' | 'narinas'; sombra?: boolean; ol?: boolean };
export const NARIZES: Record<string, NarizDef> = {
  botao: { nome: 'botão', geo: 'botao', sombra: true, ol: true },
  bolinha: { nome: 'bolinha', geo: 'bolinha', sombra: true, ol: true },
  pontudo: { nome: 'pontudo', geo: 'pontudo', sombra: true, ol: true },
  largo: { nome: 'largo', geo: 'largo', tex: 'narinas', sombra: true, ol: true },
  arrebitado: { nome: 'arrebitado', geo: 'arrebitado', tex: 'narinas', ol: true },
  comprido: { nome: 'comprido', geo: 'comprido', sombra: true, ol: true },
  traco: { nome: 'traço', tex: 'traco' },
  pontinhos: { nome: 'pontinhos', tex: 'pontinhos' },
};

/** BOCA em repouso: meia-largura, curva de base (+ sorri) e o jeito de desenhar */
export type BocaDef = { nome: string; w: number; curva: number; estilo: 'traco' | 'labios' | 'dente' | 'onda'; assim?: number; covinha?: boolean };
export const BOCAS: Record<string, BocaDef> = {
  sorriso: { nome: 'sorriso', w: 0.11, curva: 0.8, estilo: 'traco' },
  reta: { nome: 'reta', w: 0.085, curva: 0.05, estilo: 'traco' },
  pequena: { nome: 'pequena', w: 0.052, curva: 0.6, estilo: 'traco' },
  larga: { nome: 'larga', w: 0.15, curva: 0.55, estilo: 'traco', covinha: true },
  labios: { nome: 'lábios', w: 0.085, curva: 0.3, estilo: 'labios' },
  dentinho: { nome: 'dentinho', w: 0.092, curva: 0.6, estilo: 'dente' },
  onda: { nome: 'onda', w: 0.074, curva: 0.35, estilo: 'onda' },
  travessa: { nome: 'de lado', w: 0.088, curva: 0.3, estilo: 'traco', assim: 0.75 },
};

/** ÓCULOS: armação = contorno 2D (x pra fora, y pra cima, raio ~1) num tubo; cor e lente */
export type OculosDef = { nome: string; forma: 'redondo' | 'quadrado' | 'gatinho' | 'aviador' | 'meioaro' | 'oval'; rw: number; rh: number; esp: number; cor: string; metal?: boolean; lente?: string; ol?: boolean };
export const OCULOS: Record<string, OculosDef> = {
  redondo: { nome: 'redondo', forma: 'redondo', rw: 0.098, rh: 0.098, esp: 0.013, cor: '#c99a2e', metal: true },
  quadrado: { nome: 'quadrado', forma: 'quadrado', rw: 0.108, rh: 0.082, esp: 0.017, cor: '#2a2238', ol: true },
  gatinho: { nome: 'gatinho', forma: 'gatinho', rw: 0.11, rh: 0.08, esp: 0.017, cor: '#e0457b', ol: true },
  aviador: { nome: 'aviador', forma: 'aviador', rw: 0.104, rh: 0.096, esp: 0.011, cor: '#6f7491', metal: true },
  meioaro: { nome: 'meio-aro', forma: 'meioaro', rw: 0.106, rh: 0.078, esp: 0.009, cor: '#2a2238', metal: true },
  grandao: { nome: 'grandão', forma: 'redondo', rw: 0.126, rh: 0.12, esp: 0.02, cor: '#7b5cff', ol: true },
  oval: { nome: 'oval fino', forma: 'oval', rw: 0.092, rh: 0.062, esp: 0.01, cor: '#4a4e6e', metal: true },
  sol: { nome: 'de sol', forma: 'quadrado', rw: 0.112, rh: 0.09, esp: 0.017, cor: '#2a2238', lente: '#1d1733', ol: true },
};

/** contorno da lente: ponto (x pra fora, y pra cima) no ângulo t */
export function contornoLente(f: OculosDef['forma'], t: number): [number, number] {
  const c = Math.cos(t),
    s = Math.sin(t);
  const sp = (x: number, n: number) => Math.sign(x) * Math.pow(Math.abs(x), 2 / n);
  if (f === 'quadrado') return [sp(c, 4.5), sp(s, 4.5)];
  if (f === 'meioaro') return [sp(c, 3.2), sp(s, 3.2)];
  if (f === 'gatinho') {
    let x = sp(c, 3),
      y = sp(s, 3);
    if (x > 0 && y > 0) {
      y += 0.42 * x * y;
      x += 0.1 * x * y;
    }
    if (y < 0) x *= 0.9;
    return [x, y];
  }
  if (f === 'aviador') {
    const y = s > 0 ? 0.82 * Math.pow(s, 0.8) : 1.12 * s;
    const x = c - (s < 0 ? 0.2 * -s * (1 - c) * 0.5 : 0);
    return [x, y];
  }
  return [c, s];
}

/** FORMATO DA CABEÇA: parâmetros contínuos (as formas são pontos de partida) */
export type FormaParams = { largura: number; testa: number; bochecha: number; mandibula: number; queixoFino: number; queixo: number; quadrado: number; queixoFrente: number };
const F0: FormaParams = { largura: 0, testa: 0, bochecha: 0, mandibula: 0, queixoFino: 0, queixo: 0, quadrado: 0, queixoFrente: 0 };
export const FORMAS: Record<string, { nome: string; p: FormaParams }> = {
  redonda: { nome: 'redonda', p: F0 },
  oval: { nome: 'oval', p: { ...F0, largura: -0.08, bochecha: -0.05, mandibula: -0.08, queixoFino: 0.16, queixo: 0.36 } },
  quadrada: { nome: 'quadrada', p: { ...F0, largura: 0.03, mandibula: 0.12, queixo: 0.1, quadrado: 1 } },
  coracao: { nome: 'coração', p: { ...F0, testa: 0.07, bochecha: 0.09, mandibula: -0.3, queixoFino: 0.22, queixo: 0.2, queixoFrente: 0.03 } },
  larga: { nome: 'larga embaixo', p: { ...F0, testa: -0.08, bochecha: 0.16, mandibula: 0.3, quadrado: 0.35, queixo: 0.04 } },
  comprida: { nome: 'comprida', p: { ...F0, largura: -0.1, mandibula: -0.03, queixo: 0.5, quadrado: 0.35 } },
  bochechuda: { nome: 'bochechuda', p: { ...F0, largura: 0.04, bochecha: 0.26, mandibula: 0.06, queixo: -0.05 } },
};

export const ROSTO_PADRAO: Rosto = {
  forma: 'redonda',
  olho: { tipo: 'grande' },
  sobr: { tipo: 'reta' },
  nariz: { tipo: 'botao' },
  boca: { tipo: 'sorriso' },
  oculos: { tipo: 'nada' },
  sardas: 0,
  pinta: 'nada',
  bochecha: 0.32,
  rugas: 0,
};

/** completa o rosto de um Look (o `oculos` antigo do Look vale quando o rosto não diz) */
export function rostoCompleto(r: RostoMontado | undefined, oculosAntigo?: string): Rosto {
  const R: Rosto = { ...ROSTO_PADRAO, ...(r ?? {}) } as Rosto;
  for (const k of ['olho', 'sobr', 'nariz', 'boca', 'oculos'] as const) R[k] = { ...ROSTO_PADRAO[k], ...((r?.[k] as Peca | undefined) ?? {}) };
  if (!r?.oculos && oculosAntigo && oculosAntigo !== 'nada') R.oculos = { tipo: oculosAntigo };
  return R;
}

// ================================================================ expressões (parâmetros)

export type Expr = {
  /** pálpebra de cima: fecha (0..1) e inclina (+ = canto de dentro desce: bravo; − = sobe: triste) */
  palpCima: number;
  palpInc: number;
  /** pálpebra de baixo sobe em arco (olho que sorri) */
  palpBaixo: number;
  escala: number;
  iris: number;
  /** olho fechado por lado: [esquerdo dele, direito dele] */
  fecha: [number, number];
  /** olho fechado em ∩ (feliz/piscadinha) em vez de ∪ (piscar à toa) */
  fechadoFeliz: boolean;
  sobrY: number;
  sobrInc: number;
  sobrArco: number;
  sobrLado: [number, number];
  /** null = a curva da própria boca */
  bocaCurva: number | null;
  bocaAbre: number;
  bocaLarg: number;
  bocaAssim: number;
  bocaO: boolean;
  dentes: boolean;
  lingua: boolean;
  blush: number;
  olheira: number;
};
const E0: Expr = { palpCima: 0, palpInc: 0, palpBaixo: 0, escala: 1, iris: 1, fecha: [0, 0], fechadoFeliz: false, sobrY: 0, sobrInc: 0, sobrArco: 0, sobrLado: [0, 0], bocaCurva: null, bocaAbre: 0, bocaLarg: 1, bocaAssim: 0, bocaO: false, dentes: false, lingua: false, blush: 0, olheira: 0 };

export const EXPRS: Record<string, Partial<Expr>> = {
  ok: {},
  feliz: { palpBaixo: 0.3, sobrY: 0.025, sobrArco: 0.012, bocaCurva: 1, bocaAbre: 0.66, bocaLarg: 1.3, dentes: true, lingua: true, blush: 0.2 },
  triste: { palpCima: 0.14, palpInc: -0.5, sobrY: 0.018, sobrInc: -0.085, sobrArco: -0.01, bocaCurva: -0.8, bocaLarg: 0.85, blush: -0.12 },
  surpreso: { escala: 1.12, iris: 0.72, sobrY: 0.07, sobrArco: 0.022, bocaCurva: 0, bocaAbre: 0.8, bocaLarg: 0.6, bocaO: true },
  piscar: { fecha: [0, 1], fechadoFeliz: true, palpBaixo: 0.12, sobrLado: [0.018, -0.028], bocaCurva: 0.9, bocaAssim: 0.4, blush: 0.12 },
  bravo: { palpCima: 0.24, palpInc: 0.6, sobrY: -0.035, sobrInc: 0.095, sobrArco: -0.025, bocaCurva: -0.6, bocaLarg: 0.95 },
  // as do motor antigo (vídeos publicados continuam valendo)
  determinado: { palpCima: 0.1, sobrY: -0.03, sobrArco: -0.02, sobrInc: 0.008, bocaCurva: 0.15 },
  focado: { palpCima: 0.24, sobrY: -0.05, sobrArco: -0.02, sobrInc: 0.008, bocaCurva: 0.12, bocaLarg: 0.8 },
  cansado: { palpCima: 0.48, sobrInc: -0.05, sobrY: -0.03, bocaCurva: -0.12, olheira: 1, blush: -0.16 },
  serio: { palpCima: 0.12, sobrY: -0.06, sobrArco: -0.025, bocaCurva: 0, bocaLarg: 1.1 },
};
export const EXPRESSOES = Object.keys(EXPRS);
export function normExpr(e?: string | null): string {
  if (!e || e === 'sorriso' || e === 'neutro') return 'ok';
  const al: Record<string, string> = { 'sério': 'serio', surpresa: 'surpreso', piscadinha: 'piscar', raiva: 'bravo' };
  const k = al[e] ?? e;
  return EXPRS[k] ? k : 'ok';
}
export const exprDe = (e?: string | null): Expr => ({ ...E0, ...EXPRS[normExpr(e)] });

// ================================================================ pintura do rosto

export type Pinta = { pele: string; olhos: string; corCabelo: string; barba?: string };
const TINTA = '#2a1a2e';

/** tinta da boca e da sobrancelha que LÊ no tom de pele (pele escura: boca clara; pele clara: vinho) */
export function tintas(P: Pinta, corSobr?: string) {
  const lp = luma(P.pele);
  const escura = lp < 0.42,
    media = lp < 0.6;
  const boca = escura ? '#ffa0b4' : media ? '#5c1630' : '#8a2848';
  const bocaInt = escura ? '#3d0c1a' : '#5e1a30';
  const labio = escura ? '#ffb3c2' : media ? '#c45a74' : '#e0788e';
  const lc = luma(P.corCabelo);
  let sobr = lc > 0.6 ? shade(P.corCabelo, -0.32) : shade(P.corCabelo, -0.05);
  if (escura) sobr = '#120a0e';
  else if (Math.abs(luma(sobr) - lp) < 0.25) sobr = shade(sobr, -0.2);
  if (corSobr) sobr = corSobr;
  return { boca, bocaInt, labio, sobr, escura };
}

/** pseudo-aleatório determinístico */
const hash = (i: number, k: number) => {
  const h = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return h - Math.floor(h);
};

function poli(g: CanvasRenderingContext2D, pts: [number, number][]) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
}

/**
 * Um olho no canvas, centrado em (ex, ey), lado s (+1 = esquerdo dele). Tudo no referencial local
 * do olho: +x = pra fora (espelhado por lado), +y = pra baixo.
 */
function pintaOlho(g: CanvasRenderingContext2D, D: OlhoDef, ex: number, ey: number, s: number, k: number, rot: number, E: Expr, lado: 0 | 1, piscando: boolean, iris: string) {
  const w = D.w * k * E.escala * PX,
    h = D.h * k * E.escala * PX;
  const kk = Math.sqrt(k);
  g.save();
  g.translate(ex, ey);
  g.scale(s, 1);
  g.rotate(-(D.inc + rot));
  const fecha = Math.max(E.fecha[lado], piscando ? 1 : 0);
  const lt = clamp(D.palp + E.palpCima, 0, 0.96);
  const lb = clamp(D.palpB + E.palpBaixo, 0, 0.9);
  const inc = E.palpInc;
  const lidT = (u: number) => (-1 + 2 * lt) * h + inc * h * 0.72 * -u + (lt > 0.02 ? 0.1 * h * u * u : 0);
  const lidB = (u: number) => (1 - 2 * lb) * h + (lb > 0 ? lb * h * 1.5 * u * u : 0);
  const yT = (u: number) => Math.max(D.top(u) * h, lidT(u));
  const yB = (u: number) => Math.min(D.bot(u) * h, lidB(u));
  // amostra a região visível (forma ∩ pálpebras) e fica com o maior trecho contínuo
  const N = 72;
  let best: number[] = [],
    cur: number[] = [];
  let maxGap = 0;
  for (let i = 0; i <= N; i++) {
    const u = -1 + (2 * i) / N;
    const gap = yB(u) - yT(u);
    if (gap > 0.6) {
      cur.push(u);
      maxGap = Math.max(maxGap, gap);
    } else {
      if (cur.length > best.length) best = cur;
      cur = [];
    }
  }
  if (cur.length > best.length) best = cur;
  const ink = TINTA;
  if (fecha > 0.5 || maxGap < 0.14 * h || best.length < 3) {
    // olho fechado: ∩ (feliz, piscadinha) ou ∪ (piscar)
    const feliz = E.fechadoFeliz || lb > 0.2;
    const y0 = feliz ? 0.22 * h : 0.12 * h;
    g.strokeStyle = ink;
    g.lineCap = 'round';
    g.lineWidth = Math.max(D.linhaT, 0.03) * PX * kk;
    g.beginPath();
    g.moveTo(-0.95 * w, y0 + (feliz ? 0.28 * h : -0.12 * h));
    g.quadraticCurveTo(0, y0 + (feliz ? -0.62 * h : 0.42 * h), 0.95 * w, y0 + (feliz ? 0.28 * h : -0.12 * h));
    g.stroke();
    if (D.cilios > 0 && !feliz) {
      g.lineWidth = 0.022 * PX * kk;
      g.beginPath();
      g.moveTo(0.9 * w, y0 - 0.08 * h);
      g.lineTo(1.12 * w, y0 + 0.1 * h);
      g.stroke();
    }
    g.restore();
    return;
  }
  // refina as pontas do trecho (onde as bordas se cruzam)
  const passo = 2 / N;
  const acha = (uIn: number, uOut: number) => {
    let a = uIn,
      b = uOut;
    for (let it = 0; it < 12; it++) {
      const m = (a + b) / 2;
      if (yB(m) - yT(m) > 0) a = m;
      else b = m;
    }
    return a;
  };
  const u0 = best[0] - passo >= -1 ? acha(best[0], best[0] - passo) : best[0];
  const u1 = best[best.length - 1] + passo <= 1 ? acha(best[best.length - 1], best[best.length - 1] + passo) : best[best.length - 1];
  const us = [u0, ...best, u1];
  const cima: [number, number][] = us.map((u) => [u * w, yT(u)]);
  const baixo: [number, number][] = us.map((u) => [u * w, yB(u)]);
  const regiao = () => poli(g, [...cima, ...[...baixo].reverse()]);
  // conteúdo
  g.save();
  regiao();
  g.closePath();
  g.clip();
  if (D.esclera) {
    g.fillStyle = '#ffffff';
    g.fillRect(-w * 1.3, -h * 1.3, w * 2.6, h * 2.6);
    const ih = D.iris * h * E.iris,
      iw = ih * D.asp;
    const ix = -0.06 * w,
      iy = D.irisY * h;
    const gr = g.createLinearGradient(0, iy - ih, 0, iy + ih);
    gr.addColorStop(0, shade(iris, -0.1));
    gr.addColorStop(1, shade(iris, 0.18));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(ix, iy, iw, ih, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#140d18';
    g.beginPath();
    g.ellipse(ix, iy + ih * 0.05, iw * 0.5, ih * 0.52, 0, 0, TAU);
    g.fill();
    // brilhos: sempre do mesmo lado da tela (a luz não espelha)
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix - s * iw * 0.36, iy - ih * 0.38, iw * 0.32 * D.brilho, ih * 0.27 * D.brilho, -0.35 * s, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(ix + s * iw * 0.38, iy + ih * 0.42, iw * 0.14, ih * 0.11, 0, 0, TAU);
    g.fill();
  } else {
    // chapado: a íris vira o olho inteiro (a cor da íris escurecida) + brilho grande
    g.fillStyle = mix(iris, '#120a16', 0.55);
    g.fillRect(-w * 1.3, -h * 1.3, w * 2.6, h * 2.6);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(-s * w * 0.3, -h * 0.34, w * 0.32 * D.brilho, h * 0.27 * D.brilho, -0.3 * s, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(s * w * 0.32, h * 0.38, w * 0.13, h * 0.1, 0, 0, TAU);
    g.fill();
  }
  g.restore();
  // delineado: grosso em cima, fino embaixo — segue a borda VISÍVEL (a pálpebra cortando vira traço)
  g.strokeStyle = ink;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const lT = D.linhaT > 0 ? D.linhaT : lt > 0.04 || Math.abs(inc) > 0.05 ? 0.024 : 0;
  if (lT > 0) {
    g.lineWidth = lT * PX * kk;
    poli(g, cima);
    g.stroke();
  }
  if (D.linhaB > 0) {
    g.strokeStyle = 'rgba(42,26,46,0.6)';
    g.lineWidth = D.linhaB * PX * kk;
    poli(g, baixo.slice(1, -1));
    g.stroke();
  }
  // sorriso dos olhos: a pálpebra de baixo ganha um risquinho de bochecha
  if (lb > 0.18) {
    g.strokeStyle = 'rgba(42,26,46,0.55)';
    g.lineWidth = 0.014 * PX * kk;
    g.beginPath();
    g.moveTo(-0.55 * w, lidB(-0.55) + 0.2 * h);
    g.quadraticCurveTo(0, lidB(0) + 0.06 * h, 0.55 * w, lidB(0.55) + 0.2 * h);
    g.stroke();
  }
  // cílios e asinha no canto de fora
  const [px, py] = cima[cima.length - 1];
  const [qx, qy] = cima[Math.max(0, cima.length - 4)];
  g.strokeStyle = ink;
  if (D.asa) {
    g.lineWidth = D.linhaT * PX * kk * 0.9;
    g.beginPath();
    g.moveTo(qx, qy);
    g.lineTo(px + 0.22 * w, py - 0.3 * h);
    g.stroke();
  }
  if (D.cilios > 0) {
    g.lineWidth = 0.024 * PX * kk;
    const angs = D.cilios === 1 ? [-0.42] : [-0.25, -0.75, -1.25];
    const base = D.cilios === 1 ? [[px, py]] : [cima[Math.max(0, cima.length - 2)], cima[Math.max(0, cima.length - 7)], cima[Math.max(0, cima.length - 13)]];
    angs.forEach((a, i) => {
      const [bx, by] = base[i] ?? [px, py];
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(a) * 0.055 * PX * kk, by + Math.sin(a) * 0.055 * PX * kk);
      g.stroke();
    });
  }
  if (E.olheira > 0) {
    g.strokeStyle = `rgba(110,70,120,${0.4 * E.olheira})`;
    g.lineWidth = 0.014 * PX;
    g.beginPath();
    g.arc(0, h * 0.62, w * 0.7, Math.PI * 0.22, Math.PI * 0.78);
    g.stroke();
  }
  g.restore();
}

function pintaSobr(g: CanvasRenderingContext2D, D: SobrDef, bx: number, by: number, s: number, k: number, rot: number, E: Expr, lado: 0 | 1, cor: string) {
  const half = D.half * k * PX;
  g.save();
  g.translate(bx, by - (E.sobrY + E.sobrLado[lado]) * PX);
  g.scale(s, 1);
  g.rotate(-rot);
  const N = 28;
  const linha: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const u = -1 + (2 * i) / N;
    const perfil = D.perfil ? D.perfil(u) : 1 - u * u;
    const y = -(D.arco + E.sobrArco) * PX * Math.sqrt(k) * perfil + E.sobrInc * PX * -u * 0.5;
    linha.push([u * half, y, (D.esp(u) * PX * Math.pow(k, 0.7)) / 2]);
  }
  const cima: [number, number][] = linha.map(([x, y, e]) => [x, y - e]);
  const baixo: [number, number][] = linha.map(([x, y, e]) => [x, y + e]);
  g.fillStyle = cor;
  poli(g, [...cima, ...[...baixo].reverse()]);
  g.closePath();
  g.fill();
  // pontas redondas
  for (const [x, y, e] of [linha[0], linha[N]]) {
    g.beginPath();
    g.arc(x, y, e, 0, TAU);
    g.fill();
  }
  if (D.pelos) {
    // sobrancelha cheia: pelinhos saindo da borda de cima (lê "farta" sem virar borrão)
    g.strokeStyle = cor;
    g.lineCap = 'round';
    g.lineWidth = 0.016 * PX;
    for (let i = 2; i < N - 1; i += 3) {
      const [x, y, e] = linha[i];
      g.beginPath();
      g.moveTo(x, y - e * 0.6);
      g.lineTo(x + 0.02 * PX, y - e - 0.022 * PX);
      g.stroke();
    }
  }
  g.restore();
}

/** boca: cantos sobem/descem com a curva; aberta = interior escuro com dente e língua */
function pintaBoca(g: CanvasRenderingContext2D, D: BocaDef, mx: number, my: number, k: number, larg: number, E: Expr, T: ReturnType<typeof tintas>, pele: string, barbaCheia: boolean) {
  const c = E.bocaCurva === null ? D.curva : lerp(D.curva, E.bocaCurva, 0.8);
  const abre = E.bocaAbre;
  const w = D.w * k * larg * E.bocaLarg * PX;
  const kc = Math.sqrt(k);
  const assim = (D.assim ?? 0) + E.bocaAssim;
  // cantos (y) e meio (y): curva + sorri; a assimetria sobe o canto esquerdo dele (+x na tela)
  const ycL = -c * 0.036 * PX * kc + assim * -0.03 * PX,
    ycR = -c * 0.036 * PX * kc;
  const ym = c * 0.026 * PX * kc;
  const H = 0.15 * PX * kc;
  const ctrl = (yA: number, yB: number, yMid: number) => 2 * yMid - (yA + yB) / 2;
  g.save();
  g.translate(mx, my);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (barbaCheia) {
    g.fillStyle = shade(pele, 0.06);
    g.beginPath();
    g.ellipse(0, 0.015 * PX + (abre > 0.1 ? H * abre * 0.4 : 0), w * 1.08 + 0.015 * PX, 0.055 * PX + (abre > 0.1 ? H * abre * 0.5 : 0), 0, 0, TAU);
    g.fill();
  }
  if (abre > 0.12) {
    const desenha = () => {
      g.beginPath();
      if (E.bocaO) {
        g.ellipse(0, ym + H * abre * 0.25, w, H * abre * 0.62, 0, 0, TAU);
        return;
      }
      g.moveTo(w, ycL);
      g.quadraticCurveTo(0, ctrl(ycL, ycR, ym - H * abre * 0.22), -w, ycR);
      g.quadraticCurveTo(-w * 0.05, ctrl(ycR, ycL, ym + H * abre * 1.05) + 0, w, ycL);
      g.closePath();
    };
    g.fillStyle = T.bocaInt;
    desenha();
    g.fill();
    g.save();
    desenha();
    g.clip();
    if (E.lingua) {
      g.fillStyle = '#ff7f98';
      g.beginPath();
      g.ellipse(0, ym + H * abre * 0.95, w * 0.62, H * abre * 0.5, 0, 0, TAU);
      g.fill();
    }
    if (E.dentes) {
      g.fillStyle = '#ffffff';
      const yTop = Math.min(ycL, ycR, ym - H * abre * 0.22) - 0.02 * PX;
      g.fillRect(-w * 1.1, yTop, w * 2.2, Math.max(ycL, ycR) - yTop + H * abre * 0.2);
    }
    g.restore();
    g.strokeStyle = T.labio;
    g.lineWidth = 0.014 * PX;
    desenha();
    g.stroke();
  } else if (D.estilo === 'labios') {
    // lábios cheios: de cima com o "arco do cupido", de baixo mais cheio; o traço entre eles por cima
    const lab = T.escura ? shade(T.labio, -0.12) : T.labio;
    g.fillStyle = lab;
    const lh = 0.034 * PX * kc;
    g.beginPath();
    g.moveTo(-w, ycR);
    g.quadraticCurveTo(-w * 0.5, ym - lh * 1.4, -w * 0.12, ym - lh * 0.95);
    g.quadraticCurveTo(0, ym - lh * 0.6, w * 0.12, ym - lh * 0.95);
    g.quadraticCurveTo(w * 0.5, ym - lh * 1.4, w, ycL);
    g.quadraticCurveTo(w * 0.1, ym + lh * 2.1, -w, ycR);
    g.closePath();
    g.fill();
    g.strokeStyle = T.boca;
    g.lineWidth = 0.02 * PX * kc;
    g.beginPath();
    g.moveTo(-w * 0.96, ycR);
    g.quadraticCurveTo(0, ctrl(ycR, ycL, ym), w * 0.96, ycL);
    g.stroke();
    // brilho
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.ellipse(w * 0.25, ym + lh * 0.85, w * 0.18, lh * 0.22, 0, 0, TAU);
    g.fill();
  } else if (D.estilo === 'onda') {
    g.strokeStyle = T.boca;
    g.lineWidth = (T.escura ? 0.046 : 0.038) * PX * kc;
    const yc0 = ym - 0.01 * PX;
    g.beginPath();
    g.moveTo(-w, ycR);
    g.quadraticCurveTo(-w * 0.5, yc0 + 0.05 * PX * kc, 0, yc0);
    g.quadraticCurveTo(w * 0.5, yc0 + 0.05 * PX * kc, w, ycL);
    g.stroke();
  } else {
    g.strokeStyle = T.boca;
    g.lineWidth = (T.escura ? 0.056 : 0.048) * PX * kc;
    g.beginPath();
    g.moveTo(-w, ycR);
    g.quadraticCurveTo(0, ctrl(ycR, ycL, ym), w, ycL);
    g.stroke();
    if (D.estilo === 'dente') {
      // dois dentinhos da frente
      const dw = 0.026 * PX * kc,
        dh = 0.034 * PX * kc;
      const y0 = ym - 0.004 * PX;
      g.fillStyle = '#ffffff';
      g.strokeStyle = T.boca;
      g.lineWidth = 0.01 * PX;
      for (const sx of [-1, 1]) {
        g.beginPath();
        const x0 = sx < 0 ? -dw : 0;
        g.moveTo(x0, y0);
        g.lineTo(x0 + dw, y0);
        g.lineTo(x0 + dw, y0 + dh * 0.8);
        g.quadraticCurveTo(x0 + dw, y0 + dh, x0 + dw * 0.8, y0 + dh);
        g.lineTo(x0 + dw * 0.2, y0 + dh);
        g.quadraticCurveTo(x0, y0 + dh, x0, y0 + dh * 0.8);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    if (D.covinha) {
      g.lineWidth = 0.016 * PX;
      for (const [sx, yc] of [
        [-1, ycR],
        [1, ycL],
      ] as const) {
        g.beginPath();
        g.moveTo(sx * (w + 0.012 * PX), yc - 0.022 * PX);
        g.quadraticCurveTo(sx * (w + 0.03 * PX), yc, sx * (w + 0.012 * PX), yc + 0.022 * PX);
        g.stroke();
      }
    }
  }
  g.restore();
}

/** o rosto inteiro numa textura; `piscando` fecha os dois olhos (o piscar do motor) */
export function pintaRosto(P: Pinta, R: Rosto, E: Expr, piscando: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const g = c.getContext('2d')!;
  const T = tintas(P, R.corSobr);
  const L = layoutDe(R);
  const OD = OLHOS[R.olho.tipo] ?? OLHOS.grande;
  const SD = SOBRANCELHAS[R.sobr.tipo] ?? SOBRANCELHAS.reta;
  const ND = NARIZES[R.nariz.tipo] ?? NARIZES.botao;
  const BD = BOCAS[R.boca.tipo] ?? BOCAS.sorriso;
  const mx = cx(0),
    my = cy(L.boca.pitch);
  const dB = L.boca.pitch - BASE.bocaPitch; // a barba acompanha a boca
  const yb = (p: number) => cy(p + dB);
  // ---- barba (por baixo de tudo): forma SÓLIDA de borda limpa; a boca fica sempre à mostra
  const barba = P.barba ?? 'nada';
  const corBarba = barba === 'rala' ? mix(P.pele, P.corCabelo, 0.62) : P.corCabelo;
  if (barba === 'rala' || barba === 'cheia') {
    const cheia = barba === 'cheia';
    g.fillStyle = corBarba;
    g.beginPath();
    if (cheia) {
      g.moveTo(cx(-1.32), cy(0.0));
      g.quadraticCurveTo(cx(-1.12), cy(-0.3), cx(-0.7), yb(-0.44));
      g.quadraticCurveTo(cx(-0.36), yb(-0.5), cx(-0.16), yb(-0.38));
      g.quadraticCurveTo(cx(0), yb(-0.35), cx(0.16), yb(-0.38));
      g.quadraticCurveTo(cx(0.36), yb(-0.5), cx(0.7), yb(-0.44));
      g.quadraticCurveTo(cx(1.12), cy(-0.3), cx(1.32), cy(0.0));
    } else {
      g.moveTo(cx(-1.3), cy(0.0));
      g.quadraticCurveTo(cx(-1.18), cy(-0.3), cx(-0.82), yb(-0.5));
      g.quadraticCurveTo(cx(-0.4), yb(-0.6), cx(-0.14), yb(-0.58));
      g.quadraticCurveTo(cx(0), yb(-0.6), cx(0.14), yb(-0.58));
      g.quadraticCurveTo(cx(0.4), yb(-0.6), cx(0.82), yb(-0.5));
      g.quadraticCurveTo(cx(1.18), cy(-0.3), cx(1.3), cy(0.0));
    }
    g.lineTo(cx(1.3), TH);
    g.lineTo(cx(-1.3), TH);
    g.closePath();
    g.fill();
  } else if (barba === 'cavanhaque') {
    // cavanhaque: um tufo no queixo + a ligação até o lábio (o "U" em volta da boca lia como boca aberta)
    g.fillStyle = corBarba;
    const m0 = L.boca.pitch;
    g.beginPath();
    g.moveTo(cx(-0.11), cy(m0 - 0.12));
    g.quadraticCurveTo(cx(-0.1), cy(m0 - 0.3), cx(0), cy(m0 - 0.36));
    g.quadraticCurveTo(cx(0.1), cy(m0 - 0.3), cx(0.11), cy(m0 - 0.12));
    g.quadraticCurveTo(cx(0), cy(m0 - 0.17), cx(-0.11), cy(m0 - 0.12));
    g.closePath();
    g.fill();
    g.beginPath();
    g.ellipse(mx, cy(m0 - 0.1), 0.024 * PX, 0.045 * PX, 0, 0, TAU);
    g.fill();
  }
  // ---- bochechas
  const blush = clamp(R.bochecha + E.blush, 0, 0.8);
  if (barba !== 'cheia' && blush > 0.01)
    for (const s of [-1, 1]) {
      const x = cx(s * 0.62 * (L.olho.yaw / BASE.olhoYaw) ** 0.5),
        y = cy(L.olho.pitch - 0.24);
      const r = g.createRadialGradient(x, y, 0, x, y, 0.14 * PX);
      r.addColorStop(0, `rgba(255,110,140,${blush})`);
      r.addColorStop(1, 'rgba(255,110,140,0)');
      g.fillStyle = r;
      g.beginPath();
      g.ellipse(x, y, 0.15 * PX, 0.11 * PX, 0, 0, TAU);
      g.fill();
    }
  // ---- sardas
  if (R.sardas > 0) {
    const n = Math.round(30 * R.sardas);
    g.fillStyle = mix(P.pele, '#6a3418', luma(P.pele) < 0.42 ? 0.7 : 0.42);
    for (let i = 0; i < n; i++) {
      const yaw = (hash(i, 1) - 0.5) * 1.35;
      const pitch = L.olho.pitch - 0.12 - hash(i, 2) * 0.16 - Math.abs(yaw) * 0.05;
      if (Math.abs(yaw) < 0.1 && pitch < L.nariz.pitch - 0.02) continue;
      g.beginPath();
      g.arc(cx(yaw), cy(pitch), (0.007 + 0.005 * hash(i, 3)) * PX, 0, TAU);
      g.fill();
    }
  }
  // ---- pinta
  if (R.pinta && R.pinta !== 'nada') {
    const at = R.pinta === 'boca' ? [0.17, L.boca.pitch + 0.06] : R.pinta === 'olho' ? [L.olho.yaw + 0.14, L.olho.pitch - 0.16] : [-0.5, L.olho.pitch - 0.3];
    g.fillStyle = mix(P.pele, '#2a160c', 0.72);
    g.beginPath();
    g.arc(cx(at[0]), cy(at[1]), 0.019 * PX, 0, TAU);
    g.fill();
  }
  // ---- rugas (leves): pé de galinha, bigode chinês e testa
  if (R.rugas > 0) {
    g.strokeStyle = `rgba(${luma(P.pele) < 0.42 ? '20,8,10' : '120,60,50'},${0.55 * R.rugas})`;
    g.lineCap = 'round';
    g.lineWidth = 0.011 * PX;
    for (const s of [-1, 1]) {
      const ox = cx(s * (L.olho.yaw + OD.w * L.olho.k + 0.04)),
        oy = cy(L.olho.pitch);
      for (const a of [-0.45, 0, 0.45]) {
        g.beginPath();
        g.moveTo(ox, oy + a * 0.03 * PX);
        g.lineTo(ox + s * Math.cos(a) * 0.055 * PX, oy + Math.sin(a) * 0.055 * PX + a * 0.03 * PX);
        g.stroke();
      }
      const bw = BD.w * L.boca.k * L.boca.larg;
      g.beginPath();
      g.moveTo(cx(s * 0.13), cy(L.nariz.pitch - 0.02));
      g.quadraticCurveTo(cx(s * (bw + 0.1)), cy(L.boca.pitch + 0.02), cx(s * (bw + 0.05)), cy(L.boca.pitch - 0.06));
      g.stroke();
    }
    for (const p of [0.44, 0.5]) {
      g.beginPath();
      g.moveTo(cx(-0.2), cy(p));
      g.quadraticCurveTo(cx(0), cy(p + 0.015), cx(0.2), cy(p));
      g.stroke();
    }
  }
  // ---- nariz desenhado (traço / pontinhos / narinas) e a sombrinha embaixo do nariz de geometria
  {
    const nx = cx(0),
      ny = cy(L.nariz.pitch);
    const k = L.nariz.k,
      lw = L.nariz.larg;
    g.lineCap = 'round';
    // pele escura: o traço vai quase preto (a mistura com vinho sumia)
    const cn = luma(P.pele) < 0.42 ? '#1a0a0e' : mix(P.pele, '#3a1420', 0.45);
    if (ND.tex === 'traco') {
      g.strokeStyle = cn;
      g.lineWidth = 0.026 * PX * Math.sqrt(k);
      g.beginPath();
      g.moveTo(nx + 0.02 * PX * k, ny - 0.07 * PX * k);
      g.quadraticCurveTo(nx + 0.05 * PX * k * lw, ny + 0.02 * PX * k, nx - 0.025 * PX * k * lw, ny + 0.03 * PX * k);
      g.stroke();
    } else if (ND.tex === 'pontinhos' || ND.tex === 'narinas') {
      g.fillStyle = cn;
      const dy = ND.tex === 'narinas' ? (ND.geo === 'arrebitado' ? 0.012 : 0.03) : 0;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(nx + s * 0.03 * PX * k * lw, ny + dy * PX * k, 0.013 * PX * k, 0.009 * PX * k, s * 0.4, 0, TAU);
        g.fill();
      }
    }
    if (ND.sombra) {
      g.strokeStyle = `rgba(${luma(P.pele) < 0.42 ? '20,6,10' : '140,60,60'},0.35)`;
      g.lineWidth = 0.014 * PX;
      const yS = ny + (ND.geo === 'comprido' ? 0.07 : ND.geo === 'bolinha' ? 0.055 : 0.04) * PX * k;
      g.beginPath();
      g.moveTo(nx - 0.035 * PX * k * lw, yS);
      g.quadraticCurveTo(nx, yS + 0.012 * PX, nx + 0.035 * PX * k * lw, yS);
      g.stroke();
    }
  }
  // ---- olhos
  for (const s of [-1, 1] as const) {
    const lado: 0 | 1 = s > 0 ? 0 : 1;
    pintaOlho(g, OD, cx(s * L.olho.yaw), cy(L.olho.pitch), s, L.olho.k, L.olho.rot, E, lado, piscando, P.olhos);
  }
  // ---- sobrancelhas
  for (const s of [-1, 1] as const) {
    const lado: 0 | 1 = s > 0 ? 0 : 1;
    pintaSobr(g, SD, cx(s * L.sobr.yaw), cy(L.sobr.pitch), s, L.sobr.k, L.sobr.rot, E, lado, T.sobr);
  }
  // ---- bigode (também na barba cheia e no cavanhaque: a mesma forma sólida, acima da boca)
  if (barba === 'bigode' || barba === 'cheia' || barba === 'cavanhaque') {
    let cb = barba === 'cheia' ? shade(P.corCabelo, 0.03) : P.corCabelo;
    if (Math.abs(luma(cb) - luma(P.pele)) < 0.2) cb = shade(cb, -0.28);
    g.fillStyle = cb;
    const ybg = cy(L.boca.pitch + 0.075);
    const wb = Math.max(0.15, BD.w * L.boca.k * L.boca.larg + 0.04) * PX;
    g.beginPath();
    g.moveTo(mx, ybg - 0.022 * PX);
    g.quadraticCurveTo(mx + wb * 0.6, ybg - 0.045 * PX, mx + wb, ybg + 0.03 * PX);
    g.quadraticCurveTo(mx + wb * 0.53, ybg + 0.02 * PX, mx, ybg + 0.018 * PX);
    g.quadraticCurveTo(mx - wb * 0.53, ybg + 0.02 * PX, mx - wb, ybg + 0.03 * PX);
    g.quadraticCurveTo(mx - wb * 0.6, ybg - 0.045 * PX, mx, ybg - 0.022 * PX);
    g.fill();
  }
  // ---- boca
  pintaBoca(g, BD, mx, my, L.boca.k, L.boca.larg, E, T, P.pele, barba === 'cheia');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ================================================================ formato da cabeça (deformação)

const gs = (x: number, c: number, s: number) => Math.exp(-((x - c) * (x - c)) / (s * s));

/**
 * Deformação do espaço da cabeça (antes da escala `hs`): fator por direção, então vale pra qualquer
 * ponto — superfície, cabelo a 6 cm, aba do boné —, e tudo o que estava encostado continua encostado.
 */
export function deforma(f: FormaParams, p: THREE.Vector3, o: THREE.Vector3): THREE.Vector3 {
  const hb = p.y < 0 ? HB_BAIXO : HB;
  const qx = p.x / HA,
    qy = p.y / hb,
    qz = p.z / HC;
  const r = Math.hypot(qx, qy, qz);
  if (r < 1e-6) return o.copy(p);
  const dx = qx / r,
    dy = qy / r,
    dz = qz / r;
  const v = Math.max(0, -dy),
    up = Math.max(0, dy);
  // frente e lados (bochecha e mandíbula); a nuca muda pouco
  const fw = smooth(-0.6, 0.3, dz);
  let sx = 1 + f.largura + f.testa * smooth(0.05, 0.55, up);
  let sz = 1 + 0.5 * f.largura;
  let sy = 1;
  sx += fw * (f.bochecha * gs(v, 0.28, 0.22) + f.mandibula * gs(v, 0.62, 0.24) - f.queixoFino * 0.5 * smooth(0.3, 0.92, v));
  sz += fw * (0.55 * f.bochecha * gs(v, 0.3, 0.22) + 0.3 * f.mandibula * gs(v, 0.6, 0.24));
  // o queixo desce na frente; a nuca acompanha pouco (de 3/4 a cabeça não vira limão)
  if (p.y < 0) sy += f.queixo * smooth(0, 0.85, v) * lerp(0.3, 1, fw);
  sz += f.queixoFrente * gs(v, 0.8, 0.22) * smooth(0.2, 0.9, dz);
  // quadrada: a silhueta de frente da metade de baixo vira superelipse (canto da mandíbula)
  if (dy < 0 && f.quadrado > 0) {
    const a = Math.hypot(dx, dy);
    if (a > 1e-4) {
      const n = 2 + 1.6 * f.quadrado;
      const ux = Math.abs(dx) / a,
        uy = Math.abs(dy) / a;
      // só na frente e nos lados: a nuca (e o cabelo dela) não vira caixa
      const fq = lerp(1, Math.pow(Math.pow(ux, n) + Math.pow(uy, n), -1 / n), smooth(0.05, 0.4, a) * fw);
      sx *= fq;
      sy *= fq;
    }
  }
  const lim = (x: number, m: number) => clamp(x, -m, m);
  o.set(p.x + (sx - 1) * lim(p.x, HA * 1.5), p.y < 0 ? p.y + (sy - 1) * Math.max(p.y, -HB_BAIXO * 1.05) : p.y, p.z + (sz - 1) * lim(p.z, HC * 1.5));
  return o;
}

export const formaDe = (id: string | undefined): FormaParams => (FORMAS[id ?? 'redonda'] ?? FORMAS.redonda).p;
const neutra = (f: FormaParams) => Object.values(f).every((x) => Math.abs(x) < 1e-6);

/**
 * Aplica o formato a TUDO o que é filho da cabeça (chamar depois do cabelo e do chapéu, antes do
 * contorno): posição pela deformação e normal pela inversa-transposta do jacobiano (numérico).
 */
export function aplicaForma(K: Kit, head: THREE.Object3D, f: FormaParams) {
  if (neutra(f)) return;
  head.updateMatrixWorld(true);
  const inv = head.matrixWorld.clone().invert();
  const malhas: THREE.Mesh[] = [];
  head.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.userData.outline) malhas.push(o as THREE.Mesh);
  });
  const p = new THREE.Vector3(),
    q = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    n = new THREE.Vector3();
  const J = new THREE.Matrix3();
  const eps = 1e-3;
  for (const m of malhas) {
    const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const relInv = rel.clone().invert();
    const nRel = new THREE.Matrix3().getNormalMatrix(rel);
    const nRelInv = new THREE.Matrix3().getNormalMatrix(relInv);
    const geo = m.geometry.clone();
    const P = geo.attributes.position as THREE.BufferAttribute;
    const N = geo.attributes.normal as THREE.BufferAttribute | undefined;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i).applyMatrix4(rel);
      deforma(f, p, q);
      if (N) {
        const col: number[] = [];
        for (const e of [
          [eps, 0, 0],
          [0, eps, 0],
          [0, 0, eps],
        ]) {
          a.set(p.x + e[0], p.y + e[1], p.z + e[2]);
          deforma(f, a, b);
          b.sub(q).divideScalar(eps);
          col.push(b.x, b.y, b.z);
        }
        // J (por linhas): dW_i/dp_j = col[j][i]
        J.set(col[0], col[3], col[6], col[1], col[4], col[7], col[2], col[5], col[8]);
        J.invert().transpose();
        n.fromBufferAttribute(N, i).applyMatrix3(nRel).applyMatrix3(J).applyMatrix3(nRelInv).normalize();
        N.setXYZ(i, n.x, n.y, n.z);
      }
      q.applyMatrix4(relInv);
      P.setXYZ(i, q.x, q.y, q.z);
    }
    P.needsUpdate = true;
    if (N) N.needsUpdate = true;
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    m.geometry = geo;
    K.geos.add(geo);
  }
  // marcadores sem malha (a boca: quem leva o copo à boca mira aqui)
  for (const o of head.children) if (!(o as THREE.Mesh).isMesh && o.name === 'boca') o.position.copy(deforma(f, o.position.clone(), new THREE.Vector3()));
}
