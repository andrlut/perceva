// Cabelo (os chapéus moram em chapeu.ts desde 25/11). Cada penteado tem duas versões: solta e "sob chapéu" (montada no referencial do
// chapéu: nada acima da faixa — o topo fica dentro da copa —, franja saindo por baixo da aba, laterais
// e rabo/coque/tranças passando por baixo da faixa). A copa é dimensionada pelo volume que sobra.
//
// Rodada 3: cabelo com rampa própria (meio-tom e brilho visíveis no escuro); mechas em GOTA (ponta
// fina) no lugar de faixas de borda reta e bastões; tranças = box braids longas e finas; black com
// menos bolas e maiores, e sob o boné o volume vai pra trás e pra nuca (sem dois pompons de lado).
//
// Rodada 4 (25/11, detalhe de colecionável): o cabelo é ESCULPIDO, não liso.
//  - Capa esculpida (geoCapa): as cascas viram mechas com sulco (relevo na malha, a rampa do toon lê),
//    borda de baixo em pontas e virada pra dentro. A pintura (pintaCapa) segue a MESMA fase das mechas.
//  - Truque da cor: a malha leva a cor do BRILHO e a textura é a razão (cor ÷ brilho) — assim a
//    pintura clareia além da cor do cabelo sem trocar a rampa (texPixel).
//
// Rodada 5 (25/11, depois da revisão): cada corte volta a ter a SUA silhueta (a do v5) e o detalhe vai
// por cima dela; gomos longos de um nível só (dois níveis de lóbulo liam escama/telha).
//  - Capa POLAR: o polo da casca pode ficar em qualquer ponto da cabeça (o nó das tranças, o elástico
//    do rabo, a base do coque) e a borda segue uma LINHA DO CABELO desenhada em yaw/pitch (linhaPolar).
//    Os gomos convergem pro prendedor e a casca desce até a nuca de verdade (`exato`: a metade de baixo
//    da cabeça é HB_BAIXO).
//  - Borda do rosto afinada (`bordaLado`): a casca encosta na cabeça na abertura do rosto (sem cartão).
//  - Pontas REDONDAS em toda mecha (ponta fina + contorno virava espinho preto); as finas sem contorno.
//  - Brilho em ANEL contínuo que estreita nos sulcos (a fila de lentes iguais lia strass).
//  - Cachos com caracóis em relevo de baixo contraste e luz coerente (o "C" claro/escuro lia onça) e
//    UV sem polo (projeção estereográfica por bola, o polo escondido contra a cabeça).
//  - Tranças: couro cabeludo em FILEIRAS longitudinais (risca fina cor da pele, V em 12%), sem rejunte
//    transversal; as tranças soltas nascem deitadas no couro e saem por baixo da borda; tudo fundido
//    por grupo de mola (62 → ~20 malhas).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, TAU, at, canvasTex, clamp, curva, grp, luma, shade, smooth, torno, type Perfil } from './kit';
import { HA, HB, HB_BAIXO, HC } from './corpo';
import { normalSup, poe, sup } from './superficie';

export type Mola = {
  g: THREE.Object3D;
  /** direção de repouso no referencial do pai */
  rest: THREE.Vector3;
  /** eixo local do grupo que aponta ao longo da mecha */
  L0: THREE.Vector3;
  len: number;
  /** quanto a gravidade puxa (0 = segue a cabeça, 1 = pendura reto) */
  grav: number;
  /** ângulo máximo de desvio do repouso */
  max: number;
  /** resposta (s) e oscilação (rad/s) */
  tau: number;
  w: number;
};

const Y = new THREE.Vector3(0, 1, 0);
const V3 = THREE.Vector3;
export const CHAPEUS_CHEIOS = ['bone', 'gorro', 'chapeu'];

/** referencial do chapéu: inclinado (frente mais alta), faixa no plano y = FAIXA_Y */
export const CHAPEU_INC: Record<string, number> = { bone: -0.27, gorro: -0.12, chapeu: -0.1 };
export const FAIXA_Y: Record<string, number> = { bone: 0.085, gorro: 0.035, chapeu: 0.07 };

/** volume (folga radial) que o cabelo sob chapéu ocupa por baixo da copa */
const VOL_SOB: Record<string, number> = { black: 0.05, cacheado: 0.04, cachinhos: 0.03, coque: 0.022, longo: 0.024, chanel: 0.024, ondulado: 0.024, trancas: 0.022, rabo: 0.022 };

/** perfil de GOTA: topo redondo (raio r, centro em y = 0) e ponta fina em y = −len */
export function perfilGota(r: number, len: number, n = 10): Perfil {
  const p: Perfil = [];
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: r * Math.sin(a), r: r * Math.cos(a) });
  }
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    p.push({ y: -len * u, r: r * Math.pow(1 - u, 1.25) * (1 + 0.25 * Math.sin(Math.PI * u)) });
  }
  p[0].r = 0;
  p[p.length - 1].r = 0;
  return p;
}

/** gota de PONTA REDONDA: o mesmo corpo, afinando até rt·r e fechando numa calota (a ponta fina com contorno virava espinho) */
function perfilMecha(r: number, len: number, rt = 0.42, n = 10): Perfil {
  const p: Perfil = [];
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: r * Math.sin(a), r: r * Math.cos(a) });
  }
  const R = r * rt,
    L = Math.max(r * 0.5, len - R);
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    p.push({ y: -L * u, r: R + (r - R) * Math.pow(1 - u, 1.25) * (1 + 0.25 * Math.sin(Math.PI * u)) });
  }
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    p.push({ y: -L - R * Math.sin(a), r: R * Math.cos(a) });
  }
  p[0].r = 0;
  p[p.length - 1].r = 0;
  return p;
}

// ------------------------------------------------------------------ cor e pintura por pixel

type Lin = [number, number, number];
const lin = (hex: string): Lin => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const mixL = (a: Lin, b: Lin, t: number): Lin => (t <= 0 ? a : t >= 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
const mulL = (a: Lin, k: Lin): Lin => [a[0] * k[0], a[1] * k[1], a[2] * k[2]];
const frac = (x: number) => x - Math.floor(x);
/** perfil de meio-círculo: 0 no sulco (f = 0 ou 1), 1 no meio da mecha */
const crista = (f: number) => Math.sqrt(Math.max(0, 1 - (2 * f - 1) * (2 * f - 1)));
/** linear → byte sRGB, pela conta */
const s8Conta = (x: number) => {
  const l = clamp(x, 0, 1);
  return Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055));
};
/**
 * O mesmo byte sem a potência (01/12: eram ~400 mil potências por textura). `CORTE[b]` é o menor número
 * que dá o byte b, achado uma vez pela própria conta; `INICIO` diz de que byte começar a procurar.
 */
const N_INICIO = 4096;
const CORTE = new Float64Array(257);
const INICIO = new Uint8Array(N_INICIO + 1);
let pronta = false;
function preparaS8() {
  pronta = true;
  CORTE[0] = -Infinity;
  CORTE[256] = Infinity;
  for (let b = 1; b < 256; b++) {
    let lo = 0,
      hi = 1;
    for (;;) {
      const m = (lo + hi) / 2;
      if (m <= lo || m >= hi) break;
      if (s8Conta(m) >= b) hi = m;
      else lo = m;
    }
    CORTE[b] = hi;
  }
  for (let i = 0; i <= N_INICIO; i++) INICIO[i] = s8Conta(i / N_INICIO);
}
/** linear → byte sRGB (chame `preparaS8` antes) */
const s8 = (x: number) => {
  let b = INICIO[x <= 0 ? 0 : x >= 1 ? N_INICIO : (x * N_INICIO) | 0];
  while (x >= CORTE[b + 1]) b++;
  return b;
};
/** ruído de célula (0..1), estável */
const hash = (i: number, j: number) => frac(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
/** a luz principal vem de cima, da frente e do lado esquerdo dele (+X): o brilho pintado mora desse lado */
const luzDe = (th: number) => 0.32 + 0.68 * Math.max(0, Math.cos(th - 0.7));
/** direção unitária (yaw, pitch): a mesma parametrização de sup() */
const dirYP = (yaw: number, pitch: number) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));

/**
 * Paleta do cabelo. A malha leva a cor do BRILHO (`hi`) e a textura pinta a RAZÃO cor ÷ brilho: a
 * pintura vai do sulco (bem escuro) até o brilho (razão 1) sem trocar a cor do material — e a rampa
 * do toon segue a do cabelo claro/escuro (luma de `hi` fica do mesmo lado de 0,68 que a cor).
 */
type Paleta = { cor: string; hi: string; B: Lin; S: Lin; F: Lin; L: Lin; P: Lin; claro: boolean };
function paleta(cor: string, pele: string): Paleta {
  const claro = luma(cor) > 0.68;
  let hi = claro ? shade(cor, 0.05) : shade(cor, 0.15);
  if (!claro && luma(hi) > 0.68) hi = cor;
  const B = lin(cor);
  return {
    cor,
    hi,
    B,
    // sulco puxado pro violeta (vinil); no cabelo claro, cinza-azulado e BEM mais leve (o sulco escuro
    // no grisalho lia couve-flor)
    S: mulL(B, claro ? [0.76, 0.76, 0.86] : [0.46, 0.42, 0.56]),
    F: mulL(B, claro ? [0.88, 0.88, 0.94] : [0.74, 0.72, 0.82]),
    L: lin(hi),
    P: lin(pele || '#c98c63'),
    claro,
  };
}

/** textura pintada por pixel: `fn(u, v)` devolve a cor LINEAR; grava a razão pela cor do brilho */
function texPixel(W: number, H: number, hi: Lin, fn: (u: number, v: number, x: number, y: number) => Lin): THREE.CanvasTexture {
  if (!pronta) preparaS8();
  return canvasTex(W, H, (g) => {
    const im = g.createImageData(W, H);
    const d = im.data;
    const h0 = Math.max(1e-4, hi[0]),
      h1 = Math.max(1e-4, hi[1]),
      h2 = Math.max(1e-4, hi[2]);
    for (let y = 0; y < H; y++) {
      const v = 1 - (y + 0.5) / H;
      for (let x = 0; x < W; x++) {
        const c = fn((x + 0.5) / W, v, x, y);
        const k = (y * W + x) * 4;
        d[k] = s8(c[0] / h0);
        d[k + 1] = s8(c[1] / h1);
        d[k + 2] = s8(c[2] / h2);
        d[k + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
  });
}

/**
 * Caracóis em relevo (período 1 nos dois eixos, N×N por período, linhas desencontradas): −1..1, da
 * sombra à luz. Cada caracol é uma ESPIRAL de 1,5 volta (o "@" do cacho), girando sempre no mesmo
 * sentido e iluminada de CIMA — a luz é a mesma em todos, então a nuvem lê relevo esculpido, não estampa
 * (anéis iguais liam escama; o "C" claro/escuro sorteado lia onça).
 */
type Celulas = { x: Float64Array; y: Float64Array; R0: Float64Array; fase: Float64Array };
/** o sorteio de cada caracol, uma vez por N (01/12: eram 4 sorteios por célula, 9 células por pixel) */
const CELULAS = new Map<number, Celulas>();
function celulas(N: number): Celulas {
  let c = CELULAS.get(N);
  if (!c) {
    c = { x: new Float64Array(N * N), y: new Float64Array(N * N), R0: new Float64Array(N * N), fase: new Float64Array(N * N) };
    for (let cj = 0; cj < N; cj++)
      for (let ci = 0; ci < N; ci++) {
        const k = cj * N + ci;
        c.x[k] = (hash(ci, cj) - 0.5) * 0.3;
        c.y[k] = (hash(cj + 7, ci) - 0.5) * 0.3;
        c.R0[k] = 0.36 + 0.1 * hash(ci + 3, cj + 1);
        c.fase[k] = hash(ci, cj + 5) * TAU;
      }
    CELULAS.set(N, c);
  }
  return c;
}
function caracois(x: number, y: number, N = 3): number {
  const S = celulas(N);
  const yy = y * N,
    j = Math.floor(yy);
  const T = 1.5;
  let best = 0;
  for (let dj = -1; dj <= 1; dj++) {
    const jj = j + dj;
    const off = (((jj % 2) + 2) % 2) * 0.5;
    const i0 = Math.floor(x * N - off);
    for (let di = -1; di <= 1; di++) {
      const ii = i0 + di;
      const ci = ((ii % N) + N) % N,
        cj = ((jj % N) + N) % N;
      const kc = cj * N + ci;
      const cx = ii + off + 0.5 + S.x[kc],
        cy = jj + 0.5 + S.y[kc];
      const px = x * N - cx,
        py = yy - cy;
      const R0 = S.R0[kc],
        w = 0.085;
      // longe com folga: nem precisa da raiz
      if (px * px + py * py > (R0 + w) * (R0 + w) * 1.000001) continue;
      const rho = Math.hypot(px, py);
      if (rho > R0 + w) continue;
      // a espiral r(ψ) = R0·(0,22 + 0,78·ψ/(2πT)); o ponto procura a volta mais perto
      const fase = S.fase[kc];
      const phi = (((Math.atan2(py, px) - fase) % TAU) + TAU) % TAU;
      let dmin = 9,
        psi = 0;
      for (let k = 0; k <= 2; k++) {
        const ps = phi + TAU * k;
        if (ps > TAU * T) break;
        const r = R0 * (0.22 + (0.78 * ps) / (TAU * T));
        if (Math.abs(rho - r) < Math.abs(dmin)) {
          dmin = rho - r;
          psi = ps;
        }
      }
      // a ponta de fora da espiral afina e some
      const ww = w * (1 - smooth(0.75, 1, psi / (TAU * T)) * 0.85) * (0.6 + 0.4 * smooth(0, 1.5, psi));
      const q = dmin / ww;
      if (Math.abs(q) >= 1) continue;
      const v = clamp(1.6 * q * (py / Math.max(1e-4, rho)), -1, 1) * (1 - q * q * 0.4);
      if (Math.abs(v) > Math.abs(best)) best = v;
    }
  }
  return best;
}

// ------------------------------------------------------------------ malhas

/** normais iguais nas duas colunas da costura (anel fechado) e médias nos polos */
function solda(g: THREE.BufferGeometry, nu: number, rows: number, costura: boolean, polos: { baixo?: boolean; cima?: boolean }) {
  const N = g.attributes.normal as THREE.BufferAttribute;
  const cols = nu + 1;
  const n = new V3(),
    n2 = new V3();
  if (costura)
    for (let i = 0; i <= rows; i++) {
      const a = i * cols,
        b = i * cols + nu;
      n.fromBufferAttribute(N, a).add(n2.fromBufferAttribute(N, b)).normalize();
      N.setXYZ(a, n.x, n.y, n.z);
      N.setXYZ(b, n.x, n.y, n.z);
    }
  const polo = (i: number, dir: number) => {
    n.set(0, 0, 0);
    for (let j = 0; j <= nu; j++) n.add(n2.fromBufferAttribute(N, i * cols + j));
    if (n.lengthSq() < 1e-8) n.set(0, dir, 0);
    n.normalize();
    for (let j = 0; j <= nu; j++) N.setXYZ(i * cols + j, n.x, n.y, n.z);
  };
  if (polos.baixo) polo(0, -1);
  if (polos.cima) polo(rows, 1);
  N.needsUpdate = true;
}

/** grade (rows+1)×(nu+1) → índices com a frente pra fora (o mesmo do loft do kit) */
function malha(pos: Float32Array, uv: Float32Array, nu: number, rows: number): THREE.BufferGeometry {
  const cols = nu + 1;
  const idx: number[] = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < nu; j++) {
      const a = i * cols + j,
        b = a + 1,
        c = a + cols,
        d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** relevo de mechas numa casca: `n` mechas no círculo inteiro, sulco de profundidade `prof` */
type Relevo = {
  n: number;
  prof: number;
  /** a fase anda do topo à borda: as mechas viram pro lado (penteado varrido) */
  varre?: number;
  /** ondulação: amplitude (em mechas) e quantas ondas do topo à borda */
  onda?: number;
  ondas?: number;
  fase?: number;
  /** o relevo some perto do topo (s < calma): o redemoinho fica liso */
  calma?: number;
};
const faseDe = (R: Relevo, th: number, s: number) => (R.n * th) / TAU + (R.varre ?? 0) * s + (R.onda ?? 0) * Math.sin(TAU * (R.ondas ?? 1) * s) + (R.fase ?? 0);
const calmaDe = (R: Relevo, s: number) => smooth(0, R.calma ?? 0.2, s);

/**
 * Casca do cabelo sobre o elipsoide da cabeça. Colatitude de t0 (0 = polo) a t1; longitude `arco`
 * (a partir da `frente`, + = lado esquerdo dele) ou o anel inteiro menos a abertura do rosto (`gap`).
 * s = 0 no polo e 1 na borda; a `dobra` (lip) continua a borda pra dentro até encostar na cabeça.
 * Sem `polo`, o polo é o +Y do referencial (o comportamento de sempre).
 */
type Capa = {
  t0: number;
  t1: number;
  /** borda de baixo variando com a longitude (franja de lado, linha do cabelo) */
  t1De?: (th: number) => number;
  /** borda de CIMA variando com a longitude (a ferradura do calvo: faixa que termina redonda na frente) */
  t0De?: (th: number) => number;
  extra: number;
  gap?: number;
  arco?: [number, number];
  R?: Relevo;
  /** quanto a borda desce no meio de cada mecha (radianos de colatitude) */
  ponta?: number;
  /** multiplica a ponta por longitude (o longo sem ponta atrás, onde a cortina continua) */
  pontaDe?: (th: number) => number;
  /** ponta em bico (triângulo) em vez de redonda */
  bico?: boolean;
  /** borda virada pra dentro (0 = gume) e o quanto, por longitude (0 = sem dobra: sem traço de contorno ali) */
  lip?: number;
  lipDe?: (th: number) => number;
  /** relevo extra por ponto (os domos do couro cabeludo das tranças) */
  bump?: (th: number, s: number) => number;
  /** afina a casca até encostar na cabeça perto das pontas do arco (radianos): sem cartão na têmpora */
  bordaLado?: number;
  /** polo da casca (direção unitária no referencial) e de onde conta a longitude (th = 0) */
  polo?: THREE.Vector3;
  frente?: THREE.Vector3;
  /** a casca segue a cabeça DE VERDADE (metade de baixo com HB_BAIXO); `q` = referencial → cabeça */
  exato?: boolean;
  q?: THREE.Quaternion;
  nu?: number;
  nv?: number;
  sx?: number;
};
const NL = 3;
const arcoDe = (C: Capa): [number, number] => C.arco ?? [(C.gap ?? 0) / 2, TAU - (C.gap ?? 0) / 2];

type Eixos = { P: THREE.Vector3; T0: THREE.Vector3; T1: THREE.Vector3 };
function eixos(C: Capa): Eixos {
  const P = (C.polo ?? Y).clone().normalize();
  const ref = (C.frente ?? new V3(0, 0, 1)).clone();
  const T0 = ref.addScaledVector(P, -ref.dot(P)).normalize();
  return { P, T0, T1: new V3().crossVectors(P, T0) };
}
const dirE = (E: Eixos, theta: number, th: number, o: THREE.Vector3) => {
  const st = Math.sin(theta);
  return o.set(0, 0, 0).addScaledVector(E.P, Math.cos(theta)).addScaledVector(E.T0, st * Math.cos(th)).addScaledVector(E.T1, st * Math.sin(th));
};
/** direção (no referencial) → ponto da casca com folga e */
function noElip(C: Capa, d: THREE.Vector3, e: number, o: THREE.Vector3, qi?: THREE.Quaternion) {
  const sx = C.sx ?? 1;
  if (!C.exato) return o.set(d.x * (HA + e) * sx, d.y * (HB + e), d.z * (HC + e));
  o.copy(d);
  if (C.q) o.applyQuaternion(C.q);
  const hb = o.y < 0 ? HB_BAIXO : HB;
  o.set(o.x * (HA + e) * sx, o.y * (hb + e), o.z * (HC + e));
  if (C.q) o.applyQuaternion(qi ?? C.q.clone().invert());
  return o;
}
/** coordenadas polares (th, colatitude) de uma direção no referencial da capa */
const aPolar = (E: Eixos, d: THREE.Vector3) => ({ th: Math.atan2(d.dot(E.T1), d.dot(E.T0)), t: Math.acos(clamp(d.dot(E.P) / d.length(), -1, 1)) });

/**
 * A linha do cabelo numa capa polar: pra cada longitude, a colatitude em que o meridiano sai do cabelo
 * (o pitch fica abaixo de `pitchDe(yaw)`, medido na cabeça). Tabela de 360 longitudes.
 */
function linhaPolar(C: Capa, pitchDe: (yaw: number) => number, n = 360): (th: number) => number {
  const E = eixos(C);
  const d = new V3();
  const dentro = (t: number, th: number) => {
    dirE(E, t, th, d);
    if (C.q) d.applyQuaternion(C.q);
    return Math.asin(clamp(d.y, -1, 1)) > pitchDe(Math.atan2(d.x, d.z));
  };
  const tab = new Float32Array(n + 1);
  for (let k = 0; k <= n; k++) {
    const th = (k / n) * TAU;
    let a = C.t0 + 0.004,
      b = a;
    if (!dentro(a, th)) {
      tab[k] = a;
      continue;
    }
    while (b < 3.1 && dentro(b, th)) {
      a = b;
      b += 0.03;
    }
    for (let it = 0; it < 8; it++) {
      const m = (a + b) / 2;
      if (dentro(m, th)) a = m;
      else b = m;
    }
    tab[k] = (a + b) / 2;
  }
  return (th: number) => {
    const x = (((th / TAU) % 1) + 1) % 1 * n;
    const i = Math.floor(x),
      f = x - i;
    return tab[i] + (tab[Math.min(n, i + 1)] - tab[i]) * f;
  };
}

function geoCapa(C: Capa): THREE.BufferGeometry {
  const nu = C.nu ?? 72,
    nv = C.nv ?? 20,
    nl = C.lip ? NL : 0,
    rows = nv + nl,
    cols = nu + 1;
  const [a0, a1] = arcoDe(C);
  const E = eixos(C);
  const qi = C.q ? C.q.clone().invert() : undefined;
  const aberto = !!(C.arco || C.gap);
  const pos = new Float32Array((rows + 1) * cols * 3);
  const uv = new Float32Array((rows + 1) * cols * 2);
  const d = new V3(),
    o = new V3();
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= nu; j++) {
      const u = j / nu,
        th = a0 + u * (a1 - a0);
      let s = 1,
        w = 0;
      if (i >= nl) s = 1 - (i - nl) / nv;
      else w = 1 - i / nl;
      // (numa casca que nasce no polo, perto dele o arco é curto e a afinação vira parede: um tique
      // preto no alto. Lá ela só entra da metade de cima pra baixo)
      let lado = aberto && C.bordaLado ? smooth(0, C.bordaLado, Math.min(th - a0, a1 - th)) : 1;
      if (C.t0 < 0.3) lado = 1 - (1 - lado) * smooth(0.12, 0.38, s);
      let dd = 0,
        tip = 0;
      if (C.R && C.R.n) {
        dd = C.R.prof * crista(frac(faseDe(C.R, th, s))) * calmaDe(C.R, s);
        const fb = frac(faseDe(C.R, th, 1));
        tip = C.bico ? Math.pow(1 - Math.abs(2 * fb - 1), 1.3) : Math.pow(crista(fb), 1.5);
      }
      tip *= (C.pontaDe ? C.pontaDe(th) : 1) * lado;
      const tEnd = (C.t1De ? C.t1De(th) : C.t1) + (C.ponta ?? 0) * tip;
      const tIni = C.t0De ? C.t0De(th) : C.t0;
      let theta = tIni + (tEnd - tIni) * s;
      let e = C.extra + dd + (C.bump ? C.bump(th, s) : 0);
      // perto da abertura do rosto a casca desce até quase encostar (a borda não vira cartão)
      e = 0.004 + (e - 0.004) * lado;
      if (w > 0) {
        // dobra: um quarto de círculo de raio = a folga, da borda até a cabeça
        const lk = (C.lip ?? 1) * (C.lipDe ? C.lipDe(th) : 1);
        const k = Math.sin((w * Math.PI) / 2);
        theta = tEnd + (lk * e * k) / 0.36;
        const ef = e * Math.cos((w * Math.PI) / 2) + 0.003 * k;
        e = e + (ef - e) * Math.min(1, lk / 0.5);
      }
      noElip(C, dirE(E, theta, th, d), e, o, qi);
      const k3 = (i * cols + j) * 3;
      pos[k3] = o.x;
      pos[k3 + 1] = o.y;
      pos[k3 + 2] = o.z;
      uv[(i * cols + j) * 2] = u;
      uv[(i * cols + j) * 2 + 1] = i / rows;
    }
  const g = malha(pos, uv, nu, rows);
  solda(g, nu, rows, !aberto, { cima: C.t0 < 1e-3 });
  return g;
}

/** a pintura de uma capa (mesma fase do relevo): sulco, fios, brilho em anel, risca e o extra do penteado */
type Tinta = {
  /** s do anel de brilho (undefined = sem brilho) e meia-largura */
  faixa?: number;
  larg?: number;
  fios?: boolean;
  /** risca (repartido): longitude e até onde desce (s) */
  risca?: { th: number; ate: number };
  /** `x` = a coluna da textura (o ângulo `th` é sempre o mesmo nela) */
  mais?: (th: number, s: number, w: number, c: Lin, px: number, x: number) => Lin;
};
function pintaCapa(P: Paleta, C: Capa, T: Tinta = {}, W = 512, Hh = 256): THREE.CanvasTexture {
  const [a0, a1] = arcoDe(C);
  const nv = C.nv ?? 20,
    nl = C.lip ? NL : 0,
    rows = nv + nl;
  const R = C.R;
  // pixels por unidade de fase (largura de uma mecha na textura) e por radiano
  const pxF = R && R.n ? (W * TAU) / (R.n * (a1 - a0)) : 1;
  const pxTh = W / (a1 - a0);
  // o sulco do cabelo claro é mais raso (sombra funda no cinza/branco lia couve-flor)
  const kS = P.claro ? 0.6 : 1;
  // (01/12) o que só depende da coluna (o ângulo) ou da linha (a altura) é calculado uma vez, e a mistura
  // não cria um vetor por pincelada. As contas são as mesmas, na mesma ordem: os pixels saem iguais.
  const temR = !!(R && R.n);
  const ths = new Float64Array(W),
    luz = new Float64Array(W),
    fTh = new Float64Array(W),
    offs = new Float64Array(W),
    largs = new Float64Array(W);
  const alt = T.larg ?? 0.09;
  for (let x = 0; x < W; x++) {
    const th = a0 + ((x + 0.5) / W) * (a1 - a0);
    ths[x] = th;
    luz[x] = luzDe(th);
    if (temR) fTh[x] = (R!.n * th) / TAU;
    // anel de brilho CONTÍNUO: altura e largura variam devagar com a longitude e ele estreita nos
    // sulcos (quebrado pelas mechas, sem virar fila de lentes iguais — isso lia strass)
    offs[x] = 0.03 * Math.sin(2 * th + 1.3) + 0.018 * Math.sin(5 * th + 0.4);
    largs[x] = alt * (0.78 + 0.3 * Math.sin(3 * th + 2.1));
  }
  const { B, S, F, L } = P;
  const comFios = T.fios !== false && pxF > 9;
  const cor: Lin = [0, 0, 0];
  let r = 0,
    g = 0,
    b = 0;
  const mistura = (c: Lin, k: number) => {
    if (k <= 0) return;
    if (k >= 1) {
      r = c[0];
      g = c[1];
      b = c[2];
    } else {
      r = r + (c[0] - r) * k;
      g = g + (c[1] - g) * k;
      b = b + (c[2] - b) * k;
    }
  };
  // os valores da linha atual
  let linha = -1,
    s = 1,
    w = 0,
    cal = 1,
    varre = 0,
    onda = 0,
    noAnel = false;
  return texPixel(W, Hh, P.L, (_u, v, x, y) => {
    if (y !== linha) {
      linha = y;
      const vi = v * rows;
      s = vi >= nl ? 1 - (vi - nl) / nv : 1;
      w = vi >= nl ? 0 : 1 - vi / nl;
      if (temR) {
        cal = 0.3 + 0.7 * calmaDe(R!, s);
        varre = (R!.varre ?? 0) * s;
        onda = (R!.onda ?? 0) * Math.sin(TAU * (R!.ondas ?? 1) * s);
        // fora desta faixa de altura o anel de brilho não pinta nada (|off| ≤ 0,048 e larg ≤ 1,08 · alt)
        noAnel = T.faixa !== undefined && Math.abs(s - T.faixa) <= 0.049 + Math.max(1e-3, 1.09 * alt);
      }
    }
    const th = ths[x];
    r = B[0];
    g = B[1];
    b = B[2];
    if (temR) {
      const f = frac(fTh[x] + varre + onda + (R!.fase ?? 0));
      const dg = Math.min(f, 1 - f) * pxF; // distância ao sulco em px
      // meio-tom largo + sulco fino
      mistura(S, kS * (0.5 * (1 - smooth(0, 0.3 * pxF, dg)) + 0.45 * (1 - smooth(0.6, 2.2, dg))) * cal);
      if (comFios) {
        const fio = Math.max(1 - smooth(0.35, 1.2, Math.abs(f - 0.34) * pxF), 1 - smooth(0.35, 1.2, Math.abs(f - 0.67) * pxF));
        mistura(F, 0.5 * fio * cal);
      }
      if (noAnel) {
        const larg = largs[x] * (0.62 + 0.38 * crista(f));
        const band = 1 - smooth(0.5, 1, Math.abs(s - T.faixa! - offs[x]) / Math.max(1e-3, larg));
        mistura(L, 0.7 * band * luz[x] * cal);
      }
    } else if (T.faixa !== undefined) {
      const dz = Math.abs(s - T.faixa);
      mistura(L, 0.6 * (1 - smooth((T.larg ?? 0.05) * 0.5, T.larg ?? 0.05, dz)) * luz[x]);
    }
    if (T.risca && s < T.risca.ate) {
      const d = Math.abs(th - T.risca.th) * pxTh * Math.max(0.15, Math.sin(Math.max(0.05, s) * 1.4));
      mistura(mixL(S, P.P, 0.45), (1 - smooth(0.8, 2.2, d)) * smooth(0.0, 0.08, s) * (1 - smooth(T.risca.ate - 0.1, T.risca.ate, s)));
    }
    if (T.mais) {
      const c = T.mais(th, s, w, [r, g, b], pxTh, x);
      r = c[0];
      g = c[1];
      b = c[2];
    }
    if (w > 0) mistura(S, 0.55 * w * kS);
    cor[0] = r;
    cor[1] = g;
    cor[2] = b;
    return cor;
  });
}

/** mecha solta: gota com vinco (ou gomos torcidos), ponta que curva (x local) e dobra (z local, pra fora) */
type OpMecha = { sulco?: number; lobos?: number; torce?: number; curva?: number; dobra?: number; nu?: number; nv?: number; perfil?: Perfil; rt?: number };
/** rabo de cavalo: fino no elástico, estufa logo abaixo e afina até a ponta */
function perfilRabo(r0: number, rMax: number, len: number): Perfil {
  const p: Perfil = [];
  const n = 6;
  for (let i = n; i >= 0; i--) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: r0 * Math.sin(a), r: r0 * Math.cos(a) });
  }
  const m = 16;
  for (let i = 1; i <= m; i++) {
    const u = i / m;
    // cheio até perto do fim e a ponta redonda (afinar reto desde o meio lia "cenoura")
    const r = u < 0.3 ? r0 + (rMax - r0) * smooth(0, 0.3, u) : rMax * Math.pow(Math.max(0, 1 - Math.pow((u - 0.3) / 0.7, 2.2)), 0.55);
    p.push({ y: -len * u, r });
  }
  p[0].r = 0;
  p[p.length - 1].r = 0;
  return p;
}
function geoMecha(r: number, len: number, o: OpMecha = {}): THREE.BufferGeometry {
  const nu = o.nu ?? 18,
    nv = o.nv ?? 20;
  const g = torno(o.perfil ?? perfilMecha(r, len, o.rt), nu, nv);
  const P = g.attributes.position as THREE.BufferAttribute;
  const sul = o.sulco ?? 0.2,
    lob = o.lobos ?? 1,
    tor = o.torce ?? 0;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i),
      z = P.getZ(i);
    const y = P.getY(i);
    const t = clamp(-y / len, 0, 1);
    const a = Math.atan2(x, z);
    const em = y < 0 ? 1 - 0.6 * t * t : 1 - smooth(0, r, y);
    let vinco = 0;
    for (let m = 0; m < lob; m++) {
      let da = a - ((m * TAU) / lob + tor * t);
      da = Math.atan2(Math.sin(da), Math.cos(da));
      vinco += Math.exp(-(da * da) / 0.11);
    }
    const k = 1 - sul * Math.min(1, vinco) * em;
    x *= k;
    z *= k;
    x += (o.curva ?? 0) * len * t * t;
    z += (o.dobra ?? 0) * len * t * t;
    P.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  solda(g, nu, nv, true, { baixo: true, cima: true });
  return g;
}

/**
 * Mecha ao longo de uma CURVA (a onda do ondulado, o cacho na testa): seção achatada contra a cabeça
 * (`fora` = a normal na raiz), vinco por fora, raiz redonda e ponta redonda. u em volta (0,5 = fora), v
 * da ponta (0) à raiz (0,72) — a mesma pintura da mecha solta (texMecha).
 */
function geoMechaCurva(pts: THREE.Vector3[], r: number, fora: THREE.Vector3, o: { rt?: number; achata?: number; sulco?: number; nu?: number; nv?: number } = {}): THREE.BufferGeometry {
  const nu = o.nu ?? 14,
    nv = o.nv ?? 28,
    cols = nu + 1;
  const cv = new THREE.CatmullRomCurve3(pts);
  const L = cv.getLength();
  const rt = (o.rt ?? 0.42) * r,
    ach = o.achata ?? 0.6,
    sul = o.sulco ?? 0.18;
  const pos = new Float32Array((nv + 1) * cols * 3);
  const uv = new Float32Array((nv + 1) * cols * 2);
  const N = fora.clone().normalize(),
    B = new V3(),
    T = new V3(),
    c = new V3();
  for (let i = 0; i <= nv; i++) {
    const t = i / nv;
    cv.getPointAt(t, c);
    cv.getTangentAt(t, T);
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(T, N);
    const x = t * L;
    const corpo = rt + (r - rt) * Math.pow(1 - t, 1.15) * (1 + 0.25 * Math.sin(Math.PI * t));
    const ini = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, x / (0.8 * r)), 2)));
    const fim = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, (L - x) / rt), 2)));
    const rad = corpo * ini * fim;
    for (let j = 0; j <= nu; j++) {
      const a = (j / nu) * TAU - Math.PI;
      const k = 1 - sul * Math.exp(-(a * a) / 0.11);
      const q = (i * cols + j) * 3;
      const ca = Math.cos(a) * rad * k * ach,
        sa = Math.sin(a) * rad * k;
      pos[q] = c.x + N.x * ca + B.x * sa;
      pos[q + 1] = c.y + N.y * ca + B.y * sa;
      pos[q + 2] = c.z + N.z * ca + B.z * sa;
      uv[(i * cols + j) * 2] = j / nu;
      uv[(i * cols + j) * 2 + 1] = (1 - t) * 0.72;
    }
  }
  const g = malha(pos, uv, nu, nv);
  solda(g, nu, nv, true, { baixo: true, cima: true });
  return g;
}

/** pintura da mecha solta (u em volta, a = 0 na frente; v do bico (0) ao topo (1)) */
function texMecha(P: Paleta, lobos = 1, torce = 0, vTopo = 0.72): THREE.CanvasTexture {
  return texPixel(128, 256, P.L, (u, v) => {
    const a = (u - 0.5) * TAU;
    const t = clamp(1 - v / vTopo, 0, 1);
    let dmin = 9;
    for (let m = 0; m < lobos; m++) {
      let da = a - ((m * TAU) / lobos + torce * t);
      da = Math.atan2(Math.sin(da), Math.cos(da));
      dmin = Math.min(dmin, Math.abs(da));
    }
    const meio = Math.PI / lobos; // distância máxima ao vinco
    const kS = P.claro ? 0.6 : 1;
    let c = P.B;
    // vinco escuro e meio-tom em volta
    c = mixL(c, P.S, kS * 0.8 * (1 - smooth(0.04, 0.2, dmin)) * smooth(1.0, 0.9, v));
    c = mixL(c, P.S, kS * 0.28 * (1 - smooth(0.1, 0.6, dmin / meio)));
    // fios
    const fio = 1 - smooth(0.02, 0.06, Math.abs(dmin - meio * 0.5));
    c = mixL(c, P.F, 0.45 * fio * (v < 0.95 ? 1 : 0));
    // brilho: um traço comprido no sentido da mecha, dos dois lados do vinco (lente em pé)
    const dv = (v - vTopo * 0.7) / (0.2 * vTopo);
    const meia = 0.3 * meio * (1 - Math.pow(Math.min(1, Math.abs(dv)), 1.6));
    const lente = smooth(-0.6, 0.9, (meia - Math.abs(dmin - meio * 0.5)) * (128 / TAU));
    c = mixL(c, P.L, 0.85 * lente * (0.55 + 0.45 * Math.cos(a - 0.5)));
    // ponta e costas mais escuras (meio-tom)
    c = mixL(c, P.S, kS * 0.3 * (1 - smooth(0, 0.22, v)));
    c = mixL(c, P.S, kS * 0.35 * smooth(1.9, 2.8, Math.abs(a)));
    return c;
  });
}

/** soldar por posição (sem UV) — normais lisas nas costuras do toro e da esfera */
function lisa(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-5);
  g.dispose();
  m.computeVertexNormals();
  return m;
}

/** elástico franzido (scrunchie): toro com o tubo pulsando em gomos */
function geoFranzido(R: number, t: number, n = 13): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(R, t, 10, 64);
  const P = g.attributes.position as THREE.BufferAttribute;
  const p = new V3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    const a = Math.atan2(p.y, p.x);
    const cx = R * Math.cos(a),
      cy = R * Math.sin(a);
    const k = 1 + 0.26 * Math.sin(n * a) * Math.sin(n * a) - 0.08;
    P.setXYZ(i, cx + (p.x - cx) * k, cy + (p.y - cy) * k, p.z * k);
  }
  return lisa(g);
}

/** punho dourado das tranças: cilindro com um aro em cada borda (eixo Y, centrado) */
function geoPunho(rb: number, h: number, nu = 10): THREE.BufferGeometry {
  const p: Perfil = [{ y: h / 2, r: 0 }];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const y = h / 2 - (h * i) / n;
    const aro = Math.max(...[-0.34, 0.34].map((c) => Math.exp(-Math.pow((y / h - c) / 0.12, 2))));
    p.push({ y, r: rb * (0.9 + 0.12 * aro) * (i === 0 || i === n ? 0.94 : 1) });
  }
  p.push({ y: -h / 2, r: 0 });
  return torno(p, nu, 10);
}

/** coque em novelo: esfera unitária com sulco em espiral (u/v da esfera seguem pra pintura) */
const faseCoque = (u: number, v: number) => frac(u * 1.0 + (1 - v) * 4.2);
function geoCoque(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 40, 26);
  const P = g.attributes.position as THREE.BufferAttribute;
  const U = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const k = 1 - 0.075 * (1 - crista(faseCoque(U.getX(i), U.getY(i))));
    P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k);
  }
  g.computeVertexNormals();
  solda(g, 40, 26, true, { baixo: true, cima: true });
  return g;
}

/** bola de cachos com UV SEM POLO à vista: projeção estereográfica a partir do −Z (o lado que encosta na cabeça) */
function geoBolaCacho(k = 1.5): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 16, 11);
  const P = g.attributes.position as THREE.BufferAttribute;
  const U = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const z = P.getZ(i);
    const m = k / Math.max(0.12, 1 + z);
    U.setXY(i, P.getX(i) * m, P.getY(i) * m);
  }
  return g;
}

/** cacho em mola (o cacheado: na borda de baixo) */
function geoCacho(rh: number, len: number, voltas: number, rt: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const N = Math.round(voltas * 10);
  for (let k = 0; k <= N; k++) {
    const t = k / N,
      a = voltas * TAU * t,
      rr = rh * (1 - 0.35 * t);
    pts.push(new V3(rr * Math.cos(a), -len * t, rr * Math.sin(a)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, rt, 6, false);
}

// ------------------------------------------------------------------ tranças (o elemento vitrine)

/**
 * Gomos de uma trança de 3 mechas: em cada lado (a > 0 e a < 0) os gomos sobem em diagonal da costura
 * do meio até a borda — "V" na frente E atrás, "<" de perfil —, e um lado vai defasado meio passo do
 * outro. Com a diagonal dando a volta inteira lia corda torcida, não trança.
 * sp = posição em passos; a = ângulo em volta (0 = de frente pra fora, ±π = encostado).
 */
const faseTranca = (sp: number, a: number) => {
  const q = Math.abs(a);
  const qq = Math.min(q, Math.PI - q); // distância à costura (da frente ou de trás)
  return frac(sp + 0.5 * (qq / (Math.PI / 2)) + (a >= 0 ? 0 : 0.5));
};
function raioTranca(sp: number, a: number) {
  const q = Math.abs(a);
  const g = Math.pow(Math.sin(Math.PI * faseTranca(sp, a)), 0.55);
  const cost = Math.exp(-(q * q) / 0.09) + Math.exp(-((Math.PI - q) * (Math.PI - q)) / 0.09);
  return (0.78 + 0.3 * g) * (1 - 0.14 * cost);
}
function geoTranca(curva: THREE.Curve<THREE.Vector3>, r: number, passo: number, fora: THREE.Vector3, o: { nu?: number; porPasso?: number; afina?: number; ini?: number } = {}): THREE.BufferGeometry {
  const nu = o.nu ?? 8,
    pp = o.porPasso ?? 3;
  const L = curva.getLength();
  const nP = Math.max(2, Math.round(L / passo));
  const nv = nP * pp,
    cols = nu + 1;
  const pos = new Float32Array((nv + 1) * cols * 3);
  const uv = new Float32Array((nv + 1) * cols * 2);
  const N = new V3(),
    B = new V3(),
    T = new V3(),
    c = new V3();
  const t0 = o.ini ?? 0.04;
  for (let i = 0; i <= nv; i++) {
    const t = i / nv;
    curva.getPointAt(t, c);
    curva.getTangentAt(t, T);
    // referencial transportado (sem torcer): começa com N = "pra fora" da cabeça
    if (i === 0) N.copy(fora);
    N.addScaledVector(T, -N.dot(T)).normalize();
    B.crossVectors(T, N);
    const sp = t * nP;
    // a raiz fecha redonda e FINA (nasce dentro do couro cabeludo)
    const ini = Math.pow(Math.sin((Math.PI / 2) * Math.min(1, t / t0)), 0.6);
    const k = (1 - (o.afina ?? 0) * smooth(0.8, 1, t)) * ini;
    for (let j = 0; j <= nu; j++) {
      const a = (j / nu) * TAU - Math.PI;
      const rad = r * raioTranca(sp, a) * k;
      const q = (i * cols + j) * 3;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      pos[q] = c.x + (N.x * ca + B.x * sa) * rad;
      pos[q + 1] = c.y + (N.y * ca + B.y * sa) * rad;
      pos[q + 2] = c.z + (N.z * ca + B.z * sa) * rad;
      uv[(i * cols + j) * 2] = j / nu;
      uv[(i * cols + j) * 2 + 1] = sp;
    }
  }
  const g = malha(pos, uv, nu, nv);
  solda(g, nu, nv, true, { baixo: true });
  return g;
}
/** um passo da trança pintado (repete ao longo): sulco entre gomos, costura do meio, brilho no alto do gomo */
function texTranca(P: Paleta): THREE.CanvasTexture {
  const t = texPixel(64, 128, P.L, (u, v) => {
    const a = u * TAU - Math.PI,
      q = Math.abs(a);
    const f = faseTranca(v, a);
    let c = P.B;
    // sombra embaixo de cada gomo, sulco escuro entre eles
    c = mixL(c, P.S, 0.4 * smooth(0.55, 0.95, f));
    c = mixL(c, P.S, 0.9 * (1 - smooth(0.02, 0.1, Math.min(f, 1 - f))));
    const cost = Math.exp(-(q * q) / 0.03) + Math.exp(-((Math.PI - q) * (Math.PI - q)) / 0.03);
    c = mixL(c, P.S, 0.75 * cost);
    // um fio fino na diagonal de cada gomo
    c = mixL(c, P.F, 0.5 * (1 - smooth(0.015, 0.04, Math.abs(f - 0.55))));
    // brilho: traço no alto do gomo, no meio de cada meia-face (os dois braços do V acendem)
    const qq = Math.min(q, Math.PI - q);
    const br = (1 - smooth(0.06, 0.11, Math.abs(f - 0.27))) * smooth(0.14, 0.34, qq) * (1 - smooth(1.15, 1.5, qq));
    c = mixL(c, P.L, 0.95 * br * (q < Math.PI / 2 ? 1 : 0.55));
    return c;
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** geometrias soltas → uma só (a mesma malha de material; menos chamadas de desenho) */
function junta(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const m = mergeGeometries(gs, false);
  gs.forEach((g) => g.dispose());
  if (!m) throw new Error('cabelo: geometrias incompatíveis');
  return m;
}

// ------------------------------------------------------------------ linhas do cabelo (pitch por yaw)

/** linha do cabelo das tranças: alta na testa, desce na têmpora, contorna a orelha e vai até a nuca baixa */
const LINHA_TRANCAS = curva([
  [0, 0.6],
  [0.45, 0.62],
  [0.9, 0.46],
  [1.2, 0.27],
  [1.52, 0.16],
  [1.85, 0.0],
  [2.2, -0.3],
  [2.7, -0.6],
  [Math.PI, -0.7],
]);
/** cabelo PRESO (rabo, coque): bico no meio da testa, entradas nas têmporas, costeleta, a orelha livre */
const LINHA_PRESA = curva([
  [0, 0.5],
  [0.28, 0.56],
  [0.72, 0.66],
  [1.0, 0.48],
  [1.22, 0.24],
  [1.36, 0.12],
  [1.52, 0.17],
  [1.75, 0.06],
  [2.2, -0.28],
  [2.7, -0.48],
  [Math.PI, -0.55],
]);
/** cabelo raspado (fade, raspado): testa reta, o "L" do barbeiro na têmpora, costeleta curta, a nuca */
const LINHA_RASPADA = curva([
  [0, 0.56],
  [0.6, 0.56],
  [0.95, 0.47],
  [1.1, 0.34],
  [1.24, 0.06],
  [1.4, 0.06],
  [1.56, 0.17],
  [1.8, 0.0],
  [2.3, -0.33],
  [Math.PI, -0.52],
]);
const porYaw = (L: (x: number) => number) => (yaw: number) => L(Math.abs(yaw));

// ------------------------------------------------------------------ o penteado

/** os penteados que pintam a cor da pele (o couro raspado, a risca das tranças): só neles a pele entra na chave */
const PINTA_PELE = ['fade', 'raspado', 'trancas'];

export function montaCabelo(K: Kit, head: THREE.Group, id: string, cor: string, chapeu: string, molas: Mola[]): { vol: number; frame: THREE.Group | null } {
  const sob = CHAPEUS_CHEIOS.includes(chapeu);
  const tilt = CHAPEU_INC[chapeu] ?? -0.18;
  const bandY = FAIXA_Y[chapeu] ?? 0.06;
  // referencial: no chapéu, tudo é montado girado pra faixa ficar horizontal em y = bandY
  const F = grp(head, 0, 0, 0, 'cabeloRef');
  if (sob) F.rotation.x = tilt;
  F.updateMatrix();
  const qF = sob ? F.quaternion.clone() : undefined;
  const H = new THREE.Group();
  F.add(H);
  // (nos outros penteados a pintura nem recebe a pele, então não tem como depender dela)
  const peleP = PINTA_PELE.includes(id) ? K.corPele : '';
  const P = paleta(cor, peleP);
  // as pinturas deste penteado, na ordem em que são pedidas, divididas com os outros bonecos: tudo o que
  // muda os pixels é o penteado, a cor, o chapéu (a versão sob chapéu e a da faixa) e, em alguns, a pele
  const chaveP = `cabelo|${id}|${cor}|${chapeu}|${peleP}|`;
  let nP = 0;
  const pintura = (pinta: () => THREE.Texture) => K.compartilha(chaveP + nP++, pinta);
  const c1 = cor;
  const lado2 = { side: THREE.DoubleSide, rampa: 'cabelo' as const };
  // ângulo polar (a partir do topo) da faixa no referencial do chapéu
  const thBand = Math.acos(Math.max(-1, Math.min(1, bandY / HB)));
  /** pitch da faixa num yaw (no referencial do chapéu, a faixa é horizontal) */
  const pBand = Math.asin(Math.max(-1, Math.min(1, bandY / HB)));
  let _tm: THREE.Texture | null = null;
  const tm = () => (_tm ??= pintura(() => texMecha(P)));

  /** capa esculpida (relevo + pintura na mesma fase) */
  const capa = (C: Capa, T: Tinta = {}, W = 512, Hh = 256, ol = true) => {
    const m = K.mesh(geoCapa(C), P.hi, { ...lado2, map: pintura(() => pintaCapa(P, C, T, W, Hh)), ol });
    H.add(m);
    return m;
  };
  /** capa polar: a borda é a linha do cabelo (pitch por yaw, medida na cabeça) */
  const capaPolar = (C: Capa, pitchDe: (yaw: number) => number, T: Tinta = {}, W = 512, Hh = 256) => {
    C.exato = true;
    if (qF) C.q = qF;
    C.t1De = linhaPolar(C, pitchDe);
    return { m: capa(C, T, W, Hh), C };
  };
  /** mecha solta (gota com vinco, PONTA REDONDA) pendurada da superfície (yaw, pitch), achatada contra a cabeça; `incl` abre pro lado */
  const gota = (yaw: number, pitch: number, r: number, len: number, incl = 0, out = 0.006, achata = 0.62, pai: THREE.Object3D = H, op: OpMecha = {}, ol = true) => {
    const m = K.mesh(geoMecha(r, len, op), P.hi, { map: tm(), rampa: 'cabelo', ol });
    const p = sup(yaw, pitch, out);
    const n = normalSup(p);
    m.position.copy(p);
    // eixo local: +Y ao longo da mecha (pra cima), Z = normal da cabeça (achatada contra ela)
    const desce = new V3(0, -1, 0).addScaledVector(n, -n.dot(new V3(0, -1, 0))).normalize();
    const dir = desce.clone().applyAxisAngle(n, incl);
    const yL = dir.clone().negate();
    const xL = new V3().crossVectors(yL, n).normalize();
    const zL = new V3().crossVectors(xL, yL).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xL, yL, zL));
    m.scale.set(1, 1, achata);
    pai.add(m);
    return m;
  };
  /** mecha ao longo de uma curva (yaw, pitch, folga) pela superfície; a raiz nasce dentro da casca */
  const mechaCurva = (pts: [number, number, number][], r: number, o: { rt?: number; achata?: number; sulco?: number } = {}, ol = true, pai: THREE.Object3D = H) => {
    const vs = pts.map(([y, p, e]) => sup(y, p, e));
    const m = K.mesh(geoMechaCurva(vs, r, normalSup(vs[0]), o), P.hi, { map: tm(), rampa: 'cabelo', ol });
    pai.add(m);
    return m;
  };
  /** franja sob a aba: mechas em gota logo abaixo da faixa, na frente (finas: sem contorno) */
  const franjaSob = (n: number, larg: number, alt: number) => {
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      gota(k * larg, pBand - 0.02, 0.06, Math.max(0.07, alt * HB * 0.9), -k * 0.18, 0.01, 0.5, H, { curva: -k * 0.12, sulco: 0.16, rt: 0.5 }, false);
    }
  };
  /** elástico franzido */
  const elastico = (R: number, t: number, corE = '#ff6b7a') => K.mesh(geoFranzido(R, t), corE);
  let vol = 0.035;

  if (id === 'curto' || id === 'ondulado' || id === 'grisalho') {
    const ond = id === 'ondulado';
    if (!sob) {
      // a silhueta do v5: calota lisa no redemoinho, gomos LONGOS de um nível só varrendo pra frente;
      // a borda da frente fica embaixo da franja (sem ponta: dois níveis de lóbulo liam escama)
      const RT: Relevo = ond ? { n: 12, prof: 0.02, varre: 0.3, onda: 0.18, ondas: 1.1, calma: 0.32 } : { n: 13, prof: 0.012, varre: 0.42, calma: 0.38 };
      const top = capa({ t0: 0, t1: Math.PI * 0.5, extra: 0.03, R: RT, lip: 1, nu: 104, nv: 18 }, { faixa: 0.48, larg: 0.1 });
      top.rotation.x = -0.42;
      if (!ond) {
        // a franja DE LADO (o topete do v5): 4 mechas gordas deitadas na diagonal, a de fora maior
        const fr: [number, number, number, number, number][] = [
          // yaw, pitch, r, len, incl
          [0.42, 0.66, 0.078, 0.2, 0.95],
          [0.12, 0.7, 0.085, 0.24, 1.0],
          [-0.2, 0.68, 0.085, 0.25, 1.05],
          [-0.5, 0.6, 0.075, 0.2, 1.15],
        ];
        fr.forEach(([y, p, r, l, inc], i) => gota(y, p, r, l, inc, 0.036 + 0.004 * (i % 2), 0.5, H, { curva: -0.1, dobra: 0.08, sulco: 0.2, rt: 0.5 }));
      } else {
        // o CACHO NA TESTA (o do v5) e duas mechas em onda caindo de lado, com a ponta virando
        mechaCurva(
          [
            [-0.12, 0.74, 0.03],
            [-0.24, 0.6, 0.05],
            [-0.36, 0.47, 0.056],
            [-0.5, 0.42, 0.06],
            [-0.58, 0.5, 0.062],
            [-0.5, 0.57, 0.064],
          ],
          0.062,
          { rt: 0.45, achata: 0.62 },
        );
        mechaCurva(
          [
            [0.32, 0.76, 0.03],
            [0.24, 0.62, 0.05],
            [0.3, 0.5, 0.056],
            [0.2, 0.42, 0.06],
            [0.1, 0.44, 0.062],
          ],
          0.058,
          { rt: 0.45, achata: 0.62 },
        );
        mechaCurva(
          [
            [0.08, 0.78, 0.03],
            [-0.02, 0.64, 0.052],
            [0.06, 0.53, 0.058],
            [-0.04, 0.45, 0.062],
          ],
          0.05,
          { rt: 0.5, achata: 0.6 },
        );
        // as ondas dos lados: S descendo na têmpora, ponta virando pra fora (sem contorno: é detalhe)
        for (const s of [-1, 1])
          mechaCurva(
            [
              [s * 0.86, 0.5, 0.02],
              [s * 0.96, 0.4, 0.05],
              [s * 0.9, 0.28, 0.055],
              [s * 0.99, 0.16, 0.06],
              [s * 1.06, 0.08, 0.075],
            ],
            0.048,
            { rt: 0.5, achata: 0.6 },
            false,
          );
      }
    } else {
      franjaSob(3, 0.24, 0.12);
    }
    // laterais e nuca (abaixo da faixa quando sob chapéu): mechas curtas com as pontas da nuca; o
    // ondulado vira a ponta pra FORA (a borda abre) em vez de pra dentro
    const t0 = sob ? thBand + 0.03 : Math.PI * 0.32;
    const t1 = Math.PI * (ond ? 0.68 : sob ? 0.6 : 0.62);
    const nuca = capa(
      {
        t0,
        t1,
        extra: ond ? 0.03 : 0.022,
        gap: 2.5,
        R: { n: ond ? 12 : 16, prof: ond ? 0.016 : 0.01, onda: ond ? 0.16 : 0, ondas: 1, calma: 0.12 },
        ponta: ond ? 0.13 : 0.08,
        lip: ond ? 0.5 : 1,
        bump: ond ? (_th, s) => 0.028 * smooth(0.55, 1, s) : undefined,
        bordaLado: 0.22,
        nu: 88,
        nv: 12,
      },
      { faixa: ond ? 0.35 : undefined, larg: 0.08 },
    );
    if (!sob) nuca.rotation.x = -0.12;
    // costeletas: mecha curta com vinco e ponta redonda, sem contorno
    for (const s of [-1, 1]) gota(s * 1.2, sob ? pBand - 0.05 : 0.05, 0.05, 0.15, 0, 0.004, 0.55, H, { sulco: 0.14, rt: 0.55 }, false);
    vol = ond ? 0.04 : 0.03;
  } else if (id === 'fade' || id === 'raspado') {
    const fade = id === 'fade';
    const pele = P.P;
    // UMA casca da testa à nuca (antes: topo + lado, com degrau e contorno no meio — lia gorro/remendo).
    // O topo do fade é mais alto pelo relevo (bump), não por uma segunda peça.
    const C: Capa = {
      t0: sob ? thBand + 0.03 : 0,
      t1: 2,
      extra: fade ? 0.008 : 0.006,
      bump: fade ? (_th, s) => 0.022 * (1 - smooth(0.2, 0.62, s)) : undefined,
      // dobra (traço de contorno) só na testa: a risca da frente é a única borda dura
      lip: 1,
      lipDe: (th) => 1 - smooth(0.7, 1.1, Math.abs(Math.atan2(Math.sin(th), Math.cos(th)))),
      // o raspado é liso (sem o relevo do topo): malha mais leve
      nu: fade ? 96 : 72,
      nv: fade ? 22 : 16,
    };
    C.exato = true;
    if (qF) C.q = qF;
    C.t1De = linhaPolar(C, porYaw(LINHA_RASPADA));
    const E = eixos(C);
    const dd = new V3();
    /** altura (y na cabeça) de um ponto da casca */
    const yDe = (th: number, s: number) => {
      dirE(E, C.t0 + (C.t1De!(th) - C.t0) * s, th, dd);
      if (C.q) dd.applyQuaternion(C.q);
      return dd.y;
    };
    capa(C, {
      faixa: fade ? 0.16 : 0.2,
      larg: 0.08,
      mais: (th, s, _w, c0, px) => {
        const y = yDe(th, s);
        let c = c0;
        // grão miúdo, 5% (um ruído por pixel, sem a tela de pontinhos)
        const g = hash(Math.floor(th * px), Math.floor(s * 997)) - 0.5;
        c = mixL(c, g > 0 ? P.F : P.S, Math.abs(g) * 0.12);
        if (fade) {
          // o topo crespo: um caracol miúdo em 6%
          const k = caracois((th / TAU) * 15, s * 5);
          c = mixL(c, k > 0 ? P.L : P.S, Math.abs(k) * 0.08 * (1 - smooth(0.3, 0.6, s)));
          // o degradê: vertical e suave até a orelha (a pele aparece por baixo)
          c = mixL(c, mixL(P.B, pele, 0.66), 0.95 * smooth(0.46, -0.06, y));
          // risco na lateral (lado direito dele): uma linha raspada em curva
          const tr = th - (TAU - 1.55);
          if (Math.abs(tr) < 0.5) {
            const sl = 0.62 + 0.1 * tr + 0.06 * tr * tr;
            c = mixL(c, mixL(P.B, pele, 0.85), (1 - smooth(0.006, 0.013, Math.abs(s - sl))) * (1 - smooth(0.36, 0.5, Math.abs(tr))));
          }
        } else {
          // couro raspado: o cabelo é uma SOMBRA sobre a pele (cheio e escuro lia touca de natação)
          c = mixL(c, pele, 0.5 + 0.12 * smooth(0.3, -0.2, y));
        }
        // o "pezinho" marcado na testa e no L da têmpora
        const a = Math.abs(Math.atan2(Math.sin(th), Math.cos(th)));
        c = mixL(c, P.S, 0.45 * smooth(0.93, 1, s) * (1 - smooth(1.15, 1.35, a)));
        return c;
      },
    });
    vol = 0.02;
  } else if (id === 'calvo') {
    // ferradura dos lados e atrás (nunca no topo) — igual com ou sem chapéu; mechas penteadas pra trás.
    // A faixa passa ACIMA da orelha (o brinco do lóbulo fica livre), engrossa sobre ela (o tufo, em
    // gomos redondos do próprio relevo) e termina REDONDA na frente da orelha (antes: borda reta de
    // cartão + tufos em ponta que liam chama/asa)
    const aDe = (th: number) => Math.abs(Math.atan2(Math.sin(th), Math.cos(th)));
    const meio = curva([
      [1.15, 1.4],
      [1.3, 1.32],
      [1.55, 1.27],
      [2.0, 1.4],
      [2.6, 1.6],
      [Math.PI, 1.66],
    ]);
    const alt = curva([
      [1.15, 0.12],
      [1.55, 0.13],
      [2.2, 0.24],
      [Math.PI, 0.27],
    ]);
    const meia = (th: number) => {
      const a = aDe(th);
      return alt(a) * Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, (a - 1.12) / 0.32), 2)));
    };
    capa(
      {
        t0: 1,
        t1: 1.5,
        t0De: (th) => meio(aDe(th)) - meia(th),
        t1De: (th) => meio(aDe(th)) + meia(th),
        extra: 0.02,
        gap: 2.22,
        R: { n: 24, prof: 0.008, varre: -0.45, calma: 0.05 },
        ponta: 0.035,
        lip: 1,
        bordaLado: 0.12,
        nu: 96,
        nv: 10,
      },
      { faixa: 0.3, larg: 0.14 },
    );
    vol = 0.015;
  } else if (id === 'chanel' || id === 'longo') {
    const longo = id === 'longo';
    const RL: Relevo = { n: 26, prof: 0.02, calma: 0.18 };
    if (!sob) {
      // (sem risca pintada: a borda da franja já faz o repartido — a risca aparecia como um tique no alto)
      const top = capa({ t0: 0, t1: Math.PI * 0.5, extra: 0.032, R: { n: 20, prof: 0.012, varre: 0.12, calma: 0.35 }, nu: 112, nv: 18 }, { faixa: 0.5, larg: 0.1 });
      top.rotation.x = -0.32;
      // franja: nasce DE DENTRO da calota perto do redemoinho e sobe até a folga dela (gomos contínuos
      // até a ponta, um nível só, sem a borda de cima à vista), do lado da risca até o outro lado; as
      // bordas laterais afinam até a calota (sem degrau)
      const fr = capa(
        {
          t0: Math.PI * 0.09,
          t1: Math.PI * 0.33,
          extra: 0.046,
          bump: (_th, s) => -0.028 * (1 - smooth(0, 0.45, s)),
          arco: longo ? [-0.95, 0.95] : [-0.95, 0.48],
          R: { n: 22, prof: 0.012, varre: -0.18, calma: 0.25 },
          ponta: 0.06,
          bico: true,
          lip: 1,
          bordaLado: 0.28,
          nu: 72,
          nv: 14,
        },
        { faixa: 0.55, larg: 0.09 },
      );
      fr.rotation.y = longo ? 0.3 : 0;
    } else {
      franjaSob(4, 0.2, 0.13);
    }
    const t0 = sob ? thBand + 0.02 : 0.05;
    // os lados: mechas largas, pontas e a borda virando pra dentro (o "chanel" de brinquedo). No longo,
    // atrás a casca termina na parte MAIS LARGA da cabeça, sem ponta nem dobra, e a cortina cai reta
    // dali (curvando pra dentro antes de cair, lia capacete + cortina)
    const atras = (th: number) => smooth(1.2, 1.6, Math.abs(Math.atan2(Math.sin(th), Math.cos(th))));
    const lado = capa(
      {
        t0,
        t1: Math.PI * (longo ? 0.66 : 0.62),
        t1De: longo && !sob ? (th) => Math.PI * (0.66 - 0.1 * atras(th)) : undefined,
        extra: 0.065,
        gap: 1.9,
        R: RL,
        // atrás no longo as pontas ficam (mesma fase da cortina: lê camada sobre camada, não emenda reta)
        ponta: 0.07,
        lip: 1.3,
        lipDe: longo ? (th) => 1 - 0.85 * atras(th) : undefined,
        // sob chapéu, o cabelo encosta logo abaixo da faixa (não atravessa a fita/aba)
        bump: sob ? (_th, s) => -(0.065 - (VOL_SOB[id] ?? 0.024) - 0.012) * (1 - smooth(0, 0.35, s)) : undefined,
        bordaLado: 0.2,
        nu: 128,
        nv: 22,
      },
      { faixa: sob ? 0.18 : 0.3, larg: 0.06 },
    );
    lado.position.y = 0.012;
    if (longo) {
      // cortina de trás (com mola): os MESMOS gomos da casca de cima (mesma fase), pontas redondas e a
      // borda virada; o topo entra por baixo da casca (a emenda fica escondida)
      const gx = 0,
        gy = -0.06,
        gz = -0.2;
      const back = grp(F, gx, gy, gz);
      molas.push({ g: back, rest: new V3(0, -1, -0.15).normalize(), L0: new V3(0, -1, 0), len: 0.35, grav: 0.35, max: 0.6, tau: 0.18, w: 9 });
      const a0 = Math.PI - 1.75,
        a1 = Math.PI + 1.75;
      const nu = 72,
        nv = 14,
        rows = nv + NL,
        cols = nu + 1;
      const pos = new Float32Array((rows + 1) * cols * 3);
      const uv = new Float32Array((rows + 1) * cols * 2);
      const y0 = sob ? -0.06 : -0.02,
        r0 = sob ? 0.37 : 0.412,
        len = sob ? 0.5 : 0.6,
        esp = 0.026;
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= nu; j++) {
          const u = j / nu,
            th = a0 + u * (a1 - a0);
          let s = 1,
            w = 0;
          if (i >= NL) s = 1 - (i - NL) / nv;
          else w = 1 - i / NL;
          const ld = smooth(0, 0.35, Math.min(th - a0, a1 - th));
          const f = frac(faseDe(RL, th, 1));
          const tip = Math.pow(crista(f), 1.5) * ld;
          let y = y0 - (len * (0.9 + 0.1 * ld) + 0.05 * tip) * s;
          let r = r0 + (sob ? 0.07 : 0.035) * Math.pow(s, 1.3) + RL.prof * crista(f) * (0.4 + 0.6 * ld) - 0.03 * (1 - ld);
          if (w > 0) {
            // a borda de baixo enrola pra dentro (meia-volta): a ponta tem espessura
            const a = w * Math.PI;
            r = r - esp + esp * Math.cos(a);
            y = y - esp * Math.sin(a) * 0.8;
          }
          const k3 = (i * cols + j) * 3;
          pos[k3] = r * 1.05 * Math.sin(th) - gx;
          pos[k3 + 1] = y - gy;
          pos[k3 + 2] = r * Math.cos(th) - gz;
          uv[(i * cols + j) * 2] = u;
          uv[(i * cols + j) * 2 + 1] = i / rows;
        }
      const gc = malha(pos, uv, nu, rows);
      // sem anel de brilho logo abaixo da emenda (ele marcava a costura como uma faixa)
      back.add(K.mesh(gc, P.hi, { ...lado2, map: pintura(() => pintaCapa(P, { t0: 0, t1: 0, extra: 0, arco: [a0, a1], R: RL, lip: 1, nv })) }));
      for (const s of [-1, 1]) {
        gota(s * 1.12, -0.35, 0.075, 0.32, s * 0.12, 0.03, 0.6, H, { dobra: 0.15, curva: -s * 0.1, sulco: 0.22, rt: 0.5 });
        gota(s * 1.35, -0.4, 0.07, 0.28, s * 0.05, 0.03, 0.6, H, { dobra: 0.18, curva: s * 0.12, sulco: 0.22, rt: 0.5 });
      }
    }
    vol = 0.07;
  } else if (id === 'coque') {
    const texC = pintura(() =>
      texPixel(256, 128, P.L, (u, v) => {
        const f = faseCoque(u, v);
        let c = mixL(P.B, P.S, 0.85 * (1 - smooth(0.02, 0.12, Math.min(f, 1 - f))));
        c = mixL(c, P.F, 0.5 * (1 - smooth(0.01, 0.03, Math.abs(f - 0.5))));
        c = mixL(c, P.L, 0.9 * (1 - smooth(0.05, 0.09, Math.abs(f - 0.3))) * smooth(0.35, 0.65, v) * (0.5 + 0.5 * Math.cos(TAU * u - 0.6)));
        return c;
      }),
    );
    const novelo = (rx: number, ry: number, rz: number) => {
      const m = K.mesh(geoCoque(), P.hi, { map: texC, rampa: 'cabelo' });
      m.scale.set(rx, ry, rz);
      return m;
    };
    if (!sob) {
      // UMA casca polar com o polo na base do coque: os gomos convergem todos pro novelo (de frente, dos
      // lados e da nuca), e a borda é a linha do cabelo preso (bico, entradas, costeleta, orelha livre)
      const pc = new V3(0, HB + 0.07, -0.12);
      const polo = new V3(pc.x / HA, pc.y / HB, pc.z / HC).normalize();
      capaPolar({ t0: 0.16, t1: 2, polo, extra: 0.03, R: { n: 26, prof: 0.011, calma: 0.12 }, lip: 0.7, nu: 120, nv: 22 }, porYaw(LINHA_PRESA), { faixa: 0.42, larg: 0.12 });
      H.add(at(novelo(0.16, 0.15, 0.16), pc.x, pc.y, pc.z));
      // o elástico abraça a base do novelo, deitado na casca e de frente pro polo (inteiro à vista)
      const lc = elastico(0.12, 0.03);
      lc.position.copy(pc).addScaledVector(polo, -0.07);
      lc.quaternion.setFromUnitVectors(new V3(0, 0, 1), polo);
      H.add(lc);
    } else {
      franjaSob(3, 0.2, 0.1);
      // coque baixo na nuca, abaixo da faixa
      const p = sup(Math.PI, pBand - 0.42, 0.06);
      H.add(at(novelo(0.14, 0.13, 0.12), p.x, p.y, p.z));
      const lc = elastico(0.085, 0.026);
      const p2 = sup(Math.PI, pBand - 0.42, 0.0);
      lc.position.copy(p2);
      lc.lookAt(new V3(0, p2.y, 0));
      H.add(lc);
      capa({ t0: thBand + 0.03, t1: Math.PI * 0.62, extra: 0.024, gap: 2.4, R: { n: 26, prof: 0.009, calma: 0.1 }, ponta: 0.025, lip: 1, bordaLado: 0.22, nu: 88, nv: 12 });
    }
    // mechinhas soltas na frente da orelha, finas, com a ponta virando (sem contorno: é detalhe)
    for (const s of [-1, 1]) gota(s * 1.1, sob ? pBand - 0.06 : 0.2, 0.034, 0.19, s * 0.1, 0.012, 0.55, H, { curva: -s * 0.3, dobra: 0.12, sulco: 0.1, rt: 0.6 }, false);
    vol = 0.05;
  } else if (id === 'rabo') {
    // rabo: sai de trás (sob chapéu, logo abaixo da faixa); 3 gomos torcidos, elástico franzido
    const pa = sob ? pBand - 0.16 : 0.18;
    if (!sob) {
      // UMA casca polar com o polo NO ELÁSTICO: os gomos convergem pro prendedor (de cima, dos lados e
      // de baixo, da nuca) — antes passavam retos pela xuxinha e o rabo parecia colado
      capaPolar({ t0: 0.1, t1: 2, polo: dirYP(Math.PI, pa), extra: 0.03, R: { n: 24, prof: 0.012, calma: 0.12 }, lip: 0.7, nu: 112, nv: 24 }, porYaw(LINHA_PRESA), { faixa: 0.72, larg: 0.07 });
    } else {
      franjaSob(3, 0.22, 0.11);
      capa({ t0: thBand + 0.03, t1: Math.PI * 0.6, extra: 0.024, gap: 2.4, R: { n: 24, prof: 0.009, calma: 0.1 }, ponta: 0.05, lip: 1, bordaLado: 0.22, nu: 88, nv: 12 });
    }
    // costeletas finas (sem contorno, ponta redonda)
    for (const s of [-1, 1]) gota(s * 1.19, sob ? pBand - 0.05 : 0.1, 0.04, 0.13, 0, 0.006, 0.55, H, { sulco: 0.14, rt: 0.6 }, false);
    const anc = sup(Math.PI, pa, -0.01);
    const lc = elastico(0.058, 0.026);
    // por cima da capa (rente à cabeça ele sumia dentro do cabelo)
    lc.position.copy(sup(Math.PI, pa, 0.04));
    lc.rotation.x = 0.4;
    F.add(lc);
    const g = grp(F, anc.x, anc.y, anc.z - 0.03);
    molas.push({ g, rest: new V3(0, -0.8, -0.6).normalize(), L0: new V3(0, -1, 0), len: 0.34, grav: 0.55, max: 1.0, tau: 0.16, w: 10 });
    const rr = 0.05,
      rl = 0.44;
    const rb = K.mesh(geoMecha(rr, rl, { perfil: perfilRabo(rr, 0.115, rl), lobos: 3, torce: 1.1, sulco: 0.15, dobra: -0.08, nu: 24, nv: 28 }), P.hi, {
      map: pintura(() => texMecha(P, 3, 1.1, rl / (rl + (Math.PI * rr) / 2))),
      rampa: 'cabelo',
    });
    rb.position.set(0, -0.01, 0);
    rb.scale.z = 0.9;
    g.add(rb);
    vol = 0.04;
  } else if (id === 'trancas') {
    // BOX BRAIDS. O couro cabeludo é UMA casca polar com o polo no nó de trás: as fileiras (risca fina na
    // cor da pele, V de baixo contraste) correm da linha do cabelo até o nó — na frente, por cima, e de
    // baixo pra cima na nuca. As tranças de cima vão deitadas até o nó (punho dourado com rabinho); as
    // de baixo nascem deitadas no couro e saem por baixo da borda. Tudo fundido por grupo de mola.
    const rT = 0.02,
      passo = 0.062;
    const texT = pintura(() => texTranca(P));
    const ouro = '#ffc83d';
    const nS = 40; // fileiras em volta do nó
    type Lote = { tr: THREE.BufferGeometry[]; deitada: THREE.BufferGeometry[]; ouro: THREE.BufferGeometry[]; ponta: THREE.BufferGeometry[] };
    const lotes = new Map<THREE.Object3D, Lote>();
    const lote = (g: THREE.Object3D): Lote => {
      let L = lotes.get(g);
      if (!L) lotes.set(g, (L = { tr: [], deitada: [], ouro: [], ponta: [] }));
      return L;
    };
    const Mx = new THREE.Matrix4(),
      Qa = new THREE.Quaternion(),
      UM = new V3(1, 1, 1);
    const peca = (geo: THREE.BufferGeometry, p: THREE.Vector3, q: THREE.Quaternion, esc: THREE.Vector3 = UM) => geo.applyMatrix4(Mx.compose(p, q, esc));
    const pontaT = (L: Lote, fim: THREE.Vector3, d: THREE.Vector3, r: number, tipo: 'punho' | 'conta') => {
      Qa.setFromUnitVectors(Y, d);
      if (tipo === 'punho') {
        const h = r * 3;
        L.ouro.push(peca(geoPunho(r * 1.3, h), fim.clone().addScaledVector(d, -h * 0.3), Qa));
      } else L.ouro.push(peca(new THREE.SphereGeometry(r * 1.45, 10, 7), fim.clone().addScaledVector(d, r * 0.2), Qa));
      // a ponta da trança passando do punho/conta: um toquinho redondo, cor lisa
      L.ponta.push(peca(new THREE.SphereGeometry(1, 8, 6), fim.clone().addScaledVector(d, tipo === 'punho' ? r * 1.0 : r * 1.3), Qa, new V3(r * 0.92, r * 1.25, r * 0.92)));
    };
    const tranca = (g: THREE.Object3D, pts: THREE.Vector3[], fora: THREE.Vector3, r: number, tipo: 'punho' | 'conta' | 'nada', deitada = false) => {
      const cv = new THREE.CatmullRomCurve3(pts);
      const L = lote(g);
      if (deitada) L.deitada.push(geoTranca(cv, r, passo, fora, { porPasso: 2, afina: 0.8, ini: 0.1 }));
      else L.tr.push(geoTranca(cv, r, passo, fora, { ini: 0.12 }));
      if (tipo !== 'nada') pontaT(L, cv.getPointAt(1), cv.getTangentAt(1), r, tipo);
    };

    const no = sup(Math.PI, 0.5, 0.05);
    // o couro cabeludo
    // com a faixa de cabelo por cima, o couro sobe um pouco (a faixa encosta, não boia)
    const ex = chapeu === 'faixa' ? 0.034 : 0.026;
    const C: Capa = sob ? { t0: thBand + 0.03, t1: 2, extra: ex, lip: 0.8, nu: 72, nv: 16 } : { t0: 0.1, t1: 2, polo: dirYP(Math.PI, 0.5), extra: ex, lip: 0.8, nu: 80, nv: 30 };
    const pitchDe = porYaw(LINHA_TRANCAS);
    C.exato = true;
    if (qF) C.q = qF;
    C.t1De = linhaPolar(C, pitchDe);
    const E = eixos(C);
    const qi = C.q ? C.q.clone().invert() : undefined;
    const t1 = C.t1De;
    const risca = mixL(P.P, P.S, 0.35);
    const Wt = sob ? 512 : 1024;
    // (01/12) o que só depende da coluna, calculado na primeira linha; as contas são as mesmas
    type Coluna = { alcance: number; f: number; cr: number; borda: number; gomo: number; risca: number; brilho: number };
    const colunas: Coluna[] = [];
    const coluna = (th: number): Coluna => {
      // fileira: f = 0,5 no meio, 0/1 na risca (uma fileira centrada em th = 0)
      const f = frac((nS * th) / TAU + 0.5);
      const cr = crista(f);
      const dp = Math.min(f, 1 - f) * (Wt / nS);
      return {
        alcance: t1(th) - C.t0,
        f,
        cr,
        borda: 0.4 * Math.pow(1 - cr, 1.6),
        gomo: Math.abs(f - 0.5) * 1.1,
        risca: 0.8 * (1 - smooth(0.5, 1.5, dp)),
        brilho: 0.22 * cr * luzDe(th),
      };
    };
    capa(
      C,
      {
        mais: (th, s, _w, c0, _px, x) => {
          const q = (colunas[x] ??= coluna(th));
          const theta = C.t0 + q.alcance * s;
          // perto do nó as fileiras convergem: o detalhe some
          const det = sob ? 1 : smooth(0.14, 0.42, theta);
          let c = c0;
          // a fileira é redonda: as bordas mais escuras
          c = mixL(c, P.S, q.borda * det);
          // os gomos em V (12%), na direção da fileira
          const g = frac((theta * 0.36) / 0.042 + q.gomo);
          c = mixL(c, P.S, 0.13 * (1 - smooth(0.05, 0.22, Math.min(g, 1 - g))) * q.cr * det);
          c = mixL(c, P.L, 0.12 * (1 - smooth(0.04, 0.16, Math.abs(g - 0.32))) * q.cr * det);
          // a risca entre as fileiras: fina, cor da pele escurecida (só longitudinal — sem rejunte)
          c = mixL(c, risca, q.risca * det);
          // um brilho largo do lado da luz, no alto das fileiras
          c = mixL(c, P.L, q.brilho * (1 - smooth(0.1, 0.3, Math.abs(s - 0.55))) * det);
          return c;
        },
      },
      Wt,
      sob ? 256 : 512,
    );
    /** ponto do couro em coordenadas polares (th, colatitude) e folga e */
    const ptQ = (th: number, t: number, e: number) => noElip(C, dirE(E, t, th, new V3()), e, new V3(), qi);
    /** a trança que nasce no couro: deitada da raiz até a borda, depois pendura até `fimY` */
    const solta = (g: THREE.Object3D, yaw: number, alto: boolean, fimY: number, abre: THREE.Vector3, r: number, tipo: 'punho' | 'conta') => {
      // o ponto da linha do cabelo nesse yaw, em polares da capa
      const dH = dirYP(yaw, pitchDe(yaw));
      if (qi) dH.applyQuaternion(qi);
      const { th, t } = aPolar(E, dH);
      const tb = t1(th);
      const go = g.position;
      const p0 = ptQ(th, tb - (alto ? 0.32 : 0.15), 0.014);
      const p1 = ptQ(th, tb - (alto ? 0.16 : 0.05), 0.034);
      const p2 = ptQ(th, tb + 0.05, 0.05);
      const fora = normalSup(p2);
      const p3 = p2.clone().addScaledVector(abre, 0.05).add(new V3(0, (fimY - p2.y) * 0.5, -0.02));
      const p4 = p2.clone().addScaledVector(abre, 0.08).add(new V3(0, fimY - p2.y, -0.04));
      tranca(
        g,
        [p0, p1, p2, p3, p4].map((p) => p.sub(go)),
        fora,
        r,
        tipo,
      );
    };
    // atrás: o leque que desce pelas costas, em três grupos com mola (cada um balança no seu tempo)
    const leque = (px: number, w: number, tau: number) => {
      const g = grp(F, px, -0.12, -0.2 + Math.abs(px) * 0.08);
      molas.push({ g, rest: new V3(px * 0.3, -1, -0.1).normalize(), L0: new V3(0, -1, 0), len: 0.5, grav: 0.4, max: 0.5, tau, w });
      return g;
    };
    const gs = [leque(0.22, 7.6, 0.24), leque(0, 8.2, 0.22), leque(-0.22, 8.8, 0.2)];
    const nT = 13;
    for (let i = 0; i < nT; i++) {
      const u = i / (nT - 1) - 0.5; // −0,5..0,5 (de um lado ao outro, por trás)
      const yaw = Math.PI + u * 3.0;
      const g = gs[u < -0.17 ? 2 : u > 0.17 ? 0 : 1];
      const abre = new V3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
      solta(g, yaw, i % 2 === 0, -0.86 + Math.abs(u) * 0.16 + (i % 2 ? 0.05 : 0), abre, rT + (i % 3 === 0 ? 0.002 : 0), i % 3 === 1 ? 'conta' : 'punho');
    }
    // na frente: duas de cada lado, emoldurando o rosto e caindo na frente do ombro
    for (const s of [-1, 1]) {
      const fr = grp(F, s * 0.3, -0.12, 0.05);
      molas.push({ g: fr, rest: new V3(s * 0.12, -1, 0.08).normalize(), L0: new V3(0, -1, 0), len: 0.4, grav: 0.45, max: 0.5, tau: 0.2, w: 9 });
      for (let k = 0; k < 2; k++) solta(fr, s * (1.24 + k * 0.2), k === 1, -0.58 + k * 0.05, new V3(s * 0.4, 0, 0.6).normalize(), rT, k === 0 ? 'punho' : 'conta');
    }
    if (!sob) {
      // a metade de cima: tranças DEITADAS nas fileiras (uma sim, uma não), da linha do cabelo até o nó;
      // sem contorno e com a raiz enterrada rente à linha do cabelo (com contorno viravam dentes de pente)
      for (const k of [-4, -2, 0, 2, 4]) {
        const th = (k * TAU) / nS;
        const tb = t1(th);
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 8; i++) {
          const a = i / 8;
          const t = tb - 0.02 - (tb - 0.42) * a;
          // meio afundadas no couro (inteiras de pé viravam uma fileira de calombos na silhueta)
          pts.push(ptQ(th, t, a < 0.08 ? 0.01 : ex + rT * 0.2));
        }
        tranca(H, pts, normalSup(pts[0]), rT * 0.85, 'nada', true);
      }
      // o nó: punho grande dourado; dele sai um rabinho de tranças com mola
      const desce = new V3(0, -0.55, -0.83).normalize();
      const pn = K.mesh(geoPunho(0.052, 0.075, 12), ouro, { metal: true });
      pn.position.copy(no).addScaledVector(desce, 0.01);
      pn.quaternion.setFromUnitVectors(Y, desce);
      H.add(pn);
      const gT = grp(F, no.x, no.y, no.z);
      molas.push({ g: gT, rest: new V3(0, -0.8, -0.6).normalize(), L0: new V3(0, -1, 0), len: 0.3, grav: 0.5, max: 0.8, tau: 0.18, w: 10 });
      for (let k = -1; k <= 1; k++) {
        const pts = [new V3(k * 0.016, -0.02, -0.01), new V3(k * 0.03, -0.12, -0.04), new V3(k * 0.05, -0.26, -0.04), new V3(k * 0.06, -0.38 + Math.abs(k) * 0.04, -0.03)];
        tranca(gT, pts, new V3(k * 0.3, 0, -1).normalize(), rT * 0.95, k === 0 ? 'punho' : 'conta');
      }
    }
    // um lote por grupo: as tranças, as deitadas (sem contorno), o ouro e as pontas
    for (const [g, L] of lotes) {
      if (L.tr.length) g.add(K.mesh(junta(L.tr), P.hi, { map: texT, rampa: 'cabelo' }));
      if (L.deitada.length) g.add(K.mesh(junta(L.deitada), P.hi, { map: texT, rampa: 'cabelo', ol: false }));
      if (L.ouro.length) g.add(K.mesh(junta(L.ouro), ouro, { metal: true, ol: false }));
      if (L.ponta.length) g.add(K.mesh(junta(L.ponta), c1, { rampa: 'cabelo', ol: false }));
    }
    vol = 0.04;
  } else if (id === 'black' || id === 'cacheado' || id === 'cachinhos') {
    // nuvem de cachos: MENOS bolas e MAIORES (cada uma com contorno); sob chapéu o volume vai pra trás
    // e pra nuca, e dos lados ficam puffs menores (não um bloco). Rodada 5: caracóis em RELEVO de baixo
    // contraste, todos com a mesma luz (o "C" claro/escuro sorteado lia onça), UV sem polo à vista
    const big = id === 'black' ? 1 : id === 'cacheado' ? 0.35 : 0.12;
    const forca = P.claro ? 0.4 : 0.34;
    const texB = pintura(() => {
      const t = texPixel(256, 256, P.L, (u, v) => {
        const k = caracois(u, v);
        return mixL(P.B, k > 0 ? P.L : P.S, Math.abs(k) * forca);
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
    const geoBola = geoBolaCacho();
    const C = new V3(0, id === 'black' ? 0.06 : 0.03, -0.03);
    // todas as bolas viram UMA malha (mesmo material): de ~50 chamadas de desenho pra 1
    const bolas: THREE.BufferGeometry[] = [];
    const tmp = new THREE.Object3D();
    /** bola com o +Z local pra fora (o polo da UV fica contra a cabeça) e o +Y pra cima (a luz dos caracóis é a mesma em todas) */
    const bola = (r: number, x: number, y: number, z: number, n: number) => {
      tmp.scale.setScalar(r);
      tmp.position.set(x, y, z);
      const zL = new V3(x, y, z).sub(C).normalize();
      const up = Math.abs(zL.y) > 0.95 ? new V3(0, 0, -1) : Y;
      const xL = new V3().crossVectors(up, zL).normalize();
      const yL = new V3().crossVectors(zL, xL);
      tmp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xL, yL, zL));
      tmp.rotateZ((hash(n, 2) - 0.5) * 0.5);
      tmp.updateMatrix();
      bolas.push(geoBola.clone().applyMatrix4(tmp.matrix));
    };
    // a faixa de cabelo (montada no chapeu.ts) passa no plano y = yB do referencial girado −0,42: as
    // bolas da FRENTE que cruzariam esse plano saem (os cachos atravessavam a faixa: listra de abelha)
    const comFaixa = chapeu === 'faixa' && !sob;
    const yFaixa = id === 'cachinhos' ? 0.165 : 0.03;
    const X = new V3(1, 0, 0);
    const cruzaFaixa = (p: THREE.Vector3, r: number) => {
      if (!comFaixa) return false;
      const q = p.clone().applyAxisAngle(X, 0.42);
      return q.z > -0.12 && Math.abs(q.y - yFaixa) < 0.04 + r * 0.85;
    };
    const R = sob ? { x: HA + 0.05, y: HB + 0.03, z: HC + 0.1 + 0.06 * big } : { x: HA + 0.07 + 0.11 * big, y: HB + 0.05 + 0.1 * big, z: HC + 0.06 + 0.1 * big };
    const pMin = id === 'black' ? -0.45 : id === 'cacheado' ? -0.75 : -0.2;
    const passoP = id === 'cachinhos' ? 0.36 : 0.4;
    let n = 0;
    for (let p = pMin; p <= 1.52; p += passoP) {
      const passo = Math.max(0.42, 0.42 / Math.max(0.25, Math.cos(p)));
      for (let y = (n % 2) * 0.21; y < TAU - 0.05; y += passo) {
        const yy = y > Math.PI ? y - TAU : y;
        // rosto livre
        if (Math.abs(yy) < 1.0 && p < 0.42) continue;
        if (Math.abs(yy) < 0.75 && p < 0.55 && id !== 'black') continue;
        // sob chapéu: atrás o volume cheio; dos lados (perto do rosto) puffs menores
        const lateral = sob && Math.abs(yy) < 1.75;
        if (sob && Math.abs(yy) < 1.1) continue;
        const r = (id === 'cachinhos' ? 0.1 : 0.13 + 0.05 * big) * (1 + 0.1 * Math.sin(y * 3 + p * 5)) * (lateral ? 0.62 : 1);
        const pt = new V3(R.x * Math.sin(yy) * Math.cos(p), R.y * Math.sin(p), R.z * Math.cos(yy) * Math.cos(p)).add(C);
        if (lateral) pt.multiplyScalar(0.92);
        if (sob) {
          // fora da copa: abaixo da faixa (no referencial do chapéu), atrás e na nuca
          if (pt.y > bandY - 0.04 - (lateral ? 0.03 : 0)) continue;
          pt.y -= 0.03;
        }
        if (cruzaFaixa(pt, r)) continue;
        bola(r, pt.x, pt.y, pt.z, n * 31 + Math.round(y * 10));
      }
      n++;
    }
    // base por baixo (não deixa ver pele entre as bolas): a mesma pintura de caracóis e a borda na LINHA
    // DO CABELO (com a abertura reta do rosto ela descia na têmpora como um cartão chato; sob chapéu
    // aparecia como um bloco com zigue-zague)
    const linhaCachos = curva([
      [0, 0.5],
      [0.6, 0.52],
      [0.95, 0.42],
      [1.2, 0.24],
      [1.38, 0.1],
      [1.52, 0.17],
      [1.8, -0.08],
      [2.4, id === 'cachinhos' ? -0.36 : -0.46],
      [Math.PI, id === 'cachinhos' ? -0.42 : -0.55],
    ]);
    capaPolar(
      { t0: sob ? thBand + 0.02 : 0, t1: 2, extra: 0.04, lip: 0.8, nu: 72, nv: 16 },
      porYaw(linhaCachos),
      {
        mais: (th, s, _w, c) => {
          const k = caracois((th / TAU) * 12, s * 3);
          return mixL(c, k > 0 ? P.L : P.S, Math.abs(k) * forca);
        },
      },
    );
    if (!sob && id !== 'black') {
      // franja de cachos: caracóis menores na linha do cabelo
      [-0.45, -0.15, 0.15, 0.45].forEach((yaw, i) => {
        const p = sup(yaw, 0.5, 0.05);
        if (!cruzaFaixa(p, 0.08)) bola(0.08, p.x, p.y, p.z, 900 + i);
      });
      // a têmpora: duas bolinhas descendo na frente da orelha (a borda chata da base lia band-aid)
      for (const s of [-1, 1])
        [
          [1.08, 0.3, 0.07],
          [1.2, 0.12, 0.06],
        ].forEach(([yaw, pt, r], i) => {
          const p = sup(s * yaw, pt, 0.035);
          if (!cruzaFaixa(p, r)) bola(r, p.x, p.y, p.z, 950 + i + (s > 0 ? 5 : 0));
        });
    }
    if (bolas.length) H.add(K.mesh(junta(bolas), P.hi, { map: texB, rampa: 'cabelo' }));
    geoBola.dispose();
    if (id === 'cacheado') {
      // cachos em mola saindo da borda de baixo (atrás e dos lados), cada grupo com mola (uma malha por
      // grupo): sem contorno, um tom mais claro e curtos (com contorno e escuros liam garra)
      for (const s of [-1, 1]) {
        const g = grp(F, s * 0.3, -0.2, -0.22);
        molas.push({ g, rest: new V3(s * 0.15, -1, -0.15).normalize(), L0: new V3(0, -1, 0), len: 0.22, grav: 0.5, max: 0.6, tau: 0.16, w: 11 + s });
        const gs: THREE.BufferGeometry[] = [];
        for (let k = 0; k < 4; k++) {
          const yaw = Math.PI + s * (0.35 + k * 0.38);
          const p = sup(yaw, sob ? pBand - 0.35 : -0.6 + k * 0.05, 0.1).sub(g.position);
          gs.push(geoCacho(0.042, 0.19 - k * 0.02, 2.0, 0.026).rotateY(k * 1.3).translate(p.x, p.y, p.z));
        }
        g.add(K.mesh(junta(gs), P.hi, { rampa: 'cabelo', ol: false }));
      }
    }
    if (sob) franjaSob(id === 'black' ? 4 : 3, 0.22, 0.1);
    vol = id === 'black' ? 0.24 : id === 'cacheado' ? 0.12 : 0.05;
  } else {
    const top = capa({ t0: 0, t1: Math.PI * 0.5, extra: 0.03, R: { n: 16, prof: 0.012, calma: 0.3 }, ponta: 0.06, lip: 1, nu: 96, nv: 18 }, { faixa: 0.42 });
    top.rotation.x = -0.4;
  }
  if (sob) vol = VOL_SOB[id] ?? 0.012;
  return { vol, frame: sob ? F : null };
}

export { normalSup, poe, Y };
