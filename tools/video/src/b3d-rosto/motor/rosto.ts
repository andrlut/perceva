// Cabeça: crânio (dois meio-elipsoides), orelhas, NARIZ e ÓCULOS de geometria e o decalque do rosto.
//
// Rodada 3: a cabeça é DOIS meio-elipsoides (o de baixo mais curto: mais larga que alta, bochecha e
// queixo cheios), sem malha de queixo solta; rosto com rampa de 2 tons; boca e sobrancelha com
// contraste por tom de pele; barba em forma sólida de borda limpa, a boca sempre por cima.
//
// Frente "rosto" (18/11): o rosto é MONTÁVEL — peças, réguas e expressão por parâmetro moram em
// montavel.ts; aqui ficam as peças de GEOMETRIA (nariz e óculos) e a cabeça. O formato da cabeça é
// uma deformação aplicada DEPOIS do cabelo e do chapéu (aplicaForma, chamada em motor.ts).
import * as THREE from 'three';
import type { Look } from './tipos';
import { Kit, TAU, at, clamp, grp, shade } from './kit';
import { HA, HB, HB_BAIXO, HC } from './corpo';
import { NARIZES, OCULOS, PHI, T0, T1, contornoLente, exprDe, formaDe, layoutDe, normExpr, pintaRosto, rostoCompleto, type FormaParams, type Layout, type Pinta, type Rosto } from './montavel';

export { EXPRESSOES, normExpr } from './montavel';

/** meia-altura da cabeça no lado do pitch (em cima HB, embaixo HB_BAIXO) */
const hbDe = (y: number) => (y < 0 ? HB_BAIXO : HB);
/** ponto na superfície da cabeça a (yaw, pitch); yaw > 0 = lado esquerdo dele (+X) */
export const sup = (yaw: number, pitch: number, out = 0) =>
  new THREE.Vector3((HA + out) * Math.sin(yaw) * Math.cos(pitch), (hbDe(pitch) + out) * Math.sin(pitch), (HC + out) * Math.cos(yaw) * Math.cos(pitch));
export const normalSup = (p: THREE.Vector3) => {
  const hb = hbDe(p.y);
  return new THREE.Vector3(p.x / (HA * HA), p.y / (hb * hb), p.z / (HC * HC)).normalize();
};
const Zv = new THREE.Vector3(0, 0, 1);
const Yv = new THREE.Vector3(0, 1, 0);
export function poe<T extends THREE.Object3D>(o: T, yaw: number, pitch: number, out = 0): T {
  o.position.copy(sup(yaw, pitch, out));
  o.quaternion.setFromUnitVectors(Zv, normalSup(sup(yaw, pitch)));
  return o;
}

/**
 * Leva uma esfera unitária do three pra superfície da cabeça (dois meio-elipsoides), com normais
 * analíticas (computeVertexNormals abriria uma costura no lado da cabeça).
 */
function naCabeca(g: THREE.BufferGeometry, out = 0): THREE.BufferGeometry {
  const P = g.attributes.position as THREE.BufferAttribute;
  const N = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    const hb = y < 0 ? HB_BAIXO : HB;
    P.setXYZ(i, x * (HA + out), y * (hb + out), z * (HC + out));
    const n = new THREE.Vector3(x / (HA + out), y / (hb + out), z / (HC + out)).normalize();
    N.setXYZ(i, n.x, n.y, n.z);
  }
  P.needsUpdate = true;
  N.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// ================================================================ nariz

/** bolha de nariz: esfera com o topo mais fino (`afina`) e a base puxada pra frente (`frente`) */
function bolha(rx: number, ry: number, rz: number, afina: number, frente: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 22, 16);
  const P = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    const t = (y + 1) / 2; // 0 embaixo, 1 em cima
    const k = 1 - afina * t * t;
    P.setXYZ(i, x * rx * k, y * ry, z * rz * k + frente * rz * (1 - t) * Math.max(0, z));
  }
  g.computeVertexNormals();
  return g;
}

function montaNariz(K: Kit, head: THREE.Group, R: Rosto, Lay: Layout, pele: string) {
  const D = NARIZES[R.nariz.tipo] ?? NARIZES.botao;
  if (!D.geo) return;
  const k = Lay.nariz.k,
    lw = Lay.nariz.larg;
  const cor = shade(pele, 0.02);
  // rampa de 4 tons (não a do rosto): o lado do nariz ganha sombra e ele lê no 3/4
  const o = { ol: !!D.ol };
  let m: THREE.Mesh;
  let pitch = Lay.nariz.pitch,
    out = -0.008;
  if (D.geo === 'botao') m = K.esfera(0.036, 0.027, 0.024, cor, o);
  else if (D.geo === 'bolinha') {
    m = K.esfera(0.046, 0.04, 0.038, cor, o);
    pitch += 0.025;
    out = -0.012;
  } else if (D.geo === 'pontudo') {
    m = K.mesh(bolha(0.032, 0.038, 0.028, 0.42, 0.75), cor, o);
    pitch += 0.01;
    out = -0.006;
  } else if (D.geo === 'largo') m = K.esfera(0.062, 0.028, 0.026, cor, o);
  else if (D.geo === 'arrebitado') {
    m = K.mesh(bolha(0.04, 0.032, 0.034, 0.2, 0.3), cor, o);
    m.rotation.x = -0.5;
  } else {
    // comprido: uma ponte que começa entre os olhos e termina numa ponta redonda
    m = K.mesh(bolha(0.03, 0.062, 0.026, 0.5, 0.55), cor, o);
    pitch += 0.06;
    out = -0.01;
  }
  const g = poe(new THREE.Group(), 0, pitch, out);
  m.scale.multiply(new THREE.Vector3(k * lw, k, k));
  g.add(m);
  head.add(g);
}

// ================================================================ óculos

/** armação em tubo (forma da lente por contorno), ponte, hastes até a orelha e lente escura opcional */
function montaOculos(K: Kit, head: THREE.Group, R: Rosto, Lay: Layout) {
  const D = OCULOS[R.oculos.tipo];
  if (!D) return;
  const cor = R.oculos.cor ?? D.cor;
  const k = Lay.oculos.k;
  const rw = D.rw * k,
    rh = D.rh * k;
  const out = 0.048 + Math.max(0, rw - 0.1) * 0.45;
  const margem = 0.024;
  /** empurra pra fora da cabeça (nada da armação entra na bochecha) */
  const fora = (p: THREE.Vector3) => {
    const hb = p.y < 0 ? HB_BAIXO : HB;
    const f = (p.x / (HA + margem)) ** 2 + (p.y / (hb + margem)) ** 2 + (p.z / (HC + margem)) ** 2;
    if (f < 1) p.multiplyScalar(1 / Math.sqrt(f));
    return p;
  };
  const mat = { ol: !!D.ol, metal: !!D.metal };
  const tubo = (pts: THREE.Vector3[], r: number, fechado: boolean, c = cor, o: { ol: boolean; metal: boolean } = mat) => {
    const curva = new THREE.CatmullRomCurve3(pts, fechado, 'centripetal');
    const m = K.mesh(new THREE.TubeGeometry(curva, fechado ? 110 : 40, r, 8, fechado), c, o);
    head.add(m);
    if (!fechado)
      for (const p of [pts[0], pts[pts.length - 1]]) {
        const tampa = K.esfera(r, r, r, c, { ...o, ol: false }, 10);
        tampa.position.copy(p);
        head.add(tampa);
      }
    return m;
  };
  const yaw = Lay.oculos.yaw,
    pitch = Lay.oculos.pitch;
  const lados: ((lx: number, ly: number) => THREE.Vector3)[] = [];
  for (const s of [-1, 1]) {
    const c = sup(s * yaw, pitch, out);
    // a frente da armação é quase plana (não abraça a cabeça como a tangente): normal entre a da
    // cabeça e a frente
    const n = normalSup(sup(s * yaw, pitch)).lerp(Zv, 0.5).normalize();
    const T1 = new THREE.Vector3().crossVectors(Yv, n).normalize().multiplyScalar(s);
    const T2 = new THREE.Vector3().crossVectors(n, T1).normalize().multiplyScalar(s);
    const pt = (lx: number, ly: number) => fora(c.clone().addScaledVector(T1, lx * rw).addScaledVector(T2, ly * rh));
    lados.push(pt);
    const anel: THREE.Vector3[] = [];
    const NA = 72;
    for (let i = 0; i < NA; i++) {
      const [lx, ly] = contornoLente(D.forma, (i / NA) * TAU);
      anel.push(pt(lx, ly));
    }
    tubo(anel, D.esp, true);
    if (D.forma === 'meioaro') {
      // barra grossa em cima (a "sobrancelha" da armação); o aro de metal fica embaixo
      const cima: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const [lx, ly] = contornoLente(D.forma, Math.PI * (0.03 + (0.94 * i) / 16));
        cima.push(pt(lx, ly + 0.05));
      }
      tubo(cima, D.esp * 2.4, false, '#2a2238', { ol: true, metal: false });
    }
    if (D.lente) {
      // lente escura: leque de triângulos dentro do aro + um reflexo
      const cen = pt(0, 0);
      const pos: number[] = [];
      for (let i = 0; i < NA; i++) {
        const a = anel[i],
          b = anel[(i + 1) % NA];
        pos.push(cen.x, cen.y, cen.z, a.x, a.y, a.z, b.x, b.y, b.z);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      const lente = K.mesh(geo, D.lente, { basic: true, transparent: true, side: THREE.DoubleSide, ol: false });
      (lente.material as THREE.MeshBasicMaterial).opacity = 0.86;
      lente.renderOrder = 3;
      head.add(lente);
      const r0 = pt(-0.5, 0.45),
        r1 = pt(0.05, -0.15);
      const rf = tubo([r0, r0.clone().lerp(r1, 0.5).addScaledVector(n, 0.004), r1], 0.007, false, '#ffffff', { ol: false, metal: false });
      rf.renderOrder = 4;
    }
    // haste: do canto de fora, contornando a cabeça, até a orelha
    const a = pt(1, 0.18);
    const meio = fora(sup(s * Math.min(1.12, yaw + 0.62), pitch + 0.03, 0.045));
    const orelha = sup(s * 1.42, -0.04, 0.03);
    tubo([a, meio, orelha], Math.max(0.008, D.esp * 0.65), false);
  }
  // ponte
  const pL = lados[0](-1, 0.22),
    pR = lados[1](-1, 0.22);
  const meio = pL.clone().add(pR).multiplyScalar(0.5);
  meio.y += 0.016;
  meio.z += 0.012;
  tubo([pL, fora(meio), pR], Math.max(0.008, D.esp * 0.8), false);
}

// ================================================================ cabeça

export type Cabeca = {
  head: THREE.Group;
  /** o crânio (sem cabelo, orelha ou nariz) */
  cranio: THREE.Mesh;
  /** marcador na boca (filho da cabeça) */
  boca: THREE.Object3D;
  rosto: THREE.Mesh;
  texDe(expr: string | null | undefined, piscar: boolean): THREE.Texture;
  orelhas: THREE.Mesh[];
  /** formato da cabeça (aplicado DEPOIS do cabelo e do chapéu: aplicaForma em motor.ts) */
  forma: FormaParams;
};

/** `hs` = escala da cabeça (a proporção em cabeças; ver medidas) */
export function montaCabeca(K: Kit, neck: THREE.Object3D, headY: number, L: Look, pele: string, hs = 1): Cabeca {
  const R = rostoCompleto(L.rosto, L.oculos);
  const Lay = layoutDe(R);
  const head = grp(neck, 0, headY, 0, 'head');
  head.scale.setScalar(hs);
  const cranio = K.mesh(naCabeca(new THREE.SphereGeometry(1, 48, 36)), pele, { rampa: 'rosto' });
  cranio.name = 'cranio';
  head.add(cranio);
  // marcador da boca (sem malha): onde o rosto pintado põe a boca — quem encosta copo na boca mira aqui
  const bocaM = new THREE.Object3D();
  bocaM.name = 'boca';
  bocaM.position.copy(sup(0, Lay.boca.pitch));
  head.add(bocaM);
  // orelhas
  const orelhas: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const o = poe(K.esfera(0.05, 0.075, 0.045, pele, { rampa: 'rosto' }), s * 1.52, -0.1, -0.03);
    head.add(o);
    head.add(poe(K.esfera(0.026, 0.045, 0.02, shade(pele, -0.08), { ol: false, rampa: 'rosto' }), s * 1.52, -0.1, 0.005));
    orelhas.push(o);
  }
  montaNariz(K, head, R, Lay, pele);
  // decalque do rosto
  const geo = naCabeca(new THREE.SphereGeometry(1, 64, 56, Math.PI / 2 - PHI, 2 * PHI, T0, T1 - T0), 0.003);
  const P: Pinta = { pele, olhos: L.olhos, corCabelo: L.corCabelo, barba: L.barba };
  const cache = new Map<string, THREE.Texture>();
  const texDe = (expr: string | null | undefined, piscar: boolean) => {
    const e = normExpr(expr);
    const key = e + (piscar ? '|p' : '');
    let t = cache.get(key);
    if (!t) {
      t = pintaRosto(P, R, exprDe(e), piscar);
      cache.set(key, t);
      K.texs.add(t);
    }
    return t;
  };
  const t0 = texDe(L.expr, false);
  const rosto = K.mesh(geo, '#ffffff', { map: t0, transparent: true, ol: false, emissive: 0.16, polyOff: 2, rampa: 'rosto' });
  rosto.renderOrder = 2;
  head.add(rosto);
  montaOculos(K, head, R, Lay);
  // brincos: argola grande, virada uns 50° pra frente (de lado ela era um traço — "não aparecia")
  if (L.brinco && L.brinco !== 'nada') {
    for (const s of [-1, 1]) {
      const lobo = sup(s * 1.47, -0.3, -0.01);
      if (L.brinco === 'ponto') head.add(at(K.esfera(0.024, 0.024, 0.024, '#ffc83d', { ol: false, metal: true }), lobo.x + s * 0.01, lobo.y, lobo.z));
      else {
        const Ra = 0.06;
        const r = K.toro(Ra, 0.012, '#ffc83d', { ol: true, metal: true }, TAU, 10, 32);
        r.position.set(lobo.x + s * 0.02, lobo.y - Ra * 0.9, lobo.z + 0.01);
        r.rotation.y = s * (Math.PI / 2 - 0.9);
        head.add(r);
      }
    }
  }
  return { head, cranio, boca: bocaM, rosto, texDe, orelhas, forma: formaDe(R.forma) };
}

export { clamp, HB_BAIXO };
