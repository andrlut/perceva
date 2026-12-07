// Corpo novo "Peças" (24/11/2026). Um brinquedo de designer montado em PEÇAS arredondadas separadas, na
// mesma língua da cabeça em órbita: o tronco é um seixo só (25/11; no 'dividido', peito e quadril em dois;
// a saia é um sino que abraça o tronco na cintura), cada membro é uma fila de
// pílulas, e entre uma peça e a outra fica um VÃO pequeno e sempre igual (o da cabeça, em menor). A
// roupa vira a COR DA PEÇA — a manga pinta o braço, o short pinta a coxa, a calça pinta coxa e canela.
// Anatomia só no tronco ENXUTO (26/11), e como relevo de vinil moldado (peito, busto, barriga, cintura,
// quadril, assento), tirado dos números do corpo de cada pessoa; os membros continuam pílulas.
//
// 'soltos' (padrão) = as peças flutuam; 'unidos' = as mesmas peças encostadas, com juntas de bolinha
// (boneco articulado). Toda junta é uma BOLA com centro no pivô do osso: o membro de baixo começa numa
// calota centrada no pivô, então gira sem mexer no vão (ombro, cotovelo, quadril, joelho); punho e
// tornozelo ganham uma bolinha própria, na mão e no pé, pelo mesmo motivo (o punho gira muito no objeto).
//
// Peças trocáveis por lado: braço forte | robótico; perna forte | prótese | robótica; tronco forte.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TAU, canvasTex, clamp, grp, lerp, loft, luma, mix, perfilMembro, shade, torno, type Kit, type Perfil } from '../kit';
import { anelSecao, raioEm } from '../roupa';
import { baseDoPescoco } from '../pescoco';
import { PEGADAS, maoFechada, type Pega } from '../props';
import { pelagemDe } from '../bicho';
import { montaAcessoriosPecas, type Antebraco, type SuperficiePeca } from './acessoriosPecas';
import type { Braco, CorpoParams, Look, Perna, Prop } from '../tipos';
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
/**
 * canelado (ribana, elástico): DOIS tons em ritmo regular, metade e metade (25/11, revisão: o filete de
 * luz fino de antes serrilhava no corpo inteiro e a ribana lia madeira/cortina). O passo é acertado pra
 * dar um número inteiro de fios na volta: a emenda da textura (u = 0 = 1) não aparece.
 */
const canelado = (g: Ctx2, y0: number, y1: number, W: number, base: string, passo = 9) => {
  const p = W / Math.max(1, Math.round(W / passo));
  g.fillStyle = base;
  g.fillRect(0, y0, W, y1 - y0);
  g.fillStyle = shade(base, -0.06);
  for (let x = 0; x < W - 0.5; x += p) g.fillRect(x, y0, p * 0.5, y1 - y0);
};
const bolinha = (g: Ctx2, x: number, y: number, r: number) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};

// ---- detalhe de brinquedo colecionável (25/11, "suba o detalhe"): costura rebatida, botão com furos,
// ilhós e rebite de metal, a sombra macia de um pano sobre o outro. Tudo PINTADO: lê de perto e no corpo
// inteiro, e no avatar pequeno some na média da cor (nunca vira ruído).

/** costura dupla: duas linhas tracejadas paralelas (`gap` px entre elas) numa reta */
function costuraDupla(g: Ctx2, x0: number, y0: number, x1: number, y1: number, cor: string, gap = 5, w = 1.6, dash = 5) {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1;
  const nx = (-(y1 - y0) / L) * (gap / 2),
    ny = ((x1 - x0) / L) * (gap / 2);
  pontilhado(g, x0 + nx, y0 + ny, x1 + nx, y1 + ny, cor, w, dash);
  pontilhado(g, x0 - nx, y0 - ny, x1 - nx, y1 - ny, cor, w, dash);
}
/** tracejado no caminho que quem chama já montou em g */
function tracejado(g: Ctx2, cor: string, w = 1.8, dash = 6) {
  g.save();
  g.strokeStyle = cor;
  g.lineWidth = w;
  g.setLineDash([dash, dash * 0.8]);
  g.stroke();
  g.restore();
}
/** botão de brinquedo: aro um tom abaixo, 2 ou 4 furos e um brilho no alto */
function botao(g: Ctx2, x: number, y: number, r: number, cor: string, furos = 4) {
  g.fillStyle = shade(cor, luma(cor) > 0.5 ? -0.2 : -0.12);
  bolinha(g, x, y, r);
  g.fillStyle = cor;
  bolinha(g, x, y, r * 0.74);
  g.fillStyle = shade(cor, luma(cor) > 0.5 ? -0.34 : -0.2);
  const k = r * 0.27;
  const furo = furos === 4 ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1.1, 0], [1.1, 0]];
  for (const [a, b] of furo) bolinha(g, x + a * k, y + b * k, Math.max(0.8, r * 0.13));
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath();
  g.ellipse(x - r * 0.38, y - r * 0.42, r * 0.28, r * 0.14, -0.6, 0, TAU);
  g.fill();
}
/** ilhós (com furo) ou rebite (cheio): anel de metal, borda escura e um ponto de brilho */
function ilhos(g: Ctx2, x: number, y: number, r: number, metal = '#d7daf0', furo = true) {
  g.fillStyle = shade(metal, -0.32);
  bolinha(g, x, y, r + Math.max(0.8, r * 0.22));
  g.fillStyle = metal;
  bolinha(g, x, y, r);
  if (furo) {
    g.fillStyle = '#2b2350';
    bolinha(g, x, y, r * 0.46);
  }
  g.fillStyle = 'rgba(255,255,255,0.75)';
  bolinha(g, x - r * 0.35, y - r * 0.35, Math.max(0.6, r * 0.24));
}
/** a sombra macia de um pano sobre o de baixo, caindo da linha y (de x0 a x1) */
function sombraAbaixo(g: Ctx2, y: number, x0: number, x1: number, alt = 7, k = 0.26) {
  const s = g.createLinearGradient(0, y, 0, y + alt);
  s.addColorStop(0, `rgba(22, 18, 52, ${k})`);
  s.addColorStop(1, 'rgba(22, 18, 52, 0)');
  g.fillStyle = s;
  g.fillRect(x0, y, x1 - x0, alt);
}
/** travete: o arremate de costura bem fechada nas pontas de bolso e abertura */
function travete(g: Ctx2, x: number, y: number, cor: string, ang = 0, n = 4) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.strokeStyle = cor;
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    g.moveTo(-3, -2 + (i * 4) / (n - 1));
    g.lineTo(3, -2 + (i * 4) / (n - 1));
  }
  g.stroke();
  g.restore();
}
/** desenha `f` em x, x − W e x + W: o que passa da emenda da textura (u = 0 = 1) aparece do outro lado */
function emenda(W: number, f: (dx: number) => void) {
  for (const dx of [0, -W, W]) f(dx);
}

/** matiz, saturação e luminosidade (0..1, no sRGB da paleta) */
const hsl = (hex: string) => {
  const h = { h: 0, s: 0, l: 0 };
  new THREE.Color(hex).getHSL(h, THREE.SRGBColorSpace);
  return h;
};
/** a distância entre duas cores (0..1, RGB do sRGB) */
const distCor = (a: string, b: string) => {
  const ca = new THREE.Color(a).getHex(),
    cb = new THREE.Color(b).getHex();
  let d = 0;
  for (const sh of [16, 8, 0]) d += (((ca >> sh) & 255) - ((cb >> sh) & 255)) ** 2;
  return Math.sqrt(d) / 441.7;
};
/**
 * A cor da roupa de baixo com dois ajustes de LEITURA (25/11, revisão). Como a roupa é a cor da peça, a
 * calça bege perto do tom da pele lia "sem calça" (coxa e fundo do tronco cor de pele): ela se afasta da
 * pele — vira cáqui (mais escura e esverdeada) quando está colada no tom dela, ou um cru mais frio quando
 * já é mais clara que ela. E a de baixo igual à de cima (o terno) lia macacão: desce um tom. Pijama e
 * vestido são de uma cor só de propósito; o bicho fica como está (a pelagem não é pele).
 */
function corDeBaixo(c: string, pele: string, corCima: string, cima: string, bicho: boolean): string {
  let out = c;
  const a = hsl(c),
    p = hsl(pele);
  const tomDePele = !bicho && a.h >= 0.04 && a.h <= 0.17 && a.l > 0.45;
  if (tomDePele && Math.abs(a.l - p.l) < 0.15) out = mix(c, '#7a7050', 0.62);
  else if (tomDePele && a.l > p.l && a.l - p.l < 0.25) out = mix(c, '#eef0f6', 0.55);
  if (cima !== 'pijama' && cima !== 'vestido' && distCor(out, corCima) < 0.06) out = shade(out, -0.1);
  return out;
}

// ------------------------------------------------------------------ o seixo (peito, quadril, saia)

/**
 * Seixo: calota de baixo (polo em yB) → parede (de yE a yS, a meia-largura vai de Wb a Ws) → cúpula de
 * cima, que fecha num polo (hx = 0) ou num BURACO de gola (hx, hz). Seção em superelipse (e < 1 = mais
 * "caixa de brinquedo"); frente (F) e costas (B) com profundidades próprias.
 * `yK` (opcional): a parede só começa a abrir pro ombro daí pra cima (abaixo dela a seção é a de baixo);
 * sem ele, abre de yE a yS. `eh` (opcional): o expoente do buraco de cima (1 = elipse, a gola; o da saia
 * segue a superelipse do tronco que passa por ele).
 */
type Seixo = {
  yB: number;
  yE: number;
  yS: number;
  yT: number;
  Wb: number;
  Ws: number;
  Fb: number;
  Fs: number;
  Bb: number;
  Bs: number;
  hx: number;
  hz: number;
  e: number;
  yK?: number;
  eh?: number;
  /** 26/11: o RELEVO (tronco enxuto): deslocamento radial, em fração da seção, por altura e ângulo */
  rel?: (y: number, th: number) => number;
};
/** a superfície do seixo, sem malha (pra medir antes de montar) */
type Contorno = {
  /** ponto da superfície no parâmetro s (0 = polo de baixo, 1 = topo) e ângulo th (0 = frente, +π/2 = +X) */
  ponto: (s: number, th: number, o: THREE.Vector3) => THREE.Vector3;
  /** o v da textura onde começa a parede e onde começa a cúpula */
  vE: number;
  vS: number;
  /** o comprimento de arco do polo de baixo ao topo (o v anda proporcional a ele) */
  L: number;
};
type Forma = Contorno & { geo: THREE.BufferGeometry };

const quartoElipse = (a: number, b: number) => (Math.PI / 4) * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function seixo(S: Seixo, nv = 52, nu = 52): Forma {
  const c = contorno(S);
  const geo = loft(
    (v, u, o) => {
      c.ponto(v, (u - 0.5) * TAU, o);
    },
    nv,
    nu,
    { baixo: true, cima: S.hx <= 0 },
  );
  return { ...c, geo };
}

function contorno(S: Seixo): Contorno {
  const y0 = Math.max(S.yE, S.yK ?? S.yE);
  const eh = S.eh ?? 1;
  const secao = (y: number, th: number, o: THREE.Vector3) => {
    const t = clamp((y - y0) / Math.max(1e-6, S.yS - y0), 0, 1);
    const k = t * t * (3 - 2 * t);
    const W = lerp(S.Wb, S.Ws, k),
      F = lerp(S.Fb, S.Fs, k),
      B = lerp(S.Bb, S.Bs, k);
    const s = Math.sin(th),
      c = Math.cos(th);
    return o.set(W * sp(s, S.e), y, (c > 0 ? F : B) * sp(c, S.e));
  };
  // os três trechos dividem o v pelo comprimento (a textura não estica)
  const Lb = quartoElipse((S.Wb + (S.Fb + S.Bb) / 2) / 2, Math.abs(S.yE - S.yB));
  const Lm = Math.hypot(S.yS - S.yE, S.Ws - S.Wb);
  const Lt = quartoElipse((S.Ws - S.hx + (S.Fs + S.Bs) / 2 - S.hz) / 2, S.yT - S.yS);
  const Ltot = Lb + Lm + Lt;
  const s1 = Lb / Ltot,
    s2 = (Lb + Lm) / Ltot;
  const P = new THREE.Vector3();
  const liso = (s: number, th: number, o: THREE.Vector3) => {
    if (s <= s1) {
      const phi = (1 - s / s1) * (Math.PI / 2);
      secao(S.yE, th, P);
      return o.set(P.x * Math.cos(phi), S.yE - (S.yE - S.yB) * Math.sin(phi), P.z * Math.cos(phi));
    }
    if (s <= s2) return secao(lerp(S.yE, S.yS, (s - s1) / (s2 - s1)), th, o);
    const phi = ((s - s2) / (1 - s2)) * (Math.PI / 2);
    secao(S.yS, th, P);
    const hx = S.hx * sp(Math.sin(th), eh),
      hz = S.hz * sp(Math.cos(th), eh);
    return o.set(hx + (P.x - hx) * Math.cos(phi), S.yS + (S.yT - S.yS) * Math.sin(phi), hz + (P.z - hz) * Math.cos(phi));
  };
  // o relevo empurra a superfície pra fora (ou pra dentro) na horizontal, sem mexer na altura: o s de
  // cada altura não muda (sDeY continua valendo) e os polos (x = z = 0) continuam fechados
  const rel = S.rel;
  const ponto = rel
    ? (s: number, th: number, o: THREE.Vector3) => {
        liso(s, th, o);
        // na calota de baixo o relevo é o da borda dela (yE): a calota FECHA a seção já com o volume
        // (medido na calota, o bumbum sumia perto do polo e a peça ganhava fundo reto e quina — sino)
        const k = 1 + rel(Math.max(o.y, S.yE), th);
        o.x *= k;
        o.z *= k;
        return o;
      }
    : liso;
  return { ponto, vE: s1, vS: s2, L: Ltot };
}

/** o s onde a superfície passa na altura y (no seixo a altura só depende de s, e sobe com ele) */
function sDeY(f: Contorno, y: number): number {
  const q = new THREE.Vector3();
  let a = 0,
    b = 1;
  for (let i = 0; i < 36; i++) {
    const s = (a + b) / 2;
    if (f.ponto(s, 0, q).y < y) a = s;
    else b = s;
  }
  return (a + b) / 2;
}

/** a grade da amostra: anéis (menos 1) × pontos por anel */
const AM_S = 40,
  AM_TH = 48;
/** pontos da superfície do seixo (amostra), pra medir distâncias sem refazer a forma a cada passo */
function amostra(f: Contorno, sMax = 1): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= AM_S; i++) for (let j = 0; j < AM_TH; j++) pts.push(f.ponto((i / AM_S) * sMax, (j / AM_TH) * TAU, new THREE.Vector3()));
  return pts;
}
/**
 * A peça (deslocada `dy`) chega a menos que `alvo` de alguma bola? (01/12) É o mesmo teste de `amostra` +
 * `distSeixo`, na mesma grade, mas para no PRIMEIRO ponto que encosta, e começa pelo que encostou na
 * tentativa anterior (`dica`). A busca do lugar da peça refazia a grade inteira a cada passo (~45 ms por
 * boneco), e quase todo passo falha no mesmo ponto.
 */
function encosta(f: Contorno, sMax: number, bolas: { c: THREE.Vector3; alvo: number }[], dy: number, dica: { k: number }): boolean {
  const q = new THREE.Vector3();
  const toca = (k: number) => {
    f.ponto((Math.floor(k / AM_TH) / AM_S) * sMax, ((k % AM_TH) / AM_TH) * TAU, q);
    for (const { c, alvo } of bolas) if (!(Math.sqrt((q.x - c.x) ** 2 + (q.y + dy - c.y) ** 2 + (q.z - c.z) ** 2) >= alvo)) return true;
    return false;
  };
  if (toca(dica.k)) return true;
  const n = (AM_S + 1) * AM_TH;
  for (let k = 0; k < n; k++)
    if (toca(k)) {
      dica.k = k;
      return true;
    }
  return false;
}
/** a menor distância de um ponto à superfície amostrada, com a peça deslocada dy em Y */
function distSeixo(pts: THREE.Vector3[], c: THREE.Vector3, dy: number): number {
  let d2 = Infinity;
  for (const p of pts) d2 = Math.min(d2, (p.x - c.x) ** 2 + (p.y + dy - c.y) ** 2 + (p.z - c.z) ** 2);
  return Math.sqrt(d2);
}

// ------------------------------------------------------------------ texturas

/**
 * A régua das molduras: o comprimento de arco típico do peito e do quadril do tronco dividido, onde as
 * roupas foram afinadas (512 px de textura no peito, 256 no quadril). Na peça inteira cada roupa é
 * pintada numa moldura com a MESMA densidade de pixels e os mesmos deslocamentos em v por unidade de
 * comprimento (o `ev`), então costura, bolso e cós saem do mesmo tamanho nos dois troncos.
 */
const L_PEITO = 0.7;
const L_QUADRIL = 0.4;

/**
 * A densidade da textura da peça de cima: o MOLETOM é o elemento vitrine (25/11) e sai em 1024 de
 * largura (o dobro); o resto fica em 512. A pintura é a mesma (em px "de 512"): só a escala muda.
 */
const qTex = (cima: string) => (cima === 'moletom' ? 2 : 1);

/** o peito: u dá a volta (0,5 = frente), v sobe do polo de baixo (0) ao buraco da gola (1) */
function texPeito(tipo: string, cor: string, cor2: string, pele: string, f: Contorno, mancha: Mancha | null = null, acento = cor2): THREE.CanvasTexture {
  const q = qTex(tipo);
  return canvasTex(512 * q, 512 * q, (g) => {
    g.scale(q, q);
    comAspecto(512 / perimetro(f, lerp(f.vE, f.vS, 0.6)) / (512 / f.L), () => pintaCima(g, 512, 512, tipo, cor, cor2, pele, f.vE, f.vS, 1, undefined, mancha, acento, f.vE * 0.7));
  });
}

/** a mancha do bicho que aparece no decote (o pelo continua por baixo da roupa) */
type Mancha = { cor: string; padrao: 'manchas' | 'listras' | 'tricolor' };
function manchaDoBicho(L: Look): Mancha | null {
  if (!L.bicho) return null;
  const P = pelagemDe(L.bicho);
  return P.padrao === 'liso' ? null : { cor: P.mancha, padrao: P.padrao };
}
/**
 * Pinta a mancha (ou as listras) dentro do decote da frente, já recortado: no decote liso, cor de pele,
 * o bicho lia babador (25/11, revisão).
 */
function manchaNoDecote(g: Ctx2, x: number, larg: number, prof: number, m: Mancha) {
  g.fillStyle = m.cor;
  if (m.padrao === 'listras') {
    for (const k of [0.45, 0.85]) {
      g.beginPath();
      g.ellipse(x - larg * 0.15, prof * k, larg * 1.3, prof * 0.11, -0.12, 0, TAU);
      g.fill();
    }
    return;
  }
  // a mancha entra pelo canto e some debaixo do viés (um pedaço só, não um alvo no meio do peito)
  g.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const r = 1 + 0.16 * Math.sin(2 * a + 0.7) + 0.08 * Math.sin(3 * a + 2.1);
    const px = x + larg * 0.78 + larg * 0.4 * r * Math.cos(a),
      py = prof * 0.72 + prof * 0.3 * r * Math.sin(a);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
}

/**
 * As pregas da saia (25/11, detalhe): a barra abre em `n` pregas (onda triangular, só pra FORA: nada
 * entra no tronco que mora dentro do sino), `amp` × o raio na barra, sumindo antes da cintura. A textura
 * marca o vinco no vale e a luz na crista nas mesmas posições (u = k/n é crista, (k + ½)/n é vale).
 * `oco`: o fundo do sino é uma cúpula OCA (o polo fica acima da barra): a barra desce sem chegar mais
 * perto das coxas (o que mede o vão é o fundo, em cima delas) — a saia ficou ~0,04 mais comprida.
 */
const PREGAS = { n: 16, amp: 0.075, oco: 0.022 };

/**
 * A saia (nos dois troncos): v sobe do polo de baixo (o fundo, por dentro) até a boca; a barra fica em
 * vE e o cós na boca (de vS pra cima). As pregas nascem na barra e somem antes da cintura.
 */
function texSino(f: Contorno, cor: string, corCos: string, cosAlto = 0.035): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, W, H) => {
    const Y = (v: number) => (1 - v) * H;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const y0 = Y(f.vE),
      y1 = Y(lerp(f.vE, f.vS, 0.85));
    // o vinco de cada vale (escuro) e a luz de cada crista, os dois sumindo pra cintura
    for (let i = 0; i < PREGAS.n; i++) {
      for (const [k, tom, larg] of [
        [i + 0.5, -0.12, 3],
        [i, 0.06, 4],
      ] as const) {
        const x = (k / PREGAS.n) * W;
        const gr = g.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(0, shade(cor, tom));
        gr.addColorStop(1, cor);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x - larg, y0);
        g.lineTo(x + larg, y0);
        g.lineTo(x, y1);
        g.closePath();
        g.fill();
      }
    }
    // o avesso (o fundo do sino, por dentro) um tom abaixo, a barra com a bainha e a costura dela
    g.fillStyle = shade(cor, -0.08);
    g.fillRect(0, y0, W, H - y0);
    g.fillStyle = shade(cor, -0.04);
    g.fillRect(0, Y(f.vE + 0.05), W, Y(f.vE) - Y(f.vE + 0.05));
    pontilhado(g, 0, Y(f.vE + 0.062), W, Y(f.vE + 0.062), costura(cor), 1.6, 5);
    // o cós na boca, com a costura e o botãozinho do lado (o fecho), na PAREDE do cós: em cima, na
    // cúpula da boca, ele ficava deitado na tampa
    const yc = Y(f.vS - cosAlto);
    g.fillStyle = corCos;
    g.fillRect(0, 0, W, yc);
    pontilhado(g, 0, yc - 3, W, yc - 3, costura(corCos), 1.4, 4);
    sombraAbaixo(g, yc, 0, W, 6, 0.2);
    botao(g, 0.75 * W, yc - 9, 3.8, shade(corCos, -0.2), 2);
  });
}

/** abre as pregas na malha do sino (ver PREGAS) e refaz as normais, com a costura do loft soldada */
function pregueia(f: Forma, nv: number, nu: number) {
  const P = f.geo.attributes.position as THREE.BufferAttribute,
    UV = f.geo.attributes.uv as THREE.BufferAttribute;
  const vTopo = lerp(f.vE, f.vS, 0.9);
  for (let i = 0; i < P.count; i++) {
    const u = UV.getX(i),
      v = UV.getY(i);
    const ph = (PREGAS.n * u) % 1;
    const tri = Math.abs(2 * ph - 1);
    const k = v <= f.vE ? 1 : 1 - smoothV(f.vE, vTopo, v);
    const e = 1 + PREGAS.amp * k * tri;
    P.setX(i, P.getX(i) * e);
    P.setZ(i, P.getZ(i) * e);
  }
  P.needsUpdate = true;
  f.geo.computeVertexNormals();
  const N = f.geo.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3(),
    n2 = new THREE.Vector3();
  const cols = nu + 1;
  for (let i = 0; i <= nv; i++) {
    const a = i * cols,
      b = i * cols + nu;
    n.fromBufferAttribute(N, a).add(n2.fromBufferAttribute(N, b)).normalize();
    N.setXYZ(a, n.x, n.y, n.z);
    N.setXYZ(b, n.x, n.y, n.z);
  }
  // o polo de baixo (fica por dentro, mas sem normal degenerada)
  n.set(0, 0, 0);
  for (let j = 0; j <= nu; j++) n.add(n2.fromBufferAttribute(N, j));
  if (n.lengthSq() < 1e-8) n.set(0, -1, 0);
  n.normalize();
  for (let j = 0; j <= nu; j++) N.setXYZ(j, n.x, n.y, n.z);
  N.needsUpdate = true;
  f.geo.computeBoundingSphere();
}
const smoothV = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * A razão entre os px por unidade do mundo NA VOLTA e NA ALTURA da textura que está sendo pintada. No
 * tronco a volta inteira (≈ 1,1) cabe em 512 px e a altura usa ≈ 730 px por unidade: um círculo pintado
 * sairia 1,6× mais largo que alto. Quem pinta coisa redonda (botão, ilhós, bordado) achata x por ela.
 * É ajustada por quem chama a pintura (síncrona) e volta a 1 no fim.
 */
let ASP = 1;
/** desenha `f` em (x, y) com o x achatado por ASP (o redondo sai redondo no corpo) */
function redondo(g: Ctx2, x: number, y: number, f: () => void) {
  g.save();
  g.translate(x, y);
  g.scale(ASP, 1);
  f();
  g.restore();
}
const botaoR = (g: Ctx2, x: number, y: number, r: number, cor: string, furos = 4) => redondo(g, x, y, () => botao(g, 0, 0, r, cor, furos));
const ilhosR = (g: Ctx2, x: number, y: number, r: number, metal?: string, furo = true) => redondo(g, x, y, () => ilhos(g, 0, 0, r, metal, furo));

/**
 * a etiqueta tecida presa numa costura: no TOM da peça, um pouco abaixo dela, com a faixa tecida e a
 * costura (25/11, revisão: a branca lia pixel com falha / adesivo)
 */
function etiqueta(g: Ctx2, x: number, y: number, cor: string) {
  const fundo = shade(cor, -0.14);
  redondo(g, x, y, () => {
    g.fillStyle = fundo;
    g.beginPath();
    g.roundRect(-6, 0, 12, 15, 2.5);
    g.fill();
    g.fillStyle = shade(cor, -0.24);
    g.fillRect(-6, 9, 12, 2.5);
    g.beginPath();
    g.rect(-4, 2, 8, 5);
    tracejado(g, shade(cor, -0.26), 0.9, 2);
  });
}

/**
 * o patch do peito (25/11, revisão): um retângulo de cantos redondos em sarja do MESMO matiz da peça,
 * mais clara (no avatar pequeno ela some na peça em vez de virar um ponto claro), a borda costurada e
 * um solzinho bordado — sem marca (a estrela de quatro pontas no círculo lembrava rosa-dos-ventos de
 * grife)
 */
function patch(g: Ctx2, x: number, y: number, r: number, cor: string, fio: string) {
  const sarja = mix(cor, '#fff4e6', 0.32);
  redondo(g, x, y, () => {
    const caixa = (k: number) => {
      g.beginPath();
      g.roundRect(-r * 1.15 * k, -r * 0.86 * k, r * 2.3 * k, r * 1.72 * k, r * 0.42 * k);
    };
    caixa(1.08);
    g.fillStyle = shade(sarja, -0.16);
    g.fill();
    caixa(1);
    g.fillStyle = sarja;
    g.fill();
    caixa(0.82);
    tracejado(g, shade(sarja, -0.22), 1.1, 2.6);
    // o sol bordado: o miolo em ponto cheio e os raios curtos
    g.fillStyle = fio;
    bolinha(g, 0, 0, r * 0.3);
    g.strokeStyle = fio;
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46);
      g.lineTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
      g.stroke();
    }
    g.lineCap = 'butt';
  });
}

/** o tom do forro (capuz, bolso): a cor um tanto abaixo, puxada pro violeta escuro da paleta */
const forroDe = (cor: string) => mix(shade(cor, -0.16), '#2b2350', 0.14);

/**
 * O fundo da gola do moletom (× a altura da cúpula, medido do buraco pra baixo): rasa atrás, funda na
 * frente, e com o "V" onde as duas bordas do capuz se cruzam. É a linha onde a borda 3D do capuz deita
 * (pecas.ts monta ela pela mesma função). `redonda` = sem o V (a pele do pescoço).
 */
function kCapuz(u: number, redonda = false) {
  const d = u - 0.5;
  const c = Math.max(0, Math.cos(TAU * d)) ** 2;
  if (redonda) return 0.2 + 0.16 * c;
  const ad = Math.sqrt(d * d + 0.00025) - 0.0158;
  const v = Math.max(0, 1 - ad / 0.085);
  return 0.2 + 0.16 * c + 0.42 * v * v;
}

/**
 * Pinta a roupa de cima numa moldura W×H: v = 0 é a barra, v = 1 o buraco da gola; vE = onde a barra
 * termina de subir (no peito do dividido, o fim da calota de baixo), vS = o começo da cúpula do ombro.
 * `ev` escala os deslocamentos fixos em v (1 = o peito do dividido); `vTop` = onde o top curto acaba
 * (a pele aparece daí pra baixo); `acento` = a cor de destaque da pessoa (o lenço do blazer, a etiqueta).
 *
 * Mapa: u = 0,5 é o meio da frente (x = W/2); 0,25 e 0,75 os lados (−X e +X: o lado direito e o
 * esquerdo DELE); 0 e 1 o meio das costas. 25/11 (detalhe): costura rebatida em toda emenda, botão com
 * furos, bolso com boca e travete, ribana canelada com a sombra do corpo, e o que identifica cada peça
 * (o raglan e o canguru do moletom, a pala da camisa, a lapela do blazer, o zíper da jaqueta).
 * `vCalota` (só no peito do dividido): abaixo dele a moldura é a face de BAIXO da peça (a calota que fecha
 * num polo) — a ribana não desce até lá (os fios convergiam no polo e liam fundo de melão).
 */
function pintaCima(g: Ctx2, W: number, H: number, tipo: string, cor: string, cor2: string, pele: string, vE: number, vS: number, ev = 1, vTop?: number, mancha: Mancha | null = null, acento = cor2, vCalota?: number) {
  const Y = (v: number) => (1 - v) * H;
  /** até onde a ribana da barra desce (o fim da moldura, ou o começo da calota de baixo no dividido) */
  const yFimRib = vCalota !== undefined ? Y(vCalota) : H;
  /** a face de baixo do peito do dividido: lisa, um tom abaixo da ribana */
  const fundoLiso = (base: string) => {
    if (vCalota === undefined) return;
    g.fillStyle = shade(base, -0.03);
    g.fillRect(0, yFimRib, W, H - yFimRib);
  };
  const vM = (k: number) => lerp(vE, vS, k); // altura na parede (0 = embaixo, 1 = ombro)
  const st = costura(cor);
  const barra = Y(vE * 0.82);
  const cx = 0.5 * W;
  const dois = cor2 !== cor;
  const topoV = (1 - vS) * H;
  g.fillStyle = cor;
  g.fillRect(0, 0, W, H);
  // as costuras laterais: o vinco e a costura rebatida pra trás dele
  const yFimLado = tipo === 'top' ? Y(vTop ?? vM(0.32)) - 14 : barra - 4;
  for (const u of [0.25, 0.75]) {
    g.fillStyle = shade(cor, -0.05);
    g.fillRect(u * W - 1.5, 0, 3, H);
    const x = u * W + (u < 0.5 ? -4.5 : 4.5);
    pontilhado(g, x, Y(vM(0.88)), x, yFimLado, st, 1.3, 5);
  }
  if (tipo === 'moletom') {
    // ribana da barra, canelada, com a sombra do corpo caindo nela e a costura dupla que prende
    const yR = Y(vE + 0.05 * ev);
    canelado(g, yR, yFimRib, W, shade(cor, -0.035), 8);
    fundoLiso(shade(cor, -0.035));
    sombraAbaixo(g, yR, 0, W, 9, 0.22);
    costuraDupla(g, 0, yR - 6, W, yR - 6, st, 4.5, 1.5, 5);
    // a etiqueta tecida presa na costura lateral (o lado esquerdo dele), saindo da ribana
    etiqueta(g, 0.75 * W + 3, yR + 5, cor);
    // raglan: da gola até a cava, na frente e nas costas, com a costura rebatida do lado da manga
    for (const [u0, u1] of [
      [0.35, 0.25],
      [0.65, 0.75],
      [0.15, 0.25],
      [0.85, 0.75],
    ]) {
      const x0 = u0 * W,
        x1 = u1 * W;
      const y0 = Y(1 - (1 - vS) * (kCapuz(u0, true) + 0.16)),
        y1 = Y(vM(0.8));
      const cxq = x0 + (x1 - x0) * 0.15,
        cyq = lerp(y0, y1, 0.55);
      g.strokeStyle = shade(cor, -0.08);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cxq, cyq, x1, y1);
      g.stroke();
      const dx = (x1 > x0 ? 1 : -1) * 4.5;
      g.beginPath();
      g.moveTo(x0 + dx, y0);
      g.quadraticCurveTo(cxq + dx, cyq, x1 + dx * 0.4, y1 - 3);
      tracejado(g, st, 1.4, 5);
    }
    // bolso canguru: um painel costurado por cima, com as duas bocas inclinadas dos lados
    const hw = 0.13 * W,
      ins = 0.05 * W;
    const y0 = Y(vM(0.47)),
      y1 = yR - 1;
    const yA = lerp(y0, y1, 0.6);
    const caminho = (novo: boolean) => {
      if (novo) g.beginPath();
      g.moveTo(cx - hw + ins, y0);
      g.lineTo(cx + hw - ins, y0);
      g.quadraticCurveTo(cx + hw - ins * 0.12, lerp(y0, yA, 0.22), cx + hw, yA);
      g.lineTo(cx + hw, y1);
      g.lineTo(cx - hw, y1);
      g.lineTo(cx - hw, yA);
      g.quadraticCurveTo(cx - hw + ins * 0.12, lerp(y0, yA, 0.22), cx - hw + ins, y0);
      g.closePath();
    };
    const boca = (s: number) => {
      g.beginPath();
      g.moveTo(cx + s * (hw - ins), y0);
      g.quadraticCurveTo(cx + s * (hw - ins * 0.12), lerp(y0, yA, 0.22), cx + s * hw, yA);
    };
    // a sombra das bocas no corpo (o pano do bolso afasta um pouco na abertura): estreita, encostada na
    // borda e no MESMO matiz (25/11, revisão: a sombra escura e larga lia alça / risco grosso em 3/4)
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    caminho(false);
    g.clip('evenodd');
    for (const s of [-1, 1]) {
      boca(s);
      g.strokeStyle = shade(cor, -0.12);
      g.lineWidth = 6;
      g.stroke();
    }
    g.restore();
    caminho(true);
    g.fillStyle = shade(cor, -0.018);
    g.fill();
    // a barra dobrada de cada boca, um tom acima, e a costura dela
    g.save();
    caminho(true);
    g.clip();
    for (const s of [-1, 1]) {
      boca(s);
      g.strokeStyle = shade(cor, 0.035);
      g.lineWidth = 14;
      g.stroke();
    }
    g.restore();
    caminho(true);
    g.strokeStyle = shade(cor, -0.15);
    g.lineWidth = 2.2;
    g.stroke();
    // a costura rebatida: o mesmo contorno, um pouco pra dentro
    g.save();
    g.translate(cx, (y0 + y1) / 2);
    g.scale(0.925, 0.86);
    g.translate(-cx, -(y0 + y1) / 2);
    caminho(true);
    g.restore();
    tracejado(g, st, 1.5, 5);
    for (const s of [-1, 1]) {
      travete(g, cx + s * (hw - ins) + s * 1, y0 + 4, st, 0);
      travete(g, cx + s * hw - s * 4, yA - 1, st, Math.PI / 2);
    }
    // o patch no peito (o lado esquerdo dele): sarja do mesmo matiz, a borda costurada e um sol bordado
    patch(g, cx + 0.1 * W, Y(vM(0.74)), 15, cor, dois ? cor2 : shade(cor, -0.3));
  } else if (tipo === 'jaqueta') {
    // zíper: o cadarço escuro, a costura dos dois lados, os dentes alternados e o cursor perto da gola
    g.fillStyle = shade(cor, -0.22);
    g.fillRect(cx - 7, 0, 14, yFimRib);
    for (const s of [-1, 1]) pontilhado(g, cx + s * 11, 0, cx + s * 11, yFimRib, st, 1.4, 5);
    const dente = '#dfe2f4';
    for (let y = 2; y < yFimRib - 4; y += 7) {
      g.fillStyle = dente;
      g.fillRect(cx - 5, y, 5, 3);
      g.fillRect(cx, y + 3.5, 5, 3);
    }
    const yc = Y(1 - 0.075 * ev);
    g.fillStyle = '#c9cde6';
    g.beginPath();
    g.roundRect(cx - 7, yc - 3, 14, 16, 3.5);
    g.fill();
    g.strokeStyle = shade('#c9cde6', -0.4);
    g.lineWidth = 1.3;
    g.stroke();
    // bolsos de mão com zíper: o vivo inclinado, os dentes, o puxador e a costura em volta
    for (const s of [-1, 1]) {
      const xa = cx + s * 44,
        ya = Y(vM(0.5)),
        xb = cx + s * 70,
        yb = Y(vM(0.18));
      g.lineCap = 'round';
      g.strokeStyle = shade(cor, -0.24);
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(xa, ya);
      g.lineTo(xb, yb);
      g.stroke();
      g.strokeStyle = dente;
      g.lineWidth = 2.4;
      g.setLineDash([2.4, 2]);
      g.beginPath();
      g.moveTo(xa, ya);
      g.lineTo(xb, yb);
      g.stroke();
      g.setLineDash([]);
      g.lineCap = 'butt';
      costuraDupla(g, xa, ya, xb, yb, st, 15, 1.3, 4);
      g.fillStyle = '#c9cde6';
      g.beginPath();
      g.roundRect(xa - 3.5, ya - 2, 7, 12, 2);
      g.fill();
    }
    // a pala da frente e das costas: a costura atravessando acima do peito
    const yp = Y(vM(0.82));
    g.fillStyle = shade(cor, -0.07);
    g.fillRect(0, yp - 1, W, 2);
    costuraDupla(g, 0, yp + 4, W, yp + 4, st, 4.5, 1.4, 5);
    const yR = Y(vE + 0.04 * ev);
    canelado(g, yR, yFimRib, W, shade(cor, -0.06), 8);
    fundoLiso(shade(cor, -0.06));
    sombraAbaixo(g, yR, 0, W, 7, 0.2);
    costuraDupla(g, 0, yR - 5, W, yR - 5, st, 4.5, 1.4, 5);
    // o zíper atravessa a ribana também (e para onde ela para)
    g.fillStyle = shade(cor, -0.22);
    g.fillRect(cx - 7, yR, 14, yFimRib - yR);
    for (let y = yR + 2; y < yFimRib - 4; y += 7) {
      g.fillStyle = dente;
      g.fillRect(cx - 5, y, 5, 3);
      g.fillRect(cx, y + 3.5, 5, 3);
    }
  } else if (tipo === 'blazer') {
    // a camisa por baixo, em V, com a gola ABERTA: as duas pontas do colarinho deitam pra fora, cada uma
    // do seu lado, e o decote da camisa aparece entre elas (25/11, revisão: as pontas se encontrando no
    // meio liam gravata-borboleta / garçom)
    g.fillStyle = cor2;
    g.beginPath();
    g.moveTo(0.41 * W, 0);
    g.lineTo(0.59 * W, 0);
    g.lineTo(cx, Y(vM(0.42)));
    g.closePath();
    g.fill();
    g.fillStyle = pele;
    g.beginPath();
    g.moveTo(cx - 0.035 * W, 0);
    g.lineTo(cx + 0.035 * W, 0);
    g.lineTo(cx, topoV * 0.62);
    g.closePath();
    g.fill();
    for (const s of [-1, 1]) {
      g.fillStyle = shade(cor2, -0.04);
      g.beginPath();
      g.moveTo(cx + s * 0.034 * W, 0);
      g.lineTo(cx + s * 0.088 * W, 0);
      g.lineTo(cx + s * 0.082 * W, topoV * 0.72);
      g.closePath();
      g.fill();
      g.strokeStyle = shade(cor2, -0.2);
      g.lineWidth = 1.2;
      g.stroke();
    }
    // as lapelas: um tom acima, com o pique (o entalhe) e a costura de borda
    for (const s of [-1, 1]) {
      const X = (k: number) => cx + s * k * W;
      const lapela = () => {
        g.beginPath();
        g.moveTo(X(0.09), 0);
        g.lineTo(X(0.13), Y(vM(0.93)));
        g.lineTo(X(0.118), Y(vM(0.86)));
        g.lineTo(X(0.165), Y(vM(0.8)));
        g.lineTo(X(0.06), Y(vM(0.47)));
        g.lineTo(X(0.0), Y(vM(0.39)));
        g.lineTo(X(0.09), 0);
        g.closePath();
      };
      lapela();
      g.fillStyle = shade(cor, 0.035);
      g.fill();
      g.strokeStyle = shade(cor, -0.22);
      g.lineWidth = 2.4;
      g.stroke();
      g.save();
      const ccx = X(0.09),
        ccy = Y(vM(0.66));
      g.translate(ccx, ccy);
      g.scale(0.84, 0.9);
      g.translate(-ccx, -ccy);
      lapela();
      g.restore();
      tracejado(g, shade(cor, 0.16), 1.1, 3);
    }
    // botões com furos
    for (const k of [0.26, 0.1]) botaoR(g, cx, Y(vM(k)), 7, shade(cor, -0.2));
    // bolsos com aba: a aba, a sombra que ela faz e a costura
    for (const u of [0.37, 0.63]) {
      const ya = Y(vM(0.17));
      sombraAbaixo(g, ya + 13, u * W - 26, u * W + 26, 6, 0.22);
      g.fillStyle = shade(cor, -0.05);
      g.beginPath();
      g.roundRect(u * W - 27, ya, 54, 14, [2, 2, 5, 5]);
      g.fill();
      g.strokeStyle = shade(cor, -0.2);
      g.lineWidth = 1.5;
      g.stroke();
      pontilhado(g, u * W - 23, ya + 10, u * W + 23, ya + 10, shade(cor, 0.14), 1.1, 3);
    }
    // bolso de peito (vivo) do lado esquerdo dele, com o lenço na cor de destaque
    const px = cx + 0.105 * W,
      py = Y(vM(0.66));
    const lenco = acento === cor ? cor2 : acento;
    g.fillStyle = lenco;
    g.beginPath();
    g.moveTo(px - 15, py + 1);
    g.lineTo(px - 11, py - 9);
    g.lineTo(px - 5, py - 3);
    g.lineTo(px + 1, py - 12);
    g.lineTo(px + 7, py - 3);
    g.lineTo(px + 12, py - 9);
    g.lineTo(px + 15, py + 1);
    g.closePath();
    g.fill();
    g.strokeStyle = shade(lenco, -0.3);
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = shade(cor, -0.1);
    g.fillRect(px - 19, py, 38, 6);
    g.strokeStyle = shade(cor, -0.24);
    g.lineWidth = 1.2;
    g.strokeRect(px - 19, py, 38, 6);
    pontilhado(g, 0, barra, W, barra, st, 2, 6);
    // a frente abre embaixo do último botão (25/11): a cunha da camisa até a barra é o que separa o
    // blazer da calça quando os dois têm a mesma cor (sem ela, terno lia macacão). Estreita e no tom da
    // camisa puxado pro do blazer (revisão: larga e branca, lia o recorte de um fraque)
    const yA = Y(vM(0.03)),
      abre = 0.038 * W;
    g.fillStyle = mix(cor2, cor, 0.3);
    g.beginPath();
    g.moveTo(cx, yA);
    g.quadraticCurveTo(cx - abre * 0.3, (yA + H) / 2, cx - abre, H);
    g.lineTo(cx + abre, H);
    g.quadraticCurveTo(cx + abre * 0.3, (yA + H) / 2, cx, yA);
    g.fill();
    g.strokeStyle = shade(cor, -0.2);
    g.lineWidth = 3;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx, yA - 2);
      g.quadraticCurveTo(cx + s * abre * 0.3, (yA + H) / 2, cx + s * abre, H + 2);
      g.stroke();
    }
    // costas: a costura do meio (na emenda da textura) e a fenda embaixo
    for (const x of [0, W]) {
      g.fillStyle = shade(cor, -0.08);
      g.fillRect(x - 1.5, Y(vM(0.97)), 3, H);
    }
    const yv = Y(vM(0.3));
    g.fillStyle = shade(cor, -0.14);
    g.fillRect(W - 9, yv, 2.5, H - yv);
    sombraAbaixo(g, yv, W - 9, W, 4, 0.15);
    travete(g, W - 6, yv + 2, st, 0, 3);
  } else if (tipo === 'camisa' || tipo === 'pijama') {
    const pij = tipo === 'pijama';
    if (pij) {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
    }
    // a carcela: a faixa dos botões, com a costura dos dois lados (no pijama, o debrum na cor 2)
    g.fillStyle = pij ? cor : shade(cor, -0.035);
    g.fillRect(cx - 10, 0, 20, H);
    if (pij) {
      g.fillStyle = cor2;
      for (const s of [-1, 1]) g.fillRect(cx + s * 10 - 1.5, 0, 3, H);
    } else {
      g.strokeStyle = shade(cor, -0.14);
      g.lineWidth = 1.6;
      g.strokeRect(cx - 10, -2, 20, H + 4);
    }
    for (const s of [-1, 1]) pontilhado(g, cx + s * 6.5, 0, cx + s * 6.5, H, st, 1.2, 4);
    const corBotao = pij ? '#ffffff' : dois ? cor2 : shade(cor, -0.25);
    for (const k of [0.92, 0.66, 0.4, 0.14]) botaoR(g, cx, Y(vM(k)), 6.5, corBotao);
    // bolso de peito (o lado esquerdo dele): boca dobrada, fundo em ponta e a costura rebatida
    const bx = cx + 0.075 * W,
      by = Y(vM(0.86));
    const bolso = () => {
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + 40, by);
      g.lineTo(bx + 40, by + 36);
      g.lineTo(bx + 20, by + 44);
      g.lineTo(bx, by + 36);
      g.closePath();
    };
    bolso();
    g.fillStyle = shade(cor, -0.015);
    g.fill();
    g.strokeStyle = shade(cor, -0.16);
    g.lineWidth = 1.8;
    g.stroke();
    g.fillStyle = pij ? cor2 : shade(cor, -0.05);
    g.fillRect(bx, by, 40, pij ? 4 : 8);
    pontilhado(g, bx + 3, by + 11, bx + 37, by + 11, st, 1.2, 4);
    g.save();
    g.translate(bx + 20, by + 22);
    g.scale(0.84, 0.82);
    g.translate(-(bx + 20), -(by + 22));
    bolso();
    g.restore();
    tracejado(g, st, 1.2, 4);
    // a pala das costas: a costura que atravessa logo abaixo do ombro, e a prega do meio
    const yp = Y(vM(0.84));
    for (const [x0, x1] of [
      [0.75 * W + 3, W],
      [0, 0.25 * W - 3],
    ]) {
      g.fillStyle = shade(cor, -0.08);
      g.fillRect(x0, yp - 1, x1 - x0, 2);
      costuraDupla(g, x0, yp + 4, x1, yp + 4, st, 4, 1.2, 4);
    }
    for (const x of [7, W - 7]) {
      g.fillStyle = shade(cor, -0.1);
      g.fillRect(x - 1, yp, 2, 46);
    }
    pontilhado(g, 0, barra, W, barra, st, 2, 6);
  } else if (DECOTE.includes(tipo)) {
    // decote pintado (pele), com viés e a costura dele; o buraco da gola fica no meio do decote. A regata
    // e o top têm a CAVA também (25/11): sem ela a regata lia camiseta sem manga
    const fundo = topoV * (tipo === 'blusa' ? 0.8 : tipo === 'vestido' ? 1.05 : 1.2);
    const corVies = dois ? cor2 : shade(cor, -0.12);
    const cavas = tipo === 'regata' || tipo === 'top';
    for (const uc of [0.5, 0.0, 1.0, ...(cavas ? [0.25, 0.75] : [])]) {
      const lado = uc === 0.25 || uc === 0.75;
      const larg = (uc === 0.5 ? (tipo === 'blusa' ? 0.13 : 0.12) : lado ? 0.075 : 0.1) * W;
      const prof = uc === 0.5 ? fundo : lado ? topoV * 0.5 : fundo * 0.62;
      // a CAVA desce pro lado do ombro e deixa a alça inteira por cima, até a tampa do pescoço (25/11,
      // revisão: encostada no buraco da gola ela abria um crescente de pele fora da alça)
      const yc = lado ? topoV * 0.92 : 0;
      g.fillStyle = pele;
      g.beginPath();
      g.ellipse(uc * W, yc, larg, prof, 0, 0, TAU);
      g.fill();
      if (mancha && uc === 0.5) {
        g.save();
        g.clip();
        manchaNoDecote(g, uc * W, larg, prof, mancha);
        g.restore();
      }
      g.strokeStyle = corVies;
      g.lineWidth = 9;
      g.beginPath();
      g.ellipse(uc * W, yc, larg + 4, prof + 4, 0, 0, TAU);
      g.stroke();
      g.beginPath();
      g.ellipse(uc * W, yc, larg + 12, prof + 12, 0, 0, TAU);
      tracejado(g, costura(corVies === cor ? cor : cor), 1.3, 4);
    }
    if (tipo === 'blusa') {
      // o franzido embaixo do decote: pregas MACIAS (gradiente no mesmo matiz, ±8%) e uma onda de luz
      // logo abaixo do viés (25/11, revisão: os traços escuros radiais liam cílios / riscos)
      const larg = 0.13 * W;
      for (let i = -4; i <= 4; i++) {
        const a = Math.PI / 2 + i * 0.16;
        const x0 = cx + (larg + 13) * Math.cos(a),
          y0 = (fundo + 13) * Math.sin(a);
        const x1 = x0 + Math.cos(a) * 26,
          y1 = y0 + Math.sin(a) * 30;
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        const tom = i % 2 ? shade(cor, -0.08) : shade(cor, 0.06);
        gr.addColorStop(0, tom);
        gr.addColorStop(1, cor);
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse((x0 + x1) / 2, (y0 + y1) / 2, 4.5, 17, a - Math.PI / 2, 0, TAU);
        g.fill();
      }
      g.strokeStyle = shade(cor, 0.07);
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = Math.PI / 2 + (i / 40 - 0.5) * 1.5;
        const r = 15 + 2.2 * Math.sin(i * 1.9);
        const x = cx + (larg + r) * Math.cos(a),
          y = (fundo + r) * Math.sin(a);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      redondo(g, cx, fundo + 9, () => {
        g.fillStyle = corVies;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(s * 7, 0, 7.5, 4.5, s * 0.35, 0, TAU);
          g.fill();
          g.strokeStyle = shade(corVies, -0.25);
          g.lineWidth = 1;
          g.stroke();
          g.beginPath();
          g.moveTo(s * 1.5, 2);
          g.lineTo(s * 5, 12);
          g.lineWidth = 2.6;
          g.strokeStyle = corVies;
          g.stroke();
        }
        g.fillStyle = shade(corVies, -0.1);
        bolinha(g, 0, 0, 3);
      });
    }
    if (tipo === 'vestido') {
      // os recortes princesa: do ombro até a cintura, com a costura rebatida
      for (const s of [-1, 1]) {
        g.strokeStyle = shade(cor, -0.07);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(cx + s * 0.14 * W, Y(vM(0.95)));
        g.quadraticCurveTo(cx + s * 0.085 * W, Y(vM(0.5)), cx + s * 0.1 * W, H);
        g.stroke();
        g.beginPath();
        g.moveTo(cx + s * 0.14 * W + s * 4, Y(vM(0.95)));
        g.quadraticCurveTo(cx + s * 0.085 * W + s * 4, Y(vM(0.5)), cx + s * 0.1 * W + s * 4, H);
        tracejado(g, st, 1.2, 4);
      }
    }
    if (tipo === 'regata' && dois) {
      // a cor 2 numa FAIXA dupla acima da barra (25/11, detalhe): a barra fica na cor da regata. Com a
      // cor 2 na barra, regata de barra escura + short escuro liam uma faixa só
      const yb = Y(vE * 0.82 + 0.012 * ev);
      g.fillStyle = cor2;
      g.fillRect(0, yb - 34, W, 15);
      g.fillRect(0, yb - 14, W, 5);
      costuraDupla(g, 0, barra, W, barra, st, 5, 1.4, 5);
    }
    if (tipo === 'top') {
      // top curto: a barra sobe e a pele aparece embaixo; o elástico largo, canelado, com uma faixa
      const yc = Y(vTop ?? vM(0.32));
      g.fillStyle = pele;
      g.fillRect(0, yc, W, H - yc);
      canelado(g, yc - 16, yc, W, dois ? cor2 : shade(cor, -0.1), 6);
      g.fillStyle = dois ? cor : shade(cor, 0.12);
      g.fillRect(0, yc - 10, W, 3);
      pontilhado(g, 0, yc - 20, W, yc - 20, st, 1.3, 4);
    } else if (tipo !== 'vestido' && !(tipo === 'regata' && dois)) costuraDupla(g, 0, barra, W, barra, st, 5, 1.4, 5);
  } else {
    // camiseta / manga-longa: a barra de agulha dupla
    costuraDupla(g, 0, barra, W, barra, st, 5, 1.4, 5);
    if (dois) {
      // listras de time no peito: uma larga e uma fina
      const y = Y(vM(0.66));
      g.fillStyle = cor2;
      g.fillRect(0, y, W, 14);
      g.fillRect(0, y + 20, W, 5);
    } else if (tipo === 'camiseta') {
      // o bolsinho do peito (o lado esquerdo dele), com a boca dobrada e a costura
      const bx = cx + 0.07 * W,
        by = Y(vM(0.82));
      g.fillStyle = shade(cor, -0.02);
      g.fillRect(bx, by, 34, 38);
      g.strokeStyle = shade(cor, -0.14);
      g.lineWidth = 1.6;
      g.strokeRect(bx, by, 34, 38);
      g.fillStyle = shade(cor, -0.05);
      g.fillRect(bx, by, 34, 7);
      pontilhado(g, bx + 3, by + 10, bx + 31, by + 10, st, 1.2, 4);
      g.beginPath();
      g.rect(bx + 3.5, by + 3.5, 27, 31);
      tracejado(g, st, 1.1, 4);
    }
  }
  if (tipo === 'moletom') {
    // a gola do moletom: a pele do pescoço (redonda) e o forro no "V" onde as bordas do capuz se cruzam.
    // A borda é 3D (pecas.ts) e deita na linha de kCapuz; a costura que prende o capuz fica logo abaixo
    const linha = (f: (u: number) => number, dy = 0) => {
      g.beginPath();
      for (let i = 0; i <= 96; i++) {
        const u = i / 96;
        if (i === 0) g.moveTo(0, f(u) * topoV + dy);
        else g.lineTo(u * W, f(u) * topoV + dy);
      }
    };
    g.fillStyle = forroDe(cor);
    linha((u) => kCapuz(u));
    g.lineTo(W, 0);
    g.lineTo(0, 0);
    g.closePath();
    g.fill();
    g.fillStyle = pele;
    linha((u) => kCapuz(u, true) - 0.05);
    g.lineTo(W, 0);
    g.lineTo(0, 0);
    g.closePath();
    g.fill();
    linha((u) => kCapuz(u), 13);
    tracejado(g, st, 1.4, 5);
  } else if (GOLA_REDONDA.includes(tipo)) {
    // gola redonda PINTADA (25/11): a pele desce um pouco pelo ombro em volta da tampa, mais funda na
    // frente, e a ribana fecha embaixo. Com o anel 3D na borda do buraco e o pano até a tampa, a tampa
    // rente lia "boca de pote". A ribana ganhou o canelado e a costura rebatida (25/11, detalhe).
    const fundo = (u: number) => topoV * (0.2 + 0.26 * Math.max(0, Math.cos(TAU * (u - 0.5))) ** 2);
    const corGola = cor2 !== cor ? cor2 : shade(cor, -0.1);
    const linha = (dy: number) => {
      g.beginPath();
      for (let i = 0; i <= 64; i++) {
        const u = i / 64;
        if (i === 0) g.moveTo(0, fundo(u) + dy);
        else g.lineTo(u * W, fundo(u) + dy);
      }
    };
    g.fillStyle = pele;
    linha(0);
    g.lineTo(W, 0);
    g.lineTo(0, 0);
    g.closePath();
    g.fill();
    const rib = 11;
    g.strokeStyle = corGola;
    g.lineWidth = rib;
    linha(rib / 2);
    g.stroke();
    // o canelado da ribana: risquinhos na direção dela (de cima pra baixo)
    g.strokeStyle = shade(corGola, -0.07);
    g.lineWidth = 1.2;
    for (let i = 0; i < 128; i++) {
      const u = (i + 0.5) / 128;
      const y = fundo(u);
      g.beginPath();
      g.moveTo(u * W, y + 1.5);
      g.lineTo(u * W, y + rib - 1.5);
      g.stroke();
    }
    g.strokeStyle = shade(corGola, -0.14);
    g.lineWidth = 1.5;
    linha(rib + 1);
    g.stroke();
    linha(rib + 6);
    tracejado(g, st, 1.3, 4);
  }
}
/** golas redondas: pintadas no ombro (sem anel 3D na borda da tampa); a do moletom é a do capuz */
const GOLA_REDONDA = ['camiseta', 'manga-longa', 'moletom', 'pijama'];

/** a volta da peça na altura s (pra saber quantos px a textura dá por unidade do mundo, na volta) */
function perimetro(f: Contorno, s: number): number {
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  let p = 0;
  for (let i = 0; i < 48; i++) {
    f.ponto(s, (i / 48) * TAU, a);
    f.ponto(s, ((i + 1) / 48) * TAU, b);
    p += a.distanceTo(b);
  }
  return p;
}
/** pinta com ASP = (px/unidade na volta) / (px/unidade na altura) e devolve ASP a 1 */
function comAspecto(asp: number, f: () => void) {
  ASP = clamp(asp, 0.4, 1.6);
  try {
    f();
  } finally {
    ASP = 1;
  }
}

/** o quadril (calça, short, legging): v sobe do polo de baixo ao de cima; o cós fica em vS */
function texQuadril(tipo: string, cor: string, cor2: string, f: Contorno): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, W, H) => comAspecto(W / perimetro(f, f.vS) / (H / f.L), () => pintaBaixo(g, W, H, tipo, cor, cor2, f.vE, f.vS)));
}

/**
 * Pinta a roupa de baixo numa moldura W×H: v = 0 é o polo de baixo; vE = o fim da calota (a virilha),
 * vS = o pé do cós (o cós ocupa de vS a vS + 0,085·ev). `ev` como em pintaCima.
 *
 * 25/11 (detalhe): tudo o que identifica a peça mora logo ABAIXO do cós, medido em unidades do mundo a
 * partir dele (`abaixo`) — na peça inteira a parede vertical embaixo do cós é curta e a calota curva pra
 * dentro, então bolso e braguilha medidos da virilha (como antes) saíam miúdos e escondidos. Jeans:
 * bolsos em J com rebite, bolsinho, braguilha em J, pala em V e bolsos de trás, etiqueta de couro sem
 * marca. Calça e bermuda: bolso inclinado, braguilha, bolso embutido atrás com botão. Elástico (short,
 * legging, pijama) com o cordão e o laço.
 */
function pintaBaixo(g: Ctx2, W: number, H: number, tipo: string, cor: string, cor2: string, vE: number, vS: number, ev = 1) {
  const Y = (v: number) => (1 - v) * H;
  const dv = (a: number) => (a * ev) / L_QUADRIL; // comprimento no mundo → v
  const cx = 0.5 * W;
  const yc0 = Y(vS + dv(0.034)),
    yc1 = Y(vS - dv(0.002));
  /** a altura (px) a `a` unidades do mundo abaixo do pé do cós */
  const abaixo = (a: number) => Y(vS - dv(0.002 + a));
  void vE;
  g.fillStyle = cor;
  g.fillRect(0, 0, W, H);
  const ouro = '#e9b85a';
  const cobre = '#c98a4a';
  const st = tipo === 'jeans' ? ouro : costura(cor);
  const sombra = 'rgba(22, 18, 52, 0.3)';
  if (tipo === 'jeans') {
    g.strokeStyle = shade(cor, 0.035);
    g.lineWidth = 2;
    for (let x = -H; x < W; x += 10) {
      g.beginPath();
      g.moveTo(x, H);
      g.lineTo(x + H, 0);
      g.stroke();
    }
    // bolsos da frente: a boca em J do cós até a lateral, a sombra dentro, costura dupla e os rebites
    for (const s of [-1, 1]) {
      const xa = cx + s * 56,
        xb = cx + s * 112,
        yb = abaixo(0.046);
      const boca = (dx = 0, dy = 0) => {
        g.beginPath();
        g.moveTo(xa + dx, yc1 + dy);
        g.quadraticCurveTo(xa + s * 8 + dx, yb - 2 + dy, xb + dx, yb + dy);
      };
      boca(-s * 2, 4);
      g.strokeStyle = sombra;
      g.lineWidth = 7;
      g.stroke();
      boca();
      g.strokeStyle = shade(cor, -0.28);
      g.lineWidth = 2.2;
      g.stroke();
      for (const k of [5, 9]) {
        boca(s * k * 0.8, -k * 0.7);
        tracejado(g, ouro, 1.5, 4);
      }
      ilhosR(g, xa + s * 4, yc1 + 4, 3, cobre, false);
      ilhosR(g, xb - s * 3, yb - 4, 3, cobre, false);
    }
    // o bolsinho dentro do bolso direito dele (−X): a boca com a costura dupla
    const xr = cx - 92;
    g.strokeStyle = shade(cor, -0.18);
    g.lineWidth = 1.4;
    g.strokeRect(xr - 13, yc1 - 1, 26, abaixo(0.024) - yc1);
    costuraDupla(g, xr - 12, yc1 + 4, xr + 12, yc1 + 4, ouro, 3.5, 1.2, 3);
    // braguilha: a abertura (escura) e a costura dupla em J
    g.strokeStyle = shade(cor, -0.26);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx, yc1);
    g.lineTo(cx, abaixo(0.05));
    g.stroke();
    for (const k of [12, 16]) {
      g.beginPath();
      g.moveTo(cx + k, yc1);
      g.lineTo(cx + k, abaixo(0.036));
      g.quadraticCurveTo(cx + k, abaixo(0.05 + (k - 12) * 0.0012), cx, abaixo(0.054 + (k - 12) * 0.0012));
      tracejado(g, ouro, 1.5, 4);
    }
    ilhosR(g, cx + 14, abaixo(0.05), 2.4, cobre, false);
    // costas: a pala em V (na emenda) e os bolsos de trás com o rebite
    for (const [x0, x1, s] of [
      [0.76 * W, W, 1],
      [0, 0.24 * W, -1],
    ]) {
      const ya = abaixo(s > 0 ? 0.006 : 0.024),
        yb = abaixo(s > 0 ? 0.024 : 0.006);
      g.strokeStyle = shade(cor, -0.16);
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x0, ya);
      g.lineTo(x1, yb);
      g.stroke();
      costuraDupla(g, x0, ya + 5, x1, yb + 5, ouro, 4, 1.4, 4);
    }
    for (const u of [0.1, 0.9]) {
      const x = u * W,
        y0 = abaixo(0.034),
        y1 = abaixo(0.084);
      const bolso = (k: number) => {
        g.beginPath();
        g.moveTo(x - 26 * k, y0 + (1 - k) * 4);
        g.lineTo(x + 26 * k, y0 + (1 - k) * 4);
        g.lineTo(x + 23 * k, y1 - (y1 - y0) * 0.22);
        g.lineTo(x, y1 - (1 - k) * 4);
        g.lineTo(x - 23 * k, y1 - (y1 - y0) * 0.22);
        g.closePath();
      };
      bolso(1);
      g.strokeStyle = shade(cor, -0.2);
      g.lineWidth = 1.6;
      g.stroke();
      bolso(0.86);
      tracejado(g, ouro, 1.4, 4);
      bolso(0.74);
      tracejado(g, ouro, 1.4, 4);
      for (const s of [-1, 1]) ilhosR(g, x + s * 23, y0 + 3, 2.4, cobre, false);
    }
  } else if (tipo === 'pijama') {
    g.fillStyle = cor2;
    for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
  } else if (tipo === 'calca' || tipo === 'bermuda') {
    // bolsos da frente inclinados: a boca, a sombra e a costura simples
    for (const s of [-1, 1]) {
      const xa = cx + s * 60,
        xb = cx + s * 98,
        yb = abaixo(0.05);
      g.strokeStyle = sombra;
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(xa - s * 2, yc1 + 3);
      g.lineTo(xb - s * 2, yb + 3);
      g.stroke();
      g.strokeStyle = shade(cor, -0.22);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(xa, yc1);
      g.lineTo(xb, yb);
      g.stroke();
      g.beginPath();
      g.moveTo(xa + s * 5, yc1);
      g.lineTo(xb + s * 3, yb - 4);
      tracejado(g, st, 1.3, 4);
      travete(g, xb, yb - 1, st, Math.PI / 2, 3);
    }
    // braguilha: a abertura e a costura que desce e faz a curva
    g.strokeStyle = shade(cor, -0.2);
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(cx, yc1);
    g.lineTo(cx, abaixo(0.05));
    g.stroke();
    g.beginPath();
    g.moveTo(cx + 12, yc1);
    g.lineTo(cx + 12, abaixo(0.038));
    g.quadraticCurveTo(cx + 12, abaixo(0.052), cx, abaixo(0.056));
    tracejado(g, st, 1.3, 4);
    // bolsos embutidos atrás: o vivo (fenda escura e o lábio) e o botão
    for (const u of [0.1, 0.9]) {
      const x = u * W,
        y = abaixo(0.03);
      g.fillStyle = shade(cor, -0.08);
      g.fillRect(x - 22, y - 3, 44, 7);
      g.fillStyle = shade(cor, -0.3);
      g.fillRect(x - 21, y, 42, 1.6);
      pontilhado(g, x - 22, y - 5, x + 22, y - 5, st, 1.1, 3);
      botaoR(g, x, y - 11, 3.6, shade(cor, -0.22), 2);
    }
  } else {
    // short, legging: as faixas do lado com a costura rebatida (a da legging é a costura chata dupla)
    g.fillStyle = cor2;
    for (const u of [0.25, 0.75]) g.fillRect(u * W - 7, 0, 14, H);
    for (const u of [0.25, 0.75]) for (const s of [-1, 1]) pontilhado(g, u * W + s * 10, 0, u * W + s * 10, yc1, costura(cor), 1.2, 4);
  }
  // o cós PINTADO na borda de cima (um anel 3D ali lia "tampa")
  if (tipo === 'jeans' || tipo === 'calca' || tipo === 'bermuda') {
    // na calça clara o cós vem mais marcado (faixa e passantes): é ele que separa a calça da pele
    const k = hsl(cor).l > 0.5 ? 1.8 : 1;
    g.fillStyle = shade(cor, -0.07 * k);
    g.fillRect(0, yc0, W, yc1 - yc0);
    if (tipo === 'jeans') {
      costuraDupla(g, 0, yc0 + 4, W, yc0 + 4, ouro, 3.5, 1.3, 4);
      pontilhado(g, 0, yc1 - 3, W, yc1 - 3, ouro, 1.5, 4);
    } else {
      pontilhado(g, 0, yc0 + 3, W, yc0 + 3, st, 1.2, 4);
      pontilhado(g, 0, yc1 - 3, W, yc1 - 3, st, 1.2, 4);
    }
    sombraAbaixo(g, yc1, 0, W, 5, 0.22);
    // os passantes: uma tira um tom abaixo, com a luz de um lado e o travete em cima e embaixo
    const passante = (x: number) => {
      g.fillStyle = shade(cor, -0.14 * k);
      g.fillRect(x - 4.5, yc0 - 1, 9, yc1 - yc0 + 6);
      g.fillStyle = shade(cor, 0.05);
      g.fillRect(x - 4.5, yc0 - 1, 1.6, yc1 - yc0 + 6);
      g.fillStyle = 'rgba(22, 18, 52, 0.25)';
      g.fillRect(x + 4.5, yc0, 1.5, yc1 - yc0 + 5);
      travete(g, x, yc0 + 2, st, 0, 2);
      travete(g, x, yc1 + 2, st, 0, 2);
    };
    for (const u of [0.1, 0.24, 0.37, 0.63, 0.76, 0.9]) passante(u * W);
    emenda(W, (dx) => passante(dx));
    const ym = (yc0 + yc1) / 2;
    if (tipo === 'jeans') {
      // botão de metal com o rebaixo do meio, e a etiqueta de couro sem marca atrás (o lado direito dele)
      redondo(g, cx + 6, ym, () => {
        ilhos(g, 0, 0, 7.5, '#d6b25e', false);
        g.strokeStyle = shade('#d6b25e', -0.35);
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(0, 0, 4.2, 0, TAU);
        g.stroke();
      });
      const xe = 0.12 * W;
      g.fillStyle = '#b98a5a';
      g.fillRect(xe - 17, yc0 + 1, 34, yc1 - yc0 + 3);
      g.beginPath();
      g.rect(xe - 14, yc0 + 3.5, 28, yc1 - yc0 - 2);
      tracejado(g, shade('#b98a5a', -0.3), 1.1, 3);
    } else botaoR(g, cx + 6, ym, 5, shade(cor, -0.22), 4);
  } else if (tipo === 'legging') {
    // a cintura alta e lisa da legging, com a costura chata dupla em cima e embaixo
    g.fillStyle = shade(cor, -0.06);
    g.fillRect(0, yc0, W, yc1 - yc0);
    costuraDupla(g, 0, yc0 + 3.5, W, yc0 + 3.5, costura(cor), 3, 1.1, 3);
    costuraDupla(g, 0, yc1 - 3.5, W, yc1 - 3.5, costura(cor), 3, 1.1, 3);
    sombraAbaixo(g, yc1, 0, W, 4, 0.16);
  } else {
    // elástico canelado (short, pijama), a costura que prende e o cordão com laço na frente
    canelado(g, yc0, yc1, W, shade(cor, -0.07), 8);
    pontilhado(g, 0, yc0 + 3, W, yc0 + 3, costura(cor), 1.2, 4);
    pontilhado(g, 0, yc1 - 3, W, yc1 - 3, costura(cor), 1.2, 4);
    sombraAbaixo(g, yc1, 0, W, 5, 0.18);
    // os dois cordões CAÍDOS, cada um saindo do seu ilhós, de comprimentos diferentes e com a ponteira
    // (25/11, revisão: o laço miúdo lia um "T" branco, logotipo)
    const corda = tipo === 'pijama' ? cor2 : luma(cor) > 0.6 ? shade(cor, -0.35) : '#f4f5ff';
    const ym = (yc0 + yc1) / 2;
    for (const s of [-1, 1]) ilhosR(g, cx + s * 10, ym, 3, '#d7daf0');
    for (const [s, comp] of [
      [-1, 30],
      [1, 25],
    ] as const) {
      redondo(g, cx + s * 10, ym, () => {
        const fio = () => {
          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(s * 3, comp * 0.35, -s * 4, comp * 0.65, s * 1, comp);
        };
        g.lineCap = 'round';
        g.strokeStyle = shade(corda, -0.38);
        g.lineWidth = 5;
        fio();
        g.stroke();
        g.strokeStyle = corda;
        g.lineWidth = 3.2;
        fio();
        g.stroke();
        g.lineCap = 'butt';
        g.fillStyle = '#c9cde6';
        g.beginPath();
        g.roundRect(s * 1 - 2.4, comp - 1, 4.8, 7, 1.6);
        g.fill();
        g.strokeStyle = shade('#c9cde6', -0.4);
        g.lineWidth = 0.9;
        g.stroke();
      });
    }
  }
}

/**
 * O tronco de UMA peça: a roupa de baixo do polo até vCos (com o cós pintado logo abaixo dessa linha) e
 * a de cima de vCos até a gola (a barra dela encosta no cós). Cada roupa é pintada na moldura dela, com a
 * densidade e o `ev` do dividido, e encaixada na faixa de v que ocupa. O moletom (vitrine) sai em
 * 1024 × até 1024; a pintura é a mesma, em px "de 512".
 */
function texTronco(
  r: { cima: string; cor: string; cor2: string; pele: string; baixo: string; corB: string; corB2: string; mancha: Mancha | null; acento: string },
  f: Contorno,
  vCos: number,
): THREE.CanvasTexture {
  const Lt = (1 - vCos) * f.L,
    Lb = vCos * f.L;
  const Ht = Math.round((512 * Lt) / L_PEITO),
    Hb = Math.round((256 * Lb) / L_QUADRIL);
  const H0 = Math.min(2048, Ht + Hb);
  const q = qTex(r.cima);
  const Wq = 512 * q,
    Hq = q === 1 ? H0 : Math.min(1024, Math.round(H0 * q));
  return canvasTex(Wq, Hq, (g) => {
    g.scale(Wq / 512, Hq / H0);
    const W = 512,
      H = H0;
    const yC = (1 - vCos) * H;
    // de baixo: a virilha no fim da calota; o cós termina exatamente na linha da barra
    const evB = L_QUADRIL / Lb;
    g.save();
    g.beginPath();
    g.rect(0, yC, W, H - yC);
    g.clip();
    g.translate(0, yC);
    g.scale(1, (H - yC) / Hb);
    comAspecto(W / perimetro(f, vCos * 0.85) / (Hb / Lb), () => pintaBaixo(g, W, Hb, r.baixo, r.corB, r.corB2, f.vE / vCos, 1 - 0.085 * evB, evB));
    g.restore();
    // de cima: a barra em v = 0 da moldura; a cúpula do ombro onde a peça começa a fechar
    const evT = L_PEITO / Lt;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, yC);
    g.clip();
    g.scale(1, yC / Ht);
    comAspecto(W / perimetro(f, lerp(vCos, f.vS, 0.6)) / (Ht / Lt), () =>
      pintaCima(g, W, Ht, r.cima, r.cor, r.cor2, r.pele, BARRA_CIMA / Lt, (f.vS - vCos) / (1 - vCos), evT, BARRIGA_TOP / Lt, r.mancha, r.acento),
    );
    g.restore();
    // a sombra da barra sobre o cós (a roupa de cima por cima da de baixo); o top deixa pele ali. Num
    // tom NEUTRO e translúcido: o tom da roupa escurecido saturava (rosa virava um filete vermelho)
    if (r.cima !== 'top') {
      const sb = g.createLinearGradient(0, yC, 0, yC + 8);
      sb.addColorStop(0, 'rgba(22, 18, 52, 0.34)');
      sb.addColorStop(1, 'rgba(22, 18, 52, 0)');
      g.fillStyle = sb;
      g.fillRect(0, yC, W, 8);
      g.fillStyle = 'rgba(22, 18, 52, 0.22)';
      g.fillRect(0, yC - 1.5, W, 2);
    }
  });
}
/** a altura (comprimento de arco) da barra da roupa de cima na peça inteira: costura e ribana acima do cós */
const BARRA_CIMA = 0.04;
/** a faixa de pele entre o top curto e o cós, na peça inteira (no dividido era a calota do peito) */
const BARRIGA_TOP = 0.075;

/**
 * A manga: u dá a volta (0,5 = frente), v sobe (0 = ponta de baixo). `fora` = o u do lado de FORA do
 * braço (0,75 no esquerdo, que fica em +X; 0,25 no direito): a listra da manga longa, os botões do
 * blazer e o bolsinho da jaqueta moram nele, e a costura de baixo do braço no oposto. Parte 'U' (o
 * braço): `ombro` = o v da costura do ombro, na calota de cima; `barra` = o v da barra da manga curta
 * (PINTADA: um anel 3D ali lia "boia de braço"). Parte 'F' (o antebraço): `punho` = o v onde o punho
 * 3D começa, com a costura que prende ele e o franzido logo acima.
 */
function texManga(cima: string, cor: string, cor2: string, parte: 'U' | 'F', o: { fora: number; lado: Lado; ombro?: number; barra?: number; punho?: number; boca?: number }): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W, H) => {
    const Y = (v: number) => (1 - v) * H;
    const dois = cor2 !== cor;
    const st = costura(cor);
    const xf = o.fora * W,
      xd = ((o.fora + 0.5) % 1) * W;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    if (cima === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
    }
    // a costura de baixo do braço: o vinco e a rebatida
    g.fillStyle = shade(cor, -0.06);
    g.fillRect(xd - 1.5, 0, 3, H);
    pontilhado(g, xd + 5, 0, xd + 5, H, st, 1.2, 4);
    if (cima === 'manga-longa' && dois) {
      // a listra esportiva por fora do braço, com a costura dos dois lados
      g.fillStyle = cor2;
      g.fillRect(xf - 6, 0, 12, H);
      for (const s of [-1, 1]) pontilhado(g, xf + s * 9, 0, xf + s * 9, H, st, 1.1, 4);
    }
    if (parte === 'U') {
      // a costura do ombro: a manga presa na cava, na calota de cima
      if (o.ombro !== undefined) {
        const ys = Y(o.ombro);
        g.fillStyle = shade(cor, -0.07);
        g.fillRect(0, ys - 1, W, 2);
        pontilhado(g, 0, ys + 4.5, W, ys + 4.5, st, 1.2, 4);
      }
      if (o.barra !== undefined) {
        const y = Y(o.barra);
        if (cima === 'blusa') {
          // a barra em babadinho: o viés e os festões na cor dele
          const c = dois ? cor2 : shade(cor, -0.12);
          g.fillStyle = c;
          g.fillRect(0, y - 6, W, 8);
          for (let x = 6; x < W; x += 13) bolinha(g, x, y + 2, 5.5);
          pontilhado(g, 0, y - 10, W, y - 10, st, 1.2, 4);
        } else if (cima === 'camisa') {
          // a barra dobrada da manga da camisa, larga, com a costura
          g.fillStyle = shade(cor, -0.05);
          g.fillRect(0, y - 9, W, 16);
          g.fillStyle = shade(cor, -0.16);
          g.fillRect(0, y - 9, W, 1.6);
          pontilhado(g, 0, y - 4, W, y - 4, st, 1.2, 4);
        } else if (cima === 'pijama') {
          g.fillStyle = cor2;
          g.fillRect(0, y - 3, W, 5);
        } else {
          // camiseta: a barra de agulha dupla (na cor 2, a manga de time)
          g.fillStyle = dois && cima === 'camiseta' ? cor2 : shade(cor, -0.1);
          g.fillRect(0, y - 5, W, 10);
          costuraDupla(g, 0, y - 11, W, y - 11, st, 4, 1.2, 4);
        }
      }
      if (cima === 'jaqueta' && o.lado === 'L') {
        // o bolsinho do braço, com zíper e puxador (só no esquerdo)
        const y0 = Y(0.64),
          y1 = Y(0.44);
        g.fillStyle = shade(cor, -0.03);
        g.fillRect(xf - 22, y0, 44, y1 - y0);
        g.strokeStyle = shade(cor, -0.16);
        g.lineWidth = 1.5;
        g.strokeRect(xf - 22, y0, 44, y1 - y0);
        g.beginPath();
        g.rect(xf - 19, y0 + 3, 38, y1 - y0 - 6);
        tracejado(g, st, 1.1, 3);
        g.fillStyle = shade(cor, -0.24);
        g.fillRect(xf - 17, y0 + 8, 34, 4);
        g.fillStyle = '#dfe2f4';
        for (let x = xf - 16; x < xf + 16; x += 3.5) g.fillRect(x, y0 + 9, 1.6, 2);
        g.fillStyle = '#c9cde6';
        g.fillRect(xf + 12, y0 + 7, 5, 10);
      }
    } else if (o.punho !== undefined) {
      const yp = Y(o.punho);
      // embaixo do punho 3D a ponta do antebraço é a BOCA DA MANGA: lisa, escura (o avesso na sombra),
      // escurecendo pro polo. 25/11, revisão: a ribana pintada até o polo juntava os fios num gomo
      // (gorro / abóbora); o canelado mora só no anel do punho 3D
      const yBoca = Y(o.boca ?? o.punho);
      const gb = g.createLinearGradient(0, yBoca, 0, H);
      gb.addColorStop(0, shade(cor, -0.1));
      gb.addColorStop(0.4, shade(cor, -0.18));
      gb.addColorStop(1, shade(cor, -0.25));
      g.fillStyle = gb;
      g.fillRect(0, yBoca, W, H - yBoca);
      g.fillStyle = cima === 'pijama' ? cor : shade(cor, -0.03);
      g.fillRect(0, yp, W, yBoca - yp);
      pontilhado(g, 0, yp - 4, W, yp - 4, st, 1.2, 4);
      if (cima === 'moletom' || cima === 'manga-longa' || cima === 'jaqueta') {
        // o pano sobrando acima do punho: só uma sombra larga e macia no mesmo tom, sem traço (os riscos
        // escuros do franzido liam sujeira)
        const gs = g.createLinearGradient(0, yp - 30, 0, yp);
        gs.addColorStop(0, cor);
        gs.addColorStop(0.55, shade(cor, -0.035));
        gs.addColorStop(1, shade(cor, -0.07));
        g.fillStyle = gs;
        g.fillRect(0, yp - 30, W, 30);
      } else if (cima === 'blazer') {
        // os três botões por fora, perto da barra, e a fenda da manga
        for (const k of [0.06, 0.11, 0.16]) botao(g, xf - 4, Y(o.punho + k), 4.4, shade(cor, -0.22), 4);
        g.fillStyle = shade(cor, -0.14);
        g.fillRect(xf + 5, Y(o.punho + 0.2), 2, Y(o.punho) - Y(o.punho + 0.2));
      } else if (cima === 'pijama') {
        g.fillStyle = cor2;
        g.fillRect(0, yp - 12, W, 5);
      }
    }
    if (parte === 'F') {
      // o vinco do cotovelo na frente do alto do antebraço (a manga dobra ali)
      for (const k of [0, 1]) {
        g.strokeStyle = shade(cor, -0.06);
        g.lineWidth = 1.4;
        g.beginPath();
        const y = Y(0.84 - k * 0.045);
        g.moveTo(W * 0.5 - 14 + k * 4, y);
        g.quadraticCurveTo(W * 0.5, y + 5, W * 0.5 + 14 - k * 4, y);
        g.stroke();
      }
    }
  });
}

/**
 * A perna da calça (coxa 'T' ou canela 'C'): o mesmo mapa da manga, com `fora` o lado de fora da perna.
 * Jeans: a costura de fora dourada e dupla, a de dentro, e o desbotado leve no meio da frente. Calça e
 * bermuda: o vinco passado na frente e atrás; a bermuda ganha o bolso cargo por fora da coxa. Short e
 * legging: a faixa por fora (só por fora: as duas faixas por perna liam pijama). `barra` = o v da barra
 * (a costura da barra do short na coxa; o elástico do tornozelo da legging na canela).
 */
function texPerna(baixo: string, cor: string, cor2: string, parte: 'T' | 'C', o: { fora: number; barra?: number }): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W, H) => {
    const Y = (v: number) => (1 - v) * H;
    const st = costura(cor);
    const xf = o.fora * W,
      xd = ((o.fora + 0.5) % 1) * W;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    if (baixo === 'jeans') {
      g.strokeStyle = shade(cor, 0.035);
      g.lineWidth = 2;
      for (let x = -H; x < W; x += 10) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + H, 0);
        g.stroke();
      }
      const gr = g.createLinearGradient(W * 0.5 - 46, 0, W * 0.5 + 46, 0);
      gr.addColorStop(0, 'rgba(255, 255, 255, 0)');
      gr.addColorStop(0.5, 'rgba(255, 255, 255, 0.075)');
      gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = gr;
      g.fillRect(W * 0.5 - 46, 0, 92, H);
      g.fillStyle = shade(cor, -0.09);
      g.fillRect(xf - 2, 0, 4, H);
      costuraDupla(g, xf - (o.fora > 0.5 ? -7 : 7), 0, xf - (o.fora > 0.5 ? -7 : 7), H, '#e9b85a', 3.5, 1.4, 4);
      g.fillStyle = shade(cor, -0.07);
      g.fillRect(xd - 1.5, 0, 3, H);
      pontilhado(g, xd + 5, 0, xd + 5, H, '#e9b85a', 1.3, 4);
    } else if (baixo === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
      if (parte === 'C') {
        g.fillStyle = cor2;
        g.fillRect(0, Y(0.2), W, 5);
      }
    } else if (baixo === 'calca' || baixo === 'bermuda') {
      // o vinco passado: um filete de luz e um de sombra, na frente e atrás
      for (const x of [W * 0.5, 0, W]) {
        g.fillStyle = shade(cor, 0.05);
        g.fillRect(x - 2.5, 0, 1.6, H);
        g.fillStyle = shade(cor, -0.08);
        g.fillRect(x - 0.5, 0, 1.6, H);
      }
      for (const x of [xf, xd]) {
        g.fillStyle = shade(cor, -0.06);
        g.fillRect(x - 1.5, 0, 3, H);
      }
      pontilhado(g, xf + (o.fora > 0.5 ? 5 : -5), 0, xf + (o.fora > 0.5 ? 5 : -5), H, st, 1.2, 4);
      if (baixo === 'bermuda' && parte === 'T') {
        // o bolso cargo por fora da coxa: o bolso, a aba com a sombra, o botão e a costura
        const y0 = Y(0.66),
          y1 = Y(0.3);
        g.fillStyle = shade(cor, -0.025);
        g.fillRect(xf - 25, y0, 50, y1 - y0);
        g.strokeStyle = shade(cor, -0.16);
        g.lineWidth = 1.6;
        g.strokeRect(xf - 25, y0, 50, y1 - y0);
        g.beginPath();
        g.rect(xf - 21, y0 + 4, 42, y1 - y0 - 8);
        tracejado(g, st, 1.2, 4);
        sombraAbaixo(g, y0 + 22, xf - 26, xf + 26, 6, 0.22);
        g.fillStyle = shade(cor, -0.07);
        g.beginPath();
        g.roundRect(xf - 27, y0 - 4, 54, 26, [3, 3, 6, 6]);
        g.fill();
        g.strokeStyle = shade(cor, -0.2);
        g.lineWidth = 1.4;
        g.stroke();
        pontilhado(g, xf - 23, y0 + 17, xf + 23, y0 + 17, st, 1.1, 3);
        botao(g, xf, y0 + 12, 4.4, shade(cor, -0.24), 2);
      }
    } else if (baixo === 'legging' || baixo === 'short') {
      g.fillStyle = cor2;
      g.fillRect(xf - 7, 0, 14, H);
      for (const s of [-1, 1]) pontilhado(g, xf + s * 10, 0, xf + s * 10, H, st, 1.1, 4);
      g.fillStyle = shade(cor, -0.05);
      g.fillRect(xd - 1.5, 0, 3, H);
      if (o.barra !== undefined) {
        const y = Y(o.barra);
        if (baixo === 'legging') {
          canelado(g, y, H, W, shade(cor, -0.05), 6);
          pontilhado(g, 0, y - 4, W, y - 4, st, 1.2, 4);
        } else costuraDupla(g, 0, y, W, y, st, 4, 1.2, 4);
      }
    } else {
      for (const x of [xf, xd]) {
        g.fillStyle = shade(cor, -0.06);
        g.fillRect(x - 1.5, 0, 3, H);
      }
    }
  });
}

/** o punho 3D da manga longa: ribana canelada (moletom, jaqueta, manga longa) ou a barra lisa com costura */
function texPunho(cima: string, cor: string, cor2: string, q: number): THREE.CanvasTexture {
  return canvasTex(128 * q, 32 * q, (g) => {
    g.scale(q, q);
    const W = 128,
      H = 32;
    if (cima === 'moletom' || cima === 'jaqueta' || cima === 'manga-longa') {
      // o anel canelado e a BORDA dele embaixo (a ribana dobrada): um filete claro e a sombra da dobra
      const base = shade(cor, cima === 'moletom' ? -0.05 : -0.08);
      canelado(g, 0, H, W, base, 4);
      g.fillStyle = shade(base, 0.05);
      g.fillRect(0, H - 7, W, 2);
      g.fillStyle = shade(base, -0.14);
      g.fillRect(0, H - 4, W, 4);
      return;
    }
    g.fillStyle = cima === 'pijama' ? cor : shade(cor, -0.03);
    g.fillRect(0, 0, W, H);
    if (cima === 'pijama') {
      g.fillStyle = cor2;
      g.fillRect(0, H * 0.2, W, 4);
    }
    pontilhado(g, 0, H * 0.55, W, H * 0.55, costura(cor), 1, 3);
  });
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
/**
 * O tronco de UMA peça (25/11). `base` = a meia-largura de baixo em relação à do ombro (perto dela: sem
 * cintura nem bumbum, lê peça de brinquedo e não manequim; o forte abre em "V"); `calota` = a altura da
 * calota de baixo; `baixo` = do polo até a barra da roupa de cima (a faixa da roupa de baixo, com o cós).
 */
const TRONCO = { base: 0.88, baseForte: 0.72, calota: 0.12, baixo: 0.17, ombro: 0.65, saia: 0.21, vaoExtra: 0.005 };
/**
 * O tronco ENXUTO (25/11, o André: a peça inteira ficou "grandona perto do resto"): a mesma peça só,
 * com o ombro um pouco mais estreito, a base afinando (trapézio de brinquedo, sem cintura nem bumbum),
 * menos funda e terminando um pouco mais alto. A régua sai de duas varreduras (folha TroncoEnxuto,
 * Varre e Varre2): mais estreito que isso os braços colam no tronco; o `sobe` quase não aparece. No
 * forte o ombro encolhe só a metade (o "V" é o que diz força).
 * Leitura às cegas (25/11): o fundo redondo com a calça pintada lia FRALDA (o "U" escuro) — a calota de
 * baixo fica mais baixa (fundo mais reto, a faixa da calça vira parede: lê short); a profundidade em 0,84
 * deixava o perfil da espessura do braço (totem) e subiu pra 0,9.
 */
const ENXUTO = { ws: 0.88, base: 0.72, prof: 0.9, sobe: 0.04, calota: 0.075 };

/**
 * O RELEVO do tronco enxuto (26/11, o André escolheu a enxuta e pediu: "tá muito reto, tem que ter um
 * pouco mais de relevo"; testar mais magro, mais gordo, mais peito, mais bunda, em homem e mulher).
 * Cada termo é um deslocamento RADIAL (fração da seção) — o que sai é um brinquedo de vinil moldado,
 * nunca anatomia: lobos largos e macios, sem vinco. Todo mundo ganha o básico (peito, escápulas, lombar
 * e assento de leve: a peça deixa de ser lata); o resto vem dos MESMOS números do corpo do elenco
 * (CorpoParams), então a Marina já nasce diferente do Caio e os tipos de corpo são só outros números.
 */
type RelevoCorpo = {
  peitoral: number;
  busto: number;
  barriga: number;
  cintura: number;
  quadril: number;
  assento: number;
  escapula: number;
  lombar: number;
};
/**
 * A régua do relevo, por corpo (CorpoParams) e realce (pecas.realce: -1 pouco, 1 mais).
 * 2ª leitura às cegas (26/11, 3 leitores): o busto em 0,55 virava CONE com vinco embaixo (torpedo) — agora
 * é largo, baixo e cai devagar até a barriga; o "mais peito" do Caio não mudava nada (o corpo forte já tem
 * peito e músculo no máximo) — peito e bunda viraram REALCE multiplicativo, que vale em qualquer corpo; o
 * bumbum no homem abria pros lados (pera) — o quadril lateral é quase só da mulher (busto > 0).
 */
function relevoDe(P: CorpoParams, forte: boolean, realce?: { peito?: number; bunda?: number }): RelevoCorpo {
  const k = (x: number) => clamp(x, 0, 1);
  const mu = k(P.musculo),
    pe = k(P.peito),
    bu = k(P.busto),
    ci = k(P.cintura),
    qu = k(P.quadril),
    ba = k(P.barriga);
  const fem = bu > 0.05;
  const rp = clamp(realce?.peito ?? 0, -1, 1),
    rb = clamp(realce?.bunda ?? 0, -1, 1);
  /** realce: "pouco" fica em 30%, "mais" em 175% */
  const kP = rp >= 0 ? 1 + 0.75 * rp : 1 + 0.7 * rp,
    kB = rb >= 0 ? 1 + 0.95 * rb : 1 + 0.7 * rb;
  // (26/11, 3ª rodada — o André: "o do Caio tá muito estranho, ele era o forte") o HOMEM volta à régua da
  // v8: o +30%, a placa e a cintura travada tiravam a força do Caio. A 2ª rodada (peito em rampa, mais
  // relevo e o teto) fica só no corpo com busto.
  if (!fem)
    return {
      peitoral: (0.08 + 0.06 * pe + 0.08 * mu + (forte ? 0.05 : 0)) * kP,
      busto: 0,
      barriga: 0.3 * ba,
      cintura: -0.05 - 0.12 * Math.max(0, qu - ci) - 0.05 * bu + 0.11 * ba + 0.03 * (ci - 0.5),
      quadril: 0.24 * (qu - 0.3) * 0.45 * (rb >= 0 ? 1 + 0.4 * rb : 1 + 0.6 * rb),
      assento: (0.07 + 0.32 * qu) * kB,
      escapula: 0.05 + 0.04 * mu,
      lombar: -0.045 + 0.04 * ba,
    };
  /** (26/11, 2ª rodada: o André pediu "um pouco mais" de relevo sem perder o boneco) — as formas que
   * dão volume sobem ~30%, a cintura e o quadril ~20%; as larguras dos lobos não mudam (é o que segura
   * o vinil: mais fundo, nunca mais fino) */
  const MAIS = 1.3,
    MAIS_L = 1.2;
  /** o TETO do boneco: até 0,32 passa inteiro; acima, satura macio até 0,46. Sem ele, "cheio" + "mais
   * bumbum" virava prateleira (0,83 da seção). O painel cego (26/11) leu o "mais peito" de perfil como
   * anatomia com teto 0,55: com 0,46 os extremos ficam onde a v8 estava, e o que sobe é o corpo do elenco */
  const teto = (x: number) => (x <= 0.32 ? x : 0.32 + 0.14 * Math.tanh((x - 0.32) / 0.14));
  return {
    // o peitoral é do peito largo e do músculo; com busto ele cede o lugar
    peitoral: teto((0.08 + 0.06 * pe + 0.08 * mu + (forte ? 0.03 : 0)) * (fem ? 0.25 : 1) * kP * MAIS),
    busto: fem ? teto((0.08 + 0.36 * bu) * kP * MAIS) : 0,
    barriga: 0.3 * ba,
    // (só dos lados) negativo = cintura marcada, positivo = cintura cheia
    // (no homem a cintura marcada aperta só 60%, e no máximo 3%: com o peitoral que abre, lia corpete)
    cintura: ((c) => (c < 0 && !fem ? Math.max(0.6 * c, -0.03) : c))((-0.05 - 0.12 * Math.max(0, qu - ci) - 0.05 * bu + 0.11 * ba + 0.03 * (ci - 0.5)) * MAIS_L),
    quadril: 0.24 * (qu - 0.3) * (fem ? 1 : 0.45) * (rb >= 0 ? 1 + 0.4 * rb : 1 + 0.6 * rb) * MAIS_L,
    assento: teto((0.07 + 0.32 * qu) * kB * MAIS),
    escapula: (0.05 + 0.04 * mu) * MAIS,
    lombar: (-0.045 + 0.04 * ba) * MAIS,
  };
}
/** gaussiana; a assimétrica usa `hb` abaixo do centro e `hc` acima */
const gs = (x: number, h: number) => Math.exp(-(x * x) / (h * h));
const gA = (x: number, c: number, hb: number, hc: number) => gs(x - c, x < c ? hb : hc);
const suave = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
/**
 * O campo do relevo na altura y (espaço da peça) e no ângulo th (0 = frente, ±π/2 = lados, π = costas).
 * t = 0 no fundo da peça, 1 na gola. O assento mora na metade de baixo da faixa da calça e sobe devagar
 * pelas costas (começava na barra da blusa: prateleira com dente); a cintura é só dos LADOS (na frente
 * ela abria um vinco entre busto e barriga, o "pneu"); o peitoral também alarga o peito de frente (o V).
 * Some perto da gola (o buraco do pescoço e a cúpula do ombro não mudam) e, com saia, abaixo da cintura
 * (`yCorte`: o tronco que entra no sino não pode furar a saia — o volume passa pro sino).
 */
function campoRelevo(R: RelevoCorpo, yB: number, yS: number, yT: number, k = 1, yCorte?: number): (y: number, th: number) => number {
  const H = yT - yB;
  const fem = R.busto > 0;
  // (01/12) a malha pede os mesmos ~84 ângulos em cada anel e a mesma altura no anel inteiro: o que só
  // depende do ângulo e o que só depende da altura ficam guardados. As contas são as mesmas.
  const CASAS = 256;
  const angulos = new Float64Array(CASAS).fill(NaN);
  const doAngulo = new Float64Array(CASAS * 9);
  let yA = NaN,
    gPeito = 0,
    gPeitoLado = 0,
    gBusto = 0,
    gBarriga = 0,
    gCintura = 0,
    gQuadril = 0,
    gAssento = 0,
    gEscapula = 0,
    gLombar = 0,
    fade = 0,
    corte = 1;
  const daAltura = (y: number) => {
    yA = y;
    const t = (y - yB) / H;
    gPeito = fem ? gA(t, 0.76, 0.24, 0.1) : gA(t, 0.71, 0.08, 0.15);
    gPeitoLado = fem ? gA(t, 0.74, 0.26, 0.1) : gs(t - 0.72, 0.1);
    gBusto = gA(t, 0.68, 0.24, 0.15);
    gBarriga = fem ? gA(t, 0.34, 0.17, 0.26) : gs(t - 0.34, 0.17);
    gCintura = gs(t - 0.41, 0.11);
    gQuadril = gs(t - 0.12, 0.13);
    gAssento = gA(t, 0.19, 0.1, 0.15);
    gEscapula = gs(t - 0.73, 0.1);
    gLombar = gs(t - 0.49, 0.1);
    fade = suave((yT - y) / Math.max(1e-6, yT - yS + 0.02));
    corte = yCorte === undefined ? 1 : suave((y - (yCorte - 0.03)) / 0.06);
  };
  return (y, th) => {
    if (y !== yA) daAltura(y);
    const casa = (((th + 10) * 40.7) | 0) & (CASAS - 1);
    const a = casa * 9;
    if (angulos[casa] !== th) {
      angulos[casa] = th;
      const c = Math.cos(th),
        ath = Math.abs(th);
      const lado = Math.abs(Math.sin(th));
      doAngulo[a] = Math.max(0, c) ** 1.6;
      doAngulo[a + 1] = Math.max(0, -c) ** 1.6;
      doAngulo[a + 2] = lado;
      // o busto em dois lobos LARGOS a ±0,55 rad, vale suave no meio; um tico aparece no contorno dos lados
      doAngulo[a + 3] = Math.min(1, gs(th - 0.55, 0.62) + gs(th + 0.55, 0.62));
      doAngulo[a + 4] = gs(ath - (Math.PI - 0.55), 0.45);
      // o assento em dois lobos macios (sem o vale, de costas lia a faixa da calça abrindo, boia)
      doAngulo[a + 5] = Math.max(0, -c) * (0.6 + 0.4 * gs(ath - (Math.PI - 0.45), 0.4));
      doAngulo[a + 6] = Math.max(0, c) ** 0.7;
      doAngulo[a + 7] = Math.max(0, c) ** 1.2;
      doAngulo[a + 8] = lado ** 1.5;
    }
    const frente = doAngulo[a],
      costas = doAngulo[a + 1],
      lado = doAngulo[a + 2],
      lobos = doAngulo[a + 3],
      escap = doAngulo[a + 4],
      nadega = doAngulo[a + 5],
      placa = doAngulo[a + 6];
    let d = 0;
    // (26/11, 2ª rodada: "o peito é mais pra cima um pouco") o busto subiu de 0,61 pra 0,67 e o peitoral
    // de 0,71 pra 0,74. Leitura às cegas da 2ª rodada: o peitoral com a queda de baixo curta (0,09) virava
    // "peito de pombo" (prateleira) e o lado dele abria uma quina sob a axila (corpete); o busto subia seco
    // (cone). Painel de 3 lentes (26/11): o que tira do vinil é o ÁPICE COM CORTE POR BAIXO — peito de
    // boneco é RAMPA: alto, e desce devagar até a cintura (queda de baixo 0,24), sem voltar pra dentro.
    // No homem o lado vira o "V" (largo em cima, afinando pra baixo), nunca um calombo sob a axila. 2º
    // painel: o "mais peito" do homem de perfil ainda lia busto — a frente projeta menos (0,75) e o lado
    // fica discreto (0,2); a largura do peito vem do ombro (exOmbro), não de um calombo. 3ª conferência:
    // assim o homem não ganhava relevo nenhum — o peitoral virou PLACA (frente larga, cos^0,7, como o
    // peitoral de um boneco de ação): o relevo volta, e de perfil é uma rampa, não um monte no meio
    // (3ª rodada) no homem (sem busto) o peitoral é o da v8: o Caio forte voltou a ler forte
    if (fem) d += R.peitoral * (0.85 * placa * gPeito + 0.2 * lado * gPeitoLado);
    else d += R.peitoral * (frente * gPeito + 0.35 * lado * gPeitoLado);
    // o busto: subida de cima mais longa (0,15) — com 0,12 o perfil fazia ponta
    d += R.busto * lobos * gBusto;
    // a barriga sobe devagar até o peito (0,26 por cima): com o peito alto, o corpo cheio abria um vale
    // entre os dois e o peito lia "caído"
    d += R.barriga * doAngulo[a + 7] * gBarriga;
    d += R.cintura * doAngulo[a + 8] * gCintura;
    d += R.quadril * lado * gQuadril;
    d += R.assento * nadega * gAssento;
    d += R.escapula * escap * gEscapula;
    d += R.lombar * costas * gLombar;
    return k * d * fade * corte;
  };
}
/*
 * `ombro` (25/11, revisão): a fração de CIMA da parede onde a peça abre pro ombro; abaixo dela a parede é
 * reta. Abrindo na parede inteira, o topo ficava largo por mais tempo e o forte lia barril (o vão até a
 * bola do ombro fechava): assim o ombro abre como o peito do dividido. `saia`: do polo da peça (sem saia)
 * até a cintura da saia. `vaoExtra`: a coxa fica um tico mais longe da peça inteira — o fundo largo dela,
 * visto um pouco de cima, encostava o contorno no da coxa.
 */
/** a saia na peça inteira: a boca abraça o tronco com esta folga; a barra abre isto além da boca */
const SAIA = { folga: 0.008, abre: 0.09 };
/** a altura (comprimento de arco ≈ altura, na parede) do cós pintado na peça inteira */
const COS = 0.036;
/** a fração típica do v onde a cúpula do peito do dividido começa (as golas foram afinadas nela) */
const VS_PEITO = 0.77;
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
  const corB = corDeBaixo(L.corBaixo || '#283272', pele, cor, cima, c.engrossa > 1);
  const corB2 = shade(corB, 0.18);
  const manga = MANGA[cima] ?? 'curta';
  const vestido = cima === 'vestido';
  const saia = vestido || baixo === 'saia';
  const longa = !saia && CALCA_LONGA.includes(baixo);
  /** 25/11: o tronco em uma peça (o padrão) ou dividido em peito + quadril (o de antes) */
  const inteiro = pecas.torso !== 'dividido';
  /** 25/11: a régua do tronco enxuto (a peça inteira menor); fora dele, tudo 1 e nada a mais */
  const ex = pecas.torso === 'enxuto' ? { ...ENXUTO, ...(pecas.torsoK ?? {}) } : { ws: 1, base: TRONCO.base, prof: 1, sobe: 0, calota: TRONCO.calota };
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
  /**
   * Na ROUPA a bola da junta fica no tom contínuo do pano, só um tico abaixo (25/11, revisão: no tom
   * contrastante ela lia cotoveleira / joelheira — dois punhos no braço, remendo no joelho do jeans).
   * A separação das peças fica por conta do contorno e do volume da bola.
   */
  const tomJuntaPano = (hex: string) => shade(hex, luma(hex) > 0.3 ? -0.05 : -0.03);
  const bolaJunta = (r: number, corPano: string | null, parte: string) => {
    const geo = new THREE.SphereGeometry(r, 24, 18);
    if (corPano) return K.mesh(geo, tomJuntaPano(corPano), { corBase: corPano });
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
  // 26/11: no enxuto o tipo de corpo também mexe na LARGURA (de frente os tipos quase não se separavam):
  // a média de cintura, barriga e peito, com o médio do elenco em 1 (esguio ~0,89, largo ~1,12)
  const enxCorpo = pecas.torso === 'enxuto' && (pecas.torsoK?.rel ?? 1) > 0;
  const largCorpo = enxCorpo ? 1 + 0.25 * ((clamp(P.cintura, 0, 1) + clamp(P.barriga, 0, 1) + clamp(P.peito, 0, 1)) / 3 - 0.47) : 1;
  const Ws = (forte ? 0.27 : 0.2 + 0.024 * om) * kw * (forte ? 1 - (1 - ex.ws) / 2 : ex.ws) * (1 + 0.5 * (largCorpo - 1));
  const Wb = forte ? Ws * 0.66 : Ws * 0.86;

  // ---------- quadril (a peça de baixo do tronco: calça/short/legging) ou a SAIA (sino). Na peça
  // INTEIRA (o padrão desde 25/11) não há quadril: o tronco desce até as coxas; com saia, um sino abraça
  // o tronco na cintura (montado junto com o tronco, abaixo).
  const hips = rig.hips;
  // 'unidos': o quadril um pouco mais largo que a base do peito, pra continuar lendo pilha de peças
  const Wq = Math.max((forte ? Ws * 0.7 : Wb) * (unidos ? 1.05 : 0.97), hipX + t0max * 0.55);
  const hQ = saia ? 0.16 : 0.165;
  const bolas = lados.map((l) => new THREE.Vector3(l.s * hipX, M.hipPivY, 0));
  const alvoQ = (S: Lado) => mp[S].t0 + (unidos ? -0.25 * mp[S].t0 : vao);
  let formaQ: Forma | null = null;
  let dy = M.hipPivY - 0.05;
  const corQ = vestido ? cor : corB;
  if (!inteiro) {
    // a saia com o fundo OCO (o polo acima da barra) e pregas: ver PREGAS
    const fQ = saia
      ? seixo({ yB: PREGAS.oco, yE: 0.0, yS: 0.12, yT: hQ, Wb: Wq + 0.08, Ws: Wq * 0.8, Fb: 0.18 * kw, Fs: 0.13 * kw, Bb: 0.175 * kw, Bs: 0.125 * kw, hx: 0, hz: 0, e: 0.9 }, 40, 96)
      : seixo({ yB: 0.0, yE: 0.072, yS: 0.1, yT: hQ, Wb: Wq, Ws: Wq * 0.98, Fb: 0.138 * kw, Fs: 0.138 * kw, Bb: 0.132 * kw, Bs: 0.132 * kw, hx: 0, hz: 0, e: 0.86 });
    formaQ = fQ;
    // sobe a peça até ficar a um VÃO das bolas das coxas (medido, não estimado)
    const ptsQ = amostra(fQ);
    for (let it = 0; it < 200; it++) {
      const ok = lados.every((l, i) => distSeixo(ptsQ, bolas[i], dy) >= alvoQ(l.S));
      if (ok) break;
      dy += 0.0025;
    }
    if (saia) {
      // a faixa na cintura do vestido (o mesmo viés do decote): peito e sino leem UMA peça, não blusa + saia
      const corCos = vestido ? (cor2 !== cor ? cor2 : shade(cor, -0.12)) : shade(corQ, -0.1);
      pregueia(fQ, 40, 96);
      // (o cós mais alto: com o peito encostado, é a parede dele que fica à vista, com o botão do lado)
      const sino = K.mesh(fQ.geo, '#ffffff', { map: texSino(fQ, corQ, corCos, vestido ? 0.035 : 0.06), corBase: corQ, side: THREE.DoubleSide });
      sino.position.y = dy;
      sino.name = 'pecas-saia';
      hips.add(sino);
      if (vestido) laco(K, hips, fQ, dy, corLaco(corQ, corCos));
    } else {
      const q = K.mesh(fQ.geo, '#ffffff', { map: texQuadril(baixo, corB, corB2, fQ), corBase: corB });
      q.position.y = dy;
      q.name = 'pecas-quadril';
      hips.add(q);
    }
  }
  const yTopoQ = dy + hQ;

  // ---------- peito (a peça de cima: a roupa de cima, com a gola de verdade e a base do pescoço). Na
  // peça inteira é o tronco todo, da gola até um vão acima das coxas, e mora no MESMO grupo (a espinha
  // dobra a peça inteira, como um boneco de tronco rígido)
  const spine = rig.spine;
  const peito = grp(spine, 0, 0, 0, 'peito');
  rig.peito = peito;
  const yT = M.TL - 0.006;
  const hT = forte ? 0.08 : 0.085;
  const yS = yT - hT;
  // (no enxuto a cúpula afina só um pouco: a gola e o buraco do pescoço não mudam)
  const kpT = 1 + (ex.prof - 1) * 0.6;
  const topo = { yS, yT, Ws, Fs: (forte ? 0.182 : 0.15) * kw * kpT, Bs: (forte ? 0.168 : 0.142) * kw * kpT, hx: nr, hz: nr * 0.86, e: 0.84 };
  let S: Seixo;
  /** a cintura da saia na peça inteira (espaço da espinha): a boca do sino abraça o tronco nela */
  let yW = 0;
  if (inteiro) {
    // a base fica perto da largura do ombro (uma peça só, sem cintura); no forte, o "V" de bloco. A parede
    // é reta embaixo e só abre pro ombro na fração de cima (TRONCO.ombro), como o peito do dividido
    // 26/11: o enxuto acompanha o TIPO DE CORPO (os números do elenco): cintura, quadril e barriga cheios
    // abrem a base (o esguio afina mais), barriga e peito dão fundura; e ganha o relevo (ver campoRelevo)
    const kRel = pecas.torsoK?.rel ?? 1;
    const enx = pecas.torso === 'enxuto' && kRel > 0;
    const ci = clamp(P.cintura, 0, 1),
      qu = clamp(P.quadril, 0, 1),
      ba = clamp(P.barriga, 0, 1),
      pe = clamp(P.peito, 0, 1);
    const base = enx ? clamp((ex.base + 0.12 * (ci - 0.5) + 0.08 * (qu - 0.5) + 0.06 * ba) * (1 + 0.5 * (largCorpo - 1)), 0.6, 0.95) : ex.base;
    const prof = enx ? ex.prof * (0.93 + 0.14 * ba + 0.05 * pe) : ex.prof;
    const R = enx ? relevoDe(P, forte, pecas.realce) : null;
    const Wi = forte ? Math.max(Ws * TRONCO.baseForte, hipX + t0max * 0.55) : Math.max(Ws * base, hipX + t0max * 0.55);
    const Fi = (forte ? 0.134 : 0.138) * kw * prof,
      Bi = (forte ? 0.128 : 0.132) * kw * prof;
    /** `yRef`: o fundo de referência do relevo (o tronco dentro da saia desce, o relevo não) */
    const mk = (yB: number, yK?: number, yRef?: number, yCorte?: number): Seixo => {
      // (3ª rodada) a calota que crescia com o bumbum (2ª rodada) afinava o fundo cedo e o tronco ficava
      // longe das pernas ("ficou longe demais das pernas"): voltou à altura fixa da v8
      const yE = yB + ex.calota;
      const S: Seixo = { ...topo, yB, yE, yK: yK ?? yS - TRONCO.ombro * (yS - yE), Wb: Wi, Fb: Fi, Bb: Bi };
      if (R) S.rel = campoRelevo(R, yRef ?? yB, yS, yT, kRel, yCorte);
      return S;
    };
    // desce o tronco até ficar a um VÃO das bolas das coxas (medido como o quadril: só a metade de baixo
    // da peça encosta nelas); no 'unidos', afunda nelas como o quadril afundava
    const bolasS = bolas.map((b) => new THREE.Vector3(b.x, b.y - M.waistY, b.z));
    const alvoT = (S: Lado) => alvoQ(S) + (unidos ? 0 : TRONCO.vaoExtra + ex.sobe);
    let yB = M.hipPivY - 0.05 - M.waistY;
    const alvosT = lados.map((l, i) => ({ c: bolasS[i], alvo: alvoT(l.S) }));
    const dicaT = { k: 0 };
    for (let it = 0; it < 240 && encosta(contorno(mk(yB)), 0.45, alvosT, 0, dicaT); it++) yB += 0.0025;
    const S0 = mk(yB);
    if (!saia) S = S0;
    else {
      // SAIA na peça inteira (25/11, revisão): o sino nascia embaixo do tronco, mais estreito que ele, e o
      // fundo redondo da blusa sobrava em cima (pote em cima de tutu). Agora a BOCA do sino abraça o
      // tronco na cintura (a blusa entra na saia) e a barra abre; o fundo fica a um vão das coxas, como o
      // quadril. O tronco é o mesmo de sem saia (mesma silhueta acima da cintura) e termina DENTRO do sino.
      const f0 = contorno(S0);
      yW = S0.yB + TRONCO.saia;
      const q = new THREE.Vector3();
      const sW = sDeY(f0, yW);
      const Wr = Math.abs(f0.ponto(sW, Math.PI / 2, q).x) + SAIA.folga,
        Fr = f0.ponto(sW, 0, q).z + SAIA.folga,
        Br = -f0.ponto(sW, Math.PI, q).z + SAIA.folga;
      const hz = Math.max(Fr, Br);
      const boca = yW + M.waistY; // a boca no espaço dos quadris
      // (26/11) o bumbum e o quadril do relevo não furam a saia: o tronco some por dentro dela abaixo da
      // cintura (yCorte) e o volume vai pra barra de trás e dos lados do sino
      const saiaB = R ? R.assento * Bi * 0.75 : 0,
        saiaQ = R ? Math.max(0, R.quadril) * Wi * 0.6 : 0;
      const sino = (d: number): Seixo => ({
        yB: PREGAS.oco,
        yE: 0,
        yS: boca - d - 0.022,
        yT: boca - d,
        Wb: Wr + SAIA.abre + saiaQ,
        Ws: Wr + 0.014,
        Fb: Fr + SAIA.abre * 0.7,
        Fs: hz + 0.014,
        Bb: Br + SAIA.abre * 0.65 + saiaB,
        Bs: hz + 0.014,
        hx: Wr,
        hz,
        e: 0.9,
        eh: topo.e,
      });
      const alvosQ = lados.map((l, i) => ({ c: bolas[i], alvo: alvoQ(l.S) }));
      const dicaQ = { k: 0 };
      for (let it = 0; it < 200 && encosta(contorno(sino(dy)), 0.5, alvosQ, dy, dicaQ); it++) dy += 0.0025;
      const fQ = seixo(sino(dy), 40, 96);
      formaQ = fQ;
      pregueia(fQ, 40, 96);
      const corCos = vestido ? (cor2 !== cor ? cor2 : shade(cor, -0.12)) : shade(corQ, -0.1);
      const m = K.mesh(fQ.geo, '#ffffff', { map: texSino(fQ, corQ, corCos), corBase: corQ, side: THREE.DoubleSide });
      m.position.y = dy;
      m.name = 'pecas-saia';
      hips.add(m);
      if (vestido) laco(K, hips, fQ, dy, corLaco(corQ, corCos));
      // o tronco termina por dentro do sino, logo acima do fundo oco dele
      S = mk(dy - M.waistY + 0.012 + PREGAS.oco, S0.yK, S0.yB, yW);
    }
  } else {
    // o peito começa um vão acima do quadril; no 'unidos' e com saia ele encosta (no vestido é uma peça
    // só; na saia, o cós fecha o vão — 25/11, revisão: solta no vão, a boca da saia lia tampa de abajur)
    const yB = yTopoQ - M.waistY + (unidos || saia ? -0.012 : vao);
    const capB = Math.min(0.08, (yS - yB) * 0.3);
    S = { ...topo, yB, yE: yB + capB, Wb, Fb: (forte ? 0.132 : 0.138) * kw, Bb: (forte ? 0.125 : 0.13) * kw };
  }
  // (com relevo, mais anéis e mais gomos: os lobos do busto têm ~25° de largura)
  const formaP = S.rel ? seixo(S, 80, 84) : seixo(S);
  /** a peça inteira carregando a roupa de baixo (sem saia): o cós é pintado nela */
  const comCalca = inteiro && !saia;
  // a linha da cintura: na peça inteira, o cós pintado (a barra da roupa de cima logo acima dele)
  const yBarra = S.yB + TRONCO.baixo;
  const vCos = comCalca ? sDeY(formaP, yBarra) : 0;
  const mancha = c.engrossa > 1 ? manchaDoBicho(L) : null;
  const texP = comCalca ? texTronco({ cima, cor, cor2, pele, baixo, corB, corB2, mancha, acento: destaque }, formaP, vCos) : texPeito(cima, cor, cor2, pele, formaP, mancha, destaque);
  const peca = K.mesh(formaP.geo, '#ffffff', { map: texP, side: THREE.DoubleSide, corBase: cor });
  peca.name = inteiro ? 'pecas-tronco' : 'pecas-peito';
  // (27/11) a linha do cós (y local): a vitrine corta a peça aqui pra mostrar só a roupa de cima ou só a de baixo
  if (comCalca) peca.userData.yCos = yBarra;
  peito.add(peca);
  /** um s afinado na cúpula do peito do dividido levado pra mesma fração da cúpula da peça inteira */
  const sGola = (s: number) => (inteiro ? lerp(formaP.vS, 1, (s - VS_PEITO) / (1 - VS_PEITO)) : s);
  if (!inteiro && unidos && !vestido) {
    // a emenda peito/quadril: um anel escuro fino no vinco (sem ele a cintura fechava e lia manequim)
    const yAnel = S.yB + 0.016;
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
  // base do pescoço: a tampa rente de pele no buraco da gola, acabada pra ler a mesma pele do decote
  tampaRente(K, baseDoPescoco(K, M, peito, pele, { engrossa: c.engrossa, y: yT }), pele, c.engrossa > 1);
  if (!DECOTE.includes(cima) && !GOLA_REDONDA.includes(cima)) {
    const corGola =
      cima === 'camiseta' || cima === 'manga-longa' ? (cor2 !== cor ? cor2 : shade(cor, -0.08)) : shade(cor, -0.1);
    peito.add(anelSecao(K, (th, o) => o.set((nr + 0.007) * Math.sin(th), yT - 0.004, (nr * 0.86 + 0.007) * Math.cos(th)), cima === 'moletom' ? 0.017 : 0.013, corGola));
  }
  const pS = new THREE.Vector3();
  if (COLARINHO.includes(cima)) {
    // gola virada: duas abas FINAS e curvas deitadas na cúpula, dos lados do buraco, a ponta descendo pro
    // peito (25/11, revisão: as placas retas com o contorno preto por trás liam dois post-its)
    const corAba = cima === 'blazer' ? shade(cor, -0.06) : shade(cor, -0.04);
    for (const s of [-1, 1] as const) peito.add(abaGola(K, formaP, sGola, s, corAba, tex('aba', () => texAba(corAba))));
  }
  if (cima === 'moletom') capuz(K, peito, formaP, cor, cor2);
  if (cima === 'jaqueta') {
    // o puxador do zíper, de metal, pendurado no cursor pintado perto da gola
    // (o cursor é pintado a 0,075 da moldura do peito abaixo do buraco: ≈ 0,0525 no mundo)
    const sc = 1 - (inteiro ? 0.0525 / formaP.L : 0.075);
    const yPux = formaP.ponto(sc, 0, new THREE.Vector3()).y - 0.03;
    const sz = sDeY(formaP, yPux);
    const p = formaP.ponto(sz, 0, new THREE.Vector3());
    const n = normalDe(formaP, sz, 0, new THREE.Vector3());
    const pux = caixaLeve(K, 0.014, 0.03, 0.005, 0.0025, '#c9cde6', { metal: true, ol: false });
    pux.position.copy(p).addScaledVector(n, 0.0045);
    viraPara(pux, n);
    peito.add(pux);
  }

  // ---------- braços
  const corMaoL = lados[0].braco === 'robotico' ? METAL : c.corMao;
  const corMaoR = lados[1].braco === 'robotico' ? METAL : c.corMao;
  const shXs: number[] = [];
  const X = new THREE.Vector3(1, 0, 0);
  // (26/11) o relevo que alarga o peito de lado (peitoral, busto, cintura cheia no alto) empurra o ombro
  // junto, senão o braço encosta no tronco e some o vão (a assinatura do boneco): o tanto que a lateral
  // da metade de cima cresceu com o relevo
  let exOmbro = 0;
  if (S.rel) {
    const q = new THREE.Vector3();
    const yMeio = (S.yB + S.yT) / 2;
    for (let i = 0; i <= 48; i++) {
      formaP.ponto(lerp(formaP.vE, 1, i / 48), Math.PI / 2, q);
      if (q.y < yMeio) continue;
      const d = S.rel(q.y, Math.PI / 2);
      if (d > 0) exOmbro = Math.max(exOmbro, (Math.abs(q.x) * d) / (1 + d));
    }
  }
  /** o antebraço de cada lado, pros acessórios de pulso (acessoriosPecas.ts) */
  const antebracos = {} as Record<Lado, Antebraco>;
  for (const l of lados) {
    const m = mb[l.S];
    const robo = l.braco === 'robotico';
    const kz = l.braco === 'forte' ? KZ_BRACO_FORTE : 1;
    // ombro: a bola do braço a um VÃO da lateral do peito ('unidos': afunda só 0,3 dela, pra continuar à
    // vista). O peito respira (≈ +1% de largura em média): o ombro já nasce com essa folga.
    const shX = Ws * 1.01 + exOmbro + (unidos ? m.u0 * 0.7 : vao + m.u0);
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
      antebracos[l.S] = { seg: el, perfil: pF, yF: perfisRobo(m, yU, yF).yF2, coberto: false, robo: true };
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
    // as texturas da manga são por lado: o que só aparece por fora do braço (listra, botões, bolsinho)
    const fora = l.s > 0 ? 0.75 : 0.25;
    const ombro = vEm(pU, (l.braco === 'forte' ? TOPO_FORTE : 1) * m.u0 * 0.42);
    const vP = vEm(pF, yF + 0.042);
    /** onde a boca da manga aparece: logo abaixo do punho 3D */
    const vBoca = vEm(pF, yF - 0.002);
    const texU = cobreU ? tex('mangaU' + l.S, () => texManga(cima, cor, cor2, 'U', { fora, lado: l.S, ombro, barra: vB })) : null;
    segU.add(cobreU ? K.mesh(torno(pU, 28, 32), '#ffffff', { map: texU, corBase: cor }) : K.pele(torno(pU, 28, 32), pele, 'braco' + l.S));
    segF.add(cobreF ? K.mesh(torno(pF, 28, 30), '#ffffff', { map: tex('mangaF' + l.S, () => texManga(cima, cor, cor2, 'F', { fora, lado: l.S, punho: vP, boca: vBoca })), corBase: cor }) : K.pele(torno(pF, 28, 30), pele, 'ante' + l.S));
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
        { map: tex('punho', () => texPunho(cima, cor, cor2, qTex(cima))), side: THREE.DoubleSide, corBase: cor },
      );
      segF.add(punho);
    }
    // unidos: a bola do cotovelo (a cor do antebraço, que é quem gira nela)
    if (unidos) el.add(bolaJunta(Math.max(m.u1, m.f0) * 1.15, cobreF ? cor : null, 'ante' + l.S));
    // a bolinha do punho (é da mão: gira com ela sem mexer no vão)
    wr.add(K.mesh(new THREE.SphereGeometry(m.punho, 20, 16), c.corMao));
    antebracos[l.S] = { seg: segF, perfil: pF, yF, coberto: cobreF, robo: false };
  }
  M.shX = (shXs[0] + shXs[1]) / 2;

  // ---------- pernas
  // lâmina ou haste: a escolha da pessoa, quando o painel tiver (Pecas.protese); sem ela, pela roupa
  const escolha = pecas.protese;
  const lamina = escolha ? escolha === 'lamina' : proteseLamina(L);
  for (const l of lados) {
    const m = mp[l.S];
    const kz = l.perna === 'forte' ? KZ_PERNA_FORTE : 1;
    const protese = l.perna === 'protese';
    const hp = rig['hip' + l.S],
      kn = rig['kn' + l.S],
      ft = rig['ft' + l.S];
    // o pé (e a altura do topo dele: a canela para a um vão daí)
    const tipoPe = l.perna === 'robotica' ? 'robo' : protese && lamina ? 'nada' : L.pes || 'tenis';
    const topoPe = montaPe(K, M, L, ft, tipoPe, pele, l.S, tornozelo, protese, brilho, destaque, tex);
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
    // as texturas da perna são por lado (a faixa e o bolso cargo só por fora)
    const fora = l.s > 0 ? 0.75 : 0.25;
    const barraT = baixo === 'short' ? vEm(pT, yT2 + 0.032) : undefined;
    segT.add(
      saia
        ? K.pele(torno(pT, 28, 34), pele, 'coxa' + l.S)
        : K.mesh(torno(pT, 28, 34), '#ffffff', { map: tex('pernaT' + l.S, () => texPerna(baixo, corB, corB2, 'T', { fora, barra: barraT })), corBase: corB }),
    );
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
    const barraC = baixo === 'legging' ? vEm(pC, yC + 0.05) : undefined;
    segC.add(
      longa
        ? K.mesh(torno(pC, 28, 34), '#ffffff', { map: tex('pernaC' + l.S, () => texPerna(baixo, corB, corB2, 'C', { fora, barra: barraC })), corBase: corB })
        : K.pele(torno(pC, 28, 34), pele, 'canela' + l.S),
    );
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
  let abre = 0;
  const dvMao = M.LU + M.LF + 0.07;
  const precisaMao = hipX + Math.max(mp.L.t0, mp.R.t0) + vao + 0.065;
  if (inteiro) {
    // a peça inteira (e o sino da saia): a largura dela (de lado) em cada altura que o braço pendurado
    // atravessa
    const lat: { y: number; w: number }[] = [];
    const q = new THREE.Vector3();
    // (26/11) com relevo a peça é mais larga um pouco atrás ou à frente da lateral (assento, busto): a
    // largura é a maior |x| num leque em volta do lado
    // (2ª rodada: o quadril do "cheio + bumbum" encostava no antebraço — o leque abriu pra ±0,9)
    const leque = S.rel ? [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9] : [0];
    for (let i = 0; i <= 60; i++) {
      let w = 0;
      for (const dth of leque) w = Math.max(w, Math.abs(formaP.ponto(i / 60, Math.PI / 2 + dth, q).x));
      lat.push({ y: q.y, w });
      if (formaQ) {
        formaQ.ponto(i / 60, Math.PI / 2, q);
        lat.push({ y: q.y + dy - M.waistY, w: q.x });
      }
    }
    for (const l of lados) {
      const m = mb[l.S];
      const shX = Math.abs(rig['sh' + l.S].position.x);
      const r = Math.max(m.fm, m.f0);
      let a = Math.atan2(precisaMao - shX, dvMao);
      for (const { y, w } of lat) {
        const dv = M.shY - y;
        if (dv > 0.05 && dv < dvMao) a = Math.max(a, Math.atan2(w + vao + r + 0.006 - shX, dv));
      }
      abre = Math.max(abre, a - 0.12);
    }
  } else {
    const yMeioQ = dy + (saia ? 0.0 : 0.075) - M.waistY; // altura (espaço da espinha) da parte mais larga do quadril/saia
    const largQ = saia ? Wq + 0.075 : Wq;
    for (const l of lados) {
      const m = mb[l.S];
      const shX = Math.abs(rig['sh' + l.S].position.x);
      const dvQ = M.shY - yMeioQ;
      const precisaQ = largQ + vao + Math.max(m.fm, m.f0) + 0.006;
      const a = Math.max(Math.atan2(precisaQ - shX, dvQ), Math.atan2(precisaMao - shX, dvMao));
      abre = Math.max(abre, a - 0.12);
    }
  }
  // o motor soma 0,17 na saia/vestido (feito pro sino do corpo humano): aqui o sino já foi medido
  M.abd = Math.max(0, abre);

  // ---------- acessórios (relógio, pulseira e o que vier): tudo o que eles precisam saber das peças
  const fQ = formaQ;
  const noQuadril = (f: Contorno): Contorno => ({
    ...f,
    ponto: (s, th, o) => {
      f.ponto(s, th, o);
      o.y += dy;
      return o;
    },
  });
  const pq = new THREE.Vector3();
  // a cintura de cada peça: o meio do cós pintado (peça inteira e quadril), a boca da saia (peça inteira
  // com saia), a barra da roupa de cima (peito do dividido), o encontro com o sino (peito do dividido com
  // saia); no sino, logo abaixo da boca (ou do topo)
  const yCosTronco = comCalca ? yBarra - COS / 2 : inteiro ? yW : saia ? S.yB + 0.03 : formaP.ponto(formaP.vE * 0.82, 0, pq).y;
  const tronco = superficie(formaP, peito, yCosTronco);
  const ySino = inteiro ? yW + M.waistY - 0.012 : yTopoQ - 0.02;
  const supQ = fQ ? superficie(noQuadril(fQ), hips, saia ? ySino : fQ.ponto(fQ.vS + 0.04, 0, pq).y + dy) : null;
  montaAcessoriosPecas({
    K,
    M,
    L,
    rig,
    pele,
    vao,
    unidos,
    tronco: { ...tronco, inteiro },
    quadril: saia ? null : supQ,
    sino: saia ? supQ : null,
    gola: { y: yT, rx: nr, rz: nr * 0.86 },
    antebracos,
    ombros: { L: rig.shL.position.clone(), R: rig.shR.position.clone(), raio: { L: mb.L.u0, R: mb.R.u0 } },
    roupa: { cima, baixo, cor, cor2, corBaixo: corB, manga, saia },
  });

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
      // bicho: o rabo. No dividido, das costas da peça do quadril (a pelve humana era mais funda e mais
      // baixa) ou do sino. Na peça inteira sai da LOMBAR, na altura do cós, rente às costas (embaixo, na
      // borda da peça, lia cabo de guarda-chuva pendurado), ou da boca da saia. O rabo mora nos quadris e
      // a peça na espinha: a altura passa de um espaço pro outro pela cintura.
      const rabo = hips.getObjectByName('rabo');
      if (rabo) {
        const o = new THREE.Vector3();
        if (!inteiro && fQ) {
          fQ.ponto(0.5, Math.PI, o);
          rabo.position.set(0, o.y + dy - 0.01, o.z + 0.025);
        } else if (fQ) {
          fQ.ponto(fQ.vS, Math.PI, o);
          rabo.position.set(0, o.y + dy, o.z + 0.012);
        } else {
          formaP.ponto(sDeY(formaP, yCosTronco), Math.PI, o);
          rabo.position.set(0, o.y + M.waistY, o.z + 0.012);
        }
        orientaRabo(rabo, L.bicho?.especie);
      }
    },
  };
}

/**
 * O rabo (bicho.ts) nas peças (25/11, revisão): a vaca pende mais pra trás, longe das coxas; o gato
 * deita o "C" pra trás e mais baixo, um pouco menor — de frente, subindo colado na lateral do tronco, ele
 * lia listra da roupa ou alça. A mola do motor manda na rotação do grupo do rabo (a direção de repouso é
 * no espaço do PAI dele), então a orientação mora num grupo-pai novo.
 */
function orientaRabo(rabo: THREE.Object3D, especie?: string) {
  const pai = rabo.parent!;
  const g = new THREE.Group();
  g.name = 'rabo-base';
  g.position.copy(rabo.position);
  pai.add(g);
  rabo.position.set(0, 0, 0);
  g.add(rabo);
  if (especie === 'gato') {
    g.rotation.set(-0.7, 0.3, 0);
    g.scale.setScalar(0.85);
  } else g.rotation.set(0.3, 0, 0);
}

/**
 * O CAPUZ do moletom (25/11, o elemento vitrine). Três peças que se encontram na mesma curva — a borda:
 * - a BORDA: um tubo que dá a volta no pescoço deitado na linha de kCapuz (a mesma da pintura): na frente
 *   ela desce em "V" (onde as duas bordas se cruzam, com o forro aparecendo dentro do V), nos lados deita
 *   no ombro e atrás vira a BOCA do capuz, afastada das costas (o volume) e mais baixa que a gola;
 * - a BOLSA: o capuz caído, uma almofada que sai da boca e desce pelas costas, mais gorda em cima e
 *   afinando até a ponta; as bordas dela entram no tronco (nunca rente: rente dava briga de profundidade);
 * - o FORRO: entre a boca e a gola, no tom do forro: é a meia-lua que aparece de costas.
 * A bolsa tem a costura do meio (o capuz é costurado em duas metades) e a costura da borda.
 */
function capuz(K: Kit, peito: THREE.Object3D, f: Forma, cor: string, cor2: string) {
  const L = f.L;
  // o forro do capuz num tom só um pouco abaixo (escuro, de costas a meia-lua lia boca sorrindo)
  const forro = mix(shade(cor, -0.09), '#2b2350', 0.06);
  /** a linha da borda pintada (o s, por u) */
  const sB = (u: number) => 1 - (1 - f.vS) * kCapuz(u);
  const uDe = (th: number) => (((0.5 + th / TAU) % 1) + 1) % 1;
  const A0 = 1.02; // meia-abertura do capuz nas costas (rad, a partir do meio das costas)
  const T = 0.05; // o volume: o quanto a boca se afasta das costas
  const desce = 0.115 / L; // a boca fica abaixo da gola: o forro aparece entre ela e a gola, de costas
  const D = 0.2 / L; // o capuz desce isto pelas costas
  /** o peso das costas (0 nos lados, 1 no meio das costas) */
  // (o expoente suave: os cantos da boca sobem pro ombro sem quina)
  const w = (th: number) => {
    const x = (Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) - Math.PI) / A0;
    return Math.max(0, 1 - x * x) ** 0.85;
  };
  const sBoca = (th: number) => sB(uDe(th)) - desce * w(th);
  const n = new THREE.Vector3(),
    nh = new THREE.Vector3();
  /** a direção do volume: a parte DEITADA da normal (sem normalizar: no alto chato do ombro quase nada) */
  const deita = (nv: THREE.Vector3) => nh.set(nv.x, nv.y * 0.15, nv.z);
  /**
   * um ponto na superfície afastado `off` pela normal e `lev` pelo VOLUME do capuz — este só pra trás /
   * pros lados (ver deita): 25/11, revisão: pela normal do ombro a boca subia acima da linha do ombro e
   * os cantos dela, deitados no alto do ombro, saíam da silhueta (chifrinhos / boia).
   */
  const P = (s: number, th: number, off: number, o = new THREE.Vector3(), lev = 0) => {
    f.ponto(s, th, o);
    normalDe(f, s, th, n);
    o.addScaledVector(n, off);
    if (lev) o.addScaledVector(deita(n), lev);
    return o;
  };
  // a borda: uma faixa de seção OVAL (larga sobre o pano, fina pra fora) que dá a volta inteira,
  // começando no fundo do V, na frente. A largura dela ANDA NA SUPERFÍCIE (o deslocamento de lado vira
  // um passo em s e th da peça), então a faixa dobra junto com o ombro. Revisão: o tubo redondo e grosso
  // lia boia em 3/4; e uma seção reta, larga, descolava do ombro curvo nos cantos (as "orelhas")
  const A = 0.0108, // meia-largura da faixa (deitada no pano)
    B = 0.0056; // meia-espessura (pra fora)
  const c1 = new THREE.Vector3(),
    c2 = new THREE.Vector3(),
    tt = new THREE.Vector3(),
    nn = new THREE.Vector3(),
    bb = new THREE.Vector3(),
    Ps = new THREE.Vector3(),
    Pt = new THREE.Vector3(),
    q = new THREE.Vector3();
  const centro = (th: number, o: THREE.Vector3) => P(sBoca(th), th, 0, o, T * w(th));
  const ee = 0.002;
  const bordaGeo = loft(
    (v, u, o) => {
      const th = u * TAU,
        sc = sBoca(th);
      tt.subVectors(centro(th + 0.006, c1), centro(th - 0.006, c2)).normalize();
      normalDe(f, sc, th, nn);
      bb.crossVectors(tt, nn).normalize();
      // o passo (ds, dth) na peça que dá o deslocamento bb·A (mínimos quadrados nas derivadas)
      Ps.subVectors(f.ponto(Math.min(1, sc + ee), th, c1), f.ponto(sc - ee, th, c2)).divideScalar(2 * ee);
      Pt.subVectors(f.ponto(sc, th + ee, c1), f.ponto(sc, th - ee, c2)).divideScalar(2 * ee);
      const a11 = Ps.dot(Ps),
        a12 = Ps.dot(Pt),
        a22 = Pt.dot(Pt),
        b1 = Ps.dot(bb) * A,
        b2 = Pt.dot(bb) * A;
      const det = a11 * a22 - a12 * a12 || 1e-12;
      const ds = (b1 * a22 - b2 * a12) / det,
        dth = (a11 * b2 - a12 * b1) / det;
      const ph = -Math.PI / 2 + v * TAU;
      const k = Math.cos(ph);
      const s2 = Math.min(1, sc + ds * k),
        th2 = th + dth * k;
      // o ponto da peça, a espessura pela normal dele e o volume do capuz (o mesmo do centro)
      f.ponto(s2, th2, o);
      normalDe(f, s2, th2, q);
      o.addScaledVector(q, B * 0.9 + B * Math.sin(ph));
      if (w(th) > 0) o.addScaledVector(deita(nn), T * w(th));
    },
    8,
    128,
  );
  const borda = K.mesh(bordaGeo, shade(cor, -0.02), { corBase: cor });
  peito.add(borda);
  // a bolsa: u atravessa (x de −1 a 1), v sobe da ponta (0) até a boca (1)
  const bojo = (x: number) => Math.max(0, 1 - x * x) ** 0.85; // o mesmo de w: a bolsa encontra a borda
  const bolsa = loft(
    (v, u, o) => {
      const x = 2 * u - 1,
        b = 1 - v;
      const larg = Math.max(0, 1 - b ** 2.2) ** 0.5;
      const th = Math.PI + x * A0 * larg;
      const s = sBoca(Math.PI + x * A0) - b * D;
      const perfil = Math.max(0, 1 - b * b) ** 0.7 * (1 + 0.28 * Math.sin(Math.PI * b));
      const entra = 0.009 * smoothV(0, 0.25, b) * (1 - bojo(x)) + 0.004 * b * b;
      P(s, th, -entra, o, T * bojo(x) * perfil);
    },
    18,
    26,
  );
  const texB = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const st = costura(cor);
    // a costura do meio (o capuz é feito de duas metades) e a rebatida dos dois lados dela
    g.fillStyle = shade(cor, -0.1);
    g.fillRect(W / 2 - 1.5, 0, 3, H);
    for (const sx of [-1, 1]) pontilhado(g, W / 2 + sx * 6, 4, W / 2 + sx * 6, H * 0.9, st, 1.6, 6);
    // a costura da borda (a boca é dobrada e costurada) e uma sombra macia embaixo dela
    pontilhado(g, 0, 15, W, 15, st, 1.6, 6);
    sombraAbaixo(g, 4, 0, W, 10, 0.12);
  });
  peito.add(K.mesh(bolsa, '#ffffff', { map: texB, corBase: cor }));
  // o forro: da boca até a borda pintada da gola, caindo um pouco pra dentro (o pano do capuz)
  const dentro = loft(
    (v, u, o) => {
      const x = 2 * u - 1;
      const th = Math.PI + x * A0;
      const a = P(sBoca(th), th, 0, new THREE.Vector3(), T * bojo(x));
      const b2 = P(sB(uDe(th)) + 0.004 / L, th, -0.001, new THREE.Vector3());
      o.lerpVectors(a, b2, v).addScaledVector(normalDe(f, sBoca(th), th, n), -0.012 * Math.sin(Math.PI * v) * bojo(x));
    },
    6,
    26,
  );
  peito.add(K.mesh(dentro, forro, { corBase: cor, ol: false, side: THREE.DoubleSide }));
  // os ilhós na frente (um de cada lado do V) e os cordões saindo deles, deitados no peito, com a
  // ponteira de metal. Um um pouco mais comprido que o outro (cordão de verdade nunca fica igual)
  const corCordao = cor2 !== cor ? cor2 : luma(cor) > 0.8 ? shade(cor, -0.4) : '#f4f5ff';
  for (const sg of [-1, 1]) {
    // os cordões descem quase retos, um tico pra dentro do decote (revisão: abrindo pra fora, o de lá
    // deitava em cima da silhueta em 3/4 e lia um filete de contorno com defeito)
    const ue = 0.5 + sg * 0.045;
    const the = (ue - 0.5) * TAU;
    const se = sB(ue) - 0.028 / L;
    const pe = P(se, the, 0.0012);
    const ne = normalDe(f, se, the, new THREE.Vector3());
    const il = K.toro(0.0066, 0.0024, '#d7daf0', { metal: true, ol: false }, TAU, 6, 18);
    il.position.copy(pe);
    il.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ne);
    peito.add(il);
    const comp = sg > 0 ? 0.13 : 0.112;
    const cp: THREE.Vector3[] = [P(se, the, 0.001)];
    for (let k = 1; k <= 7; k++) {
      const t = k / 7;
      const sk = sDeY(f, pe.y - comp * t);
      const th = the + sg * (0.006 * t + 0.012 * Math.sin(Math.PI * t));
      cp.push(P(sk, th, 0.0072));
    }
    peito.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cp), 28, 0.0052, 8), corCordao, { ol: false }));
    const fim = cp[cp.length - 1],
      dir = fim.clone().sub(cp[cp.length - 2]).normalize();
    const pont = K.capsula(0.0068, 0.016, '#c9cde6', { metal: true, ol: false });
    pont.position.copy(fim).addScaledVector(dir, 0.009);
    pont.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    peito.add(pont);
  }
}

/**
 * A cor do laço: a do VESTIDO, bem mais funda — no tom da faixa (clara) ele sumia nela, e um tom só
 * abaixo do vestido as pontas sumiam na saia. Se a faixa já é da cor do vestido, o laço vai fundo nela.
 */
const corLaco = (vestido: string, faixa: string) => (distCor(vestido, faixa) > 0.12 ? shade(vestido, -0.2) : shade(faixa, -0.2));

/**
 * O laço do vestido nas costas da cintura (no sino): duas alças, o nó e as duas pontas caindo sobre a
 * saia. Deitado na PAREDE logo abaixo da boca (na cúpula da boca ele olhava pra cima e sumia na faixa).
 */
function laco(K: Kit, hips: THREE.Object3D, f: Forma, dy: number, cor: string) {
  const sb = sDeY(f, f.ponto(f.vS, 0, new THREE.Vector3()).y - 0.024);
  const p = f.ponto(sb, Math.PI, new THREE.Vector3());
  const n = normalDe(f, sb, Math.PI, new THREE.Vector3());
  n.y = 0;
  n.normalize();
  const g = grp(hips, p.x, p.y + dy, p.z);
  g.position.addScaledVector(n, 0.012);
  viraPara(g, n);
  // 25/11, revisão: só as duas alças redondas liam amendoim / óculos. Agora: as alças (gotas que afinam
  // pro nó), o NÓ (uma faixa enrolada, mais alta que larga) e as duas PONTAS caindo sobre a saia,
  // abertas em V e inclinadas pra fora com o sino (antes elas entravam na saia e sumiam)
  for (const s of [-1, 1]) {
    const alca = K.esfera(0.042, 0.022, 0.012, cor, {}, 16);
    alca.position.set(s * 0.038, 0.005, 0.001);
    alca.rotation.z = s * 0.2;
    g.add(alca);
    // as pontas: compridas, abertas em V e bem inclinadas pra fora (o sino abre e as pregas crescem
    // pra barra: pouco inclinadas, elas entravam na saia e sumiam)
    const ponta = caixaLeve(K, 0.018, 0.075, 0.005, 0.0024, shade(cor, -0.04), {}, 2);
    ponta.position.set(s * 0.02, -0.042, 0.02);
    ponta.rotation.set(-0.7, 0, s * 0.34);
    g.add(ponta);
  }
  const no = caixaLeve(K, 0.022, 0.028, 0.014, 0.006, shade(cor, -0.12), {}, 2);
  no.position.z = 0.004;
  g.add(no);
}

/**
 * A aba da gola virada (u atravessa a aba, v desce da dobra até a ponta): a borda livre num tom abaixo
 * (é ela que separa a aba do pano de baixo, sem contorno preto), a costura acompanhando a borda e a dobra
 * em cima um tom mais funda.
 */
function texAba(cor: string): THREE.CanvasTexture {
  return canvasTex(64, 64, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // a dobra (v = 1, em cima no canvas) e as bordas livres (u = 0, u = 1 e a ponta, embaixo)
    const db = g.createLinearGradient(0, 0, 0, 14);
    db.addColorStop(0, shade(cor, -0.14));
    db.addColorStop(1, cor);
    g.fillStyle = db;
    g.fillRect(0, 0, W, 14);
    g.fillStyle = shade(cor, -0.24);
    g.fillRect(0, 0, 4, H);
    g.fillRect(W - 4, 0, 4, H);
    g.fillRect(0, H - 4, W, 4);
    g.beginPath();
    g.moveTo(10, 12);
    g.lineTo(10, H - 10);
    g.lineTo(W - 10, H - 10);
    g.lineTo(W - 10, 12);
    tracejado(g, costura(cor), 1.6, 4);
  });
}

/**
 * Uma aba da gola virada, de um lado (s = ±1): uma lâmina curva deitada na cúpula — a dobra junto do
 * buraco da gola e a ponta descendo pro peito, um tico afastada do pano (mais na dobra, que fica em pé).
 * Fina e sem contorno; a textura marca a borda.
 */
function abaGola(K: Kit, f: Contorno, sGola: (s: number) => number, s: 1 | -1, cor: string, map: THREE.Texture): THREE.Mesh {
  const sTopo = sGola(0.99),
    sPonta = sGola(0.835);
  const thDentro = s * 0.12,
    thFora = s * 0.82,
    thPonta = s * 0.34;
  const n = new THREE.Vector3();
  const geo = loft(
    (v, u, o) => {
      // v = 0 na PONTA, 1 na dobra (o loft quer v subindo); a ponta arredonda (não fecha num ponto)
      const k = 1 - v;
      const larg = 1 - 0.82 * k ** 1.3;
      const um = s > 0 ? u : 1 - u; // u de dentro pra fora, nos dois lados
      const thA = lerp(thDentro, thPonta, k),
        thB = lerp(thFora, thPonta, k);
      const meio = (thA + thB) / 2;
      const th = meio + (lerp(thA, thB, um) - meio) * larg;
      const sv = lerp(sTopo, sPonta, k);
      f.ponto(sv, th, o);
      normalDe(f, sv, th, n);
      // a aba afasta do pano: mais na dobra (em pé), menos na ponta; abaula no meio
      o.addScaledVector(n, 0.003 + 0.0045 * (1 - k) + 0.0018 * Math.sin(Math.PI * um));
    },
    10,
    12,
  );
  return K.mesh(geo, '#ffffff', { map, corBase: cor, ol: false, side: THREE.DoubleSide });
}

/** a normal pra fora da superfície do seixo em (s, th), por diferenças finitas */
function normalDe(f: Contorno, s: number, th: number, o: THREE.Vector3): THREE.Vector3 {
  const e = 0.004;
  const a = f.ponto(Math.min(1, s + e), th, new THREE.Vector3()).sub(f.ponto(Math.max(0, s - e), th, new THREE.Vector3()));
  const b = f.ponto(s, th + e, new THREE.Vector3()).sub(f.ponto(s, th - e, new THREE.Vector3()));
  return o.crossVectors(b, a).normalize();
}

/**
 * A tampa de pele do pescoço (pescoco.ts) acabada pra ler a MESMA pele do decote (25/11, revisão). Sem
 * contorno (o dela desenhava um aro escuro na frente) e com a normal da calota inclinada pra fora, de leve,
 * continuando a cúpula do ombro: a calota de verdade clareava no meio e escurecia na borda (tampinha), e
 * a normal toda pra cima pegava o brilho de borda do alto do ombro (disco claro, cinza na pele escura).
 * O desenho rente (a forma e a altura) não muda. No bicho a tampa fica lisa, na cor da pelagem: a mancha
 * da textura do pescoço caía nela como um risco.
 */
function tampaRente(K: Kit, tampa: THREE.Mesh, pele: string, bicho: boolean) {
  if (bicho) tampa.material = K.mat(pele);
  tampa.userData.ol = false;
  const P = tampa.geometry.attributes.position as THREE.BufferAttribute,
    N = tampa.geometry.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    if (P.getY(i) <= -0.002) continue;
    const x = P.getX(i),
      z = P.getZ(i),
      r = Math.hypot(x, z);
    n.set(r > 1e-6 ? (x / r) * TAMPA_INCLINA : 0, 1, r > 1e-6 ? (z / r) * TAMPA_INCLINA : 0).normalize();
    N.setXYZ(i, n.x, n.y, n.z);
  }
  N.needsUpdate = true;
}
/** quanto a normal da tampa inclina pra fora (0 = toda pra cima, que clareava como o alto do ombro) */
const TAMPA_INCLINA = 0.55;

/** a superfície de um contorno num grupo, no formato dos acessórios */
function superficie(f: Contorno, grupo: THREE.Object3D, yCos: number): SuperficiePeca {
  const q = new THREE.Vector3();
  const yBase = f.ponto(0, 0, q).y,
    yTopo = f.ponto(1, 0, q).y;
  const sY = (y: number) => sDeY(f, y);
  return {
    grupo,
    ponto: f.ponto,
    normal: (s, th, o) => normalDe(f, s, th, o),
    sDeY: sY,
    secao: (y) => {
      const s = sY(y);
      return { W: Math.abs(f.ponto(s, Math.PI / 2, q).x), F: f.ponto(s, 0, q).z, B: -f.ponto(s, Math.PI, q).z };
    },
    yCos,
    yBase,
    yTopo,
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
 *
 * 25/11 (detalhe): sola em CAMADAS (solado + entressola; no sapato e na bota, o vira), e o cabedal com
 * textura — o mapa da esfera: u = 0,25 é a ponta, 0,5 o lado de fora do pé esquerdo (+X), 0,75 o
 * calcanhar; v = 0 no alto (a boca, onde a bolinha do tornozelo senta). Tênis: biqueira com costura,
 * língua e cadarço cruzado com ilhós, painel lateral (genérico, sem marca), contraforte na cor de
 * destaque, a gola acolchoada, a lingueta 3D e a alça do calcanhar. Sapato: biqueira com furinhos,
 * cadarço reto, o brilho na ponta. Bota: biqueira, ilhós e ganchos, gola acolchoada e a alça de puxar.
 * Chinelo: a tira em V com o pino entre os dedos e a palmilha clara. Meia: ponta e calcanhar em outro
 * tom e o cano canelado com duas listras.
 */
function montaPe(
  K: Kit,
  M: { footH: number },
  L: Look,
  ft: THREE.Object3D,
  tipo: string,
  pele: string,
  S: Lado,
  ra: number,
  protese: boolean,
  brilho: string,
  acento: string,
  tex: (k: string, f: () => THREE.CanvasTexture) => THREE.CanvasTexture,
): number {
  const fh = M.footH;
  const g = grp(ft, 0, 0, 0, 'pe' + S);
  // o calçado num grupo com origem no CHÃO: escala de brinquedo (um pouco grande) sem sair do chão
  const cal = grp(g, 0, -fh, 0, 'calcado' + S);
  cal.scale.setScalar(1.14);
  const cor = L.corPes || (tipo === 'tenis' ? '#f4f5ff' : tipo === 'sapato' ? '#3a2a22' : tipo === 'bota' ? '#6b4a2b' : tipo === 'chinelo' ? '#ff8a3d' : '#f4f5ff');
  if (tipo === 'nada') return ra;
  // a bolinha do tornozelo
  const bola = (hex: string | null, raio = ra, map?: THREE.Texture) => {
    const geo = new THREE.SphereGeometry(raio, 22, 16);
    g.add(protese ? K.mesh(geo, JUNTA) : map ? K.mesh(geo, '#ffffff', { map, corBase: hex ?? pele }) : hex ? K.mesh(geo, hex) : K.pele(geo, pele, 'canela' + S));
  };
  /**
   * o cabedal: a esfera achatada, com a textura dele. Com `fundo` (a meia-altura da metade de BAIXO), essa
   * metade vira uma superelipse rasa: o cabedal senta CHEIO na sola (com a esfera, o contorno dele
   * encolhia antes de chegar na sola e a sola sobrava em volta como prancha — revisão de 25/11)
   */
  const cabedal = (r: [number, number, number], y: number, z: number, t: THREE.Texture, base: string, fundo?: number) => {
    const geo = new THREE.SphereGeometry(1, 32, 20);
    if (fundo !== undefined) achataFundo(geo, r, fundo);
    const up = K.mesh(geo, '#ffffff', { map: t, corBase: base });
    if (fundo === undefined) up.scale.set(...r);
    up.position.set(0, y, z);
    cal.add(up);
    return up;
  };
  /** um ponto na superfície do cabedal (direção em graus: th a partir do alto, u como o mapa) */
  const naSup = (r: [number, number, number], y: number, z: number, thG: number, u: number, off = 0) => {
    const th = (thG * Math.PI) / 180,
      ph = u * TAU;
    return new THREE.Vector3(-Math.cos(ph) * Math.sin(th) * (r[0] + off), y + Math.cos(th) * (r[1] + off), z + Math.sin(ph) * Math.sin(th) * (r[2] + off));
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
    const branco = luma(cor) > 0.8;
    // sola em camadas FINAS com o contorno do pé: o solado de borracha (na cor de destaque, no tênis
    // branco) e a entressola; o cabedal senta cheio nela (fundo raso)
    const meio = branco ? '#eef0fb' : '#f4f5ff';
    const solado = branco ? acento : shade(cor, -0.22, -0.05);
    cal.add(sola(K, 0.058, 0.103, 0.012, 0, 0.03, solado));
    cal.add(sola(K, 0.0575, 0.102, 0.02, 0.0105, 0.03, meio));
    const r: [number, number, number] = [0.06, 0.05, 0.108];
    const yc = 0.06;
    cabedal(r, yc, 0.03, tex('tenis', () => texTenis(cor, acento, meio, branco)), cor, 0.04);
    // a lingueta saindo da boca, na frente da bolinha
    const lingua = K.esfera(0.017, 0.016, 0.0045, shade(cor, branco ? -0.05 : -0.08), {}, 12);
    lingua.position.copy(naSup(r, yc, 0.03, 26, 0.25, -0.004));
    lingua.position.y += 0.006;
    lingua.rotation.x = 0.35;
    cal.add(lingua);
    // a alça do calcanhar: uma LINGUETA chata deitada no contraforte, subindo um tico acima da gola
    // (25/11, revisão: a bolinha de antes lia botão)
    const p = naSup(r, yc, 0.03, 42, 0.75, 0.0012);
    const nAlca = new THREE.Vector3(p.x / r[0] ** 2, (p.y - yc) / r[1] ** 2, (p.z - 0.03) / r[2] ** 2).normalize();
    const alca = caixaLeve(K, 0.018, 0.03, 0.0042, 0.002, branco ? acento : shade(cor, -0.18), { ol: false });
    alca.position.copy(p).addScaledVector(new THREE.Vector3(0, 1, 0), 0.004);
    viraPara(alca, nAlca);
    cal.add(alca);
    bola(protese ? JUNTA : '#eef0fb');
    return ra;
  }
  if (tipo === 'tenis-liso') {
    // 01/12: o tênis GRÁTIS, um tênis de pano bem simples. Nada do tênis premiado: sem painel, contraforte,
    // biqueira de outra cor, alça nem a cor de destaque da pessoa. É um pano de uma cor só (a da pessoa),
    // cadarço reto e uma sola inteira de borracha clara, sem friso
    cal.add(sola(K, 0.0575, 0.102, 0.031, 0, 0.03, luma(cor) > 0.8 ? '#d9def2' : '#f4f5ff'));
    cabedal([0.0575, 0.05, 0.1035], 0.061, 0.03, tex('tenisLiso', () => texTenisLiso(cor)), cor, 0.036);
    bola(protese ? JUNTA : '#eef0fb');
    return ra;
  }
  if (tipo === 'sapato') {
    // solado e o vira (a faixa clara costurada entre a sola e o couro), finos e no contorno do pé
    cal.add(sola(K, 0.05, 0.097, 0.0155, 0, 0.034, shade(cor, -0.16)));
    cal.add(sola(K, 0.0505, 0.098, 0.007, 0.015, 0.034, shade(cor, 0.12), { ol: false }));
    cabedal([0.056, 0.045, 0.108], 0.052, 0.034, tex('sapato', () => texSapato(cor)), cor, 0.032);
    // a BOCA do sapato: a bolinha do tornozelo vira a abertura — menor, quase toda dentro do cabedal, e
    // chapada no escuro do forro (sem luz nem contorno): de fora lê uma elipse rasa escura rente ao
    // couro. 25/11, revisão: a bola de meia inteira em cima do sapato baixo lia capacete / bola. A canela
    // para a um vão dela, como em todo pé
    if (protese) {
      bola(JUNTA);
      return ra;
    }
    const rb = Math.min(ra, 0.03);
    g.add(K.mesh(new THREE.SphereGeometry(rb, 22, 16), mix(shade(cor, -0.42), '#1d1838', 0.35), { basic: true }));
    return rb;
  }
  if (tipo === 'bota') {
    // sola tratorada em camadas (o solado escuro e o vira claro), no contorno do pé
    cal.add(sola(K, 0.06, 0.104, 0.022, 0, 0.034, shade(cor, -0.32)));
    cal.add(sola(K, 0.0595, 0.103, 0.009, 0.0215, 0.034, mix(cor, '#e8d6b6', 0.55), { ol: false }));
    cabedal([0.06, 0.054, 0.108], 0.064, 0.034, tex('botaPe', () => texBotaPe(cor)), cor, 0.04);
    // o CANO: uma peça fechada (como toda peça do corpo), da bota até um vão abaixo da canela; a calota
    // de cima é a gola acolchoada, com a boca escura no alto. 25/11, revisão: o cano curto com o colar
    // escuro boiando lia sapato marrom (e o vão até a canela era o dobro do de toda junta). O topo dele é
    // o limite do pé: a canela começa um vão acima (fica ~0,03 mais curta: a bota cobre esse pedaço)
    const rc = ra + 0.012;
    const hC = 0.058;
    const perfilC = perfilMembro(hC, rc, -0.035, rc * 0.92, [], 8);
    const vY = (y: number) => vEm(perfilC, y);
    const ang = (graus: number) => hC + rc * Math.sin((graus * Math.PI) / 180);
    const cano = K.mesh(torno(perfilC, 28, 24), '#ffffff', {
      map: tex('cano', () => texCano(cor, { lace0: vY(-0.02), lace1: vY(hC - 0.002), gola: vY(ang(14)), boca: vY(ang(58)) })),
      corBase: cor,
    });
    g.add(cano);
    // a alça de puxar atrás: uma lingueta chata deitada na gola, sem contorno
    const aAlca = (40 * Math.PI) / 180;
    const pA = new THREE.Vector3(0, hC + rc * Math.sin(aAlca), -rc * Math.cos(aAlca));
    const nA = new THREE.Vector3(0, Math.sin(aAlca), -Math.cos(aAlca));
    const alca = caixaLeve(K, 0.017, 0.026, 0.004, 0.0018, shade(cor, -0.3), { ol: false });
    alca.position.copy(pA).addScaledVector(nA, 0.0022);
    viraPara(alca, nA);
    g.add(alca);
    return hC + rc;
  }
  if (tipo === 'chinelo') {
    // o solado e a palmilha clara por cima, no contorno do pé; o pé; a tira em Y saindo do pino entre os
    // dedos, RENTE ao pé (25/11, revisão: em arco afastado, com dois postes, lia alça de cesta)
    cal.add(sola(K, 0.058, 0.11, 0.0145, 0, 0.032, cor));
    cal.add(sola(K, 0.053, 0.104, 0.006, 0.0135, 0.032, mix(cor, '#f4f5ff', 0.62), { ol: false }));
    const c = new THREE.Vector3(0, 0.048, 0.03);
    const rp = new THREE.Vector3(0.054, 0.045, 0.098);
    cal.add(posto(K.pele(new THREE.SphereGeometry(1, 28, 18), pele, 'pe' + S), c.x, c.y, c.z, [rp.x, rp.y, rp.z]));
    const corTira = shade(cor, -0.08);
    const rT = 0.0046;
    /** o ponto do pé na direção d (paramétrica), afastado `folga` pela normal dele */
    const sobre = (d: THREE.Vector3, folga: number) => {
      const n = new THREE.Vector3(d.x / rp.x, d.y / rp.y, d.z / rp.z).normalize();
      return c.clone().add(d.clone().multiply(rp)).addScaledVector(n, folga);
    };
    // o pino perto da ponta do pé (entre os dedos), e as duas tiras voltando em diagonal pelo peito do pé
    // até os lados, atrás do meio: um Y comprido visto de cima, deitado no pé
    const d0 = new THREE.Vector3(0.12 * (S === 'L' ? -1 : 1), 0.3, 0.95).normalize();
    for (const sx of [-1, 1]) {
      const d1 = new THREE.Vector3(sx * 0.9, -0.2, -0.38).normalize();
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        // sobe pelo peito do pé antes de descer pro lado (o caminho reto cortava a ponta)
        const d = d0.clone().lerp(d1, t);
        d.y += 0.45 * Math.sin(Math.PI * t) * (1 - t * 0.4);
        pts.push(sobre(d.normalize(), rT * 0.7));
      }
      const fim = pts[pts.length - 1];
      pts.push(new THREE.Vector3(sx * (rp.x - 0.003), 0.018, fim.z - 0.004));
      cal.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, rT, 8), corTira));
    }
    const pino = sobre(d0, rT * 0.5);
    cal.add(posto(K.esfera(0.0085, 0.007, 0.0085, shade(corTira, -0.06), {}, 14), pino.x, pino.y, pino.z));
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
  // meia (e o que vier): o pé de meia, com ponta e calcanhar em outro tom, e a bolinha canelada
  const tom = mix(cor, acento, 0.5);
  cabedal([0.055, 0.047, 0.1], 0.048, 0.03, tex('meia', () => texMeia(cor, tom)), cor);
  bola(shade(cor, -0.03), ra, protese ? undefined : tex('canoMeia', () => texCanoMeia(cor, acento)));
  return ra;
}

/** graus a partir do alto da esfera → px da textura do cabedal (H = a meia-volta de cima a baixo) */
const thY = (graus: number, H: number) => (graus / 180) * H;

/**
 * A sola com o CONTORNO do pé (25/11, revisão: a caixa retangular, bem maior que o cabedal, lia prancha
 * / patins em toda corrida). Superelipse (bico e calcanhar redondos, laterais quase retas), o calcanhar
 * 6% mais estreito que a frente, a borda arredondada. `w`, `l` = meia-largura (na frente) e
 * meio-comprimento; de y0 a y0 + h; o meio do comprimento em zc. Malha de loft: normais lisas e polos
 * fechados (≈ 1,2 mil triângulos, a caixa de antes tinha ~1 mil).
 */
function sola(K: Kit, w: number, l: number, h: number, y0: number, zc: number, cor: string, o: Parameters<Kit['mesh']>[2] = {}): THREE.Mesh {
  const e = 2 / 2.6;
  const rr = Math.min(h * 0.45, 0.006);
  const kb = 1 - rr / w;
  // o perfil (fração do contorno, altura): o fundo, a borda de baixo, a parede, a de cima e o topo
  const prof: { k: number; y: number }[] = [{ k: 0, y: 0 }, { k: kb * 0.6, y: 0 }];
  const NB = 4;
  for (let i = 0; i <= NB; i++) {
    const a = ((i / NB) * Math.PI) / 2;
    prof.push({ k: kb + (1 - kb) * Math.sin(a), y: rr - rr * Math.cos(a) });
  }
  for (let i = 0; i <= NB; i++) {
    const a = ((i / NB) * Math.PI) / 2;
    prof.push({ k: kb + (1 - kb) * Math.cos(a), y: h - rr + rr * Math.sin(a) });
  }
  prof.push({ k: kb * 0.6, y: h }, { k: 0, y: h });
  const geo = loft(
    (v, u, out) => {
      const p = prof[Math.round(v * (prof.length - 1))];
      const a = (u - 0.5) * TAU;
      const zn = sp(Math.cos(a), e);
      const wz = w * (0.97 + 0.03 * zn);
      out.set(wz * sp(Math.sin(a), e) * p.k, y0 + p.y, zc + l * zn * p.k);
    },
    prof.length - 1,
    48,
    { baixo: true, cima: true },
  );
  return K.mesh(geo, cor, o);
}

/**
 * Deforma a esfera unitária do cabedal: a metade de cima vira o elipsoide (r) e a de baixo uma
 * superelipse rasa de meia-altura `rb` (expoente n: quanto maior, mais chato o fundo). As normais saem da
 * forma (sem a costura nem os polos que o computeVertexNormals da esfera deixaria).
 */
function achataFundo(geo: THREE.BufferGeometry, r: [number, number, number], rb: number, n = 5) {
  const P = geo.attributes.position as THREE.BufferAttribute,
    N = geo.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i),
      z = P.getZ(i);
    const y = P.getY(i);
    let nx = x,
      ny = y,
      nz = z;
    if (y < 0) {
      const ay = -y;
      const rh = Math.hypot(x, z);
      const r2 = Math.pow(Math.max(0, 1 - ay ** n), 1 / n);
      const dx = rh > 1e-6 ? x / rh : 0,
        dz = rh > 1e-6 ? z / rh : 0;
      x = dx * r2;
      z = dz * r2;
      nx = dx * r2 ** (n - 1);
      ny = -(ay ** (n - 1));
      nz = dz * r2 ** (n - 1);
    }
    const ry = y < 0 ? rb : r[1];
    P.setXYZ(i, x * r[0], y * ry, z * r[2]);
    v.set(nx / r[0], ny / ry, nz / r[2]);
    if (v.lengthSq() < 1e-12) v.set(0, -1, 0);
    v.normalize();
    N.setXYZ(i, v.x, v.y, v.z);
  }
  P.needsUpdate = true;
  N.needsUpdate = true;
  geo.computeBoundingSphere();
}

/** a língua e o cadarço cruzado no alto do peito do pé (a largura corrige o afinar da esfera pro alto) */
function cadarco(g: Ctx2, H: number, corLingua: string, corCad: string, de = 26, ate = 64, fileiras = 4, meia = 15, cruzado = true) {
  const yAt = (t: number) => thY(t, H);
  const lx = (t: number) => (meia * 0.9) / Math.sin((t * Math.PI) / 180);
  // a língua
  g.fillStyle = corLingua;
  g.beginPath();
  for (let t = de - 8; t <= ate + 6; t += 2) g.lineTo(64 - lx(t) * 0.82, yAt(t));
  for (let t = ate + 6; t >= de - 8; t -= 2) g.lineTo(64 + lx(t) * 0.82, yAt(t));
  g.closePath();
  g.fill();
  const furos: { e: [number, number]; d: [number, number] }[] = [];
  for (let k = 0; k < fileiras; k++) {
    const t = lerp(de, ate, k / Math.max(1, fileiras - 1));
    furos.push({ e: [64 - lx(t), yAt(t)], d: [64 + lx(t), yAt(t)] });
  }
  // o cadarço: borda escura e o fio por cima
  const fio = (w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    for (let k = 0; k < furos.length; k++) {
      const a = furos[k],
        b = furos[k + 1];
      if (!cruzado || !b) {
        g.moveTo(...a.e);
        g.lineTo(...a.d);
        continue;
      }
      g.moveTo(...a.e);
      g.lineTo(...b.d);
      g.moveTo(...a.d);
      g.lineTo(...b.e);
    }
    if (cruzado) {
      g.moveTo(...furos[0].e);
      g.lineTo(...furos[0].d);
    }
    g.stroke();
    g.lineCap = 'butt';
  };
  for (const f of furos) for (const p of [f.e, f.d]) ilhos(g, p[0], p[1], 2.2, '#d7daf0');
  fio(4.4, shade(corCad, -0.4));
  fio(2.8, corCad);
}

function texTenis(cor: string, acento: string, meio: string, branco: boolean): THREE.CanvasTexture {
  return canvasTex(256, 128, (g, W, H) => {
    const st = costura(cor);
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // o painel lateral dos dois lados (do meio do pé ao calcanhar), genérico: sem marca, sem listras
    const painel = shade(cor, branco ? -0.055 : 0.1);
    for (const [xc, dir] of [
      [128, 1],
      [0, -1],
    ]) {
      emenda(W, (dx) => {
        const x0 = xc + dx;
        const forma = () => {
          g.beginPath();
          g.moveTo(x0 - dir * 34, thY(96, H));
          g.quadraticCurveTo(x0 - dir * 20, thY(66, H), x0 + dir * 30, thY(62, H));
          g.lineTo(x0 + dir * 60, thY(66, H));
          g.lineTo(x0 + dir * 60, thY(110, H));
          g.lineTo(x0 - dir * 34, thY(110, H));
          g.closePath();
        };
        forma();
        g.fillStyle = painel;
        g.fill();
        g.save();
        g.translate(x0 + dir * 10, thY(88, H));
        g.scale(0.9, 0.84);
        g.translate(-(x0 + dir * 10), -thY(88, H));
        forma();
        g.restore();
        tracejado(g, st, 1.2, 3);
      });
    }
    // o contraforte do calcanhar (na cor de destaque no tênis branco) e a biqueira
    const contra = branco ? acento : shade(cor, -0.12);
    for (const [x, y, rx, ry, c] of [
      [192, 112, 34, 44, contra],
      [64, 116, 37, 40, branco ? shade(cor, -0.05) : meio],
    ] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, thY(y, H), rx, thY(ry, H), 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(x, thY(y, H), rx - 4, thY(ry - 5, H), 0, 0, TAU);
      tracejado(g, costura(c), 1.2, 3);
    }
    // a gola acolchoada em volta da boca e a costura dela
    g.fillStyle = shade(cor, branco ? -0.1 : -0.16);
    g.fillRect(0, 0, W, thY(15, H));
    pontilhado(g, 0, thY(19, H), W, thY(19, H), st, 1.2, 3);
    cadarco(g, H, shade(cor, branco ? -0.05 : -0.08), branco ? acento : '#f4f5ff');
  });
}

/** o tênis grátis: pano de uma cor só, com a gola, uma costura fina e o cadarço reto */
function texTenisLiso(cor: string): THREE.CanvasTexture {
  return canvasTex(256, 128, (g, W, H) => {
    const claro = luma(cor) > 0.8;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    // os tons saem de mistura com um cinza, não de `shade`: ele puxava o branco pro violeta (a cor do prêmio)
    // e o coral pro vermelho vivo. A gola em volta da boca, um tom abaixo, e a costura dela
    const tom = (k: number) => mix(cor, '#33363f', k);
    g.fillStyle = tom(0.2);
    g.fillRect(0, 0, W, thY(16, H));
    pontilhado(g, 0, thY(21, H), W, thY(21, H), claro ? tom(0.22) : mix(cor, '#ffffff', 0.45), 1.1, 3);
    cadarco(g, H, tom(0.08), claro ? '#c6c9d2' : '#f6f6f6', 30, 58, 3, 13, false);
  });
}

function texSapato(cor: string): THREE.CanvasTexture {
  return canvasTex(256, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const st = costura(cor);
    // a gola do couro em volta da boca (a boca escura é a bolinha do tornozelo): o debrum um tom abaixo e
    // a costura dele
    g.fillStyle = shade(cor, -0.1);
    g.fillRect(0, 0, W, thY(24, H));
    g.fillStyle = shade(cor, 0.06);
    g.fillRect(0, thY(24, H), W, 1.5);
    pontilhado(g, 0, thY(28, H), W, thY(28, H), st, 1.1, 3);
    // a biqueira: a costura atravessando o bico e a fileira de furinhos atrás dela
    const curva = (dt: number) => {
      g.beginPath();
      for (let x = 22; x <= 106; x += 2) {
        const k = (x - 64) / 42;
        const t = 74 + 34 * k * k + dt;
        if (x === 22) g.moveTo(x, thY(t, H));
        else g.lineTo(x, thY(t, H));
      }
    };
    curva(0);
    g.strokeStyle = shade(cor, -0.24);
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = shade(cor, -0.3);
    for (let x = 26; x <= 102; x += 5.5) {
      const k = (x - 64) / 42;
      bolinha(g, x, thY(74 + 34 * k * k - 6, H), 1.15);
    }
    // o calcanhar: a costura de trás
    g.strokeStyle = shade(cor, -0.22);
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(192, thY(14, H));
    g.lineTo(192, H);
    g.stroke();
    cadarco(g, H, shade(cor, -0.06), shade(cor, -0.32), 30, 50, 3, 12, false);
    // o brilho do couro na ponta
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.beginPath();
    g.ellipse(64, thY(84, H), 15, thY(9, H), 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.32)';
    g.beginPath();
    g.ellipse(60, thY(82, H), 6, thY(4, H), -0.2, 0, TAU);
    g.fill();
  });
}

function texBotaPe(cor: string): THREE.CanvasTexture {
  return canvasTex(256, 128, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const st = costura(cor);
    // a biqueira com costura dupla e o contraforte
    g.fillStyle = shade(cor, -0.06);
    g.beginPath();
    g.ellipse(64, thY(118, H), 38, thY(44, H), 0, 0, TAU);
    g.fill();
    for (const k of [4, 8]) {
      g.beginPath();
      g.ellipse(64, thY(118, H), 38 - k, thY(44 - k, H), 0, 0, TAU);
      tracejado(g, st, 1.1, 3);
    }
    g.fillStyle = shade(cor, -0.08);
    g.beginPath();
    g.ellipse(192, thY(112, H), 36, thY(48, H), 0, 0, TAU);
    g.fill();
    cadarco(g, H, shade(cor, -0.1), mix(cor, '#e8d6b6', 0.6), 30, 58, 3, 14);
  });
}

/**
 * O cano da bota (u em volta, 0,5 = frente; v sobe do fundo ao topo do torno). `o` = os v onde o
 * cadarço começa e acaba, onde começa a gola acolchoada (a calota de cima) e onde começa a boca escura
 * no alto dela.
 */
function texCano(cor: string, o: { lace0: number; lace1: number; gola: number; boca: number }): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W, H) => {
    const Y = (v: number) => (1 - v) * H;
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const st = costura(cor);
    // a gola acolchoada: o rolo um tom abaixo, com a luz no meio dele, a costura que prende e a boca
    // escura (o forro) no alto
    const yg = Y(o.gola),
      yb = Y(o.boca);
    const gr = g.createLinearGradient(0, yb, 0, yg);
    gr.addColorStop(0, shade(cor, -0.2));
    gr.addColorStop(0.45, shade(cor, -0.06));
    gr.addColorStop(1, shade(cor, -0.18));
    g.fillStyle = gr;
    g.fillRect(0, yb, W, yg - yb);
    g.fillStyle = mix(shade(cor, -0.45), '#1d1838', 0.3);
    g.fillRect(0, 0, W, yb);
    g.fillStyle = shade(cor, 0.05);
    g.fillRect(0, yb, W, 2);
    pontilhado(g, 0, yg + 4, W, yg + 4, st, 1.2, 4);
    // a língua na frente, os ganchos de metal dos dois lados e o cadarço cruzando entre eles
    g.fillStyle = shade(cor, -0.1);
    g.fillRect(128 - 13, yg + 8, 26, Y(o.lace0) - yg);
    const fileiras = [0, 0.5, 1].map((k) => lerp(o.lace0 + 0.03, o.lace1, k));
    const corCad = mix(cor, '#e8d6b6', 0.6);
    const fio = (w: number, c: string) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      for (let k = 0; k < fileiras.length - 1; k++) {
        g.moveTo(128 - 17, Y(fileiras[k]));
        g.lineTo(128 + 17, Y(fileiras[k + 1]));
        g.moveTo(128 + 17, Y(fileiras[k]));
        g.lineTo(128 - 17, Y(fileiras[k + 1]));
      }
      g.stroke();
      g.lineCap = 'butt';
    };
    fio(4.2, shade(corCad, -0.4));
    fio(2.6, corCad);
    for (const v of fileiras) for (const s of [-1, 1]) ilhos(g, 128 + s * 17, Y(v), 3, '#c9cde6', false);
    // a costura de trás e as que acompanham a língua
    g.fillStyle = shade(cor, -0.12);
    g.fillRect(0, yg, 2, H - yg);
    g.fillRect(W - 2, yg, 2, H - yg);
    for (const s of [-1, 1]) pontilhado(g, 128 + s * 24, yg + 8, 128 + s * 24, H, st, 1.1, 3);
  });
}

function texMeia(cor: string, tom: string): THREE.CanvasTexture {
  return canvasTex(128, 64, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    g.fillStyle = tom;
    g.beginPath();
    g.ellipse(32, thY(122, H), 18, thY(48, H), 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(96, thY(114, H), 15, thY(42, H), 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(10, thY(84, H));
    g.quadraticCurveTo(32, thY(70, H), 54, thY(84, H));
    tracejado(g, costura(cor), 1, 2.5);
  });
}

/**
 * o cano da meia (a bolinha do tornozelo): um ANEL canelado em volta, com duas listras na cor de
 * destaque, e o alto liso (25/11, revisão: o canelado até o polo juntava os fios e lia concha / melão)
 */
function texCanoMeia(cor: string, acento: string): THREE.CanvasTexture {
  return canvasTex(128, 64, (g, W, H) => {
    g.fillStyle = shade(cor, 0.02);
    g.fillRect(0, 0, W, H);
    canelado(g, thY(40, H), H, W, cor, 5);
    g.fillStyle = shade(cor, -0.08);
    g.fillRect(0, thY(40, H), W, 1.2);
    g.fillStyle = acento;
    g.fillRect(0, thY(50, H), W, thY(9, H));
    g.fillRect(0, thY(66, H), W, thY(6, H));
  });
}

/**
 * Gira `o` pra que o +Z dele aponte na direção `dir` DO ESPAÇO DO PAI (com o +Y o mais perto possível do
 * +Y do pai). O Object3D.lookAt do three toma o alvo no espaço do MUNDO: num filho dos quadris ou do pé
 * ele virava pra um ponto errado (o laço do vestido escondia as pontas dentro da saia).
 */
function viraPara(o: THREE.Object3D, dir: THREE.Vector3) {
  const m = new THREE.Matrix4().lookAt(dir.clone().normalize(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  o.quaternion.setFromRotationMatrix(m);
}

/**
 * Caixa arredondada BARATA pras peças miúdas (lingueta, puxador, as pontas do laço): o K.caixa usa 4
 * segmentos (~970 triângulos), um exagero pra uma peça de 2 cm. `seg` = 1 (~110) ou 2 (~300).
 */
function caixaLeve(K: Kit, w: number, h: number, d: number, r: number, hex: string, o: Parameters<Kit['mesh']>[2] = {}, seg = 1): THREE.Mesh {
  return K.mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)), hex, o);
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
