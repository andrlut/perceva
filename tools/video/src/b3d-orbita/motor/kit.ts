// Kit: materiais do estilo (toon de vinil ou suave), contorno por casca invertida de espessura
// constante, e as geometrias-base (loft, torno com tampas redondas, caixa arredondada).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { acabamentoDe, texRampa, type Acabamento, type TipoMat } from './acabamento';
import { devolve, pega } from './reuso';

export const TAU = Math.PI * 2;
export const V3 = THREE.Vector3;
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * clareia/escurece mantendo matiz (k em luminosidade HSL, no espaço sRGB — o do hex).
 * BUG CORRIGIDO (frente cabeça redonda): o HSL era lido no espaço LINEAR do three, onde uma cor escura
 * tem L ~0,03 — o "−0,05" zerava a cor e virava PRETO PURO (as bolas pretas do cabelo black/cacheado
 * escuro, o miolo da orelha na pele escura, a sobrancelha de cabelo escuro).
 */
export function shade(hex: string, k: number, sat = 0): string {
  const c = new THREE.Color(hex);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h, THREE.SRGBColorSpace);
  c.setHSL(h.h, clamp(h.s + sat, 0, 1), clamp(h.l + k, 0, 1), THREE.SRGBColorSpace);
  return '#' + c.getHexString();
}
export function mix(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}
export const luma = (hex: string) => {
  const c = new THREE.Color(hex);
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
};

// ------------------------------------------------------------------ rampas, contorno, recorte e vinil
// As rampas e os números do look moram em acabamento.ts (um Acabamento por `look.acab`); 'atual' é o
// motor de antes byte a byte. Aqui fica só a mecânica: shader do contorno e do toon.

/** uniformes compartilhados por TODOS os contornos (renderiza() atualiza a altura do viewport) */
export const CONTORNO = {
  uViewH: { value: 1080 },
  uW: { value: 0.0105 }, // espessura em unidades do mundo (o boneco tem ~2,2 de altura)
  uMinPx: { value: 0.9 },
  uMaxPx: { value: 4.2 },
  uColor: { value: new THREE.Color('#1d1733') },
};
/** luz de recorte (rim) do toon do 'atual': direção em espaço de câmera, cor e força */
export const RECORTE = {
  uRimDir: { value: new THREE.Vector3(-0.55, 0.62, -0.2).normalize() },
  uRimCol: { value: new THREE.Color('#c9b8ff') },
  uRimK: { value: 0.32 },
};

function contornoMat(A: Acabamento): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    // uViewH é o MESMO objeto pra todos (renderiza() muda um valor só); o resto é do acabamento
    uniforms: {
      uViewH: CONTORNO.uViewH,
      uW: { value: A.contorno.w },
      uMinPx: { value: A.contorno.minPx },
      uMaxPx: { value: A.contorno.maxPx },
      uColor: { value: new THREE.Color(A.contorno.cor) },
      uFundo: { value: A.contorno.fundo },
    },
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      uniform float uViewH; uniform float uW; uniform float uMinPx; uniform float uMaxPx; uniform float uFundo;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        // mundo por pixel nesta profundidade; na câmera ORTOGRÁFICA (P[3][3] = 1) não depende da profundidade
        float wpp = mix(-mv.z, 1.0, projectionMatrix[3][3]) * 2.0 / (projectionMatrix[1][1] * uViewH);
        float w = clamp(uW, uMinPx * wpp, uMaxPx * wpp);
        mv.xyz += n * w;
        // empurra a casca pra TRÁS ao longo do raio da câmera (a posição na tela não muda): onde duas
        // peças se encostam (junta, gola, punho, orelha) a casca fica atrás da vizinha e some; na
        // silhueta não há vizinha e o traço fica
        mv.xyz += normalize(mv.xyz) * uFundo;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
  });
}

/** uniformes por material do toon (recorte, sombra tingida, vinil) */
type UToon = Record<string, { value: unknown }>;

function comRecorte(m: THREE.MeshToonMaterial, u: UToon) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRimDir; uniform vec3 uRimCol; uniform float uRimK; uniform float uRimDe; uniform float uRimAte; uniform float uRimLuz;
uniform vec3 uSombra; uniform float uVinilK; uniform float uVinilLim; uniform float uVinilBorda; uniform vec3 uVinilCor; uniform vec3 uVinilDir;`,
      )
      // sombra TINGIDA: no escuro a luz principal chega com a cor uSombra (no claro, branca). uSombra = 1 → o de antes
      .replace(
        '#include <gradientmap_pars_fragment>',
        `#ifdef USE_GRADIENTMAP
  uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
  float dotNL = dot( normal, lightDirection );
  vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
  #ifdef USE_GRADIENTMAP
    float r = texture2D( gradientMap, coord ).r;
  #else
    float r = 1.0;
  #endif
  return vec3( r ) * mix( uSombra, vec3( 1.0 ), r * r );
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{ float fr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
           float rim = smoothstep(uRimDe, uRimAte, fr) * smoothstep(0.05, 0.3, dot(normal, uRimDir));
           vec3 baseRim = mix(diffuseColor.rgb * 1.6, mix(diffuseColor.rgb, vec3(1.0), 0.45) * 1.3, uRimLuz);
           outgoingLight += uRimCol * rim * uRimK * baseRim; }
         if (uVinilK > 0.0) {
           // vinil: brilho de borda dura (meio-vetor de Blinn) numa direção FIXA da câmera (alto e à
           // direita): o brilho cai sempre no mesmo canto da cabeça, em qualquer plano — é desenho, não física
           vec3 H = normalize(uVinilDir + normalize(vViewPosition));
           float sp = smoothstep(uVinilLim - uVinilBorda, uVinilLim + uVinilBorda, dot(normal, H));
           outgoingLight += uVinilCor * sp * uVinilK;
         }
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'toon-recorte-acab';
}

export type Estilo = 'toon' | 'suave';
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
};

const RAMPA_CABELO_CLARO = { base: 196, degraus: [{ em: -0.12, v: 228 }, { em: 0.5, v: 246 }, { em: 0.86, v: 255 }], suave: 0.03 };

export class Kit {
  estilo: Estilo;
  /** o acabamento (luz, rampa, vinil, contorno, rosto) — acabamento.ts */
  A: Acabamento;
  /** a cor da pele desta pessoa: material com essa cor é PELE (rampa e sombra quente) */
  corPele: string;
  geos = new Set<THREE.BufferGeometry>();
  mats = new Map<string, THREE.Material>();
  texs = new Set<THREE.Texture>();
  /** as texturas que outros bonecos também podem estar usando (reuso.ts), por chave */
  emprestadas = new Map<string, THREE.Texture>();
  /** as cores dos materiais lisos (sem opção nenhuma) que alguma malha usa; ver coresDoChapeu */
  lisas = new Set<string>();
  om: THREE.ShaderMaterial | null;
  /**
   * BICHO: textura da pelagem por parte do corpo ('tronco', 'bracoL', 'canelaR', 'cabeca'...). Sem
   * pelagem (pessoa), `pele()` é o mesmo `mesh()` de sempre, na cor da pele.
   */
  pelagem: ((parte: string) => THREE.Texture | null) | null = null;
  constructor(estilo: Estilo, A: Acabamento = acabamentoDe('atual'), pele = '') {
    this.estilo = estilo;
    this.A = A;
    this.corPele = pele.toLowerCase();
    this.om = estilo === 'toon' ? contornoMat(A) : null;
  }
  /** que tipo de superfície é (decide rampa, tinta da sombra e brilho de vinil) */
  tipo(hex: string, o: MatOpts): TipoMat {
    if (o.transparent && o.map) return 'decal';
    if (o.rampa === 'cabelo') return 'cabelo';
    if (o.rampa === 'rosto') return 'cabeca';
    if (hex.toLowerCase() === this.corPele) return 'pele';
    if (o.metal) return 'metal';
    if (o.corBase) return 'roupa';
    return 'outro';
  }
  private uToon(tipo: TipoMat): UToon {
    const A = this.A;
    const R = A.recorte;
    const somb = new THREE.Color(1, 1, 1);
    if (A.sombra && A.sombra[tipo]) somb.set(A.sombra[tipo]!);
    if ((tipo === 'pele' || tipo === 'cabeca') && A.sombraPeleEscura > 0 && this.corPele) {
      // pele escura: a sombra vira um vinho-rosado mais fundo (no cinza-violeta ela vira lama)
      const l = luma(this.corPele);
      const k = A.sombraPeleEscura * clamp((0.5 - l) / 0.3, 0, 1);
      somb.lerp(new THREE.Color('#e0607a'), k);
    }
    const vk = A.vinil ? (A.vinil.k[tipo] ?? 0) : 0;
    // o 'atual' segue no RECORTE global: a ponte do vídeo (video/render3d.ts) muda ele por clima
    const glob = A.id === 'atual';
    const rp = (tipo === 'pele' || tipo === 'cabeca') && R.pele ? R.pele : null;
    return {
      uRimDir: glob ? RECORTE.uRimDir : { value: new THREE.Vector3(...R.dir).normalize() },
      uRimCol: glob ? RECORTE.uRimCol : { value: new THREE.Color(rp ? rp.cor : R.cor) },
      uRimK: glob ? RECORTE.uRimK : { value: rp ? rp.k : R.k * (R.porTipo?.[tipo] ?? 1) },
      uRimDe: { value: R.de },
      uRimAte: { value: R.ate },
      uRimLuz: { value: rp ? rp.luz : R.base === 'luz' ? 1 : 0 },
      uSombra: { value: somb },
      uVinilK: { value: vk },
      uVinilLim: { value: A.vinil?.limiar ?? 1 },
      uVinilBorda: { value: A.vinil?.borda ?? 0.01 },
      uVinilCor: { value: new THREE.Color(A.vinil?.cor ?? '#ffffff') },
      uVinilDir: { value: new THREE.Vector3(...(A.vinil?.dir ?? [0.6, 0.8, 0.4])).normalize() },
    };
  }
  mat(hex: string, o: MatOpts = {}): THREE.Material {
    const key = [hex, o.map?.uuid ?? '', o.side ?? 0, o.transparent ? 1 : 0, o.basic ? 1 : 0, o.metal ? 1 : 0, o.emissive ?? 0, o.polyOff ?? 0, o.rampa ?? '', o.corBase ?? ''].join('|');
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
    else if (this.estilo === 'toon') {
      const A = this.A;
      const tipo = this.tipo(hex, o);
      const r = o.rampa === 'rosto' ? A.rampaRosto : o.rampa === 'cabelo' ? (A.id === 'polido' && luma(hex) > 0.68 ? RAMPA_CABELO_CLARO : A.rampaCabelo) : tipo === 'pele' && A.rampaPele ? A.rampaPele : A.rampa;
      const t = new THREE.MeshToonMaterial({ ...base, gradientMap: texRampa(r) });
      if (o.emissive) {
        t.emissive = new THREE.Color('#ffffff');
        t.emissiveMap = o.map ?? null;
        t.emissiveIntensity = o.emissive;
      }
      comRecorte(t, this.uToon(tipo));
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
  /** a textura desta chave, pintada uma vez só e dividida com os outros bonecos (a chave tem tudo o que muda os pixels) */
  compartilha(chave: string, pinta: () => THREE.Texture): THREE.Texture {
    let t = this.emprestadas.get(chave);
    if (!t) this.emprestadas.set(chave, (t = pega(chave, pinta)));
    return t;
  }
  mesh(geo: THREE.BufferGeometry, hex: string, o: MatOpts = {}): THREE.Mesh {
    this.geos.add(geo);
    if (o.map) this.texs.add(o.map);
    else this.lisas.add(hex);
    const m = new THREE.Mesh(geo, this.mat(hex, o));
    m.userData.ol = o.ol !== undefined ? o.ol : !o.transparent && !o.basic;
    // (27/11) a vitrine de peças separa a roupa da pele por esta marca; não muda nada no desenho
    if (!o.map && this.corPele && hex.toLowerCase() === this.corPele) m.userData.pele = true;
    return m;
  }
  /** malha de PELE: na pessoa, a cor da pele; no bicho, a textura da pelagem daquela parte */
  pele(geo: THREE.BufferGeometry, hex: string, parte: string, o: MatOpts = {}): THREE.Mesh {
    const t = this.pelagem?.(parte) ?? null;
    const m = t ? this.mesh(geo, '#ffffff', { ...o, map: t, corBase: hex }) : this.mesh(geo, hex, o);
    m.userData.pele = true;
    return m;
  }
  /** acrescenta o contorno (casca invertida) a um mesh — chamado na montagem */
  contorno(m: THREE.Mesh) {
    if (!this.om || !m.userData.ol || m.userData.temContorno) return;
    const ol = new THREE.Mesh(m.geometry, this.om);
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
    const dividida = new Set(this.emprestadas.values());
    this.texs.forEach((t) => {
      if (!dividida.has(t)) t.dispose();
    });
    this.emprestadas.forEach((_t, chave) => devolve(chave));
    this.emprestadas.clear();
    this.om?.dispose();
  }
}

/**
 * (27/11) roda `fn` e marca com `userData.item = id` tudo o que ela pendurou dentro de `raiz`: é por
 * essa marca que a vitrine de peças acha o chapéu, os óculos e o brinco (que moram soltos na cabeça).
 * Não muda nada no desenho.
 */
export function marcaItem<T>(raiz: THREE.Object3D, id: string, fn: () => T): T {
  const antes = new Set<THREE.Object3D>();
  raiz.traverse((o) => void antes.add(o));
  const r = fn();
  raiz.traverse((o) => {
    if (!antes.has(o)) o.userData.item = id;
  });
  return r;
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
  let vAnel = NaN,
    q = { y: 0, r: 0 };
  return loft(
    (v, u, o) => {
      // (o anel inteiro tem o mesmo ponto do perfil)
      if (v !== vAnel) {
        vAnel = v;
        q = at(v);
      }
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
