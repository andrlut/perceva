// Corpo novo "Peças" (24/11/2026). Um brinquedo de designer montado em PEÇAS arredondadas separadas, na
// mesma língua da cabeça em órbita: o peito e o quadril são dois seixos, cada membro é uma fila de
// pílulas, e entre uma peça e a outra fica um VÃO pequeno e sempre igual (o da cabeça, em menor). Nada
// de anatomia (músculo, busto, bumbum): a roupa vira a COR DA PEÇA — a manga pinta o braço, o short pinta
// a coxa, a calça pinta coxa e canela.
//
// 'soltos' (padrão) = as peças flutuam; 'unidos' = as mesmas peças encostadas, com juntas de bolinha
// (boneco articulado). Toda junta é uma BOLA com centro no pivô do osso: o membro de baixo começa numa
// calota centrada no pivô, então gira sem mexer no vão (ombro, cotovelo, quadril, joelho); punho e
// tornozelo ganham uma bolinha própria, na mão e no pé, pelo mesmo motivo (o punho gira muito no objeto).
//
// Peças trocáveis por lado: braço forte | robótico; perna forte | prótese | robótica; tronco forte.
import * as THREE from 'three';
import { TAU, canvasTex, clamp, grp, lerp, loft, luma, mix, perfilMembro, shade, torno, type Kit, type Perfil } from '../kit';
import { anelSecao, raioEm } from '../roupa';
import { baseDoPescoco } from '../pescoco';
import { PEGADAS, maoFechada, type Pega } from '../props';
import type { Braco, Look, Perna, Prop } from '../tipos';
import type { CtxCorpo, ResultadoCorpo } from '../corpoNovo';

/**
 * O vão entre peças, igual em toda junta. A cabeça flutua a 0,05; aqui é menor (é junta, não órbita),
 * mas largo o bastante pra sobrar fundo entre os DOIS contornos (cada um tem ~0,012).
 */
export const VAO_PECAS = 0.034;

// metal do robótico (aço-lavanda, nunca cromado), a junta escura e o grafite da lâmina. O metal é um
// valor MÉDIO de propósito: o claro de antes sumia no fundo lilás e lia "manga cinza" de longe.
const METAL = '#8a93c2';
const METAL2 = '#5d6697';
const JUNTA = '#2f3354';
const GRAFITE = '#2b3050';
/** a flexão de cotovelo mais fechada das ações (o auge da rosca) */
const FLEXAO_MAX = 2.25;
/**
 * O vão mínimo no cotovelo nessa flexão. A ponta do braço sobe até ele, mas no máximo COTOVELO_SOBE: mais
 * que isso, o vão do cotovelo em pé ficava visivelmente maior que o das outras juntas (a régua é um vão só).
 */
const VAO_FLEXAO = 0.014;
const COTOVELO_SOBE = 0.008;

const MANGA: Record<string, 'curta' | 'longa' | 'nenhuma'> = {
  camiseta: 'curta',
  camisa: 'curta',
  blusa: 'curta',
  moletom: 'longa',
  jaqueta: 'longa',
  blazer: 'longa',
  'manga-longa': 'longa',
  pijama: 'longa',
  regata: 'nenhuma',
  vestido: 'nenhuma',
  top: 'nenhuma',
};
const DECOTE = ['regata', 'vestido', 'blusa', 'top'];
const COLARINHO = ['camisa', 'jaqueta', 'blazer'];
const CALCA_LONGA = ['jeans', 'calca', 'legging', 'pijama'];

type Ctx2 = CanvasRenderingContext2D;
const sp = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);
const costura = (c: string) => (luma(c) > 0.55 ? shade(c, -0.22) : shade(c, 0.2, -0.05));
const pontilhado = (g: Ctx2, x0: number, y0: number, x1: number, y1: number, cor: string, w = 2, dash = 7) => {
  g.save();
  g.strokeStyle = cor;
  g.lineWidth = w;
  g.setLineDash([dash, dash * 0.8]);
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.restore();
};
const canelado = (g: Ctx2, y0: number, y1: number, W: number, base: string, passo = 9) => {
  g.fillStyle = base;
  g.fillRect(0, y0, W, y1 - y0);
  g.fillStyle = shade(base, -0.06);
  for (let x = 0; x < W; x += passo) g.fillRect(x, y0, passo * 0.38, y1 - y0);
};
const bolinha = (g: Ctx2, x: number, y: number, r: number) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};

// ------------------------------------------------------------------ o seixo (peito, quadril, saia)

/**
 * Seixo: calota de baixo (polo em yB) → parede (de yE a yS, a meia-largura vai de Wb a Ws) → cúpula de
 * cima, que fecha num polo (hx = 0) ou num BURACO de gola (hx, hz). Seção em superelipse (e < 1 = mais
 * "caixa de brinquedo"); frente (F) e costas (B) com profundidades próprias.
 */
type Seixo = { yB: number; yE: number; yS: number; yT: number; Wb: number; Ws: number; Fb: number; Fs: number; Bb: number; Bs: number; hx: number; hz: number; e: number };
type Forma = {
  geo: THREE.BufferGeometry;
  /** ponto da superfície no parâmetro s (0 = polo de baixo, 1 = topo) e ângulo th (0 = frente) */
  ponto: (s: number, th: number, o: THREE.Vector3) => THREE.Vector3;
  /** o v da textura onde começa a parede e onde começa a cúpula */
  vE: number;
  vS: number;
};

const quartoElipse = (a: number, b: number) => (Math.PI / 4) * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function seixo(S: Seixo, nv = 52, nu = 52): Forma {
  const secao = (y: number, th: number, o: THREE.Vector3) => {
    const t = clamp((y - S.yE) / Math.max(1e-6, S.yS - S.yE), 0, 1);
    const k = t * t * (3 - 2 * t);
    const W = lerp(S.Wb, S.Ws, k),
      F = lerp(S.Fb, S.Fs, k),
      B = lerp(S.Bb, S.Bs, k);
    const s = Math.sin(th),
      c = Math.cos(th);
    return o.set(W * sp(s, S.e), y, (c > 0 ? F : B) * sp(c, S.e));
  };
  // os três trechos dividem o v pelo comprimento (a textura não estica)
  const Lb = quartoElipse((S.Wb + (S.Fb + S.Bb) / 2) / 2, S.yE - S.yB);
  const Lm = Math.hypot(S.yS - S.yE, S.Ws - S.Wb);
  const Lt = quartoElipse((S.Ws - S.hx + (S.Fs + S.Bs) / 2 - S.hz) / 2, S.yT - S.yS);
  const Ltot = Lb + Lm + Lt;
  const s1 = Lb / Ltot,
    s2 = (Lb + Lm) / Ltot;
  const P = new THREE.Vector3();
  const ponto = (s: number, th: number, o: THREE.Vector3) => {
    if (s <= s1) {
      const phi = (1 - s / s1) * (Math.PI / 2);
      secao(S.yE, th, P);
      return o.set(P.x * Math.cos(phi), S.yE - (S.yE - S.yB) * Math.sin(phi), P.z * Math.cos(phi));
    }
    if (s <= s2) return secao(lerp(S.yE, S.yS, (s - s1) / (s2 - s1)), th, o);
    const phi = ((s - s2) / (1 - s2)) * (Math.PI / 2);
    secao(S.yS, th, P);
    const hx = S.hx * Math.sin(th),
      hz = S.hz * Math.cos(th);
    return o.set(hx + (P.x - hx) * Math.cos(phi), S.yS + (S.yT - S.yS) * Math.sin(phi), hz + (P.z - hz) * Math.cos(phi));
  };
  const geo = loft(
    (v, u, o) => {
      ponto(v, (u - 0.5) * TAU, o);
    },
    nv,
    nu,
    { baixo: true, cima: S.hx <= 0 },
  );
  return { geo, ponto, vE: s1, vS: s2 };
}

/** pontos da superfície do seixo (amostra), pra medir distâncias sem refazer a forma a cada passo */
function amostra(f: Forma): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) for (let j = 0; j < 48; j++) pts.push(f.ponto(i / 40, (j / 48) * TAU, new THREE.Vector3()));
  return pts;
}
/** a menor distância de um ponto à superfície amostrada, com a peça deslocada dy em Y */
function distSeixo(pts: THREE.Vector3[], c: THREE.Vector3, dy: number): number {
  let d2 = Infinity;
  for (const p of pts) d2 = Math.min(d2, (p.x - c.x) ** 2 + (p.y + dy - c.y) ** 2 + (p.z - c.z) ** 2);
  return Math.sqrt(d2);
}

// ------------------------------------------------------------------ texturas

/** o peito: u dá a volta (0,5 = frente), v sobe do polo de baixo (0) ao buraco da gola (1) */
function texPeito(tipo: string, cor: string, cor2: string, pele: string, vE: number, vS: number): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, W, H) => {
    const Y = (v: number) => (1 - v) * H;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    for (const u of [0.25, 0.75]) {
      g.fillStyle = shade(cor, -0.05);
      g.fillRect(u * W - 1.5, 0, 3, H);
    }
    const st = costura(cor);
    const vM = (k: number) => lerp(vE, vS, k); // altura na parede (0 = embaixo, 1 = ombro)
    const barra = Y(vE * 0.82);
    if (tipo === 'moletom') {
      canelado(g, Y(vE + 0.05), H, W, shade(cor, -0.04));
      // bolso canguru
      const x0 = 0.38 * W,
        x1 = 0.62 * W,
        y0 = Y(vM(0.45)),
        y1 = Y(vE + 0.06);
      g.fillStyle = shade(cor, -0.045);
      g.beginPath();
      g.moveTo(x0 + 18, y0);
      g.lineTo(x1 - 18, y0);
      g.lineTo(x1, y0 + 30);
      g.lineTo(x1, y1);
      g.lineTo(x0, y1);
      g.lineTo(x0, y0 + 30);
      g.closePath();
      g.fill();
      g.strokeStyle = shade(cor, -0.14);
      g.lineWidth = 3;
      g.stroke();
      pontilhado(g, x0 + 22, y0 + 7, x1 - 22, y0 + 7, st, 2, 6);
    } else if (tipo === 'jaqueta') {
      g.fillStyle = shade(cor, -0.16);
      g.fillRect(0.5 * W - 4, 0, 8, H);
      g.fillStyle = '#e8eaf6';
      for (let y = 4; y < H; y += 9) g.fillRect(0.5 * W - 5, y, 10, 3);
      g.fillStyle = '#ffd36b';
      g.beginPath();
      g.roundRect(0.5 * W - 7, Y(0.93), 14, 24, 4);
      g.fill();
      g.strokeStyle = shade(cor, -0.2);
      g.lineWidth = 4;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0.5 * W + s * 44, Y(vM(0.5)));
        g.lineTo(0.5 * W + s * 70, Y(vM(0.18)));
        g.stroke();
      }
      canelado(g, Y(vE + 0.04), H, W, shade(cor, -0.06), 8);
      pontilhado(g, 0, Y(vM(0.82)), W, Y(vM(0.82)), st, 2, 7);
    } else if (tipo === 'blazer') {
      // camisa por baixo, em V, e as lapelas
      g.fillStyle = cor2;
      g.beginPath();
      g.moveTo(0.41 * W, 0);
      g.lineTo(0.59 * W, 0);
      g.lineTo(0.5 * W, Y(vM(0.42)));
      g.closePath();
      g.fill();
      g.strokeStyle = shade(cor, -0.2);
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(0.39 * W, 0);
      g.lineTo(0.455 * W, Y(vM(0.5)));
      g.lineTo(0.5 * W, Y(vM(0.38)));
      g.lineTo(0.545 * W, Y(vM(0.5)));
      g.lineTo(0.61 * W, 0);
      g.stroke();
      g.fillStyle = shade(cor, -0.22);
      for (const k of [0.26, 0.1]) bolinha(g, 0.5 * W, Y(vM(k)), 6);
      g.fillStyle = shade(cor, -0.08);
      for (const u of [0.37, 0.63]) {
        g.beginPath();
        g.roundRect(u * W - 26, Y(vM(0.16)), 52, 12, 4);
        g.fill();
      }
      pontilhado(g, 0, barra, W, barra, st, 2, 6);
    } else if (tipo === 'camisa' || tipo === 'pijama') {
      if (tipo === 'pijama') {
        g.fillStyle = cor2;
        for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
      }
      g.fillStyle = shade(cor, -0.05);
      g.fillRect(0.5 * W - 10, 0, 20, H);
      g.strokeStyle = shade(cor, -0.14);
      g.lineWidth = 2;
      g.strokeRect(0.5 * W - 10, -2, 20, H + 4);
      g.fillStyle = tipo === 'pijama' ? '#ffffff' : cor2 === cor ? shade(cor, -0.25) : cor2;
      for (const k of [0.92, 0.66, 0.4, 0.14]) bolinha(g, 0.5 * W, Y(vM(k)), 6);
      if (tipo === 'camisa') {
        g.strokeStyle = shade(cor, -0.16);
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(0.585 * W, Y(vM(0.86)), 40, 40, 5);
        g.stroke();
      }
      pontilhado(g, 0, barra, W, barra, st, 2, 6);
    } else if (DECOTE.includes(tipo)) {
      // decote pintado (pele), com viés; o buraco da gola fica no meio do decote
      const fundo = (1 - vS) * H * (tipo === 'blusa' ? 0.8 : tipo === 'vestido' ? 1.05 : 1.2);
      for (const uc of [0.5, 0.0, 1.0]) {
        const larg = (uc === 0.5 ? (tipo === 'blusa' ? 0.13 : 0.12) : 0.1) * W;
        const prof = uc === 0.5 ? fundo : fundo * 0.62;
        g.fillStyle = pele;
        g.beginPath();
        g.ellipse(uc * W, 0, larg, prof, 0, 0, TAU);
        g.fill();
        g.strokeStyle = cor2 === cor ? shade(cor, -0.12) : cor2;
        g.lineWidth = 9;
        g.beginPath();
        g.ellipse(uc * W, 0, larg + 4, prof + 4, 0, 0, TAU);
        g.stroke();
      }
      if (tipo === 'regata' && cor2 !== cor) {
        g.fillStyle = cor2;
        for (const u of [0.25, 0.75]) g.fillRect(u * W - 7, Y(vS), 14, H);
      }
      if (tipo === 'top') {
        // top curto: a barra sobe e a pele aparece embaixo
        const yc = Y(vM(0.32));
        g.fillStyle = pele;
        g.fillRect(0, yc, W, H - yc);
        g.fillStyle = shade(cor, -0.08);
        g.fillRect(0, yc - 10, W, 10);
      } else if (tipo !== 'vestido') pontilhado(g, 0, barra, W, barra, st, 2, 6);
    } else {
      // camiseta / manga-longa
      pontilhado(g, 0, barra, W, barra, st, 2, 6);
      if (cor2 !== cor) {
        g.fillStyle = cor2;
        g.fillRect(0, Y(vM(0.66)), W, 16);
      }
    }
  });
}

/** o quadril (calça, short, legging): v sobe do polo de baixo ao de cima; o cós fica em vS */
function texQuadril(tipo: string, cor: string, cor2: string, vE: number, vS: number): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, W, H) => {
    const Y = (v: number) => (1 - v) * H;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const ouro = '#e9b85a';
    if (tipo === 'jeans') {
      g.strokeStyle = shade(cor, 0.035);
      g.lineWidth = 2;
      for (let x = -H; x < W; x += 10) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + H, 0);
        g.stroke();
      }
      g.strokeStyle = ouro;
      g.setLineDash([6, 5]);
      g.lineWidth = 2.5;
      // braguilha em J e os bolsos (frente e trás)
      g.beginPath();
      g.moveTo(0.525 * W, Y(vS - 0.04));
      g.lineTo(0.525 * W, Y(vE + 0.06));
      g.quadraticCurveTo(0.525 * W, Y(vE - 0.02), 0.503 * W, Y(vE - 0.03));
      g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0.5 * W + s * 0.075 * W, Y(vS - 0.03));
        g.quadraticCurveTo(0.5 * W + s * 0.09 * W, Y(vE + 0.12), 0.5 * W + s * 0.18 * W, Y(vE + 0.1));
        g.stroke();
      }
      for (const uc of [0.09, 0.91]) {
        g.beginPath();
        g.moveTo(uc * W - 30, Y(vS - 0.06));
        g.lineTo(uc * W + 30, Y(vS - 0.06));
        g.lineTo(uc * W + 26, Y(vE + 0.02));
        g.lineTo(uc * W, Y(vE - 0.05));
        g.lineTo(uc * W - 26, Y(vE + 0.02));
        g.closePath();
        g.stroke();
      }
      g.setLineDash([]);
    } else if (tipo === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
    } else if (tipo === 'calca') {
      g.strokeStyle = shade(cor, -0.12);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0.5 * W, Y(vS - 0.03));
      g.lineTo(0.5 * W, Y(vE));
      g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0.5 * W + s * 0.08 * W, Y(vS - 0.03));
        g.lineTo(0.5 * W + s * 0.15 * W, Y(vE + 0.1));
        g.stroke();
      }
    } else {
      // short, bermuda, legging: as faixas do lado
      g.fillStyle = cor2;
      for (const u of [0.25, 0.75]) g.fillRect(u * W - 7, 0, 14, H);
    }
    // cós PINTADO na borda de cima (um anel 3D ali lia "tampa"): passantes no jeans e na calça,
    // elástico canelado no resto
    const y0 = Y(vS + 0.085),
      y1 = Y(vS - 0.005);
    if (tipo === 'jeans' || tipo === 'calca') {
      g.fillStyle = shade(cor, -0.07);
      g.fillRect(0, y0, W, y1 - y0);
      pontilhado(g, 0, y1 - 4, W, y1 - 4, tipo === 'jeans' ? ouro : costura(cor), 2, 6);
      g.fillStyle = shade(cor, -0.13);
      for (const u of [0.06, 0.3, 0.43, 0.57, 0.7, 0.94]) g.fillRect(u * W - 4, y0, 8, y1 - y0 + 6);
      if (tipo === 'jeans') {
        g.fillStyle = '#c9a24a';
        bolinha(g, 0.5 * W, (y0 + y1) / 2, 7);
      }
    } else canelado(g, y0, y1, W, shade(cor, -0.07), 8);
  });
}

/**
 * membro coberto (manga, perna da calça): u dá a volta (0,5 = frente), v sobe (0 = ponta de baixo).
 * `barra` = o v da barra pintada (a da manga curta: um anel 3D ali lia "boia de braço").
 */
function texMembro(tipo: string, cor: string, cor2: string, barra?: number): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W, H) => {
    desenhaMembro(g, W, H, tipo, cor, cor2);
    if (barra !== undefined) {
      const y = (1 - barra) * H;
      g.fillStyle = shade(cor, -0.1);
      g.fillRect(0, y - 5, W, 10);
      pontilhado(g, 0, y - 10, W, y - 10, costura(cor), 1.5, 5);
    }
  });
}
function desenhaMembro(g: Ctx2, W: number, H: number, tipo: string, cor: string, cor2: string) {
  g.fillStyle = cor;
  g.fillRect(0, 0, W, H);
  if (tipo === 'jeans') {
    g.strokeStyle = shade(cor, 0.035);
    g.lineWidth = 2;
    for (let x = -H; x < W; x += 10) {
      g.beginPath();
      g.moveTo(x, H);
      g.lineTo(x + H, 0);
      g.stroke();
    }
    for (const u of [0.25, 0.75]) {
      g.fillStyle = shade(cor, -0.08);
      g.fillRect(u * W - 2, 0, 4, H);
      pontilhado(g, u * W - 7, 0, u * W - 7, H, '#e9b85a', 2, 6);
    }
  } else if (tipo === 'pijama') {
    g.fillStyle = cor2;
    for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
  } else if (tipo === 'legging' || tipo === 'short' || tipo === 'bermuda') {
    g.fillStyle = cor2;
    for (const u of [0.25, 0.75]) g.fillRect(u * W - 6, 0, 12, H);
  } else {
    for (const u of [0.25, 0.75]) {
      g.fillStyle = shade(cor, -0.06);
      g.fillRect(u * W - 1.5, 0, 3, H);
    }
  }
}

/** o v da textura (0 = ponta de baixo) na altura y de um torno: o mesmo comprimento de arco do torno() */
function vEm(perfil0: Perfil, y: number): number {
  const p = perfil0[0].y > perfil0[perfil0.length - 1].y ? [...perfil0].reverse() : perfil0;
  let s = 0,
    tot = 0;
  for (let i = 1; i < p.length; i++) tot += Math.hypot(p[i].y - p[i - 1].y, p[i].r - p[i - 1].r);
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i].y - p[i - 1].y, p[i].r - p[i - 1].r);
    if (p[i].y >= y) return (s + d * clamp((y - p[i - 1].y) / Math.max(1e-9, p[i].y - p[i - 1].y), 0, 1)) / tot;
    s += d;
  }
  return 1;
}

/** pontos da superfície de um torno (em volta de Y), com a seção achatada em Z por kz */
function pontosTorno(p: Perfil, kz: number, n = 20): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const q of p) for (let j = 0; j < n; j++) out.push(new THREE.Vector3(q.r * Math.sin((j / n) * TAU), q.y, q.r * Math.cos((j / n) * TAU) * kz));
  return out;
}
function menorDist(a: THREE.Vector3[], b: THREE.Vector3[]): number {
  let d2 = Infinity;
  for (const p of a) for (const q of b) d2 = Math.min(d2, p.distanceToSquared(q));
  return Math.sqrt(d2);
}

// ------------------------------------------------------------------ medidas das peças

type Lado = 'L' | 'R';
type MedBraco = { u0: number; um: number; u1: number; f0: number; fm: number; f1: number; punho: number };
type MedPerna = { t0: number; tm: number; t1: number; s0: number; sm: number; s1: number };

/**
 * braço: pílula do ombro ao cotovelo e do cotovelo ao punho, as duas em GOTA (largas em cima, afinando
 * descendo). A gota também abre espaço no cotovelo: na rosca o antebraço dobra até perto da ponta do
 * braço, e com pontas finas o vão sobrevive sem alongar o cotovelo em pé. No forte a gota é maior e o
 * ombro é a peça maior: com o antebraço abrindo depois da calota, a silhueta fazia cintura e lia
 * amendoim/Popeye (músculo desenhado); com o braço quase reto e grosso, lia ovo/boia. A gota lê ombro
 * largo — força — sem desenhar nada.
 */
function medBraco(t: Braco, kb: number, kr: number): MedBraco {
  if (t === 'forte') return { u0: 0.096 * kb, um: 0.09 * kb, u1: 0.068 * kb, f0: 0.084 * kb, fm: 0.078 * kb, f1: 0.06 * kb, punho: 0.046 * kr };
  return { u0: 0.064 * kb, um: 0.06 * kb, u1: 0.046 * kb, f0: 0.056 * kb, fm: 0.05 * kb, f1: 0.044 * kb, punho: 0.037 * kr };
}
/** perna forte: o mais largo em cima, afinando pro joelho e pro tornozelo (a coxa quase esfera lia calça-balão) */
function medPerna(t: Perna, kp: number): MedPerna {
  if (t === 'forte') return { t0: 0.112 * kp, tm: 0.11 * kp, t1: 0.084 * kp, s0: 0.09 * kp, sm: 0.085 * kp, s1: 0.064 * kp };
  return { t0: 0.098 * kp, tm: 0.097 * kp, t1: 0.08 * kp, s0: 0.074 * kp, sm: 0.074 * kp, s1: 0.059 * kp };
}
/**
 * As peças fortes leem BLOCO, não boia: a seção achatada de frente pra trás (kz) e a calota de cima
 * achatada (kTopo). A calota achatada fica dentro da esfera do pivô, então o vão da junta não diminui.
 */
const KZ_BRACO_FORTE = 0.9;
const KZ_PERNA_FORTE = 0.88;
const TOPO_FORTE = 0.7;

/** perfilMembro com a calota de cima achatada (kTopo < 1) em direção ao centro dela */
function perfilPeca(y0: number, r0: number, y1: number, r1: number, meio: { t: number; r: number }[], kTopo = 1, n = 7): Perfil {
  const p = perfilMembro(y0, r0, y1, r1, meio, n);
  for (let i = 0; i < n; i++) p[i].y = y0 + (p[i].y - y0) * kTopo;
  return p;
}

// ------------------------------------------------------------------ montagem

export function montaPecas(c: CtxCorpo): ResultadoCorpo {
  const { K, M, L, rig, pele, pecas } = c;
  const unidos = pecas.membros === 'unidos';
  const vao = unidos ? 0 : VAO_PECAS;
  const forte = pecas.tronco === 'forte';
  const cima = L.cima || 'camiseta';
  const baixo = L.baixo || 'calca';
  const cor = L.corCima || '#b07bff';
  const cor2 = L.corCima2 || (cima === 'camiseta' || cima === 'moletom' ? cor : shade(cor, -0.12));
  const corB = L.corBaixo || '#283272';
  const corB2 = shade(corB, 0.18);
  const manga = MANGA[cima] ?? 'curta';
  const vestido = cima === 'vestido';
  const saia = vestido || baixo === 'saia';
  const longa = !saia && CALCA_LONGA.includes(baixo);
  /** a cor de destaque da pessoa (o brilho do robótico, o encaixe da prótese) */
  const destaque = L.corChapeu ?? (cor2 !== cor ? cor2 : cor);
  const brilho = mix(destaque, '#ffffff', 0.22);
  // o raio dos membros acompanha a proporção (como em corpo.ts: o adulto é mais grosso que o chibi)
  const kr = 1 + 0.22 * M.dB,
    kw = M.kw;
  const P = M.c;
  const kb = (0.86 + 0.28 * clamp(P.braco, 0, 1)) * kr;
  const kp = (0.86 + 0.28 * clamp(P.perna, 0, 1)) * kr;
  const nr = M.neckR / c.engrossa;

  const lados: { S: Lado; s: 1 | -1; braco: Braco; perna: Perna }[] = [
    { S: 'L', s: 1, braco: pecas.bracoE ?? 'padrao', perna: pecas.pernaE ?? 'padrao' },
    { S: 'R', s: -1, braco: pecas.bracoD ?? 'padrao', perna: pecas.pernaD ?? 'padrao' },
  ];
  const mb = { L: medBraco(lados[0].braco, kb, kr), R: medBraco(lados[1].braco, kb, kr) };
  const mp = { L: medPerna(lados[0].perna, kp), R: medPerna(lados[1].perna, kp) };
  const tornozelo = 0.044 * kr;
  /**
   * 'unidos': a bola da junta é um DETALHE de design — maior que as peças e num tom que contrasta com
   * elas (no tom da peça ela sumia e o corpo lia manequim). Pano claro escurece, pano escuro clareia; na
   * pele, um tom abaixo dela; no bicho, a própria pelagem.
   */
  const tomJunta = (hex: string) => (luma(hex) > 0.3 ? shade(hex, -0.2) : shade(hex, 0.16));
  const bolaJunta = (r: number, corPano: string | null, parte: string) => {
    const geo = new THREE.SphereGeometry(r, 24, 18);
    if (corPano) return K.mesh(geo, tomJunta(corPano), { corBase: corPano });
    return c.engrossa > 1 ? K.pele(geo, pele, parte) : K.mesh(geo, shade(pele, luma(pele) > 0.3 ? -0.12 : 0.1));
  };
  /** textura sob demanda: só nasce a que uma peça veste (braço robótico não veste manga) */
  const texs = new Map<string, THREE.CanvasTexture>();
  const tex = (k: string, f: () => THREE.CanvasTexture) => {
    let t = texs.get(k);
    if (!t) texs.set(k, (t = f()));
    return t;
  };

  // ---------- quadris. No humano a perna começa na virilha (a pelve desce até ela); aqui a coxa nasce
  // numa BOLA no pivô e o quadril fica todo acima dela — com o pivô onde estava, o tronco encurtava e a
  // perna parecia sair da cintura. Então o pivô desce (como num boneco, a perna encaixa EMBAIXO da peça
  // do quadril) e o osso da coxa encurta o mesmo tanto: joelho e pé ficam onde estavam, e o motor (que
  // calcula o agachamento por M.LT) continua pondo o pé no chão.
  // O joelho também desce um pouco, pra coxa e canela ficarem parecidas (só a coxa encurtando, a canela
  // ficava longa demais). O tornozelo não se mexe.
  const desce = 0.14 * kr;
  const perna = M.LT + M.LS - desce;
  M.hipPivY -= desce;
  M.LT = perna * 0.485;
  M.LS = perna - M.LT;
  // afasta as bolas se a perna for grossa (as duas não se tocam); com perna forte, a base abre mais um
  // pouco (base larga lê força)
  const t0max = Math.max(mp.L.t0, mp.R.t0);
  const hipX = Math.max(M.hipX, t0max + vao / 2 + 0.006) + (lados.some((l) => l.perna === 'forte') ? 0.01 : 0);
  for (const l of lados) {
    rig['hip' + l.S].position.set(l.s * hipX, M.hipPivY, 0);
    rig['kn' + l.S].position.y = -M.LT;
    rig['ft' + l.S].position.y = -M.LS;
  }
  M.hipX = hipX;

  // ---------- medidas do peito (o quadril acompanha a largura de baixo dele: o tronco lê como uma pilha)
  const om = clamp(P.ombro, 0, 1);
  const Ws = (forte ? 0.27 : 0.2 + 0.024 * om) * kw;
  const Wb = forte ? Ws * 0.66 : Ws * 0.86;

  // ---------- quadril (a peça de baixo do tronco: calça/short/legging) ou a SAIA (sino)
  const hips = rig.hips;
  // 'unidos': o quadril um pouco mais largo que a base do peito, pra continuar lendo pilha de peças
  const Wq = Math.max((forte ? Ws * 0.7 : Wb) * (unidos ? 1.05 : 0.97), hipX + t0max * 0.55);
  const hQ = saia ? 0.16 : 0.165;
  const formaQ = saia
    ? seixo({ yB: -0.02, yE: 0.0, yS: 0.12, yT: hQ, Wb: Wq + 0.08, Ws: Wq * 0.8, Fb: 0.18 * kw, Fs: 0.13 * kw, Bb: 0.175 * kw, Bs: 0.125 * kw, hx: 0, hz: 0, e: 0.9 })
    : seixo({ yB: 0.0, yE: 0.072, yS: 0.1, yT: hQ, Wb: Wq, Ws: Wq * 0.98, Fb: 0.138 * kw, Fs: 0.138 * kw, Bb: 0.132 * kw, Bs: 0.132 * kw, hx: 0, hz: 0, e: 0.86 });
  // sobe a peça até ficar a um VÃO das bolas das coxas (medido, não estimado)
  const bolas = lados.map((l) => new THREE.Vector3(l.s * hipX, M.hipPivY, 0));
  const alvoQ = (S: Lado) => mp[S].t0 + (unidos ? -0.25 * mp[S].t0 : vao);
  const ptsQ = amostra(formaQ);
  let dy = M.hipPivY - 0.05;
  for (let it = 0; it < 200; it++) {
    const ok = lados.every((l, i) => distSeixo(ptsQ, bolas[i], dy) >= alvoQ(l.S));
    if (ok) break;
    dy += 0.0025;
  }
  const corQ = vestido ? cor : corB;
  const yTopoQ = dy + hQ;
  if (saia) {
    const texS = canvasTex(512, 256, (g, W, H) => {
      g.fillStyle = corQ;
      g.fillRect(0, 0, W, H);
      g.fillStyle = shade(corQ, -0.05);
      for (let x = 0; x < W; x += W / 14) g.fillRect(x, 0, 3, H * 0.8);
      pontilhado(g, 0, (1 - formaQ.vE - 0.04) * H, W, (1 - formaQ.vE - 0.04) * H, costura(corQ), 2, 6);
      if (vestido) {
        // a faixa na cintura (o mesmo viés do decote): peito e sino leem UMA peça, não blusa + saia
        g.fillStyle = cor2 !== cor ? cor2 : shade(cor, -0.12);
        g.fillRect(0, (1 - formaQ.vS) * H - 4, W, 18);
      }
    });
    const sino = K.mesh(formaQ.geo, '#ffffff', { map: texS, corBase: corQ });
    sino.position.y = dy;
    sino.name = 'pecas-saia';
    hips.add(sino);
  } else {
    const q = K.mesh(formaQ.geo, '#ffffff', { map: texQuadril(baixo, corB, corB2, formaQ.vE, formaQ.vS), corBase: corB });
    q.position.y = dy;
    q.name = 'pecas-quadril';
    hips.add(q);
  }

  // ---------- peito (a peça de cima: a roupa de cima, com a gola de verdade e a base do pescoço)
  const spine = rig.spine;
  const peito = grp(spine, 0, 0, 0, 'peito');
  rig.peito = peito;
  const yT = M.TL - 0.006;
  const hT = forte ? 0.08 : 0.085;
  const yS = yT - hT;
  // o peito começa um vão acima do quadril; no 'unidos' e no vestido (uma peça só) ele encosta
  const yB = yTopoQ - M.waistY + (unidos || vestido ? -0.012 : vao);
  const capB = Math.min(0.08, (yS - yB) * 0.3);
  const S: Seixo = {
    yB,
    yE: yB + capB,
    yS,
    yT,
    Wb,
    Ws,
    Fb: (forte ? 0.132 : 0.138) * kw,
    Fs: (forte ? 0.182 : 0.15) * kw,
    Bb: (forte ? 0.125 : 0.13) * kw,
    Bs: (forte ? 0.168 : 0.142) * kw,
    hx: nr,
    hz: nr * 0.86,
    e: 0.84,
  };
  const formaP = seixo(S);
  const peca = K.mesh(formaP.geo, '#ffffff', { map: texPeito(cima, cor, cor2, pele, formaP.vE, formaP.vS), side: THREE.DoubleSide, corBase: cor });
  peca.name = 'pecas-peito';
  peito.add(peca);
  if (unidos && !vestido) {
    // a emenda peito/quadril: um anel escuro fino no vinco (sem ele a cintura fechava e lia manequim)
    const yAnel = yB + 0.016;
    let a = 0,
      b = formaP.vE;
    const q = new THREE.Vector3();
    for (let i = 0; i < 30; i++) {
      const s = (a + b) / 2;
      if (formaP.ponto(s, 0, q).y < yAnel) a = s;
      else b = s;
    }
    peito.add(anelSecao(K, (th, o) => formaP.ponto(a, th, o), 0.009, JUNTA, 48, false));
  }
  // base do pescoço: sai do buraco da gola (a seção dela no pé é o tamanho do buraco)
  baseDoPescoco(K, M, peito, pele, { engrossa: c.engrossa, y: yT });
  if (!DECOTE.includes(cima)) {
    const corGola =
      cima === 'camiseta' || cima === 'manga-longa' ? (cor2 !== cor ? cor2 : shade(cor, -0.08)) : shade(cor, -0.1);
    peito.add(anelSecao(K, (th, o) => o.set((nr + 0.007) * Math.sin(th), yT - 0.004, (nr * 0.86 + 0.007) * Math.cos(th)), cima === 'moletom' ? 0.017 : 0.013, corGola));
  }
  const pS = new THREE.Vector3();
  if (COLARINHO.includes(cima)) {
    // gola virada (duas abas) deitada na cúpula, dos lados do buraco
    for (const s of [-1, 1]) {
      formaP.ponto(0.94, s * 0.5, pS);
      const aba = K.caixa(0.075, 0.052, 0.014, 0.007, cima === 'blazer' ? shade(cor, -0.06) : shade(cor, -0.04));
      aba.position.set(pS.x, pS.y + 0.004, pS.z + 0.006);
      aba.rotation.set(-0.95, s * 0.45, s * 0.55);
      peito.add(aba);
    }
  }
  if (cima === 'moletom') {
    // capuz caído atrás: uma BOLSA com a boca pra cima (o forro, um tom abaixo, fecha a boca) e o fundo
    // descendo pelas costas — de costas lê o "U" do capuz deitado com a borda dobrada em cima (o elipsoide
    // colado lia prato; a tigela aberta lia fresta de bolso). E os cordões na frente.
    formaP.ponto(formaP.vS, Math.PI, pS);
    const gc = grp(peito, 0, yS + 0.006, pS.z + 0.006);
    gc.rotation.x = 0.3; // a borda de fora levanta um pouco
    const rx = Ws * 0.52,
      rz = 0.068;
    const bolsa = K.mesh(new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, Math.PI * 0.5), shade(cor, -0.03), { corBase: cor });
    bolsa.scale.set(rx, 0.1, rz);
    bolsa.rotation.x = Math.PI; // a cúpula pra baixo: a boca fica em cima
    gc.add(bolsa);
    const forro = K.mesh(new THREE.CircleGeometry(1, 32), shade(cor, -0.16), { corBase: cor, ol: false });
    forro.scale.set(rx * 0.96, rz * 0.96, 1);
    forro.rotation.x = -Math.PI / 2;
    forro.position.y = -0.004;
    gc.add(forro);
    gc.add(anelSecao(K, (th, o) => o.set(rx * Math.sin(th), 0, rz * Math.cos(th)), 0.012, shade(cor, -0.08), 40));
    for (const s of [-1, 1]) {
      formaP.ponto(0.9, s * 0.32, pS);
      const cord = K.capsula(0.008, 0.07, '#f4f5ff', { ol: false });
      cord.position.set(pS.x, pS.y - 0.05, pS.z + 0.012);
      cord.rotation.x = 0.3;
      peito.add(cord);
    }
  }

  // ---------- braços
  const corMaoL = lados[0].braco === 'robotico' ? METAL : c.corMao;
  const corMaoR = lados[1].braco === 'robotico' ? METAL : c.corMao;
  const tipoManga = cima === 'pijama' ? 'pijama' : 'liso';
  const shXs: number[] = [];
  const X = new THREE.Vector3(1, 0, 0);
  for (const l of lados) {
    const m = mb[l.S];
    const robo = l.braco === 'robotico';
    const kz = l.braco === 'forte' ? KZ_BRACO_FORTE : 1;
    // ombro: a bola do braço a um VÃO da lateral do peito ('unidos': afunda só 0,3 dela, pra continuar à
    // vista). O peito respira (≈ +1% de largura em média): o ombro já nasce com essa folga.
    const shX = Ws * 1.01 + (unidos ? m.u0 * 0.7 : vao + m.u0);
    const sh = rig['sh' + l.S],
      el = rig['el' + l.S],
      wr = rig['wr' + l.S];
    sh.position.x = l.s * shX;
    shXs.push(shX);
    // antebraço: calota de cima no pivô do cotovelo; embaixo, um vão antes da bolinha do punho
    const yF = unidos ? -(M.LF - m.punho * 0.2) : -(M.LF - m.punho - vao - m.f1);
    // braço: calota de cima no pivô do ombro, a de baixo a um vão da bola do cotovelo. Na rosca (cotovelo
    // bem fechado) o antebraço chega perto da ponta do braço e o vão sumia: a ponta sobe o MÍNIMO medido
    // (até COTOVELO_SOBE) pra sobrar VAO_FLEXAO entre as duas peças nessa dobra.
    let yU = unidos ? -M.LU : -(M.LU - m.f0 - vao - m.u1);
    const perfis = (y: number) => (robo ? perfisRobo(m, y, yF) : { pU: perfilPeca(0, m.u0, y, m.u1, [{ t: 0.45, r: m.um }], l.braco === 'forte' ? TOPO_FORTE : 1), pF: perfilMembro(0, m.f0, yF, m.f1, [{ t: 0.4, r: m.fm }]) });
    const p0 = perfis(yU);
    let pU = p0.pU;
    const pF = p0.pF;
    if (!unidos) {
      const dobrado = pontosTorno(pF, kz).map((p) => {
        p.applyAxisAngle(X, -FLEXAO_MAX);
        p.y -= M.LU;
        return p;
      });
      for (let it = 0; it < COTOVELO_SOBE / 0.002 && menorDist(pontosTorno(pU, kz), dobrado) < VAO_FLEXAO; it++) {
        yU += 0.002;
        pU = perfis(yU).pU;
      }
    }
    if (robo) {
      bracoRobo(K, sh, el, wr, pU, pF, yU, yF, m, l.s, unidos, brilho);
      continue;
    }
    const cobreU = manga !== 'nenhuma';
    const cobreF = manga === 'longa';
    // as peças num grupo achatado de frente pra trás (o forte: seção de bloco)
    const segU = grp(sh);
    const segF = grp(el);
    segU.scale.z = segF.scale.z = kz;
    // manga curta: a barra é PINTADA perto da ponta (um anel 3D ali lia "boia de braço")
    const vB = manga === 'curta' ? vEm(pU, yU + 0.01) : undefined;
    const texU = cobreU ? tex('manga' + (vB?.toFixed(3) ?? ''), () => texMembro(tipoManga, cor, cor2, vB)) : null;
    segU.add(cobreU ? K.mesh(torno(pU, 28, 32), '#ffffff', { map: texU, corBase: cor }) : K.pele(torno(pU, 28, 32), pele, 'braco' + l.S));
    segF.add(cobreF ? K.mesh(torno(pF, 28, 30), '#ffffff', { map: tex('manga', () => texMembro(tipoManga, cor, cor2)), corBase: cor }) : K.pele(torno(pF, 28, 30), pele, 'ante' + l.S));
    if (manga === 'longa') {
      // punho canelado na ponta do antebraço
      const rp = raioEm(pF, yF + 0.02) + 0.005;
      const punho = K.mesh(
        torno(
          [
            { y: yF + 0.042, r: rp - 0.004 },
            { y: yF + 0.036, r: rp + 0.002 },
            { y: yF + 0.004, r: rp + 0.002 },
            { y: yF - 0.002, r: rp - 0.006 },
          ],
          24,
          8,
        ),
        '#ffffff',
        { map: tex('punho', () => canvasTex(128, 32, (g, W, H) => canelado(g, 0, H, W, cima === 'moletom' ? shade(cor, -0.05) : shade(cor, -0.08), 6))), side: THREE.DoubleSide, corBase: cor },
      );
      segF.add(punho);
    }
    // unidos: a bola do cotovelo (a cor do antebraço, que é quem gira nela)
    if (unidos) el.add(bolaJunta(Math.max(m.u1, m.f0) * 1.15, cobreF ? cor : null, 'ante' + l.S));
    // a bolinha do punho (é da mão: gira com ela sem mexer no vão)
    wr.add(K.mesh(new THREE.SphereGeometry(m.punho, 20, 16), c.corMao));
    // relógio / pulseira no braço esquerdo
    if (l.S === 'L' && L.pulso && L.pulso !== 'nada') {
      const y = yF + 0.03;
      const r = raioEm(pF, y) + (cobreF ? 0.012 : 0.004);
      if (L.pulso === 'relogio') {
        const pul = K.toro(r + 0.004, 0.011, '#2b3050', { ol: false });
        pul.rotation.x = Math.PI / 2;
        pul.position.y = y;
        segF.add(pul);
        const vis = K.mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 24), '#ffc83d', { metal: true });
        vis.rotation.z = Math.PI / 2;
        vis.position.set(r + 0.01, y, 0);
        segF.add(vis);
      } else {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          const b = K.esfera(0.011, 0.011, 0.011, '#ff7aa8', { ol: false }, 10);
          b.position.set((r + 0.006) * Math.cos(a), y, (r + 0.006) * Math.sin(a));
          segF.add(b);
        }
      }
    }
  }
  M.shX = (shXs[0] + shXs[1]) / 2;

  // ---------- pernas
  // lâmina ou haste: a escolha da pessoa, quando o painel tiver (Pecas.protese); sem ela, pela roupa
  const escolha = pecas.protese;
  const lamina = escolha ? escolha === 'lamina' : proteseLamina(L);
  const texCalca = () => tex('calca', () => texMembro(baixo, corB, corB2));
  for (const l of lados) {
    const m = mp[l.S];
    const kz = l.perna === 'forte' ? KZ_PERNA_FORTE : 1;
    const protese = l.perna === 'protese';
    const hp = rig['hip' + l.S],
      kn = rig['kn' + l.S],
      ft = rig['ft' + l.S];
    // o pé (e a altura do topo dele: a canela para a um vão daí)
    const tipoPe = l.perna === 'robotica' ? 'robo' : protese && lamina ? 'nada' : L.pes || 'tenis';
    const topoPe = montaPe(K, M, L, ft, tipoPe, pele, l.S, tornozelo, protese, brilho);
    const yT2 = unidos ? -M.LT : -(M.LT - m.s0 - vao - m.t1);
    const pT = perfilPeca(0, m.t0, yT2, m.t1, [{ t: 0.4, r: m.tm }], l.perna === 'forte' ? TOPO_FORTE : 1);
    const yC = unidos ? -(M.LS - topoPe * 0.3) : -(M.LS - topoPe - vao - m.s1);
    const pC = perfilMembro(0, m.s0, yC, m.s1, [{ t: 0.35, r: m.sm }]);
    if (l.perna === 'robotica') {
      pernaRobo(K, hp, kn, yT2, yC, m, l.s, unidos, brilho);
      continue;
    }
    const segT = grp(hp);
    const segC = grp(kn);
    segT.scale.z = segC.scale.z = kz;
    // coxa: a peça inteira na cor do short/bermuda/calça (meia capa sobre a bola lia "cogumelo"); a saia
    // e o vestido deixam a coxa de fora
    segT.add(saia ? K.pele(torno(pT, 28, 34), pele, 'coxa' + l.S) : K.mesh(torno(pT, 28, 34), '#ffffff', { map: texCalca(), corBase: corB }));
    if (!saia && (!longa || protese)) {
      // barra: a do bermuda é dobrada (larga, clara); a do short, um viés fino. Do lado da prótese a calça
      // comprida vai ENROLADA acima do joelho: acabando seca na coxa, lia calça cortada; enrolada, é a
      // escolha de quem mostra a prótese.
      const dobra = baixo === 'bermuda' || longa;
      const rb = raioEm(pT, yT2 + 0.012) + (dobra ? 0.009 : 0.005);
      const barra = dobra ? K.mesh(torno(perfilMembro(longa ? 0.024 : 0.016, rb, -0.004, rb, [], 4), 28, 10), shade(corB, 0.12), { corBase: corB }) : K.toro(rb, 0.009, shade(corB, -0.08));
      if (!dobra) barra.rotation.x = Math.PI / 2;
      barra.position.y = yT2 + 0.006;
      segT.add(barra);
    }
    if (unidos) kn.add(bolaJunta(Math.max(m.t1, m.s0) * 1.15, longa && !protese ? corB : null, 'canela' + l.S));
    if (protese) {
      montaProtese(K, M, kn, m, lamina, destaque, pele, l.S);
      continue;
    }
    segC.add(longa ? K.mesh(torno(pC, 28, 34), '#ffffff', { map: texCalca(), corBase: corB }) : K.pele(torno(pC, 28, 34), pele, 'canela' + l.S));
    if (longa && baixo !== 'legging') {
      // barra: o jeans dobrado (claro), a calça com um anel
      const rb = m.s1 + (baixo === 'jeans' ? 0.01 : 0.006);
      const barra = baixo === 'jeans' ? K.mesh(torno(perfilMembro(0.014, rb, -0.006, rb, [], 4), 28, 10), shade(corB, 0.12), { corBase: corB }) : K.toro(rb, 0.009, shade(corB, -0.07));
      if (baixo !== 'jeans') barra.rotation.x = Math.PI / 2;
      barra.position.y = yC + 0.004;
      segC.add(barra);
    }
  }

  // ---------- braço pendurado: abre só o necessário pra mão e antebraço passarem fora do quadril e da coxa
  const yMeioQ = dy + (saia ? 0.0 : 0.075) - M.waistY; // altura (espaço da espinha) da parte mais larga do quadril/saia
  const largQ = saia ? Wq + 0.075 : Wq;
  let abre = 0;
  for (const l of lados) {
    const m = mb[l.S];
    const shX = Math.abs(rig['sh' + l.S].position.x);
    const dvQ = M.shY - yMeioQ;
    const precisaQ = largQ + vao + Math.max(m.fm, m.f0) + 0.006;
    const dvMao = M.LU + M.LF + 0.07;
    const precisaMao = hipX + Math.max(mp.L.t0, mp.R.t0) + vao + 0.065;
    const a = Math.max(Math.atan2(precisaQ - shX, dvQ), Math.atan2(precisaMao - shX, dvMao));
    abre = Math.max(abre, a - 0.12);
  }
  // o motor soma 0,17 na saia/vestido (feito pro sino do corpo humano): aqui o sino já foi medido
  M.abd = Math.max(0, abre);

  return {
    corMaoL,
    corMaoR,
    depois(maos) {
      for (const l of lados) {
        const m = maos[l.S];
        // mão robótica: a pegada de cada objeto nasce de metal, SOB DEMANDA (o motor pede a pegada ao Map
        // e só monta uma, na cor da pele, se não houver)
        if (l.braco === 'robotico') m.pegas = new PegasDeMetal(K, m.mao);
        // braço forte: a luva vazia acompanha o antebraço (a mão miúda no braço grande lia inchado). A
        // pegada não: ela abraça o objeto.
        if (l.braco === 'forte') for (const h of [m.aberta, m.punho, m.espalmada]) h.scale.multiplyScalar(1.15);
      }
      // bicho: o rabo sai das costas da peça do quadril (a pelve humana era mais funda e mais baixa)
      const rabo = hips.getObjectByName('rabo');
      if (rabo) {
        const o = new THREE.Vector3();
        formaQ.ponto(0.5, Math.PI, o);
        rabo.position.set(0, o.y + dy - 0.01, o.z + 0.025);
      }
    },
  };
}

/** as pegadas da mão robótica: a de cada objeto nasce de metal na primeira vez que o motor pede */
class PegasDeMetal extends Map<string, Pega> {
  constructor(
    private K: Kit,
    private mao: THREE.Group,
  ) {
    super();
  }
  get(id: string): Pega | undefined {
    let p = super.get(id);
    if (!p && id in PEGADAS) {
      p = maoFechada(this.K, METAL, PEGADAS[id as Exclude<Prop, 'nada'>]);
      this.K.contornoTudo(p);
      p.visible = false;
      this.mao.add(p);
      super.set(id, p);
    }
    return p;
  }
}

/** prótese: lâmina de corrida com roupa de esporte (short, legging), haste com pé no resto */
const proteseLamina = (L: Look) => L.baixo === 'short' || L.baixo === 'legging' || L.baixo === 'bermuda';

// ------------------------------------------------------------------ pés

/**
 * O pé no osso do tornozelo: uma bolinha no pivô (meia, pele, pelo ou junta) e o calçado embaixo/à
 * frente dela. Devolve até onde o pé sobe acima do pivô (a canela para a um vão daí).
 */
function montaPe(K: Kit, M: { footH: number }, L: Look, ft: THREE.Object3D, tipo: string, pele: string, S: Lado, ra: number, protese: boolean, brilho: string): number {
  const fh = M.footH;
  const g = grp(ft, 0, 0, 0, 'pe' + S);
  // o calçado num grupo com origem no CHÃO: escala de brinquedo (um pouco grande) sem sair do chão
  const cal = grp(g, 0, -fh, 0, 'calcado' + S);
  cal.scale.setScalar(1.14);
  const cor = L.corPes || (tipo === 'tenis' ? '#f4f5ff' : tipo === 'sapato' ? '#3a2a22' : tipo === 'bota' ? '#6b4a2b' : tipo === 'chinelo' ? '#ff8a3d' : '#f4f5ff');
  if (tipo === 'nada') return ra;
  // a bolinha do tornozelo
  const bola = (hex: string | null, raio = ra) => {
    const geo = new THREE.SphereGeometry(raio, 22, 16);
    g.add(protese ? K.mesh(geo, JUNTA) : hex ? K.mesh(geo, hex) : K.pele(geo, pele, 'canela' + S));
  };
  if (tipo === 'robo') {
    g.add(K.mesh(new THREE.SphereGeometry(ra, 22, 16), JUNTA));
    cal.add(posto(K.caixa(0.118, 0.03, 0.24, 0.014, JUNTA), 0, 0.015, 0.036));
    cal.add(posto(K.esfera(0.056, 0.046, 0.1, METAL, { metal: true }), 0, 0.05, 0.032));
    const luz = K.capsula(0.008, 0.07, brilho, { basic: true, ol: false });
    luz.rotation.z = Math.PI / 2;
    luz.position.set(0, 0.072, 0.1);
    luz.rotation.x = -0.5;
    cal.add(luz);
    return ra;
  }
  if (tipo === 'tenis') {
    const sola = luma(cor) > 0.8 ? '#c9cde6' : '#f4f5ff';
    cal.add(posto(K.caixa(0.128, 0.036, 0.25, 0.017, sola), 0, 0.018, 0.036));
    const up = K.mesh(
      new THREE.SphereGeometry(1, 32, 20),
      '#ffffff',
      {
        map: canvasTex(256, 128, (x, W, H) => {
          x.fillStyle = cor;
          x.fillRect(0, 0, W, H);
          x.fillStyle = shade(cor, luma(cor) > 0.6 ? -0.08 : 0.12);
          x.fillRect(W * 0.17, H * 0.45, W * 0.16, H * 0.55);
          x.fillStyle = luma(cor) > 0.8 ? '#7b5cff' : '#f4f5ff';
          x.beginPath();
          x.moveTo(W * 0.5, H * 0.75);
          x.quadraticCurveTo(W * 0.62, H * 0.55, W * 0.75, H * 0.6);
          x.lineTo(W * 0.75, H * 0.68);
          x.quadraticCurveTo(W * 0.62, H * 0.65, W * 0.52, H * 0.82);
          x.fill();
        }),
      },
    );
    up.scale.set(0.06, 0.05, 0.108);
    up.position.set(0, 0.062, 0.03);
    cal.add(up);
    bola(protese ? JUNTA : '#eef0fb');
    return ra;
  }
  if (tipo === 'sapato') {
    cal.add(posto(K.caixa(0.116, 0.024, 0.24, 0.011, shade(cor, -0.14)), 0, 0.012, 0.036));
    cal.add(posto(K.caixa(0.1, 0.03, 0.05, 0.01, shade(cor, -0.14)), 0, 0.02, -0.046));
    cal.add(posto(K.esfera(0.056, 0.045, 0.108, cor), 0, 0.05, 0.034));
    bola(protese ? JUNTA : '#3a3f66');
    return ra;
  }
  if (tipo === 'bota') {
    cal.add(posto(K.caixa(0.124, 0.036, 0.24, 0.016, shade(cor, -0.3)), 0, 0.018, 0.036));
    cal.add(posto(K.esfera(0.06, 0.054, 0.108, cor), 0, 0.06, 0.034));
    const cano = K.mesh(torno(perfilMembro(0.03, ra + 0.012, -0.05, ra + 0.014, [], 6), 26, 16), cor);
    g.add(cano);
    return 0.03 + ra + 0.012;
  }
  if (tipo === 'chinelo') {
    cal.add(posto(K.caixa(0.116, 0.02, 0.24, 0.01, cor), 0, 0.01, 0.036));
    cal.add(posto(K.pele(new THREE.SphereGeometry(1, 28, 18), pele, 'pe' + S), 0, 0.048, 0.03, [0.054, 0.045, 0.098]));
    const tira = K.toro(0.05, 0.009, shade(cor, -0.1), {}, Math.PI, 8, 20);
    tira.position.set(0, 0.05, 0.065);
    tira.rotation.set(-0.5, 0, 0);
    cal.add(tira);
    bola(null);
    return ra;
  }
  if (tipo === 'casco') {
    for (const k of [-1, 1]) {
      const lobo = K.esfera(0.034, 0.048, 0.078, cor);
      lobo.position.set(k * 0.03, 0.048, 0.03);
      lobo.rotation.y = k * 0.1;
      cal.add(lobo);
    }
    cal.add(posto(K.esfera(0.06, 0.03, 0.062, cor), 0, 0.084, 0.006));
    bola(null);
    return ra;
  }
  if (tipo === 'pata') {
    cal.add(posto(K.esfera(0.058, 0.044, 0.09, cor), 0, 0.044, 0.034));
    for (const k of [-1, 0, 1]) cal.add(posto(K.esfera(0.023, 0.021, 0.025, cor, {}, 16), k * 0.029, 0.048, 0.104 - Math.abs(k) * 0.008));
    bola(null);
    return ra;
  }
  // meia (e o que vier): o pé de meia, com a bolinha na mesma cor
  cal.add(posto(K.esfera(0.055, 0.047, 0.1, cor), 0, 0.048, 0.03));
  bola(protese ? JUNTA : shade(cor, -0.03));
  return ra;
}

/** posiciona (e escala, se pedir) uma malha e devolve ela */
function posto<T extends THREE.Object3D>(m: T, x: number, y: number, z: number, esc?: [number, number, number]): T {
  m.position.set(x, y, z);
  if (esc) m.scale.set(...esc);
  return m;
}

// ------------------------------------------------------------------ robótico

/** cos(π/8): a distância da FACE ao eixo, numa peça de oito faces com raio (de vértice) 1 */
const FACE8 = Math.cos(Math.PI / 8);

/**
 * Dobradiça: um disco de junta atravessando o membro em X, com um anel de luz do lado de fora e o
 * parafuso no EIXO — de onde saem as bielas (no eixo, a dobra gira sem soltar nada). Devolve o ponto
 * do eixo do lado de fora.
 */
function dobradica(K: Kit, pai: THREE.Object3D, r: number, larg: number, s: number, brilho: string): THREE.Vector3 {
  const d = K.mesh(new THREE.CylinderGeometry(r, r, larg, 24), METAL2, { metal: true });
  d.rotation.z = Math.PI / 2;
  pai.add(d);
  const luz = K.mesh(new THREE.RingGeometry(r * 0.5, r * 0.8, 24), brilho, { basic: true, ol: false });
  luz.position.x = s * (larg / 2 + 0.001);
  luz.rotation.y = s * (Math.PI / 2);
  pai.add(luz);
  const eixo = new THREE.Vector3(s * (larg / 2 + 0.003), 0, 0);
  pai.add(posto(K.esfera(r * 0.36, r * 0.36, r * 0.36, METAL, { metal: true }, 16), eixo.x, 0, 0));
  return eixo;
}

/** biela: placa escura entre dois pontos (do lado de fora do membro até o eixo da dobradiça) */
function biela(K: Kit, pai: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const h = K.caixa(0.013, d.length() + 0.024, 0.028, 0.006, JUNTA);
  h.position.copy(a).addScaledVector(d, 0.5);
  h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  pai.add(h);
}

/**
 * Peça de máquina: as faces do torno de 8 lados com a normal CHAPADA (com normal suave o octógono lia
 * pílula amassada; chapada, lê usinado) e as calotas suaves. O contorno usa a malha suave: com as
 * normais rachadas nas quinas, a casca do contorno abria frestas.
 */
function facetado(K: Kit, geo: THREE.BufferGeometry, cor: string): THREE.Mesh {
  const g = geo.toNonIndexed();
  const P = g.attributes.position as THREE.BufferAttribute,
    N = g.attributes.normal as THREE.BufferAttribute;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i);
    b.fromBufferAttribute(P, i + 1);
    c.fromBufferAttribute(P, i + 2);
    n.subVectors(b, a).cross(c.sub(a));
    if (n.lengthSq() < 1e-14) continue;
    n.normalize();
    if (Math.abs(n.y) > 0.45) continue; // calota: fica suave
    for (let k = 0; k < 3; k++) N.setXYZ(i + k, n.x, n.y, n.z);
  }
  N.needsUpdate = true;
  const m = K.mesh(g, cor, { metal: true, ol: false });
  K.geos.add(geo);
  if (K.om) {
    const ol = new THREE.Mesh(geo, K.om);
    ol.userData.outline = true;
    ol.raycast = () => {};
    m.add(ol);
  }
  return m;
}

/** faixa em volta do membro: escura (o "segmento" do robô) ou de luz */
function faixa(K: Kit, pai: THREE.Object3D, p: Perfil, y: number, cor = JUNTA, luz = false) {
  const a = K.toro(raioEm(p, y) + 0.002, 0.007, cor, { ol: false, basic: luz });
  a.rotation.x = Math.PI / 2;
  a.position.y = y;
  pai.add(a);
}

/** filete de luz ao longo do membro: a "alma" do robótico, na cor da pessoa (`k` = onde fica a face) */
function filete(K: Kit, pai: THREE.Object3D, p: Perfil, y0: number, y1: number, ang: number, brilho: string, k = 1) {
  const ym = (y0 + y1) / 2;
  const r = raioEm(p, ym) * k + 0.002;
  const f = K.capsula(0.0075, Math.abs(y1 - y0), brilho, { basic: true, ol: false });
  f.position.set(r * Math.sin(ang), ym, r * Math.cos(ang));
  pai.add(f);
}

/**
 * Os perfis do braço robótico (o motor mede a rosca com eles): o braço, e o antebraço em MANOPLA, que
 * abre um pouco no punho (a ponta sobe o tanto que engordou, pra manter o vão até a bolinha do punho).
 */
function perfisRobo(m: MedBraco, yU: number, yF: number) {
  const y0 = -m.f0 * 0.62;
  const r1 = m.f1 * 1.14;
  const yF2 = yF + (r1 - m.f1);
  return {
    pU: perfilMembro(-m.u0 * 0.55, m.u0 * 0.96, yU, m.u1, [{ t: 0.45, r: m.um }]),
    pF: perfilMembro(y0, m.f0 * 0.92, yF2, r1, [
      { t: 0.3, r: m.fm * 0.98 },
      { t: 0.75, r: r1 * 0.97 },
    ]),
    y0,
    yF2,
  };
}

function bracoRobo(K: Kit, sh: THREE.Object3D, el: THREE.Object3D, wr: THREE.Object3D, pU: Perfil, pF: Perfil, yU: number, yF: number, m: MedBraco, s: number, unidos: boolean, brilho: string) {
  const { y0, yF2 } = perfisRobo(m, yU, yF);
  // ombro: bola escura de junta e a OMBREIRA de metal, maior que o ombro e passando da linha dele (de
  // frente ela aparece: é a silhueta que lê "robô" de longe)
  sh.add(K.mesh(new THREE.SphereGeometry(m.u0 * 0.98, 24, 18), JUNTA));
  const R = m.u0 * 1.3;
  const c0 = new THREE.Vector3(s * 0.02, 0.015, 0);
  const capa = K.mesh(new THREE.SphereGeometry(R, 28, 12, 0, TAU, 0, Math.PI * 0.46), METAL2, { metal: true, side: THREE.DoubleSide });
  capa.rotation.z = -s * 0.42;
  capa.position.copy(c0);
  sh.add(capa);
  const dir = new THREE.Vector3(s * 0.81, 0.59, 0);
  const ponto = K.mesh(new THREE.CircleGeometry(m.u0 * 0.26, 20), brilho, { basic: true, ol: false });
  ponto.position.copy(c0).addScaledVector(dir, R + 0.002);
  ponto.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  sh.add(ponto);
  // braço: metal, com um anel de luz
  sh.add(K.mesh(torno(pU, 28, 30), METAL, { metal: true }));
  faixa(K, sh, pU, lerp(-m.u0 * 0.55, yU, 0.6), brilho, true);
  // cotovelo: bola escura, dobradiça e as duas bielas (do braço e do antebraço até o eixo)
  const rj = unidos ? Math.max(m.u1, m.f0) * 1.04 : m.f0;
  el.add(K.mesh(new THREE.SphereGeometry(rj, 24, 18), JUNTA));
  const eixo = dobradica(K, el, rj * 0.72, rj * 2 + 0.016, s, brilho);
  // (as placas só atravessam o vão: saem da ponta de cada peça, não correm o braço inteiro)
  biela(K, sh, new THREE.Vector3(s * m.u1 * 0.8, yU, 0), eixo.clone().setY(el.position.y));
  const yb2 = y0 - 0.03;
  biela(K, el, eixo, new THREE.Vector3(s * raioEm(pF, yb2) * FACE8 * 0.86, yb2, 0));
  // antebraço FACETADO (oito faces, uma de frente): lê peça usinada, não manga cinza
  el.add(facetado(K, torno(pF, 8, 30, 1 / 16), METAL));
  filete(K, el, pF, y0 - 0.03, yF2 + 0.05, (s * Math.PI) / 4, brilho, FACE8);
  faixa(K, el, pF, yF2 + 0.01, brilho, true);
  // punho: bolinha escura (a mão é de metal: corMaoX)
  wr.add(K.mesh(new THREE.SphereGeometry(m.punho, 20, 16), JUNTA));
}

function pernaRobo(K: Kit, hp: THREE.Object3D, kn: THREE.Object3D, yT: number, yC: number, m: MedPerna, s: number, unidos: boolean, brilho: string) {
  hp.add(K.mesh(new THREE.SphereGeometry(m.t0 * 0.98, 24, 18), JUNTA));
  const pT2 = perfilMembro(-m.t0 * 0.5, m.t0 * 0.96, yT, m.t1, [{ t: 0.4, r: m.tm }]);
  hp.add(K.mesh(torno(pT2, 28, 32), METAL, { metal: true }));
  const disco = K.mesh(new THREE.CylinderGeometry(m.t0 * 0.6, m.t0 * 0.6, 0.016, 24), METAL2, { metal: true });
  disco.rotation.z = Math.PI / 2;
  disco.position.x = s * (m.t0 * 0.95);
  hp.add(disco);
  faixa(K, hp, pT2, lerp(-m.t0 * 0.5, yT, 0.62), brilho, true);
  // joelho: bola escura, dobradiça, bielas e a JOELHEIRA de metal na frente
  const rj = unidos ? Math.max(m.t1, m.s0) * 1.04 : m.s0;
  kn.add(K.mesh(new THREE.SphereGeometry(rj, 24, 18), JUNTA));
  const eixo = dobradica(K, kn, rj * 0.72, rj * 2 + 0.016, s, brilho);
  biela(K, hp, new THREE.Vector3(s * m.t1 * 0.8, yT, 0), eixo.clone().setY(kn.position.y));
  const y0 = -m.s0 * 0.6;
  const pC2 = perfilMembro(y0, m.s0 * 0.94, yC, m.s1, [{ t: 0.35, r: m.sm }]);
  const yb2 = y0 - 0.03;
  biela(K, kn, eixo, new THREE.Vector3(s * raioEm(pC2, yb2) * FACE8 * 0.86, yb2, 0));
  kn.add(posto(K.caixa(m.s0 * 1.25, m.s0 * 0.95, 0.026, 0.011, METAL2, { metal: true }), 0, 0.004, rj + 0.008));
  // canela facetada, com o filete na face da frente
  kn.add(facetado(K, torno(pC2, 8, 32, 1 / 16), METAL));
  filete(K, kn, pC2, y0 - 0.04, yC + 0.04, 0, brilho, FACE8);
  faixa(K, kn, pC2, yC + 0.012, brilho, true);
}

// ------------------------------------------------------------------ prótese (abaixo do joelho)

/**
 * No grupo do JOELHO: o joelho da pessoa (pele; no bicho, a pelagem) apoiado num ENCAIXE em copo, na cor
 * de destaque dela, com duas faixas e uma correia com fivela — personalizado e esportivo, não
 * hospitalar. O copo engole 2/3 do joelho e só afunila no último quarto, até o adaptador com anel de
 * metal. Dele sai a lâmina de corrida em "J" (esporte) ou a haste de metal até o pé (o pé fica no osso
 * do tornozelo). A borda do copo fica a ~1,15·s0 do pivô, dentro de s0 + vão (onde a coxa termina): ao
 * dobrar o joelho, nada bate.
 */
function montaProtese(K: Kit, M: { LS: number; footH: number }, kn: THREE.Object3D, m: MedPerna, lamina: boolean, cor: string, pele: string, S: Lado) {
  const LS = M.LS;
  const r = m.s0;
  const rJ = r * 0.96;
  kn.add(K.pele(new THREE.SphereGeometry(rJ, 26, 18), pele, 'canela' + S));
  const yA = -0.42 * LS;
  const yR = r * 0.4;
  // a boca do copo dobra pra dentro até quase encostar no joelho (sem fresta escura por cima)
  const yL = yR + 0.012;
  const rL = Math.sqrt(Math.max(0, rJ * rJ - yL * yL)) + 0.004;
  // copo quase cilíndrico, com o fundo arredondado (afunilando cedo, lia taça/casquinha)
  const perfil: Perfil = [
    { y: yA - 0.008, r: 0 },
    { y: yA - 0.004, r: 0.03 },
    { y: yA + 0.01, r: r * 0.62 },
    { y: yA + 0.026, r: r * 0.86 },
    { y: yA + 0.05, r: r * 0.98 },
    { y: yA + 0.085, r: r * 1.03 },
    { y: (yA + yR) / 2 + 0.03, r: r * 1.06 + 0.003 },
    { y: yR, r: r * 1.08 + 0.006 },
    { y: yL, r: rL },
  ];
  const tex = canvasTex(256, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // duas faixas diagonais na frente (u = 0,5) e a borda de cima um tom abaixo
    g.strokeStyle = shade(cor, 0.25);
    g.lineWidth = 11;
    for (const k of [0, 26]) {
      g.beginPath();
      g.moveTo(W * 0.34 + k, H * 1.05);
      g.lineTo(W * 0.56 + k, -H * 0.05);
      g.stroke();
    }
    g.fillStyle = shade(cor, -0.16);
    g.fillRect(0, 0, W, H * 0.09);
  });
  kn.add(K.mesh(torno(perfil, 36, 40), '#ffffff', { map: tex, corBase: cor, side: THREE.DoubleSide }));
  // correia com fivela, no alto do copo
  const yC = -0.08 * LS;
  const rC = raioEm(perfil, yC) + 0.003;
  const correia = K.toro(rC, 0.0095, GRAFITE);
  correia.rotation.x = Math.PI / 2;
  correia.position.y = yC;
  kn.add(correia);
  kn.add(posto(K.caixa(0.034, 0.028, 0.012, 0.005, METAL2, { metal: true }), 0, yC, rC + 0.006));
  // adaptador com anel de metal: a peça técnica entre o copo e o pé
  const ad = K.mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.05, 20), GRAFITE);
  ad.position.y = yA - 0.03;
  kn.add(ad);
  const anel = K.toro(0.031, 0.0065, METAL2, { metal: true });
  anel.rotation.x = Math.PI / 2;
  anel.position.y = yA - 0.014;
  kn.add(anel);
  if (lamina) {
    // lâmina: placa curva em J (fina na dobra, larga de lado); a ponta apoia no chão à frente
    const chao = -LS - M.footH;
    const pts = [
      new THREE.Vector3(0, yA - 0.045, 0.0),
      new THREE.Vector3(0, yA - 0.2 * LS, -0.035),
      new THREE.Vector3(0, chao + 0.22 * LS, -0.055),
      new THREE.Vector3(0, chao + 0.07, -0.015),
      new THREE.Vector3(0, chao + 0.022, 0.065),
      new THREE.Vector3(0, chao + 0.016, 0.15),
    ];
    const lam = K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.015, 10), GRAFITE);
    lam.scale.x = 2.5;
    kn.add(lam);
    // filete na cor da pessoa ao longo da lâmina (é o que faz ela ler "de esporte", não peça de máquina)
    const fil = K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(0, 4).map((p) => p.clone().add(new THREE.Vector3(0, 0, -0.012)))), 32, 0.006, 8), cor, { ol: false });
    fil.scale.x = 4.2;
    kn.add(fil);
    const sola = K.caixa(0.078, 0.016, 0.1, 0.007, cor);
    sola.position.set(0, chao + 0.008, 0.115);
    kn.add(sola);
  } else {
    // haste de metal até o tornozelo (a bolinha escura do tornozelo e o calçado moram no osso do pé)
    const fim = -LS + 0.02;
    const h = K.mesh(new THREE.CylinderGeometry(0.017, 0.017, yA - 0.05 - fim, 18), METAL, { metal: true });
    h.position.y = (yA - 0.05 + fim) / 2;
    kn.add(h);
  }
}
