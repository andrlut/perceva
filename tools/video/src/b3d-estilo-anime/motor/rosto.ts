// Cabeça e ROSTO pintado em textura de canvas: olhos grandes com brilho, sobrancelha, boca, bochecha
// e barba. Cada expressão (e o piscar) é uma textura, criada uma vez e reaproveitada — posa() só troca.
//
// Rodada 3: a cabeça é DOIS meio-elipsoides (o de baixo mais curto: mais larga que alta, bochecha e
// queixo cheios), sem malha de queixo solta (era a "faixa clara" abaixo da boca); olhos 1,35× maiores
// e mais baixos (~57% da altura); rosto com rampa de 2 tons; boca e sobrancelha com contraste por tom
// de pele; barba em forma sólida de borda limpa, a boca sempre por cima.
import * as THREE from 'three';
import type { Look } from './tipos';
import { Kit, TAU, at, clamp, grp, luma, mix, shade } from './kit';
import { HA, HB, HB_BAIXO, HC } from './corpo';
import { PHI, PX, T0, T1, TH, TW, cx, cy } from './mapaRosto';
import { LAYOUT_ANIME, franjaAnime, pintaRostoAnime } from './rostoAnime';

/**
 * FORMA da cabeça (por boneco; criaBoneco chama defineForma antes de montar a cabeça e o cabelo):
 *  - queixo: afina a metade de baixo pro queixo (0 = cabeça de vinil, redonda; ~0,4 = anime, rosto em
 *    "V" suave). Mais forte na frente (mandíbula) que atrás (nuca).
 * Tudo que mede a cabeça (decalque do rosto, crânio, orelha, cabelo, marcador da boca) passa por `sup`,
 * então o rosto pintado e o cabelo acompanham a forma.
 */
let QUEIXO = 0;
export function defineForma(f: { queixo: number }) {
  QUEIXO = f.queixo;
}
const sm = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** fator de largura (x) num ponto da esfera unitária (y, z) */
const fatorX = (y: number, z: number) => {
  if (y >= 0 || QUEIXO <= 0) return 1;
  const s = Math.pow(-y, 1.25);
  const frente = 0.5 + 0.5 * sm(-0.4, 0.7, z);
  return 1 - QUEIXO * s * frente;
};
/** a esfera unitária (x, y, z) levada à cabeça com folga `out` */
const deforma = (x: number, y: number, z: number, out = 0, o = new THREE.Vector3()) => {
  const hb = y < 0 ? HB_BAIXO : HB;
  return o.set((HA + out) * x * fatorX(y, z), (hb + out) * y, (HC + out) * z);
};
/** ponto na superfície da cabeça a (yaw, pitch); yaw > 0 = lado esquerdo dele (+X) */
export const sup = (yaw: number, pitch: number, out = 0) => deforma(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch), out);
/** normal da superfície em (yaw, pitch) — numérica (vale pra cabeça deformada) */
const normalYP = (yaw: number, pitch: number, out = 0) => {
  const e = 1e-3;
  if (Math.abs(pitch) > Math.PI / 2 - 2e-3) return new THREE.Vector3(0, Math.sign(pitch), 0);
  const a = sup(yaw + e, pitch, out).sub(sup(yaw - e, pitch, out));
  const b = sup(yaw, pitch + e, out).sub(sup(yaw, pitch - e, out));
  const n = new THREE.Vector3().crossVectors(a, b).normalize();
  if (n.dot(sup(yaw, pitch, out)) < 0) n.negate(); // pra fora
  return n;
};
export const normalSup = (p: THREE.Vector3) => {
  const hb = p.y < 0 ? HB_BAIXO : HB;
  if (QUEIXO <= 0) return new THREE.Vector3(p.x / (HA * HA), p.y / (hb * hb), p.z / (HC * HC)).normalize();
  // volta ao (yaw, pitch) do ponto (ignora a folga: a normal muda pouco com ela)
  const y = clamp(p.y / hb, -1, 1),
    z = clamp(p.z / HC, -1, 1);
  const x = p.x / (HA * fatorX(y, z));
  return normalYP(Math.atan2(x, z), Math.asin(y));
};
const Zv = new THREE.Vector3(0, 0, 1);
export function poe<T extends THREE.Object3D>(o: T, yaw: number, pitch: number, out = 0): T {
  o.position.copy(sup(yaw, pitch, out));
  o.quaternion.setFromUnitVectors(Zv, QUEIXO > 0 ? normalYP(yaw, pitch) : normalSup(sup(yaw, pitch)));
  return o;
}

/**
 * Leva uma esfera unitária do three pra superfície da cabeça (dois meio-elipsoides e o queixo da
 * forma), com normais analíticas/numéricas (computeVertexNormals abriria uma costura no lado da cabeça).
 */
function naCabeca(g: THREE.BufferGeometry, out = 0): THREE.BufferGeometry {
  const P = g.attributes.position as THREE.BufferAttribute;
  const N = g.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    deforma(x, y, z, out, v);
    P.setXYZ(i, v.x, v.y, v.z);
    let n: THREE.Vector3;
    if (QUEIXO > 0) n = normalYP(Math.atan2(x, z), Math.asin(clamp(y, -1, 1)), out);
    else {
      const hb = y < 0 ? HB_BAIXO : HB;
      n = new THREE.Vector3(x / (HA + out), y / (hb + out), z / (HC + out)).normalize();
    }
    N.setXYZ(i, n.x, n.y, n.z);
  }
  P.needsUpdate = true;
  N.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// janela do decalque do rosto (graus → rad): mapaRosto.ts

/** layout do rosto (rad, no elipsoide da cabeça) — o desenho e os marcadores usam os mesmos */
const OLHO_YAW = 0.4,
  OLHO_PITCH = -0.06,
  NARIZ_PITCH = -0.25,
  BOCA_PITCH = -0.44,
  SOBR_PITCH = 0.26;

export const EXPRESSOES = ['ok', 'feliz', 'determinado', 'focado', 'cansado', 'surpreso', 'serio'] as const;
const normExpr = (e?: string | null) => {
  if (!e || e === 'sorriso') return 'ok';
  if (e === 'sério') return 'serio';
  if (e === 'surpresa') return 'surpreso';
  return (EXPRESSOES as readonly string[]).includes(e) ? e : 'ok';
};

type Pinta = { pele: string; olhos: string; corCabelo: string; barba?: string };

/** tinta da boca e da sobrancelha que LÊ no tom de pele (pele escura: boca clara; pele clara: vinho) */
function tintas(P: Pinta) {
  const lp = luma(P.pele);
  const escura = lp < 0.42,
    media = lp < 0.6;
  const boca = escura ? '#ffa0b4' : media ? '#5c1630' : '#8a2848';
  const bocaInt = escura ? '#3d0c1a' : '#5e1a30';
  const labio = escura ? '#ffb3c2' : media ? '#c45a74' : '#e0788e';
  const lc = luma(P.corCabelo);
  // sobrancelha: cor do cabelo, mas sempre com contraste contra a pele
  let sobr = lc > 0.6 ? shade(P.corCabelo, -0.32) : shade(P.corCabelo, -0.05);
  if (escura) sobr = '#120a0e'; // pele escura: sobrancelha quase preta e grossa (a cor do cabelo sumia)
  else if (Math.abs(luma(sobr) - lp) < 0.25) sobr = shade(sobr, -0.2);
  return { boca, bocaInt, labio, sobr, escura };
}

function pintaRosto(P: Pinta, expr: string, piscar: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const g = c.getContext('2d')!;
  const tinta = '#2a1a2e';
  const T = tintas(P);
  const mx = cx(0),
    my = cy(BOCA_PITCH);
  // ---- barba (por baixo de tudo): forma SÓLIDA de borda limpa; a boca fica sempre à mostra
  const corBarba = P.barba === 'rala' ? mix(P.pele, P.corCabelo, 0.62) : P.corCabelo;
  if (P.barba === 'rala' || P.barba === 'cheia') {
    const cheia = P.barba === 'cheia';
    g.save();
    g.fillStyle = corBarba;
    g.beginPath();
    if (cheia) {
      // da costeleta à bochecha, contorna por cima do bigode e fecha no queixo
      // da costeleta desce pela bochecha (a bochecha de cima fica à mostra) e fecha por cima do bigode
      g.moveTo(cx(-1.32), cy(0.0));
      g.quadraticCurveTo(cx(-1.12), cy(-0.3), cx(-0.7), cy(-0.44));
      g.quadraticCurveTo(cx(-0.36), cy(-0.5), cx(-0.16), cy(-0.38));
      g.quadraticCurveTo(cx(0), cy(-0.35), cx(0.16), cy(-0.38));
      g.quadraticCurveTo(cx(0.36), cy(-0.5), cx(0.7), cy(-0.44));
      g.quadraticCurveTo(cx(1.12), cy(-0.3), cx(1.32), cy(0.0));
    } else {
      // rala = barba curta só na linha do queixo (abaixo da boca), sem mancha
      g.moveTo(cx(-1.3), cy(0.0));
      g.quadraticCurveTo(cx(-1.18), cy(-0.3), cx(-0.82), cy(-0.5));
      g.quadraticCurveTo(cx(-0.4), cy(-0.6), cx(-0.14), cy(-0.58));
      g.quadraticCurveTo(cx(0), cy(-0.6), cx(0.14), cy(-0.58));
      g.quadraticCurveTo(cx(0.4), cy(-0.6), cx(0.82), cy(-0.5));
      g.quadraticCurveTo(cx(1.18), cy(-0.3), cx(1.3), cy(0.0));
    }
    g.lineTo(cx(1.3), TH);
    g.lineTo(cx(-1.3), TH);
    g.closePath();
    g.fill();
    g.restore();
  }
  // ---- bochechas
  const blush = expr === 'feliz' ? 0.5 : expr === 'cansado' ? 0.16 : 0.32;
  if (P.barba !== 'cheia')
    for (const s of [-1, 1]) {
      const x = cx(s * 0.62),
        y = cy(-0.3);
      const r = g.createRadialGradient(x, y, 0, x, y, 0.14 * PX);
      r.addColorStop(0, `rgba(255,110,140,${blush})`);
      r.addColorStop(1, 'rgba(255,110,140,0)');
      g.fillStyle = r;
      g.beginPath();
      g.ellipse(x, y, 0.15 * PX, 0.11 * PX, 0, 0, TAU);
      g.fill();
    }
  // ---- olhos: esclera branca (lê em qualquer tom de pele), íris grande, pupila e dois brilhos
  const ew = 0.17 * PX,
    eh = 0.205 * PX;
  const ey = cy(OLHO_PITCH);
  // pálpebra baixa por expressão (fração da altura do olho coberta em cima)
  const LID: Record<string, number> = { cansado: 0.48, focado: 0.24, determinado: 0.1, serio: 0.12 };
  for (const s of [-1, 1]) {
    const ex = cx(s * OLHO_YAW);
    if (expr === 'feliz' || piscar) {
      // arco fechado (feliz: ∩ sorrindo; piscar: ∪ relaxado)
      g.strokeStyle = tinta;
      g.lineWidth = 0.04 * PX;
      g.lineCap = 'round';
      g.beginPath();
      if (expr === 'feliz' && !piscar) g.arc(ex, ey + eh * 0.36, ew * 0.9, Math.PI * 1.14, Math.PI * 1.86);
      else g.arc(ex, ey - eh * 0.3, ew * 0.9, Math.PI * 0.14, Math.PI * 0.86);
      g.stroke();
      continue;
    }
    const k = expr === 'surpreso' ? 1.1 : 1;
    const w = ew * k,
      h = eh * k;
    const lid = LID[expr] ?? 0;
    g.save();
    g.beginPath();
    g.ellipse(ex, ey, w, h, 0, 0, TAU);
    g.clip();
    g.fillStyle = '#ffffff';
    g.fillRect(ex - w, ey - h, 2 * w, 2 * h);
    // íris
    const ix = ex - s * w * 0.06,
      iy = ey + h * 0.1,
      iw = w * (expr === 'surpreso' ? 0.56 : 0.74),
      ih = h * (expr === 'surpreso' ? 0.6 : 0.8);
    const gr = g.createLinearGradient(0, iy - ih, 0, iy + ih);
    gr.addColorStop(0, shade(P.olhos, -0.1));
    gr.addColorStop(1, shade(P.olhos, 0.18));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(ix, iy, iw, ih, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#140d18';
    g.beginPath();
    g.ellipse(ix, iy + ih * 0.05, iw * 0.5, ih * 0.52, 0, 0, TAU);
    g.fill();
    // brilhos
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix - iw * 0.36, iy - ih * 0.38, iw * 0.32, ih * 0.27, -0.35, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(ix + iw * 0.38, iy + ih * 0.42, iw * 0.14, ih * 0.11, 0, 0, TAU);
    g.fill();
    // pálpebra (cobre o topo, RETA — nunca inclinada pra dentro, que lê como bravo)
    if (lid > 0) {
      g.fillStyle = P.pele;
      g.beginPath();
      const yl = ey - h + 2 * h * lid;
      g.moveTo(ex - w - 4, ey - h - 4);
      g.lineTo(ex + w + 4, ey - h - 4);
      g.lineTo(ex + w + 4, yl - 4);
      g.quadraticCurveTo(ex, yl + (expr === 'cansado' ? 12 : 4), ex - w - 4, yl - 4);
      g.closePath();
      g.fill();
    }
    g.restore();
    // contorno de baixo, fininho
    g.strokeStyle = 'rgba(42,26,46,0.55)';
    g.lineWidth = 0.012 * PX;
    g.beginPath();
    g.ellipse(ex, ey, w, h, 0, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
    // pálpebra de cima, grossa, com cílio pra fora
    g.strokeStyle = tinta;
    g.lineCap = 'round';
    g.lineWidth = 0.034 * PX;
    g.beginPath();
    if (lid > 0) {
      const yl = ey - h + 2 * h * lid;
      g.moveTo(ex - w * 0.98, yl);
      g.quadraticCurveTo(ex, yl + (expr === 'cansado' ? 12 : 4), ex + w * 0.98, yl);
    } else g.ellipse(ex, ey, w, h, 0, Math.PI * 1.06, Math.PI * 1.94);
    g.stroke();
    g.beginPath();
    const ang = s > 0 ? -0.4 : Math.PI + 0.4;
    const x0 = ex + s * w * 0.93,
      y0 = ey - h * (lid > 0 ? 0.25 : 0.4);
    g.moveTo(x0, y0);
    g.lineTo(x0 + Math.cos(ang) * 0.055 * PX, y0 + Math.sin(ang) * 0.055 * PX);
    g.stroke();
    if (expr === 'cansado') {
      g.strokeStyle = 'rgba(110,70,120,0.4)';
      g.lineWidth = 0.014 * PX;
      g.beginPath();
      g.arc(ex, ey + h * 0.62, w * 0.7, Math.PI * 0.22, Math.PI * 0.78);
      g.stroke();
    }
  }
  // ---- sobrancelhas: grossas, com contraste, e RETAS quando sério/determinado (nunca "bravo")
  g.strokeStyle = T.sobr;
  g.lineCap = 'round';
  g.lineWidth = 0.06 * PX;
  for (const s of [-1, 1]) {
    const bx = cx(s * (OLHO_YAW + 0.02));
    let by = cy(SOBR_PITCH),
      inc = 0, // + = ponta de dentro desce
      arco = 0.025;
    if (expr === 'surpreso') {
      by = cy(SOBR_PITCH + 0.1);
      arco = 0.05;
    } else if (expr === 'serio') {
      by = cy(SOBR_PITCH - 0.06);
      arco = 0;
    } else if (expr === 'focado' || expr === 'determinado') {
      by = cy(SOBR_PITCH - (expr === 'focado' ? 0.05 : 0.03));
      arco = 0.004;
      inc = 0.008;
    } else if (expr === 'cansado') {
      inc = -0.05;
      by = cy(SOBR_PITCH - 0.03);
      arco = 0.01;
    } else if (expr === 'feliz') {
      by = cy(SOBR_PITCH + 0.02);
      arco = 0.035;
    }
    const half = 0.1 * PX;
    const xi = bx - s * half,
      xo = bx + s * half;
    const yi = by + inc * PX,
      yo = by - inc * PX * 0.5;
    g.beginPath();
    g.moveTo(xi, yi);
    g.quadraticCurveTo(bx, (yi + yo) / 2 - arco * PX, xo, yo);
    g.stroke();
  }
  // ---- bigode (também na barba cheia: a mesma forma sólida, acima da boca)
  if (P.barba === 'bigode' || P.barba === 'cheia') {
    // bigode grisalho em pele clara some: escurece até ter contraste
    let cb = P.barba === 'cheia' ? shade(P.corCabelo, 0.03) : P.corCabelo;
    if (Math.abs(luma(cb) - luma(P.pele)) < 0.2) cb = shade(cb, -0.28);
    g.fillStyle = cb;
    const yb = cy(BOCA_PITCH + 0.075);
    g.beginPath();
    g.moveTo(mx, yb - 0.022 * PX);
    g.quadraticCurveTo(mx + 0.09 * PX, yb - 0.045 * PX, mx + 0.15 * PX, yb + 0.03 * PX);
    g.quadraticCurveTo(mx + 0.08 * PX, yb + 0.02 * PX, mx, yb + 0.018 * PX);
    g.quadraticCurveTo(mx - 0.08 * PX, yb + 0.02 * PX, mx - 0.15 * PX, yb + 0.03 * PX);
    g.quadraticCurveTo(mx - 0.09 * PX, yb - 0.045 * PX, mx, yb - 0.022 * PX);
    g.fill();
  }
  // ---- boca (sempre por cima da barba: na barba cheia, um recorte de lábio em volta)
  if (P.barba === 'cheia') {
    g.fillStyle = shade(P.pele, 0.06);
    g.beginPath();
    g.ellipse(mx, my + 0.015 * PX, 0.13 * PX, 0.065 * PX, 0, 0, TAU);
    g.fill();
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  /** boca aberta: interior escuro, borda de lábio clara (lê em pele escura) */
  const aberta = (desenha: () => void, dentes: boolean, lingua: boolean, w: number, h: number) => {
    g.fillStyle = T.bocaInt;
    desenha();
    g.fill();
    g.save();
    desenha();
    g.clip();
    if (lingua) {
      g.fillStyle = '#ff7f98';
      g.beginPath();
      g.ellipse(mx, my + h * 1.05, w * 0.62, h * 0.55, 0, 0, TAU);
      g.fill();
    }
    if (dentes) {
      g.fillStyle = '#ffffff';
      g.fillRect(mx - w, my - h * 0.4, 2 * w, h * 0.32);
    }
    g.restore();
    g.strokeStyle = T.labio;
    g.lineWidth = 0.014 * PX;
    desenha();
    g.stroke();
  };
  if (expr === 'feliz') {
    const w = 0.16 * PX,
      h = 0.13 * PX;
    aberta(
      () => {
        g.beginPath();
        g.moveTo(mx - w, my - h * 0.2);
        g.quadraticCurveTo(mx, my - h * 0.35, mx + w, my - h * 0.2);
        g.quadraticCurveTo(mx + w * 0.9, my + h * 1.05, mx, my + h * 1.05);
        g.quadraticCurveTo(mx - w * 0.9, my + h * 1.05, mx - w, my - h * 0.2);
        g.closePath();
      },
      true,
      true,
      w,
      h,
    );
  } else if (expr === 'surpreso') {
    const w = 0.068 * PX,
      h = 0.09 * PX;
    aberta(
      () => {
        g.beginPath();
        g.ellipse(mx, my + 0.02 * PX, w, h, 0, 0, TAU);
      },
      false,
      false,
      w,
      h,
    );
  } else {
    g.strokeStyle = T.boca;
    g.lineWidth = (T.escura ? 0.05 : 0.042) * PX;
    g.beginPath();
    if (expr === 'serio') {
      // boca reta e LARGA
      g.moveTo(mx - 0.1 * PX, my);
      g.lineTo(mx + 0.1 * PX, my);
    } else if (expr === 'focado' || expr === 'determinado') {
      // boca leve: reta com os cantos subindo um nada (concentrada, nunca brava)
      const w = expr === 'focado' ? 0.07 : 0.085;
      g.moveTo(mx - w * PX, my - 0.01 * PX);
      g.quadraticCurveTo(mx, my + 0.024 * PX, mx + w * PX, my - 0.01 * PX);
    } else if (expr === 'cansado') {
      g.moveTo(mx - 0.075 * PX, my + 0.01 * PX);
      g.quadraticCurveTo(mx - 0.03 * PX, my - 0.016 * PX, mx, my + 0.002 * PX);
      g.quadraticCurveTo(mx + 0.03 * PX, my + 0.018 * PX, mx + 0.075 * PX, my - 0.004 * PX);
    } else {
      // ok: o sorriso padrão — largo e visível no plano aberto
      g.arc(mx, my - 0.1 * PX, 0.15 * PX, Math.PI * 0.24, Math.PI * 0.76);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export type Cabeca = {
  head: THREE.Group;
  /** o crânio (sem cabelo, orelha ou nariz) */
  cranio: THREE.Mesh;
  /** marcador na boca (filho da cabeça) */
  boca: THREE.Object3D;
  rosto: THREE.Mesh;
  texDe(expr: string | null | undefined, piscar: boolean): THREE.Texture;
  orelhas: THREE.Mesh[];
};

/** `hs` = escala da cabeça (a proporção em cabeças; ver medidas) */
export function montaCabeca(K: Kit, neck: THREE.Object3D, headY: number, L: Look, pele: string, hs = 1): Cabeca {
  const anime = L.estilo === 'anime';
  const OY = anime ? LAYOUT_ANIME.olhoYaw : OLHO_YAW,
    OP = anime ? LAYOUT_ANIME.olhoPitch : OLHO_PITCH;
  const head = grp(neck, 0, headY, 0, 'head');
  head.scale.setScalar(hs);
  const cranio = K.mesh(naCabeca(new THREE.SphereGeometry(1, 48, 36)), pele, { rampa: 'rosto' });
  cranio.name = 'cranio';
  head.add(cranio);
  // marcador da boca (sem malha): onde o rosto pintado põe a boca — quem encosta copo na boca mira aqui
  const bocaM = new THREE.Object3D();
  bocaM.name = 'boca';
  bocaM.position.copy(sup(0, anime ? LAYOUT_ANIME.bocaPitch : BOCA_PITCH));
  head.add(bocaM);
  // orelhas (anime: menores e um pouco mais baixas — o olho grande é que manda)
  const orelhas: THREE.Mesh[] = [];
  const ko = anime ? 0.82 : 1,
    po = anime ? -0.16 : -0.1;
  for (const s of [-1, 1]) {
    const o = poe(K.esfera(0.05 * ko, 0.075 * ko, 0.045 * ko, pele, { rampa: 'rosto' }), s * 1.52, po, -0.03);
    head.add(o);
    head.add(poe(K.esfera(0.026 * ko, 0.045 * ko, 0.02 * ko, shade(pele, -0.08), { ol: false, rampa: 'rosto' }), s * 1.52, po, 0.005));
    orelhas.push(o);
  }
  // nariz: um botãozinho (anime: só o traço pintado, sem volume)
  if (!anime) head.add(poe(K.esfera(0.036, 0.027, 0.024, shade(pele, 0.03), { ol: false, rampa: 'rosto' }), 0, NARIZ_PITCH, -0.008));
  // decalque do rosto
  const geo = naCabeca(new THREE.SphereGeometry(1, 64, 48, Math.PI / 2 - PHI, 2 * PHI, T0, T1 - T0), 0.003);
  const P: Pinta = { pele, olhos: L.olhos, corCabelo: L.corCabelo, barba: L.barba };
  const franja = franjaAnime(L.cabelo, L.cabeca);
  const cache = new Map<string, THREE.Texture>();
  const texDe = (expr: string | null | undefined, piscar: boolean) => {
    const e = normExpr(expr);
    const key = e + (piscar && e !== 'feliz' ? '|p' : '');
    let t = cache.get(key);
    if (!t) {
      t = anime ? pintaRostoAnime({ ...P, cilios: L.cilios ?? true, franja }, e, piscar && e !== 'feliz') : pintaRosto(P, e, piscar && e !== 'feliz');
      cache.set(key, t);
      K.texs.add(t);
    }
    return t;
  };
  const t0 = texDe(L.expr, false);
  const rosto = K.mesh(geo, '#ffffff', { map: t0, transparent: true, ol: false, emissive: 0.16, polyOff: 2, rampa: 'rosto' });
  rosto.renderOrder = 2;
  head.add(rosto);
  // óculos
  if (L.oculos && L.oculos !== 'nada') {
    const fc = L.oculos === 'redondo' ? '#c99a2e' : '#2a2238';
    for (const s of [-1, 1]) {
      const f = poe(new THREE.Group(), s * OY, OP, 0.05);
      head.add(f);
      const aro = K.toro(anime ? 0.122 : 0.104, anime ? 0.011 : 0.013, fc, { ol: false, metal: L.oculos === 'redondo' }, TAU, 8, L.oculos === 'quadrado' ? 4 : 36);
      if (L.oculos === 'quadrado') {
        aro.rotation.z = Math.PI / 4;
        aro.scale.set(1.08, 0.82, 1);
      }
      f.add(aro);
      // haste até a orelha
      const a = sup(s * (OY + (anime ? 0.42 : 0.4)), OP + 0.02, 0.045),
        b = sup(s * 1.42, po + 0.08, 0.03);
      const haste = K.capsula(0.008, a.distanceTo(b), fc, { ol: false });
      haste.position.copy(a).add(b).multiplyScalar(0.5);
      haste.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      head.add(haste);
      // da armação à haste
      const c2 = sup(s * (OY + (anime ? 0.3 : 0.22)), OP + 0.02, 0.05);
      const ponte = K.capsula(0.008, c2.distanceTo(a) + 0.01, fc, { ol: false });
      ponte.position.copy(a).add(c2).multiplyScalar(0.5);
      ponte.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(c2).normalize());
      head.add(ponte);
    }
    const br = K.capsula(0.008, 0.07, fc, { ol: false });
    br.rotation.z = Math.PI / 2;
    br.position.copy(sup(0, OP + 0.04, 0.055));
    head.add(br);
  }
  // brincos: argola grande, virada uns 50° pra frente (de lado ela era um traço — "não aparecia")
  if (L.brinco && L.brinco !== 'nada') {
    for (const s of [-1, 1]) {
      const lobo = sup(s * 1.47, -0.3, -0.01);
      if (L.brinco === 'ponto') head.add(at(K.esfera(0.024, 0.024, 0.024, '#ffc83d', { ol: false, metal: true }), lobo.x + s * 0.01, lobo.y, lobo.z));
      else {
        const R = 0.06;
        const r = K.toro(R, 0.012, '#ffc83d', { ol: true, metal: true }, TAU, 10, 32);
        r.position.set(lobo.x + s * 0.02, lobo.y - R * 0.9, lobo.z + 0.01);
        r.rotation.y = s * (Math.PI / 2 - 0.9);
        head.add(r);
      }
    }
  }
  return { head, cranio, boca: bocaM, rosto, texDe, orelhas };
}

export { clamp, HB_BAIXO };
