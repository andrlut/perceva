// Bancada da troca rápida (01/12): o mesmo arquivo é empacotado com o motor de ANTES (cópia guardada) e
// com o de agora; cada pacote vira um global na página (ANTES / AGORA) e os dois desenham lado a lado.
// Só de teste: nada do produto importa este arquivo.
import * as THREE from 'three';
import type { BonecoDemo } from '../../b3d-demo/contrato';
import { enquadra, sombra } from '../../b3d-demo/enquadra';
import * as Itens from '../../b3d-fechado/itens';
import * as Demo from '../demo';
import * as Orbita from '../orbita';
import * as M from '../motor';

export { Demo, Itens, M, Orbita, THREE, enquadra, sombra };
export type { BonecoDemo };

export const PADRAO: Record<string, string> = Object.fromEntries((Demo.variante.ajustes ?? []).map((a) => [a.id, a.padrao]));

let R: THREE.WebGLRenderer | null = null;
const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 80);
export function renderer(w = 420, h = 560): THREE.WebGLRenderer {
  if (!R) {
    R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    R.outputColorSpace = THREE.SRGBColorSpace;
    R.setClearColor(0, 0);
    R.setPixelRatio(1);
    R.localClippingEnabled = true;
  }
  R.setSize(w, h, false);
  return R;
}
export type Vista = { modo: 'corpo' | 'rosto'; yaw: number; pitch?: number };
export function desenha(b: BonecoDemo, acao: string, t: number, v: Vista = { modo: 'corpo', yaw: 0.35 }, w = 420, h = 560) {
  const r = renderer(w, h);
  b.anima(acao, t);
  enquadra(cam, b, { modo: v.modo, yaw: v.yaw, pitch: v.pitch ?? 0.1, zoom: 1 }, w / h);
  b.prepara(h);
  r.render(b.cena, cam);
  return r;
}
export function pixels(r: THREE.WebGLRenderer): Uint8Array {
  const gl = r.getContext();
  const w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight;
  const out = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out);
  return out;
}
/** espera a placa terminar de verdade (a leitura de 1 pixel força) */
export function termina(r: THREE.WebGLRenderer) {
  const gl = r.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
}
export const monta = (p: string, aj: Record<string, string> = {}) => Demo.variante.monta(p, { ...PADRAO, ...aj });

// ------------------------------------------------------------------ casos (os mesmos nos dois motores)

type Patch = Partial<M.Look>;
export type Caso = {
  nome: string;
  /** pela demo: pessoa e ajustes do painel */
  p?: string;
  aj?: Record<string, string>;
  /** direto no motor: a pessoa de base e o que muda no look do corpo, no da cabeça ou nos dois */
  base?: string;
  ctx?: string;
  ambos?: Patch;
  corpo?: Patch;
  cabeca?: Patch;
  cfg?: Partial<Orbita.OrbitaCfg>;
  /** a configuração inteira já pronta (a mesma, em texto, pros dois motores) */
  pronta?: Orbita.OrbitaCfg;
  /** a vitrine de peças */
  item?: string;
  quem?: string;
  peca?: boolean;
  acao?: string;
  /** os tempos, em ordem (a ação guarda quando começou); desenha o último */
  ts?: number[];
  expr?: string;
  vista?: Vista;
  /** quadros a mais antes de ler os pixels */
  mais?: number;
};
const FIXO_PECAS = { corpo: 'pecas', membros: 'soltos', torso: 'enxuto' };
export const CORES_HEX: Record<string, string> = { bia: '#2EC4B6', caio: '#FF8A3D', marina: '#7B5CFF' };

/** a configuração de um caso direto no motor (a mesma pros dois motores e pra troca parcial) */
export function cfgDe(c: Caso): Orbita.OrbitaCfg {
  const l: M.Look = { ...M.lookDoElenco(c.base ?? 'bia', (c.ctx ?? 'esporte') as never), acab: 'polido', orbita: true, ...c.ambos };
  return {
    corpo: Demo.comCorpo({ ...l, ...c.corpo }, FIXO_PECAS),
    cabeca: { tipo: 'look', look: { ...l, ...c.cabeca } },
    cabecas: 3.45,
    enfeite: 'orbita',
    satelites: 3,
    cor: CORES_HEX[c.base ?? 'bia'] ?? '#7B5CFF',
    ...c.cfg,
  };
}
/** monta do zero, desenha e devolve os pixels */
export function roda(c: Caso): Uint8Array {
  const ts = c.ts ?? [0.6];
  const r = renderer();
  if (c.item) {
    const it = Itens.ITENS.find((x) => x.id === c.item)!;
    const m = Itens.montaItem(it, c.quem);
    const w = 420,
      h = 560;
    if (c.peca) {
      m.peca(true);
      cam.layers.set(Itens.CAMADA);
    }
    Itens.enquadraItem(cam, m.caixa, { yaw: 0.5, pitch: 0.12, zoom: 1, boneco: !c.peca }, w / h);
    m.b.prepara(h);
    r.render(m.b.cena, cam);
    const px = pixels(r);
    cam.layers.set(0);
    m.b.dispose();
    return px;
  }
  const b = c.p ? monta(c.p, c.aj) : Orbita.montaOrbita(cfgDe(c));
  if (c.expr) b.expressao?.(c.expr);
  for (const t of ts) b.anima(c.acao ?? 'parado', t);
  for (let i = 0; i <= (c.mais ?? 0); i++) desenha(b, c.acao ?? 'parado', ts[ts.length - 1], c.vista);
  const px = pixels(r);
  b.dispose();
  return px;
}
/** quanto dois quadros diferem: o maior desvio de um canal e quantos pixels passam de 0, 2 e 16 */
export function compara(a: Uint8Array, b: Uint8Array) {
  let max = 0,
    n = 0,
    n2 = 0,
    n16 = 0,
    cheios = 0;
  for (let i = 0; i < a.length; i += 4) {
    let d = 0;
    for (let k = 0; k < 4; k++) d = Math.max(d, Math.abs(a[i + k] - b[i + k]));
    if (a[i + 3] > 0) cheios++;
    if (d > 0) n++;
    if (d > 2) n2++;
    if (d > 16) n16++;
    if (d > max) max = d;
  }
  return { max, n, n2, n16, cheios };
}
/** os pixels como imagem (pra conferir a olho) */
export function imagem(px: Uint8Array, w = 420, h = 560): string {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(im, 0, 0);
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#ece8ff';
  g.fillRect(0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.85);
}

/** os bytes de todas as texturas de um boneco inteiro, por ordem de uso (resumo de 32 bits cada) */
export function texturas(look: M.Look): string[] {
  const b = M.criaBoneco(look);
  const vistas = new Set<THREE.Texture>();
  b.root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined;
    if (m?.map) vistas.add(m.map);
  });
  const out: string[] = [];
  for (const t of vistas) {
    const c = t.image as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let h = 2166136261;
    for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619);
    out.push(`${c.width}x${c.height}:${(h >>> 0).toString(16)}`);
  }
  b.dispose();
  return out;
}
/** as posições dos vértices de um boneco inteiro (resumo), pra conferir que a geometria não mudou */
export function malhas(look: M.Look): string {
  const b = M.criaBoneco(look);
  let h = 2166136261,
    n = 0;
  const bits = new Float64Array(1),
    by = new Uint8Array(bits.buffer);
  b.root.updateMatrixWorld(true);
  b.root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    for (const e of o.matrixWorld.elements) {
      bits[0] = e;
      for (let i = 0; i < 8; i++) h = Math.imul(h ^ by[i], 16777619);
    }
    if (!g) return;
    for (const a of ['position', 'normal', 'uv']) {
      const arr = g.attributes[a]?.array;
      if (!arr) continue;
      const bs = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      for (let i = 0; i < bs.length; i++) h = Math.imul(h ^ bs[i], 16777619);
      n += arr.length;
    }
  });
  b.dispose();
  return `${n}:${(h >>> 0).toString(16)}`;
}

// ------------------------------------------------------------------ a troca parcial (só no motor de agora)

type ComTroca = BonecoDemo & { troca(cfg: Orbita.OrbitaCfg): Record<string, boolean> };
const demo = Demo as unknown as Record<string, (p: string, aj: Record<string, string>) => Orbita.OrbitaCfg>;
export const configDe = (c: Caso): Orbita.OrbitaCfg => (c.pronta ? c.pronta : c.p ? demo['configura'](c.p, { ...PADRAO, ...c.aj }) : cfgDe(c));
/** A → B → A pela troca, com os pixels do 1º quadro e do 3º (depois de liberar o que saiu) de cada ida */
export function rodaTroca(de: Caso, para: Caso) {
  const acao = de.acao ?? 'parado',
    ts = de.ts ?? [0.6],
    t = ts[ts.length - 1];
  const b = Orbita.montaOrbita(configDe(de)) as ComTroca;
  for (const x of ts) b.anima(acao, x);
  const r = desenha(b, acao, t, de.vista);
  const passo = (c: Caso) => {
    const refez = b.troca(configDe(c));
    // sem chamar anima: a troca tem que devolver a mesma pose no mesmo tempo
    enquadra(cam, b, { modo: de.vista?.modo ?? 'corpo', yaw: de.vista?.yaw ?? 0.35, pitch: de.vista?.pitch ?? 0.1, zoom: 1 }, 420 / 560);
    b.prepara(560);
    r.render(b.cena, cam);
    const p1 = pixels(r);
    for (let i = 0; i < 3; i++) desenha(b, acao, t, de.vista);
    return { refez, p1, p3: pixels(r) };
  };
  const ida = passo(para);
  const volta = passo(de);
  b.dispose();
  return { ida, volta };
}
/** N trocas numa lista que se repete, desenhando; devolve a memória do renderer depois de cada volta */
export function rodaMemoria(lista: Caso[], voltas: number) {
  const r = renderer();
  const b = Orbita.montaOrbita(configDe(lista[0])) as ComTroca;
  const out: { geometrias: number; texturas: number; programas: number }[] = [];
  let n = 0;
  for (let k = 0; k < voltas; k++) {
    for (const c of lista) {
      b.troca(configDe(c));
      for (let i = 0; i < 3; i++) desenha(b, 'parado', 0.6 + n * 0.1 + i * 0.016);
      n++;
    }
    out.push({ geometrias: r.info.memory.geometries, texturas: r.info.memory.textures, programas: r.info.programs?.length ?? 0 });
  }
  b.dispose();
  return { n, out, depois: { geometrias: r.info.memory.geometries, texturas: r.info.memory.textures, programas: r.info.programs?.length ?? 0 } };
}
/** muitas trocas seguidas SEM desenhar entre elas (um controle de cor arrastado) */
export function rodaSemQuadro(lista: Caso[], voltas: number) {
  const r = renderer();
  const b = Orbita.montaOrbita(configDe(lista[0])) as ComTroca;
  desenha(b, 'parado', 0.6);
  const antes = { g: r.info.memory.geometries, t: r.info.memory.textures };
  for (let k = 0; k < voltas; k++) for (const c of lista) b.troca(configDe(c));
  b.troca(configDe(lista[0]));
  for (let i = 0; i < 4; i++) desenha(b, 'parado', 0.6);
  const depois = { g: r.info.memory.geometries, t: r.info.memory.textures };
  b.dispose();
  return { antes, depois, fim: { g: r.info.memory.geometries, t: r.info.memory.textures } };
}

// ------------------------------------------------------------------ tempo

const quadroNovo = () => new Promise<number>((ok) => requestAnimationFrame(ok));
/**
 * Passa pela lista e mede cada passo: `js` = só o código (trocar, ou soltar e montar do zero) e `total` =
 * o código mais o próximo quadro desenhado, esperando a placa terminar.
 */
export async function cronometra(lista: Caso[], troca: boolean, w = 760, h = 1000) {
  const novo = (c: Caso) => (c.pronta ? Orbita.montaOrbita(c.pronta) : c.p ? monta(c.p, c.aj) : Orbita.montaOrbita(cfgDe(c)));
  let b = novo(lista[0]);
  for (let i = 0; i < 3; i++) {
    await quadroNovo();
    desenha(b, 'parado', 0.6, undefined, w, h);
  }
  const js: number[] = [],
    total: number[] = [];
  for (const c of lista.slice(1)) {
    await quadroNovo();
    await quadroNovo();
    const t0 = performance.now();
    if (troca) (b as ComTroca).troca(configDe(c));
    else {
      b.dispose();
      b = novo(c);
    }
    const t1 = performance.now();
    termina(desenha(b, 'parado', 0.6, undefined, w, h));
    const t2 = performance.now();
    js.push(t1 - t0);
    total.push(t2 - t0);
    for (let i = 0; i < 3; i++) {
      await quadroNovo();
      desenha(b, 'parado', 0.6 + i * 0.016, undefined, w, h);
    }
  }
  b.dispose();
  return { js, total };
}
