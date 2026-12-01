// Cabelo e chapéu — rodada 4 (frente "conserto: cabelo, cachos e boné", 18/11).
//
// O que mudou (antes: calota esférica + bolas + gotas):
//  - CASCA com LINHA DO CABELO desenhada: uma icosfera no crânio que fica `out` acima dele onde é
//    cabelo e afunda (pra dentro do crânio) onde não é — a borda É a linha do cabelo: testa,
//    têmpora, costeleta, volta da orelha, nuca. Sem "capacete" de borda reta.
//  - MECHAS em fita com volume: tubo de seção achatada (lente com o fundo mais chato, deitada na
//    cabeça), raiz enterrada na casca e ponta fina; o caminho é um arco sobre o crânio (slerp) que
//    pode pendurar no ar (cabelo comprido). Cada mecha tem contorno: lê "mecha" de longe.
//  - CACHOS de verdade: a massa é uma NUVEM de uma malha só (borda recortada em gomos, contorno só na
//    silhueta — antes eram 40 bolas com contorno cada uma) e o cacho em si é um CARACOL (fita enrolada
//    em espiral deitada na massa) ou uma MOLA pendurada (fita em hélice). Cachinhos da Dona Célia =
//    caracóis pequenos; Lúcia = nuvem + molas; black = nuvem grande + caracóis.
//  - TRANÇAS com gomos (o raio pulsa ao longo da trança) e raízes espalhadas pela cabeça.
//  - COQUE em caracol (fita enrolada em cone) com elástico.
//  - SOB CHAPÉU o MESMO penteado é aparado no plano da faixa do chapéu (nada acima dela; a raiz da
//    mecha começa dentro da copa) e a massa dos cachos murcha perto da faixa. A copa do boné/touca é
//    MEDIDA pelo cabelo que sobra (nada atravessa) e a faixa de cabelo passa por CIMA do cabelo
//    (medida por raio), afundando na massa dos cachos (o cabelo "prende" na faixa).
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, TAU, at, canvasTex, clamp, grp, lerp, mix, shade, smooth } from './kit';
import { HA, HB, HB_BAIXO, HC } from './corpo';
import { normalSup } from './rosto';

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
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PI = Math.PI;

/** chapéus que cobrem o topo: o cabelo é aparado no plano da faixa deles */
const CHAPEUS_CHEIOS = ['bone', 'gorro', 'touca', 'chapeu'];
/** referencial do chapéu: inclinado (frente mais alta), faixa no plano y = FAIXA_Y */
const CHAPEU_INC: Record<string, number> = { bone: -0.3, gorro: -0.14, touca: -0.14, chapeu: -0.1 };
const FAIXA_Y: Record<string, number> = { bone: 0.1, gorro: 0.05, touca: 0.05, chapeu: 0.07 };
/** faixa de cabelo: plano inclinado (frente alta) e altura dele */
const FAIXA_INC = -0.36,
  FAIXA_YB = 0.1;

// ------------------------------------------------------------------ crânio (espaço da cabeça)

/** direção paramétrica (a do `sup` do rosto): yaw 0 = frente, yaw > 0 = lado esquerdo dele (+X) */
const dirP = (yaw: number, pitch: number) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
/** ponto `out` acima do crânio na direção paramétrica u (unitária) */
const naSup = (u: THREE.Vector3, out: number) => {
  const hb = u.y < 0 ? HB_BAIXO : HB;
  return V(u.x * (HA + out), u.y * (hb + out), u.z * (HC + out));
};
/** direção paramétrica de um ponto qualquer (a do crânio que passa por ele) */
const paramDe = (p: THREE.Vector3) => {
  const hb = p.y < 0 ? HB_BAIXO : HB;
  return V(p.x / HA, p.y / hb, p.z / HC).normalize();
};
const angulos = (u: THREE.Vector3) => ({ yaw: Math.atan2(u.x, u.z), pitch: Math.asin(clamp(u.y, -1, 1)) });
/** quanto um ponto está acima do crânio (aprox.: em unidades da cabeça, ao longo do raio) */
const alturaSobre = (p: THREE.Vector3) => {
  const u = paramDe(p);
  return p.length() - naSup(u, 0).length();
};
function slerpU(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  const O = Math.acos(clamp(a.dot(b), -1, 1));
  if (O < 1e-5) return a.clone();
  const s = Math.sin(O);
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - t) * O) / s)
    .addScaledVector(b, Math.sin(t * O) / s);
}
/** "pra fora" de um ponto (deita a fita na cabeça); abaixo do queixo vira horizontal (cabelo pendurado) */
const refDe = (p: THREE.Vector3) => {
  const hb = p.y < 0 ? HB_BAIXO : HB;
  return V(p.x / (HA * HA), Math.max(p.y, -0.1) / (hb * hb), p.z / (HC * HC)).normalize();
};

/** chave interpolada por degraus suaves (sem overshoot): [x, y] com x crescente */
function degraus(keys: [number, number][]): (x: number) => number {
  return (x: number) => {
    if (x <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [x0, y0] = keys[i],
        [x1, y1] = keys[i + 1];
      if (x <= x1) return lerp(y0, y1, smooth(x0, x1, x));
    }
    return keys[keys.length - 1][1];
  };
}
/** a orelha (yaw ±1,52, pitch −0,1): distância assinada (negativa dentro) em rad aprox. */
const ORELHA = (yaw: number, pitch: number) => (Math.hypot((Math.abs(yaw) - 1.52) / 0.22, (pitch + 0.06) / 0.3) - 1) * 0.16;

// ------------------------------------------------------------------ geometria: fita (mecha)

/**
 * Tubo de seção em LENTE ao longo de `pts` (já densos). A seção deita no `ref` (pra fora): largura
 * `larg(u)` de lado, espessura `esp(u)` pra fora e `chato`×espessura pra dentro. Tampas nas pontas.
 * `fechado`: anel (faixa). UV: (volta, ao longo) — pra textura de trança.
 */
function fitaGeo(pts: THREE.Vector3[], refs: THREE.Vector3[], larg: (u: number) => number, esp: (u: number) => number, nr = 10, chato = 0.35, fechado = false, rep = 1): THREE.BufferGeometry {
  const n = pts.length;
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const T = new THREE.Vector3(),
    N = new THREE.Vector3(),
    B = new THREE.Vector3();
  // comprimento acumulado (u por arco)
  const L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const tot = L[n - 1] || 1;
  let Bp: THREE.Vector3 | null = null;
  for (let i = 0; i < n; i++) {
    const a = pts[fechado ? (i - 1 + n) % n : Math.max(0, i - 1)],
      b = pts[fechado ? (i + 1) % n : Math.min(n - 1, i + 1)];
    T.copy(b).sub(a).normalize();
    N.copy(refs[i]).addScaledVector(T, -refs[i].dot(T)).normalize();
    B.crossVectors(T, N).normalize();
    if (Bp && B.dot(Bp) < 0) {
      B.negate();
      N.negate();
    }
    Bp = B.clone();
    const u = fechado ? i / n : L[i] / tot;
    const w = larg(u),
      h = esp(u);
    for (let j = 0; j < nr; j++) {
      const f = (j / nr) * TAU;
      const c = Math.cos(f),
        s = Math.sin(f);
      const dy = s >= 0 ? h * s : h * chato * s;
      pos.push(pts[i].x + B.x * w * c + N.x * dy, pts[i].y + B.y * w * c + N.y * dy, pts[i].z + B.z * w * c + N.z * dy);
      uv.push(j / nr, u * rep);
    }
  }
  const nn = fechado ? n : n - 1;
  for (let i = 0; i < nn; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < nr; j++) {
      const a = i * nr + j,
        b = i * nr + ((j + 1) % nr),
        c = i2 * nr + j,
        d = i2 * nr + ((j + 1) % nr);
      idx.push(a, c, b, b, c, d);
    }
  }
  if (!fechado) {
    // tampas: centro levemente pra fora do anel
    const t0 = pts[1].clone().sub(pts[0]).normalize(),
      t1 = pts[n - 1].clone().sub(pts[n - 2]).normalize();
    const c0 = pos.length / 3;
    const p0 = pts[0].clone().addScaledVector(t0, -larg(0) * 0.35);
    pos.push(p0.x, p0.y, p0.z);
    uv.push(0.5, 0);
    const c1 = pos.length / 3;
    const p1 = pts[n - 1].clone().addScaledVector(t1, larg(1) * 0.35);
    pos.push(p1.x, p1.y, p1.z);
    uv.push(0.5, rep);
    for (let j = 0; j < nr; j++) {
      const a = j,
        b = (j + 1) % nr;
      idx.push(c0, b, a);
      const a2 = (n - 1) * nr + j,
        b2 = (n - 1) * nr + ((j + 1) % nr);
      idx.push(c1, a2, b2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** reamostra uma polilinha por comprimento de arco (Catmull-Rom centrípeta) */
function suave(pts: THREE.Vector3[], n: number): THREE.Vector3[] {
  if (pts.length < 2) return pts;
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return c.getSpacedPoints(n - 1);
}

/** arco sobre o crânio de a a b (yaw, pitch), com `out` de oA a oB (+ `lift` no meio) e curva de lado */
function arco(a: [number, number], b: [number, number], oA: number, oB: number, lift = 0, lado = 0, n = 14, oFn?: (t: number) => number): THREE.Vector3[] {
  const ua = dirP(a[0], a[1]),
    ub = dirP(b[0], b[1]);
  const side = new THREE.Vector3().crossVectors(ua, ub);
  if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
  side.normalize();
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = slerpU(ua, ub, t).addScaledVector(side, lado * Math.sin(PI * t)).normalize();
    out.push(naSup(u, oFn ? oFn(t) : lerp(oA, oB, t) + lift * Math.sin(PI * t)));
  }
  return out;
}

// ------------------------------------------------------------------ montagem

export function montaCabelo(K: Kit, head: THREE.Group, id: string, cor: string, chapeu: string, molas: Mola[], pele = '#c98c63'): { vol: number; frame: THREE.Group | null } {
  const cheio = CHAPEUS_CHEIOS.includes(chapeu);
  const tilt = CHAPEU_INC[chapeu] ?? -0.18;
  const bandY = FAIXA_Y[chapeu] ?? 0.06;
  const comFaixa = chapeu === 'faixa';
  const H = grp(head, 0, 0, 0, 'cabelo');
  const c1 = cor,
    c2 = shade(cor, -0.035),
    c3 = shade(cor, 0.04);
  const ram = { rampa: 'cabelo' as const };
  // plano do chapéu (q.y no referencial inclinado dele) e da faixa de cabelo
  const ct = Math.cos(tilt),
    st = Math.sin(tilt);
  const yChapeu = (p: THREE.Vector3) => p.y * ct + p.z * st;
  const acima = (p: THREE.Vector3) => cheio && yChapeu(p) > bandY + 0.012;
  const cf = Math.cos(FAIXA_INC),
    sf = Math.sin(FAIXA_INC);
  const yFaixa = (p: THREE.Vector3) => p.y * cf + p.z * sf;
  /** pitch (paramétrico) da faixa do chapéu num yaw — onde o cabelo sob chapéu começa */
  const pitchFaixa = (yaw: number) => {
    // resolve yChapeu(naSup(dirP(yaw, p), 0)) = bandY por bisseção
    let lo = -1.2,
      hi = 1.5;
    for (let k = 0; k < 30; k++) {
      const m = (lo + hi) / 2;
      if (yChapeu(naSup(dirP(yaw, m), 0)) > bandY) hi = m;
      else lo = m;
    }
    return (lo + hi) / 2;
  };

  // ---- primitivas
  type FioO = {
    w: number;
    h?: number;
    cor?: string;
    /** onde a ponta começa a afinar (0..1) */
    ponta?: number;
    /** largura relativa na raiz */
    raiz?: number;
    /** largura relativa na ponta (0 = fina; > 0 = romba) */
    fim?: number;
    chato?: number;
    nr?: number;
    pai?: THREE.Object3D;
    /** origem do pai (no espaço da cabeça): os pontos são passados no espaço da cabeça */
    orig?: THREE.Vector3;
    refs?: THREE.Vector3[];
    /** pulsação do raio (gomos de trança): [n de gomos, amplitude] */
    gomos?: [number, number];
    map?: THREE.Texture;
    n?: number;
    /** não apara no chapéu */
    livre?: boolean;
  };
  const fioMesh = (pts: THREE.Vector3[], refs: THREE.Vector3[] | undefined, o: FioO): THREE.Mesh => {
    const R = refs ?? pts.map(refDe);
    const a = o.ponta ?? 0.45,
      r0 = o.raiz ?? 0.8,
      f1 = o.fim ?? 0;
    const larg = (u: number) => {
      const ini = r0 + (1 - r0) * smooth(0, 0.16, u);
      const tp = u < a ? 1 : 1 - Math.pow((u - a) / (1 - a), 1.4) * (1 - f1);
      const gm = o.gomos ? 1 - o.gomos[1] + o.gomos[1] * Math.pow(Math.abs(Math.sin(PI * u * o.gomos[0])), 0.6) : 1;
      return o.w * ini * Math.max(0, tp) * gm;
    };
    const h0 = o.h ?? o.w * 0.34;
    const esp = (u: number) => h0 * Math.pow(larg(u) / o.w, 0.75);
    const pp = o.orig ? pts.map((p) => p.clone().sub(o.orig!)) : pts;
    const g = fitaGeo(pp, R, larg, esp, o.nr ?? 10, o.chato ?? 0.35, false, o.gomos ? o.gomos[0] : 1);
    const m = K.mesh(g, o.map ? '#ffffff' : o.cor ?? c1, o.map ? { ...ram, map: o.map, corBase: o.cor ?? c1 } : ram);
    (o.pai ?? H).add(m);
    return m;
  };
  /**
   * Mecha por pontos (espaço da cabeça). Sob chapéu, a mecha é cortada nos trechos ACIMA da faixa:
   * cada trecho que sobra vira uma mecha (com um ponto a mais pra dentro da copa); toco curto some.
   */
  const fio = (pts0: THREE.Vector3[], o: FioO): THREE.Mesh | null => {
    const pts = o.n ? suave(pts0, o.n) : pts0;
    if (!cheio || o.livre) return fioMesh(pts, o.refs, o);
    const runs: [number, number][] = [];
    let s0 = -1;
    for (let i = 0; i <= pts.length; i++) {
      const ok = i < pts.length && !acima(pts[i]);
      if (ok && s0 < 0) s0 = i;
      if (!ok && s0 >= 0) {
        runs.push([s0, i - 1]);
        s0 = -1;
      }
    }
    let ult: THREE.Mesh | null = null;
    for (const [a, b] of runs) {
      const a2 = Math.max(0, a - 1),
        b2 = Math.min(pts.length - 1, b + 1);
      if (b2 - a2 < 4) continue;
      let len = 0;
      for (let i = a2 + 1; i <= b2; i++) len += pts[i].distanceTo(pts[i - 1]);
      if (len < 0.1) continue;
      ult = fioMesh(pts.slice(a2, b2 + 1), o.refs?.slice(a2, b2 + 1), o);
    }
    return ult;
  };

  /**
   * Casca: icosfera no crânio, `out(yaw,pitch)` acima onde d(yaw,pitch) > 0 e afundada fora (a borda
   * é a linha do cabelo). Sob chapéu, nada a aparar: a copa é medida por ela.
   */
  const casca = (d: (yaw: number, pitch: number) => number, out: number | ((yaw: number, pitch: number) => number), cr = c2, tr = 0.045, map?: THREE.Texture) => {
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 30);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-5);
    const P = g.attributes.position as THREE.BufferAttribute;
    const uvs: number[] = [];
    const u = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      u.set(P.getX(i), P.getY(i), P.getZ(i)).normalize();
      const { yaw, pitch } = angulos(u);
      const w = smooth(-tr, tr, d(yaw, pitch));
      const o = lerp(-0.03, typeof out === 'number' ? out : out(yaw, pitch), w);
      const p = naSup(u, o);
      P.setXYZ(i, p.x, p.y, p.z);
      uvs.push(0.5 + u.x * 0.5, 0.5 + u.z * 0.5);
    }
    if (map) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    const m = K.mesh(g, map ? '#ffffff' : cr, map ? { ...ram, map, corBase: cr } : ram);
    H.add(m);
    return m;
  };

  /**
   * Nuvem de cachos: UMA malha (icosfera deformada) em volta de C com raios R, borda recortada em
   * gomos (bolhas), afundando no crânio fora da região do cabelo. Devolve a função que leva uma
   * direção (unitária, de C) ao ponto da superfície e o peso de região nele.
   */
  const nuvem = (o: { C: THREE.Vector3; R: THREE.Vector3; d: (yaw: number, pitch: number) => number; tr?: number; bolhas: THREE.Vector3[]; amp: number; abre: number; cr?: string; sobFaixa?: number }) => {
    const tr = o.tr ?? 0.07;
    const cosA = Math.cos(o.abre);
    const ponto = (dir: THREE.Vector3) => {
      let lump = 0;
      for (const b of o.bolhas) lump = Math.max(lump, smooth(cosA, 1, dir.dot(b)));
      const k = 1 + o.amp * (Math.sqrt(lump) - 0.75);
      const P = V(dir.x * o.R.x, dir.y * o.R.y, dir.z * o.R.z).multiplyScalar(k).add(o.C);
      const uq = paramDe(P);
      const { yaw, pitch } = angulos(uq);
      let w = smooth(-tr, tr, o.d(yaw, pitch));
      // sob chapéu: a massa murcha até a faixa (nada acima dela; cresce aos poucos abaixo)
      if (cheio) w *= smooth(bandY, bandY - (o.sobFaixa ?? 0.07), yChapeu(P));
      let Q = naSup(uq, -0.03).lerp(P, w);
      let g = 0;
      if (comFaixa) {
        // a faixa prende a massa na frente (do lado e atrás ela entra por baixo do volume)
        g = smooth(0.11, 0.0, Math.abs(yFaixa(Q) - FAIXA_YB)) * smooth(1.9, 1.4, Math.abs(yaw));
        if (g > 0) {
          const lim = naSup(uq, 0.045);
          if (Q.length() > lim.length()) Q = Q.lerp(lim, g * 0.95);
        }
      }
      return { Q, w, g };
    };
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 34);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-5);
    const P = g.attributes.position as THREE.BufferAttribute;
    const dir = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      dir.set(P.getX(i), P.getY(i), P.getZ(i)).normalize();
      const { Q } = ponto(dir);
      P.setXYZ(i, Q.x, Q.y, Q.z);
    }
    g.computeVertexNormals();
    const m = K.mesh(g, o.cr ?? c2, ram);
    H.add(m);
    return ponto;
  };

  /** pontos de Fibonacci na esfera (direções quase uniformes) */
  const fibo = (n: number, sem = 0) => {
    const out: THREE.Vector3[] = [];
    const ga = PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * ga + sem;
      out.push(V(Math.sin(a) * r, y, Math.cos(a) * r));
    }
    return out;
  };

  /** CARACOL: fita enrolada em espiral, deitada na superfície em P (normal n) — o cacho visto de fora */
  const caracol = (Pc: THREE.Vector3, n: THREE.Vector3, rho: number, w: number, voltas = 1.5, gira = 0, cr = c1) => {
    const e1 = new THREE.Vector3().crossVectors(n, Math.abs(n.y) < 0.9 ? Y : V(1, 0, 0)).normalize();
    const e2 = new THREE.Vector3().crossVectors(n, e1).normalize();
    const pts: THREE.Vector3[] = [],
      refs: THREE.Vector3[] = [];
    const N = 40;
    const tmax = voltas * TAU;
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * tmax;
      const r = rho * (1 - (0.82 * t) / tmax);
      const lev = -0.025 + 0.04 * smooth(0, 1.6, t);
      const a = t + gira;
      pts.push(Pc.clone().addScaledVector(e1, r * Math.cos(a)).addScaledVector(e2, r * Math.sin(a)).addScaledVector(n, lev));
      refs.push(n);
    }
    return fio(pts, { w, h: w * 0.62, chato: 0.6, raiz: 0.7, ponta: 0.7, fim: 0.45, refs, cor: cr, nr: 9, livre: true });
  };

  /** MOLA: cacho pendurado em hélice (o "saca-rolha") a partir de R, descendo `len` */
  const mola = (R: THREE.Vector3, fora: THREE.Vector3, len: number, rho: number, w: number, voltas: number, pai: THREE.Object3D, orig: THREE.Vector3, cr = c1, fase = 0) => {
    const down = V(0, -1, 0);
    const e1 = fora.clone().setY(0).normalize();
    const e2 = new THREE.Vector3().crossVectors(down, e1).normalize();
    const pts: THREE.Vector3[] = [],
      refs: THREE.Vector3[] = [];
    const N = Math.round(26 * voltas);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const c = R.clone().addScaledVector(down, len * u).addScaledVector(e1, 0.02 * u);
      const r = rho * (1 - 0.25 * u) * smooth(0, 0.12, u);
      const a = u * voltas * TAU + fase;
      const off = e1.clone().multiplyScalar(r * Math.cos(a)).addScaledVector(e2, r * Math.sin(a));
      pts.push(c.clone().add(off));
      refs.push(off.lengthSq() > 1e-8 ? off.clone().normalize() : e1.clone());
    }
    return fio(pts, { w, h: w * 0.8, chato: 0.8, raiz: 1, ponta: 0.75, fim: 0.3, refs, cor: cr, nr: 9, pai, orig });
  };

  /**
   * Caminho por CHAVES (yaw, pitch) encadeadas sobre o crânio (arcos), alisado nas quinas, com
   * out = E(yaw, pitch) + extra(t): a mecha SEGUE a casca (nunca entra nela no meio, nunca boia) —
   * só a raiz começa por dentro.
   */
  const trilha = (keys: [number, number][], E: (yaw: number, pitch: number) => number, extra: (t: number) => number, n = 22, onda?: [number, number]): THREE.Vector3[] => {
    const us = keys.map((k) => dirP(k[0], k[1]));
    const Ls: number[] = [];
    let tot = 0;
    for (let i = 0; i < us.length - 1; i++) {
      const L = Math.acos(clamp(us[i].dot(us[i + 1]), -1, 1));
      Ls.push(L);
      tot += L;
    }
    let dirs: THREE.Vector3[] = [];
    for (let j = 0; j <= n; j++) {
      let dd = (j / n) * tot,
        i = 0;
      while (i < Ls.length - 1 && dd > Ls[i]) {
        dd -= Ls[i];
        i++;
      }
      dirs.push(slerpU(us[i], us[i + 1], Ls[i] > 1e-6 ? clamp(dd / Ls[i], 0, 1) : 0).normalize());
    }
    for (let pass = 0; pass < 3; pass++) {
      const prev = dirs;
      dirs = prev.map((u, j) => (j === 0 || j === prev.length - 1 ? u : u.clone().multiplyScalar(2).add(prev[j - 1]).add(prev[j + 1]).normalize()));
    }
    if (onda) {
      // ondulado: desvio de lado (perpendicular ao caminho, na superfície), nada na raiz
      const base = dirs;
      dirs = base.map((u, j) => {
        const a = base[Math.max(0, j - 1)],
          b = base[Math.min(base.length - 1, j + 1)];
        const lado = new THREE.Vector3().crossVectors(u, b.clone().sub(a)).normalize();
        const t = j / n;
        return u.clone().addScaledVector(lado, onda[0] * Math.sin(TAU * onda[1] * t) * smooth(0, 0.25, t)).normalize();
      });
    }
    return dirs.map((u, j) => {
      const { yaw, pitch } = angulos(u);
      return naSup(u, E(yaw, pitch) + extra(j / n));
    });
  };
  /** extra padrão: raiz por dentro da casca, o corpo `h` acima dela, a ponta `solta` a mais */
  const sobe = (h: number, solta = 0) => (t: number) => -0.014 + (h + 0.014) * smooth(0, 0.14, t) + solta * smooth(0.6, 1, t);

  // ---- linhas do cabelo (pitch mínimo por |yaw|)
  const LIM_CURTO = degraus([
    [0, 0.5],
    [0.45, 0.46],
    [0.85, 0.32],
    [1.08, 0.06],
    [1.22, -0.2],
    [1.95, -0.26],
    [2.45, -0.48],
    [PI, -0.56],
  ]);
  const regiaoCurta = (yaw: number, pitch: number) => Math.min(pitch - LIM_CURTO(Math.abs(yaw)), ORELHA(yaw, pitch));
  let vol = 0.05;

  if (id === 'curto' || id === 'grisalho' || id === 'ondulado') {
    const ond = id === 'ondulado';
    const E0 = ond ? 0.03 : 0.026;
    const E = () => E0;
    casca(regiaoCurta, E0, c2);
    let k = 0;
    const camada = () => 0.005 * (k++ % 3);
    const onda: [number, number] | undefined = ond ? [0.06, 1.2] : undefined;
    // redemoinho atrás no topo; mechas largas varrendo pra frente, franja puxada pro lado
    const W: [number, number] = [PI, 1.02];
    const franja: [number, number][] = ond
      ? [
          [-0.72, 0.4],
          [-0.3, 0.46],
          [0.12, 0.47],
          [0.54, 0.42],
        ]
      : [
          [-0.62, 0.47],
          [-0.24, 0.5],
          [0.14, 0.5],
          [0.52, 0.45],
        ];
    franja.forEach(([y1, p1], i) => {
      const c = camada();
      fio(trilha([W, [y1 + 0.1, p1]], E, (t) => sobe(0.012 + c, ond ? 0.016 : 0.008)(t) + 0.012 * Math.sin(PI * t), 20, onda), { w: ond ? 0.2 : 0.18, h: 0.034, cor: i % 2 ? c1 : c3, ponta: 0.5, fim: 0.15 });
    });
    // laterais: do alto até a têmpora/costeleta e por cima da orelha
    for (const s of [-1, 1]) {
      let c = camada();
      fio(trilha([[s * 2.2, 1.0], [s * 1.6, 0.62], [s * 1.12, ond ? -0.14 : 0.02]], E, sobe(0.018 + c, ond ? 0.014 : 0.004), 18, onda), { w: ond ? 0.18 : 0.16, h: 0.032, cor: c1, ponta: 0.5, fim: 0.15 });
      c = camada();
      fio(trilha([[s * 2.3, 0.86], [s * 1.95, 0.55], [s * 1.5, ond ? 0.12 : 0.24]], E, sobe(0.018 + c, ond ? 0.014 : 0.004), 16, onda), { w: ond ? 0.16 : 0.14, h: 0.03, cor: c3, ponta: 0.5, fim: 0.15 });
    }
    // nuca: do redemoinho pra baixo
    for (const q of [-2, -1, 0, 1, 2]) {
      const c = camada();
      fio(trilha([[PI + q * 0.1, 1.02], [PI + q * 0.3, ond ? -0.52 : -0.42]], E, sobe(0.016 + c, ond ? 0.018 : 0.006), 18, onda), { w: ond ? 0.19 : 0.17, h: 0.032, cor: q % 2 ? c1 : c3, ponta: 0.5, fim: 0.15 });
    }
    vol = ond ? 0.075 : 0.065;
  } else if (id === 'fade' || id === 'raspado') {
    // fade: laterais rentes clareando pra pele + topo crespo baixinho mais alto, linha marcada
    const fade = id === 'fade';
    casca(regiaoCurta, fade ? 0.014 : 0.012, fade ? mix(c1, pele, 0.42) : mix(c1, pele, 0.38));
    if (fade) {
      const LIM_TOPO = degraus([
        [0, 0.5],
        [0.5, 0.46],
        [0.9, 0.38],
        [1.4, 0.5],
        [2.2, 0.55],
        [PI, 0.5],
      ]);
      casca((yaw, pitch) => pitch - LIM_TOPO(Math.abs(yaw)), (_y, pitch) => 0.026 + 0.022 * smooth(0.5, 1.2, pitch), c1, 0.03);
      // meio-termo do degradê (uma faixa intermediária)
      casca((yaw, pitch) => Math.min(pitch - LIM_TOPO(Math.abs(yaw)) + 0.22, regiaoCurta(yaw, pitch)), 0.019, mix(c1, pele, 0.2), 0.03);
    }
    vol = fade ? 0.05 : 0.02;
  } else if (id === 'calvo') {
    // ferradura: dos lados e atrás (nunca no topo), a borda de cima recortada em mechinhas
    const LIM_TOPO = degraus([
      [0, 1.6],
      [1.0, 1.6],
      [1.2, 0.3],
      [2.0, 0.32],
      [PI, 0.4],
    ]);
    const d = (yaw: number, pitch: number) => Math.min(regiaoCurta(yaw, pitch), LIM_TOPO(Math.abs(yaw)) + 0.05 * Math.sin(Math.abs(yaw) * 15) - pitch, Math.abs(yaw) - 1.05);
    casca(d, 0.024, c1, 0.03);
    vol = 0.015;
  } else if (id === 'chanel' || id === 'longo' || id === 'liso') {
    const longo = id !== 'chanel';
    const liso = id === 'liso';
    // casca cobrindo as orelhas; no chanel o sino se abre embaixo (nos lados e atrás)
    const LIM = degraus([
      [0, 0.52],
      [0.5, 0.47],
      [0.95, 0.26],
      [1.18, -0.2],
      [PI, -0.5],
    ]);
    const baixo = longo ? -0.4 : -0.34;
    const d = (yaw: number, pitch: number) => Math.min(pitch - LIM(Math.abs(yaw)), pitch - baixo);
    const E = (yaw: number, pitch: number) => 0.026 + (longo ? 0.018 : 0.03) * smooth(0.45, -0.2, pitch) * smooth(0.85, 1.3, Math.abs(yaw));
    casca(d, E, shade(cor, -0.015));
    const part: [number, number] = liso ? [0, 1.32] : [0.42, 1.22];
    const Hh = 0.03;
    let k = 0;
    const camada = () => 0.005 * (k++ % 3);
    if (!longo) {
      // franja reta do chanel: da coroa até acima da sobrancelha, pontas rombas
      [-0.5, -0.17, 0.16, 0.48].forEach((y1, i) => {
        const c = camada();
        fio(trilha([part, [y1 * 0.5 + 0.12, 0.98], [y1, 0.47]], E, sobe(0.016 + c, 0.004), 16), { w: 0.165, h: Hh, cor: i % 2 ? c1 : c3, ponta: 0.72, fim: 0.55 });
      });
    } else if (!liso) {
      // franja de lado: varre a testa ACIMA da sobrancelha e desce na têmpora (atrás do olho)
      const kk: [number, number][][] = [
        [part, [0.05, 0.74], [-0.45, 0.52], [-0.85, 0.34], [-1.06, -0.02]],
        [part, [0.22, 0.64], [-0.18, 0.49], [-0.58, 0.44], [-0.92, 0.24]],
      ];
      kk.forEach((keys, i) => fio(trilha(keys, E, sobe(0.022 + i * 0.006), 24), { w: 0.19, h: Hh, cor: i ? c3 : c1, ponta: 0.55 }));
    }
    // dos lados e de trás: sobe pelo topo e desce ATRÁS do rosto (|yaw| >= 1)
    const fimP = longo ? -0.3 : baixo + 0.03;
    const cadeias: { keys: [number, number][]; yy: number }[] = [];
    for (const s of [-1, 1]) {
      if (liso)
        cadeias.push({
          yy: 1.0,
          keys: [
            [s * 0.04, 1.3],
            [s * 0.36, 0.76],
            [s * 0.82, 0.45],
            [s * 1.0, 0.05],
            [s * 1.0, fimP],
          ],
        });
      [1.0, 1.32, 1.65, 2.0, 2.35, 2.7, 3.02].forEach((yy, i) =>
        cadeias.push({
          yy,
          keys: [liso ? [s * 0.05, 1.32 - i * 0.025] : part, [s * Math.max(0.55, yy * 0.78), 0.84], [s * yy, 0.3], [s * yy, fimP]],
        }),
      );
    }
    cadeias.push({ yy: PI, keys: [liso ? [0, 1.3] : part, [PI, 0.84], [PI, 0.3], [PI, fimP]] });
    cadeias.forEach(({ keys, yy }, i) => {
      const c = camada();
      const ex = longo ? sobe(0.018 + c) : (t: number) => -0.014 + (0.026 + c) * smooth(0, 0.14, t) - 0.02 * smooth(0.82, 1, t);
      const sobre = trilha(keys, E, ex, 24);
      if (!longo) {
        fio(sobre, { w: 0.17, h: Hh, cor: i % 2 ? c1 : c3, ponta: 0.72, fim: 0.45 });
        return;
      }
      // comprido: da altura do queixo, pendura
      const fim = sobre[sobre.length - 1];
      const fora = V(fim.x, 0, fim.z).normalize();
      const atras = yy > 1.75;
      const q = atras ? 0.6 : 0.46;
      const hang = [fim.clone().addScaledVector(fora, 0.02).add(V(0, -0.12, 0)), fim.clone().addScaledVector(fora, 0.03).add(V(0, -q * 0.6, atras ? -0.02 : 0)), fim.clone().addScaledVector(fora, 0.02).add(V(0, -q, atras ? -0.04 : 0.01))];
      fio([...sobre, ...hang], { w: 0.15, h: Hh, cor: i % 2 ? c1 : c3, ponta: 0.62, fim: 0.3, n: 32 });
    });
    vol = longo ? 0.06 : 0.065;
  } else if (id === 'coque' || id === 'rabo') {
    const coque = id === 'coque';
    // casca rente (cabelo puxado), da cor da mecha: a linha do cabelo é a borda lisa dela; as mechas
    // finas nascem logo atrás e vão até o elástico (o penteado)
    casca(regiaoCurta, 0.022, c1);
    const pBack = cheio ? pitchFaixa(PI) - (coque ? 0.36 : 0.18) : coque ? 0.98 : 0.22;
    const alvo: [number, number] = [PI, pBack];
    const pontos: [number, number][] = [
      [0, 0.5],
      [-0.38, 0.47],
      [0.38, 0.47],
      [-0.78, 0.36],
      [0.78, 0.36],
      [-1.15, 0.1],
      [1.15, 0.1],
      [-1.95, 0.0],
      [1.95, 0.0],
      [-2.4, -0.35],
      [2.4, -0.35],
      [-2.9, -0.46],
      [2.9, -0.46],
      [PI, -0.5],
    ];
    pontos.forEach(([y0, p0], k) => {
      const c = 0.004 * (k % 3);
      const pts = trilha([[y0, p0 + 0.05], alvo], () => 0.022, (t) => -0.008 + (0.016 + c) * smooth(0, 0.2, t) - 0.008 * smooth(0.85, 1, t), 20);
      fio(pts, { w: 0.13, h: 0.016, cor: k % 3 ? c2 : c3, ponta: 0.45, raiz: 0.55, fim: 0.3 });
    });
    const A = naSup(dirP(PI, pBack), 0.0);
    const n = normalSup(A);
    if (coque) {
      // coque em caracol: fita grossa enrolada em cone
      const e1 = new THREE.Vector3().crossVectors(n, Y).normalize();
      const e2 = new THREE.Vector3().crossVectors(n, e1).normalize();
      const pts: THREE.Vector3[] = [],
        refs: THREE.Vector3[] = [];
      const N = 70,
        tm = 2.3 * TAU;
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * tm;
        const r = 0.12 * (1 - (0.78 * t) / tm);
        pts.push(A.clone().addScaledVector(e1, r * Math.cos(t)).addScaledVector(e2, r * Math.sin(t)).addScaledVector(n, 0.03 + 0.1 * (t / tm)));
        refs.push(n);
      }
      fio(pts, { w: 0.068, h: 0.06, chato: 0.9, raiz: 0.6, ponta: 0.75, fim: 0.5, refs, cor: c1, nr: 10, livre: true });
      const lc = K.toro(0.1, 0.024, '#ff6b7a');
      lc.position.copy(A).addScaledVector(n, 0.03);
      lc.quaternion.setFromUnitVectors(V(0, 0, 1), n);
      H.add(lc);
    } else {
      const lc = K.toro(0.05, 0.022, '#ff6b7a');
      lc.position.copy(A).addScaledVector(n, 0.035);
      lc.quaternion.setFromUnitVectors(V(0, 0, 1), n);
      H.add(lc);
      // o rabo: 5 mechas que saem do elástico e caem (grupo com mola)
      const Ap = A.clone().addScaledVector(n, 0.05);
      const g = grp(H, Ap.x, Ap.y, Ap.z);
      molas.push({ g, rest: V(0, -0.8, -0.6).normalize(), L0: V(0, -1, 0), len: 0.36, grav: 0.55, max: 1.0, tau: 0.16, w: 10 });
      // no espaço do grupo: +Y local = pra cima; o rabo pende em −Y (L0)
      // feixe redondo: 7 mechas em volta do eixo (abre no meio, fecha nas pontas)
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU + 0.4;
        const ox = Math.sin(a),
          oz = Math.cos(a);
        const r = (f: number) => V(ox * f, 0, oz * f * 0.8);
        const pts = [r(0.012).add(V(0, 0, -0.01)), r(0.03).add(V(0, -0.07, -0.09)), r(0.05).add(V(0, -0.25, -0.12)), r(0.045).add(V(0, -0.45, -0.08)), r(0.02).add(V(0.012, -0.6, -0.01))];
        const sp = suave(pts, 22);
        const refs = sp.map(() => V(ox, 0, oz * 0.8 - 0.4).normalize());
        fio(sp, { w: 0.07, h: 0.045, chato: 0.6, cor: k % 2 ? c1 : c3, ponta: 0.5, refs, pai: g, livre: true });
      }
    }
    vol = 0.04;
  } else if (id === 'trancas') {
    // BOX BRAIDS: couro cabeludo repartido em quadrados (textura vista de cima) + tranças com gomos,
    // raízes espalhadas pela cabeça; atrás descem pelas costas, duas de cada lado na frente do ombro
    const texTop = canvasTex(256, 256, (g, W, Hh) => {
      g.fillStyle = c1;
      g.fillRect(0, 0, W, Hh);
      g.strokeStyle = shade(c1, 0.035);
      g.lineWidth = 2;
      for (let x = 0; x <= W; x += 24) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, Hh);
        g.stroke();
      }
      for (let y = 0; y <= Hh; y += 30) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(W, y);
        g.stroke();
      }
    });
    const LIM_T = degraus([
      [0, 0.52],
      [0.5, 0.47],
      [0.9, 0.3],
      [1.12, 0.0],
      [1.25, -0.16],
      [2.0, -0.28],
      [PI, -0.5],
    ]);
    casca((yaw, pitch) => Math.min(pitch - LIM_T(Math.abs(yaw)), ORELHA(yaw, pitch)), 0.026, c1, 0.04, texTop);
    const tex = texTranca(c1);
    const conta = (pai: THREE.Object3D, p: THREE.Vector3, d: THREE.Vector3, r: number) => {
      const c = K.mesh(new THREE.CylinderGeometry(r * 1.3, r * 1.3, r * 2.4, 12), '#ffc83d', { metal: true });
      c.position.copy(p);
      c.quaternion.setFromUnitVectors(Y, d);
      pai.add(c);
    };
    // atrás: grupo com mola (pivô na nuca)
    const piv = V(0, -0.05, -0.12);
    const atras = grp(H, piv.x, piv.y, piv.z);
    molas.push({ g: atras, rest: V(0, -1, -0.1).normalize(), L0: V(0, -1, 0), len: 0.5, grav: 0.4, max: 0.5, tau: 0.22, w: 8 });
    const raizes: [number, number][] = [];
    for (const [pr, n, a0, a1] of [
      [0.82, 5, 2.35, 3.93],
      [0.5, 7, 1.9, 4.38],
      [0.16, 8, 1.75, 4.53],
    ] as [number, number, number, number][])
      for (let i = 0; i < n; i++) raizes.push([a0 + ((a1 - a0) * (i + 0.5)) / n + (pr === 0.5 ? 0.06 : 0), pr]);
    raizes.forEach(([yaw0, p0], i) => {
      const yaw = yaw0 > PI ? yaw0 - TAU : yaw0;
      const pFim = -0.3;
      const out0 = 0.032 + (0.82 - p0) * 0.02;
      const sobre = arco([yaw, cheio ? Math.min(p0, pitchFaixa(yaw) - 0.05) : p0], [yaw * 0.96 + (yaw > 0 ? 0.02 : -0.02), pFim], out0, 0.055, 0.004, 0, 10);
      const fim = sobre[sobre.length - 1];
      const fora = V(fim.x, 0, fim.z).normalize();
      const u = (yaw > 0 ? PI - yaw : -PI - yaw) / 1.6; // −1..1 de um lado ao outro
      const len = 0.78 - Math.abs(u) * 0.22 - (0.82 - p0) * 0.05;
      const hang = [fim.clone().addScaledVector(fora, 0.03).add(V(0, -0.18, 0)), fim.clone().addScaledVector(fora, 0.04).add(V(u * 0.03, -len * 0.62, -0.03)), fim.clone().addScaledVector(fora, 0.04).add(V(u * 0.05, -len, -0.05))];
      const r = 0.021 + (i % 2) * 0.003;
      const m = fio([...sobre, ...hang], { w: r, h: r, chato: 1, nr: 8, raiz: 1, ponta: 0.96, fim: 0.7, gomos: [15, 0.24], map: tex, pai: atras, orig: piv, n: 44 });
      if (m && i % 3 === 1) conta(atras, hang[2].clone().sub(piv), V(0, -1, 0), r);
    });
    // na frente: duas de cada lado, emoldurando o rosto e caindo na frente do ombro
    for (const s of [-1, 1]) {
      const pv = V(s * 0.3, -0.12, 0.05);
      const fr = grp(H, pv.x, pv.y, pv.z);
      molas.push({ g: fr, rest: V(s * 0.12, -1, 0.08).normalize(), L0: V(0, -1, 0), len: 0.4, grav: 0.45, max: 0.5, tau: 0.2, w: 9 });
      for (let k = 0; k < 2; k++) {
        const y0 = s * (1.02 + k * 0.2);
        const p0 = cheio ? pitchFaixa(y0) - 0.05 : LIM_T(Math.abs(y0)) + 0.1;
        const sobre = arco([y0 - s * 0.25, p0 + 0.15], [s * (1.28 + k * 0.2), -0.05], 0.032, 0.05, 0.0, 0, 8);
        const fim = sobre[sobre.length - 1];
        const len = 0.6 - k * 0.06;
        const hang = [fim.clone().add(V(s * 0.04, -0.16, 0.02)), fim.clone().add(V(s * 0.05, -len * 0.62, 0.08 - k * 0.04)), fim.clone().add(V(s * 0.03, -len, 0.12 - k * 0.05))];
        const m = fio([...sobre, ...hang], { w: 0.021, h: 0.021, chato: 1, nr: 8, raiz: 1, ponta: 0.96, fim: 0.7, gomos: [12, 0.24], map: tex, pai: fr, orig: pv, n: 36 });
        if (m && k === 0) conta(fr, hang[2].clone().sub(pv), V(0, -1, 0), 0.021);
      }
    }
    vol = 0.05;
  } else if (id === 'black' || id === 'cacheado' || id === 'cachinhos') {
    const black = id === 'black',
      cach = id === 'cacheado',
      mini = id === 'cachinhos';
    // massa: centro, raios e a linha do cabelo (testa livre; orelha livre só nos cachinhos curtos)
    const C = V(0, black ? 0.07 : cach ? 0.0 : 0.05, black ? -0.04 : -0.035);
    const R = black ? V(0.6, 0.53, 0.56) : cach ? V(0.52, 0.5, 0.5) : V(0.48, 0.44, 0.465);
    if (cheio) R.multiplyScalar(0.92);
    const LIM = degraus(
      mini
        ? [
            [0, 0.56],
            [0.5, 0.5],
            [0.9, 0.34],
            [1.15, 0.05],
            [1.3, -0.08],
            [2.0, -0.18],
            [2.5, -0.38],
            [PI, -0.46],
          ]
        : [
            [0, 0.54],
            [0.5, 0.48],
            [0.95, 0.26],
            [1.2, -0.3],
            [2.0, -0.6],
            [PI, -0.95],
          ],
    );
    const d = (yaw: number, pitch: number) => (mini ? Math.min(pitch - LIM(Math.abs(yaw)), ORELHA(yaw, pitch) + 0.02) : pitch - LIM(Math.abs(yaw)));
    const nB = black ? 96 : cach ? 72 : 64;
    const bolhas = fibo(nB, 0.3);
    const ponto = nuvem({ C, R, d, tr: 0.08, bolhas, amp: black ? 0.1 : cach ? 0.12 : 0.13, abre: black ? 0.26 : cach ? 0.29 : 0.3, cr: mini ? c2 : c1, sobFaixa: mini ? 0.03 : 0.06 });
    // caracóis na massa (o cacho visto de fora): um por bolha, no alto dela, onde é cabelo de verdade;
    // no escuro, tom quase igual ao da massa (textura, não bolinha de enfeite)
    const rho = black ? 0.05 : cach ? 0.056 : 0.058;
    const wC = black ? 0.022 : cach ? 0.025 : 0.026;
    const cC = mini ? c1 : shade(c1, 0.03);
    bolhas.forEach((b, i) => {
      const { Q, w, g } = ponto(b);
      if (w < 0.92 || g > 0.05) return;
      // sob chapéu: caracol inteiro abaixo da faixa (senão ele sobe por dentro da copa e a incha); na
      // tira de cabelo logo abaixo da aba, um caracol menor
      let k = 1;
      if (cheio && yChapeu(Q) > bandY - rho * 1.6) {
        k = 0.6;
        if (yChapeu(Q) > bandY - rho * k * 1.5) return;
      }
      if (comFaixa && Math.abs(yFaixa(Q) - FAIXA_YB) < 0.12) return;
      const n = Q.clone().sub(C).normalize();
      caracol(Q, n, k * rho * (0.9 + 0.05 * ((i * 7) % 5)), k * wC * 1.1, 1.3, i * 1.7, mini && i % 3 === 0 ? c3 : cC);
    });
    if (cach) {
      // molas penduradas na barra de trás e dos lados (o cacho comprido)
      const piv = V(0, -0.18, -0.18);
      const G = grp(H, piv.x, piv.y, piv.z);
      molas.push({ g: G, rest: V(0, -1, -0.12).normalize(), L0: V(0, -1, 0), len: 0.3, grav: 0.35, max: 0.4, tau: 0.2, w: 9 });
      const nM = 11;
      for (let k = 0; k < nM; k++) {
        const yaw = PI + (k / (nM - 1) - 0.5) * 3.3;
        const dir = V(Math.sin(yaw), -0.55, Math.cos(yaw)).normalize();
        const { Q, w } = ponto(dir);
        if (w < 0.5) continue;
        if (cheio && yChapeu(Q) > bandY - 0.05) continue;
        const fora = V(Q.x, 0, Q.z).normalize();
        const R0 = Q.clone().addScaledVector(fora, -0.05);
        mola(R0, fora, 0.24 + 0.06 * ((k * 5) % 3), 0.04, 0.03, 3.2, G, piv, k % 2 ? c1 : c3, k * 1.3);
      }
    }
    vol = cheio ? (black ? 0.05 : 0.04) : black ? 0.24 : cach ? 0.15 : 0.08;
  } else {
    casca(regiaoCurta, 0.03, c1);
  }
  H.userData.vol = vol;
  return { vol, frame: H };
}

/** textura das box braids: chevrons (a trama) em dois tons */
function texTranca(cor: string): THREE.CanvasTexture {
  // UM "V" por gomo (o ladrilho repete uma vez por gomo da trança): a trama lê como trança, não anel
  const t = canvasTex(64, 64, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    g.strokeStyle = shade(cor, -0.05);
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(-4, H * 0.2);
    g.lineTo(W / 2, H * 0.62);
    g.lineTo(W + 4, H * 0.2);
    g.stroke();
    g.strokeStyle = shade(cor, 0.12);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(-4, H * 0.42);
    g.lineTo(W / 2, H * 0.84);
    g.lineTo(W + 4, H * 0.42);
    g.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ------------------------------------------------------------------ medidas do cabelo (pro chapéu)

/** vértices do cabelo no espaço da cabeça (pra medir a copa) */
function verticesDoCabelo(head: THREE.Object3D, cabelo: THREE.Object3D, cada: (p: THREE.Vector3) => void) {
  head.updateWorldMatrix(true, true);
  const inv = head.matrixWorld.clone().invert();
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  cabelo.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m4.multiplyMatrices(inv, m.matrixWorld);
    const P = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) {
      p.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m4);
      cada(p);
    }
  });
}

/** fator f (≥ 1) pra copa elipsoide `base` (no referencial do chapéu) conter o cabelo e o crânio acima da faixa */
function medeCopa(head: THREE.Object3D, cabelo: THREE.Object3D | null, tilt: number, bandY: number, base: THREE.Vector3, margem = 0.012): number {
  const ct = Math.cos(tilt),
    st = Math.sin(tilt);
  let f = 1;
  const teste = (p: THREE.Vector3, m: number) => {
    const qy = p.y * ct + p.z * st,
      qz = -p.y * st + p.z * ct;
    if (qy < bandY + 0.004) return;
    const s = Math.hypot(p.x / (base.x - m), qy / (base.y - m), qz / (base.z - m));
    if (s > f) f = s;
  };
  // crânio (+ orelha, que fica abaixo)
  for (let i = 0; i < 400; i++) {
    const y = 1 - ((i + 0.5) / 400) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.39996;
    teste(naSup(V(Math.sin(a) * r, y, Math.cos(a) * r), 0.008), margem);
  }
  if (cabelo) verticesDoCabelo(head, cabelo, (p) => teste(p, margem));
  return f;
}

/** raio do cabelo no anel (plano inclinado `inc`, altura yB), por raio vindo de fora — pra faixa e fone */
function aneldoCabelo(head: THREE.Object3D, cabelo: THREE.Object3D | null, inc: number, yB: number, n: number, folgaMax: number): THREE.Vector3[] {
  head.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  cabelo?.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  const rc = new THREE.Raycaster();
  const ci = Math.cos(inc),
    si = Math.sin(inc);
  /** do referencial do anel (q) pro da cabeça */
  const daq = (q: THREE.Vector3) => V(q.x, q.y * ci - q.z * si, q.y * si + q.z * ci);
  const out: THREE.Vector3[] = [];
  const rs: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const dirq = V(Math.sin(a), 0, Math.cos(a));
    // crânio nesse ângulo: bisseção no raio
    let lo = 0,
      hi = 1;
    for (let k = 0; k < 28; k++) {
      const m = (lo + hi) / 2;
      const p = daq(V(dirq.x * m, yB, dirq.z * m));
      if (alturaSobre(p) > 0) hi = m;
      else lo = m;
    }
    const rS = (lo + hi) / 2;
    let r = rS + 0.012;
    if (meshes.length) {
      const o = head.localToWorld(daq(V(dirq.x * 1.6, yB, dirq.z * 1.6)));
      const alvo = head.localToWorld(daq(V(0, yB, 0)));
      rc.set(o, alvo.clone().sub(o).normalize());
      const hit = rc.intersectObjects(meshes, false)[0];
      if (hit) {
        const pl = head.worldToLocal(hit.point.clone());
        const rq = Math.hypot(pl.x, -pl.y * si + pl.z * ci);
        if (rq > r) r = rq <= rS + folgaMax ? rq : rS + 0.03;
      }
    }
    rs.push(r);
  }
  // envelope de cima alisado (nunca abaixo do medido): sem dente onde um raio pegou o cabelo e o vizinho não
  for (let pass = 0; pass < 6; pass++) {
    const prev = rs.slice();
    for (let i = 0; i < n; i++) rs[i] = Math.max(prev[i], (prev[(i - 1 + n) % n] + prev[i] * 2 + prev[(i + 1) % n]) / 4);
  }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    out.push(daq(V(Math.sin(a) * rs[i], yB, Math.cos(a) * rs[i])));
  }
  return out;
}

// ------------------------------------------------------------------ chapéus

/**
 * Aba de boné: um crescente FINO preso no arco da frente da faixa (a borda de dentro segue a copa),
 * projetando pra frente; desce ~8° no mundo e curva pra baixo nas laterais. Seção = retângulo
 * arredondado. Em cima a cor do boné; embaixo um tom mais escuro (grupo 1).
 */
function abaBone(K: Kit, cor: string, Rx: number, Rz: number, bandY: number, tilt: number): THREE.Mesh {
  const ns = 44,
    nr = 18;
  const thMax = 0.84; // meia abertura do arco (rad, paramétrico da elipse): a aba é mais estreita que a copa
  const D = 0.4; // quanto projeta na frente
  const esp = 0.016;
  const desce = Math.tan(-tilt + 0.05); // o referencial sobe a frente em −tilt: a aba desconta e desce ~3°
  const pos: number[] = [],
    idx: number[] = [];
  const sp = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);
  for (let i = 0; i <= ns; i++) {
    const s = (i / ns) * 2 - 1;
    const th = s * thMax;
    const inner = V(Rx * Math.sin(th) * 0.975, bandY - 0.004, Rz * Math.cos(th) * 0.975);
    const nE = V(Math.sin(th) / Rx, 0, Math.cos(th) / Rz).normalize();
    const n = nE.lerp(V(0, 0, 1), 0.45).normalize();
    const W = D * Math.pow(Math.max(0, 1 - s * s), 0.55);
    const t = esp * (0.55 + 0.45 * Math.pow(Math.max(0, 1 - s * s), 0.3));
    for (let j = 0; j < nr; j++) {
      const f = (j / nr) * TAU;
      const rho = 0.5 * (1 - sp(Math.cos(f), 0.3)); // 0 = borda de dentro, 1 = de fora
      const v = 0.5 * t * sp(Math.sin(f), 0.3);
      const r = rho * W;
      const y = -desce * r - 0.17 * s * s * Math.pow(r / D, 0.8) + v;
      pos.push(inner.x + n.x * r, inner.y + y, inner.z + n.z * r);
    }
  }
  const geo = new THREE.BufferGeometry();
  const baixo: number[] = [];
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nr; j++) {
      const a = i * nr + j,
        b = i * nr + ((j + 1) % nr),
        c = (i + 1) * nr + j,
        d = (i + 1) * nr + ((j + 1) % nr);
      (j >= nr / 2 ? baixo : idx).push(a, b, c, b, d, c);
    }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex([...idx, ...baixo]);
  geo.addGroup(0, idx.length, 0);
  geo.addGroup(idx.length, baixo.length, 1);
  geo.computeVertexNormals();
  K.geos.add(geo);
  const m = new THREE.Mesh(geo, [K.mat(cor), K.mat(shade(cor, -0.12))]);
  m.userData.ol = true;
  return m;
}

/** chapéus — boné e touca medidos pelo cabelo (que já veio aparado na faixa deles) */
export function montaChapeu(K: Kit, head: THREE.Group, id: string, vol: number, cor: string, frame: THREE.Group | null, molas: Mola[]) {
  if (!id || id === 'nada') return;
  const cabelo = frame;
  const tilt = CHAPEU_INC[id] ?? -0.18;
  const bandY = FAIXA_Y[id] ?? 0.06;
  if (id === 'bone') {
    const F = grp(head, 0, 0, 0, 'bone');
    F.rotation.x = tilt;
    // copa um pouco mais baixa que um hemisfério, justa no crânio; cresce só o que o cabelo pedir
    const e = 0.026;
    const base = V(HA + e, (HB + e) * 0.88, HC + e);
    const f = medeCopa(head, cabelo, tilt, bandY, base);
    const Rx = base.x * f,
      Ry = base.y * f,
      Rz = base.z * f;
    const thC = Math.acos(clamp(bandY / Ry, -1, 1));
    const tex = canvasTex(512, 256, (g, W, H) => {
      g.fillStyle = cor;
      g.fillRect(0, 0, W, H);
      g.strokeStyle = shade(cor, -0.13);
      g.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const x = (i / 6) * W + W / 12;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, H);
        g.stroke();
      }
      // pespontos dos gomos
      g.strokeStyle = shade(cor, 0.12);
      g.lineWidth = 2;
      g.setLineDash([6, 6]);
      for (let i = 0; i < 6; i++) {
        const x = (i / 6) * W + W / 12;
        for (const dx of [-7, 7]) {
          g.beginPath();
          g.moveTo(x + dx, 30);
          g.lineTo(x + dx, H);
          g.stroke();
        }
      }
      // a abertura do regulador, atrás (u = 0,75; a faixa é a base do canvas): um arco escuro com
      // pesponto em volta — pintado (recortar a malha deixava a borda em escada)
      g.setLineDash([]);
      g.fillStyle = shade(cor, -0.36);
      g.beginPath();
      g.ellipse(W * 0.75, H, 30, 64, 0, PI, TAU);
      g.fill();
      g.strokeStyle = shade(cor, 0.12);
      g.lineWidth = 2;
      g.setLineDash([5, 5]);
      g.beginPath();
      g.ellipse(W * 0.75, H, 38, 72, 0, PI, TAU);
      g.stroke();
    });
    // frente estruturada: o painel da frente sobe mais reto (boné, não tigela) — só pra fora, nunca pra
    // dentro (o que coube na medida continua cabendo)
    const gC = new THREE.SphereGeometry(1, 96, 40, 0, TAU, 0, thC);
    const yb = Math.cos(thC);
    const PC = gC.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < PC.count; i++) {
      const x = PC.getX(i),
        y = PC.getY(i),
        z = PC.getZ(i);
      const k = Math.max(0, z) * smooth(yb, 0.75, y) * (1 - smooth(0.75, 1, y));
      PC.setXYZ(i, x * (1 + 0.04 * k), y + 0.05 * k, z * (1 + 0.1 * k));
    }
    gC.computeVertexNormals();
    const copa = K.mesh(gC, '#ffffff', { map: tex, side: THREE.DoubleSide, corBase: cor });
    copa.scale.set(Rx, Ry, Rz);
    F.add(copa);
    // o regulador: uma tira atravessando a base da abertura
    {
      const pts: THREE.Vector3[] = [],
        refs: THREE.Vector3[] = [];
      const rB0 = Math.sin(thC);
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        const a = PI - 0.36 + 0.72 * u;
        const k = 1.0 + 0.012 * Math.sin(PI * u); // as pontas entram na copa
        pts.push(V(Math.sin(a) * Rx * rB0 * k, bandY + 0.022, Math.cos(a) * Rz * rB0 * k));
        refs.push(V(Math.sin(a), 0, Math.cos(a)));
      }
      F.add(
        K.mesh(
          fitaGeo(
            pts,
            refs,
            () => 0.018,
            () => 0.008,
            8,
            0.6,
          ),
          shade(cor, -0.1),
        ),
      );
    }
    F.add(at(K.esfera(0.03, 0.016, 0.03, shade(cor, -0.06)), 0, Ry - 0.002, 0));
    // sem anel de faixa por fora (a carneira de boné fica por dentro): o anel lia "tigela/capacete"
    const rB = Math.sin(thC);
    F.add(abaBone(K, cor, Rx * rB, Rz * rB, bandY, tilt));
  } else if (id === 'gorro' || id === 'touca') {
    const F = grp(head, 0, 0, 0, 'touca');
    F.rotation.x = tilt;
    const e = 0.04;
    const base = V(HA + e, HB + e, HC + e);
    const f = medeCopa(head, cabelo, tilt, bandY, base, 0.008);
    const Rx = base.x * f,
      Rz = base.z * f;
    const Ry = base.y * f + 0.09;
    const thC = Math.acos(clamp(bandY / Ry, -1, 1));
    const copa = K.mesh(
      new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, thC),
      '#ffffff',
      {
        map: canvasTex(512, 256, (g, W, H) => {
          g.fillStyle = cor;
          g.fillRect(0, 0, W, H);
          g.fillStyle = shade(cor, -0.06);
          for (let x = 0; x < W; x += 16) g.fillRect(x, 0, 6, H);
        }),
        side: THREE.DoubleSide,
        corBase: cor,
      },
    );
    copa.scale.set(Rx, Ry, Rz);
    F.add(copa);
    // barra dobrada: fita grossa canelada em volta, por fora da copa
    const rB = Math.sin(thC);
    const pts: THREE.Vector3[] = [],
      refs: THREE.Vector3[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      pts.push(V(Math.sin(a) * (Rx * rB + 0.018), bandY + 0.045, Math.cos(a) * (Rz * rB + 0.018)));
      refs.push(V(Math.sin(a), 0, Math.cos(a)));
    }
    const geo = fitaGeo(
      pts,
      refs,
      () => 0.055,
      () => 0.024,
      12,
      0.4,
      true,
      1,
    );
    const texB = canvasTex(512, 64, (g, W, H) => {
      g.fillStyle = shade(cor, -0.07);
      g.fillRect(0, 0, W, H);
      g.fillStyle = shade(cor, -0.14);
      for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 3, H);
    });
    // UV da barra: volta = v (ao longo do anel)
    const uvA = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getY(i) * 24, uvA.getX(i));
    texB.wrapS = texB.wrapT = THREE.RepeatWrapping;
    F.add(K.mesh(geo, '#ffffff', { map: texB, corBase: cor }));
    const pg = grp(F, 0, Ry - 0.01, 0);
    molas.push({ g: pg, rest: V(0, 1, 0), L0: V(0, 1, 0), len: 0.08, grav: -0.1, max: 0.5, tau: 0.12, w: 13 });
    pg.add(at(K.esfera(0.085, 0.085, 0.085, '#fff3f5'), 0, 0.06, 0));
  } else if (id === 'chapeu') {
    const F = grp(head, 0, 0, 0, 'chapeu');
    F.rotation.x = tilt;
    const e = 0.03;
    const base = V(HA + e, HB + e + 0.08, HC + e);
    const f = medeCopa(head, cabelo, tilt, bandY, base);
    const thB = Math.acos(clamp(bandY / (base.y * f), -1, 1));
    const rB = Math.sin(thB);
    const copa = K.mesh(new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, thB), cor, { side: THREE.DoubleSide });
    copa.scale.set(base.x * f, base.y * f, base.z * f);
    F.add(copa);
    const fita = K.toro(1, 0.03, shade(cor, -0.35));
    fita.rotation.x = PI / 2;
    fita.scale.set(base.x * f * rB + 0.006, base.z * f * rB + 0.006, 1.4);
    fita.position.y = bandY + 0.03;
    F.add(fita);
    const aba = K.mesh(new THREE.CylinderGeometry(0.62, 0.64, 0.024, 48), shade(cor, -0.04));
    aba.position.y = bandY - 0.004;
    F.add(aba);
  } else if (id === 'faixa') {
    // faixa de cabelo: fita lisa que passa POR CIMA do cabelo no anel dela (medido por raio) e afunda
    // na massa dos cachos (que já veio com o sulco)
    const anel = aneldoCabelo(head, cabelo, FAIXA_INC, FAIXA_YB, 72, 0.14);
    const ci = Math.cos(FAIXA_INC),
      si = Math.sin(FAIXA_INC);
    const nAnel = V(0, ci, si); // normal do plano do anel, no espaço da cabeça
    const pts = anel.map((p) => {
      const r = p.clone().addScaledVector(nAnel, -p.dot(nAnel));
      return p.clone().addScaledVector(r.normalize(), 0.014);
    });
    const refs = anel.map((p) => p.clone().addScaledVector(nAnel, -p.dot(nAnel)).normalize());
    const geo = fitaGeo(
      pts,
      refs,
      () => 0.034,
      () => 0.014,
      12,
      0.5,
      true,
    );
    head.add(K.mesh(geo, cor));
  } else if (id === 'fone') {
    const v = Math.max(vol, cabelo ? (cabelo.userData.vol as number) ?? 0 : 0);
    const R = HA + 0.06 + v * 0.8;
    const arco = K.toro(R, 0.026, '#3a3d52', {}, PI, 8, 30);
    arco.scale.y = (HB + 0.08 + v * 0.6) / R;
    arco.position.y = -0.02;
    head.add(arco);
    for (const s of [-1, 1]) {
      head.add(at(K.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.075, 28), '#3a3d52'), s * (HA + 0.03 + v * 0.5), -0.05, 0, 0, 0, PI / 2));
      head.add(at(K.mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 28), cor, { ol: false }), s * (HA + 0.072 + v * 0.5), -0.05, 0, 0, 0, PI / 2));
    }
  }
}

export { normalSup, Y };
