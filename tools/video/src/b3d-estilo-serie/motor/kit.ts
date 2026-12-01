// Kit: materiais do estilo (toon de vinil ou suave), contorno por casca invertida de espessura
// constante, e as geometrias-base (loft, torno com tampas redondas, caixa arredondada).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const TAU = Math.PI * 2;
export const V3 = THREE.Vector3;
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** clareia/escurece mantendo matiz (k em luminosidade HSL) */
export function shade(hex: string, k: number, sat = 0): string {
  const c = new THREE.Color(hex);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  c.setHSL(h.h, clamp(h.s + sat, 0, 1), clamp(h.l + k, 0, 1));
  return '#' + c.getHexString();
}
export function mix(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}
export const luma = (hex: string) => {
  const c = new THREE.Color(hex);
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
};

// ------------------------------------------------------------------ rampa toon (4 tons)
// O three mapeia dot(N,L) de [-1,1] pra [0,1] e lê a rampa. 16 texels pra pôr os degraus onde a gente quer:
// sombra < -0,05 < meio-tom < 0,42 < luz < 0,82 < brilho.
const rampa = (f: (dn: number) => number) => {
  const n = 32;
  const d = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n; // = dotNL*0.5+0.5
    d[i] = f(x * 2 - 1);
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};
const RAMP = rampa((dn) => (dn < -0.05 ? 92 : dn < 0.42 ? 168 : dn < 0.82 ? 228 : 255));
/**
 * Rampa do ROSTO: 2 tons, com a sombra só na borda (dn < −0,3). A de 4 tons cruzava a metade de baixo
 * do rosto com um degrau horizontal — lia como papada, "segunda boca" ou sombra de barba.
 */
const RAMP_ROSTO = rampa((dn) => (dn < -0.3 ? 150 : 242));
/** Rampa do CABELO: degraus mais abertos, pra cabelo escuro ter meio-tom e brilho visíveis. */
const RAMP_CABELO = rampa((dn) => (dn < -0.15 ? 150 : dn < 0.45 ? 206 : dn < 0.84 ? 238 : 255));

/** uniformes compartilhados por TODOS os contornos (renderiza() atualiza a altura do viewport) */
export const CONTORNO = {
  uViewH: { value: 1080 },
  uW: { value: 0.0125 }, // espessura em unidades do mundo (o boneco tem ~2,2 de altura); série: o traço do 2D é mais cheio
  uMinPx: { value: 1.0 },
  uMaxPx: { value: 4.2 },
  uColor: { value: new THREE.Color('#1d1733') },
};
/** luz de recorte (rim) do toon: direção em espaço de câmera, cor e força */
export const RECORTE = {
  uRimDir: { value: new THREE.Vector3(-0.55, 0.62, -0.2).normalize() },
  uRimCol: { value: new THREE.Color('#c9b8ff') },
  uRimK: { value: 0.32 },
};

function contornoMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: CONTORNO,
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      uniform float uViewH; uniform float uW; uniform float uMinPx; uniform float uMaxPx;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        // mundo por pixel nesta profundidade; na câmera ORTOGRÁFICA (P[3][3] = 1) não depende da profundidade
        float wpp = mix(-mv.z, 1.0, projectionMatrix[3][3]) * 2.0 / (projectionMatrix[1][1] * uViewH);
        float w = clamp(uW, uMinPx * wpp, uMaxPx * wpp);
        mv.xyz += n * w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
  });
}

function comRecorte(m: THREE.MeshToonMaterial) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, RECORTE);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimDir; uniform vec3 uRimCol; uniform float uRimK;')
      .replace(
        '#include <opaque_fragment>',
        `{ float fr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
           float rim = smoothstep(0.58, 0.66, fr) * smoothstep(0.05, 0.3, dot(normal, uRimDir));
           outgoingLight += uRimCol * rim * uRimK * diffuseColor.rgb * 1.6; }
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'toon-recorte';
}

// ------------------------------------------------------------------ SÉRIE (frente "série em 3D", 18/11)
// O boneco 2D dos vídeos (src/boneco/estilos/serie) pinta cada peça com a cor CHAPADA e UMA sombra cel
// tingida (tecido puxa pro violeta-marinho, pele pro vinho), sem meio-tom nem brilho de vinil; o
// contorno de cada peça é um tom escuro e saturado da PRÓPRIA cor. Aqui é o mesmo, em 3D: o fragment
// do toon troca a luz pela regra do 2D — a luz vem de cima-direita DA CÂMERA (como no desenho, que
// sempre ilumina do mesmo lado da tela), um degrau só, e a cor de sombra é a mistura da série.
export const SERIE = {
  /** direção da luz no espaço da CÂMERA (x = direita da tela, y = cima, z = pra câmera) */
  uLuzV: { value: new THREE.Vector3(0.62, 0.55, 0.56).normalize() },
  /** onde fica o degrau (dot(N, L)); abaixo = sombra */
  uLim: { value: 0.12 },
};
/** tinta e força da sombra por tipo de peça (as mesmas misturas do 2D: base.tsx sombraDe/sombraPele) */
const TINTA_SOMBRA = {
  tecido: { cor: '#2A1C6E', k: 0.3 },
  pele: { cor: '#7A2E44', k: 0.27 },
  cabelo: { cor: '#2A1C6E', k: 0.32 },
  objeto: { cor: '#2A1C6E', k: 0.3 },
} as const;
type TipoSerie = keyof typeof TINTA_SOMBRA | 'plano';

/** hex sRGB → [r, g, b] 0..255 (sem passar pelo espaço linear do THREE.Color) */
const rgbDe = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const hslDe = ([r, g, b]: [number, number, number]): [number, number, number] => {
  const R = r / 255,
    G = g / 255,
    B = b / 255;
  const mx = Math.max(R, G, B),
    mn = Math.min(R, G, B);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === R ? (G - B) / d + (G < B ? 6 : 0) : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h /= 6;
  return [h, s, l];
};
const hexDeHsl = (h: number, s: number, l: number) => {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(clamp(v * 255, 0, 255)).toString(16).padStart(2, '0')).join('');
};
/**
 * A cor do CONTORNO de uma peça (a mesma regra de src/boneco/estilos/serie/base.tsx → contornoDe): um
 * tom escuro e saturado da própria cor; peça muito escura (marinho, cabelo preto) ganha um tom MAIS
 * CLARO dela, pra separar do fundo marinho do app.
 */
export function contornoDe(hex: string): string {
  const rgb = rgbDe(hex);
  const [h, s, l] = hslDe(rgb);
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  const croma = (Math.max(...rgb) - Math.min(...rgb)) / 255;
  if (lum < 0.2) return hexDeHsl(h, croma < 0.08 ? 0.16 : Math.min(0.5, s), Math.max(l + 0.1, 0.29));
  const s2 = croma < 0.12 ? 0.32 : Math.min(0.78, s * 1.05 + 0.1);
  return hexDeHsl(h, s2, Math.max(0.12, Math.min(0.28, l * 0.42)));
}

function comSerie(m: THREE.MeshToonMaterial, tipo: TipoSerie) {
  const t = tipo === 'plano' ? TINTA_SOMBRA.tecido : TINTA_SOMBRA[tipo];
  const U = {
    uTinta: { value: new THREE.Color(t.cor) },
    uSombraK: { value: tipo === 'plano' ? 0 : t.k },
    uBrilho: { value: tipo === 'cabelo' ? 1 : 0 },
    uPlano: { value: tipo === 'plano' ? 1 : 0 },
  };
  m.userData.serie = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SERIE, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLuzV; uniform float uLim; uniform vec3 uTinta; uniform float uSombraK; uniform float uBrilho; uniform float uPlano;')
      .replace(
        '#include <opaque_fragment>',
        `{ vec3 base = diffuseColor.rgb;
           float ndl = dot(normal, uLuzV);
           float aceso = smoothstep(uLim - 0.025, uLim + 0.025, ndl);
           vec3 sombra = mix(base, uTinta, uSombraK);
           vec3 c = mix(sombra, base, aceso);
           // o brilho do cabelo (o 2D desenha uma faixa clara do lado da luz)
           // (um arco fino só no alto da cabeça: no meio da bola ele virava um anel "C")
           c = mix(c, mix(base, vec3(1.0), 0.18), uBrilho * smoothstep(0.925, 0.935, ndl) * (1.0 - smoothstep(0.955, 0.965, ndl)) * smoothstep(0.5, 0.62, normal.y));
           outgoingLight = mix(c, base, uPlano); }
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'toon-serie';
}

export type Estilo = 'toon' | 'suave' | 'serie';
export type MatOpts = {
  map?: THREE.Texture | null;
  side?: THREE.Side;
  transparent?: boolean;
  basic?: boolean;
  metal?: boolean;
  emissive?: number;
  /** desenha contorno? (padrão: sim, se não for transparente) */
  ol?: boolean;
  polyOff?: number;
  /** rampa do toon: 'rosto' (2 tons, sombra só na borda) ou 'cabelo' (meio-tom aberto) */
  rampa?: 'rosto' | 'cabelo';
  /** cor do TECIDO quando a malha é branca com textura (a ponte do vídeo lê em material.userData.cor) */
  corBase?: string;
  /** série: sem sombra (o decalque do rosto: o 2D não sombreia olho nem boca) */
  plano?: boolean;
};

export class Kit {
  estilo: Estilo;
  geos = new Set<THREE.BufferGeometry>();
  mats = new Map<string, THREE.Material>();
  texs = new Set<THREE.Texture>();
  om: THREE.ShaderMaterial | null;
  /** série: um contorno por cor de peça */
  oms = new Map<string, THREE.ShaderMaterial>();
  /** a pele de quem está sendo montado (a série tinge a sombra da pele de vinho, a do tecido de violeta) */
  pele = '';
  constructor(estilo: Estilo) {
    this.estilo = estilo;
    this.om = estilo === 'toon' || estilo === 'serie' ? contornoMat() : null;
  }
  /** a peça é pele? (a cor da pele ou um tom dela: nariz, orelha) */
  ehPele(hex: string) {
    if (!this.pele) return false;
    const a = rgbDe(new THREE.Color(hex).getHexString().padStart(6, '0')),
      b = rgbDe(this.pele);
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 30;
  }
  /** série: o material de contorno na cor de contorno da peça */
  omDe(cor: string): THREE.ShaderMaterial {
    const c = contornoDe(cor);
    let m = this.oms.get(c);
    if (!m) {
      m = contornoMat();
      m.uniforms = { ...CONTORNO, uColor: { value: new THREE.Color(c) } };
      this.oms.set(c, m);
    }
    return m;
  }
  mat(hex: string, o: MatOpts = {}): THREE.Material {
    const key = [hex, o.map?.uuid ?? '', o.side ?? 0, o.transparent ? 1 : 0, o.basic ? 1 : 0, o.metal ? 1 : 0, o.emissive ?? 0, o.polyOff ?? 0, o.rampa ?? '', o.corBase ?? '', o.plano ? 1 : 0].join('|');
    const hit = this.mats.get(key);
    if (hit) return hit;
    const base = {
      color: new THREE.Color(hex),
      map: o.map ?? null,
      side: o.side ?? THREE.FrontSide,
      transparent: !!o.transparent,
    };
    let m: THREE.Material;
    if (o.basic) m = new THREE.MeshBasicMaterial(base);
    else if (this.estilo === 'serie') {
      const t = new THREE.MeshToonMaterial({ ...base, gradientMap: RAMP });
      const tipo: TipoSerie = o.plano ? 'plano' : o.rampa === 'cabelo' ? 'cabelo' : o.rampa === 'rosto' || this.ehPele(hex) ? 'pele' : o.metal ? 'objeto' : 'tecido';
      comSerie(t, tipo);
      m = t;
    } else if (this.estilo === 'toon') {
      const t = new THREE.MeshToonMaterial({ ...base, gradientMap: o.rampa === 'rosto' ? RAMP_ROSTO : o.rampa === 'cabelo' ? RAMP_CABELO : RAMP });
      if (o.emissive) {
        t.emissive = new THREE.Color('#ffffff');
        t.emissiveMap = o.map ?? null;
        t.emissiveIntensity = o.emissive;
      }
      comRecorte(t);
      m = t;
    } else {
      const s = new THREE.MeshStandardMaterial({ ...base, roughness: o.metal ? 0.3 : 0.58, metalness: o.metal ? 0.5 : 0 });
      if (o.emissive) {
        s.emissive = new THREE.Color('#ffffff');
        s.emissiveMap = o.map ?? null;
        s.emissiveIntensity = o.emissive * 0.6;
      }
      m = s;
    }
    // a cor real do tecido (a malha de roupa é branca e a cor vem da textura): quem troca o material
    // (o corpo de vidro da ponte) interpola a partir DELA, sem passar pelo branco
    m.userData.cor = o.corBase ?? hex;
    if (o.transparent) m.depthWrite = false;
    if (o.polyOff) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = -o.polyOff;
      m.polygonOffsetUnits = -o.polyOff;
    }
    this.mats.set(key, m);
    return m;
  }
  mesh(geo: THREE.BufferGeometry, hex: string, o: MatOpts = {}): THREE.Mesh {
    this.geos.add(geo);
    if (o.map) this.texs.add(o.map);
    const m = new THREE.Mesh(geo, this.mat(hex, o));
    m.userData.ol = o.ol !== undefined ? o.ol : !o.transparent && !o.basic;
    return m;
  }
  /** acrescenta o contorno (casca invertida) a um mesh — chamado na montagem */
  contorno(m: THREE.Mesh) {
    if (!this.om || !m.userData.ol || m.userData.temContorno) return;
    const cor = (m.material as THREE.Material).userData?.cor as string | undefined;
    const ol = new THREE.Mesh(m.geometry, this.estilo === 'serie' && cor ? this.omDe(cor) : this.om);
    ol.userData.outline = true;
    ol.raycast = () => {};
    m.add(ol);
    m.userData.temContorno = true;
  }
  contornoTudo(root: THREE.Object3D) {
    const list: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.userData.ol && !o.userData.outline) list.push(o as THREE.Mesh);
    });
    list.forEach((m) => this.contorno(m));
  }
  // --- formas
  esfera(rx: number, ry: number, rz: number, hex: string, o?: MatOpts, seg = 28) {
    const m = this.mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), hex, o);
    m.scale.set(rx, ry, rz);
    return m;
  }
  caixa(w: number, h: number, d: number, r: number, hex: string, o?: MatOpts) {
    return this.mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), hex, o);
  }
  toro(R: number, t: number, hex: string, o?: MatOpts, arc = TAU, rs = 12, ts = 40) {
    return this.mesh(new THREE.TorusGeometry(R, t, rs, ts, arc), hex, o);
  }
  capsula(r: number, len: number, hex: string, o?: MatOpts) {
    return this.mesh(new THREE.CapsuleGeometry(r, len, 6, 16), hex, o);
  }
  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
    this.om?.dispose();
    this.oms.forEach((m) => m.dispose());
  }
}

export function grp(parent: THREE.Object3D, x = 0, y = 0, z = 0, nome?: string): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (nome) g.name = nome;
  parent.add(g);
  return g;
}
export function at<T extends THREE.Object3D>(m: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

// ------------------------------------------------------------------ geometrias

/**
 * Loft genérico: f(v,u) → ponto, com v ∈ [0,1] ao longo (0 = baixo) e u ∈ [0,1] em volta
 * (u = 0,5 é a frente, +Z). Costura soldada (normais médias), polos com normal do eixo.
 * Os UVs saem (u, v) — é neles que as texturas de roupa são pintadas.
 */
export function loft(
  f: (v: number, u: number, out: THREE.Vector3) => void,
  nv: number,
  nu: number,
  polos: { baixo?: boolean; cima?: boolean } = {},
): THREE.BufferGeometry {
  const cols = nu + 1;
  const pos = new Float32Array((nv + 1) * cols * 3);
  const uv = new Float32Array((nv + 1) * cols * 2);
  const p = new THREE.Vector3();
  for (let i = 0; i <= nv; i++) {
    const v = i / nv;
    for (let j = 0; j <= nu; j++) {
      const u = j / nu;
      f(v, u, p);
      const k = i * cols + j;
      pos[k * 3] = p.x;
      pos[k * 3 + 1] = p.y;
      pos[k * 3 + 2] = p.z;
      uv[k * 2] = u;
      uv[k * 2 + 1] = v;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nv; i++)
    for (let j = 0; j < nu; j++) {
      const a = i * cols + j,
        b = a + 1,
        c = a + cols,
        d = c + 1;
      // frente pra fora: (a, b, d) e (a, d, c)
      idx.push(a, b, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const N = g.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3(),
    n2 = new THREE.Vector3();
  // costura
  for (let i = 0; i <= nv; i++) {
    const a = i * cols,
      b = i * cols + nu;
    n.fromBufferAttribute(N, a).add(n2.fromBufferAttribute(N, b)).normalize();
    N.setXYZ(a, n.x, n.y, n.z);
    N.setXYZ(b, n.x, n.y, n.z);
  }
  // polos
  const polo = (i: number, dir: number) => {
    n.set(0, 0, 0);
    for (let j = 0; j <= nu; j++) n.add(n2.fromBufferAttribute(N, i * cols + j));
    if (n.lengthSq() < 1e-8) n.set(0, dir, 0);
    n.normalize();
    for (let j = 0; j <= nu; j++) N.setXYZ(i * cols + j, n.x, n.y, n.z);
  };
  if (polos.baixo) polo(0, -1);
  if (polos.cima) polo(nv, 1);
  N.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** perfil de torno (y, r) → amostragem por comprimento de arco, pra textura não esticar */
export type Perfil = { y: number; r: number }[];
export function torno(perfil0: Perfil, nu = 28, nv = 40, uOff = 0): THREE.BufferGeometry {
  // o loft quer y crescendo com v (normal pra fora)
  const perfil = perfil0[0].y > perfil0[perfil0.length - 1].y ? [...perfil0].reverse() : perfil0;
  // comprimento de arco acumulado
  const L = [0];
  for (let i = 1; i < perfil.length; i++) L.push(L[i - 1] + Math.hypot(perfil[i].y - perfil[i - 1].y, perfil[i].r - perfil[i - 1].r));
  const tot = L[L.length - 1];
  const at = (s: number) => {
    const d = s * tot;
    let i = 1;
    while (i < L.length - 1 && L[i] < d) i++;
    const t = (d - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]);
    return { y: lerp(perfil[i - 1].y, perfil[i].y, t), r: lerp(perfil[i - 1].r, perfil[i].r, t) };
  };
  const fechadoBaixo = perfil[0].r < 1e-4,
    fechadoCima = perfil[perfil.length - 1].r < 1e-4;
  return loft(
    (v, u, o) => {
      const q = at(v);
      const th = (u - 0.5 + uOff) * TAU;
      o.set(q.r * Math.sin(th), q.y, q.r * Math.cos(th));
    },
    nv,
    nu,
    { baixo: fechadoBaixo, cima: fechadoCima },
  );
}

/** perfil de segmento de membro: tampa redonda em cima (centro y0, raio r0), corpo, tampa em baixo (centro y1, raio r1) */
export function perfilMembro(y0: number, r0: number, y1: number, r1: number, meio: { t: number; r: number }[] = [], n = 7): Perfil {
  const p: Perfil = [];
  for (let i = n; i >= 1; i--) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: y0 + r0 * Math.sin(a), r: r0 * Math.cos(a) });
  }
  // a tampa de cima termina em (y0, r0)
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

/** Catmull-Rom em chaves (x crescente) — curvas suaves de medida ao longo da altura */
export function curva(keys0: [number, number][]): (x: number) => number {
  const keys = [...keys0].sort((a, b) => a[0] - b[0]);
  return (x: number) => {
    if (x <= keys[0][0]) return keys[0][1];
    const n = keys.length;
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (i < n - 2 && x > keys[i + 1][0]) i++;
    const [x0, y0] = keys[i],
      [x1, y1] = keys[i + 1];
    const ym = i > 0 ? keys[i - 1] : keys[i];
    const yp = i < n - 2 ? keys[i + 2] : keys[i + 1];
    const h = x1 - x0;
    const m0 = ((y1 - ym[1]) / Math.max(1e-6, x1 - ym[0])) * h;
    const m1 = ((yp[1] - y0) / Math.max(1e-6, yp[0] - x0)) * h;
    const t = (x - x0) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  };
}

/** textura de canvas (2D) */
export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Rotaciona v(x,y,z) por quaternion pra array */
export const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
