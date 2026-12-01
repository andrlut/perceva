// SÉRIE (frente "série em 3D", 18/11): o ROSTO do boneco 2D dos vídeos (src/boneco/estilos/serie/cabeca.tsx,
// vista de frente) redesenhado em canvas no MESMO sistema de coordenadas do 2D — cabeça de 48 × 58, centro
// no meio da altura, y pra baixo — e PROJETADO DE FRENTE na cabeça 3D (ortográfica: cada texel do decalque
// pergunta "que ponto do desenho plano cai aqui quando olho a cabeça de frente?"). De frente o rosto 3D é
// o desenho do vídeo; de 3/4 ele dobra com a cabeça.
//
// O que veio do 2D, com as mesmas medidas: olho amendoado (branco, íris grande que a pálpebra de cima
// cobre, pupila, dois brilhos, pálpebra de cima grossa + cílio no canto de fora, de baixo fina, dobra),
// sobrancelha cheia no meio e fina na ponta, nariz em cunha de sombra + narina, boca por humor (linha +
// lábio de baixo; feliz aberta com dente e língua; surpresa em "o"), blush SÓ no feliz, barba (rala,
// cheia, bigode) e as marcas de idade. Tinta azul-marinho (#14173D), nunca preta.
import { HA, HB, HB_BAIXO, afina } from './corpo';

type Pt = [number, number];
type PQ = [number, number] | [number, number, number];

export const TINTA = '#14173D';
export type HumorSerie = 'ok' | 'feliz' | 'cansado' | 'focado' | 'surpresa' | 'serio';

/** o rosto que o painter recebe */
export type PintaSerie = {
  pele: string;
  /** cor da íris */
  olhos: string;
  /** cor do cabelo como a pessoa é (sem o ajuste de render) — sobrancelha e barba */
  corCabelo: string;
  barba?: string;
  genero?: 'f' | 'm';
  idoso?: boolean;
  /** cabelo branco/cinza ou calvo: a sobrancelha puxa pro lilás-acinzentado */
  grisalho?: boolean;
};

// ------------------------------------------------------------------ cores (as do 2D)
const hexRgb = (c: string): [number, number, number] => {
  const h = c.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const mix = (a: string, b: string, t: number) => {
  const x = hexRgb(a),
    y = hexRgb(b);
  return '#' + [0, 1, 2].map((i) => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0')).join('');
};
const sombraPele = (c: string) => mix(c, '#7A2E44', 0.27);
const escurece = (c: string, k: number) => mix(c, TINTA, k);

// ------------------------------------------------------------------ caminhos (o `suave` do 2D, em canvas)
function suave(g: CanvasRenderingContext2D, pts: PQ[], fechado = true, tensao = 1) {
  const n = pts.length;
  if (n < 2) return;
  const at = (i: number): PQ => (fechado ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const q = (p: PQ) => p.length === 3;
  g.moveTo(pts[0][0], pts[0][1]);
  const segs = fechado ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1),
      p1 = at(i),
      p2 = at(i + 1),
      p3 = at(i + 2);
    const k = tensao / 6;
    const c1: Pt = q(p1) ? [p1[0], p1[1]] : [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2: Pt = q(p2) ? [p2[0], p2[1]] : [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]);
  }
  if (fechado) g.closePath();
}
/** o traço de tinta do 2D (largura em unidades do desenho; `SK` engrossa um tico pra ler pequeno) */
const SK = 0.9;
function traco(g: CanvasRenderingContext2D, pts: PQ[], w: number, cor = TINTA, op = 1) {
  g.save();
  g.globalAlpha = op;
  g.strokeStyle = cor;
  g.lineWidth = w * SK;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  suave(g, pts, false);
  g.stroke();
  g.restore();
}
function elipse(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, cor: string, op = 1) {
  g.save();
  g.globalAlpha = op;
  g.fillStyle = cor;
  g.beginPath();
  g.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const norm = (a: Pt): Pt => {
  const n = Math.hypot(a[0], a[1]) || 1e-6;
  return [a[0] / n, a[1] / n];
};
const perp = (a: Pt): Pt => [-a[1], a[0]];

// ------------------------------------------------------------------ o rosto plano

/** humor do 2D (cabeca.tsx → H): quanto o olho abre, a pálpebra de baixo sobe, a sobrancelha sobe/desce */
const H: Record<HumorSerie, { abre: number; baixo: number; bro: number; bIn: number; arco: number }> = {
  ok: { abre: 0.86, baixo: 0.1, bro: 0, bIn: 0, arco: 1.5 },
  feliz: { abre: 0.86, baixo: 0.42, bro: -1.1, bIn: 0, arco: 1.9 },
  cansado: { abre: 0.4, baixo: 0.08, bro: 0.7, bIn: 0.15, arco: 0.5 },
  focado: { abre: 0.64, baixo: 0.3, bro: 1.5, bIn: 0.25, arco: 0.25 },
  surpresa: { abre: 1.12, baixo: 0, bro: -3.6, bIn: -1.2, arco: 2.2 },
  serio: { abre: 0.8, baixo: 0.14, bro: 0.8, bIn: 0.1, arco: 0.6 },
};

/** linha dos olhos (y) e a boca, no desenho (ROSTO.frente do esqueleto 2D × 58) */
export const OLHOS_Y = 0.02 * 58;
export const BOCA_Y = 0.27 * 58;
export const OLHO_X = 9.8;

function olho(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, esq: boolean, abre: number, baixo: number, iris: Pt, humor: HumorSerie, cil: boolean, corIris: string) {
  const s = esq ? -1 : 1;
  const inn: Pt = [cx - (s * w) / 2, cy + 0.4];
  const out: Pt = [cx + (s * w) / 2, cy - 0.3];
  const topo = cy - (h / 2) * abre;
  const fundo = cy + (h / 2) * (1 - baixo);
  if (abre < 0.14) {
    const feliz = humor === 'feliz';
    traco(g, [inn, [cx, cy + (feliz ? -1.6 : 1.4)], out], 1.25);
    if (cil) traco(g, [out, [out[0] + s * 1.4, out[1] - 0.6]], 0.9);
    return;
  }
  const sup: PQ[] = [inn, [cx - (s * w) / 4, topo + (h / 2) * abre * 0.12], [cx + s * w * 0.12, topo], out];
  const inf: PQ[] = [out, [cx + (s * w) / 5, fundo - baixo * 1.2], [cx - (s * w) / 4, fundo - baixo * 0.4]];
  const branco: PQ[] = [...sup, ...inf.slice(1)];
  const ri = Math.min(h * 0.4, w * 0.37) * (humor === 'surpresa' ? 0.8 : 1);
  const ic = add([cx, cy - (humor === 'surpresa' ? 0 : 0.35)], iris);
  g.save();
  g.beginPath();
  suave(g, branco, true);
  g.fillStyle = '#FBFAFF';
  g.fill();
  g.clip();
  elipse(g, ic[0], ic[1], ri, ri, corIris);
  elipse(g, ic[0], ic[1], ri * 0.62, ri * 0.62, mix(corIris, '#FFFFFF', 0.18), 0.5);
  elipse(g, ic[0], ic[1], ri * 0.5, ri * 0.5, '#120E22');
  elipse(g, ic[0] + ri * 0.38, ic[1] - ri * 0.42, ri * 0.3, ri * 0.3, '#FFFFFF');
  elipse(g, ic[0] - ri * 0.35, ic[1] + ri * 0.35, ri * 0.13, ri * 0.13, '#FFFFFF', 0.8);
  // sombra da pálpebra de cima no branco
  g.translate(0, 0.6);
  traco(g, sup, 0.9, '#C4BFE2', 0.25);
  g.restore();
  traco(g, sup, 1.12);
  if (cil) traco(g, [out, [out[0] + s * 1.6, out[1] - 0.9]], 0.95);
  traco(g, inf, 0.6, TINTA, 0.55);
  traco(g, [[cx - s * w * 0.3, topo - 1.5], [cx + s * w * 0.05, topo - 2.1], [cx + s * w * 0.42, topo - 1.4]], 0.55, TINTA, 0.45);
}

function sobrancelha(g: CanvasRenderingContext2D, ini: Pt, fim: Pt, arco: number, grossura: number, cor: string, meio = 0.12) {
  const m = mul(add(ini, fim), 0.5);
  const n = perp(norm(sub(fim, ini)));
  const up: Pt = n[1] < 0 ? n : mul(n, -1);
  const pico = add(add(m, mul(sub(fim, ini), meio)), mul(up, arco));
  const a = add(ini, mul(up, grossura * 0.5));
  const b = add(pico, mul(up, grossura * 0.55));
  const cc = add(pico, mul(up, -grossura * 0.5));
  const d = add(ini, mul(up, -grossura * 0.5));
  g.save();
  g.fillStyle = cor;
  g.beginPath();
  suave(g, [a, b, [fim[0], fim[1], 1], cc, d], true);
  g.fill();
  g.restore();
}

/** pinta o rosto plano (coordenadas do 2D) num contexto já transformado */
function rostoPlano(g: CanvasRenderingContext2D, P: PintaSerie, humor: HumorSerie, piscar: boolean) {
  const f = P.genero === 'f';
  const pele = P.pele;
  const ps = sombraPele(pele);
  const h = H[humor];
  const abre = piscar ? 0 : h.abre;
  const oy = OLHOS_Y;
  const bx = 0,
    by = BOCA_Y;
  // ---- barba (por baixo de tudo, como no 2D)
  if (P.barba && P.barba !== 'nada') {
    const cor = P.corCabelo;
    const barba: PQ[] = [[-22.6, 1], [-22.4, 9], [-19.6, 17], [-13.6, 25.4], [-5.4, 30.2], [0, 30.8], [5.4, 30.2], [13.6, 25.4], [19.6, 17], [22.4, 9], [22.6, 1], [20.4, 2.6], [19, 9], [15, 13.6], [8, 15.6], [0, 15.2], [-8, 15.6], [-15, 13.6], [-19, 9], [-20.4, 2.6]];
    const big: PQ[] = [[-7.4, 13.6], [-4, 11.2], [0, 12.0], [4, 11.2], [7.4, 13.6], [4, 13.0], [0, 13.4], [-4, 13.0]];
    const preenche = (pts: PQ[], c: string, op: number) => {
      g.save();
      g.globalAlpha = op;
      g.fillStyle = c;
      g.beginPath();
      suave(g, pts, true);
      g.fill();
      g.restore();
    };
    if (P.barba === 'cheia') {
      preenche(barba, cor, 1);
      traco(g, [[-12, 24], [0, 28.6], [12, 24]], 1.2, mix(cor, '#C9B8FF', 0.3), 0.6);
      preenche(big, cor, 1);
    } else if (P.barba === 'rala') {
      preenche(barba, cor, 0.42);
      preenche(big, cor, 0.6);
    } else {
      preenche(big, cor, 1);
      traco(g, [[-5, 12.8], [0, 12.4], [5, 12.8]], 0.8, '#FFFFFF', 0.5);
    }
  }
  // ---- blush só com emoção (feliz)
  if (humor === 'feliz') for (const s of [-1, 1]) elipse(g, 13.4 * s, 9.6, 4.4, 2.6, mix(pele, '#FF6B7A', 0.45), 0.4);
  // ---- olhos + sobrancelhas
  const corSob = P.grisalho ? mix(P.corCabelo, '#6E74A8', 0.3) : escurece(P.corCabelo, 0.15);
  const gr = f ? 1.7 : 2.3;
  const olhar: Pt = [0.3, 0.2];
  for (const s of [-1, 1]) {
    olho(g, OLHO_X * s, oy, 10, 8.6, s < 0, abre, h.baixo, olhar, humor, f, P.olhos);
    const ini: Pt = [4.4 * s, oy - 9.4 + h.bro + h.bIn];
    const fim: Pt = [15 * s, oy - 9.6 + h.bro - h.bIn * 0.3];
    sobrancelha(g, ini, fim, h.arco, gr, corSob, humor === 'surpresa' ? 0 : 0.12);
  }
  if (humor === 'cansado') for (const x of [-9.8, 9.8]) traco(g, [[x - 3.4, oy + 4.8], [x, oy + 6], [x + 3.4, oy + 4.8]], 0.7, ps, 0.9);
  // ---- nariz: cunha de sombra do lado de lá da luz, brilho e a narina
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = ps;
  g.beginPath();
  suave(g, [[-1.2, 2.6], [-2.6, 7.8], [-2.8, 9.8], [-0.6, 9.6], [-0.4, 5]], true);
  g.fill();
  g.restore();
  elipse(g, 0.8, 7.8, 1.5, 1.1, '#FFFFFF', 0.22);
  traco(g, [[-3.4, 8.6], [-2.4, 10.4], [0, 10.9], [2.4, 10.4], [3.4, 8.6]], 0.95);
  // ---- marcas de idade
  if (P.idoso)
    for (const s of [-1, 1]) {
      traco(g, [[4.6 * s, 10.6], [7.4 * s, 13.8], [7.8 * s, 17.4]], 0.7, TINTA, 0.6);
      traco(g, [[15.6 * s, -0.6], [17.6 * s, -1.6]], 0.55, TINTA, 0.6);
      traco(g, [[15.8 * s, 1.4], [17.8 * s, 1.8]], 0.55, TINTA, 0.6);
    }
  // ---- boca, exatamente na âncora
  const wl = 6.4,
    wr = 6.4;
  const lab = mix(pele, '#B23A55', 0.35);
  if (f && humor !== 'surpresa' && humor !== 'feliz') elipse(g, bx - 0.4, by + 2.2, wl * 0.42, 1.4, lab, 0.55);
  if (humor === 'feliz') {
    const d: PQ[] = [[bx - wl, by - 1.2, 1], [bx, by - 0.2], [bx + wr, by - 1.5, 1], [bx + wr * 0.5, by + 3.8], [bx - wl * 0.2, by + 5.2], [bx - wl * 0.7, by + 3.2]];
    g.save();
    g.beginPath();
    suave(g, d, true);
    g.fillStyle = '#4A1830';
    g.fill();
    g.clip();
    g.fillStyle = '#FBFAFF';
    g.fillRect(bx - wl - 1, by - 2.2, wl + wr + 2, 3.1);
    elipse(g, bx - 0.4, by + 5.4, wl * 0.55, 2.4, '#E2677E');
    g.restore();
    g.save();
    g.strokeStyle = TINTA;
    g.lineWidth = 0.95 * SK;
    g.lineJoin = 'round';
    g.beginPath();
    suave(g, d, true);
    g.stroke();
    g.restore();
  } else if (humor === 'surpresa') {
    g.save();
    g.fillStyle = '#4A1830';
    g.strokeStyle = TINTA;
    g.lineWidth = 0.95 * SK;
    g.beginPath();
    g.ellipse(bx, by + 1.2, 2.6, 3.4, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
    elipse(g, bx, by + 3, 1.5, 0.9, '#E2677E');
  } else if (humor === 'cansado') {
    traco(g, [[bx - wl * 0.7, by + 0.5], [bx - wl * 0.2, by + 0.7], [bx + wr * 0.4, by + 0.65], [bx + wr * 0.7, by + 0.35]], 0.85);
  } else if (humor === 'focado') {
    traco(g, [[bx - wl * 0.55, by + 0.5], [bx, by + 0.45], [bx + wr * 0.55, by - 0.15]], 1.0);
    traco(g, [[bx + wr * 0.55, by - 0.15], [bx + wr * 0.72, by - 0.7]], 0.65);
  } else if (humor === 'serio') {
    traco(g, [[bx - wl * 0.6, by + 0.4], [bx, by + 0.6], [bx + wr * 0.6, by + 0.4]], 0.95);
  } else {
    traco(g, [[bx - wl, by - 1.0], [bx - wl * 0.3, by + 1.15], [bx + wr * 0.4, by + 1.05], [bx + wr, by - 1.35]], 0.92);
    traco(g, [[bx - wl * 0.35, by + 3.2], [bx + wr * 0.25, by + 3.1]], 0.8, lab, 0.9);
  }
}

// ------------------------------------------------------------------ projeção na cabeça

/** o desenho plano: px por unidade e o tamanho (a cabeça 48 × 58 + margem pra barba e cílio) */
const S = 18;
const FW = 60 * S,
  FH = 70 * S;

/**
 * Pinta o rosto plano e projeta na janela do decalque (yaw ±phi, colatitude t0..t1, `px` texels por
 * radiano). Devolve o canvas do decalque (RGBA, transparente fora do desenho).
 */
export function rostoSerieCanvas(P: PintaSerie, humor: HumorSerie, piscar: boolean, jan: { tw: number; th: number; px: number; phi: number; t0: number }): HTMLCanvasElement {
  const plano = document.createElement('canvas');
  plano.width = FW;
  plano.height = FH;
  const g = plano.getContext('2d')!;
  g.setTransform(S, 0, 0, S, FW / 2, FH / 2);
  rostoPlano(g, P, humor, piscar);
  const src = g.getImageData(0, 0, FW, FH).data;
  const out = document.createElement('canvas');
  out.width = jan.tw;
  out.height = jan.th;
  const og = out.getContext('2d')!;
  const img = og.createImageData(jan.tw, jan.th);
  const o = img.data;
  // cabeça 3D → desenho: x ∈ [−HA, HA] ↔ [−24, 24]; y ∈ [−HB_BAIXO, HB] ↔ [29, −29] (y do desenho pra baixo)
  const kx = 24 / HA;
  const ky = 58 / (HB + HB_BAIXO);
  const meio = (HB - HB_BAIXO) / 2;
  for (let j = 0; j < jan.th; j++) {
    const pitch = Math.PI / 2 - jan.t0 - (j + 0.5) / jan.px;
    // o queixo afina: a largura da cabeça nesta altura (o contorno do desenho já afina igual)
    const cp = Math.cos(pitch) * afina(-Math.sin(pitch));
    const y = (pitch < 0 ? HB_BAIXO : HB) * Math.sin(pitch);
    const fy = FH / 2 + -(y - meio) * ky * S - 0.5;
    const y0 = Math.floor(fy),
      ty = fy - y0;
    if (y0 < 0 || y0 + 1 >= FH) continue;
    for (let i = 0; i < jan.tw; i++) {
      const yaw = (i + 0.5) / jan.px - jan.phi;
      const fx = FW / 2 + Math.sin(yaw) * cp * HA * kx * S - 0.5;
      const x0 = Math.floor(fx),
        tx = fx - x0;
      if (x0 < 0 || x0 + 1 >= FW) continue;
      // bilinear em alfa pré-multiplicado (sem franja escura na borda do traço)
      let r = 0,
        gg = 0,
        b = 0,
        a = 0;
      for (let k = 0; k < 4; k++) {
        const dx = k & 1,
          dy = k >> 1;
        const w = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty);
        const q = ((y0 + dy) * FW + x0 + dx) * 4;
        const al = (src[q + 3] / 255) * w;
        r += src[q] * al;
        gg += src[q + 1] * al;
        b += src[q + 2] * al;
        a += al;
      }
      const p = (j * jan.tw + i) * 4;
      if (a > 1e-4) {
        o[p] = r / a;
        o[p + 1] = gg / a;
        o[p + 2] = b / a;
        o[p + 3] = a * 255;
      }
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

/** posição de um ponto do desenho (x, y) na superfície da cabeça: [yaw, pitch] */
export function noDesenho(x: number, y: number): [number, number] {
  const ky = 58 / (HB + HB_BAIXO);
  const meio = (HB - HB_BAIXO) / 2;
  const yw = meio - y / ky;
  const pitch = Math.asin(Math.max(-1, Math.min(1, yw / (yw < 0 ? HB_BAIXO : HB))));
  const xw = (x / 24) * HA;
  const yaw = Math.asin(Math.max(-1, Math.min(1, xw / (HA * Math.cos(pitch) * afina(-Math.sin(pitch))))));
  return [yaw, pitch];
}

/** expressão do motor → humor do 2D */
export function humorDe(e: string): HumorSerie {
  if (e === 'feliz') return 'feliz';
  if (e === 'surpreso' || e === 'surpresa') return 'surpresa';
  if (e === 'cansado') return 'cansado';
  if (e === 'focado' || e === 'determinado') return 'focado';
  if (e === 'serio' || e === 'sério') return 'serio';
  return 'ok';
}
