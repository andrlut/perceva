// Boneco 3D PROVISÓRIO (2026-11-17) — um boneco de cápsulas que cumpre o MESMO contrato do motor de
// verdade (src/boneco3d/motor.ts, escrito em paralelo), só pra a ponte do vídeo (./estilo3d.tsx) ter
// em que rodar enquanto o motor não chega. Troca pro motor real: UMA linha em ./motorAtivo.ts.
//
// Convenções do rig (as da demo b3d.html, obrigatórias pro motor real também):
//   Y pra cima; o boneco olha pra +Z; L = +X (o lado esquerdo DELE); membros pendem ao longo de −Y;
//   Euler 'XYZ' em radianos; junta com rotação (0,0,0) = membro pendurado, pé apontando +Z (sem
//   rotação de repouso embutida no grupo — a ponte calcula os quadros das juntas assumindo isso).
//   rotation.x NEGATIVO no ombro/quadril = membro pra FRENTE (+Z); rotation.z positivo no shL = abre o
//   braço esquerdo pra fora; joelho x positivo = canela pra trás; cotovelo x negativo = antebraço pra frente.
// Juntas: as da demo (hips, spine, neck, shL/R, elL/R, hipL/R, knL/R, ftL/R) + head, wrL, wrR.
// Marcadores que a ponte lê (o motor real deveria expor os mesmos): rig.cranio (a malha do crânio, sem
// cabelo), rig.boca (Object3D na boca, filho da cabeça), rig.maoL/maoR (a malha da mão).
//
// Nada aqui guarda estado entre quadros: posa() é função da pose e do t (o piscar sai do t).
import * as THREE from 'three';
import { PESSOAS } from '../../boneco/elenco';

const TAU = Math.PI * 2;
const V3 = THREE.Vector3;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const liso = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

// ------------------------------------------------------------------ contrato: tipos

/**
 * O corpo. Multiplicadores (1 = médio) ou 0..1 onde dito. Busto e quadril combinam com qualquer corpo.
 */
export type CorpoParams = {
  /** multiplicador do comprimento de pernas e tronco (a cabeça não muda): 0,92..1,08 */
  altura: number;
  /** multiplicador da largura dos ombros (e da distância entre eles) */
  ombro: number;
  /** multiplicador do tórax (largura e fundura do peito) */
  peito: number;
  /** 0..1: volume do busto (a frente do peito) */
  busto: number;
  /** multiplicador da cintura (largura e fundura do meio do tronco) */
  cintura: number;
  /** multiplicador do quadril (bacia e distância entre as coxas) */
  quadril: number;
  /** 0..1: barriga (a frente baixa do tronco) */
  barriga: number;
  /** multiplicador da grossura dos braços */
  braco: number;
  /** multiplicador da grossura das pernas */
  perna: number;
  /** 0..1: músculo (ombro, bíceps, panturrilha e peitoral mais cheios) — o corpo FORTE que se libera */
  musculo: number;
};

export const CORPOS: Record<'esguio' | 'medio' | 'largo' | 'forte', CorpoParams> = {
  esguio: { altura: 1, ombro: 0.92, peito: 0.9, busto: 0, cintura: 0.88, quadril: 0.94, barriga: 0, braco: 0.86, perna: 0.88, musculo: 0 },
  medio: { altura: 1, ombro: 1, peito: 1, busto: 0, cintura: 1, quadril: 1, barriga: 0, braco: 1, perna: 1, musculo: 0.15 },
  largo: { altura: 1, ombro: 1.08, peito: 1.18, busto: 0, cintura: 1.24, quadril: 1.16, barriga: 0.7, braco: 1.18, perna: 1.16, musculo: 0 },
  forte: { altura: 1.02, ombro: 1.2, peito: 1.14, busto: 0, cintura: 1.0, quadril: 1.02, barriga: 0, braco: 1.3, perna: 1.18, musculo: 1 },
};

export type Prop = 'garrafa' | 'halter' | 'copo' | 'coqueteleira' | 'suco' | 'livro' | 'xicara' | 'maleta' | 'planta' | 'nada';

export type Look = {
  corpo: CorpoParams;
  pele: string;
  olhos: string;
  cabelo: string;
  corCabelo: string;
  expr: string;
  cima: string;
  corCima: string;
  baixo: string;
  corBaixo: string;
  pes: string;
  cabeca: string;
  oculos: string;
  brinco: string;
  colar: string;
  costas: string;
  pulso: string;
  maoD?: Prop;
  maoE?: Prop;
};

export type Pose3D = { [junta: string]: [number, number, number] } & { rootX: number; rootY: number; rootRy: number; sq: number; br: number; ex?: string | null };

export const JUNTAS: readonly string[] = ['hips', 'spine', 'neck', 'head', 'shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'hipL', 'hipR', 'knL', 'knR', 'ftL', 'ftR'];

export type Boneco = { root: THREE.Group; rig: Record<string, THREE.Object3D>; alturaDePe: number; look: Look; dispose(): void };

// ------------------------------------------------------------------ medidas do corpo médio (unidades ~ metro)

const M = {
  /** sola → tornozelo (a junta ft) */
  pe: 0.095,
  canela: 0.29,
  coxa: 0.3,
  /** grupo hips → juntas do quadril */
  quadrilDesce: 0.035,
  quadrilX: 0.1,
  /** hips → spine */
  spine: 0.02,
  /** spine → ombro */
  ombroY: 0.44,
  ombroX: 0.205,
  /** spine → base do pescoço (junta neck) */
  pescoco: 0.5,
  /** neck → centro da cabeça (junta head) */
  cabeca: 0.33,
  cab: [0.32, 0.3, 0.3] as [number, number, number],
  braco: 0.25,
  ante: 0.22,
  /** punho → centro da mão */
  mao: 0.055,
  maoR: 0.066,
};

// ------------------------------------------------------------------ material e geometria

const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([88, 168, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();
const TINTA = '#1B1530';
const CONTORNO = 0.0105;

const corDe = (c: string, fallback: string) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : (NOMES[c] ?? fallback));
const NOMES: Record<string, string> = {
  saude: '#FF6B7A', corpo: '#FF8A3D', mente: '#B07BFF', riqueza: '#FFC83D', prosperidade: '#FFC83D', vinculos: '#4DD0FF', oficio: '#2EC4B6',
  branco: '#F4F5FF', marinho: '#283272', grafite: '#2B3050', violeta: '#7B5CFF', preto: '#1D1310', castanho: '#5A3826', loiro: '#D9B26A',
};
const tom = (hex: string, dl: number) => {
  const c = new THREE.Color(hex);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  c.setHSL(h.h, h.s, clamp(h.l + dl, 0, 1));
  return `#${c.getHexString()}`;
};

type MOpts = { lados?: boolean; plano?: boolean; contorno?: boolean };
class Kit {
  mats = new Map<string, THREE.Material>();
  geos = new Set<THREE.BufferGeometry>();
  tinta: THREE.MeshBasicMaterial | null = null;
  mat(hex: string, o: MOpts = {}) {
    const k = `${hex}|${o.lados ? 1 : 0}|${o.plano ? 1 : 0}`;
    let m = this.mats.get(k);
    if (!m) {
      const base = { color: new THREE.Color(hex), side: o.lados ? THREE.DoubleSide : THREE.FrontSide };
      m = o.plano ? new THREE.MeshBasicMaterial(base) : new THREE.MeshToonMaterial({ ...base, gradientMap: GRAD });
      this.mats.set(k, m);
    }
    return m;
  }
  mesh(g: THREE.BufferGeometry, hex: string, o: MOpts = {}) {
    this.geos.add(g);
    const m = new THREE.Mesh(g, this.mat(hex, o));
    m.userData.ol = o.contorno ?? !o.plano;
    return m;
  }
  esfera(rx: number, ry: number, rz: number, hex: string, o?: MOpts) {
    const m = this.mesh(new THREE.SphereGeometry(1, 24, 16), hex, o);
    m.scale.set(rx, ry, rz);
    return m;
  }
  /** cápsula entre y = 0 e y = −len (os centros das calotas nas juntas) */
  capsula(r: number, len: number, hex: string, o?: MOpts) {
    const m = this.mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 16), hex, o);
    m.position.y = -len / 2;
    return m;
  }
  cilindro(rt: number, rb: number, h: number, hex: string, o?: MOpts) {
    return this.mesh(new THREE.CylinderGeometry(rt, rb, h, 20), hex, o);
  }
  toro(R: number, t: number, hex: string, arco = TAU, o?: MOpts) {
    return this.mesh(new THREE.TorusGeometry(R, t, 8, 24, arco), hex, o);
  }
  caixa(w: number, h: number, d: number, hex: string, o?: MOpts) {
    return this.mesh(new THREE.BoxGeometry(w, h, d), hex, o);
  }
  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.tinta?.dispose();
  }
}

const grupo = (pai: THREE.Object3D, x = 0, y = 0, z = 0, nome?: string) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (nome) g.name = nome;
  pai.add(g);
  return g;
};
const em = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T => {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
};

/** casca invertida (o contorno de tinta), filha de cada malha marcada */
function contornos(raiz: THREE.Object3D, K: Kit) {
  K.tinta ??= new THREE.MeshBasicMaterial({ color: TINTA, side: THREE.BackSide });
  raiz.updateMatrixWorld(true);
  const lista: THREE.Mesh[] = [];
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.userData.ol && !m.userData.temContorno) lista.push(m);
  });
  const ws = new V3();
  for (const m of lista) {
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox!;
    m.getWorldScale(ws);
    const hx = Math.max(0.012, ((bb.max.x - bb.min.x) / 2) * Math.abs(ws.x));
    const hy = Math.max(0.012, ((bb.max.y - bb.min.y) / 2) * Math.abs(ws.y));
    const hz = Math.max(0.012, ((bb.max.z - bb.min.z) / 2) * Math.abs(ws.z));
    const ol = new THREE.Mesh(g, K.tinta);
    ol.scale.set(1 + CONTORNO / hx, 1 + CONTORNO / hy, 1 + CONTORNO / hz);
    ol.userData.outline = true;
    m.userData.temContorno = true;
    m.add(ol);
  }
}

// ------------------------------------------------------------------ montagem

type Rosto = { olhos: THREE.Object3D[]; feliz: THREE.Object3D[]; sobr: THREE.Object3D[]; boca: Record<string, THREE.Object3D> };
type Interno = { K: Kit; rosto: Rosto; torso: THREE.Mesh; hipsY: number; neckY: number; ombroY: number; seed: number; maos: Record<'D' | 'E', { g: THREE.Group; atual: Prop; cache: Map<Prop, THREE.Object3D> }> };
const INTERNO = new WeakMap<Boneco, Interno>();

const MANGA: Record<string, 'nenhuma' | 'curta' | 'longa'> = { regata: 'nenhuma', top: 'nenhuma', camiseta: 'curta', blusa: 'curta', vestido: 'curta', 'manga-longa': 'longa', moletom: 'longa', camisa: 'longa', jaqueta: 'longa', blazer: 'longa', pijama: 'longa' };

export function criaBoneco(look: Look): Boneco {
  const K = new Kit();
  const c = look.corpo;
  const alt = c.altura;
  const pele = corDe(look.pele, '#C98C63');
  const peleS = tom(pele, -0.07);
  const cabelo = corDe(look.corCabelo, '#3B2416');
  const cima = corDe(look.corCima, '#7B5CFF');
  const baixo = corDe(look.corBaixo, '#283272');
  const iris = corDe(look.olhos, '#3B2416');
  const rig: Record<string, THREE.Object3D> = {};
  const root = new THREE.Group();
  root.name = 'boneco';
  rig.root = root;

  const canela = M.canela * alt;
  const coxa = M.coxa * alt;
  const hipsY = M.pe + canela + coxa + M.quadrilDesce;
  const hips = grupo(root, 0, hipsY, 0, 'hips');
  rig.hips = hips;
  const spine = grupo(hips, 0, M.spine, 0, 'spine');
  rig.spine = spine;
  const ombroY = M.ombroY * alt;
  const neckY = M.pescoco * alt;

  // tronco: perfil de torno deformado pelo corpo (ombro, peito, cintura, barriga, busto)
  const T = neckY;
  const perfil = [
    [0.0, -0.07], [0.15, -0.06], [0.172, 0.0], [0.176, 0.1], [0.186, 0.22], [0.196, 0.32], [0.19, 0.4], [0.15, 0.465], [0.085, 0.5], [0.0, 0.515],
  ].map(([r, y]) => new THREE.Vector2(r, y * (T / 0.5)));
  const tg = new THREE.LatheGeometry(perfil, 28);
  const pos = tg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) / (T / 0.5);
    const z = pos.getZ(i);
    const topo = liso(0.16, 0.42, y);
    const sx = lerp(lerp(c.quadril * 0.98, c.cintura, liso(-0.05, 0.12, y)), c.ombro * (0.94 + 0.08 * c.musculo), topo) * (1 + 0.04 * c.peito * topo);
    let sz = 0.74 * lerp(c.cintura, c.peito, topo);
    let zz = z * sz;
    if (z > 0) {
      // barriga baixa na frente, busto alto na frente (só onde a frente olha pra fora)
      zz += c.barriga * 0.075 * Math.exp(-(((y - 0.13) / 0.11) ** 2)) * (z / 0.18);
      zz += c.busto * 0.06 * Math.exp(-(((y - 0.33) / 0.07) ** 2)) * Math.exp(-(((Math.abs(x) - 0.085) / 0.07) ** 2));
      zz += c.musculo * 0.025 * Math.exp(-(((y - 0.36) / 0.08) ** 2));
    }
    void sz;
    pos.setXYZ(i, x * sx, pos.getY(i), zz);
  }
  tg.computeVertexNormals();
  const torso = K.mesh(tg, cima);
  torso.name = 'torso';
  spine.add(torso);
  rig.torso = torso;
  // bacia (a peça de baixo)
  const saia = look.baixo === 'saia';
  hips.add(em(K.esfera(0.168 * c.quadril, 0.12, 0.13 * c.cintura, baixo), 0, -0.015, 0));
  if (saia) {
    const sk = em(K.cilindro(0.17 * c.quadril, 0.25 * c.quadril, 0.22, baixo), 0, -0.13, 0);
    sk.scale.z = 0.86;
    hips.add(sk);
  }
  if (look.cima === 'moletom') {
    spine.add(em(K.esfera(0.13 * c.cintura, 0.06, 0.025, tom(cima, -0.06)), 0, 0.14 * alt, 0.14 * c.cintura));
    spine.add(em(K.toro(0.12, 0.05, cima), 0, T - 0.02, -0.06, 1.25, 0, 0));
  }

  // pescoço e cabeça
  const neck = grupo(spine, 0, neckY, 0, 'neck');
  rig.neck = neck;
  neck.add(em(K.cilindro(0.058, 0.066, 0.13, pele), 0, 0.02, 0));
  const head = grupo(neck, 0, M.cabeca, 0, 'head');
  rig.head = head;
  const [RX, RY, RZ] = M.cab;
  const cranio = K.esfera(RX, RY, RZ, pele);
  cranio.name = 'cranio';
  head.add(cranio);
  rig.cranio = cranio;
  const naPele = (x: number, y: number, fora = 0) => {
    const zz = RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2));
    const n = new V3(x / (RX * RX), y / (RY * RY), zz / (RZ * RZ)).normalize();
    return { p: new V3(x, y, zz).addScaledVector(n, fora), q: new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), n) };
  };
  const cola = (o: THREE.Object3D, x: number, y: number, fora = 0) => {
    const { p, q } = naPele(x, y, fora);
    o.position.copy(p);
    o.quaternion.copy(q);
    head.add(o);
    return o;
  };
  for (const s of [-1, 1]) head.add(em(K.esfera(0.05, 0.072, 0.045, pele), s * RX * 0.97, -0.03, -0.01));
  cola(K.esfera(0.026, 0.02, 0.02, peleS, { contorno: false }), 0, -0.085);
  const rosto: Rosto = { olhos: [], feliz: [], sobr: [], boca: {} };
  for (const s of [-1, 1]) {
    const o = cola(new THREE.Group(), s * 0.112, -0.012, -0.004);
    o.add(K.esfera(0.046, 0.062, 0.02, iris, { contorno: false }));
    o.add(em(K.esfera(0.026, 0.036, 0.012, '#0D0A12', { contorno: false }), 0, -0.006, 0.012));
    o.add(em(K.esfera(0.015, 0.015, 0.01, '#FFFFFF', { plano: true }), -0.016 * s, 0.02, 0.02));
    rosto.olhos.push(o);
    const f = cola(new THREE.Group(), s * 0.112, -0.004, 0);
    f.add(K.toro(0.04, 0.011, TINTA, Math.PI, { contorno: false }));
    rosto.feliz.push(f);
    const b = cola(new THREE.Group(), s * 0.112, 0.083, 0.004);
    const bm = K.capsula(0.011, 0.045, tom(cabelo, -0.05), { contorno: false });
    bm.position.set(0, 0, 0);
    bm.rotation.z = Math.PI / 2;
    b.add(bm);
    b.userData.s = s;
    b.userData.y = b.position.y;
    rosto.sobr.push(b);
    cola(K.esfera(0.045, 0.03, 0.01, '#FF7B93', { plano: true }), s * 0.19, -0.1, 0.003);
  }
  const bocaY = -0.162;
  const bocaG = cola(new THREE.Group(), 0, bocaY, -0.002);
  rig.boca = bocaG;
  const sorriso = K.toro(0.038, 0.01, '#5A2030', Math.PI, { contorno: false });
  sorriso.rotation.z = Math.PI;
  bocaG.add(sorriso);
  rosto.boca.sorriso = sorriso;
  const aberta = new THREE.Group();
  aberta.add(em(K.mesh(new THREE.CircleGeometry(0.055, 18, Math.PI, Math.PI), '#6E1F33', { contorno: false }), 0, 0.018, 0.004));
  aberta.add(em(K.mesh(new THREE.CircleGeometry(0.03, 12, Math.PI, Math.PI), '#FF8A9A', { contorno: false }), 0, -0.01, 0.006));
  bocaG.add(aberta);
  rosto.boca.feliz = aberta;
  const reta = K.capsula(0.009, 0.04, '#5A2030', { contorno: false });
  reta.position.set(0, 0, 0);
  reta.rotation.z = Math.PI / 2;
  bocaG.add(reta);
  rosto.boca.serio = reta;
  const oo = K.toro(0.02, 0.009, '#5A2030', TAU, { contorno: false });
  bocaG.add(oo);
  rosto.boca.surpreso = oo;

  // cabelo
  const chapeu = look.cabeca === 'bone' || look.cabeca === 'gorro';
  const tampa = (k = 1) => {
    const g = new THREE.SphereGeometry(1, 28, 16, 0, TAU, 0, Math.PI * 0.56);
    const m = K.mesh(g, cabelo, { lados: true });
    m.scale.set((RX + 0.026) * k, (RY + 0.034) * k, (RZ + 0.028) * k);
    m.rotation.x = -0.5;
    m.position.y = 0.01;
    return m;
  };
  const cab = look.cabelo;
  if (cab !== 'calvo' && !chapeu) head.add(tampa(cab === 'black' || cab === 'cacheado' ? 1.08 : 1));
  if (cab === 'calvo') head.add(em(K.toro(RX * 0.92, 0.035, cabelo, Math.PI * 1.3), 0, -0.02, -0.03, Math.PI / 2, 0, -0.65 * Math.PI));
  if (cab === 'trancas') {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.62 + (i / 6) * 0.76);
      const tr = K.capsula(0.03, 0.34, cabelo);
      const g = em(new THREE.Group(), Math.sin(a) * (RX + 0.0), -0.02, Math.cos(a) * (RZ + 0.0), Math.cos(a) * -0.12, 0, Math.sin(a) * 0.1);
      g.add(tr);
      g.add(em(K.esfera(0.034, 0.03, 0.034, corDe(look.corCima, '#2EC4B6')), 0, -0.36, 0));
      head.add(g);
    }
  }
  if (cab === 'coque') head.add(em(K.esfera(0.13, 0.11, 0.13, cabelo), 0, RY + 0.02, -0.08));
  if (cab === 'rabo') head.add(em(K.capsula(0.06, 0.26, cabelo), 0, 0.05, -RZ - 0.02, 0.35, 0, 0));
  if (cab === 'chanel' || cab === 'longo') {
    const lado = K.esfera(RX + 0.05, cab === 'longo' ? 0.42 : 0.28, RZ + 0.04, cabelo);
    head.add(em(lado, 0, cab === 'longo' ? -0.12 : -0.04, -0.06));
  }
  if (cab === 'black' || cab === 'cacheado') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      head.add(em(K.esfera(0.1, 0.1, 0.1, cabelo), Math.sin(a) * 0.3, 0.14 + Math.cos(a * 2) * 0.03, Math.cos(a) * 0.24 - 0.06));
    }
  }
  if (chapeu) {
    head.add(em(K.esfera(RX + 0.04, RY * 0.72, RZ + 0.04, cima), 0, 0.09, -0.01));
    head.add(em(K.cilindro(0.17, 0.19, 0.022, tom(cima, -0.08)), 0, 0.1, RZ * 0.85, 0.25, 0, 0));
    if (cab === 'trancas' || cab === 'rabo' || cab === 'longo') head.add(em(K.esfera(RX * 0.8, 0.12, 0.1, cabelo), 0, -0.05, -RZ * 0.8));
  }
  if (look.cabeca === 'faixa') head.add(em(K.toro(RX + 0.012, 0.024, '#F4F5FF'), 0, 0.14, 0, Math.PI / 2 - 0.35, 0, 0));
  if (look.cabeca === 'fone') {
    head.add(em(K.toro(RX + 0.03, 0.018, '#2B3050', Math.PI), 0, 0.02, 0));
    for (const s of [-1, 1]) head.add(em(K.cilindro(0.06, 0.06, 0.05, '#2B3050'), s * (RX + 0.02), -0.03, 0, 0, 0, Math.PI / 2));
  }
  if (look.brinco && look.brinco !== 'nada')
    for (const s of [-1, 1]) {
      const r = K.toro(0.03, 0.007, '#FFC83D', TAU, { contorno: false });
      r.position.set(s * RX * 0.98, -0.12, -0.01);
      r.rotation.y = Math.PI / 2;
      head.add(r);
    }
  if (look.oculos && look.oculos !== 'nada') {
    for (const s of [-1, 1]) {
      const f = cola(new THREE.Group(), s * 0.112, -0.012, 0.03);
      f.add(K.toro(0.065, 0.011, '#231C33', TAU, { contorno: false }));
    }
    cola(K.capsula(0.008, 0.06, '#231C33', { contorno: false }), 0, -0.01, 0.04).rotation.z = Math.PI / 2;
  }

  // braços
  const manga = MANGA[look.cima] ?? 'curta';
  const maos = {} as Interno['maos'];
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    const sh = grupo(spine, s * M.ombroX * c.ombro, ombroY, 0, `sh${L}`);
    rig[`sh${L}`] = sh;
    const ra = 0.054 * c.braco * (1 + 0.18 * c.musculo);
    const rf = 0.046 * c.braco * (1 + 0.08 * c.musculo);
    sh.add(K.esfera(ra * 1.25, ra * 1.25, ra * 1.25, manga === 'nenhuma' ? pele : cima));
    sh.add(K.capsula(ra + (manga === 'longa' ? 0.006 : 0), M.braco, manga === 'longa' ? cima : pele));
    if (manga === 'curta') sh.add(em(K.capsula(ra + 0.014, 0.07, cima), 0, -0.035, 0));
    if (c.musculo > 0.3 && manga !== 'longa') sh.add(em(K.esfera(ra * 1.15, ra * 1.5, ra * 1.15, pele), 0, -0.14, 0.012));
    const el = grupo(sh, 0, -M.braco, 0, `el${L}`);
    rig[`el${L}`] = el;
    el.add(K.capsula(rf + (manga === 'longa' ? 0.006 : 0), M.ante, manga === 'longa' ? cima : pele));
    if (manga === 'longa') el.add(em(K.cilindro(rf + 0.014, rf + 0.014, 0.035, tom(cima, -0.08)), 0, -M.ante + 0.03, 0));
    const wr = grupo(el, 0, -M.ante, 0, `wr${L}`);
    rig[`wr${L}`] = wr;
    const mao = em(K.esfera(M.maoR, M.maoR * 1.08, M.maoR * 0.9, pele), 0, -M.mao, 0);
    mao.name = 'mao';
    wr.add(mao);
    rig[`mao${L}`] = mao;
    // polegar: um gomo na frente-dentro da mão (a mão não é uma bola só)
    wr.add(em(K.esfera(0.026, 0.034, 0.026, pele), -s * 0.04, -0.035, 0.04, 0, 0, s * 0.4));
    const peca = grupo(wr, 0, -M.mao, 0, `peca${L}`);
    peca.userData.peca = true;
    maos[s > 0 ? 'E' : 'D'] = { g: peca, atual: 'nada', cache: new Map() };
    if (s > 0 && look.pulso === 'relogio') {
      const r = K.toro(rf + 0.008, 0.014, '#2B3050', TAU);
      r.rotation.x = Math.PI / 2;
      r.position.y = -M.ante + 0.04;
      el.add(r);
      el.add(em(K.cilindro(0.022, 0.022, 0.012, '#FFC83D', { contorno: false }), 0, -M.ante + 0.04, rf + 0.014, Math.PI / 2, 0, 0));
    }
  }

  // pernas
  const comprida = ['calca', 'jeans', 'legging', 'moletom', 'pijama'].includes(look.baixo);
  const curta = look.baixo === 'short' || look.baixo === 'bermuda';
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    const hp = grupo(hips, s * M.quadrilX * c.quadril, -M.quadrilDesce, 0, `hip${L}`);
    rig[`hip${L}`] = hp;
    const rt = 0.07 * c.perna * (1 + 0.1 * c.musculo);
    const rc = 0.058 * c.perna * (1 + 0.06 * c.musculo);
    hp.add(K.capsula(rt + (comprida ? 0.005 : 0), coxa, saia ? pele : comprida || curta ? baixo : pele));
    if (curta) hp.add(em(K.capsula(rt + 0.016, coxa * 0.42, baixo), 0, 0, 0));
    const kn = grupo(hp, 0, -coxa, 0, `kn${L}`);
    rig[`kn${L}`] = kn;
    kn.add(K.capsula(rc + (comprida ? 0.005 : 0), canela, comprida ? baixo : pele));
    if (c.musculo > 0.3) kn.add(em(K.esfera(rc * 1.2, rc * 1.9, rc * 1.25, comprida ? baixo : pele), 0, -0.09, -0.012));
    const ft = grupo(kn, 0, -canela, 0, `ft${L}`);
    rig[`ft${L}`] = ft;
    const pes = look.pes;
    const sapato = pes === 'sapato' ? '#2B3050' : pes === 'bota' ? '#6B4A2B' : pes === 'chinelo' ? pele : '#F4F5FF';
    ft.add(em(K.esfera(0.07, 0.052, 0.118, sapato), 0, -0.043, 0.032));
    const sola = pes === 'tenis' ? corDe(look.corCima, '#B9BDD8') : pes === 'chinelo' ? '#FF8A3D' : tom(sapato, -0.18);
    ft.add(em(K.esfera(0.073, 0.018, 0.121, sola), 0, -0.077, 0.032));
  }

  contornos(root, K);
  posaInterna(root, rig, hipsY);
  const alturaDePe = new THREE.Box3().setFromObject(root).max.y;
  const seed = [...look.pele, ...look.cabelo, ...look.corCima].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7) / 9973;
  const b: Boneco = {
    root,
    rig,
    alturaDePe,
    look,
    dispose: () => {
      for (const lado of ['D', 'E'] as const) maos[lado].cache.forEach((o) => o.traverse((x) => (x as THREE.Mesh).geometry?.dispose()));
      K.dispose();
    },
  };
  INTERNO.set(b, { K, rosto, torso, hipsY, neckY, ombroY, seed, maos });
  if (look.maoD) segura(b, 'D', look.maoD);
  if (look.maoE) segura(b, 'E', look.maoE);
  return b;
}

function posaInterna(root: THREE.Group, rig: Record<string, THREE.Object3D>, hipsY: number) {
  for (const j of JUNTAS) rig[j]?.rotation.set(0, 0, 0);
  rig.hips.position.y = hipsY;
  root.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ o que a mão segura (de brinquedo)

/**
 * Peças proporcionais à MÃO (raio ~0,066), gordinhas e de tampa grande. O grupo `peca` fica no
 * centro da mão; a peça senta na FRENTE da palma (+Z) com o eixo dela em +Y — a ponte deixa o punho
 * de pé quando a mão segura, então copo e garrafa ficam em pé (nada de pistola).
 */
function fazPeca(K: Kit, p: Prop): THREE.Object3D {
  const g = new THREE.Group();
  const z = M.maoR * 0.95;
  if (p === 'copo' || p === 'suco') {
    g.add(em(K.cilindro(0.064, 0.054, 0.15, '#DCEBFF'), 0, 0.03, z));
    g.add(em(K.cilindro(0.058, 0.058, 0.006, p === 'suco' ? '#FF9A3D' : '#4DD0FF', { contorno: false }), 0, 0.085, z));
  }
  if (p === 'coqueteleira') {
    g.add(em(K.cilindro(0.068, 0.06, 0.17, '#F4F5FF'), 0, 0.02, z));
    g.add(em(K.cilindro(0.074, 0.074, 0.045, '#FF8A3D'), 0, 0.12, z));
    g.add(em(K.esfera(0.074, 0.045, 0.074, '#FF8A3D'), 0, 0.142, z));
    g.add(em(K.cilindro(0.016, 0.02, 0.04, '#2B3050'), 0, 0.19, z));
  }
  if (p === 'garrafa') {
    g.add(em(K.cilindro(0.06, 0.06, 0.18, '#4DD0FF'), 0, 0.04, z));
    g.add(em(K.cilindro(0.045, 0.045, 0.05, '#F4F5FF'), 0, 0.155, z));
  }
  if (p === 'halter') {
    // a barra no Z da mão (pegada martelo, como a demo): pendurado = barra pra frente; antebraço
    // pra frente = barra em pé
    g.add(em(K.cilindro(0.017, 0.017, 0.27, '#C7C9D6'), 0, 0, 0, Math.PI / 2, 0, 0));
    for (const s of [-1, 1]) {
      g.add(em(K.cilindro(0.075, 0.075, 0.055, '#3A3D52'), 0, 0, s * 0.1, Math.PI / 2, 0, 0));
      g.add(em(K.cilindro(0.055, 0.055, 0.03, '#4B5070'), 0, 0, s * 0.142, Math.PI / 2, 0, 0));
    }
  }
  if (p === 'xicara') {
    g.add(em(K.cilindro(0.06, 0.05, 0.09, '#F4F5FF'), 0, 0.02, z));
    g.add(em(K.toro(0.03, 0.011, '#F4F5FF'), 0.07, 0.02, z));
  }
  if (p === 'livro') g.add(em(K.caixa(0.17, 0.22, 0.06, '#7B5CFF'), 0, 0.02, z, 0.1, -0.3, 0.1));
  if (p === 'maleta') {
    g.add(em(K.caixa(0.26, 0.18, 0.08, '#8A5A2C'), 0, -0.15, 0));
    g.add(em(K.toro(0.045, 0.013, '#5A3A1C', Math.PI), 0, -0.06, 0));
  }
  if (p === 'planta') {
    g.add(em(K.cilindro(0.065, 0.05, 0.09, '#D0704A'), 0, 0.02, z));
    for (let i = 0; i < 3; i++) g.add(em(K.esfera(0.035, 0.075, 0.02, '#3DD68C'), Math.cos((i / 3) * TAU) * 0.03, 0.12, z + Math.sin((i / 3) * TAU) * 0.03, 0, (i / 3) * TAU, 0.4));
  }
  return g;
}

/** Troca a peça da mão (D = a direita DELE, rig R; E = a esquerda, rig L) sem refazer o boneco. Barato. */
export function segura(b: Boneco, lado: 'D' | 'E', prop: Prop): void {
  const I = INTERNO.get(b);
  if (!I) return;
  const m = I.maos[lado];
  if (m.atual === prop) return;
  m.g.clear();
  m.atual = prop;
  if (prop === 'nada') return;
  let o = m.cache.get(prop);
  if (!o) {
    o = fazPeca(I.K, prop);
    m.g.add(o);
    contornos(o, I.K);
    m.cache.set(prop, o);
  } else m.g.add(o);
}

// ------------------------------------------------------------------ pose

/** A pose de repouso (as juntas da demo, mais head/wrL/wrR). */
export function poseRepouso(): Pose3D {
  const p: Record<string, unknown> = {};
  for (const j of JUNTAS) p[j] = [0, 0, 0];
  p.shL = [0, 0, 0.1];
  p.shR = [0, 0, -0.1];
  p.elL = [-0.1, 0, 0];
  p.elR = [-0.1, 0, 0];
  Object.assign(p, { rootX: 0, rootY: 0, rootRy: 0, sq: 1, br: 1, ex: null });
  return p as unknown as Pose3D;
}

const legDrop = (h: number, k: number, coxa: number, canela: number) => coxa * (1 - Math.cos(h)) + canela * (1 - Math.cos(h + k));

const EXPR: Record<string, string> = { sorriso: 'sorriso', ok: 'sorriso', feliz: 'feliz', serio: 'serio', focado: 'serio', cansado: 'serio', surpreso: 'surpreso', surpresa: 'surpreso' };

/** Aplica a pose (idempotente e barata), a expressão (p.ex ou a do look) e o piscar pelo t (segundos). */
export function posa(b: Boneco, p: Pose3D, t = 0): void {
  const I = INTERNO.get(b);
  if (!I) return;
  const r = b.rig;
  const q = p as unknown as Record<string, unknown>;
  for (const j of JUNTAS) {
    const v = q[j] as [number, number, number] | undefined;
    r[j]?.rotation.set(v?.[0] ?? 0, v?.[1] ?? 0, v?.[2] ?? 0, 'XYZ');
  }
  const c = b.look.corpo;
  const coxa = M.coxa * c.altura;
  const canela = M.canela * c.altura;
  const hL = (q.hipL as number[] | undefined) ?? [0, 0, 0];
  const hR = (q.hipR as number[] | undefined) ?? [0, 0, 0];
  const kL = (q.knL as number[] | undefined) ?? [0, 0, 0];
  const kR = (q.knR as number[] | undefined) ?? [0, 0, 0];
  const drop = Math.min(legDrop(hL[0], kL[0], coxa, canela), legDrop(hR[0], kR[0], coxa, canela));
  r.hips.position.y = I.hipsY - drop;
  r.root.position.set((q.rootX as number) ?? 0, (q.rootY as number) ?? 0, 0);
  r.root.rotation.set(0, (q.rootRy as number) ?? 0, 0);
  const s = (q.sq as number) ?? 1;
  const si = 1 / Math.sqrt(Math.max(0.3, s));
  r.root.scale.set(si, s, si);
  const br = (q.br as number) ?? 1;
  I.torso.scale.set(1 + (br - 1) * 0.5, br, 1 + (br - 1) * 0.8);
  // expressão e piscar (determinístico pelo t)
  const e = EXPR[(q.ex as string | null | undefined) ?? b.look.expr] ?? 'sorriso';
  const fase = (t / 3.3 + I.seed) % 1;
  const pisca = fase < 0.04;
  const feliz = e === 'feliz';
  I.rosto.olhos.forEach((o) => {
    o.visible = !feliz;
    o.scale.set(e === 'surpreso' ? 1.08 : 1, pisca ? 0.12 : e === 'surpreso' ? 1.12 : 1, 1);
  });
  I.rosto.feliz.forEach((o) => (o.visible = feliz));
  for (const k in I.rosto.boca) I.rosto.boca[k].visible = k === e;
  I.rosto.sobr.forEach((o) => {
    const sd = o.userData.s as number;
    o.rotation.z = e === 'serio' ? sd * -0.25 : e === 'surpreso' ? sd * 0.12 : feliz ? sd * 0.08 : 0;
    o.position.y = (o.userData.y as number) + (e === 'surpreso' ? 0.03 : feliz ? 0.015 : e === 'serio' ? -0.01 : 0);
  });
  r.root.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ animações (puras, t em segundos)

const comPose = (f: (p: Record<string, unknown>) => void): Pose3D => {
  const p = poseRepouso() as unknown as Record<string, unknown>;
  f(p);
  return p as unknown as Pose3D;
};

export const ANIM: Record<'respirar' | 'andar' | 'correr' | 'pular' | 'rosca' | 'beber' | 'acenar' | 'comemorar' | 'dancar', (t: number) => Pose3D> = {
  respirar: (t) =>
    comPose((p) => {
      const b = 0.5 + 0.5 * Math.sin(t * 1.8);
      p.br = 1 + 0.03 * b;
      p.shL = [0, 0, 0.1 + 0.03 * b];
      p.shR = [0, 0, -0.1 - 0.03 * b];
      p.neck = [0.04 * Math.sin(t * 0.6), 0.12 * Math.sin(t * 0.37), 0.05 * Math.sin(t * 0.5)];
    }),
  andar: (t) =>
    comPose((p) => {
      const w = 6.2;
      const s = Math.sin(t * w);
      const c = Math.cos(t * w);
      p.hipL = [-0.42 * s, 0, 0.02];
      p.hipR = [0.42 * s, 0, -0.02];
      p.knL = [0.1 + 0.55 * Math.max(0, c), 0, 0];
      p.knR = [0.1 + 0.55 * Math.max(0, -c), 0, 0];
      p.shL = [0.4 * s, 0, 0.1];
      p.shR = [-0.4 * s, 0, -0.1];
      p.elL = [-0.3, 0, 0];
      p.elR = [-0.3, 0, 0];
      p.rootY = 0.02 * Math.abs(c);
    }),
  correr: (t) =>
    comPose((p) => {
      const w = 10.5;
      const s = Math.sin(t * w);
      const c = Math.cos(t * w);
      p.hipL = [-0.85 * s, 0, 0.05];
      p.hipR = [0.85 * s, 0, -0.05];
      p.knL = [0.25 + 1.15 * Math.max(0, c), 0, 0];
      p.knR = [0.25 + 1.15 * Math.max(0, -c), 0, 0];
      p.ftL = [-0.15, 0, 0];
      p.ftR = [-0.15, 0, 0];
      p.shL = [0.8 * s, 0, 0.2];
      p.shR = [-0.8 * s, 0, -0.2];
      p.elL = [-1.35, 0, 0];
      p.elR = [-1.35, 0, 0];
      p.spine = [0.2, -0.18 * s, 0];
      p.neck = [-0.14, 0.1 * s, 0];
      p.rootY = 0.07 * Math.abs(s);
      p.ex = 'serio';
    }),
  pular: (t) =>
    comPose((p) => {
      const u = (t % 1.45) / 1.45;
      const q = (u - 0.26) / 0.46;
      const ar = q > 0 && q < 1;
      p.rootY = ar ? 0.5 * 4 * q * (1 - q) : 0;
      const ag = ar ? 0 : 1 - Math.abs(u < 0.26 ? u / 0.26 - 1 : (u - 0.72) / 0.28) * 0.6;
      p.hipL = [-0.7 * ag, 0, 0.05];
      p.hipR = [-0.7 * ag, 0, -0.05];
      p.knL = [1.3 * ag, 0, 0];
      p.knR = [1.3 * ag, 0, 0];
      p.ftL = [-0.6 * ag, 0, 0];
      p.ftR = [-0.6 * ag, 0, 0];
      p.shL = ar ? [-0.25, 0, 2.4] : [0.6 * ag, 0, 0.25];
      p.shR = ar ? [-0.25, 0, -2.4] : [0.6 * ag, 0, -0.25];
      p.ex = ar ? 'feliz' : null;
    }),
  rosca: (t) =>
    comPose((p) => {
      const u = 0.5 - 0.5 * Math.cos(t * 3.4);
      p.shR = [0.05, 0, -0.12];
      p.elR = [-0.15 - 2.2 * u, 0, 0];
      p.wrR = [0.2 * u, 0, 0];
      p.ex = u > 0.7 ? 'serio' : null;
    }),
  beber: (t) =>
    comPose((p) => {
      const k = (t % 2) / 2;
      const u = k < 0.25 ? liso(0, 0.25, k) : k < 0.65 ? 1 : 1 - liso(0.65, 0.92, k);
      p.shR = [-0.5 * u, 0, -0.18 + 0.15 * u];
      p.elR = [-0.2 - 1.9 * u, 0, 0];
      p.wrR = [1.2 * u, 0, 0];
      p.neck = [-0.2 * u, 0, 0];
    }),
  acenar: (t) =>
    comPose((p) => {
      const w = Math.sin(t * 9);
      p.shR = [-0.12, 0, -2.45];
      p.elR = [0, 0, -0.55 + 0.42 * w];
      p.neck = [0.05, -0.15, -0.13 + 0.03 * w];
      p.ex = 'sorriso';
    }),
  comemorar: (t) =>
    comPose((p) => {
      const ph = t * 7.2;
      const hop = Math.max(0, Math.sin(ph));
      p.rootY = 0.12 * hop;
      p.sq = 0.95 + 0.09 * hop;
      p.shL = [-0.2, 0, 2.55 + 0.16 * Math.sin(ph)];
      p.shR = [-0.2, 0, -2.55 - 0.16 * Math.sin(ph)];
      p.elL = [0, 0, 0.35];
      p.elR = [0, 0, -0.35];
      p.ex = 'feliz';
    }),
  dancar: (t) =>
    comPose((p) => {
      const ph = t * TAU * 1.9;
      const beat = 0.5 + 0.5 * Math.cos(ph);
      const a = Math.sin(ph / 2);
      p.knL = [0.45 * beat, 0, 0];
      p.knR = [0.45 * beat, 0, 0];
      p.hipL = [-0.22 * beat, 0, 0.02];
      p.hipR = [-0.22 * beat, 0, -0.02];
      p.rootX = 0.1 * a;
      p.rootRy = 0.3 * a;
      p.shL = [-0.35, 0, 0.25 + 2.2 * Math.max(0, a)];
      p.shR = [-0.35, 0, -(0.25 + 2.2 * Math.max(0, -a))];
      p.ex = 'feliz';
    }),
};

// ------------------------------------------------------------------ elenco

/** O elenco de src/boneco/elenco.ts no estilo brinquedo (a roupa de rua; a cena troca). */
export function lookDoElenco(pessoaId: string): Look {
  const p = PESSOAS.find((x) => x.id === pessoaId) ?? PESSOAS[0];
  const f = p.genero === 'f';
  const corpo: CorpoParams = { ...CORPOS[p.corpo] };
  if (f) {
    corpo.busto = Math.max(corpo.busto, 0.45);
    corpo.quadril *= 1.06;
    corpo.ombro *= 0.94;
  }
  if (p.idade === 'idoso') corpo.altura *= 0.97;
  return {
    corpo,
    pele: p.pele,
    olhos: '#3B2416',
    cabelo: p.cabelo,
    corCabelo: p.corCabelo,
    expr: 'sorriso',
    cima: 'camiseta',
    corCima: p.cor,
    baixo: 'jeans',
    corBaixo: '#3E5BA8',
    pes: 'tenis',
    cabeca: 'nada',
    oculos: p.oculos ? 'redondo' : 'nada',
    brinco: p.brinco ? 'argola' : 'nada',
    colar: 'nada',
    costas: 'nada',
    pulso: 'nada',
  };
}

// ------------------------------------------------------------------ cena, render, câmera

/** A cena com as luzes do estilo (céu/chão, chave quente de cima-direita, recorte frio de trás). */
export function cena(b: Boneco, opts: { luz?: string } = {}): THREE.Scene {
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0x6c5fb0, 1.25));
  const d = new THREE.DirectionalLight(0xffffff, 2.1);
  d.position.set(2.5, 4.5, 4);
  d.name = 'chave';
  sc.add(d);
  const r = new THREE.DirectionalLight(new THREE.Color(opts.luz ?? '#9B82FF'), 0.9);
  r.position.set(-3, 2, -3);
  r.name = 'recorte';
  sc.add(r);
  sc.add(b.root);
  return sc;
}

let RENDERER: THREE.WebGLRenderer | null = null;
/** Um WebGLRenderer por aba (preserveDrawingBuffer: o canvas devolvido pode ser copiado depois). */
export function renderiza(sc: THREE.Scene, camera: THREE.Camera, w: number, h: number): HTMLCanvasElement {
  if (!RENDERER) {
    RENDERER = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    RENDERER.setClearColor(0x000000, 0);
    RENDERER.setPixelRatio(1);
  }
  const cv = RENDERER.domElement;
  if (cv.width !== w || cv.height !== h) RENDERER.setSize(w, h, false);
  RENDERER.clear();
  RENDERER.render(sc, camera);
  return cv;
}

export function cameraPadrao(b: Boneco, enquadre: 'corpo' | 'busto' | 'cabeca', aspect: number, yawGraus = 0): THREE.PerspectiveCamera {
  const H = b.alturaDePe;
  const fov = 26;
  const tan = Math.tan(((fov / 2) * Math.PI) / 180);
  const [alvo, meia] = enquadre === 'corpo' ? [H * 0.5, H * 0.58] : enquadre === 'busto' ? [H * 0.74, H * 0.3] : [b.rig.head ? b.rig.head.getWorldPosition(new V3()).y : H * 0.84, H * 0.2];
  const dist = meia / tan / Math.min(1, aspect);
  const a = (yawGraus * Math.PI) / 180;
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.05, 60);
  cam.position.set(Math.sin(a) * dist, alvo + H * 0.04, Math.cos(a) * dist);
  cam.lookAt(0, alvo, 0);
  return cam;
}
