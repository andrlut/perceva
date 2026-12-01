// ACABAMENTO do estilo "cabeça redonda" (brinquedo de vinil): luz, rampa do toon, vinil (brilho
// especular), recorte (rim), cor da sombra, contorno e versão do rosto — tudo num objeto só, escolhido
// por `look.acab`. 'atual' reproduz o motor de antes (mesmos números); 'polido' é a proposta desta
// frente; 'estudio' e 'contraluz' são as alternativas da folha de luz.
//
// Como o toon daqui funciona (o que cada número mexe):
//  - UMA luz principal passa pela rampa (degraus). A hemisférica é o ambiente (gradiente suave, céu ×
//    chão) e NÃO passa pela rampa. Luz de preenchimento/recorte direcional (o 'atual') passa pela rampa
//    e cria degraus cruzados — por isso o polido não usa: o recorte vem do shader.
//  - A rampa sai em 256 texels com borda suave (`suave`): degrau limpo, sem serrilhado no terminador.
//  - A sombra é TINGIDA (`sombra`): pele puxa pro quente (vinho/rosado), roupa e objetos pro violeta.
//    Preto-acinzentado na sombra é o que fazia a pele escura parecer lama.
//  - Vinil = um brilho especular pequeno, de borda dura, que anda com a luz principal (meio-vetor).
//  - Contorno = casca invertida de espessura no mundo, com piso/teto em px, e EMPURRADA pra trás em
//    profundidade (`fundo`): some onde duas peças se encostam (junta, gola, punho) e fica na silhueta.
import * as THREE from 'three';

/** pele = corpo (braço, perna, pescoço, mão); cabeca = crânio, orelha e nariz (rampa 'rosto') */
export type TipoMat = 'pele' | 'cabeca' | 'cabelo' | 'roupa' | 'metal' | 'decal' | 'outro';

export type Degrau = { em: number; v: number };
export type Rampa = { base: number; degraus: Degrau[]; suave: number };

export type Acabamento = {
  id: 'atual' | 'polido' | 'estudio' | 'contraluz';
  nome: string;
  /** rampas (dn = dot(N,L) de −1 a 1) */
  rampa: Rampa;
  rampaPele: Rampa | null; // null = pele do corpo usa `rampa` e a cabeça usa `rampaRosto` (o de antes)
  rampaRosto: Rampa;
  rampaCabelo: Rampa;
  /** tinta da sombra por tipo de material (multiplica a luz principal no escuro) */
  sombra: Partial<Record<TipoMat, string>> | null;
  /** quanto a pele ESCURA ganha de tinta quente a mais (0 = igual às outras) */
  sombraPeleEscura: number;
  /** recorte (rim) do shader, em espaço de câmera */
  recorte: {
    dir: [number, number, number];
    cor: string;
    k: number;
    de: number;
    ate: number;
    base: 'cor' | 'luz';
    /** força por tipo (multiplica k): no cabelo escuro o recorte claro vira "viseira de vidro" */
    porTipo?: Partial<Record<TipoMat, number>>;
    /**
     * recorte da PELE (corpo e cabeça): cor própria e base na cor da pele (0 = só a pele clareada, 1 =
     * luz branca). Lilás-branco na pele escura virava película de vidro na metade do rosto.
     */
    pele?: { cor: string; luz: number; k: number };
  };
  /** brilho de vinil (especular de borda dura): força por tipo, tamanho (cos do meio-vetor) e borda */
  vinil: { k: Partial<Record<TipoMat, number>>; limiar: number; borda: number; cor: string; dir: [number, number, number] } | null;
  contorno: { w: number; minPx: number; maxPx: number; cor: string; fundo: number };
  luz: {
    hemi: [string, string, number];
    key: [string, number, [number, number, number]];
    fill: [string, number, [number, number, number]] | null;
    rim: [string, number, [number, number, number]] | null;
  };
  /** desenho do rosto: v1 = o de antes; v2 = olho com aro e brilho do lado da luz, pálpebra em lua, sobrancelha em pincel, boca desenhada */
  rosto: 'v1' | 'v2';
  /** sombra de contato no chão: v1 = uma elipse; v2 = elipse larga + um núcleo escuro sob cada pé */
  chao: 'v1' | 'v2';
  /** emissivo do decalque do rosto (o branco do olho brilha um pouco) */
  emissivoRosto: number;
};

// ---- o de antes (motor de 17/11), byte a byte
const ATUAL: Acabamento = {
  id: 'atual',
  nome: 'atual',
  // os degraus duros de antes (Nearest): reproduzidos com suave = 0
  rampa: { base: 92, degraus: [{ em: -0.05, v: 168 }, { em: 0.42, v: 228 }, { em: 0.82, v: 255 }], suave: 0 },
  rampaPele: null,
  rampaRosto: { base: 150, degraus: [{ em: -0.3, v: 242 }], suave: 0 },
  rampaCabelo: { base: 150, degraus: [{ em: -0.15, v: 206 }, { em: 0.45, v: 238 }, { em: 0.84, v: 255 }], suave: 0 },
  sombra: null,
  sombraPeleEscura: 0,
  recorte: { dir: [-0.55, 0.62, -0.2], cor: '#c9b8ff', k: 0.32, de: 0.58, ate: 0.66, base: 'cor' },
  vinil: null,
  contorno: { w: 0.0105, minPx: 0.9, maxPx: 4.2, cor: '#1d1733', fundo: 0 },
  luz: {
    hemi: ['#ffffff', '#6c5fb0', 1.15],
    key: ['#fff6ee', 2.15, [1.9, 3.3, 4.6]],
    fill: ['#c9d2ff', 0.45, [-3.5, 1.2, 2.5]],
    rim: ['#9b82ff', 0.9, [-3, 2.4, -3.5]],
  },
  rosto: 'v1',
  chao: 'v1',
  emissivoRosto: 0.16,
};

// ---- a proposta: uma luz principal limpa, recorte nítido, vinil acetinado, sombra tingida
const POLIDO: Acabamento = {
  id: 'polido',
  nome: 'polido',
  rampa: { base: 124, degraus: [{ em: -0.08, v: 202 }, { em: 0.5, v: 238 }, { em: 0.86, v: 255 }], suave: 0.035 },
  rampaPele: { base: 132, degraus: [{ em: -0.16, v: 224 }, { em: 0.55, v: 248 }], suave: 0.05 },
  rampaRosto: { base: 132, degraus: [{ em: -0.16, v: 224 }, { em: 0.55, v: 248 }], suave: 0.05 },
  rampaCabelo: { base: 128, degraus: [{ em: -0.12, v: 200 }, { em: 0.5, v: 238 }, { em: 0.86, v: 255 }], suave: 0.035 },
  sombra: { pele: '#eaa6bc', cabeca: '#eaa6bc', cabelo: '#b9a4ff', roupa: '#aea2ff', metal: '#c2a6ff', outro: '#aea2ff', decal: '#ffffff' },
  sombraPeleEscura: 0.18,
  recorte: { dir: [-0.62, 0.62, -0.2], cor: '#d9ceff', k: 0.32, de: 0.63, ate: 0.7, base: 'luz', porTipo: { cabelo: 0.35, decal: 0, metal: 0.5 }, pele: { cor: '#ffd9c4', luz: 0.12, k: 0.55 } },
  vinil: { k: { cabeca: 0.42, pele: 0, cabelo: 0, roupa: 0, metal: 0.55, outro: 0.32, decal: 0 }, limiar: 0.9965, borda: 0.0018, cor: '#fffaf2', dir: [0.78, 0.68, 0.2] },
  contorno: { w: 0.0118, minPx: 1.25, maxPx: 4.6, cor: '#1f1838', fundo: 0.016 },
  luz: {
    hemi: ['#f6f2ff', '#8173c6', 1.1],
    key: ['#fff1e2', 2.3, [2.3, 3.0, 4.3]],
    fill: null,
    rim: null,
  },
  rosto: 'v2',
  chao: 'v2',
  emissivoRosto: 0.12,
};

// ---- alternativa 1: estúdio claro (mais suave, sombra rasa, vinil fosco largo, contorno fino)
const ESTUDIO: Acabamento = {
  ...POLIDO,
  id: 'estudio',
  nome: 'estúdio',
  rampa: { base: 150, degraus: [{ em: -0.12, v: 212 }, { em: 0.55, v: 245 }], suave: 0.09 },
  rampaPele: { base: 160, degraus: [{ em: -0.2, v: 226 }, { em: 0.6, v: 250 }], suave: 0.1 },
  rampaRosto: { base: 160, degraus: [{ em: -0.2, v: 226 }, { em: 0.6, v: 250 }], suave: 0.1 },
  rampaCabelo: { base: 140, degraus: [{ em: -0.15, v: 206 }, { em: 0.55, v: 242 }], suave: 0.08 },
  sombra: { pele: '#ffb3a0', cabeca: '#ffb3a0', cabelo: '#c8b8ff', roupa: '#c3b8ff', metal: '#d0c0ff', outro: '#c3b8ff', decal: '#ffffff' },
  recorte: { dir: [-0.6, 0.55, -0.25], cor: '#ffffff', k: 0.22, de: 0.45, ate: 0.75, base: 'luz', porTipo: { cabelo: 0.4, decal: 0 }, pele: { cor: '#fff0e6', luz: 0.1, k: 0.7 } },
  vinil: { k: { cabeca: 0.2, pele: 0.05, cabelo: 0.06, roupa: 0, metal: 0.35, outro: 0.18, decal: 0 }, limiar: 0.994, borda: 0.005, cor: '#ffffff', dir: [0.6, 0.75, 0.4] },
  contorno: { w: 0.0085, minPx: 1.0, maxPx: 3.4, cor: '#3a2c4e', fundo: 0.016 },
  luz: { hemi: ['#ffffff', '#9a8fd0', 1.3], key: ['#fff8f0', 1.9, [1.6, 2.6, 4.8]], fill: null, rim: null },
};

// ---- alternativa 2: contraluz (sombra funda e violeta, recorte dourado forte, vinil brilhante, traço grosso)
const CONTRALUZ: Acabamento = {
  ...POLIDO,
  id: 'contraluz',
  nome: 'contraluz',
  rampa: { base: 92, degraus: [{ em: 0.0, v: 200 }, { em: 0.6, v: 255 }], suave: 0.025 },
  rampaPele: { base: 104, degraus: [{ em: -0.05, v: 220 }, { em: 0.62, v: 255 }], suave: 0.03 },
  rampaRosto: { base: 104, degraus: [{ em: -0.05, v: 220 }, { em: 0.62, v: 255 }], suave: 0.03 },
  rampaCabelo: { base: 100, degraus: [{ em: 0.0, v: 200 }, { em: 0.6, v: 250 }], suave: 0.025 },
  sombra: { pele: '#ff7f86', cabeca: '#ff7f86', cabelo: '#8f78ff', roupa: '#8f7cff', metal: '#a98cff', outro: '#8f7cff', decal: '#ffffff' },
  sombraPeleEscura: 0.45,
  recorte: { dir: [-0.75, 0.35, -0.35], cor: '#ffcf7a', k: 0.85, de: 0.42, ate: 0.5, base: 'luz', porTipo: { cabelo: 0.6, decal: 0 }, pele: { cor: '#ffc27a', luz: 0.3, k: 1.5 } },
  vinil: { k: { cabeca: 0.55, pele: 0.22, cabelo: 0.45, roupa: 0.05, metal: 0.6, outro: 0.45, decal: 0 }, limiar: 0.995, borda: 0.002, cor: '#ffffff', dir: [0.7, 0.7, 0.25] },
  contorno: { w: 0.014, minPx: 1.4, maxPx: 5.2, cor: '#160f2c', fundo: 0.016 },
  luz: { hemi: ['#e2dcff', '#5a4aa8', 0.8], key: ['#ffeedd', 2.7, [2.8, 2.6, 3.6]], fill: null, rim: null },
};

export const ACABAMENTOS: Record<Acabamento['id'], Acabamento> = { atual: ATUAL, polido: POLIDO, estudio: ESTUDIO, contraluz: CONTRALUZ };
export const acabamentoDe = (id?: string): Acabamento => ACABAMENTOS[(id as Acabamento['id']) ?? 'atual'] ?? ATUAL;

// ------------------------------------------------------------------ rampas (cache por definição)

const RAMPAS = new Map<string, THREE.DataTexture>();
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** rampa do toon: suave = 0 → degraus duros, 32 texels, Nearest (o de antes); > 0 → 256 texels, borda suave, Linear */
export function texRampa(r: Rampa): THREE.DataTexture {
  const k = JSON.stringify(r);
  const hit = RAMPAS.get(k);
  if (hit) return hit;
  const duro = r.suave <= 0;
  const n = duro ? 32 : 256;
  const d = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const dn = ((i + 0.5) / n) * 2 - 1;
    let v = r.base,
      prev = r.base;
    for (const g of r.degraus) {
      if (duro) v = dn < g.em ? v : g.v;
      else v += (g.v - prev) * sstep(g.em - r.suave, g.em + r.suave, dn);
      prev = g.v;
    }
    if (duro) {
      // o de antes: o primeiro degrau que dn não passou decide
      v = r.base;
      for (const g of r.degraus) if (dn >= g.em) v = g.v;
    }
    d[i] = Math.round(Math.max(0, Math.min(255, v)));
  }
  const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = duro ? THREE.NearestFilter : THREE.LinearFilter;
  t.generateMipmaps = false;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  RAMPAS.set(k, t);
  return t;
}
