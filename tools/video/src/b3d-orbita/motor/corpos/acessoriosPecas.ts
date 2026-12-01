// Acessórios do corpo "Peças" (25/11/2026). pecas.ts monta o corpo e chama montaAcessoriosPecas no FIM
// (braços e pernas já montados), com tudo o que um acessório precisa saber das peças: a superfície do
// tronco e onde fica a cintura, a peça do quadril (no dividido), o sino da saia, a gola, os antebraços e
// os ombros. Quem desenha um acessório novo mexe só aqui.
//
// Espaços: o tronco mora no grupo 'peito' (filho da espinha, mesma origem dela: a cintura do rig); o
// quadril e o sino moram nos quadris (rig.hips). Um acessório pendurado no grupo da peça acompanha a
// pose sozinho (a espinha dobra o tronco inteiro).
//
// A régua é a de brinquedo colecionável — costura pontilhada, ilhós, rebite, zíper com puxador, bolso com
// aba, brilho bem colocado — com o detalhe PINTADO na textura e poucas peças 3D pequenas, SEM contorno
// (miúdas com contorno viram borrão preto). A máquina que sustenta isso (25/11, revisão):
//  - ATLAS: todo acessório do boneco pinta numa textura só de 512 (faixas que repetem em cima, quadros
//    embaixo). Antes uma mochila sozinha levava 8 texturas.
//  - ASSENTO: tudo que encosta no corpo é modelado em coordenadas locais e assentado na peça (a face de
//    dentro abraça a superfície, a de fora fica rígida): a mesma mochila serve no inteiro, no dividido,
//    no forte e no bicho.
//  - RELEVO: fita e corrente passam POR CIMA do que já está na peça (gola virada, aro do capuz, cordões).
//  - LOD: a corrente troca os elos por um fio liso quando o elo fica menor que uns 3 px (no avatar de
//    72 px os elos viravam pontilhado sujo); o chaveiro some quando vira 3 pixels de cor.
//  - PENDURA: o que pende (as mangas da blusa amarrada, o corpo dela atrás) gira com a gravidade a cada
//    quadro, sem nunca entrar na peça.
//
// O que tem (Look):
//  - pulso: relogio | pulseira | smartwatch — no antebraço esquerdo; se ele for robótico, no direito.
//  - colar: corrente | perolas | medalha | fone — em U: rente atrás, abaixo da borda da tampa de pele (não
//    há pescoço), caindo no peito na frente.
//  - costas: mochila | bolsa (transversal: a alça cruza o peito e a bolsa fica no quadril esquerdo).
//  - quadril: cinto | pochete | blusa | chaveiro — no tronco inteiro na linha do cós (tronco.yCos), no
//    dividido na peça do quadril, com saia no cós do sino. Aceita uma soma com '+' ("blusa+chaveiro",
//    "cinto+chaveiro"): o painel manda um só, as folhas mostram as combinações.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TAU, clamp, lerp, luma, mix, shade, smooth, torno, type Kit, type MatOpts, type Perfil } from '../kit';
import { raioEm } from '../roupa';
import type { Medidas } from '../corpo';
import type { Look } from '../tipos';

/** a superfície de uma peça (seixo), no espaço do grupo dela */
export type SuperficiePeca = {
  /** o grupo onde a peça mora: o acessório entra nele e acompanha a pose */
  grupo: THREE.Object3D;
  /** ponto da superfície. s: 0 = polo de baixo, 1 = topo. th: 0 = frente, π = costas, +π/2 = o lado esquerdo dele (+X) */
  ponto: (s: number, th: number, o: THREE.Vector3) => THREE.Vector3;
  /** a normal pra fora no mesmo (s, th), unitária */
  normal: (s: number, th: number, o: THREE.Vector3) => THREE.Vector3;
  /** o s que passa na altura y (espaço do grupo). No seixo a altura só depende de s: th não muda nada */
  sDeY: (y: number, th?: number) => number;
  /** a seção na altura y, do eixo até a superfície: meia-largura de lado (W), frente (F) e costas (B) */
  secao: (y: number) => { W: number; F: number; B: number };
  /**
   * a linha da cintura (onde o cinto vai), espaço do grupo. Tronco inteiro: o meio do cós pintado; com
   * saia, a boca dela (onde ela abraça o tronco). Tronco dividido: a barra da roupa de cima (a cintura
   * de verdade é a do quadril); com saia, o encontro com o sino (aproximado). Quadril: o meio do cós.
   * Sino: logo abaixo da boca (inteiro) ou do topo (dividido).
   */
  yCos: number;
  /** a altura do polo de baixo e a do topo da peça (no tronco, o topo é a gola) */
  yBase: number;
  yTopo: number;
};

/** a peça do antebraço de um lado */
export type Antebraco = {
  /** o grupo da peça (filho do cotovelo; no braço forte é achatado em Z). No robótico, o próprio cotovelo */
  seg: THREE.Object3D;
  /** o perfil de torno da peça, em volta de Y no espaço de seg: o raio numa altura é raioEm(perfil, y) */
  perfil: Perfil;
  /** a ponta de baixo da peça (perto da bolinha do punho), no espaço de seg; o pulso fica logo acima */
  yF: number;
  /** a manga longa cobre o antebraço (o punho canelado engrossa a ponta: afaste mais) */
  coberto: boolean;
  /** braço robótico (manopla facetada de metal) */
  robo: boolean;
};

export type CtxAcessoriosPecas = {
  K: Kit;
  M: Medidas;
  L: Look;
  rig: Record<string, THREE.Object3D>;
  /** a cor da pele (no bicho, a base da pelagem: use K.pele pra sair com a textura) */
  pele: string;
  /** o vão entre as peças (0 no 'unidos') */
  vao: number;
  /** membros presos ('unidos') ou flutuando */
  unidos: boolean;
  /** o tronco: a peça inteira (inteiro = true, o padrão) ou o peito do dividido; grupo = 'peito' */
  tronco: SuperficiePeca & { inteiro: boolean };
  /** a peça do quadril do tronco dividido (onde o cinto vai); null no inteiro e com saia */
  quadril: SuperficiePeca | null;
  /**
   * o sino da saia ou do vestido (nos dois troncos), nos quadris; null sem saia. No tronco inteiro a boca
   * dele é aberta e abraça o tronco (o tronco continua por dentro): o cinto da saia vai em sino.yCos
   */
  sino: SuperficiePeca | null;
  /** o buraco da gola, no grupo do tronco: a altura do plano e os raios de lado (rx) e de frente (rz) */
  gola: { y: number; rx: number; rz: number };
  antebracos: { L: Antebraco; R: Antebraco };
  /** o centro da bola de cada ombro no espaço da espinha (= do tronco) e o raio dela (alça de mochila) */
  ombros: { L: THREE.Vector3; R: THREE.Vector3; raio: { L: number; R: number } };
  /** a roupa, pra combinar cor e saber o que cobre */
  roupa: { cima: string; baixo: string; cor: string; cor2: string; corBaixo: string; manga: 'curta' | 'longa' | 'nenhuma'; saia: boolean };
};

export function montaAcessoriosPecas(c: CtxAcessoriosPecas): void {
  ATLAS = null;
  RELEVOS = new Map();
  pulso(c);
  colar(c);
  if (c.L.costas === 'mochila') mochila(c);
  else if (c.L.costas === 'bolsa') bolsa(c);
  cintura(c);
  if (ATLAS) (ATLAS as Atlas).fecha();
  ATLAS = null;
  RELEVOS = new Map();
}

// ================================================================== cores

const OURO = '#f4c04e';
const PRATA = '#cdd1ea';
const GRAFITE = '#2b3050';
const PLASTICO = '#252840';
/** as cores de acessório (a paleta do elenco); quem escolhe pega a mais longe da roupa e da pele */
const PALETA = ['#ff8a3d', '#2ec4b6', '#7b5cff', '#ffc83d', '#ff6b7a', '#4dd0ff', '#3dd68c'];
/** o violeta da marca, aceso (o arco da tela do smartwatch) */
const VIOLETA_TELA = '#9a84ff';

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function distCor(a: string, b: string): number {
  const ca = new THREE.Color(a),
    cb = new THREE.Color(b);
  return Math.hypot(ca.r - cb.r, ca.g - cb.g, ca.b - cb.b) / Math.sqrt(3);
}
function corLonge(evita: string[], pal = PALETA): string {
  let best = pal[0],
    bd = -1;
  for (const p of pal) {
    const d = Math.min(...evita.map((e) => distCor(p, e)));
    if (d > bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}
/** o couro: caramelo na pele escura (o marrom sumia nela), marrom no resto */
const corCouro = (pele: string) => (luma(pele) < 0.4 ? '#c98b4c' : '#6b4026');
/** a costura: clara no escuro, escura no claro */
const linha = (cor: string) => (luma(cor) > 0.55 ? shade(cor, -0.32) : mix(cor, '#fff6e6', 0.55));
/** a cor de destaque da pessoa (a do elenco) */
const destaque = (c: CtxAcessoriosPecas) => c.L.corChapeu ?? (c.roupa.cor2 !== c.roupa.cor ? c.roupa.cor2 : '#7b5cff');

/** malha sem contorno (peça miúda) */
const miuda = (K: Kit, geo: THREE.BufferGeometry, cor: string, o: MatOpts = {}) => K.mesh(geo, cor, { ol: false, ...o });
function grupo(pai: THREE.Object3D, nome: string): THREE.Group {
  const g = new THREE.Group();
  g.name = nome;
  pai.add(g);
  return g;
}
/** dá nome a uma malha (as folhas miram nela) */
function nomeia<T extends THREE.Object3D>(o: T, nome: string): T {
  o.name = nome;
  return o;
}
/** bloquinho reto (puxador, terminal): miúdo demais pra canto redondo valer os triângulos */
const bloco = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** caixa arredondada barata (seg 1 = 3 por aresta) */
const caixa = (w: number, h: number, d: number, r: number, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));

// ================================================================== atlas (uma textura por boneco)

type Ctx2 = CanvasRenderingContext2D;
type Desenho = (g: Ctx2, W: number, H: number) => void;
/**
 * uma região do atlas: r = [u0, v0, u1, v1]. Faixa: repete ao longo de u (a malha leva u × ku) e ocupa
 * [v0, v1] na altura; quadro: a malha com uv em [0, 1]² cai inteira no retângulo.
 */
type Tx = { tex: THREE.Texture; r: [number, number, number, number]; faixa: boolean; ku: number };

let ATLAS: Atlas | null = null;
const atlas = () => (ATLAS ??= new Atlas());

class Atlas {
  static W = 512;
  static H = 512;
  c: HTMLCanvasElement;
  g: Ctx2;
  tex: THREE.CanvasTexture;
  /** as faixas descem do topo; os quadros sobem da base, em prateleiras */
  topo = 0;
  base = Atlas.H;
  px = 0;
  ph = 0;
  memo = new Map<string, Tx>();
  constructor() {
    this.c = document.createElement('canvas');
    this.c.width = Atlas.W;
    this.c.height = Atlas.H;
    this.g = this.c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.tex.wrapS = THREE.RepeatWrapping;
  }
  private pinta(x: number, y: number, w: number, h: number, draw: Desenho, wNat: number) {
    const g = this.g;
    for (let k = 0; k * wNat < w; k++) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x + k * wNat, y);
      draw(g, wNat, h);
      g.restore();
    }
  }
  /** estende as bordas da região pro respiro (o mipmap de longe não puxa a vizinha) */
  private estende(x: number, y: number, w: number, h: number, pad: number, lados: boolean) {
    const g = this.g,
      c = this.c;
    g.drawImage(c, x, y, w, 1, x, y - pad, w, pad);
    g.drawImage(c, x, y + h - 1, w, 1, x, y + h, w, pad);
    if (lados) {
      g.drawImage(c, x, y - pad, 1, h + 2 * pad, x - pad, y - pad, pad, h + 2 * pad);
      g.drawImage(c, x + w - 1, y - pad, 1, h + 2 * pad, x + w, y - pad, pad, h + 2 * pad);
    }
  }
  /** faixa que repete ao longo do comprimento: o desenho tem wNat de largura e se repete no atlas */
  faixa(chave: string, wNat: number, h: number, draw: Desenho): Tx {
    const hit = this.memo.get(chave);
    if (hit) return hit;
    const W = Atlas.W,
      H = Atlas.H,
      pad = 3;
    let tx: Tx;
    if (this.topo + h + 2 * pad > this.base - this.ph) tx = solta(wNat, h, draw, true);
    else {
      const y0 = this.topo + pad;
      this.pinta(0, y0, W, h, draw, wNat);
      this.estende(0, y0, W, h, pad, false);
      this.topo = y0 + h + pad;
      tx = { tex: this.tex, r: [0, 1 - (y0 + h - 0.5) / H, 1, 1 - (y0 + 0.5) / H], faixa: true, ku: wNat / W };
    }
    this.memo.set(chave, tx);
    return tx;
  }
  /** quadro (face de bolsa, mostrador): a malha com uv em [0, 1]² cai inteira nele */
  quadro(chave: string, w: number, h: number, draw: Desenho): Tx {
    const hit = this.memo.get(chave);
    if (hit) return hit;
    const W = Atlas.W,
      H = Atlas.H,
      pad = 3;
    if (this.px + w + 2 * pad > W) {
      this.base -= this.ph;
      this.px = 0;
      this.ph = 0;
    }
    const need = h + 2 * pad;
    let tx: Tx;
    if (this.base - need < this.topo) tx = solta(w, h, draw, false);
    else {
      const x0 = this.px + pad,
        y0 = this.base - pad - h;
      this.pinta(x0, y0, w, h, draw, w);
      this.estende(x0, y0, w, h, pad, true);
      this.px += w + 2 * pad;
      this.ph = Math.max(this.ph, need);
      tx = { tex: this.tex, r: [(x0 + 0.5) / W, 1 - (y0 + h - 0.5) / H, (x0 + w - 0.5) / W, 1 - (y0 + 0.5) / H], faixa: false, ku: 1 };
    }
    this.memo.set(chave, tx);
    return tx;
  }
  fecha() {
    this.tex.needsUpdate = true;
  }
}

/** quando o atlas lota: uma textura avulsa (não deve acontecer nos looks do elenco) */
function solta(w: number, h: number, draw: Desenho, faixa: boolean): Tx {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (faixa) t.wrapS = THREE.RepeatWrapping;
  return { tex: t, r: [0, 0, 1, 1], faixa, ku: 1 };
}

/** leva o uv da malha pra região do atlas (cada geometria uma vez só) e devolve a textura */
function usaTx(geo: THREE.BufferGeometry, tx: Tx): THREE.Texture {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const [u0, v0, u1, v1] = tx.r;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    if (tx.faixa) uv.setXY(i, u * tx.ku, v0 + v * (v1 - v0));
    else uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  uv.needsUpdate = true;
  return tx.tex;
}
/** malha texturizada pelo atlas (branca: a cor vem da textura; corBase = a cor do tecido) */
function malha(K: Kit, geo: THREE.BufferGeometry, tx: Tx, corBase: string, o: MatOpts = {}): THREE.Mesh {
  return K.mesh(geo, '#ffffff', { map: usaTx(geo, tx), corBase, ...o });
}

// ================================================================== desenhos (pro atlas)

/**
 * Toda fita sai do varre() com a FACE DE FORA em v ∈ [0,3; 0,7] (a seção é remapeada), então um desenho
 * serve pra qualquer largura e espessura.
 */
const FACE0 = 0.3,
  FACE1 = 0.7;
const linhasFace = (H: number): [number, number] => [(1 - FACE1) * H, (1 - FACE0) * H];

/** fita (cinto, alça): a face de fora com costura pontilhada nas duas bordas e o chanfro um tom abaixo */
function txFita(cor: string, o: { costura?: boolean; meio?: string } = {}): Tx {
  return atlas().faixa(`fita|${cor}|${o.costura}|${o.meio}`, 128, 40, (g, W, H) => {
    g.fillStyle = shade(cor, -0.08);
    g.fillRect(0, 0, W, H);
    const [y0, y1] = linhasFace(H);
    g.fillStyle = cor;
    g.fillRect(0, y0 + 1, W, y1 - y0 - 2);
    if (o.meio) {
      g.fillStyle = o.meio;
      g.fillRect(0, lerp(y0, y1, 0.36), W, (y1 - y0) * 0.28);
    }
    if (o.costura !== false) {
      g.fillStyle = linha(cor);
      for (const k of [0.17, 0.83]) {
        const yy = lerp(y0, y1, k);
        for (let x = 0; x < W; x += 16) {
          g.beginPath();
          g.roundRect(x + 3, yy - 1.1, 9, 2.2, 1.1);
          g.fill();
        }
      }
    }
  });
}

/** lona (as faces da caixa arredondada): o chanfro da borda e a costura num retângulo recuado. Sem trama */
function txLona(cor: string, inset = 0.17): Tx {
  return atlas().quadro(`lona|${cor}|${inset}`, 128, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const b = 7;
    g.fillStyle = shade(cor, -0.06);
    g.fillRect(0, 0, W, b);
    g.fillRect(0, H - b, W, b);
    g.fillRect(0, 0, b, H);
    g.fillRect(W - b, 0, b, H);
    const i = inset * W;
    g.save();
    g.strokeStyle = linha(cor);
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.setLineDash([5, 4]);
    g.beginPath();
    g.roundRect(i, i, W - 2 * i, H - 2 * i, 9);
    g.stroke();
    g.restore();
  });
}

/**
 * zíper: a fita escura e os dentes GRANDES de metal se encaixando no meio, em dois tons (o de cima mais
 * claro); de perto lê dente, de longe uma linha de metal (o xadrez miúdo de antes lia fita xadrez)
 */
function txZiper(fitaCor: string, dente: string): Tx {
  return atlas().faixa(`ziper|${fitaCor}|${dente}`, 32, 32, (g, W, H) => {
    g.fillStyle = fitaCor;
    g.fillRect(0, 0, W, H);
    const [y0, y1] = linhasFace(H);
    const m = (y0 + y1) / 2;
    g.fillStyle = dente;
    g.beginPath();
    g.roundRect(2, y0 + 1, W / 2 - 3, m - y0 + 2, 2);
    g.fill();
    g.fillStyle = shade(dente, -0.2);
    g.beginPath();
    g.roundRect(W / 2 + 1, m - 2, W / 2 - 3, y1 - m + 1, 2);
    g.fill();
    // o vinco do encaixe
    g.fillStyle = shade(fitaCor, 0.05);
    g.fillRect(0, m - 0.5, W, 1);
  });
}

/** canelado (boca de bolso, punho, barra): os gomos atravessando o comprimento */
function txRibana(cor: string): Tx {
  return atlas().faixa(`ribana|${cor}`, 32, 16, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.fillStyle = shade(cor, -0.1);
    for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 3, H);
  });
}

/** tricô (as mangas enroladas da blusa): canelado fino ao longo e um tom de sombra */
function txTrico(cor: string): Tx {
  return atlas().faixa(`trico|${cor}`, 64, 32, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.fillStyle = shade(cor, -0.07);
    for (let y = 2; y < H; y += 6) g.fillRect(0, y, W, 2);
  });
}

// ================================================================== geometria: varredura e superfície

type Trilha = { p: THREE.Vector3[]; n: THREE.Vector3[] };
type Forma3 = (x: number, y: number, z: number) => THREE.Vector3;

/**
 * Seção de retângulo arredondado (meias medidas hw ao lado, ht na espessura): o ponto e a normal no
 * perímetro, f de 0 a 1 começando no MEIO DA FACE DE DENTRO (−n), então a face de fora fica em f = 0,5.
 */
function secaoRet(hw: number, ht: number, rcK = 0.92) {
  const rc = Math.min(hw, ht) * rcK;
  const a = hw - rc,
    b = ht - rc,
    q = (rc * Math.PI) / 2;
  const seg: { len: number; f: (t: number) => [number, number, number, number] }[] = [
    { len: a, f: (t) => [t * a, -ht, 0, -1] },
    { len: q, f: (t) => arco(a, -b, -Math.PI / 2 + (t * Math.PI) / 2) },
    { len: 2 * b, f: (t) => [hw, -b + 2 * b * t, 1, 0] },
    { len: q, f: (t) => arco(a, b, (t * Math.PI) / 2) },
    { len: 2 * a, f: (t) => [a - 2 * a * t, ht, 0, 1] },
    { len: q, f: (t) => arco(-a, b, Math.PI / 2 + (t * Math.PI) / 2) },
    { len: 2 * b, f: (t) => [-hw, b - 2 * b * t, -1, 0] },
    { len: q, f: (t) => arco(-a, -b, Math.PI + (t * Math.PI) / 2) },
    { len: a, f: (t) => [-a + t * a, -ht, 0, -1] },
  ];
  function arco(cx: number, cy: number, an: number): [number, number, number, number] {
    return [cx + rc * Math.cos(an), cy + rc * Math.sin(an), Math.cos(an), Math.sin(an)];
  }
  const L = seg.reduce((s, x) => s + x.len, 0);
  return {
    L,
    /** a meia-largura da face de fora, em fração do perímetro */
    face: (a + q * 0.5) / L,
    at(f: number): [number, number, number, number] {
      let d = clamp(f, 0, 1) * L;
      for (const s of seg) {
        if (d <= s.len + 1e-9) return s.f(s.len > 0 ? d / s.len : 0);
        d -= s.len;
      }
      return seg[seg.length - 1].f(1);
    },
  };
}

/**
 * Varre a seção ao longo de uma trilha: a largura (hw) fica no plano da superfície, perpendicular ao
 * caminho, e a espessura (ht) na normal. u = comprimento / uLen (a textura repete), v = o perímetro com a
 * face de fora levada pra [FACE0, FACE1]. largura(t) escala só a largura; escala(t), as duas.
 */
function varre(
  tr: Trilha,
  hw: number,
  ht: number,
  o: { fechada?: boolean; ns?: number; uLen?: number; tampa?: boolean; largura?: (t: number) => number; escala?: (t: number) => number; rcK?: number } = {},
): THREE.BufferGeometry {
  const ns = o.ns ?? 12;
  const sec = secaoRet(hw, ht, o.rcK);
  const fc = clamp(sec.face, 0.02, 0.48);
  const vSec = (f: number) => {
    const d = f - 0.5,
      a = Math.abs(d);
    const k = a <= fc ? (a / fc) * (0.5 - FACE0) : 0.5 - FACE0 + ((a - fc) / (0.5 - fc)) * FACE0;
    return 0.5 + Math.sign(d) * k;
  };
  const P = tr.p,
    Nn = tr.n;
  const n = P.length;
  const fechada = !!o.fechada;
  const rows = fechada ? n + 1 : n;
  const uLen = o.uLen ?? 0.05;
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const T = V(),
    N = V(),
    B = V(),
    q = V(),
    m = V();
  let acc = 0;
  const frames: { T: THREE.Vector3; N: THREE.Vector3; B: THREE.Vector3 }[] = [];
  for (let r = 0; r < rows; r++) {
    const i = r % n;
    if (r > 0) acc += P[i].distanceTo(P[(r - 1) % n]);
    const ip = fechada ? (i - 1 + n) % n : Math.max(0, i - 1);
    const inx = fechada ? (i + 1) % n : Math.min(n - 1, i + 1);
    T.subVectors(P[inx], P[ip]).normalize();
    N.copy(Nn[i]).addScaledVector(T, -Nn[i].dot(T)).normalize();
    B.crossVectors(T, N);
    frames.push({ T: T.clone(), N: N.clone(), B: B.clone() });
    const t = fechada ? r / n : i / Math.max(1, n - 1);
    const e = o.escala ? o.escala(t) : 1;
    const k = (o.largura ? o.largura(t) : 1) * e;
    for (let j = 0; j <= ns; j++) {
      const [sb, sn, nb, nn] = sec.at(j / ns);
      q.copy(P[i])
        .addScaledVector(B, sb * k)
        .addScaledVector(N, sn * e);
      pos.push(q.x, q.y, q.z);
      m.copy(B)
        .multiplyScalar(nb / Math.max(0.2, k / e))
        .addScaledVector(N, nn)
        .normalize();
      nor.push(m.x, m.y, m.z);
      uv.push(acc / uLen, vSec(j / ns));
    }
  }
  const C = ns + 1;
  for (let r = 0; r < rows - 1; r++)
    for (let j = 0; j < ns; j++) {
      const a = r * C + j,
        b = a + 1,
        c2 = a + C,
        d = c2 + 1;
      idx.push(a, b, d, a, d, c2);
    }
  orienta(idx, pos, nor, 0, idx.length);
  if (!fechada && o.tampa) {
    for (const [r, sinal] of [
      [0, -1],
      [rows - 1, 1],
    ] as const) {
      const f = frames[r];
      const c0 = pos.length / 3;
      pos.push(P[r].x, P[r].y, P[r].z);
      nor.push(f.T.x * sinal, f.T.y * sinal, f.T.z * sinal);
      uv.push(uv[r * C * 2], 0.5);
      const ini = idx.length;
      for (let j = 0; j < ns; j++) idx.push(c0, r * C + j, r * C + j + 1);
      orienta(idx, pos, nor, ini, idx.length, c0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** vira os triângulos de [ini, fim) se o primeiro aponta contra a normal do vértice de referência */
function orienta(idx: number[], pos: number[], nor: number[], ini: number, fim: number, ref?: number) {
  if (fim <= ini) return;
  const pa = (k: number) => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  let soma = 0;
  // vota com alguns triângulos (o primeiro pode ser degenerado)
  for (let t = ini; t < Math.min(fim, ini + 60); t += 3) {
    const a = pa(idx[t]),
      b = pa(idx[t + 1]),
      c = pa(idx[t + 2]);
    const fn = new THREE.Vector3().crossVectors(b.sub(a), c.sub(a));
    const r = ref ?? idx[t];
    soma += fn.x * nor[r * 3] + fn.y * nor[r * 3 + 1] + fn.z * nor[r * 3 + 2];
  }
  if (soma < 0)
    for (let t = ini; t < fim; t += 3) {
      const x = idx[t + 1];
      idx[t + 1] = idx[t + 2];
      idx[t + 2] = x;
    }
}

/**
 * deforma uma geometria por uma função de ponto e leva as normais junto (pela jacobiana numérica): o
 * estufado almofadado ganha luz de almofada, não fica com a normal da caixa
 */
function deforma(geo: THREE.BufferGeometry, f: Forma3) {
  const pa = geo.attributes.position as THREE.BufferAttribute;
  const na = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const n = V();
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i),
      y = pa.getY(i),
      z = pa.getZ(i);
    if (na) {
      normalF(f, x, y, z, [na.getX(i), na.getY(i), na.getZ(i)], n);
      na.setXYZ(i, n.x, n.y, n.z);
    }
    const p = f(x, y, z);
    pa.setXYZ(i, p.x, p.y, p.z);
  }
  pa.needsUpdate = true;
  if (na) na.needsUpdate = true;
}
const J = new THREE.Matrix3();
/** a normal n levada pela deformação f no ponto (x, y, z) */
function normalF(f: Forma3, x: number, y: number, z: number, n: [number, number, number], o = V()): THREE.Vector3 {
  const e = 1e-4;
  const f0 = f(x, y, z);
  const a = f(x + e, y, z).sub(f0).divideScalar(e),
    b = f(x, y + e, z).sub(f0).divideScalar(e),
    c = f(x, y, z + e).sub(f0).divideScalar(e);
  J.set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z);
  J.invert().transpose();
  return o.set(n[0], n[1], n[2]).applyMatrix3(J).normalize();
}

/** ponto na superfície a uma altura e ângulo, empurrado `off` pela normal */
function naPeca(sup: SuperficiePeca, y: number, th: number, off: number, o = V(), n?: THREE.Vector3): THREE.Vector3 {
  const s = sup.sDeY(y);
  sup.ponto(s, th, o);
  const nn = sup.normal(s, th, n ?? V());
  return o.addScaledVector(nn, off);
}

/** um anel (ou arco) em volta da peça na altura y */
function anelNa(sup: SuperficiePeca, y: number, off: number, n = 96, th0 = 0, th1 = TAU, fechado = true): Trilha {
  const s = sup.sDeY(y);
  const p: THREE.Vector3[] = [],
    nn: THREE.Vector3[] = [];
  const cnt = fechado ? n : n + 1;
  for (let i = 0; i < cnt; i++) {
    const th = lerp(th0, th1, i / n);
    const q = sup.ponto(s, th, V());
    const nr = sup.normal(s, th, V());
    p.push(q.addScaledVector(nr, off));
    nn.push(nr);
  }
  return { p, n: nn };
}

/** o s que fica a uma distância d (andando pela superfície) da boca da gola, no ângulo th */
function sDaGola(sup: SuperficiePeca, th: number, d: number): number {
  const a = sup.ponto(1, th, V()),
    b = V();
  let s = 1,
    acc = 0;
  const ds = 0.0035;
  while (s > 0.25) {
    sup.ponto(s - ds, th, b);
    const dd = a.distanceTo(b);
    if (acc + dd >= d) return s - (ds * (d - acc)) / Math.max(1e-9, dd);
    acc += dd;
    a.copy(b);
    s -= ds;
  }
  return s;
}

/** projeção no ponto mais perto da superfície (grade + refino) */
const GRADES = new WeakMap<object, { pts: Float32Array; S: number; T: number }>();
function projeta(sup: SuperficiePeca, P: THREE.Vector3): { s: number; th: number } {
  let g = GRADES.get(sup.ponto);
  const S = 48,
    Tn = 96;
  if (!g) {
    const pts = new Float32Array((S + 1) * Tn * 3);
    const q = V();
    for (let i = 0; i <= S; i++)
      for (let j = 0; j < Tn; j++) {
        sup.ponto(i / S, (j / Tn) * TAU, q);
        const k = (i * Tn + j) * 3;
        pts[k] = q.x;
        pts[k + 1] = q.y;
        pts[k + 2] = q.z;
      }
    g = { pts, S, T: Tn };
    GRADES.set(sup.ponto, g);
  }
  let best = Infinity,
    bi = 0,
    bj = 0;
  for (let i = 0; i <= S; i++)
    for (let j = 0; j < Tn; j++) {
      const k = (i * Tn + j) * 3;
      const d = (g.pts[k] - P.x) ** 2 + (g.pts[k + 1] - P.y) ** 2 + (g.pts[k + 2] - P.z) ** 2;
      if (d < best) {
        best = d;
        bi = i;
        bj = j;
      }
    }
  let s = bi / S,
    th = (bj / Tn) * TAU,
    ds = 1 / S,
    dt = TAU / Tn;
  const q = V();
  for (let it = 0; it < 9; it++) {
    let bs = s,
      bt = th;
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1]) {
        const s2 = clamp(s + a * ds, 0, 1),
          t2 = th + b * dt;
        const d = sup.ponto(s2, t2, q).distanceToSquared(P);
        if (d < best) {
          best = d;
          bs = s2;
          bt = t2;
        }
      }
    s = bs;
    th = bt;
    ds *= 0.5;
    dt *= 0.5;
  }
  return { s, th };
}

/** a altura de P acima da superfície (pela normal do ponto mais perto) e esse ponto/normal */
function acima(sup: SuperficiePeca, P: THREE.Vector3, S = V(), N = V()): number {
  const pr = projeta(sup, P);
  sup.ponto(pr.s, pr.th, S);
  sup.normal(pr.s, pr.th, N);
  return V().subVectors(P, S).dot(N);
}

// ---------------------------------------------------------------- relevo (o que já está na peça)

/** a altura (pela normal n, perto de S até `raio`) do que já está deitado na peça: gola virada, aro do capuz, cordões */
type Relevo = (S: THREE.Vector3, n: THREE.Vector3, raio: number) => number;
let RELEVOS = new Map<THREE.Object3D, Relevo>();
function relevoDe(sup: SuperficiePeca, hMax = 0.03): Relevo {
  const hit = RELEVOS.get(sup.grupo);
  if (hit) return hit;
  const g = sup.grupo;
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const CEL = 0.025;
  const mapa = new Map<string, number[]>();
  const chave = (x: number, y: number, z: number) => `${Math.floor(x / CEL)}|${Math.floor(y / CEL)}|${Math.floor(z / CEL)}`;
  const p = V();
  const visita = (o: THREE.Object3D) => {
    if (o !== g) {
      // a própria peça, a tampa de pele, os acessórios e os contornos não contam
      if (o.name.startsWith('acc-') || o.name.startsWith('pecas-') || o.name === 'topo-corpo' || o.userData.outline) return;
      const me = o as THREE.Mesh;
      if (me.isMesh && !(me as THREE.InstancedMesh).isInstancedMesh && me.geometry?.attributes.position) {
        const pa = me.geometry.attributes.position as THREE.BufferAttribute;
        m.multiplyMatrices(inv, o.matrixWorld);
        const passo = Math.max(1, Math.floor(pa.count / 2500));
        for (let i = 0; i < pa.count; i += passo) {
          p.fromBufferAttribute(pa, i).applyMatrix4(m);
          const k = chave(p.x, p.y, p.z);
          let l = mapa.get(k);
          if (!l) mapa.set(k, (l = []));
          l.push(p.x, p.y, p.z);
        }
      }
    }
    o.children.forEach(visita);
  };
  visita(g);
  const d = V();
  const r: Relevo = (S, n, raio) => {
    let h = 0;
    const R = raio + hMax;
    const i0 = Math.floor((S.x - R) / CEL),
      i1 = Math.floor((S.x + R) / CEL),
      j0 = Math.floor((S.y - R) / CEL),
      j1 = Math.floor((S.y + R) / CEL),
      k0 = Math.floor((S.z - R) / CEL),
      k1 = Math.floor((S.z + R) / CEL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          const l = mapa.get(`${i}|${j}|${k}`);
          if (!l) continue;
          for (let t = 0; t < l.length; t += 3) {
            d.set(l[t] - S.x, l[t + 1] - S.y, l[t + 2] - S.z);
            const hn = d.dot(n);
            if (hn <= 0 || hn > hMax || hn <= h) continue;
            if (d.lengthSq() - hn * hn < raio * raio) h = hn;
          }
        }
    return h;
  };
  RELEVOS.set(g, r);
  return r;
}

/** máximo numa janela e depois a média nela (a fita sobe ANTES do relevo e desce depois, sem degrau) */
function suavizaMax(a: number[], w: number, fechada: boolean): number[] {
  const n = a.length;
  const at = (i: number) => (fechada ? a[((i % n) + n) % n] : a[clamp(i, 0, n - 1)]);
  const mx = a.map((_, i) => {
    let m = -Infinity;
    for (let k = -w; k <= w; k++) m = Math.max(m, at(i + k));
    return m;
  });
  const at2 = (i: number) => (fechada ? mx[((i % n) + n) % n] : mx[clamp(i, 0, n - 1)]);
  return mx.map((_, i) => {
    let s = 0;
    for (let k = -w; k <= w; k++) s += at2(i + k);
    return s / (2 * w + 1);
  });
}

/**
 * Uma fita deitada na peça passando pelas guias: a curva suave entre elas, cada ponto PROJETADO na
 * superfície e empurrado `off` pela normal (e por cima do relevo, se vier `rel`).
 */
function fitaNaPeca(
  sup: SuperficiePeca,
  guias: THREE.Vector3[],
  n: number,
  off: number | ((t: number) => number),
  rel?: { R: Relevo; hw: number; ht: number },
  tenso = 0,
): Trilha {
  const cur = new THREE.CatmullRomCurve3(guias, false, 'centripetal');
  const pts = cur.getSpacedPoints(n - 1);
  const S: THREE.Vector3[] = [],
    nn: THREE.Vector3[] = [],
    os: number[] = [];
  pts.forEach((g, i) => {
    const t = i / (n - 1);
    const { s, th } = projeta(sup, g);
    const nr = sup.normal(s, th, V());
    const q = sup.ponto(s, th, V());
    const o0 = typeof off === 'number' ? off : off(t);
    S.push(q);
    nn.push(nr);
    os.push(rel ? Math.max(o0, rel.R(q, nr, rel.hw) + rel.ht + 0.0015) : o0);
  });
  // TENSA (26/11, o relevo do tronco): uma alça esticada passa POR CIMA dos vales (entre os lobos do
  // busto, sob o peito) em vez de mergulhar neles — a distância ao eixo vira o envelope de cima dela
  if (tenso > 0) {
    const rad = S.map((q) => Math.hypot(q.x, q.z));
    const env = suavizaMax(rad, tenso, false);
    rad.forEach((r, i) => (os[i] += Math.max(0, env[i] - r)));
  }
  const o2 = rel || tenso > 0 ? suavizaMax(os, 2, false) : os;
  return { p: S.map((q, i) => q.addScaledVector(nn[i], o2[i])), n: nn };
}

/** o ponto da superfície na altura y, do lado x (frente ou costas): acha o th pela largura */
function noLado(sup: SuperficiePeca, y: number, x: number, frente: boolean): THREE.Vector3 {
  const s = sup.sDeY(y);
  const q = V();
  const W = Math.abs(sup.ponto(s, Math.PI / 2, q).x);
  const alvo = clamp(x, -W * 0.995, W * 0.995);
  // frente: th em [−π/2, π/2] (x cresce com th); costas: th em [π/2, 3π/2] (x decresce)
  let a = frente ? -Math.PI / 2 : Math.PI / 2,
    b = frente ? Math.PI / 2 : (3 * Math.PI) / 2;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    const xm = sup.ponto(s, m, q).x;
    if (frente ? xm < alvo : xm > alvo) a = m;
    else b = m;
  }
  return sup.ponto(s, (a + b) / 2, V());
}

/**
 * ASSENTO: põe um objeto modelado em coordenadas locais (x ao longo da peça no sentido do th, y pra
 * cima, z pra fora a partir da superfície) em cima da peça. A face de dentro (z = 0) abraça a
 * superfície; quanto mais pra fora, mais rígido (k vai de kMin a kMax), então a bolsa encosta e não
 * entorta. Tudo é empurrado pra fora se cair dentro da peça.
 */
type Assento = {
  ponto: (x: number, y: number, z: number, o?: THREE.Vector3) => THREE.Vector3;
  normal: (nx: number, ny: number, nz: number, x: number, y: number, z: number, o?: THREE.Vector3) => THREE.Vector3;
  aplica: (geo: THREE.BufferGeometry) => THREE.BufferGeometry;
};
function assento(sup: SuperficiePeca, th0: number, y0: number, gap: number, kMin: number, kMax: number, prof: number): Assento {
  const s0 = sup.sDeY(y0);
  // comprimento de arco ao longo do th, na altura do centro
  const NA = 241,
    span = 2.6;
  const ths: number[] = [],
    arc: number[] = [];
  const a = V(),
    b = V();
  for (let i = 0; i < NA; i++) ths.push(th0 - span + (2 * span * i) / (NA - 1));
  const mid = (NA - 1) / 2;
  arc[mid] = 0;
  for (let i = mid + 1; i < NA; i++) arc[i] = arc[i - 1] + sup.ponto(s0, ths[i], a).distanceTo(sup.ponto(s0, ths[i - 1], b));
  for (let i = mid - 1; i >= 0; i--) arc[i] = arc[i + 1] - sup.ponto(s0, ths[i], a).distanceTo(sup.ponto(s0, ths[i + 1], b));
  const thDeX = (x: number) => {
    if (x <= arc[0]) return ths[0];
    if (x >= arc[NA - 1]) return ths[NA - 1];
    let lo = 0,
      hi = NA - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (arc[m] < x) lo = m;
      else hi = m;
    }
    return lerp(ths[lo], ths[hi], (x - arc[lo]) / Math.max(1e-9, arc[hi] - arc[lo]));
  };
  // o quadro rígido no centro: normal horizontal (o objeto pende na vertical)
  const O = sup.ponto(s0, th0, V());
  const N0 = sup.normal(s0, th0, V());
  N0.y = 0;
  N0.normalize();
  const T0 = new THREE.Vector3().crossVectors(UP, N0).normalize();
  const cacheS = new Map<number, number>();
  const sDe = (y: number) => {
    const k = Math.round(y * 4000);
    let s = cacheS.get(k);
    if (s === undefined) cacheS.set(k, (s = sup.sDeY(k / 4000)));
    return s;
  };
  const P = V(),
    Nn = V(),
    R = V(),
    T = V(),
    U = V();
  const kDe = (z: number) => lerp(kMin, kMax, clamp(z / prof, 0, 1));
  const quadro = (x: number, y: number) => {
    const th = thDeX(x);
    const s = sDe(y0 + y);
    sup.ponto(s, th, P);
    sup.normal(s, th, Nn);
    return th;
  };
  const ponto = (x: number, y: number, z: number, o = V()) => {
    quadro(x, y);
    const k = kDe(z);
    o.copy(P).addScaledVector(Nn, gap + z);
    R.copy(O)
      .addScaledVector(T0, x)
      .addScaledVector(UP, y)
      .addScaledVector(N0, gap + z);
    return o.lerp(R, k);
  };
  const normal = (nx: number, ny: number, nz: number, x: number, y: number, z: number, o = V()) => {
    quadro(x, y);
    const k = kDe(z);
    T.crossVectors(UP, Nn).normalize();
    U.crossVectors(Nn, T).normalize();
    o.copy(T).multiplyScalar(nx).addScaledVector(U, ny).addScaledVector(Nn, nz);
    R.copy(T0).multiplyScalar(nx).addScaledVector(UP, ny).addScaledVector(N0, nz);
    return o.lerp(R, k).normalize();
  };
  const aplica = (geo: THREE.BufferGeometry) => {
    const pa = geo.attributes.position as THREE.BufferAttribute,
      na = geo.attributes.normal as THREE.BufferAttribute;
    const q = V(),
      m = V();
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i),
        y = pa.getY(i),
        z = pa.getZ(i);
      normal(na.getX(i), na.getY(i), na.getZ(i), x, y, z, m);
      ponto(x, y, z, q);
      foraDaPeca(sup, q, gap * 0.5);
      pa.setXYZ(i, q.x, q.y, q.z);
      na.setXYZ(i, m.x, m.y, m.z);
    }
    pa.needsUpdate = true;
    na.needsUpdate = true;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  };
  return { ponto, normal, aplica };
}

/**
 * quanto mover o grupo `g` na direção `dir` (espaço do pai) pra que os pontos (locais de g) fiquem fora
 * da peça com folga, medido pela normal no ponto mais perto
 */
function semEntrar(sup: SuperficiePeca, locais: THREE.Vector3[], g: THREE.Object3D, dir: THREE.Vector3, folga: number): number {
  g.updateMatrix();
  const w = locais.map((p) => p.clone().applyMatrix4(g.matrix));
  const q = V();
  let t = 0;
  for (let it = 0; it < 40; it++) {
    let ok = true;
    for (const p of w) {
      q.copy(p).addScaledVector(dir, t);
      if (acima(sup, q) < folga) {
        ok = false;
        break;
      }
    }
    if (ok) return t;
    t += 0.002;
  }
  return t;
}

/** se o ponto caiu dentro da peça (na horizontal), empurra pra fora até a folga */
function foraDaPeca(sup: SuperficiePeca, P: THREE.Vector3, folga: number) {
  if (P.y <= sup.yBase + 0.01 || P.y >= sup.yTopo - 0.01) return;
  const s = sup.sDeY(P.y);
  const alvo = Math.atan2(P.x, P.z);
  // o th da seção que aponta pro mesmo lado (a superelipse não é um círculo)
  let a = alvo - 0.6,
    b = alvo + 0.6;
  const q = V();
  for (let i = 0; i < 24; i++) {
    const m = (a + b) / 2;
    sup.ponto(s, m, q);
    let d = Math.atan2(q.x, q.z) - alvo;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (d < 0) a = m;
    else b = m;
  }
  sup.ponto(s, (a + b) / 2, q);
  const r = Math.hypot(q.x, q.z) + folga,
    rp = Math.hypot(P.x, P.z);
  if (rp < r && rp > 1e-6) {
    P.x *= r / rp;
    P.z *= r / rp;
  }
}

/**
 * o estufado de uma caixa (z em [0, d]): a face de fora almofadada, mais no meio; embaixo > 0 deixa o
 * fundo mais cheio (a pochete pende)
 */
function estufado(w: number, h: number, d: number, k: number, embaixo = 0): Forma3 {
  return (x, y, z) => {
    const f = clamp((z - d * 0.35) / (d * 0.65), 0, 1);
    const bx = Math.max(0, 1 - ((2 * x) / w) ** 2),
      by = Math.max(0, 1 - ((2 * y) / h) ** 2);
    const ey = 1 + embaixo * clamp(-y / (h / 2), -1, 1);
    return new THREE.Vector3(x, y, z + k * f * bx * by * ey + (z - d / 2) * (ey - 1) * 0.5 * f);
  };
}

/**
 * o ponto do contorno de um retângulo arredondado (meias medidas W2, H2, canto r) na direção `ang`, e a
 * normal pra fora dele: [x, y, nx, ny]
 */
function contornoRet(W2: number, H2: number, r: number, ang: number): [number, number, number, number] {
  const dx = Math.cos(ang),
    dy = Math.sin(ang);
  const dentro = (x: number, y: number) => {
    const ex = Math.max(0, Math.abs(x) - (W2 - r)),
      ey = Math.max(0, Math.abs(y) - (H2 - r));
    return Math.abs(x) <= W2 && Math.abs(y) <= H2 && ex * ex + ey * ey <= r * r;
  };
  let a = 0,
    b = Math.hypot(W2, H2) * 1.1;
  for (let i = 0; i < 40; i++) {
    const m = (a + b) / 2;
    if (dentro(dx * m, dy * m)) a = m;
    else b = m;
  }
  const x = dx * a,
    y = dy * a;
  const ex = Math.max(0, Math.abs(x) - (W2 - r)) * Math.sign(x),
    ey = Math.max(0, Math.abs(y) - (H2 - r)) * Math.sign(y);
  const l = Math.hypot(ex, ey);
  return l > 1e-6 ? [x, y, ex / l, ey / l] : Math.abs(x) / W2 > Math.abs(y) / H2 ? [x, y, Math.sign(x), 0] : [x, y, 0, Math.sign(y)];
}

/** a altura da face de fora de uma caixa arredondada (centrada em x,y; z em [0, d]) num ponto (x, y) */
function zFora(w: number, h: number, d: number, r: number, x: number, y: number): number {
  const dx = Math.max(0, Math.abs(x) - (w / 2 - r)),
    dy = Math.max(0, Math.abs(y) - (h / 2 - r));
  return d - r + Math.sqrt(Math.max(0, r * r - dx * dx - dy * dy));
}

/** retângulo arredondado num Path/Shape */
function retArred(p: THREE.Path, x: number, y: number, w: number, h: number, r: number) {
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
}
const extruda = (sh: THREE.Shape | THREE.Shape[], depth: number, bevel: number, curva = 4) =>
  new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curva });

function estrela(R: number, r: number, n = 5): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? r : R;
    if (i === 0) s.moveTo(rr * Math.cos(a), rr * Math.sin(a));
    else s.lineTo(rr * Math.cos(a), rr * Math.sin(a));
  }
  s.closePath();
  return s;
}

/** chave: cabeça redonda com furo e a haste com dentes; o furo fica em (0, 0), a haste desce */
function chaveGeo(k: number): THREE.ExtrudeGeometry {
  const cab = new THREE.Shape();
  cab.absarc(0, -0.009 * k, 0.0085 * k, 0, TAU, false);
  const furo = new THREE.Path();
  furo.absarc(0, -0.006 * k, 0.0026 * k, 0, TAU, true);
  cab.holes.push(furo);
  const h = new THREE.Shape();
  const P: [number, number][] = [
    [-0.0028, -0.014],
    [0.0028, -0.014],
    [0.0028, -0.024],
    [0.0049, -0.026],
    [0.0028, -0.028],
    [0.0049, -0.031],
    [0.0028, -0.033],
    [0.0045, -0.036],
    [0.0028, -0.039],
    [0, -0.043],
    [-0.0028, -0.04],
  ];
  P.forEach(([x, y], i) => (i ? h.lineTo(x * k, y * k) : h.moveTo(x * k, y * k)));
  h.closePath();
  const g = extruda([cab, h], 0.0026 * k, 0.0007 * k, 6);
  g.translate(0, 0, -0.0013 * k);
  return g;
}

/** InstancedMesh de miudezas (contas, elos, pérolas): uma chamada de desenho só */
function instancias(K: Kit, geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]): THREE.InstancedMesh {
  K.geos.add(geo);
  const m = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((x, i) => m.setMatrixAt(i, x));
  m.instanceMatrix.needsUpdate = true;
  m.userData.ol = false;
  m.frustumCulled = false;
  return m;
}

/** o quadro (x ao longo, y pra cima, z pra fora) do assento num ponto local, como matriz de rotação */
function quadroLocal(A: Assento, x: number, y: number, z: number): THREE.Matrix4 {
  const n = A.normal(0, 0, 1, x, y, z),
    up = A.normal(0, 1, 0, x, y, z);
  up.addScaledVector(n, -up.dot(n)).normalize();
  const xx = V().crossVectors(up, n).normalize();
  return new THREE.Matrix4().makeBasis(xx, up, n);
}

/** o quadro da superfície em (s, th): x ao longo do th, y subindo pela superfície, z a normal */
function quadroSup(sup: SuperficiePeca, s: number, th: number): THREE.Matrix4 {
  const n = sup.normal(s, th, V());
  const a = sup.ponto(s, th + 0.01, V()).sub(sup.ponto(s, th - 0.01, V())).normalize();
  const up = V().crossVectors(n, a).normalize();
  return new THREE.Matrix4().makeBasis(a, up, n);
}

/** retângulo arredondado vazado (fivela): o vão do meio deixa a fita passar */
function molduraShape(w: number, h: number, barra: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  retArred(s, -w / 2, -h / 2, w, h, r);
  const furo = new THREE.Path();
  retArred(furo, -w / 2 + barra, -h / 2 + barra, w - 2 * barra, h - 2 * barra, Math.max(0.0006, r - barra * 0.6));
  s.holes.push(furo);
  return s;
}

// ---------------------------------------------------------------- LOD (pelo tamanho na tela)

/**
 * O material que só aparece quando `tam` (metros) ocupa entre min e max PIXELS na tela. O tamanho do
 * pixel sai das derivadas da posição de vista no próprio fragmento (não depende da câmera nem do
 * viewport), então a troca acontece certa no avatar de 72 px, no corpo inteiro e no close.
 */
function matLod(K: Kit, hex: string, o: MatOpts, tam: number, min: number, max = 1e6): THREE.Material {
  const base = K.mat(hex, o);
  const chave = `lod|${base.uuid}|${tam}|${min}|${max}`;
  const hit = K.mats.get(chave);
  if (hit) return hit;
  const m = base.clone();
  const antes = base.onBeforeCompile;
  const chaveBase = base.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => {
    antes.call(base, sh, r);
    sh.uniforms.uLod = { value: new THREE.Vector3(tam, min, max) };
    sh.fragmentShader = sh.fragmentShader.replace(
      'void main() {',
      `uniform vec3 uLod;
void main() {
  {
    float wpp = max(abs(dFdx(vViewPosition.x)), abs(dFdy(vViewPosition.y)));
    float px = uLod.x / max(wpp, 1e-7);
    if (px < uLod.y || px >= uLod.z) discard;
  }`,
    );
  };
  m.customProgramCacheKey = () => chaveBase + '|lod';
  K.mats.set(chave, m);
  return m;
}
function malhaLod(K: Kit, geo: THREE.BufferGeometry, hex: string, o: MatOpts, tam: number, min: number, max = 1e6): THREE.Mesh {
  K.geos.add(geo);
  const m = new THREE.Mesh(geo, matLod(K, hex, o, tam, min, max));
  m.userData.ol = false;
  return m;
}

// ---------------------------------------------------------------- pendura (gravidade por quadro)

/**
 * O grupo g (com a origem no pivô) gira pra pender com a gravidade a cada quadro, sem entrar na peça:
 * `fora` = a direção pra fora da peça no pivô (espaço do pai). O que entraria na peça é cortado; o resto
 * da gravidade entra com o peso k (pano tem um pouco de corpo). As malhas desenham antes das outras
 * (renderOrder −1), então o contorno delas, que vem depois, já pega a pose nova.
 */
function pendura(g: THREE.Group, fora: THREE.Vector3, k = 0.85) {
  const f = fora.clone().normalize();
  const qp = new THREE.Quaternion(),
    q = new THREE.Quaternion(),
    tp = V(),
    ts = V(),
    alvo = V(),
    d = V();
  const BAIXO = new THREE.Vector3(0, -1, 0);
  const atualiza = () => {
    const pai = g.parent;
    if (!pai) return;
    pai.updateWorldMatrix(true, false);
    pai.matrixWorld.decompose(tp, qp, ts);
    alvo.set(0, -1, 0).applyQuaternion(qp.invert());
    d.subVectors(alvo, BAIXO);
    const df = d.dot(f);
    if (df < 0) d.addScaledVector(f, -df);
    alvo.copy(BAIXO).add(d).normalize();
    q.setFromUnitVectors(BAIXO, alvo);
    g.quaternion.identity().slerp(q, k);
    g.updateMatrixWorld(true);
  };
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.onBeforeRender = atualiza;
      o.renderOrder = -1;
    }
  });
}

// ================================================================== pulso

/** o maior raio (em volta de Y) das malhas do antebraço perto da altura y: o punho canelado da manga longa */
function raioMedido(seg: THREE.Object3D, y: number): number {
  let r = 0;
  const p = V();
  for (const o of seg.children) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || o.name.startsWith('acc-')) continue;
    m.updateMatrix();
    const pa = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      p.fromBufferAttribute(pa, i).applyMatrix4(m.matrix);
      if (Math.abs(p.y - y) < 0.006) r = Math.max(r, Math.hypot(p.x, p.z));
    }
  }
  return r;
}

/** relógio, pulseira ou smartwatch no antebraço esquerdo (se ele for robótico, no direito) */
function pulso(c: CtxAcessoriosPecas) {
  const { K, L } = c;
  const tipo = L.pulso;
  if (!tipo || tipo === 'nada') return;
  let lado: 'L' | 'R' = 'L';
  if (c.antebracos.L.robo) {
    if (c.antebracos.R.robo) return;
    lado = 'R';
  }
  const a = c.antebracos[lado];
  const s = lado === 'L' ? 1 : -1;
  const g = grupo(a.seg, 'acc-pulso');
  // na manga longa, no MEIO do punho canelado, por cima dele (na emenda punho/manga lia faixa da manga);
  // na pele, um tico acima da ponta
  const y = a.coberto ? a.yF + 0.021 : a.yF + 0.03;
  const r0 = a.coberto ? Math.max(raioEm(a.perfil, y), raioMedido(a.seg, y)) + 0.0012 : raioEm(a.perfil, y) + 0.0015;
  /** a pulseira (fita em anel) em volta do braço */
  const anelBraco = (yy: number, rIn: number, ht: number): Trilha => {
    const p: THREE.Vector3[] = [],
      n: THREE.Vector3[] = [];
    for (let i = 0; i < 48; i++) {
      const th = (i / 48) * TAU;
      const d = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
      p.push(d.clone().multiplyScalar(rIn + ht).setY(yy));
      n.push(d);
    }
    return { p, n };
  };
  /** a caixa do relógio: um grupo cujo +Y aponta pra fora do braço e o +X (o 3, a coroa) pra mão */
  const naFace = (dist: number) => {
    const q = new THREE.Group();
    q.position.set(s * dist, y, 0);
    q.rotation.z = -s * (Math.PI / 2);
    // no braço direito o giro sozinho deixava a coroa apontando pro cotovelo: meia volta no eixo dela
    if (s < 0) q.rotateY(Math.PI);
    g.add(q);
    return q;
  };

  if (tipo === 'relogio') {
    const ht = 0.0032,
      hw = a.coberto ? 0.0088 : 0.0102;
    const couro = corCouro(c.pele);
    const tr = anelBraco(y, r0, ht);
    g.add(malha(K, varre(tr, hw, ht, { fechada: true, uLen: TAU * (r0 + ht), ns: 10 }), txPulseiraRelogio(couro, s), couro, { ol: false }));
    // caixa com bisel, mostrador com ponteiros, coroa e as alças
    const Rc = 0.02,
      hc = 0.0095;
    const q = naFace(r0 + 2 * ht + hc / 2 - 0.001);
    const perfil: Perfil = [
      { y: -hc / 2, r: 0 },
      { y: -hc / 2, r: Rc * 0.82 },
      { y: -hc / 2 + 0.002, r: Rc },
      { y: hc / 2 - 0.0025, r: Rc },
      { y: hc / 2, r: Rc - 0.002 },
      { y: hc / 2, r: 0 },
    ];
    q.add(miuda(K, torno(perfil, 24, 8), OURO, { metal: true }));
    const bisel = miuda(K, new THREE.TorusGeometry(Rc - 0.0022, 0.002, 5, 28), shade(OURO, 0.06), { metal: true });
    bisel.rotation.x = Math.PI / 2;
    bisel.position.y = hc / 2;
    q.add(bisel);
    const geoM = new THREE.CircleGeometry(Rc - 0.0035, 28);
    const mostrador = malha(K, geoM, txMostrador(), '#fbf3e2', { ol: false });
    mostrador.rotation.x = -Math.PI / 2;
    mostrador.position.y = hc / 2 + 0.0004;
    q.add(mostrador);
    const coroa = miuda(K, new THREE.CylinderGeometry(0.003, 0.003, 0.005, 8), OURO, { metal: true });
    coroa.rotation.z = Math.PI / 2;
    coroa.position.set(Rc + 0.002, 0.0005, 0);
    q.add(coroa);
    for (const sz of [-1, 1])
      for (const sx of [-1, 1]) {
        const al = miuda(K, new THREE.BoxGeometry(0.004, 0.005, 0.008), OURO, { metal: true });
        al.position.set(sx * 0.0066, -0.0015, sz * (Rc + 0.002));
        q.add(al);
      }
  } else if (tipo === 'smartwatch') {
    // pulseira esportiva de silicone, mais fina (a grossa lia faixa da manga), na cor de destaque (se ela
    // some na manga ou na pele, a da paleta)
    const ht = 0.0036,
      hw = a.coberto ? 0.0084 : 0.0094;
    let cor = destaque(c);
    if (distCor(cor, a.coberto ? c.roupa.cor : c.pele) < 0.18) cor = corLonge([c.roupa.cor, c.pele]);
    const tr = anelBraco(y, r0, ht);
    g.add(malha(K, varre(tr, hw, ht, { fechada: true, uLen: TAU * (r0 + ht), ns: 10 }), txPulseiraSilicone(cor, s), cor, { ol: false }));
    const q = naFace(r0 + 2 * ht + 0.005 - 0.0012);
    q.add(miuda(K, new RoundedBoxGeometry(0.034, 0.01, 0.029, 2, 0.0048), '#2a2e4a'));
    // a tela: hora digital e UM arco de progresso no violeta da marca (os três anéis coloridos de antes
    // são a assinatura de um relógio de marca conhecida)
    const geoT = new THREE.PlaneGeometry(0.0268, 0.0228);
    const tela = malha(K, geoT, txTela(), '#05060f', { ol: false, emissive: 0.85 });
    tela.rotation.x = -Math.PI / 2;
    tela.position.y = 0.0051;
    q.add(tela);
    const botao = miuda(K, new THREE.CylinderGeometry(0.0026, 0.0026, 0.004, 8), cor);
    botao.rotation.z = Math.PI / 2;
    botao.position.set(0.0185, 0.0005, 0.005);
    q.add(botao);
  } else {
    // pulseira de contas ENFIADAS num cordão que encosta no braço: contas na cor da pessoa alternando
    // com a branca, espaçadores dourados entre elas e um pingente de estrela
    const cA = destaque(c),
      cB = '#f6f2ff';
    const rb = 0.0068,
      rs = 0.0036;
    const R = r0 + rb * 0.92;
    const n = Math.max(10, Math.round((TAU * R) / (2 * rb + 2 * rs - 0.001)));
    const big: THREE.Matrix4[] = [],
      bigB: THREE.Matrix4[] = [],
      small: THREE.Matrix4[] = [];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * TAU;
      (i % 3 === 2 ? bigB : big).push(new THREE.Matrix4().makeTranslation(R * Math.sin(th), y, R * Math.cos(th)));
      const t2 = ((i + 0.5) / n) * TAU;
      small.push(new THREE.Matrix4().makeTranslation(R * Math.sin(t2), y, R * Math.cos(t2)));
    }
    g.add(instancias(K, new THREE.SphereGeometry(rb, 8, 6), K.mat(cA), big));
    g.add(instancias(K, new THREE.SphereGeometry(rb, 8, 6), K.mat(cB), bigB));
    g.add(instancias(K, new THREE.CylinderGeometry(rs, rs, rs * 1.3, 8).rotateX(Math.PI / 2), K.mat(OURO, { metal: true }), small.map((m, i) => m.multiply(new THREE.Matrix4().makeRotationY(((i + 0.5) / n) * TAU + Math.PI / 2)))));
    // o cordão por dentro (aparece entre as contas)
    const cord = miuda(K, new THREE.TorusGeometry(R, 0.0013, 4, 40), shade(cA, -0.35));
    cord.rotation.x = Math.PI / 2;
    cord.position.y = y;
    g.add(cord);
    // o pingente: uma argolinha e a estrela, do lado de fora
    const argola = miuda(K, new THREE.TorusGeometry(0.0034, 0.001, 5, 12), OURO, { metal: true });
    argola.position.set(s * (R + rb * 0.5), y - rb - 0.002, 0);
    argola.rotation.y = Math.PI / 2;
    g.add(argola);
    const est = miuda(K, extruda(estrela(0.0082, 0.0037), 0.0022, 0.0006, 2), OURO, { metal: true });
    est.position.set(s * (R + rb * 0.6), y - rb - 0.0105, 0);
    est.rotation.y = s * (Math.PI / 2);
    g.add(est);
  }
}

/** a pulseira de couro do relógio: costura, os furos e o passador do lado de dentro do pulso */
function txPulseiraRelogio(cor: string, s: number): Tx {
  return atlas().faixa(`pulseira-rel|${cor}|${s}`, 256, 40, (g, W, H) => {
    g.fillStyle = shade(cor, -0.08);
    g.fillRect(0, 0, W, H);
    const [y0, y1] = linhasFace(H);
    g.fillStyle = cor;
    g.fillRect(0, y0 + 1, W, y1 - y0 - 2);
    g.fillStyle = linha(cor);
    for (const k of [0.16, 0.84])
      for (let x = 0; x < W; x += 10) g.fillRect(x + 2, lerp(y0, y1, k) - 1, 6, 2);
    // u = 0 é a frente do braço (+Z); o lado de dentro do pulso (onde a fivela fica) é o −s·X
    const uDentro = s > 0 ? 0.75 : 0.25;
    g.fillStyle = shade(cor, -0.45);
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.arc((uDentro + k * 0.035) * W, H / 2, 2.4, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#e8c46a';
    g.fillRect((uDentro + 0.11) * W - 3, y0, 6, y1 - y0);
    g.fillStyle = shade(cor, -0.18);
    g.fillRect((uDentro + 0.16) * W - 4, y0, 8, y1 - y0);
  });
}

/** a pulseira de silicone do smartwatch: lisa, com a fila de furos e o passador */
function txPulseiraSilicone(cor: string, s: number): Tx {
  return atlas().faixa(`pulseira-sil|${cor}|${s}`, 256, 40, (g, W, H) => {
    g.fillStyle = shade(cor, -0.06);
    g.fillRect(0, 0, W, H);
    const [y0, y1] = linhasFace(H);
    g.fillStyle = cor;
    g.fillRect(0, y0 + 1, W, y1 - y0 - 2);
    const uDentro = s > 0 ? 0.75 : 0.25;
    g.fillStyle = shade(cor, -0.42);
    for (let k = -4; k <= 3; k++) {
      g.beginPath();
      g.arc((uDentro + k * 0.024) * W, H / 2, 2, 0, TAU);
      g.fill();
    }
    g.fillStyle = shade(cor, -0.16);
    g.fillRect((uDentro + 0.13) * W - 5, y0, 10, y1 - y0);
    g.fillStyle = shade(cor, 0.25);
    g.fillRect(0, y0 + 2, W, 1.5);
  });
}

/** mostrador: marcas, ponteiros em 10h10, o segundo vermelho, a janelinha da data e o reflexo do vidro */
function txMostrador(): Tx {
  return atlas().quadro('mostrador', 96, 96, (g, W) => {
    const c = W / 2,
      R = W / 2;
    g.fillStyle = '#fbf3e2';
    g.fillRect(0, 0, W, W);
    g.strokeStyle = '#e6d6b4';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(c, c, R - 4, 0, TAU);
    g.stroke();
    g.fillStyle = '#2b2350';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const grosso = i % 3 === 0;
      g.save();
      g.translate(c, c);
      g.rotate(a);
      g.fillRect(-(grosso ? 2.6 : 1.3), -R + 9, grosso ? 5.2 : 2.6, grosso ? 12 : 7);
      g.restore();
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#2b2350';
    g.lineWidth = 1.5;
    g.fillRect(c + R * 0.42, c - 6, 13, 12);
    g.strokeRect(c + R * 0.42, c - 6, 13, 12);
    const ponteiro = (ang: number, len: number, w: number, cor: string) => {
      g.save();
      g.translate(c, c);
      g.rotate(ang);
      g.fillStyle = cor;
      g.beginPath();
      g.roundRect(-w / 2, -len, w, len + w, w / 2);
      g.fill();
      g.restore();
    };
    ponteiro((10.17 / 12) * TAU, R * 0.5, 6, '#2b2350');
    ponteiro((2 / 12) * TAU, R * 0.74, 4.5, '#2b2350');
    ponteiro((7.2 / 12) * TAU, R * 0.78, 1.8, '#ff5d7a');
    g.fillStyle = '#ff5d7a';
    g.beginPath();
    g.arc(c, c, 3.8, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(c, c, R * 0.72, Math.PI * 1.08, Math.PI * 1.38);
    g.stroke();
  });
}

/**
 * a tela do smartwatch (emissiva), GENÉRICA: a hora grande em branco e um arco só de progresso no violeta
 * da marca, com um coraçãozinho e o número embaixo. Nada de anéis concêntricos coloridos
 */
function txTela(): Tx {
  return atlas().quadro('tela', 112, 96, (g, W, H) => {
    g.fillStyle = '#2a2e4a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#05060f';
    g.beginPath();
    g.roundRect(4, 4, W - 8, H - 8, 16);
    g.fill();
    const cx = W / 2,
      cy = H / 2;
    // o arco: trilho apagado e o progresso aceso (75%), começando embaixo à esquerda
    g.lineCap = 'round';
    g.lineWidth = 6;
    g.strokeStyle = '#231f45';
    g.beginPath();
    g.arc(cx, cy, 36, Math.PI * 0.75, Math.PI * 2.25);
    g.stroke();
    g.strokeStyle = VIOLETA_TELA;
    g.beginPath();
    g.arc(cx, cy, 36, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * 0.72));
    g.stroke();
    // a hora
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 22px Manrope, sans-serif';
    g.fillText('10:09', cx, cy - 4);
    // o coraçãozinho e o número
    g.fillStyle = '#ff6b7a';
    const hx = cx - 10,
      hy = cy + 16;
    g.beginPath();
    g.arc(hx - 2.2, hy - 1, 2.6, 0, TAU);
    g.arc(hx + 2.2, hy - 1, 2.6, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(hx - 4.7, hy);
    g.lineTo(hx + 4.7, hy);
    g.lineTo(hx, hy + 5);
    g.closePath();
    g.fill();
    g.fillStyle = '#d9d4ff';
    g.font = '700 11px Manrope, sans-serif';
    g.fillText('72', cx + 6, hy + 1);
    // o reflexo do vidro
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(14, 26);
    g.lineTo(34, 11);
    g.stroke();
  });
}

// ================================================================== colar

function colar(c: CtxAcessoriosPecas) {
  const tipo = c.L.colar;
  if (!tipo || tipo === 'nada') return;
  const sup = c.tronco;
  const g = grupo(sup.grupo, 'acc-colar');
  if (tipo === 'fone') return fone(c, g);
  const rel = relevoDe(sup);
  /**
   * o U: a distância (andando pela cúpula) da boca da gola. Atrás fica RENTE e abaixo da borda da tampa
   * (de frente não aparece: era a auréola); dos lados passa colado na gola (como no pescoço) e na frente
   * desce pro peito
   */
  const desce = (dB: number, dF: number, p: number) => (th: number) => {
    const c = Math.cos(th);
    const dS = 0.02;
    return dS + (dF - dS) * Math.pow(Math.max(0, c), p) + (dB - dS) * Math.pow(Math.max(0, -c), 1.3);
  };
  const caminho = (d: (th: number) => number, off: number, raio: number, n = 120): Trilha => {
    const S: THREE.Vector3[] = [],
      N: THREE.Vector3[] = [],
      os: number[] = [];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * TAU;
      const s = sDaGola(sup, th, d(th));
      const q = sup.ponto(s, th, V()),
        nr = sup.normal(s, th, V());
      S.push(q);
      N.push(nr);
      // por cima da gola virada, do aro do capuz, dos cordões
      os.push(Math.max(off, rel(q, nr, raio) + off + 0.001));
    }
    const o2 = suavizaMax(os, 3, true);
    return { p: S.map((q, i) => q.addScaledVector(N[i], o2[i])), n: N };
  };
  if (tipo === 'perolas') {
    const r = 0.0104;
    const tr = caminho(desce(0.065, 0.19, 1.3), r * 0.78, r);
    const cur = new THREE.CatmullRomCurve3(tr.p, true, 'centripetal');
    const n = Math.floor(cur.getLength() / (2 * r + 0.0011));
    const mats: THREE.Matrix4[] = [];
    for (let i = 0; i < n; i++) {
      const p = cur.getPointAt(i / n);
      // a pérola do meio da frente um tico maior
      const k = 1 + 0.18 * Math.pow(Math.max(0, Math.cos((i / n) * TAU)), 40);
      mats.push(new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(k, k, k)));
    }
    const PEROLA = '#f8efe4';
    // de perto as pérolas uma a uma; menores que ~3 px, um fio liso cor de pérola (some com elegância)
    g.add(instancias(c.K, new THREE.IcosahedronGeometry(r, 1), matLod(c.K, PEROLA, {}, 2 * r, 3), mats));
    g.add(malhaLod(c.K, new THREE.TubeGeometry(cur, 72, r * 0.8, 5, true), PEROLA, {}, 2 * r, 0, 3));
    fecho(c, g, tr);
    return;
  }
  if (tipo === 'medalha') {
    // a corrente da medalha é fina e lisa (a medalha é a estrela): um fio de ouro que lê em qualquer tamanho
    const tr = caminho(desce(0.065, 0.2, 1.3), 0.0032, 0.004);
    const cur = new THREE.CatmullRomCurve3(tr.p, true, 'centripetal');
    g.add(miuda(c.K, new THREE.TubeGeometry(cur, 96, 0.0021, 5, true), OURO, { metal: true }));
    fecho(c, g, tr);
    medalha(c, g, tr);
    return;
  }
  const R = 0.0074,
    tubo = 0.0022;
  const tr = caminho(desce(0.065, 0.185, 1.3), 0.0055, R * 1.4);
  g.add(corrente(c.K, tr, R, tubo, OURO));
  fecho(c, g, tr);
}

/**
 * os elos alternando o plano (um em pé, um deitado), o elo oval ao longo do caminho. Quando o elo fica
 * menor que ~3 px na tela (avatar de 72 px, corpo inteiro de longe) os elos somem e entra um fio liso de
 * ouro mais claro: de longe a corrente é uma linha limpa, não um pontilhado sujo
 */
function corrente(K: Kit, tr: Trilha, R: number, tubo: number, cor: string): THREE.Group {
  const cur = new THREE.CatmullRomCurve3(tr.p, true, 'centripetal');
  const passo = R * 2.3;
  const n = Math.floor(cur.getLength() / passo / 2) * 2;
  const mats: THREE.Matrix4[] = [];
  const X = V(),
    Y = V(),
    Z = V();
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const p = cur.getPointAt(u);
    cur.getTangentAt(u, X);
    let bi = 0,
      bd = Infinity;
    tr.p.forEach((q, k) => {
      const d = q.distanceToSquared(p);
      if (d < bd) {
        bd = d;
        bi = k;
      }
    });
    const N = tr.n[bi].clone().addScaledVector(X, -tr.n[bi].dot(X)).normalize();
    if (i % 2) Y.copy(N);
    else Y.crossVectors(N, X).normalize();
    Z.crossVectors(X, Y).normalize();
    const m = new THREE.Matrix4().makeBasis(X.clone().multiplyScalar(1.55), Y, Z);
    m.setPosition(p);
    mats.push(m);
  }
  const out = new THREE.Group();
  const LIM = 3.2;
  out.add(instancias(K, new THREE.TorusGeometry(R, tubo, 4, 6), matLod(K, cor, { metal: true }, 2 * R, LIM), mats));
  out.add(malhaLod(K, new THREE.TubeGeometry(cur, 64, R * 0.62, 4, true), shade(cor, 0.14), { metal: true }, 2 * R, 0, LIM));
  return out;
}

/** o fecho atrás (mosquetão) */
function fecho(c: CtxAcessoriosPecas, g: THREE.Group, tr: Trilha) {
  const i = Math.round(tr.p.length / 2);
  const p = tr.p[i],
    n = tr.n[i];
  const f = miuda(c.K, new THREE.CapsuleGeometry(0.0032, 0.007, 2, 6), OURO, { metal: true });
  f.position.copy(p).addScaledVector(n, 0.0015);
  const t = tr.p[(i + 1) % tr.p.length].clone().sub(tr.p[i - 1]).normalize();
  f.quaternion.setFromUnitVectors(UP, t);
  g.add(f);
}

/** a medalha pendurada no ponto mais baixo da frente, deitada no peito: disco com aro e estrela em relevo */
function medalha(c: CtxAcessoriosPecas, g: THREE.Group, tr: Trilha) {
  const { K } = c;
  const sup = c.tronco;
  const Rm = 0.023;
  const p0 = tr.p[0];
  const { s: s0 } = projeta(sup, p0);
  const q = V(),
    a = sup.ponto(s0, 0, V());
  let s = s0,
    acc = 0;
  while (acc < Rm + 0.008 && s > 0.2) {
    sup.ponto(s - 0.003, 0, q);
    acc += q.distanceTo(a);
    a.copy(q);
    s -= 0.003;
  }
  const n = sup.normal(s, 0, V());
  const centro = sup.ponto(s, 0, V()).addScaledVector(n, 0.0045);
  const md = new THREE.Group();
  md.position.copy(centro);
  const cima = V().subVectors(p0, centro);
  cima.addScaledVector(n, -cima.dot(n)).normalize();
  const x = V().crossVectors(cima, n).normalize();
  md.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, cima, n));
  g.add(md);
  const disco = miuda(
    K,
    torno(
      [
        { y: -0.0022, r: 0 },
        { y: -0.0022, r: Rm - 0.0012 },
        { y: 0, r: Rm },
        { y: 0.0022, r: Rm - 0.0012 },
        { y: 0.0016, r: Rm - 0.0042 },
        { y: 0.0012, r: 0 },
      ],
      24,
      6,
    ),
    OURO,
    { metal: true },
  );
  disco.rotation.x = Math.PI / 2;
  md.add(disco);
  const est = miuda(K, extruda(estrela(Rm * 0.56, Rm * 0.24), 0.0018, 0.0006, 2), shade(OURO, 0.08), { metal: true });
  est.position.z = 0.0008;
  md.add(est);
  const alca = miuda(K, new THREE.TorusGeometry(0.0042, 0.0013, 5, 12), OURO, { metal: true });
  alca.position.set(0, Rm + 0.0035, 0);
  alca.rotation.y = Math.PI / 2;
  md.add(alca);
}

/**
 * Fone de ouvido grande em volta da gola, como fone pendurado no pescoço: as conchas em PÉ nos dois lados
 * da frente da gola (apoiadas na clavícula), a almofada olhando a gola e a concha pra fora e um tico pra
 * baixo; o arco passa rente por trás. Viradas pra frente, liam dois botões; deitadas no ombro, ombreira.
 */
function fone(c: CtxAcessoriosPecas, g: THREE.Group) {
  const { K } = c;
  const sup = c.tronco;
  const rel = relevoDe(sup);
  const k = 0.85;
  const thC = 0.7,
    dC = 0.026;
  let corA = destaque(c);
  if (distCor(corA, c.roupa.cor) < 0.25) corA = corLonge([c.roupa.cor, c.pele, c.roupa.cor2]);
  const corF = GRAFITE;
  const Rc = 0.0335 * k,
    hc = 0.016 * k;
  const topos: { p: THREE.Vector3; t: THREE.Vector3 }[] = [];
  for (const s of [1, -1]) {
    const th = s * thC;
    const ss = sDaGola(sup, th, dC);
    const B = sup.ponto(ss, th, V());
    const n = sup.normal(ss, th, V());
    // o eixo da concha (da almofada pra concha): quase de LADO (a almofada olha a gola, como no pescoço) e
    // um tico pra baixo. De frente a concha aparece de perfil, uma pílula em pé ao lado da gola; virada
    // pra frente ela lia olho de sapo
    const thE = s * 1.22;
    const eixo = new THREE.Vector3(Math.sin(thE), -0.2, Math.cos(thE)).normalize();
    const cg = new THREE.Group();
    cg.position.copy(B).addScaledVector(n, Rc * 0.92);
    cg.quaternion.setFromUnitVectors(UP, eixo);
    // empurra pela normal até a borda inteira da concha ficar fora da peça
    const borda: THREE.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      borda.push(new THREE.Vector3(0.033 * k * Math.cos(a), -hc, 0.033 * k * Math.sin(a)), new THREE.Vector3(0.033 * k * Math.cos(a), 0.009 * k, 0.033 * k * Math.sin(a)));
    }
    cg.position.addScaledVector(n, semEntrar(sup, borda, cg, n, 0.002));
    g.add(cg);
    const alm = K.mesh(new THREE.TorusGeometry(0.024 * k, 0.0092 * k, 6, 22), '#3c4266', { corBase: '#3c4266' });
    alm.rotation.x = Math.PI / 2;
    alm.position.y = -hc + 0.0092 * k;
    cg.add(alm);
    cg.add(
      K.mesh(
        torno(
          [
            { y: -hc + 0.01 * k, r: 0 },
            { y: -hc + 0.01 * k, r: 0.03 * k },
            { y: -hc + 0.014 * k, r: Rc },
            { y: 0.004 * k, r: Rc },
            { y: 0.009 * k, r: 0.029 * k },
            { y: 0.009 * k, r: 0 },
          ],
          22,
          8,
        ),
        corA,
      ),
    );
    const tampa = miuda(K, new THREE.CylinderGeometry(0.024 * k, 0.026 * k, 0.0035, 22), shade(corA, -0.14));
    tampa.position.y = 0.0102 * k;
    cg.add(tampa);
    const aro = miuda(K, new THREE.TorusGeometry(0.0258 * k, 0.0013, 4, 22), PRATA, { metal: true });
    aro.rotation.x = Math.PI / 2;
    aro.position.y = 0.0098 * k;
    cg.add(aro);
    // o garfo: o arco que abraça o alto da concha (é onde o arco do fone prende)
    const cima = V().copy(UP).addScaledVector(eixo, -UP.dot(eixo)).normalize();
    const topo = cg.position.clone().addScaledVector(cima, Rc + 0.0035);
    topos.push({ p: topo, t: cima });
    const garfo = miuda(K, new THREE.TorusGeometry(Rc + 0.002, 0.0022, 4, 16, Math.PI * 0.7), corF);
    garfo.position.copy(cg.position);
    garfo.quaternion.copy(cg.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    alinhaGarfo(garfo, cg, cima);
    g.add(garfo);
  }
  // o arco: das hastes no alto das conchas, por trás da gola, rente (e por cima do aro do capuz)
  const n = 72;
  const S: THREE.Vector3[] = [],
    N: THREE.Vector3[] = [],
    os: number[] = [];
  const hw = 0.0078,
    ht = 0.0038;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const th = thC + t * (TAU - 2 * thC);
    const ss = sDaGola(sup, th, 0.024);
    const q = sup.ponto(ss, th, V()),
      nr = sup.normal(ss, th, V());
    S.push(q);
    N.push(nr);
    os.push(Math.max(ht + 0.004, rel(q, nr, hw) + ht + 0.0022));
  }
  const o2 = suavizaMax(os, 3, false);
  const p: THREE.Vector3[] = [],
    nn: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w = Math.pow(Math.max(0, 1 - Math.min(t, 1 - t) / 0.2), 2);
    const tp = topos[t < 0.5 ? 0 : 1];
    const q = S[i].clone().addScaledVector(N[i], o2[i]);
    p.push(q.lerp(tp.p, Math.pow(w, 1.2)));
    nn.push(N[i].clone().lerp(tp.t, w).normalize());
  }
  const tr = { p, n: nn };
  g.add(malha(K, varre(tr, hw, ht, { uLen: 0.06, ns: 10 }), txFita(corF, { costura: false, meio: shade(corA, 0.05) }), corF));
  // as corrediças de metal perto das hastes
  for (const [a, b] of [
    [0.06, 0.12],
    [0.88, 0.94],
  ]) {
    const sub = { p: p.slice(Math.round(a * n), Math.round(b * n) + 1), n: nn.slice(Math.round(a * n), Math.round(b * n) + 1) };
    g.add(miuda(K, varre(sub, hw * 1.25, ht * 1.45, { tampa: true, ns: 8 }), PRATA, { metal: true }));
  }
}
/** gira o garfo (um arco de toro em volta do centro da concha) no plano dela até o meio dele ficar em `cima` */
function alinhaGarfo(garfo: THREE.Mesh, cg: THREE.Group, cima: THREE.Vector3) {
  // o meio do arco de um TorusGeometry de 0,7π fica em ang = 0,35π no plano XY dele
  const meio = new THREE.Vector3(Math.cos(Math.PI * 0.35), Math.sin(Math.PI * 0.35), 0).applyQuaternion(garfo.quaternion);
  const eixo = new THREE.Vector3(0, 1, 0).applyQuaternion(cg.quaternion);
  const a = V().copy(meio).addScaledVector(eixo, -meio.dot(eixo)).normalize();
  const b = V().copy(cima).addScaledVector(eixo, -cima.dot(eixo)).normalize();
  const ang = Math.atan2(V().crossVectors(a, b).dot(eixo), a.dot(b));
  garfo.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(eixo, ang));
}

// ================================================================== costas

/** a cintura onde moram os acessórios de baixo: o sino (saia), a peça do quadril (dividido) ou o tronco */
const supCintura = (c: CtxAcessoriosPecas) => c.sino ?? (!c.tronco.inteiro && c.quadril ? c.quadril : c.tronco);
const itensCintura = (L: Look) => (L.quadril ?? '').split('+').filter((x) => x && x !== 'nada');

/** a x por onde a alça passa no alto do ombro: entre a tampa da gola e a bola do ombro */
function xAlca(c: CtxAcessoriosPecas, s: number): number {
  const o = s > 0 ? c.ombros.L : c.ombros.R;
  const r = s > 0 ? c.ombros.raio.L : c.ombros.raio.R;
  return lerp(c.gola.rx, Math.abs(o.x) - r, 0.52);
}

/** um ponto local do assento passado pela forma: o ponto e a normal no espaço da peça */
function comForma(A: Assento, f: Forma3) {
  const P = (x: number, y: number, z: number) => {
    const q = f(x, y, z);
    return A.ponto(q.x, q.y, q.z);
  };
  const N = (x: number, y: number, z: number, n: [number, number, number] = [0, 0, 1]) => {
    const m = normalF(f, x, y, z, n);
    const q = f(x, y, z);
    return A.normal(m.x, m.y, m.z, q.x, q.y, q.z);
  };
  const trilha = (pts: [number, number, number][], n?: [number, number, number] | ((i: number) => [number, number, number])): Trilha => ({
    p: pts.map(([x, y, z]) => P(x, y, z)),
    n: pts.map(([x, y, z], i) => N(x, y, z, typeof n === 'function' ? n(i) : n)),
  });
  /** o quadro (x ao longo, y pra cima, z pra fora) num ponto local, como rotação */
  const quadro = (x: number, y: number, z: number) => {
    const n = N(x, y, z),
      up = N(x, y, z, [0, 1, 0]);
    up.addScaledVector(n, -up.dot(n)).normalize();
    return new THREE.Matrix4().makeBasis(V().crossVectors(up, n).normalize(), up, n);
  };
  return { P, N, trilha, quadro };
}

/**
 * Mochila: o corpo almofadado com o topo em DOMO e a base mais larga (a caixa de cantos chanfrados lia
 * lancheira), o bolso da frente com zíper, o zíper grande em arco por cima com dois puxadores, a alça de
 * mão no alto do domo, as fitas de amarrar e os bolsos dos lados com boca canelada. As alças passam entre
 * a gola e a bola do ombro (os braços flutuam: nunca ligam no braço).
 */
function mochila(c: CtxAcessoriosPecas) {
  const { K } = c;
  const sup = c.tronco;
  const g = grupo(sup.grupo, 'acc-mochila');
  const cor = corLonge([c.roupa.cor, c.roupa.corBaixo, c.pele, c.roupa.cor2]);
  const corAlca = shade(cor, -0.25);
  const rel = relevoDe(sup);
  const blusa = itensCintura(c.L).includes('blusa');
  const domo = 0.042;
  // o topo da caixa (o domo sobe dele): o pico aparece por cima dos ombros, a leitura clássica de mochila
  const yTop = c.gola.y - 0.05;
  const yBot = Math.max(sup.yCos + (blusa ? 0.034 : c.L.bicho ? 0.03 : -0.004), sup.yBase + 0.06, yTop - 0.42);
  const bh = yTop - yBot,
    y0 = (yTop + yBot) / 2;
  const sec = sup.secao(y0);
  // 25/11: a largura já seguia o tronco, a espessura não — no tronco enxuto a mochila ficava maior que a
  // peça e sobrava de 3/4. A espessura (e o estofado) acompanha a meia-largura (0,19 = o tronco de uma peça)
  const kD = clamp(sec.W / 0.19, 0.8, 1);
  const bw = Math.min(0.36, sec.W * 1.85),
    bd = 0.11 * kD,
    r = 0.05 * kD;
  const A = assento(sup, Math.PI, y0, 0.004, 0.55, 0.95, bd);
  /** a forma: um tico mais estreita em cima, o topo em domo e a frente almofadada */
  const forma: Forma3 = (x, y, z) => {
    const t = clamp(y / (bh / 2), -1, 1);
    const bx = Math.max(0, 1 - ((2 * x) / bw) ** 2);
    const fz = clamp((z - bd * 0.3) / (bd * 0.7), 0, 1);
    return new THREE.Vector3(x * (1 - 0.1 * Math.max(0, t)), y + domo * bx * smooth(-0.25, 1, t), z + 0.024 * kD * fz * bx * Math.max(0, 1 - t * t * 0.85));
  };
  const F = comForma(A, forma);
  const corpo = new RoundedBoxGeometry(bw, bh, bd, 4, r);
  corpo.translate(0, 0, bd / 2);
  deforma(corpo, forma);
  A.aplica(corpo);
  g.add(nomeia(malha(K, corpo, txLona(cor), cor), 'foco-mochila'));
  // o bolso da frente (de quem olha as costas): a face de trás deita na frente do corpo
  const pw = bw * 0.68,
    ph = bh * 0.4,
    pd = 0.03,
    py = -bh * 0.17;
  const zBolso = (x: number, yl: number, zl: number) => {
    const bx = Math.max(0, 1 - ((2 * x) / pw) ** 2),
      by = Math.max(0, 1 - ((2 * yl) / ph) ** 2);
    return zFora(bw, bh, bd, r, x, py + yl) - 0.008 + zl + pd / 2 + 0.006 * bx * by;
  };
  const fBolso: Forma3 = (x, yl, zl) => forma(x, py + yl, zBolso(x, yl, zl));
  const bolso = new RoundedBoxGeometry(pw, ph, pd, 2, 0.016);
  deforma(bolso, fBolso);
  A.aplica(bolso);
  const corB = shade(cor, -0.07);
  g.add(malha(K, bolso, txLona(corB, 0.12), corB));
  const FB = comForma(A, fBolso);
  const zip: [number, number, number][] = [];
  for (let i = 0; i <= 16; i++) zip.push([lerp(-pw / 2 + 0.018, pw / 2 - 0.018, i / 16), ph / 2 - 0.011, pd / 2 + 0.0025]);
  g.add(malha(K, varre(FB.trilha(zip), 0.0048, 0.0018, { uLen: 0.011, ns: 6 }), txZiper(PLASTICO, '#eeeaff'), PLASTICO, { ol: false }));
  puxador(c, g, FB.P(pw * 0.22, ph / 2 - 0.011, pd / 2 + 0.0045), FB.N(pw * 0.22, ph / 2 - 0.011, pd / 2), FB.N(pw * 0.22, ph / 2 - 0.011, pd / 2, [0, 1, 0]));
  // as duas fitas de amarrar descendo pela frente, por cima do bolso (estrutura de mochila de verdade)
  const zFace = (x: number, y: number) => {
    const noBolso = Math.abs(x) < pw / 2 - 0.004 && Math.abs(y - py) < ph / 2 - 0.004;
    return noBolso ? zBolso(x, y - py, pd / 2) : zFora(bw, bh, bd, r, x, y);
  };
  const txAlca = txFita(corAlca);
  for (const sx of [-1, 1]) {
    const x = sx * bw * 0.21;
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const y = lerp(bh / 2 - 0.045, -bh / 2 + 0.035, i / 16);
      pts.push([x, y, zFace(x, y) + 0.0026]);
    }
    g.add(malha(K, varre(F.trilha(pts), 0.0085, 0.0018, { uLen: 0.05, ns: 8, tampa: true }), txAlca, corAlca, { ol: false }));
    const pz = pts[1];
    const pm = miuda(K, bloco(0.022, 0.006, 0.004), PRATA, { metal: true });
    pm.position.copy(F.P(pz[0], pz[1], pz[2] + 0.002));
    pm.quaternion.setFromRotationMatrix(F.quadro(pz[0], pz[1], pz[2]));
    g.add(pm);
  }
  // os bolsos dos lados (garrafinha), com a boca canelada
  const corL = shade(cor, -0.12);
  for (const sx of [-1, 1]) {
    const sw = 0.03,
      sh = bh * 0.36,
      sd = bd * 0.72;
    const cx = sx * (bw / 2 + sw / 2 - 0.013),
      cy = -bh / 2 + sh / 2 + 0.014;
    const lado = new RoundedBoxGeometry(sw, sh, sd, 1, 0.012);
    deforma(lado, (x, y, z) => forma(cx + x, cy + y, bd * 0.5 + z));
    A.aplica(lado);
    g.add(malha(K, lado, txLona(corL, 0.2), corL));
    const boca: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) boca.push([sx * (bw / 2 + sw - 0.014), cy + sh / 2 - 0.004, lerp(bd * 0.5 - sd / 2 + 0.008, bd * 0.5 + sd / 2 - 0.008, i / 8)]);
    g.add(malha(K, varre(F.trilha(boca, [sx, 0, 0]), 0.0045, 0.0028, { uLen: 0.012, ns: 8, tampa: true }), txRibana(shade(corL, -0.05)), corL, { ol: false }));
  }
  // o zíper grande em arco por cima do corpo (passa pelo domo), de um lado ao outro, e os dois puxadores
  const zMeio = bd * 0.5;
  const arcoZ: [number, number, number][] = [],
    nZ: [number, number, number][] = [];
  for (let i = 0; i <= 34; i++) {
    const ang = Math.PI * (1.1 - (1.2 * i) / 34);
    const q = contornoRet(bw / 2, bh / 2, r, ang);
    arcoZ.push([q[0] + q[2] * 0.0016, q[1] + q[3] * 0.0016, zMeio]);
    nZ.push([q[2], q[3], 0]);
  }
  g.add(malha(K, varre(F.trilha(arcoZ, (i) => nZ[i]), 0.0052, 0.0019, { uLen: 0.011, ns: 6 }), txZiper(PLASTICO, '#eeeaff'), PLASTICO, { ol: false }));
  for (const sx of [-0.04, 0.034]) {
    const pz = F.P(sx, bh / 2 + 0.003, zMeio);
    const nz = F.N(sx, bh / 2, zMeio, [0, 1, 0]);
    const nf = F.N(sx, bh / 2, zMeio, [0, 0, 1]);
    const t = miuda(K, bloco(0.008, 0.004, 0.013), PRATA, { metal: true });
    t.position.copy(pz);
    t.quaternion.setFromUnitVectors(UP, nz);
    g.add(t);
    const aba = miuda(K, bloco(0.0065, 0.0025, 0.024), PRATA, { metal: true });
    aba.position.copy(pz).addScaledVector(nf, 0.013).addScaledVector(nz, -0.004);
    aba.quaternion.copy(t.quaternion);
    g.add(aba);
  }
  // a alça de mão no alto do domo, perto das costas: fita dobrada em arco (a face larga pra fora do arco)
  const zM = bd * 0.3;
  const pM: THREE.Vector3[] = [],
    nM: THREE.Vector3[] = [];
  const topoD = forma(0, bh / 2, zM).y;
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * (i / 14);
    const x = 0.034 * Math.cos(a);
    const yb = forma(x, bh / 2, zM).y - 0.004;
    const yy = lerp(yb, topoD + 0.024, Math.sin(a));
    pM.push(A.ponto(x, yy, zM));
    nM.push(A.normal(Math.cos(a), Math.sin(a), 0, x, yy, zM));
  }
  g.add(malha(K, varre({ p: pM, n: nM }, 0.0085, 0.003, { tampa: true, ns: 8 }), txAlca, corAlca, { ol: false }));

  // ---- as alças: do alto da mochila, por cima do ombro (entre a gola e a bola do ombro, sem tocar o
  // braço que flutua), descendo na frente até o regulador; dali uma fita fina passa por baixo do braço
  // e volta pro canto de baixo da mochila. Por cima da gola virada e do aro do capuz (relevo).
  const yT = c.gola.y;
  const yReg = yT - 0.2;
  const hw = 0.0195,
    ht = 0.006;
  const txFina = txFita(PLASTICO);
  for (const s of [1, -1]) {
    const xc = xAlca(c, s);
    const guias = [
      noLado(sup, yTop - 0.08, s * bw * 0.26, false),
      noLado(sup, yT - 0.05, s * xc * 0.95, false),
      new THREE.Vector3(s * xc, yT + 0.01, -0.005),
      noLado(sup, yT - 0.05, s * xc * 0.97, true),
      noLado(sup, yReg + 0.04, s * xc * 0.86, true),
      noLado(sup, yReg, s * xc * 0.82, true),
    ];
    const tr = fitaNaPeca(sup, guias, 34, ht + 0.003, { R: rel, hw, ht });
    g.add(malha(K, varre(tr, hw, ht, { uLen: 0.05, ns: 8, tampa: true, largura: (t) => lerp(0.85, 1.05, Math.sin(Math.PI * clamp(t * 1.3, 0, 1))) }), txAlca, corAlca));
    const fim = tr.p[tr.p.length - 1],
      nf = tr.n[tr.n.length - 1];
    const reg = miuda(K, caixa(0.03, 0.016, 0.008, 0.003), PLASTICO);
    reg.position.copy(fim).addScaledVector(nf, 0.003);
    const tg = V().subVectors(fim, tr.p[tr.p.length - 3]).normalize();
    reg.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(tg, nf).normalize(), tg, nf));
    g.add(reg);
    const yL = yReg - 0.025;
    const lado = sup.ponto(sup.sDeY(yL), s * (Math.PI / 2), V());
    const baixo = [fim.clone(), noLado(sup, yL + 0.005, s * Math.abs(fim.x) * 1.15, true), lado, noLado(sup, yBot + 0.05, s * bw * 0.36, false)];
    const trB = fitaNaPeca(sup, baixo, 24, 0.0035);
    g.add(malha(K, varre(trB, 0.0105, 0.0022, { uLen: 0.05, ns: 8 }), txFina, PLASTICO, { ol: false }));
    const pont = fitaNaPeca(sup, [fim.clone().addScaledVector(tg, 0.008), noLado(sup, fim.y - 0.05, fim.x * 1.02, true)], 8, 0.0055);
    g.add(miuda(K, varre(pont, 0.0095, 0.0018, { tampa: true, ns: 8 }), PLASTICO));
    const term = miuda(K, bloco(0.02, 0.007, 0.004), PRATA, { metal: true });
    term.position.copy(pont.p[pont.p.length - 1]).addScaledVector(pont.n[pont.n.length - 1], 0.0012);
    term.quaternion.copy(reg.quaternion);
    g.add(term);
  }
  // a tira do peito com a fivela no meio
  const ySt = yT - 0.13;
  const xs = (s: number) => s * Math.abs(noLado(sup, ySt, s * xAlca(c, s) * 0.9, true).x);
  const tPeito = fitaNaPeca(sup, [noLado(sup, ySt, xs(1), true), noLado(sup, ySt, 0, true), noLado(sup, ySt, xs(-1), true)], 16, ht * 2 + 0.006, { R: rel, hw: 0.0075, ht: ht * 2 + 0.004 });
  g.add(miuda(K, varre(tPeito, 0.0075, 0.0018, { uLen: 0.05, tampa: true, ns: 8 }), PLASTICO));
  const k = Math.round(tPeito.p.length / 2);
  const fiv = tPeito.p[k],
    nfv = tPeito.n[k];
  for (const [dx, w, corP] of [
    [-0.009, 0.02, PLASTICO],
    [0.011, 0.016, shade(cor, -0.05)],
  ] as const) {
    const f = miuda(K, caixa(w, 0.017, 0.007, 0.0025), corP);
    f.position.copy(fiv).addScaledVector(nfv, 0.004);
    f.position.x += dx;
    g.add(f);
  }
}

/** puxador de zíper: o cursor e a aba pendurada (metal), no ponto p com a normal n e o "pra cima" up */
function puxador(c: CtxAcessoriosPecas, g: THREE.Group, p: THREE.Vector3, n: THREE.Vector3, up0: THREE.Vector3) {
  const { K } = c;
  const up = up0.clone().addScaledVector(n, -up0.dot(n)).normalize();
  const xx = V().crossVectors(up, n).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, up, n));
  const cur = miuda(K, bloco(0.011, 0.008, 0.005), PRATA, { metal: true });
  cur.position.copy(p);
  cur.quaternion.copy(q);
  g.add(cur);
  const aba = miuda(K, bloco(0.0062, 0.017, 0.0024), PRATA, { metal: true });
  aba.position.copy(p).addScaledVector(up, -0.011).addScaledVector(n, 0.0028);
  aba.quaternion.copy(q);
  g.add(aba);
}

/**
 * Bolsa transversal: a bolsa no quadril esquerdo (de quem veste), adiantada, a alça por cima do ombro
 * direito cruzando o peito e as costas na diagonal. Lona com a ABA de couro que sai da borda de cima,
 * dobra por cima dela e cobre ~55% da frente, com o bico em V curto e o fecho de metal nele; os argolões
 * onde a alça prende. A alça sai de cada argolão já na direção em que segue (sem quina).
 */
function bolsa(c: CtxAcessoriosPecas) {
  const { K } = c;
  const sup = c.tronco;
  const g = grupo(sup.grupo, 'acc-bolsa');
  const rel = relevoDe(sup);
  const cor = corLonge([c.roupa.cor, c.roupa.corBaixo, c.pele]);
  const couro = corCouro(c.pele);
  const bw = 0.156,
    bh = 0.112,
    bd = 0.05,
    r = 0.02;
  // bem adiantada: a mão que balança na corrida passa POR FORA dela
  const th0 = 0.74;
  let yc = sup.yCos - 0.004;
  if (c.roupa.saia && c.sino) yc = sup.yCos + bh / 2 + 0.016;
  yc = Math.max(yc, sup.yBase + bh / 2 + 0.03);
  const A = assento(sup, th0, yc, 0.004, 0.3, 0.75, bd);
  const forma = estufado(bw, bh, bd, 0.008, 0.15);
  const F = comForma(A, forma);
  const corpo = new RoundedBoxGeometry(bw, bh, bd, 4, r);
  corpo.translate(0, 0, bd / 2);
  deforma(corpo, forma);
  A.aplica(corpo);
  g.add(nomeia(malha(K, corpo, txLona(cor, 0.14), cor), 'foco-bolsa'));
  // ---- a aba: uma folha de couro que sai de trás do topo, dobra pela quina e desce pela frente
  const fw = bw - 0.006;
  const fB = bh / 2 - bh * 0.56;
  const vD = 0.014;
  const NX = 18,
    NT = 18;
  const pos: number[] = [],
    uvs: number[] = [],
    idx: number[] = [];
  const borda: THREE.Vector3[][] = [];
  for (let i = 0; i <= NX; i++) {
    const x = lerp(-fw / 2, fw / 2, i / NX);
    const yB = fB - vD * (1 - Math.abs((2 * x) / fw));
    // a seção da caixa nessa x (perto das pontas a caixa arredondada encolhe)
    const dx = Math.max(0, Math.abs(x) - (bw / 2 - r));
    const sh = r - Math.sqrt(Math.max(0, r * r - dx * dx));
    const W2 = bd / 2 - sh,
      H2 = bh / 2 - sh,
      rr = Math.max(0.002, r - sh);
    const a0 = Math.PI * 0.56,
      a1 = Math.atan2(yB, W2);
    const col: THREE.Vector3[] = [];
    let len = 0;
    const lens: number[] = [];
    for (let j = 0; j <= NT; j++) {
      const [zc, yy, nz, ny] = contornoRet(W2, H2, rr, lerp(a0, a1, j / NT));
      const q = new THREE.Vector3(x, yy + ny * 0.0026, bd / 2 + zc + nz * 0.0026);
      if (j > 0) len += q.distanceTo(col[j - 1]);
      lens.push(len);
      col.push(q);
    }
    col.forEach((q, j) => {
      const f = forma(q.x, q.y, q.z);
      pos.push(f.x, f.y, f.z);
      uvs.push(i / NX, 1 - lens[j] / len);
    });
    borda.push(col.map((q) => forma(q.x, q.y, q.z)));
  }
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NT; j++) {
      const a = i * (NT + 1) + j,
        b = a + 1,
        c2 = a + NT + 1,
        d = c2 + 1;
      idx.push(a, b, d, a, d, c2);
    }
  const geoA = new THREE.BufferGeometry();
  geoA.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geoA.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geoA.setIndex(idx);
  geoA.computeVertexNormals();
  // as normais pra fora (+z na frente)
  const meio = Math.round(NX / 2) * (NT + 1) + NT - 2;
  if ((geoA.attributes.normal as THREE.BufferAttribute).getZ(meio) < 0) {
    for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
    geoA.setIndex(idx);
    geoA.computeVertexNormals();
  }
  A.aplica(geoA);
  g.add(malha(K, geoA, txAba(couro), couro));
  // a espessura do couro na borda (os dois lados e o bico): um filete um tom abaixo
  const contorno: [number, number, number][] = [];
  for (let j = 0; j <= NT; j++) contorno.push(borda[0][j].toArray() as [number, number, number]);
  for (let i = 1; i <= NX; i++) contorno.push(borda[i][NT].toArray() as [number, number, number]);
  for (let j = NT - 1; j >= 0; j--) contorno.push(borda[NX][j].toArray() as [number, number, number]);
  const trB: Trilha = { p: contorno.map(([x, y, z]) => A.ponto(x, y, z)), n: contorno.map(([x, y, z]) => A.normal(0, 0, 1, x, y, z)) };
  g.add(miuda(K, varre(trB, 0.0017, 0.0021, { ns: 6 }), shade(couro, -0.16)));
  // o fecho de metal no bico
  const zf = zFora(bw, bh, bd, r, 0, fB - vD + 0.008) + 0.0055;
  const fx = miuda(K, caixa(0.019, 0.012, 0.005, 0.0022), OURO, { metal: true });
  fx.position.copy(F.P(0, fB - vD + 0.007, zf));
  fx.quaternion.setFromRotationMatrix(F.quadro(0, fB - vD + 0.007, zf));
  g.add(fx);
  const giro = miuda(K, new THREE.CylinderGeometry(0.0042, 0.0042, 0.003, 10), shade(OURO, 0.1), { metal: true });
  giro.position.copy(F.P(0, fB - vD + 0.007, zf + 0.004));
  giro.quaternion.setFromRotationMatrix(F.quadro(0, fB - vD + 0.007, zf)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
  g.add(giro);
  // os argolões nas pontas de cima
  const argolas: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) {
    const lx = sx * (bw / 2 - 0.006),
      ly = bh / 2 - 0.004,
      lz = bd * 0.55;
    const ar = miuda(K, new THREE.TorusGeometry(0.008, 0.0019, 5, 14), OURO, { metal: true });
    ar.position.copy(A.ponto(lx, ly + 0.006, lz));
    ar.quaternion.setFromRotationMatrix(quadroLocal(A, lx, ly, lz)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
    g.add(ar);
    argolas.push(A.ponto(lx, ly + 0.012, lz));
  }
  // ---- a alça. Cada ponta sobe reta do argolão (dois pontos na mesma vertical) e só então vira: do
  // argolão da frente cruza o peito até o ombro direito, desce as costas na diagonal, contorna o lado e
  // volta ao argolão de trás
  const yT = c.gola.y;
  const xc = xAlca(c, -1);
  const pT = projeta(sup, argolas[1]);
  const yF = argolas[0].y,
    yTr = argolas[1].y;
  const naTh = (y: number, th: number) => sup.ponto(sup.sDeY(y), th, V());
  const ombroF = noLado(sup, yT - 0.05, -xc * 0.95, true);
  const ombroB = noLado(sup, yT - 0.05, -xc * 0.95, false);
  // da frente: sai do argolão JÁ na direção do ombro (o argolão gira com a alça; subir reto e virar
  // fazia cotovelo)
  const frente = [0.06, 0.3, 0.62].map((t) => noLado(sup, lerp(yF + 0.01, ombroF.y, t), lerp(argolas[0].x, ombroF.x, t), true));
  // de trás: desce as costas na diagonal, contorna o lado e chega no argolão vindo de trás, descendo
  const yLado = yTr + 0.07;
  const costas = [0.35, 0.68].map((t) => noLado(sup, lerp(ombroB.y, yLado + 0.03, t), lerp(ombroB.x, 0.15, t), false));
  const guias = [
    ...frente,
    ombroF,
    new THREE.Vector3(-xc, yT + 0.01, -0.004),
    ombroB,
    ...costas,
    naTh(yLado, Math.PI / 2 + 0.55),
    naTh(yTr + 0.045, pT.th + 0.24),
    naTh(yTr + 0.016, pT.th + 0.05),
  ];
  const hw = 0.0125,
    ht = 0.0034;
  // perto da bolsa a alça vem no ar, na altura dos argolões (que ficam em cima da bolsa), e só encosta no
  // corpo depois: colada no corpo logo de saída ela fazia cotovelo pra trás
  const hA = Math.max(0, acima(sup, argolas[0]) - ht),
    hB = Math.max(0, acima(sup, argolas[1]) - ht);
  const sol = (t: number, h: number) => h * (1 - smooth(0, 0.16, t));
  const tr = fitaNaPeca(sup, guias, 64, (t) => ht + 0.0085 + Math.max(sol(t, hA), sol(1 - t, hB)), { R: rel, hw, ht }, 4);
  // as pontas descem retas até os argolões
  const pega = (ar: THREE.Vector3, de: THREE.Vector3, nd: THREE.Vector3): Trilha => {
    const p: THREE.Vector3[] = [],
      n: THREE.Vector3[] = [];
    for (let i = 1; i <= 4; i++) {
      p.push(de.clone().lerp(ar, i / 4));
      n.push(nd.clone());
    }
    return { p, n };
  };
  const ini = pega(argolas[0], tr.p[0], tr.n[0]);
  ini.p.reverse();
  ini.n.reverse();
  const fim = pega(argolas[1], tr.p[tr.p.length - 1], tr.n[tr.n.length - 1]);
  const full = { p: [...ini.p, ...tr.p, ...fim.p], n: [...ini.n, ...tr.n, ...fim.n] };
  g.add(malha(K, varre(full, hw, ht, { uLen: 0.05, tampa: true, ns: 8 }), txFita(couro), couro));
  // a fivela de regular, no peito
  const k = Math.round(full.p.length * 0.24);
  const tg = V().subVectors(full.p[k + 1], full.p[k - 1]).normalize();
  const nfv = full.n[k].clone().addScaledVector(tg, -full.n[k].dot(tg)).normalize();
  const fvl = miuda(K, extruda(molduraShape(0.032, 0.022, 0.0036, 0.004), 0.0025, 0.0008, 3), OURO, { metal: true });
  fvl.position.copy(full.p[k]).addScaledVector(nfv, ht + 0.0012);
  fvl.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(tg, nfv).normalize(), tg, nfv));
  g.add(fvl);
}

/** a aba de couro: v = 0 é a borda de baixo (o bico em V cai sempre em v = 0), costura nos lados e no bico */
function txAba(couro: string): Tx {
  return atlas().quadro(`aba|${couro}`, 128, 128, (g, W, H) => {
    g.fillStyle = couro;
    g.fillRect(0, 0, W, H);
    // a dobra da quina (a aba vira por cima da bolsa): um tom acima, fino
    g.fillStyle = shade(couro, 0.06);
    g.fillRect(0, H * 0.18, W, H * 0.06);
    g.save();
    g.strokeStyle = linha(couro);
    g.lineWidth = 2.2;
    g.setLineDash([6, 4]);
    g.beginPath();
    g.moveTo(8, H * 0.28);
    g.lineTo(8, H - 9);
    g.lineTo(W - 8, H - 9);
    g.lineTo(W - 8, H * 0.28);
    g.stroke();
    g.restore();
  });
}

// ================================================================== cintura

function cintura(c: CtxAcessoriosPecas) {
  const itens = itensCintura(c.L);
  if (!itens.length) return;
  const sup = supCintura(c);
  const g = grupo(sup.grupo, 'acc-cintura');
  /** com saia, tudo deita no cós dela (a faixa pintada no topo do sino): o cinto cobre ela inteira */
  const banda = sup === c.sino ? cosDoSino(sup) : null;
  /** o que já está em volta da cintura (pro chaveiro saber onde pendurar) */
  const ctx = { cinto: 0, blusa: 0, yBlusa: 0 };
  if (itens.includes('cinto')) ctx.cinto = cinto(c, sup, g, banda);
  if (itens.includes('blusa')) {
    const b = blusaAmarrada(c, sup, g, banda);
    ctx.blusa = b.esp;
    ctx.yBlusa = b.y;
  }
  if (itens.includes('pochete')) pochete(c, sup, g, ctx.blusa, banda);
  if (itens.includes('chaveiro')) chaveiro(c, sup, g, ctx, banda);
}

/** o cós do sino: o centro e a meia-altura da faixa (do topo até vS − 0,035, onde texSino pinta o fim dele) */
function cosDoSino(sup: SuperficiePeca): { y: number; hw: number } {
  const sS = sup.sDeY(sup.yTopo - 0.022);
  const yB = sup.ponto(Math.max(0, sS - 0.035), 0, V()).y;
  const yT = sup.yTopo;
  return { y: (yB + yT) / 2, hw: clamp((yT - yB) / 2 + 0.0015, 0.0145, 0.022) };
}

/** a faixa de altura onde a peça é PAREDE (normal quase horizontal), medida na frente */
function paredeDe(sup: SuperficiePeca): { y0: number; y1: number } {
  let y0 = Infinity,
    y1 = -Infinity;
  const n = V(),
    p = V();
  for (let i = 0; i <= 120; i++) {
    const s = i / 120;
    sup.normal(s, 0, n);
    if (Math.abs(n.y) < 0.42) {
      const y = sup.ponto(s, 0, p).y;
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return { y0, y1 };
}

/** as bolas das coxas (centro e raio) no espaço do grupo da peça, em repouso */
function bolasCoxa(c: CtxAcessoriosPecas, sup: SuperficiePeca): { p: THREE.Vector3; r: number }[] {
  const M = c.M;
  const kr = 1 + 0.22 * M.dB;
  const kp = (0.86 + 0.28 * clamp(M.c.perna, 0, 1)) * kr;
  const noTronco = sup.grupo === c.tronco.grupo;
  const out: { p: THREE.Vector3; r: number }[] = [];
  for (const S of ['L', 'R'] as const) {
    const h = c.rig['hip' + S];
    const forte = (S === 'L' ? c.L.pecas?.pernaE : c.L.pecas?.pernaD) === 'forte';
    const p = h.position.clone();
    if (noTronco) p.y -= M.waistY;
    out.push({ p, r: (forte ? 0.112 : 0.098) * kp });
  }
  return out;
}

/**
 * Cinto: a fita de couro com costura, a fivela vazada com o pino, a ponta passando pelo passador e por
 * baixo do primeiro passante, e os passantes da calça como TIRAS que passam por cima do cinto (as caixinhas
 * de antes afundavam no meio e só as pontas apareciam: liam tachinha). Com saia, cobre o cós dela inteiro
 * (o do vestido é branco: aparecendo embaixo, lia cinto duplo). Devolve a espessura que ele ocupa.
 */
function cinto(c: CtxAcessoriosPecas, sup: SuperficiePeca, g: THREE.Group, banda: { y: number; hw: number } | null): number {
  const { K } = c;
  const y = banda ? banda.y : sup.yCos;
  const couro = corCouro(c.pele);
  const cor = luma(c.roupa.corBaixo) > 0.45 ? '#3a2a22' : couro;
  const hw = banda ? banda.hw : 0.0145,
    ht = 0.0038;
  const tx = txFita(cor);
  g.add(malha(K, varre(anelNa(sup, y, ht + 0.0012, 64), hw, ht, { fechada: true, uLen: 0.05, ns: 8 }), tx, cor));
  // a ponta: por cima do cinto, da fivela pro lado direito (th < 0), passando pelo passador
  const thP = -0.56;
  const ponta = anelNa(sup, y, 3 * ht + 0.0016, 22, 0.03, thP, false);
  g.add(malha(K, varre(ponta, Math.min(hw * 0.96, 0.014), ht * 0.9, { uLen: 0.05, tampa: true, ns: 8, largura: (t) => (t > 0.86 ? lerp(1, 0.55, (t - 0.86) / 0.14) : 1) }), tx, cor));
  const s = sup.sDeY(y);
  for (const th of [-0.3, -0.38]) {
    const n = sup.normal(s, th, V());
    const f = miuda(K, new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 8), shade(cor, -0.5));
    f.position.copy(sup.ponto(s, th, V())).addScaledVector(n, 4 * ht + 0.0012);
    f.quaternion.setFromUnitVectors(UP, n);
    g.add(f);
  }
  // o passador (a alcinha de couro logo depois da fivela)
  const nP = sup.normal(s, -0.17, V());
  const pass = K.mesh(caixa(0.009, 2 * hw + 0.006, 4 * ht + 0.004, 0.003, 2), shade(cor, -0.12));
  pass.position.copy(sup.ponto(s, -0.17, V())).addScaledVector(nP, 2 * ht + 0.001);
  pass.quaternion.setFromRotationMatrix(quadroSup(sup, s, -0.17));
  g.add(pass);
  // a fivela vazada, o pino
  const n0 = sup.normal(s, 0, V());
  const q0 = quadroSup(sup, s, 0);
  const metal = luma(c.roupa.corBaixo) > 0.5 ? PRATA : OURO;
  const fv = miuda(K, extruda(molduraShape(0.034, 2 * hw + 0.012, 0.0042, 0.006), 0.0028, 0.001, 4), metal, { metal: true });
  fv.position.copy(sup.ponto(s, 0, V())).addScaledVector(n0, 2 * ht + 0.0012 + 0.0011);
  fv.quaternion.setFromRotationMatrix(q0);
  g.add(fv);
  const pino = miuda(K, new THREE.CapsuleGeometry(0.0014, 0.014, 2, 6), metal, { metal: true });
  pino.position.copy(fv.position).addScaledVector(n0, 0.0012);
  pino.quaternion.setFromRotationMatrix(q0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
  pino.position.add(V().setFromMatrixColumn(q0, 0).multiplyScalar(-0.006));
  g.add(pino);
  // os passantes da roupa de baixo: uma tira do tecido que sai de baixo do cinto, passa por cima dele e
  // volta pra roupa em cima (no vestido, na legging e no pijama não tem)
  if (c.roupa.cima !== 'vestido' && c.roupa.baixo !== 'legging' && c.roupa.baixo !== 'pijama') {
    const corP = shade(c.roupa.corBaixo, -0.04);
    for (const u of [0.06, 0.3, 0.43, 0.57, 0.7, 0.94]) {
      const th = (u - 0.5) * TAU;
      const sobre = th < 0.03 && th > thP - 0.05 ? 4 * ht + 0.0024 : 2 * ht + 0.0022;
      const S = sup.ponto(s, th, V());
      const n = sup.normal(s, th, V());
      const Q = quadroSup(sup, s, th);
      const au = V().setFromMatrixColumn(Q, 1);
      const pts: THREE.Vector3[] = [];
      for (const [yy, zz] of [
        [-(hw + 0.009), 0.0008],
        [-(hw + 0.003), sobre * 0.75],
        [-(hw - 0.001), sobre],
        [hw - 0.001, sobre],
        [hw + 0.003, sobre * 0.75],
        [hw + 0.009, 0.0008],
      ])
        pts.push(S.clone().addScaledVector(au, yy).addScaledVector(n, zz + 0.0012));
      const cur = new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(12);
      g.add(miuda(K, varre({ p: cur, n: cur.map(() => n.clone()) }, 0.0044, 0.0012, { tampa: true, ns: 6 }), corP, { corBase: c.roupa.corBaixo }));
    }
  }
  return 4 * ht + 0.002;
}

/**
 * Pochete: a bolsinha na frente, levemente pro lado direito (com a bolsa transversal, vai pro lado: as
 * duas lado a lado lotavam o cós), na fita fina com a fivela de engate do lado esquerdo. Fundo mais cheio
 * (ela pende), zíper com puxador em arco no alto, bolsinho com costura e a etiqueta em losango.
 */
function pochete(c: CtxAcessoriosPecas, sup: SuperficiePeca, g: THREE.Group, blusa: number, banda: { y: number; hw: number } | null) {
  const { K } = c;
  const comBolsa = c.L.costas === 'bolsa';
  const cor = corLonge([c.roupa.cor, c.roupa.corBaixo, c.pele, comBolsa ? corLonge([c.roupa.cor, c.roupa.corBaixo, c.pele]) : c.roupa.cor]);
  const fitaCor = PLASTICO;
  const dividido = sup === c.quadril;
  const par = dividido ? paredeDe(sup) : null;
  // no dividido a peça do quadril é baixa: a pochete fica na parede dela (sobrava embaixo do disco)
  const y = banda ? banda.y : par ? par.y1 - 0.004 : sup.yCos + 0.004;
  const off = blusa ? blusa + 0.0025 : 0.0025;
  const hwF = 0.0078,
    htF = 0.0022;
  g.add(malha(K, varre(anelNa(sup, y, off + htF, 64), hwF, htF, { fechada: true, uLen: 0.05, ns: 8 }), txFita(fitaCor), fitaCor, { ol: false }));
  const s = sup.sDeY(y);
  const thF = 1.42;
  const nF = sup.normal(s, thF, V());
  const qF = quadroSup(sup, s, thF);
  for (const [dx, w, h, d] of [
    [-0.008, 0.024, 0.021, 0.008],
    [0.012, 0.018, 0.017, 0.006],
  ] as const) {
    const f = miuda(K, caixa(w, h, d, 0.0028), PLASTICO);
    f.position.copy(sup.ponto(s, thF, V())).addScaledVector(nF, off + 2 * htF + d / 2 - 0.001);
    f.position.add(V().setFromMatrixColumn(qF, 0).multiplyScalar(dx));
    f.quaternion.setFromRotationMatrix(qF);
    g.add(f);
  }
  // 25/11: no tronco enxuto a cintura é mais estreita e a pochete de 0,18 passava da borda (a ponta
  // flutuava perto do antebraço). Ela acompanha a meia-largura da peça no cós (0,185 = o tronco de uma peça)
  const kW = dividido ? 1 : clamp(Math.abs(sup.ponto(s, Math.PI / 2, V()).x) / 0.185, 0.72, 1);
  const bw = dividido ? 0.164 : 0.18 * kW,
    bh = dividido ? 0.07 : 0.088 * (0.5 + 0.5 * kW),
    bd = 0.05,
    r = 0.028 * (0.5 + 0.5 * kW);
  // (e vai pro centro conforme a cintura estreita: de lado, ela ainda encostava no antebraço — 2ª leitura)
  const th0 = comBolsa ? -1.02 : -0.3 * clamp((kW - 0.72) / 0.28, 0, 1);
  const yc = dividido && par ? clamp(y - 0.016, par.y0 + bh / 2 - 0.012, y) : y - 0.012;
  const A = assento(sup, th0, yc, off + 2 * htF, 0.12, 0.6, bd);
  const forma = estufado(bw, bh, bd, 0.008, 0.25);
  const F = comForma(A, forma);
  const corpo = new RoundedBoxGeometry(bw, bh, bd, 4, r);
  corpo.translate(0, 0, bd / 2);
  deforma(corpo, forma);
  A.aplica(corpo);
  g.add(nomeia(malha(K, corpo, txLona(cor, 0.14), cor), 'foco-pochete'));
  // o zíper em arco no alto da frente, com o puxador
  const zz: [number, number, number][] = [];
  for (let i = 0; i <= 18; i++) {
    const x = lerp(-bw / 2 + 0.018, bw / 2 - 0.018, i / 18);
    const yy = bh / 2 - 0.017 - 0.004 * (1 - ((2 * x) / bw) ** 2);
    zz.push([x, yy, zFora(bw, bh, bd, r, x, yy) + 0.0012]);
  }
  g.add(malha(K, varre(F.trilha(zz), 0.0042, 0.0015, { uLen: 0.01, ns: 6 }), txZiper(PLASTICO, '#eeeaff'), PLASTICO, { ol: false }));
  puxador(c, g, F.P(zz[13][0], zz[13][1], zz[13][2] + 0.002), F.N(zz[13][0], zz[13][1], zz[13][2]), F.N(zz[13][0], zz[13][1], zz[13][2], [0, 1, 0]));
  // o bolsinho de baixo (outro tom, costura)
  const pw = bw * 0.56,
    ph = bh * 0.34,
    py = -bh * 0.17;
  const bol = new RoundedBoxGeometry(pw, ph, 0.012, 2, 0.006);
  deforma(bol, (x, yl, zl) => forma(x, py + yl, zFora(bw, bh, bd, r, x, py + yl) - 0.004 + zl));
  A.aplica(bol);
  const corBol = shade(cor, -0.08);
  g.add(malha(K, bol, txLona(corBol, 0.12), corBol, { ol: false }));
  // a etiqueta de borracha (sem marca: só um losango)
  const zE = zFora(bw, bh, bd, r, pw * 0.32, py) + 0.0045;
  const et = miuda(K, extruda(losango(0.009, 0.006), 0.0015, 0.0005, 1), shade(destaque(c), 0.05));
  et.position.copy(F.P(pw * 0.32, py + ph * 0.12, zE));
  et.quaternion.setFromRotationMatrix(F.quadro(pw * 0.32, py, zE));
  g.add(et);
}
function losango(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, h);
  s.lineTo(w, 0);
  s.lineTo(0, -h);
  s.lineTo(-w, 0);
  s.closePath();
  return s;
}

/**
 * Blusa amarrada na cintura. O rolo das mangas dá a volta; na frente, o NÓ grande e torto (o miolo e a
 * volta de manga cruzando por cima) e as duas mangas pendendo, largas que se afinam, de comprimentos
 * diferentes, com punho canelado e ponta fechada; atrás, o corpo da blusa colado no quadril e caindo reto
 * (gola canelada aparecendo embaixo do rolo, as listras e a barra). As mangas e o corpo PENDEM com a
 * gravidade a cada quadro (pendura). No dividido a blusa prende na parede da peça do quadril, logo abaixo
 * da borda dela (no topo, virava um aro boiando no vão com o fundo à vista).
 */
function blusaAmarrada(c: CtxAcessoriosPecas, sup: SuperficiePeca, g: THREE.Group, banda: { y: number; hw: number } | null): { esp: number; y: number } {
  const { K } = c;
  const cor = corLonge([c.roupa.cor, c.roupa.corBaixo, c.pele, c.roupa.cor2]);
  const cor2 = corLonge([cor, c.roupa.corBaixo], ['#f6f2ff', '#2b3050', '#ffc83d']);
  const dividido = sup === c.quadril;
  const hw = dividido ? 0.0165 : 0.02,
    ht = dividido ? 0.0105 : 0.0128;
  const par = dividido ? paredeDe(sup) : null;
  const y = banda ? banda.y : par ? par.y1 - hw * 0.6 : sup.yCos - 0.004;
  const tT = txTrico(cor);
  g.add(malha(K, varre(anelNa(sup, y, ht + 0.0012, 72), hw, ht, { fechada: true, uLen: 0.045, ns: 12, rcK: 1 }), tT, cor));
  const s = sup.sDeY(y);
  const esp = 2 * ht + 0.0012;
  const bolas = bolasCoxa(c, sup);
  const longeDasCoxas = (P: THREE.Vector3, folga: number) => {
    for (const b of bolas) {
      const d = P.distanceTo(b.p),
        min = b.r + folga;
      if (d < min && d > 1e-6) P.sub(b.p).multiplyScalar(min / d).add(b.p);
    }
  };

  // ---- a frente: o nó e as mangas, num grupo com o pivô no nó (pende com a gravidade)
  const thN = -0.16;
  const O = sup.ponto(s, thN, V());
  const n0 = sup.normal(s, thN, V());
  const Q = quadroSup(sup, s, thN);
  const ax = V().setFromMatrixColumn(Q, 0),
    au = V().setFromMatrixColumn(Q, 1);
  const loc = (x: number, u: number, z: number) => V().copy(O).addScaledVector(ax, x).addScaledVector(au, u).addScaledVector(n0, z);
  const frente = new THREE.Group();
  frente.position.copy(O);
  g.add(frente);
  const noGrupo = (geo: THREE.BufferGeometry) => geo.translate(-O.x, -O.y, -O.z);
  const k = dividido ? 0.82 : 1;
  // o miolo do nó, gordo e torto
  const noGeo = new THREE.SphereGeometry(1, 14, 10);
  const no = malha(K, noGeo, tT, cor);
  no.scale.set(0.037 * k, 0.029 * k, 0.022 * k);
  no.quaternion.setFromRotationMatrix(Q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.38));
  no.position.copy(loc(0.003, 0.002, esp + 0.013 * k)).sub(O);
  frente.add(no);
  // a volta da manga cruzando por cima do miolo (é ela que faz o nó ler nó)
  const C0 = loc(0.003, 0.002, esp + 0.01 * k);
  const dD = V().copy(ax).multiplyScalar(Math.cos(0.75)).addScaledVector(au, -Math.sin(0.75));
  const pV: THREE.Vector3[] = [],
    nV: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = lerp(0.1, Math.PI - 0.1, i / 12);
    const rr = V().copy(dD).multiplyScalar(-0.037 * k * Math.cos(a)).addScaledVector(n0, 0.027 * k * Math.sin(a));
    pV.push(C0.clone().add(rr));
    nV.push(rr.normalize());
  }
  frente.add(malha(K, noGrupo(varre({ p: pV, n: nV }, 0.0155 * k, 0.0085 * k, { ns: 10, rcK: 1, uLen: 0.04, tampa: true })), tT, cor));
  // as mangas: largas no nó, afinando, de comprimentos diferentes; punho canelado e a ponta fechada
  const comp = dividido ? 0.066 : c.sino ? 0.08 : 0.095;
  for (const [x0, abre, kc, r0, r1] of [
    [-0.014, -0.026, 1, 0.0235, 0.0165],
    [0.02, 0.036, 0.72, 0.022, 0.0158],
  ] as const) {
    const pts: THREE.Vector3[] = [],
      nn: THREE.Vector3[] = [];
    const Nm = 10;
    for (let i = 0; i <= Nm; i++) {
      const t = i / Nm;
      const p = loc((x0 + abre * t * t) * k, -0.008 - comp * kc * t, esp + 0.016 * k - 0.004 * t);
      // fora da peça (folga = o raio da manga) e das coxas
      if (p.y > sup.yBase + 0.012) {
        const S = V(),
          N = V();
        const h = acima(sup, p, S, N);
        const rr = lerp(r0, r1, t) * k + 0.0015;
        if (h < rr) p.addScaledVector(N, rr - h);
      }
      longeDasCoxas(p, lerp(r0, r1, t) * k + 0.004);
      pts.push(p);
      nn.push(n0.clone());
    }
    const geo = varre({ p: pts, n: nn }, r0 * k, r0 * 0.86 * k, { ns: 12, rcK: 1, uLen: 0.04, escala: (t) => lerp(1, r1 / r0, t) });
    frente.add(malha(K, noGrupo(geo), tT, cor));
    const e = pts[pts.length - 1],
      dir = V().subVectors(e, pts[pts.length - 2]).normalize();
    const pun: THREE.Vector3[] = [0, 0.006, 0.012, 0.017, 0.02].map((d) => e.clone().addScaledVector(dir, d - 0.002));
    const gP = varre({ p: pun, n: pun.map(() => n0.clone()) }, r1 * 1.14 * k, r1 * 0.98 * k, { ns: 12, rcK: 1, uLen: 0.012, tampa: true, escala: (t) => (t < 0.7 ? 1 : lerp(1, 0.5, (t - 0.7) / 0.3)) });
    frente.add(malha(K, noGrupo(gP), txRibana(shade(cor, -0.05)), cor));
  }
  pendura(frente, V().set(n0.x, 0, n0.z), 0.85);

  // ---- atrás: o corpo da blusa, num grupo com o pivô no rolo das costas
  const thA = Math.PI;
  const Ob = sup.ponto(s, thA, V()).addScaledVector(sup.normal(s, thA, V()), esp);
  const atras = new THREE.Group();
  atras.position.copy(Ob);
  g.add(atras);
  const bicho = !!c.L.bicho;
  const yTop = y - hw * 0.25;
  const yEnd = c.sino ? lerp(y, sup.yBase, 0.6) : dividido ? sup.yBase - 0.045 : sup.yBase - 0.03;
  // abaixo daqui a peça fecha (o fundo do seixo): o pano para de seguir e cai RETO (não abre em abajur)
  const yHang = c.sino ? -Infinity : sup.yBase + (dividido ? 0.03 : 0.085);
  const larg = 0.95;
  const abas: [number, number][] = bicho
    ? [
        [Math.PI - larg, Math.PI - 0.2],
        [Math.PI + 0.2, Math.PI + larg],
      ]
    : [[Math.PI - larg, Math.PI + larg]];
  const txP = txCorpoBlusa(cor, cor2);
  const NY = 14,
    NT = 22;
  const P = V(),
    Nn = V();
  for (const [ta, tb] of abas) {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    const ultima: THREE.Vector3[] = [];
    for (let i = 0; i <= NY; i++) {
      const t = i / NY;
      for (let j = 0; j <= NT; j++) {
        const th = lerp(ta, tb, j / NT);
        const u = (th - (Math.PI - larg)) / (2 * larg);
        // a barra cai mais no meio (o pano pende) e sobe um tico nos cantos
        const yy = lerp(yTop, yEnd + 0.028 * (2 * u - 1) ** 2, t);
        const off = ht * 1.1 + 0.0025 + 0.003 * t;
        if (yy >= yHang) naPeca(sup, yy, th, off, P, Nn);
        else {
          naPeca(sup, yHang, th, off, P, Nn);
          P.y = yy;
        }
        longeDasCoxas(P, 0.012);
        pos.push(P.x - Ob.x, P.y - Ob.y, P.z - Ob.z);
        uv.push(u, 1 - t);
        if (i === NY) ultima.push(P.clone().sub(Ob));
      }
    }
    for (let i = 0; i < NY; i++)
      for (let j = 0; j < NT; j++) {
        const a = i * (NT + 1) + j,
          b = a + 1,
          cc = a + NT + 1,
          d = cc + 1;
        idx.push(a, b, d, a, d, cc);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // as normais pra fora (as costas são −Z): se a do meio aponta pra dentro, vira
    const nr = geo.attributes.normal as THREE.BufferAttribute;
    const meio = Math.round(NY / 2) * (NT + 1) + Math.round(NT / 2);
    if (nr.getZ(meio) > 0) {
      for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
      geo.setIndex(idx);
      geo.computeVertexNormals();
    }
    atras.add(malha(K, geo, txP, cor, { side: THREE.DoubleSide }));
    const nB = ultima.map((p) => new THREE.Vector3(p.x + Ob.x, 0, p.z + Ob.z).normalize());
    atras.add(malha(K, varre({ p: ultima, n: nB }, 0.0085, 0.0045, { uLen: 0.012, tampa: true }), txRibana(shade(cor, -0.05)), cor));
  }
  pendura(atras, V().set(0, 0, -1), 0.8);
  return { esp, y };
}

/**
 * o corpo da blusa (v = 1 no rolo, v = 0 na barra): a gola canelada no meio do alto (é o que diz "blusa"
 * de costas), as costuras do ombro nos cantos, o tricô leve, duas listras e a barra canelada
 */
function txCorpoBlusa(cor: string, cor2: string): Tx {
  return atlas().quadro(`corpo-blusa|${cor}|${cor2}`, 128, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.fillStyle = shade(cor, -0.04);
    for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 2, H);
    // as dobras do pano (sombras largas que nascem no rolo e abrem pra barra)
    for (const u of [0.3, 0.7]) {
      const gr = g.createLinearGradient(u * W - 10, 0, u * W + 10, 0);
      gr.addColorStop(0, 'rgba(20, 16, 50, 0)');
      gr.addColorStop(0.5, 'rgba(20, 16, 50, 0.13)');
      gr.addColorStop(1, 'rgba(20, 16, 50, 0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(u * W - 3, H * 0.08);
      g.lineTo(u * W + 3, H * 0.08);
      g.lineTo(u * W + 10, H * 0.86);
      g.lineTo(u * W - 10, H * 0.86);
      g.closePath();
      g.fill();
    }
    // a gola canelada no meio do alto (a blusa está de cabeça pra cima: a gola mora embaixo do rolo)
    g.save();
    g.strokeStyle = shade(cor, -0.14);
    g.lineWidth = 8;
    g.beginPath();
    g.ellipse(W / 2, H * 0.1, W * 0.18, H * 0.13, 0, 0, Math.PI);
    g.stroke();
    g.strokeStyle = shade(cor, -0.2);
    g.lineWidth = 1;
    for (let a = 0.15; a < Math.PI; a += 0.22) {
      const cx = W / 2 + Math.cos(a) * W * 0.17,
        cy = H * 0.1 + Math.sin(a) * H * 0.13;
      g.beginPath();
      g.moveTo(cx - Math.cos(a) * 3, cy - Math.sin(a) * 3);
      g.lineTo(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3);
      g.stroke();
    }
    g.restore();
    // as costuras do ombro nos cantos de cima
    g.save();
    g.strokeStyle = linha(cor);
    g.lineWidth = 1.6;
    g.setLineDash([4, 3]);
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(W / 2 + sx * W * 0.5, H * 0.02);
      g.lineTo(W / 2 + sx * W * 0.3, H * 0.2);
      g.stroke();
    }
    g.restore();
    g.fillStyle = cor2;
    g.fillRect(0, H * 0.66, W, H * 0.045);
    g.fillRect(0, H * 0.74, W, H * 0.045);
  });
}

/**
 * Chaveiro: o mosquetão preso num passante do lado direito (no cinto, se houver; embaixo do rolo da blusa),
 * a argola, duas chaves (uma prata, uma dourada) e uma estrelinha de borracha na cor da pessoa. Um terço
 * maior que de verdade (brinquedo) e com LOD: no corpo inteiro de longe ele virava 3 pixels de cor (sujeira),
 * então some quando a chave fica menor que ~14 px na tela.
 */
function chaveiro(c: CtxAcessoriosPecas, sup: SuperficiePeca, g: THREE.Group, ctx: { cinto: number; blusa: number; yBlusa: number }, banda: { y: number; hw: number } | null) {
  const { K } = c;
  const th = -1.257;
  const y0 = banda ? banda.y : sup.yCos;
  const y = ctx.blusa ? ctx.yBlusa - 0.02 : y0 + 0.004;
  const off = ctx.blusa ? ctx.blusa * 0.85 : ctx.cinto ? ctx.cinto : 0.003;
  const s = sup.sDeY(y);
  const n = sup.normal(s, th, V());
  n.y = 0;
  n.normalize();
  const a = V().crossVectors(UP, n).normalize();
  const k = new THREE.Group();
  k.position.copy(sup.ponto(s, th, V())).addScaledVector(n, off);
  k.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, UP, n));
  k.scale.setScalar(1.32);
  k.name = 'acc-chaveiro';
  g.add(k);
  const TAM = 0.045,
    MIN = 14;
  const lod = (geo: THREE.BufferGeometry, cor: string, o: MatOpts = {}) => malhaLod(K, geo, cor, o, TAM * 1.32, MIN);
  // o passante (um laço do tecido) onde o mosquetão engata, quando não há cinto
  if (!ctx.cinto) {
    const corP = shade(c.roupa.corBaixo, -0.08);
    const pass = lod(caixa(0.009, 0.026, 0.004, 0.0016), corP, { corBase: c.roupa.corBaixo });
    pass.position.set(0, ctx.blusa ? 0.008 : 0, 0.001);
    k.add(pass);
  }
  const mosq = lod(new THREE.TorusGeometry(0.0085, 0.0021, 6, 18), PRATA, { metal: true });
  mosq.scale.set(0.78, 1.35, 1);
  mosq.position.set(0, -0.006, 0.0045);
  k.add(mosq);
  const trava = lod(new THREE.CapsuleGeometry(0.0013, 0.012, 2, 6), shade(PRATA, -0.15), { metal: true });
  trava.position.set(0.0062, -0.006, 0.0045);
  k.add(trava);
  const argola = lod(new THREE.TorusGeometry(0.0105, 0.0017, 5, 20), OURO, { metal: true });
  argola.position.set(0, -0.027, 0.006);
  argola.rotation.y = 0.5;
  k.add(argola);
  const ch1 = lod(chaveGeo(1), PRATA, { metal: true });
  ch1.position.set(0.002, -0.035, 0.0068);
  ch1.rotation.z = 0.28;
  k.add(ch1);
  const ch2 = lod(chaveGeo(0.85), OURO, { metal: true });
  ch2.position.set(-0.002, -0.035, 0.0082);
  ch2.rotation.z = -0.2;
  k.add(ch2);
  const est = lod(extruda(estrela(0.0125, 0.0058), 0.004, 0.0014, 2), destaque(c));
  est.position.set(-0.01, -0.046, 0.0055);
  est.rotation.z = -0.35;
  k.add(est);
  const elo = lod(new THREE.TorusGeometry(0.0032, 0.0009, 4, 10), OURO, { metal: true });
  elo.position.set(-0.006, -0.035, 0.006);
  k.add(elo);
}
