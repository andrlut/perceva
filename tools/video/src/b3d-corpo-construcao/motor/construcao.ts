// Construção do corpo SEM BOLINHAS (frente de 18/11): cinco famílias além da atual, todas no MESMO rig
// (hips, spine, neck, sh/el/wr, hip/kn/ft) — as animações, o IK e as pegadas continuam valendo.
//
//  vinil     tubo contínuo com pele (SkinnedMesh): cada membro é UM tubo afunilado amarrado a 3 ossos —
//            ombro, MEIA-JUNTA e cotovelo. A meia-junta gira metade do cotovelo e compensa o volume
//            (sem ela a dobra murcha ~30%); o tronco e o quadril são um volume só que dobra na cintura.
//  feijao    tronco e quadril num feijão único, pescoço quase some, membros curtos e grossos (mascote).
//  facetado  o mesmo tubo com pele, em low-poly: 6 lados no membro, 8 no tronco, tom por face e vinco
//            de dobradura pintado (papercraft).
//  pelucia   volumes estofados (a costura repuxa), feltro, costura à vista, luva sem dedos.
//  elastico  membros finos e curvos (mangueira): refeitos a cada pose por uma curva que passa no cotovelo.
//
// Tudo é montado em coordenadas do mundo com o rig em REPOUSO (todas as rotações zero: braço pendurado
// reto) e amarrado (bind) nesse instante; criaBoneco só posa depois.
import * as THREE from 'three';
import type { Construcao, Look } from './tipos';
import { Kit, TAU, canvasTex, clamp, curva, grp, lerp, loft, luma, shade, smooth, torno, type MatOpts, type Perfil } from './kit';
import { HB, linhasPorArco, type Medidas } from './corpo';
import { montaPes } from './acessorios';

export type Fam = Exclude<Construcao, 'bolinhas'>;
export type Gancho = () => void;

const V = THREE.Vector3;
type V3 = THREE.Vector3;
type RGB = [number, number, number];

// ------------------------------------------------------------------ medidas por família

/** o feijão (mascote): volume único do quadril ao queixo, em coordenadas do QUADRIL (y = 0 no pivô dos quadris) */
type Feijao = { yb: number; yt: number; W: (t: number) => number; frente: number; tras: number; tb: number; tt: number; ex: number; barriga: number };

function feijaoDe(M: Medidas, fam: 'feijao' | 'elastico'): Feijao {
  if (fam === 'feijao')
    return {
      yb: -0.21,
      yt: M.waistY + M.neckY + 0.06,
      W: curva([
        [0, 0.22],
        [0.2, 0.25],
        [0.46, 0.238],
        [0.7, 0.218],
        [0.86, 0.19],
        [1, 0.12],
      ]),
      frente: 0.84,
      tras: 0.8,
      tb: 0.17,
      tt: 0.26,
      ex: 2 / 2.15,
      barriga: 0.02,
    };
  return {
    yb: -0.15,
    yt: M.waistY + M.neckY + 0.01,
    W: curva([
      [0, 0.165],
      [0.22, 0.186],
      [0.5, 0.168],
      [0.75, 0.165],
      [0.9, 0.15],
      [1, 0.09],
    ]),
    frente: 0.78,
    tras: 0.74,
    tb: 0.16,
    tt: 0.2,
    ex: 2 / 2.1,
    barriga: 0.01,
  };
}

const spE = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);

function secFeijao(F: Feijao, y: number, th: number, off: number, o: V3) {
  const t = clamp((y - F.yb) / (F.yt - F.yb), 0, 1);
  let f = 1;
  if (t < F.tb) f = Math.sqrt(Math.max(0, 1 - Math.pow((F.tb - t) / F.tb, 2)));
  if (t > 1 - F.tt) f = Math.sqrt(Math.max(0, 1 - Math.pow((t - (1 - F.tt)) / F.tt, 2)));
  const w = F.W(t) * f;
  const s = Math.sin(th),
    c = Math.cos(th);
  let x = w * spE(s, F.ex),
    z = w * (c > 0 ? F.frente : F.tras) * spE(c, F.ex);
  const thF = Math.atan2(s, c);
  const bump = F.barriga * Math.exp(-Math.pow((t - 0.35) / 0.2, 2)) * Math.exp(-Math.pow(thF / 0.9, 2)) * f + off;
  const rr = Math.hypot(x, z) || 1;
  x += (x * bump) / rr;
  z += (z * bump) / rr;
  o.set(x, y, z);
}

/**
 * Ajusta as medidas da família ANTES de o rig ser montado (o rig nasce das medidas): o feijão tem perna
 * e braço mais curtos e ombro mais baixo e mais aberto; feijão, pelúcia e elástico abrem o braço o
 * bastante pra não entrar no corpo.
 */
export function ajustaMedidas(M: Medidas, fam: Fam) {
  if (fam === 'feijao') {
    M.LT *= 0.72;
    M.LS *= 0.72;
    M.LU *= 0.8;
    M.LF *= 0.76;
    M.hipY = M.footH + M.LS + M.LT - M.hipPivY;
    const F = feijaoDe(M, 'feijao');
    // ombro na lateral de cima do feijão (o braço sai do lado do volume, não do topo)
    const yShH = M.waistY + M.shY - 0.08; // no referencial do quadril
    M.shY -= 0.08;
    const o = new V();
    secFeijao(F, yShH, Math.PI / 2, 0, o);
    M.shX = o.x - 0.03;
    const rB = 0.064;
    M.abd = Math.asin(clamp((0.252 + rB + 0.012 - M.shX) / (M.LU + M.LF * 0.7), 0, 1));
    M.hipX = 0.112;
  } else if (fam === 'elastico') {
    const F = feijaoDe(M, 'elastico');
    const o = new V();
    secFeijao(F, M.waistY + M.shY, Math.PI / 2, 0, o);
    M.shX = o.x - 0.02;
    M.abd = Math.max(M.abd, Math.asin(clamp((0.19 + 0.028 + 0.02 - M.shX) / (M.LU + M.LF * 0.6), 0, 1)));
  } else if (fam === 'pelucia') {
    M.abd = Math.max(M.abd, Math.asin(clamp((M.wHip + 0.02 + 0.058 + 0.012 - M.shX) / (M.LU + M.LF * 0.6), 0, 1)));
  }
  M.alturaDePe = M.hipY + M.waistY + M.neckY + M.headY + HB * M.hs;
}

// ------------------------------------------------------------------ pele (skinning)

/**
 * Meia-junta: um osso extra no pivô da junta que gira METADE dela e escala o plano da dobra pra a
 * seção do meio da dobra ficar do tamanho certo. Com pesos de Bernstein (ombro (1−t)², meia 2t(1−t),
 * cotovelo t²), o anel do meio da dobra gira rígido θ/2: a dobra não murcha nem vira "papel de bala".
 */
class MeiaJunta {
  obj: THREE.Object3D;
  constructor(
    pai: THREE.Object3D,
    public junta: THREE.Object3D,
    nome: string,
    public vol = 1,
  ) {
    this.obj = new THREE.Object3D();
    this.obj.name = nome;
    this.obj.position.copy(junta.position);
    pai.add(this.obj);
    this.obj.updateMatrix();
    this.obj.matrixAutoUpdate = false;
  }
  atualiza() {
    const q = this.junta.quaternion;
    const w = clamp(Math.abs(q.w), 0, 1);
    const th = 2 * Math.acos(w);
    const m = this.obj.matrix;
    _qh.identity().slerp(q, 0.5);
    m.makeRotationFromQuaternion(_qh);
    if (th > 1e-4) {
      const s = Math.sqrt(1 - w * w);
      const sg = q.w < 0 ? -1 : 1;
      const ax = (q.x * sg) / s,
        ay = (q.y * sg) / s,
        az = (q.z * sg) / s;
      const k = 1 + this.vol * (1 - Math.cos(th / 2));
      const j = 1 - k;
      _S.set(k + j * ax * ax, j * ax * ay, j * ax * az, 0, j * ay * ax, k + j * ay * ay, j * ay * az, 0, j * az * ax, j * az * ay, k + j * az * az, 0, 0, 0, 0, 1);
      m.multiply(_S);
    }
    m.setPosition(this.junta.position);
  }
}
const _qh = new THREE.Quaternion();
const _S = new THREE.Matrix4();

/** pesos de Bernstein numa dobra: t = 0 → osso de cima; 1 → osso de baixo */
const bern = (t: number): number[] => [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];

/** cria um SkinnedMesh com pesos por vértice (posição de REPOUSO no mundo) e amarra no esqueleto */
function skin(K: Kit, root: THREE.Object3D, geo: THREE.BufferGeometry, cor: string, o: MatOpts, ossos: THREE.Object3D[], peso: (p: V3) => number[]): THREE.SkinnedMesh {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const si = new Uint16Array(n * 4),
    sw = new Float32Array(n * 4);
  const p = new V();
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i);
    const w = peso(p);
    const ord = w.map((x, j) => [x, j]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const tot = ord.reduce((a, b) => a + b[0], 0) || 1;
    ord.forEach(([x, j], k) => {
      si[i * 4 + k] = j;
      sw[i * 4 + k] = x / tot;
    });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  K.geos.add(geo);
  if (o.map) K.texs.add(o.map);
  const m = new THREE.SkinnedMesh(geo, K.mat(cor, o));
  m.userData.ol = o.ol !== undefined ? o.ol : true;
  m.frustumCulled = false;
  root.add(m);
  root.updateMatrixWorld(true);
  // os ossos são os grupos do rig (Object3D): o Skeleton só lê matrixWorld deles
  m.bind(new THREE.Skeleton(ossos as THREE.Bone[]), m.matrixWorld);
  return m;
}

/** torno com anéis EXATAMENTE nos pontos do perfil (low-poly: o anel cai no cotovelo, não perto dele) */
function tornoExato(perfil0: Perfil, nu: number, uOff = 0): THREE.BufferGeometry {
  const perfil = perfil0[0].y > perfil0[perfil0.length - 1].y ? [...perfil0].reverse() : perfil0;
  const nv = perfil.length - 1;
  return loft(
    (v, u, o) => {
      const q = perfil[Math.round(v * nv)];
      const th = (u - 0.5 + uOff) * TAU;
      o.set(q.r * Math.sin(th), q.y, q.r * Math.cos(th));
    },
    nv,
    nu,
    { baixo: perfil[0].r < 1e-4, cima: perfil[perfil.length - 1].r < 1e-4 },
  );
}

// ------------------------------------------------------------------ pintura (textura por pixel)

const hexRGB = (hex: string): RGB => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const mixRGB = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const escurece = (a: RGB, k: number): RGB => [a[0] * (1 - k), a[1] * (1 - k), a[2] * (1 - k)];

/** pinta uma textura por pixel, com 2×2 de superamostragem; (u, v) com v = 0 embaixo (como o loft) */
function pinta(W: number, H: number, cor: (u: number, v: number) => RGB, ss = 2): THREE.CanvasTexture {
  return canvasTex(W, H, (g) => {
    const img = g.createImageData(W, H);
    const n = ss * ss;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        let r = 0,
          gg = 0,
          b = 0;
        for (let a = 0; a < ss; a++)
          for (let c = 0; c < ss; c++) {
            const k = cor((i + (a + 0.5) / ss) / W, 1 - (j + (c + 0.5) / ss) / H);
            r += k[0];
            gg += k[1];
            b += k[2];
          }
        const o = (j * W + i) * 4;
        img.data[o] = r / n;
        img.data[o + 1] = gg / n;
        img.data[o + 2] = b / n;
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  });
}

/** ruído de feltro determinístico (hash por célula) */
const hash = (x: number, y: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
/** ruído de valor suave (manchas do feltro, na escala de ver no vídeo) */
const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x),
    yi = Math.floor(y);
  const fx = x - xi,
    fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), sx), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), sx), sy);
};
const feltro = (c: RGB, u: number, v: number, escU: number, escV: number): RGB => {
  const a = vnoise(u * escU * 0.1, v * escV * 0.1);
  const b = hash(Math.floor(u * escU), Math.floor(v * escV));
  const k = (a - 0.5) * 0.16 + (b - 0.5) * 0.07;
  return [clamp(c[0] * (1 + k), 0, 255), clamp(c[1] * (1 + k), 0, 255), clamp(c[2] * (1 + k), 0, 255)];
};

/** costura pontilhada: distância (em unidades da textura) até a linha, comprimento ao longo dela */
const ponto = (dist: number, larg: number, ao: number, passo: number) => dist < larg && ((ao / passo) % 1 + 1) % 1 < 0.55;

// ------------------------------------------------------------------ montagem

type Ctx = {
  K: Kit;
  M: Medidas;
  L: Look;
  rig: Record<string, THREE.Object3D>;
  pele: string;
  fam: Fam;
  root: THREE.Object3D;
  ganchos: Gancho[];
};

const BARRA: Record<string, number> = { regata: -0.11, camiseta: -0.12, top: 0.12 };

/** monta tronco, pescoço, braços, pernas e pés da família; devolve os ganchos pós-pose e a textura da mão (pelúcia) */
export function montaCorpoFam(K: Kit, M: Medidas, L: Look, rig: Record<string, THREE.Object3D>, pele: string, fam: Fam): { ganchos: Gancho[]; mapMao: THREE.Texture | null } {
  const root = rig.root;
  root.updateMatrixWorld(true);
  const C: Ctx = { K, M, L, rig, pele, fam, root, ganchos: [] };
  rig.peito = grp(rig.spine, 0, 0, 0, 'peito');
  tronco(C);
  pescoco(C);
  const mapPele = fam === 'pelucia' ? texPeleFeltro(pele) : null;
  for (const S of ['L', 'R'] as const) {
    if (fam === 'elastico') {
      mangueiraBraco(C, S);
      mangueiraPerna(C, S);
    } else {
      bracoSkin(C, S, mapPele);
      pernaSkin(C, S);
    }
  }
  pes(C);
  relogio(C);
  return { ganchos: C.ganchos, mapMao: mapPele };
}

// ---------------------------------------------------------------- tronco

function tronco(C: Ctx) {
  const { K, M, L, rig, fam } = C;
  const hipY = M.hipY;
  const cima = L.cima || 'regata';
  const yHem = M.waistY + (BARRA[cima] ?? -0.11); // referencial do quadril
  let sec: (y: number, th: number, o: V3) => void;
  let y0: number, y1: number;
  const a = new V(),
    b = new V();
  // seção "humana" (a do motor): o maior entre o tronco e a pelve abaixo da cintura
  const secHumana = (y: number, th: number, off: number, o: V3) => {
    const ys = y - M.waistY;
    if (ys >= 0) {
      M.tronco(ys, th, off, o);
      o.y = y;
      return;
    }
    M.tronco(0, th, 0, a);
    M.pelve(y, th, 0, b);
    const r1 = Math.hypot(a.x, a.z),
      r2 = Math.hypot(b.x, b.z);
    const q = r2 > r1 ? b : a;
    const rr = Math.max(r1, r2) || 1;
    o.set(q.x * (1 + off / rr), y, q.z * (1 + off / rr));
  };
  let nu = 48,
    nv = 60,
    uOff = 0;
  if (fam === 'feijao' || fam === 'elastico') {
    const F = feijaoDe(M, fam);
    sec = (y, th, o) => secFeijao(F, y, th, 0, o);
    y0 = F.yb;
    y1 = F.yt;
  } else if (fam === 'pelucia') {
    // estofado: um pouco mais cheio, e a costura dos lados e a da cintura REPUXAM pra dentro (almofada)
    sec = (y, th, o) => {
      secHumana(y, th, 0.034, o);
      const thF = Math.atan2(Math.sin(th), Math.cos(th));
      const pin = 0.026 * Math.exp(-Math.pow((Math.abs(thF) - Math.PI / 2) / 0.16, 2)) + 0.007 * Math.exp(-Math.pow((y - yHem) / 0.025, 2));
      const rr = Math.hypot(o.x, o.z) || 1;
      o.x -= (o.x * pin) / rr;
      o.z -= (o.z * pin) / rr;
    };
    y0 = M.pBot - 0.01;
    y1 = M.waistY + M.yTop + 0.012;
  } else {
    sec = (y, th, o) => secHumana(y, th, 0, o);
    y0 = M.pBot;
    y1 = M.waistY + M.yTop;
    if (fam === 'facetado') {
      nu = 6;
      nv = 8;
      uOff = 0.5 / 6; // uma FACE de frente (não uma aresta)
    }
  }
  const yOf = linhasPorArco(y0, y1, (y, th, o) => sec(y, th, o));
  let yHemP = yHem;
  if (fam === 'facetado') {
    // a barra cai numa ARESTA (a cor troca na dobra do papel, não no meio de uma face), no anel mais
    // largo do quadril: acima dele as faces de cima do quadril (cor da calça) apareciam como "abas"
    // escuras dos lados
    let best = yHem,
      wMax = 0;
    const o = new V();
    for (let i = 0; i <= nv; i++) {
      const yy = yOf(i / nv);
      if (yy > M.waistY) continue;
      sec(yy, Math.PI / 2, o);
      if (o.x > wMax) {
        wMax = o.x;
        best = yy;
      }
    }
    // a barra é o PRÓPRIO anel mais largo: as faces que abrem até ele são camisa, as que fecham depois são calça
    yHemP = best - 0.002;
  }
  const geo = loft(
    (v, u, o) => {
      sec(yOf(v), (u - 0.5 + uOff) * TAU, o);
      o.y += hipY;
    },
    nv,
    nu,
    { baixo: true, cima: true },
  );
  // ---- pintura
  const tex = pinta(512, 512, regraTronco(C, yOf, yHemP, nu, nv, uOff), 2);
  const mj = new MeiaJunta(rig.hips, rig.spine, 'cinturaMeia', 1);
  const ossosObj = [rig.hips, mj.obj, rig.peito];
  C.ganchos.push(() => mj.atualiza());
  const yW = hipY + M.waistY;
  const bW = fam === 'feijao' || fam === 'pelucia' ? 0.14 : 0.1;
  const pesoT = (p: V3) => bern(smooth(-bW, bW, p.y - yW));
  skin(K, C.root, geo, '#ffffff', { map: tex, flat: fam === 'facetado', corBase: L.corCima }, ossosObj, pesoT);
  if (fam === 'vinil') {
    // ROUPA EM CASCA com pele: a mesma casca do motor (folga, barra por cima do quadril, decote pintado),
    // amarrada aos MESMOS ossos e pesos do tronco — dobra junto, a barra tem relevo de verdade
    const OFFC = 0.013;
    const rG = M.neckR * 1.18 + 0.018;
    const qG = Math.sqrt(Math.max(0, 1 - Math.pow(rG / (M.shX + 0.004), 2)));
    const yGola = M.waistY + M.yS + qG * (M.yTop - M.yS) * 0.985;
    const secC = (y: number, th: number, o: V3) => secHumana(y, th, OFFC, o);
    const yC = linhasPorArco(yHem, yGola, secC);
    const geoC = loft(
      (v, u, o) => {
        secC(yC(v), (u - 0.5) * TAU, o);
        o.y += hipY;
      },
      40,
      48,
    );
    const texC = pinta(512, 512, regraTronco(C, yC, yHem, 48, 40, 0), 2);
    skin(K, C.root, geoC, '#ffffff', { map: texC, side: THREE.DoubleSide, corBase: L.corCima }, ossosObj, pesoT);
    // barra: um friso em volta (também com pele)
    const pts: V3[] = [];
    for (let i = 0; i < 72; i++) {
      const o = new V();
      secHumana(yHem + 0.004, (i / 72) * TAU, OFFC + 0.002, o);
      o.y += hipY;
      pts.push(o);
    }
    const anel = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 144, 0.011, 10, true);
    skin(K, C.root, anel, shade(L.corCima || '#2EC4B6', -0.04), {}, ossosObj, pesoT);
  }
}

/** a roupa pintada no tronco: regata/camiseta em cima, legging/calça embaixo, pele no decote e nas cavas */
function regraTronco(C: Ctx, yOf: (v: number) => number, yHem: number, nu: number, nv: number, uOff: number): (u: number, v: number) => RGB {
  const { M, L, pele, fam } = C;
  const cP = hexRGB(pele),
    cC = hexRGB(L.corCima || '#2EC4B6'),
    cC2 = hexRGB(L.corCima2 && L.corCima2 !== L.corCima ? L.corCima2 : shade(L.corCima || '#2EC4B6', -0.14)),
    cB = hexRGB(L.corBaixo || '#2B3050'),
    cB2 = hexRGB(shade(L.corBaixo || '#2B3050', 0.18));
  const regata = (L.cima || 'regata') === 'regata';
  const yTopo = fam === 'feijao' || fam === 'elastico' ? feijaoDe(M, fam).yt : M.waistY + M.yTop;
  const yOmbro = M.waistY + M.shY;
  const ylin = new Float32Array(1025);
  for (let i = 0; i <= 1024; i++) ylin[i] = yOf(i / 1024);
  const yDeV = (v: number) => ylin[Math.round(clamp(v, 0, 1) * 1024)];
  return (u0, v) => {
    const u = u0 + uOff;
    const y = yDeV(v);
    // distância angular (em fração da volta) até a frente / lados / costas
    const uf = ((u % 1) + 1) % 1;
    let c: RGB;
    if (y < yHem) {
      c = cB;
      for (const us of [0.25, 0.75]) if (Math.abs(uf - us) < 0.012) c = cB2;
    } else {
      c = cC;
      // decote (frente) e costas
      const eF = Math.hypot((uf - 0.5) / (regata ? 0.13 : 0.09), (y - yTopo) / (regata ? 0.15 : 0.08));
      const eB = Math.hypot(Math.min(uf, 1 - uf) / 0.1, (y - yTopo) / 0.07);
      let e = Math.min(eF, eB);
      if (regata) {
        // cavas
        for (const us of [0.25, 0.75]) e = Math.min(e, Math.hypot((uf - us) / 0.075, (y - (yOmbro + 0.035)) / 0.15));
        if (e > 1.12) for (const us of [0.25, 0.75]) if (Math.abs(uf - us) < 0.009 && y < yOmbro - 0.1) c = cC2;
      }
      if (e < 1) c = cP;
      else if (e < 1.12) c = cC2;
      if (y < yHem + 0.014 && e >= 1.12) c = escurece(cC, 0.1);
    }
    if (fam === 'pelucia') {
      c = feltro(c, uf, v, 260, 260);
      // costuras: lados (de cima a baixo) e a da cintura, em linha pontilhada clara
      const fio = mixRGB(c, [255, 255, 255], 0.62);
      for (const us of [0.25, 0.75]) if (ponto(Math.abs(uf - us), 0.0075, y, 0.034)) c = fio;
      if (ponto(Math.abs(y - (yHem + 0.022)), 0.006, uf, 0.026)) c = fio;
    }
    if (fam === 'facetado') c = faceta(c, u0, v, nu, nv);
    return c;
  };
}

/**
 * Low-poly: cada face (quadra do loft = 2 triângulos) ganha um tom de PAPEL levemente diferente, e as
 * arestas verticais uma dobra fina mais escura. Com a luz sozinha as faces vizinhas caíam no mesmo tom.
 */
function faceta(c: RGB, u: number, v: number, nu: number, nv: number): RGB {
  const j = Math.floor(u * nu),
    i = Math.floor(v * nv);
  const k = (hash(j * 3.1 + 1, i * 7.7 + 2) - 0.5) * 0.16;
  let o: RGB = [clamp(c[0] * (1 + k), 0, 255), clamp(c[1] * (1 + k), 0, 255), clamp(c[2] * (1 + k), 0, 255)];
  if (Math.abs(((u * nu) % 1) - 0.5) > 0.475) o = escurece(o, 0.14);
  return o;
}

function texPeleFeltro(pele: string): THREE.CanvasTexture {
  const c = hexRGB(pele);
  return pinta(256, 256, (u, v) => {
    let k = feltro(c, u, v, 140, 140);
    const fio = mixRGB(k, [255, 255, 255], 0.5);
    // costura dos dois lados do braço e o punho (anel perto da ponta de baixo)
    for (const us of [0.25, 0.75]) if (ponto(Math.abs(u - us), 0.012, v, 0.05)) k = fio;
    if (ponto(Math.abs(v - 0.075), 0.007, u, 0.06)) k = fio;
    return k;
  }, 1);
}

// ---------------------------------------------------------------- pescoço

function pescoco(C: Ctx) {
  const { K, M, rig, fam, pele } = C;
  const nW = new V();
  rig.neck.getWorldPosition(nW);
  const mj = new MeiaJunta(rig.spine, rig.neck, 'pescocoMeia', 1);
  C.ganchos.push(() => mj.atualiza());
  const nR = M.neckR;
  let perfil: Perfil;
  if (fam === 'feijao') {
    perfil = [
      { y: -0.1, r: 0 },
      { y: -0.1, r: nR * 1.5 },
      { y: 0.0, r: nR * 1.4 },
      { y: M.headY * 0.5, r: nR * 1.3 },
      { y: M.headY * 0.55, r: 0 },
    ];
  } else if (fam === 'elastico') {
    perfil = [
      { y: -0.09, r: 0 },
      { y: -0.09, r: nR * 0.85 },
      { y: 0, r: nR * 0.8 },
      { y: M.headY * 0.55, r: nR * 0.78 },
      { y: M.headY * 0.6, r: 0 },
    ];
  } else if (fam === 'facetado') {
    perfil = [
      { y: -0.1, r: 0 },
      { y: -0.08, r: nR * 1.4 },
      { y: 0, r: nR * 1.18 },
      { y: M.headY * 0.3, r: nR * 1.08 },
      { y: M.headY * 0.58, r: nR * 1.0 },
      { y: M.headY * 0.6, r: 0 },
    ];
  } else {
    // vinil e pelúcia: pescoço mais grosso, que ABRE pro trapézio (o "pescoço fino" sumia no busto)
    const k = fam === 'pelucia' ? 1.32 : 1.18;
    perfil = [
      { y: -0.1, r: 0 },
      { y: -0.1, r: nR * 1.25 * k },
      { y: -0.05, r: nR * 1.32 * k },
      { y: -0.015, r: nR * 1.12 * k },
      { y: 0.03, r: nR * 1.0 * k },
      { y: M.headY * 0.45, r: nR * 0.96 * k },
      { y: M.headY * 0.6, r: nR * 0.9 * k },
      { y: M.headY * 0.62, r: 0 },
    ];
  }
  const low = fam === 'facetado';
  const geo = low ? tornoExato(perfil, 6, 0.5 / 6) : torno(perfil, 28, 24);
  geo.translate(nW.x, nW.y, nW.z);
  const map = fam === 'pelucia' ? texPeleFeltro(pele) : low ? texVincos(pele, 6, perfil.length - 1) : null;
  skin(K, C.root, geo, map ? '#ffffff' : pele, { flat: low, map }, [rig.spine, mj.obj, rig.neck], (p) => bern(smooth(-0.05, 0.05, p.y - nW.y)));
}

// ---------------------------------------------------------------- braços e pernas com pele

/** raio do braço ao longo do comprimento (s = 0 no ombro, LU no cotovelo, LU+LF no punho) */
function perfilBraco(C: Ctx): { perfil: Perfil; r: (s: number) => number } {
  const { M, fam } = C;
  const LU = M.LU,
    LF = M.LF,
    T = LU + LF;
  let rS: number, rE: number, rW: number;
  if (fam === 'feijao') [rS, rE, rW] = [0.064, 0.06, 0.058];
  else if (fam === 'pelucia') [rS, rE, rW] = [0.064, 0.06, 0.06];
  else [rS, rE, rW] = [M.rS * 1.08, M.rE * 1.02, M.rW * 1.1];
  const tE = LU / T;
  const meio =
    fam === 'facetado'
      ? []
      : fam === 'pelucia'
        ? [
            { t: tE * 0.5, r: rS * 1.1 },
            { t: tE, r: rE * 0.86 },
            { t: tE + (1 - tE) * 0.5, r: rE * 1.08 },
          ]
        : [
          { t: tE * 0.35, r: lerp(rS, rE, 0.3) },
          { t: tE, r: rE },
          { t: tE + (1 - tE) * 0.3, r: rE * (fam === 'vinil' ? 1.05 : 1.0) },
        ];
  let perfil: Perfil;
  if (fam === 'facetado') {
    perfil = [
      { y: rS * 0.95, r: 0 },
      { y: rS * 0.55, r: rS * 0.82 },
      { y: 0, r: rS },
      { y: -LU * 0.5, r: lerp(rS, rE, 0.5) },
      { y: -LU + 0.04, r: rE },
      { y: -LU, r: rE * 1.04 },
      { y: -LU - 0.04, r: rE },
      { y: -LU - LF * 0.5, r: lerp(rE, rW, 0.5) },
      { y: -T, r: rW },
      { y: -T - rW * 0.6, r: rW * 0.7 },
      { y: -T - rW * 0.9, r: 0 },
    ];
  } else perfil = perfilMembroArr(0, rS, -T, rW, meio);
  const R = curva([
    [0, rS],
    [LU, rE],
    [T, rW],
  ]);
  return { perfil, r: (s: number) => R(s) };
}

/** perfilMembro do kit, com anéis mais densos nas tampas */
function perfilMembroArr(y0: number, r0: number, y1: number, r1: number, meio: { t: number; r: number }[]): Perfil {
  const n = 8;
  const p: Perfil = [];
  for (let i = n; i >= 1; i--) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: y0 + r0 * Math.sin(a), r: r0 * Math.cos(a) });
  }
  p.push({ y: y0, r: r0 });
  for (const m of meio) p.push({ y: lerp(y0, y1, m.t), r: m.r });
  p.push({ y: y1, r: r1 });
  for (let i = 1; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: y1 - r1 * Math.sin(a), r: r1 * Math.cos(a) });
  }
  p[0].r = 0;
  p[p.length - 1].r = 0;
  return p;
}

const RAIO_BRACO = new WeakMap<Ctx, (s: number) => number>();

function bracoSkin(C: Ctx, S: 'L' | 'R', mapPele: THREE.Texture | null) {
  const { K, M, rig, fam, pele } = C;
  const sh = rig['sh' + S],
    el = rig['el' + S];
  const shW = sh.getWorldPosition(new V());
  const mj = new MeiaJunta(sh, el, 'cotoveloMeia' + S, 1);
  C.ganchos.push(() => mj.atualiza());
  const { perfil, r } = perfilBraco(C);
  RAIO_BRACO.set(C, r);
  const low = fam === 'facetado';
  const geo = low ? tornoExato(perfil, 6, 0.5 / 6) : torno(perfil, 28, 52);
  geo.translate(shW.x, shW.y, shW.z);
  let map: THREE.Texture | null = mapPele;
  if (low) map = texVincos(pele, 6, perfil.length - 1);
  const b = fam === 'pelucia' || fam === 'feijao' ? 0.09 : 0.07;
  const LU = M.LU;
  skin(K, C.root, geo, map ? '#ffffff' : pele, { flat: low, map }, [sh, mj.obj, el], (p) => bern(smooth(LU - b, LU + b, shW.y - p.y)));
}

/** textura de vincos do low-poly: arestas entre faces e anéis, um tom mais escuro */
function texVincos(cor: string, nu: number, nv: number): THREE.CanvasTexture {
  const c = hexRGB(cor);
  return pinta(128, 256, (u, v) => faceta(c, u, v, nu, nv), 2);
}

function texPerna(C: Ctx, nu: number, nv: number): THREE.CanvasTexture {
  const { L, fam } = C;
  const cB = hexRGB(L.corBaixo || '#2B3050'),
    cB2 = hexRGB(shade(L.corBaixo || '#2B3050', 0.18));
  return pinta(256, 512, (u, v) => {
    let c = cB;
    if (fam === 'pelucia') {
      // na pelúcia a listra vira COSTURA (lados) e o tornozelo ganha um anel de costura
      c = feltro(c, u, v, 140, 280);
      const fio = mixRGB(c, [255, 255, 255], 0.6);
      for (const us of [0.25, 0.75]) if (ponto(Math.abs(u - us), 0.013, v, 0.032)) c = fio;
      if (ponto(Math.abs(v - 0.06), 0.006, u, 0.06)) c = fio;
      return c;
    }
    for (const us of [0.25, 0.75]) if (Math.abs(u - us) < 0.016) c = cB2;
    if (fam === 'facetado') c = faceta(c, u, v, nu, nv);
    return c;
  }, 2);
}

function pernaSkin(C: Ctx, S: 'L' | 'R') {
  const { K, M, rig, fam } = C;
  const hp = rig['hip' + S],
    kn = rig['kn' + S];
  const hW = hp.getWorldPosition(new V());
  const mj = new MeiaJunta(hp, kn, 'joelhoMeia' + S, 1);
  C.ganchos.push(() => mj.atualiza());
  const LT = M.LT,
    LS = M.LS,
    T = LT + LS;
  let rT: number, rK: number, rA: number;
  if (fam === 'feijao') [rT, rK, rA] = [0.09, 0.08, 0.078];
  else if (fam === 'pelucia') [rT, rK, rA] = [0.088, 0.076, 0.072];
  else [rT, rK, rA] = [M.rT0 * 1.0, M.rK * 1.04, M.rA * 1.08];
  const low = fam === 'facetado';
  const tK = LT / T;
  const perfil: Perfil = low
    ? [
        { y: rT * 0.9, r: 0 },
        { y: rT * 0.5, r: rT * 0.82 },
        { y: 0, r: rT },
        { y: -LT * 0.5, r: lerp(rT, rK, 0.45) },
        { y: -LT + 0.045, r: rK },
        { y: -LT, r: rK * 1.05 },
        { y: -LT - 0.045, r: rK },
        { y: -LT - LS * 0.45, r: rK * 1.06 },
        { y: -T, r: rA },
        { y: -T - rA * 0.6, r: rA * 0.7 },
        { y: -T - rA * 0.9, r: 0 },
      ]
    : fam === 'pelucia'
      ? perfilMembroArr(0, rT, -T, rA, [
          { t: tK * 0.5, r: rT * 1.04 },
          { t: tK, r: rK * 0.88 },
          { t: tK + (1 - tK) * 0.5, r: rK * 1.1 },
        ])
      : perfilMembroArr(0, rT, -T, rA, [
        { t: tK * 0.3, r: rT * 0.97 },
        { t: tK, r: rK },
        { t: tK + (1 - tK) * 0.3, r: fam === 'vinil' ? rK * 1.07 : rK },
        { t: 0.92, r: rA * 1.04 },
      ]);
  // perna low-poly: ARESTA na frente (canela) e face dos lados — com o vértice pro lado, o topo da coxa
  // furava o quadril sextavado (uma "aba" escura na barra)
  const geo = low ? tornoExato(perfil, 6, 0) : torno(perfil, 28, 56);
  geo.translate(hW.x, hW.y, hW.z);
  const tex = texPerna(C, 6, perfil.length - 1);
  const b = fam === 'pelucia' || fam === 'feijao' ? 0.1 : 0.08;
  skin(K, C.root, geo, '#ffffff', { map: tex, flat: low, corBase: C.L.corBaixo }, [hp, mj.obj, kn], (p) => bern(smooth(LT - b, LT + b, hW.y - p.y)));
}

// ---------------------------------------------------------------- mangueiras (elástico)

/**
 * Membro de mangueira: um tubo fino que passa pelo ombro, pelo cotovelo e pelo punho numa curva só
 * (quadrática que passa no cotovelo em t = ½). Refeito a cada pose (≈ 600 vértices: barato).
 */
function mangueira(C: Ctx, a: THREE.Object3D, e: THREE.Object3D, b: THREE.Object3D, rA: number, rB: number, cor: string, map: THREE.Texture | null, arco = 0) {
  const { K, root } = C;
  const nu = 18,
    nv = 40;
  const A = new V(),
    E = new V(),
    B = new V(),
    Kc = new V();
  const N = 48;
  const pts: V3[] = Array.from({ length: N + 1 }, () => new V());
  const tan: V3[] = Array.from({ length: N + 1 }, () => new V());
  const nrm: V3[] = Array.from({ length: N + 1 }, () => new V());
  const len: number[] = new Array(N + 1).fill(0);
  const tmp = new V(),
    tmp2 = new V();
  const constroi = () => {
    a.getWorldPosition(A);
    e.getWorldPosition(E);
    b.getWorldPosition(B);
    root.worldToLocal(A);
    root.worldToLocal(E);
    root.worldToLocal(B);
    // controle: a curva passa no cotovelo em t = ½
    Kc.copy(E).multiplyScalar(2).addScaledVector(A, -0.5).addScaledVector(B, -0.5);
    // arco de mangueira: mesmo reto, o membro curva um pouco PRA FORA do corpo (lado do ombro)
    if (arco) Kc.x += Math.sign(A.x || 1) * arco;
    // t = 0 no punho (embaixo), 1 no ombro (em cima): o loft quer v crescendo "pra cima"
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const m0 = (1 - t) * (1 - t),
        m1 = 2 * t * (1 - t),
        m2 = t * t;
      pts[i].set(0, 0, 0).addScaledVector(B, m0).addScaledVector(Kc, m1).addScaledVector(A, m2);
      tan[i]
        .copy(Kc)
        .sub(B)
        .multiplyScalar(2 * (1 - t))
        .add(tmp.copy(A).sub(Kc).multiplyScalar(2 * t));
      if (tan[i].lengthSq() < 1e-10) tan[i].set(0, 1, 0);
      tan[i].normalize();
      if (i > 0) len[i] = len[i - 1] + pts[i].distanceTo(pts[i - 1]);
    }
    // referenciais por transporte paralelo (sem torção)
    nrm[0].set(1, 0, 0);
    if (Math.abs(nrm[0].dot(tan[0])) > 0.9) nrm[0].set(0, 0, 1);
    nrm[0].addScaledVector(tan[0], -nrm[0].dot(tan[0])).normalize();
    for (let i = 1; i <= N; i++) {
      nrm[i].copy(nrm[i - 1]).addScaledVector(tan[i], -nrm[i - 1].dot(tan[i]));
      if (nrm[i].lengthSq() < 1e-10) nrm[i].copy(nrm[i - 1]);
      nrm[i].normalize();
    }
    const Lc = len[N];
    const s0 = -rB,
      s1 = Lc + rA;
    const at = (s: number, o: V3, T: V3, Nn: V3) => {
      if (s <= 0) {
        o.copy(pts[0]).addScaledVector(tan[0], s);
        T.copy(tan[0]);
        Nn.copy(nrm[0]);
        return;
      }
      if (s >= Lc) {
        o.copy(pts[N]).addScaledVector(tan[N], s - Lc);
        T.copy(tan[N]);
        Nn.copy(nrm[N]);
        return;
      }
      let i = 1;
      while (i < N && len[i] < s) i++;
      const f = (s - len[i - 1]) / Math.max(1e-9, len[i] - len[i - 1]);
      o.lerpVectors(pts[i - 1], pts[i], f);
      T.lerpVectors(tan[i - 1], tan[i], f).normalize();
      Nn.lerpVectors(nrm[i - 1], nrm[i], f).normalize();
    };
    const P = new V(),
      T = new V(),
      Nn = new V(),
      Bn = new V();
    // anéis mais densos nas tampas: s distribuído com folga nas pontas
    const sDe = (v: number) => {
      const capB = 0.12,
        capA = 0.12;
      if (v < capB) return lerp(s0, 0, Math.sin((v / capB) * (Math.PI / 2)));
      if (v > 1 - capA) return lerp(Lc, s1, 1 - Math.cos(((v - (1 - capA)) / capA) * (Math.PI / 2)));
      return lerp(0, Lc, (v - capB) / (1 - capB - capA));
    };
    return loft(
      (v, u, o) => {
        const s = sDe(v);
        at(s, P, T, Nn);
        let r = lerp(rB, rA, clamp(s / Math.max(1e-6, Lc), 0, 1));
        if (s < 0) r *= Math.sqrt(Math.max(0, 1 - (s / rB) ** 2));
        if (s > Lc) r *= Math.sqrt(Math.max(0, 1 - ((s - Lc) / rA) ** 2));
        Bn.crossVectors(Nn, T); // Nn × T = Bn (como X × Y = Z no torno)
        const th = (u - 0.5) * TAU;
        tmp2.copy(Nn).multiplyScalar(Math.sin(th) * r).addScaledVector(Bn, Math.cos(th) * r);
        o.copy(P).add(tmp2);
      },
      nv,
      nu,
      { baixo: true, cima: true },
    );
  };
  const mesh = K.mesh(constroi(), map ? '#ffffff' : cor, { map });
  mesh.frustumCulled = false;
  root.add(mesh);
  C.ganchos.push(() => {
    const g = constroi();
    const velho = mesh.geometry;
    mesh.geometry = g;
    for (const ch of mesh.children) if ((ch as THREE.Mesh).isMesh && ch.userData.outline) (ch as THREE.Mesh).geometry = g;
    velho.dispose();
    K.geos.delete(velho);
    K.geos.add(g);
  });
}

function mangueiraBraco(C: Ctx, S: 'L' | 'R') {
  const { rig, pele } = C;
  RAIO_BRACO.set(C, () => 0.03);
  mangueira(C, rig['sh' + S], rig['el' + S], rig['wr' + S], 0.028, 0.024, pele, null, 0.07);
}

function mangueiraPerna(C: Ctx, S: 'L' | 'R') {
  const { rig } = C;
  const tex = texPerna(C, 18, 40);
  mangueira(C, rig['hip' + S], rig['kn' + S], rig['ft' + S], 0.04, 0.034, '#ffffff', tex, 0.025);
}

// ---------------------------------------------------------------- pés

function pes(C: Ctx) {
  const { K, M, L, rig, fam, pele } = C;
  if (fam === 'vinil') {
    montaPes(K, M, L, rig, pele);
    return;
  }
  const cor = L.corPes || '#2EC4B6';
  const corSola = luma(cor) > 0.8 ? '#c9cde6' : '#f4f5ff';
  const fh = M.footH;
  for (const S of ['L', 'R'] as const) {
    const ft = rig['ft' + S];
    const g = grp(ft, 0, 0, 0, 'pe');
    if (fam === 'facetado') {
      // sapato de dobradura: sola reta e um bico facetado
      const sola = K.mesh(new THREE.BoxGeometry(0.13, 0.032, 0.25), corSola, { flat: true });
      sola.position.set(0, -fh + 0.016, 0.04);
      g.add(sola);
      const perfil: Perfil = [
        { y: -0.13, r: 0 },
        { y: -0.11, r: 0.045 },
        { y: -0.04, r: 0.062 },
        { y: 0.06, r: 0.064 },
        { y: 0.11, r: 0.05 },
        { y: 0.12, r: 0 },
      ];
      const up = K.mesh(tornoExato(perfil, 6, 0.5 / 6), cor, { flat: true });
      up.rotation.x = Math.PI / 2;
      up.scale.set(1, 1, 0.82);
      up.position.set(0, -fh + 0.06, 0.035);
      g.add(up);
      continue;
    }
    // sapato de bola: feijão (toco largo), pelúcia (pata de feltro), elástico (sapatão de bico redondo)
    const k = fam === 'elastico' ? 1.32 : fam === 'feijao' ? 1.2 : 1.12;
    const map =
      fam === 'pelucia'
        ? pinta(256, 128, (u, v) => {
            let c = feltro(hexRGB(cor), u, v, 160, 80);
            if (ponto(Math.abs(v - 0.3), 0.012, u, 0.02)) c = mixRGB(c, [255, 255, 255], 0.45);
            return c;
          }, 1)
        : null;
    const sola = K.caixa(0.13 * k, 0.034, 0.24 * k, 0.016, corSola);
    sola.position.set(0, -fh + 0.017, 0.04 * k);
    g.add(sola);
    const up = K.mesh(new THREE.SphereGeometry(1, 32, 20), map ? '#ffffff' : cor, { map });
    up.scale.set(0.066 * k, 0.06 * k, 0.118 * k);
    up.position.set(0, -fh + 0.03 + 0.04 * k, 0.04 * k);
    g.add(up);
    if (fam === 'elastico') {
      // a boca do sapato (a mangueira entra nela)
      const boca = K.toro(0.04, 0.012, shade(cor, -0.1));
      boca.rotation.x = Math.PI / 2;
      boca.position.set(0, -fh + 0.04 + 0.07 * k, -0.01);
      g.add(boca);
    }
  }
}

// ---------------------------------------------------------------- relógio

function relogio(C: Ctx) {
  const { K, M, L, rig } = C;
  if (L.pulso !== 'relogio') return;
  const el = rig.elL;
  const y = -M.LF + 0.05;
  const rf = RAIO_BRACO.get(C);
  const r = (rf ? rf(M.LU + M.LF - 0.05) : M.rW) + 0.004;
  if (C.fam === 'elastico') return; // a mangueira não é presa ao antebraço (curva): sem relógio
  const pul = K.toro(r + 0.004, 0.011, '#2b3050', { ol: false });
  pul.rotation.x = Math.PI / 2;
  pul.position.y = y;
  el.add(pul);
  const vis = K.mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, C.fam === 'facetado' ? 6 : 24), '#ffc83d', { metal: true, flat: C.fam === 'facetado' });
  vis.rotation.z = Math.PI / 2;
  vis.position.set(r + 0.01, y, 0);
  el.add(vis);
}
