// CABELO ANIME: penteados feitos de MECHAS — cada mecha é uma geometria própria (folha grossa que nasce
// larga no couro cabeludo e termina em ponta), com contorno marcado, alternando dois tons e com a faixa
// de brilho ("anel de luz") pintada na textura. Por baixo, uma casca na cor mais escura tapa o couro.
// Mecânica do gênero, desenho nosso: nada de penteado de personagem conhecido.
//
// A mecha anda PELA SUPERFÍCIE da cabeça (yaw/pitch → sup(), que já conhece o queixo afinado) e pode
// continuar em queda livre (cabelo comprido): a linha central vira uma Catmull-Rom e a seção é uma
// lente (achatada contra a cabeça, bojuda pra fora).
import * as THREE from 'three';
import { Kit, TAU, at, canvasTex, clamp, grp, loft, tom } from './kit';
import { HA, HB, HC } from './corpo';
import { sup } from './rosto';
import type { Mola } from './cabelo';

/** penteados que têm versão anime (os outros caem no penteado de vinil, com o rosto anime) */
export const PENTEADOS_ANIME = ['curto', 'fade', 'chanel', 'longo', 'rabo', 'cachinhos', 'cacheado', 'black', 'coque', 'ondulado'];

type Mecha = {
  /** raiz no couro cabeludo (rad) */
  yaw: number;
  pitch: number;
  /** quanto anda pela superfície até a ponta (rad); dPitch < 0 = desce */
  dYaw?: number;
  dPitch: number;
  /** largura na parte mais larga (unidades da cabeça) */
  larg: number;
  /** espessura / largura */
  esp?: number;
  /** folga da raiz e o quanto a ponta descola da cabeça (ponta espetada) */
  out0?: number;
  lift?: number;
  /** a ponta vira pro lado (rad de yaw, quadrático na ponta) */
  torce?: number;
  /** continua em queda livre depois da superfície (unidades da cabeça), abrindo `abre` pra fora */
  queda?: number;
  abre?: number;
  /** a ponta da queda curva pra dentro (− ) ou pra fora (+) */
  curva?: number;
  /** onda lateral ao longo da mecha (rad de yaw): cabelo ondulado/cacheado */
  onda?: number;
  /** a mecha estufa no meio e a ponta volta pra cabeça (o "C" do cacho fofo) */
  bojo?: number;
  cor?: 0 | 1;
};

/**
 * textura da mecha: a cor, um FIO ESCURO nas duas bordas da lente (u = 0,25 e 0,75 — é onde a mecha
 * vira de lado pra câmera: separa uma mecha da outra mesmo quando o contorno de silhueta não aparece) e
 * uma faixa de brilho fina, em dentes, só do lado de fora.
 */
function texMecha(cor: string, brilho: number): THREE.CanvasTexture {
  return canvasTex(128, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // brilho: v cresce pra cima (o canvas é invertido): y = (1 − v)·H
    const y0 = (1 - (brilho + 0.06)) * H,
      y1 = (1 - brilho) * H;
    g.fillStyle = tom(cor, 1.22);
    g.beginPath();
    g.moveTo(W * 0.36, y1);
    g.lineTo(W * 0.42, y0);
    g.lineTo(W * 0.5, y0 + (y1 - y0) * 0.45);
    g.lineTo(W * 0.58, y0);
    g.lineTo(W * 0.64, y1);
    g.closePath();
    g.fill();
    // a face de dentro, um tom abaixo (aparece onde a mecha vira)...
    g.fillStyle = tom(cor, 0.78);
    g.fillRect(0, 0, W * 0.3, H);
    g.fillRect(W * 0.7, 0, W * 0.3, H);
    // ...e o fio escuro logo antes da borda (de frente a borda some de gume: o fio fica à vista)
    g.fillStyle = tom(cor, 0.45);
    for (const u of [0.3, 0.7]) g.fillRect(W * u - 6, 0, 12, H);
  });
}

/** largura da mecha ao longo dela (v = 0 raiz, 1 ponta): nasce larga, incha um pouco, termina em ponta */
const perfil = (v: number) => Math.pow(Math.min(1, v / 0.1), 0.5) * Math.pow(1 - v, 0.85) * (1 + 0.3 * Math.sin(Math.PI * v));

/** a linha central da mecha (no espaço da cabeça) */
export function centro(m: Mecha): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const n = 8;
  const o0 = m.out0 ?? 0.03,
    lift = m.lift ?? 0.02;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const yaw = m.yaw + (m.dYaw ?? 0) * t + (m.torce ?? 0) * t * t + (m.onda ?? 0) * Math.sin(Math.PI * 2 * t) * Math.min(1, t * 2);
    const pitch = m.pitch + m.dPitch * t;
    pts.push(sup(yaw, pitch, o0 + (m.queda ? 0.25 : 1) * lift * t * t + (m.bojo ?? 0) * Math.sin(Math.PI * t)));
  }
  if (m.queda) {
    const fim = pts[pts.length - 1];
    const fora = new THREE.Vector3(fim.x, 0, fim.z).normalize();
    const nq = 6;
    for (let i = 1; i <= nq; i++) {
      const t = i / nq;
      const p = fim.clone().add(new THREE.Vector3(0, -m.queda * t, 0));
      p.addScaledVector(fora, (m.abre ?? 0.04) * t + (m.curva ?? 0) * t * t + lift * t * t);
      pts.push(p);
    }
  }
  return pts;
}

/** geometria da mecha (lente afinando até a ponta), com a origem do grupo em `origem` */
export function geoMecha(pts: THREE.Vector3[], larg: number, esp: number, origem: THREE.Vector3): THREE.BufferGeometry {
  const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const nv = 22,
    nu = 12;
  const C: THREE.Vector3[] = [],
    N: THREE.Vector3[] = [],
    B: THREE.Vector3[] = [];
  let nAnt = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= nv; i++) {
    const v = i / nv;
    const c = curva.getPointAt(v);
    const tg = curva.getTangentAt(v);
    // "pra fora": do centro da cabeça; abaixo da cabeça, horizontal
    const ref = new THREE.Vector3(c.x / HA, c.y > -0.1 ? c.y / HB : 0, c.z / HC);
    if (ref.lengthSq() < 1e-6) ref.copy(nAnt);
    ref.normalize();
    const n = ref.addScaledVector(tg, -ref.dot(tg));
    if (n.lengthSq() < 1e-6) n.copy(nAnt);
    n.normalize();
    nAnt = n.clone();
    C.push(c.sub(origem));
    N.push(n);
    B.push(new THREE.Vector3().crossVectors(tg, n).normalize());
  }
  return loft(
    (v, u, o) => {
      const i = Math.round(v * nv);
      const th = (u - 0.5) * TAU;
      const w = larg * perfil(v);
      const sx = Math.sin(th),
        cz = Math.cos(th);
      const x = w * sx;
      const y = esp * w * (cz > 0 ? cz : 0.35 * cz); // bojuda pra fora, rente por dentro
      o.copy(C[i]).addScaledVector(B[i], x).addScaledVector(N[i], y);
    },
    nv,
    nu,
    { baixo: true, cima: true },
  );
}

export type Ctx = {
  K: Kit;
  /** grupo do cabelo (no referencial do chapéu, se tiver) */
  H: THREE.Group;
  F: THREE.Group;
  c1: string;
  c2: string;
  molas: Mola[];
};

export function montaCabeloAnime(X: Ctx, id: string, sob: boolean, bandY: number): number {
  const { K, H, F, c1, c2 } = X;
  const tex = [texMecha(c1, 0.3), texMecha(c2, 0.3)];
  const cores = [c1, c2];
  const pBand = Math.asin(clamp(bandY / HB, -1, 1));
  const thBand = Math.acos(clamp(bandY / HB, -1, 1));
  const mecha = (m: Mecha, pai: THREE.Object3D = H, origem = new THREE.Vector3()) => {
    const k = m.cor ?? 0;
    const mesh = K.mesh(geoMecha(centro(m), m.larg, m.esp ?? 0.34, origem), '#ffffff', { map: tex[k], rampa: 'cabelo', corBase: cores[k] });
    pai.add(mesh);
    return mesh;
  };
  /** casca por baixo das mechas (cor escura: dá profundidade entre elas) */
  const casca = (t0: number, t1: number, extra: number, gap = 0, rotX = 0) => {
    const g = new THREE.SphereGeometry(1, 40, 20, gap ? Math.PI / 2 + gap / 2 : 0, TAU - gap, t0, t1 - t0);
    const m = K.mesh(g, tom(c2, 0.8), { side: THREE.DoubleSide, rampa: 'cabelo' });
    m.scale.set(HA + extra, HB + extra, HC + extra);
    m.rotation.x = rotX;
    H.add(m);
    return m;
  };
  /** franja: n mechas da coroa até `fim` (pitch), abrindo em leque */
  const franja = (n: number, abertura: number, fim: number, larg: number, raiz = 1.05, torce = 0.06, lado = 0) => {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0; // −0,5..0,5
      const yaw = u * abertura + lado * 0.3;
      const borda = Math.abs(u) * 2;
      mecha({ yaw: yaw * 0.55, pitch: raiz, dYaw: yaw * 0.45 + lado * 0.25, dPitch: fim + borda * 0.05 - raiz, larg, torce: (i % 2 ? 1 : -1) * torce + lado * 0.12, lift: 0.025, out0: 0.03, cor: (i % 2) as 0 | 1 });
    }
  };
  /**
   * franja curta saindo por baixo da aba (sob chapéu). No referencial do chapéu a frente está girada
   * pra cima (~0,27 rad no boné): a mecha nasce logo ABAIXO da faixa e desce `queda` (rad).
   */
  const franjaSob = (n: number, abertura: number, queda: number, larg: number) => {
    // um anel de cabelo logo abaixo da faixa, na volta toda (de frente: cabelo entre a copa e a aba, não testa)
    casca(thBand + 0.01, thBand + 0.24, 0.014, 0);
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0;
      mecha({ yaw: u * abertura, pitch: pBand - 0.2, dYaw: u * 0.14, dPitch: -queda + Math.abs(u) * 0.06, larg, torce: (i % 2 ? 1 : -1) * 0.05, lift: 0.012, out0: 0.012, esp: 0.26, cor: (i % 2) as 0 | 1 });
    }
  };
  /** nuca: mechas de trás, da coroa (ou da faixa) até `fim`, ponta descolando */
  const nuca = (n: number, leque: number, raiz: number, fim: number, larg: number, lift = 0.05, queda = 0, abre = 0.04, curva = 0) => {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0;
      mecha({ yaw: Math.PI + u * leque * 0.8, pitch: raiz, dYaw: u * leque * 0.2, dPitch: fim - raiz, larg, lift, out0: 0.035, torce: u * 0.1, queda, abre, curva, cor: (i % 2) as 0 | 1 });
    }
  };
  /** lateral: mecha que desce pela têmpora (s = lado), por cima da orelha */
  const lateral = (s: number, yaw: number, raiz: number, fim: number, larg: number, opt: Partial<Mecha> = {}) =>
    mecha({ yaw: s * yaw, pitch: raiz, dYaw: s * 0.12, dPitch: fim - raiz, larg, lift: 0.03, out0: 0.035, torce: -s * 0.06, ...opt });

  let vol = 0.05;
  if (id === 'curto' || id === 'ondulado') {
    if (!sob) {
      casca(0, Math.PI * 0.62, 0.02, 2.3, -0.3);
      casca(0, Math.PI * 0.42, 0.024, 0, -0.38);
      franja(5, 1.25, 0.32, 0.15, 1.1, 0.07);
      // coroa espetada (pra trás e pros lados) e o fio rebelde no topo
      for (const [yaw, dy] of [
        [Math.PI - 0.7, -0.15],
        [Math.PI, 0],
        [Math.PI + 0.7, 0.15],
        [1.9, 0.2],
        [-1.9, -0.2],
      ])
        mecha({ yaw, pitch: 1.3, dYaw: dy, dPitch: -0.75, larg: 0.17, lift: 0.1, out0: 0.03, cor: 1 });
      mecha({ yaw: 0.25, pitch: 1.2, dYaw: 0.1, dPitch: 0.75, larg: 0.07, lift: 0.22, out0: 0.03, esp: 0.5 });
    } else {
      casca(thBand + 0.03, Math.PI * 0.6, 0.022, 2.3);
      franjaSob(5, 1.05, 0.22, 0.11);
    }
    for (const s of [-1, 1]) {
      lateral(s, sob ? 1.0 : 0.95, sob ? pBand - 0.06 : 0.75, -0.05, 0.13, { cor: 1, out0: sob ? 0.025 : 0.035 });
      lateral(s, 1.35, sob ? pBand - 0.08 : 0.55, -0.22, 0.12, { out0: sob ? 0.025 : 0.035 });
    }
    nuca(6, 2.6, sob ? pBand - 0.05 : 0.95, id === 'ondulado' ? -0.55 : -0.38, 0.16, 0.08);
    vol = 0.05;
  } else if (id === 'fade') {
    // degradê: casca rente nos lados (tom mais escuro) e topo curto em espetos
    const lados = casca(sob ? thBand + 0.03 : 0.2, Math.PI * 0.6, 0.012, 2.7, -0.25);
    lados.material = K.mat(tom(c2, 0.75), { side: THREE.DoubleSide, rampa: 'cabelo' });
    if (!sob) {
      casca(0, Math.PI * 0.36, 0.018, 0, -0.3);
      const pts: [number, number][] = [
        [0, 0.95],
        [-0.45, 1.0],
        [0.45, 1.0],
        [Math.PI, 1.05],
        [Math.PI - 0.8, 1.05],
        [Math.PI + 0.8, 1.05],
        [-1.4, 1.15],
        [1.4, 1.15],
        [0, 1.4],
      ];
      for (const [yaw, p] of pts) mecha({ yaw, pitch: p, dYaw: 0, dPitch: yaw === 0 && p < 1 ? -0.42 : -0.5, larg: 0.15, lift: 0.07, out0: 0.02, esp: 0.45, cor: (Math.round(yaw * 3) % 2 ? 1 : 0) as 0 | 1 });
    }
    vol = 0.035;
  } else if (id === 'chanel' || id === 'longo') {
    const longo = id === 'longo';
    if (!sob) {
      casca(0, Math.PI * 0.5, 0.02, 0, -0.3);
      // chanel: franja reta em leque; longo: franja de lado
      if (longo) franja(5, 1.0, 0.3, 0.15, 1.08, 0.08, 1);
      else franja(7, 1.55, 0.24, 0.13, 1.08, 0.05);
    } else franjaSob(longo ? 4 : 6, 1.2, 0.3, 0.12);
    casca(sob ? thBand + 0.02 : 0.25, Math.PI * 0.66, 0.028, 1.9);
    // laterais até o queixo em 4 mechas mais finas, a ponta virando pra dentro (o "bob")
    for (const s of [-1, 1]) {
      const r0 = sob ? pBand - 0.02 : 0.88;
      ([
        [longo ? 1.12 : 0.92, -0.46, 0.13, 0.03],
        [1.18, -0.56, 0.14, 0.032],
        [1.45, -0.6, 0.15, 0.034],
        [1.75, -0.58, 0.15, 0.036],
      ] as const).forEach(([yaw, fim, larg, o], k) =>
        lateral(s, yaw, r0 - k * 0.03, fim, larg, { dYaw: s * 0.06, torce: -s * (longo ? 0.04 : 0.16 - k * 0.03), lift: -0.01, out0: o, queda: longo ? 0.38 + k * 0.08 : 0, abre: (longo ? 0.05 : 0.02) + k * 0.012, curva: longo ? -0.015 : 0, cor: (k % 2) as 0 | 1 }),
      );
    }
    if (longo) {
      // costas: mechas compridas num grupo com mola (balança no vídeo)
      const og = new THREE.Vector3(0, -0.06, -0.2);
      const back = grp(F, og.x, og.y, og.z);
      X.molas.push({ g: back, rest: new THREE.Vector3(0, -1, -0.15).normalize(), L0: new THREE.Vector3(0, -1, 0), len: 0.35, grav: 0.35, max: 0.6, tau: 0.18, w: 9 });
      for (let i = 0; i < 7; i++) {
        const u = i / 6 - 0.5;
        mecha({ yaw: Math.PI + u * 2.1, pitch: sob ? pBand - 0.05 : 0.9, dYaw: u * 0.3, dPitch: sob ? -0.4 : -1.3, larg: 0.18, lift: 0.0, out0: 0.035, queda: 0.62 - Math.abs(u) * 0.15, abre: 0.04, curva: -0.02, cor: (i % 2) as 0 | 1 }, back, og);
      }
    } else nuca(7, 2.4, sob ? pBand - 0.05 : 0.95, -0.62, 0.16, -0.01, 0, 0.04, -0.03);
    vol = longo ? 0.06 : 0.055;
  } else if (id === 'rabo' || id === 'coque') {
    const coque = id === 'coque';
    if (!sob) {
      casca(0, Math.PI * 0.55, 0.022, 0, -0.34);
      franja(5, 1.2, 0.34, 0.14, 1.05, 0.06);
    } else franjaSob(4, 1.0, 0.24, 0.12);
    casca(sob ? thBand + 0.03 : Math.PI * 0.32, Math.PI * 0.6, 0.026, 2.4);
    // mechinhas soltas na frente da orelha (emolduram o rosto)
    for (const s of [-1, 1]) lateral(s, 1.12, sob ? pBand - 0.06 : 0.5, -0.58, 0.07, { dYaw: s * 0.04, torce: -s * 0.03, lift: 0.0, out0: 0.02, esp: 0.32 });
    const pa = sob ? pBand - 0.16 : coque ? 0.75 : 0.5;
    const anc = sup(Math.PI, pa, 0.0);
    const lc = K.toro(0.055, 0.022, '#ff6b7a');
    lc.position.copy(anc).add(new THREE.Vector3(0, 0, -0.03));
    lc.rotation.x = coque ? Math.PI / 2 - 0.6 : 0.4;
    F.add(lc);
    if (coque) {
      // coque: bola de mechas enroladas
      const cc = anc.clone().add(new THREE.Vector3(0, 0.08, -0.1));
      F.add(at(K.esfera(0.15, 0.14, 0.15, tom(c2, 0.85), { rampa: 'cabelo' }), cc.x, cc.y, cc.z));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const p0 = cc.clone().add(new THREE.Vector3(Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1));
        const p1 = cc.clone().add(new THREE.Vector3(Math.cos(a + 1.2) * 0.17, 0.0, Math.sin(a + 1.2) * 0.17));
        const p2 = cc.clone().add(new THREE.Vector3(Math.cos(a + 2.2) * 0.12, -0.11, Math.sin(a + 2.2) * 0.12));
        const m = K.mesh(geoMecha([p0, p1, p2], 0.13, 0.45, new THREE.Vector3()), '#ffffff', { map: tex[i % 2], rampa: 'cabelo', corBase: cores[i % 2] });
        F.add(m);
      }
    } else {
      // rabo: grupo com mola; mechas saindo da amarração, subindo um pouco e caindo
      const og = anc.clone().add(new THREE.Vector3(0, 0, -0.04));
      const g = grp(F, og.x, og.y, og.z);
      X.molas.push({ g, rest: new THREE.Vector3(0, -0.8, -0.6).normalize(), L0: new THREE.Vector3(0, -1, 0), len: 0.34, grav: 0.55, max: 1.0, tau: 0.16, w: 10 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const sx = Math.cos(a) * 0.035,
          sz = Math.sin(a) * 0.03;
        const pts = [
          new THREE.Vector3(sx, 0.02, sz - 0.02),
          new THREE.Vector3(sx * 2, 0.08, -0.14 + sz),
          new THREE.Vector3(sx * 2.6, -0.1, -0.26 + sz),
          new THREE.Vector3(sx * 2.2 + (i - 2) * 0.03, -0.38, -0.27 + sz),
          new THREE.Vector3(sx * 1.4 + (i - 2) * 0.05, -0.6 + (i % 2) * 0.06, -0.2 + sz),
        ];
        const m = K.mesh(geoMecha(pts, 0.13, 0.5, new THREE.Vector3()), '#ffffff', { map: tex[i % 2], rampa: 'cabelo', corBase: cores[i % 2] });
        g.add(m);
      }
    }
    nuca(6, 2.2, sob ? pBand - 0.12 : 0.2, -0.32, 0.1, 0.02);
    vol = 0.04;
  } else {
    // cachos (cachinhos / cacheado / black): TUFOS em "C" — mecha larga e grossa que estufa no meio e
    // volta com a ponta pra cabeça, torcendo pro lado — em anéis por cima de um volume. A silhueta fica
    // recortada em lóbulos com ponta (nuvem de anime), sem bolinhas. A franja abre pros lados.
    const big = id === 'black' ? 1 : id === 'cacheado' ? 0.6 : 0.2;
    const V = 0.07 + 0.09 * big; // o volume (a nuvem) por cima da cabeça
    casca(sob ? thBand + 0.02 : 0.3, Math.PI * 0.56, V * 0.7, 2.7, -0.15);
    if (!sob) casca(0, Math.PI * 0.4, V * 0.85, 0, -0.45).material = K.mat(c1, { side: THREE.DoubleSide, rampa: 'cabelo' });
    const fim = id === 'cachinhos' ? -0.36 : -0.5 - 0.2 * big;
    const aneis = sob ? [pBand - 0.04, pBand - 0.36] : [1.05, 0.68, 0.28];
    aneis.forEach((p, n) => {
      if (p - 0.4 < fim - 0.1) return;
      const anel = 12;
      for (let k = 0; k < anel; k++) {
        const yaw = ((k + (n % 2) * 0.5) / anel) * TAU;
        const yy = yaw > Math.PI ? yaw - TAU : yaw;
        if (Math.abs(yy) < (p < 0.9 ? 1.15 : 0.95)) continue; // o rosto livre (a franja cuida da frente)
        if (sob && Math.abs(yy) < 1.6) continue;
        const s = (k + n) % 2 ? 1 : -1;
        mecha({ yaw: yy, pitch: p, dYaw: s * 0.14, dPitch: -0.46, larg: 0.15 + 0.06 * big, lift: -0.02, out0: V * 0.62, bojo: 0.045 + 0.05 * big, torce: s * 0.22, esp: 0.45, cor: ((k + n) % 2) as 0 | 1 });
      }
    });
    if (!sob) {
      // franja: cinco tufinhos na linha do cabelo, cada um virando pro seu lado (nenhum cruza o outro)
      for (const yaw of [-0.84, -0.42, 0, 0.42, 0.84]) {
        const s = yaw > 0.01 ? 1 : yaw < -0.01 ? -1 : 0;
        mecha({ yaw, pitch: 0.92, dYaw: s * 0.12, dPitch: -0.36 - (Math.abs(yaw) > 0.6 ? 0.08 : 0), larg: 0.15, lift: -0.02, out0: V * 0.55, bojo: 0.045, torce: s * 0.2, esp: 0.45, cor: (Math.abs(yaw) < 0.5 ? 1 : 0) as 0 | 1 });
      }
    }
    vol = sob ? 0.06 : V + 0.06;
  }
  return vol;
}
