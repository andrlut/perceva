// Poses e animações — funções PURAS de t (segundos). Nada de estado entre quadros.
// Convenção: Y pra cima; o boneco olha pra +Z; L = +X (lado esquerdo DELE); membros pendem em −Y;
// Euler 'XYZ' em radianos. rotation.x NEGATIVO no ombro/quadril = membro pra FRENTE; z positivo no
// shL = abre o braço esquerdo pra fora (no shR, z negativo abre). Joelho com x positivo dobra pra trás.
import type { Pose3D, Vec3 } from './tipos';
import { TAU, clamp, ease, lerp, smooth } from './kit';

export const JUNTAS = ['hips', 'spine', 'neck', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR'] as const;
/** juntas extras aceitas (não obrigatórias) */
export const JUNTAS_EXTRA = ['head', 'chest', 'wrL', 'wrR'] as const;

type PoseObj = Record<string, Vec3 | number | string | null | undefined>;
const P = (o: PoseObj) => o as unknown as Pose3D;

export function poseRepouso(): Pose3D {
  return P({
    hips: [0, 0, 0],
    spine: [0, 0, 0],
    neck: [0, 0, 0],
    shL: [0, 0, 0.12],
    shR: [0, 0, -0.12],
    elL: [-0.12, 0, 0],
    elR: [-0.12, 0, 0],
    hipL: [0, 0, 0.02],
    hipR: [0, 0, -0.02],
    knL: [0, 0, 0],
    knR: [0, 0, 0],
    ftL: [0, 0, 0],
    ftR: [0, 0, 0],
    wrL: [0, 0, 0],
    wrR: [0, 0, 0],
    rootX: 0,
    rootY: 0,
    rootRy: 0,
    sq: 1,
    br: 1,
    ex: null,
  });
}

/** mistura duas poses (w = 0 → a, 1 → b). Chaves vetoriais e numéricas; ex troca no meio. */
export function mistura(a: Pose3D, b: Pose3D, w: number): Pose3D {
  const o: PoseObj = {};
  const A = a as unknown as PoseObj,
    B = b as unknown as PoseObj;
  const keys = new Set([...Object.keys(A), ...Object.keys(B)]);
  const R = poseRepouso() as unknown as PoseObj;
  for (const k of keys) {
    const x = A[k] ?? R[k],
      y = B[k] ?? R[k];
    if (Array.isArray(x) || Array.isArray(y)) {
      const xa = (Array.isArray(x) ? x : [0, 0, 0]) as Vec3,
        ya = (Array.isArray(y) ? y : [0, 0, 0]) as Vec3;
      o[k] = [lerp(xa[0], ya[0], w), lerp(xa[1], ya[1], w), lerp(xa[2], ya[2], w)];
    } else if (typeof x === 'number' || typeof y === 'number') o[k] = lerp((x as number) ?? (y as number), (y as number) ?? (x as number), w);
    else o[k] = w < 0.5 ? x : y;
  }
  return P(o);
}

const rep = () => poseRepouso() as unknown as PoseObj;

// ------------------------------------------------------------------ animações

function respirar(t: number): Pose3D {
  const p = rep();
  const b = 0.5 + 0.5 * Math.sin(t * 1.8);
  p.br = 1 + 0.035 * b;
  p.shL = [0, 0, 0.12 + 0.03 * b];
  p.shR = [0, 0, -0.12 - 0.03 * b];
  p.neck = [0.04 * Math.sin(t * 0.6), 0.12 * Math.sin(t * 0.37), 0.05 * Math.sin(t * 0.5)];
  p.hips = [0, 0, 0.025 * Math.sin(t * 0.45)];
  p.spine = [0, 0, -0.03 * Math.sin(t * 0.45)];
  return P(p);
}

function andar(t: number): Pose3D {
  const p = rep();
  const f = (t / 1.05) * TAU;
  const s = Math.sin(f),
    c = Math.cos(f);
  // perna esquerda vai à frente quando s > 0; balanço (dobra o joelho) quando c > 0
  p.hipL = [-0.44 * s, 0, 0.03];
  p.hipR = [0.44 * s, 0, -0.03];
  const swL = Math.max(0, c),
    swR = Math.max(0, -c);
  p.knL = [0.08 + 0.75 * Math.pow(swL, 1.4) + 0.12 * Math.max(0, -s), 0, 0];
  p.knR = [0.08 + 0.75 * Math.pow(swR, 1.4) + 0.12 * Math.max(0, s), 0, 0];
  p.ftL = [-0.2 * swL + 0.18 * Math.max(0, s) * (1 - swL), 0, 0];
  p.ftR = [-0.2 * swR + 0.18 * Math.max(0, -s) * (1 - swR), 0, 0];
  p.shL = [0.4 * s, 0, 0.1];
  p.shR = [-0.4 * s, 0, -0.1];
  p.elL = [-0.32 - 0.18 * Math.max(0, -s), 0, 0];
  p.elR = [-0.32 - 0.18 * Math.max(0, s), 0, 0];
  p.spine = [0.05, -0.1 * s, 0];
  p.hips = [0, 0.1 * s, 0.03 * Math.sin(2 * f)];
  p.neck = [-0.03, 0.05 * s, 0];
  p.rootY = 0.02 * Math.abs(Math.cos(f));
  p.br = 1.01;
  return P(p);
}

function correr(t: number): Pose3D {
  const p = rep();
  const w = 10.5,
    s = Math.sin(t * w),
    c = Math.cos(t * w);
  p.hipL = [-0.85 * s, 0, 0.04];
  p.hipR = [0.85 * s, 0, -0.04];
  p.knL = [0.25 + 1.15 * Math.max(0, c), 0, 0];
  p.knR = [0.25 + 1.15 * Math.max(0, -c), 0, 0];
  p.ftL = [-0.15, 0, 0];
  p.ftR = [-0.15, 0, 0];
  p.shL = [0.8 * s, 0, 0.2];
  p.shR = [-0.8 * s, 0, -0.2];
  p.elL = [-1.35, 0, 0];
  p.elR = [-1.35, 0, 0];
  p.spine = [0.2, -0.18 * s, 0];
  p.hips = [0, 0.14 * s, 0];
  p.neck = [-0.14, 0.1 * s, 0];
  p.rootY = 0.07 * Math.abs(s);
  p.ex = 'determinado';
  p.br = 1.02;
  p.pesoL = [0, 1, 0];
  p.pesoR = [0, 1, 0];
  return P(p);
}

function pular(t: number): Pose3D {
  const T = 1.45,
    u = (((t % T) + T) % T) / T;
  const ST = rep();
  const CR = { ...rep(), hipL: [-0.8, 0, 0.05], hipR: [-0.8, 0, -0.05], knL: [1.5, 0, 0], knR: [1.5, 0, 0], ftL: [-0.7, 0, 0], ftR: [-0.7, 0, 0], spine: [0.35, 0, 0], neck: [-0.25, 0, 0], shL: [0.75, 0, 0.3], shR: [0.75, 0, -0.3], elL: [-0.3, 0, 0], elR: [-0.3, 0, 0], sq: 0.94 } as PoseObj;
  const AIR = { ...rep(), hipL: [-0.55, 0, 0.1], hipR: [-0.25, 0, -0.1], knL: [1.0, 0, 0], knR: [0.55, 0, 0], ftL: [0.2, 0, 0], ftR: [0.1, 0, 0], spine: [-0.12, 0, 0], neck: [-0.2, 0, 0], shL: [-0.25, 0, 2.3], shR: [-0.25, 0, -2.3], elL: [0, 0, 0.25], elR: [0, 0, -0.25], ex: 'feliz', br: 1.04 } as PoseObj;
  const LD = { ...rep(), hipL: [-0.6, 0, 0.08], hipR: [-0.6, 0, -0.08], knL: [1.15, 0, 0], knR: [1.15, 0, 0], ftL: [-0.55, 0, 0], ftR: [-0.55, 0, 0], spine: [0.3, 0, 0], neck: [-0.1, 0, 0], shL: [-0.5, 0, 0.6], shR: [-0.5, 0, -0.6], elL: [-0.4, 0, 0], elR: [-0.4, 0, 0], sq: 0.92, ex: 'feliz' } as PoseObj;
  let p: PoseObj;
  if (u < 0.22) p = mistura(P(ST), P(CR), ease(u / 0.22)) as unknown as PoseObj;
  else if (u < 0.3) {
    p = mistura(P(CR), P(AIR), ease((u - 0.22) / 0.08)) as unknown as PoseObj;
    p.sq = lerp(0.94, 1.08, (u - 0.22) / 0.08);
  } else if (u < 0.66) {
    p = { ...AIR };
    p.sq = lerp(1.08, 1, clamp((u - 0.3) / 0.12, 0, 1));
  } else if (u < 0.76) p = mistura(P(AIR), P(LD), ease((u - 0.66) / 0.1)) as unknown as PoseObj;
  else p = mistura(P(LD), P(ST), ease((u - 0.76) / 0.24)) as unknown as PoseObj;
  const q = (u - 0.26) / 0.46;
  p.rootY = q > 0 && q < 1 ? 0.5 * 4 * q * (1 - q) : 0;
  return P(p);
}

/** curva de rosca 0..1 (sobe, segura, desce, descansa) */
const curl = (t: number, T = 2.4) => {
  const u = (((t % T) + T) % T) / T;
  if (u < 0.38) return ease(u / 0.38);
  if (u < 0.5) return 1;
  if (u < 0.88) return 1 - ease((u - 0.5) / 0.38);
  return 0;
};

function rosca(t: number): Pose3D {
  const p = respirar(t) as unknown as PoseObj;
  const c = curl(t);
  p.shR = [-0.1 - 0.12 * c, 0, -0.1];
  p.elR = [-0.2 - 2.05 * c, 0, 0];
  p.shL = [0.05, 0, 0.16];
  p.elL = [-0.18, 0, 0];
  p.knL = [0.08, 0, 0];
  p.knR = [0.08, 0, 0];
  p.hipL = [-0.06, 0, 0.05];
  p.hipR = [-0.06, 0, -0.05];
  p.spine = [-0.05 * c, 0, 0];
  p.neck = [0.12, -0.15 + 0.05 * c, 0];
  p.eixoR = [1, 0, 0];
  p.eixoL = [0, 0, 1];
  p.ex = 'determinado';
  p.br = 1 + 0.03 * c;
  return P(p);
}

/** rosca alternada com as duas mãos (dois halteres) */
export function roscaDupla(t: number): Pose3D {
  const p = rosca(t) as unknown as PoseObj;
  const c2 = curl(t + 1.2);
  p.shL = [-0.1 - 0.12 * c2, 0, 0.1];
  p.elL = [-0.2 - 2.05 * c2, 0, 0];
  p.eixoL = [1, 0, 0];
  return P(p);
}

// beber: GOLE (o motor resolve o braço pela chave bebeX — a ponta do objeto vai na BOCA).
// Ciclo de 3,4 s: o braço sobe com a garrafa EM PÉ (nunca passa deitada na frente do peito — era a
// "pistola"/"lanterna"), inclina já perto da boca até ~50° acima da horizontal, a cabeça vai ~20° pra
// trás, olhos fechados no gole; depois volta na ordem inversa: endireita a garrafa, baixa o braço. A
// mão segura a METADE DE BAIXO (pesoX[2]). O tronco gira ~25° PRO LADO DA MÃO que bebe: com a câmera
// do outro lado (a mão que bebe é a de LÁ), o braço não cruza o rosto e a câmera vê o perfil da garrafa
// à frente da cara. Garrafa na direita → câmera à esquerda dele (yaw > 0); `beberCom('E')` pro
// contrário.
export function beberCom(lado: 'D' | 'E'): (t: number) => Pose3D {
  const S = lado === 'D' ? 'R' : 'L',
    O = lado === 'D' ? 'L' : 'R',
    s = lado === 'D' ? -1 : 1; // +1 = lado esquerdo dele (+X)
  return (t: number) => {
    const p = respirar(t) as unknown as PoseObj;
    const T = 3.4,
      u = (((t % T) + T) % T) / T;
    const w = u < 0.2 ? ease(u / 0.2) : u < 0.74 ? 1 : u < 0.92 ? 1 - ease((u - 0.74) / 0.18) : 0;
    const inc = smooth(0.1, 0.28, u) * (1 - smooth(0.62, 0.76, u));
    const gole = smooth(0.28, 0.34, u) * (1 - smooth(0.58, 0.64, u));
    p.neck = [0.02 - 0.36 * inc, s * 0.08 * w, 0];
    p.spine = [-0.04 * w, s * 0.36 * w, 0];
    p.hips = [0, s * 0.1 * w, 0];
    // o braço fica na pose de repouso: o motor leva a mão do repouso até a boca (bebeX)
    p['sh' + S] = [0.02, 0, s * 0.12];
    p['el' + S] = [-0.14, 0, 0];
    p['peso' + S] = [0, 1, 0.085 * w];
    p['bebe' + S] = [w, inc, 0.85];
    p['sh' + O] = [0.05, 0, -s * 0.14];
    p['el' + O] = [-0.2, 0, 0];
    p.ex = gole > 0.5 ? 'ok' : null;
    p.olhosFechados = [gole > 0.5 ? 1 : 0, 0, 0];
    return P(p);
  };
}
const beber = beberCom('D');

function acenar(t: number): Pose3D {
  const p = respirar(t) as unknown as PoseObj;
  const w = Math.sin(t * 9);
  p.shR = [-0.12, 0, -2.45];
  p.elR = [0, 0, -0.55 + 0.42 * w];
  p.wrR = [0, -1.45, 0];
  p.neck = [0.05, -0.15, -0.13 + 0.03 * w];
  p.spine = [0, 0, 0.07];
  p.shL = [0, 0, 0.2];
  p.ex = 'feliz';
  return P(p);
}

function comemorar(t: number): Pose3D {
  const p = rep();
  const ph = t * 7.2,
    hop = Math.max(0, Math.sin(ph));
  p.rootY = 0.14 * hop;
  p.sq = 0.95 + 0.09 * hop;
  // braços pro alto e ABERTOS (mãos longe da cabeça; o objeto fica em pé, longe dela)
  p.shL = [-0.15, 0, 2.3 + 0.14 * Math.sin(ph)];
  p.shR = [-0.15, 0, -2.3 - 0.14 * Math.sin(ph)];
  p.elL = [0, 0, -0.25];
  p.elR = [0, 0, 0.25];
  p.knL = [0.5 * (1 - hop), 0, 0];
  p.knR = [0.5 * (1 - hop), 0, 0];
  p.hipL = [-0.25 * (1 - hop), 0, 0.04];
  p.hipR = [-0.25 * (1 - hop), 0, -0.04];
  p.ftL = [-0.25 * (1 - hop), 0, 0];
  p.ftR = [-0.25 * (1 - hop), 0, 0];
  p.neck = [-0.2, 0, 0.08 * Math.sin(ph * 0.5)];
  p.br = 1.03;
  p.ex = 'feliz';
  return P(p);
}

// dançar: troca de peso no ritmo (a perna de apoio estica, a outra dobra), CONTRAPPOSTO (o quadril
// sobe do lado do apoio, o ombro desce do mesmo lado), braços dobrados balançando à frente na altura
// do peito — sempre longe do rosto (braço cruzando a cara lia "mandar beijo"/"pensar").
function dancar(t: number): Pose3D {
  const p = rep();
  const ph = t * TAU * 0.95,
    a = Math.sin(ph),
    bob = 0.5 + 0.5 * Math.cos(2 * ph);
  const kL = 0.1 + 0.42 * Math.max(0, -a),
    kR = 0.1 + 0.42 * Math.max(0, a);
  p.knL = [kL, 0, 0];
  p.knR = [kR, 0, 0];
  p.hipL = [-kL * 0.5, 0, 0.05];
  p.hipR = [-kR * 0.5, 0, -0.05];
  p.ftL = [-kL * 0.45, 0, 0];
  p.ftR = [-kR * 0.45, 0, 0];
  p.rootX = 0.07 * a;
  p.rootRy = 0.2 * a;
  p.hips = [0, 0.1 * a, 0.11 * a];
  p.spine = [0.04, -0.12 * a, -0.17 * a];
  p.shL = [-0.15 + 0.35 * a, 0, 0.7 + 0.1 * bob];
  p.shR = [-0.15 - 0.35 * a, 0, -0.7 - 0.1 * bob];
  p.elL = [-1.25 - 0.15 * bob, 0, 0];
  p.elR = [-1.25 - 0.15 * bob, 0, 0];
  p.pesoL = [0, 1, 0];
  p.pesoR = [0, 1, 0];
  p.neck = [0.07 * bob - 0.05, 0.16 * a, 0.1 * a];
  p.ex = 'feliz';
  p.br = 1.02;
  return P(p);
}

// ------------------------------------------------------------------ inclusão (frente corpo-tipos)

/**
 * Sentado na cadeira de rodas: quadril e joelho quase em 90°, o corpo sobe `hy` (o pé fica no apoio,
 * não no chão). A cadeira (apoios.ts) é medida DESTES números — mexeu aqui, a cadeira acompanha.
 */
export const SENTADO = { quadril: -1.5, joelho: 1.42, hy: 0.075 } as const;

function sentado(t: number): Pose3D {
  const p = respirar(t) as unknown as PoseObj;
  p.hipL = [SENTADO.quadril, 0, 0.07];
  p.hipR = [SENTADO.quadril, 0, -0.07];
  p.knL = [SENTADO.joelho, 0, 0];
  p.knR = [SENTADO.joelho, 0, 0];
  p.ftL = [0.08, 0, 0];
  p.ftR = [0.08, 0, 0];
  p.hips = [0, 0, 0];
  p.spine = [0.04, 0, -0.02 * Math.sin(t * 0.45)];
  p.hy = SENTADO.hy;
  // as mãos no aro de empurrar (o motor resolve o braço até o aro da cadeira: chave aroX)
  p.aroL = [1, 0, 0];
  p.aroR = [1, 0, 0];
  p.pesoL = [0, 1, 0];
  p.pesoR = [0, 1, 0];
  return P(p);
}

/** em pé com a bengala na mão DIREITA: a mão um pouco à frente e pra fora, a ponta no chão */
function bengala(t: number): Pose3D {
  const p = respirar(t) as unknown as PoseObj;
  p.shR = [-0.2, 0, -0.2];
  p.elR = [-0.32, 0, 0];
  p.pesoR = [0, 1, 0];
  p.eixoR = [0, 1, 0];
  p.hips = [0, 0, -0.02];
  p.spine = [0.02, 0, 0.02];
  return P(p);
}

export const ANIM: Record<'respirar' | 'andar' | 'correr' | 'pular' | 'rosca' | 'beber' | 'acenar' | 'comemorar' | 'dancar' | 'sentado' | 'bengala', (t: number) => Pose3D> = {
  sentado,
  bengala,
  respirar,
  andar,
  correr,
  pular,
  rosca,
  beber,
  acenar,
  comemorar,
  dancar,
};
