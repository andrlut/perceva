// BICHOS no lugar de pessoa: VACA e GATO de pé, no MESMO rig, com as mesmas poses (ANIM), roupas e
// objetos — dá pra trocar pessoa por bicho em qualquer cena. O que muda:
//  - a "pele" vira PELAGEM: cor de base + textura por parte do corpo (manchas, listras, tricolor);
//  - a cabeça é a mesma esfera de brinquedo, com orelhas, chifrinhos/topete (vaca) ou orelhas
//    triangulares/bochechas de pelo/bigodes (gato), e um FOCINHO de verdade (malha) que carrega a BOCA:
//    as expressões são as mesmas do rosto (ok, feliz, surpreso...), só que pintadas no focinho;
//  - o rosto pintado fica só com olhos (gato: pupila em fenda), sobrancelha e bochecha;
//  - rabo (vaca: fino com tufo; gato: grosso em S) preso no quadril, com mola;
//  - mão-luva na cor do casco (vaca) ou da pata (gato); pé descalço = 'casco' | 'pata' (acessorios.ts).
// Desenho próprio: formas de brinquedo arredondadas, nada copiado de personagem existente.
import * as THREE from 'three';
import type { Bicho, Especie, Look } from './tipos';
import { Kit, TAU, canvasTex, clamp, grp, lerp, loft, perfilMembro, shade, torno } from './kit';
import { HC, HB_BAIXO, type Medidas } from './corpo';
import { normExpr, normalSup, sup, type Cabeca, type RostoBicho } from './rosto';
import { perfilGota, type Mola } from './cabelo';

export type Pelagem = {
  especie: Especie;
  /** cor do pelo: vira a "pele" do motor (mão do gato, pálpebra, contorno de tudo) */
  base: string;
  /** manchas / listras */
  mancha: string;
  /** terceira cor (tricolor) */
  mancha2?: string;
  padrao: 'manchas' | 'listras' | 'tricolor' | 'liso';
  /** focinho (vaca: rosado; gato: claro) */
  focinho: string;
  /** dentro da orelha */
  orelhaIn: string;
  /** orelha por fora: [esquerda dele, direita dele] */
  orelha: [string, string];
  mao: string;
  pe: string;
  olhos: string;
  sobr: string;
  /** vaca: chifre; gato: bigode */
  chifre: string;
  /** vaca: topete e tufo do rabo; gato: ponta do rabo */
  tufo: string;
  /** nariz do gato / narinas da vaca */
  nariz: string;
};

export const PELAGENS: Record<string, Pelagem> = {
  // VACA — malhada (branca de manchas pretas) e caramelo (com mancha clara na testa)
  'vaca-malhada': { especie: 'vaca', base: '#fbf7f2', mancha: '#3d3546', padrao: 'manchas', focinho: '#f7aebd', orelhaIn: '#f7aebd', orelha: ['#3d3546', '#fbf7f2'], mao: '#8a7a86', pe: '#6f5f6b', olhos: '#3b2416', sobr: '#3d3546', chifre: '#f4e6c4', tufo: '#3d3546', nariz: '#a24a66' },
  'vaca-caramelo': { especie: 'vaca', base: '#cf8f52', mancha: '#fdf4e6', padrao: 'manchas', focinho: '#f5b9ab', orelhaIn: '#f5b9ab', orelha: ['#cf8f52', '#cf8f52'], mao: '#7a5646', pe: '#5e4236', olhos: '#3b2416', sobr: '#6a3a1e', chifre: '#f4e6c4', tufo: '#8f5326', nariz: '#a8505a' },
  // GATO — listrado (laranja), malhado (tricolor) e liso (cinza-azulado)
  'gato-listrado': { especie: 'gato', base: '#f4a04e', mancha: '#c9662c', padrao: 'listras', focinho: '#fdf0dc', orelhaIn: '#f8b4c0', orelha: ['#f4a04e', '#f4a04e'], mao: '#fdf0dc', pe: '#fdf0dc', olhos: '#5a9a35', sobr: '#9a4a1c', chifre: '#4a3a52', tufo: '#c9662c', nariz: '#f07f96' },
  'gato-malhado': { especie: 'gato', base: '#fdfaf6', mancha: '#f2a24f', mancha2: '#4c3c3e', padrao: 'tricolor', focinho: '#ffffff', orelhaIn: '#f8b4c0', orelha: ['#4c3c3e', '#f2a24f'], mao: '#fdfaf6', pe: '#fdfaf6', olhos: '#d49a1c', sobr: '#4c3c3e', chifre: '#4a3a52', tufo: '#4c3c3e', nariz: '#f07f96' },
  'gato-liso': { especie: 'gato', base: '#8f97b2', mancha: '#7a819c', padrao: 'liso', focinho: '#d9ddea', orelhaIn: '#efaab9', orelha: ['#8f97b2', '#8f97b2'], mao: '#8f97b2', pe: '#8f97b2', olhos: '#e3b23a', sobr: '#4b5068', chifre: '#3e4258', tufo: '#8f97b2', nariz: '#e77f97' },
};

export const pelagemDe = (b: Bicho): Pelagem => PELAGENS[`${b.especie}-${b.pelagem}`] ?? PELAGENS[b.especie === 'vaca' ? 'vaca-malhada' : 'gato-listrado'];

/** layout do rosto pintado (rosto.ts): olhos sobem e a boca sai pro focinho */
export function rostoDoBicho(P: Pelagem): RostoBicho {
  if (P.especie === 'vaca') return { olhoYaw: 0.43, olhoPitch: 0.13, sobrPitch: 0.44, olhoK: 0.92, pupila: 'redonda', blush: [0.8, -0.08], sobr: P.sobr };
  return { olhoYaw: 0.41, olhoPitch: 0.07, sobrPitch: 0.37, olhoK: 0.9, pupila: 'fenda', blush: [0.6, -0.24], sobr: P.sobr };
}

// ------------------------------------------------------------------ pelagem (texturas de canvas)

const semente = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 1;
};
const rng = (seed: number) => {
  let s = seed;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
};

/** mancha de contorno orgânico (raio varia com o ângulo), repetida em ±W pra fechar a costura do torno */
function mancha(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rnd: () => number, cor: string, W: number) {
  const a1 = 0.1 + 0.12 * rnd(),
    p1 = rnd() * TAU,
    a2 = 0.06 + 0.08 * rnd(),
    p2 = rnd() * TAU,
    a3 = 0.04 * rnd(),
    p3 = rnd() * TAU;
  const n = 18;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    const k = 1 + a1 * Math.sin(2 * th + p1) + a2 * Math.sin(3 * th + p2) + a3 * Math.sin(5 * th + p3);
    pts.push([rx * k * Math.cos(th), ry * k * Math.sin(th)]);
  }
  g.fillStyle = cor;
  for (const dx of [-W, 0, W]) {
    g.beginPath();
    const m = (i: number) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
    const m0 = m(0);
    g.moveTo(x + dx + m0[0], y + m0[1]);
    for (let i = 1; i <= n; i++) {
      const c = pts[i % n],
        mm = m(i);
      g.quadraticCurveTo(x + dx + c[0], y + c[1], x + dx + mm[0], y + mm[1]);
    }
    g.closePath();
    g.fill();
  }
}

/** listra afinada nas pontas, centrada em x0 (repetida em ±W) */
function listra(g: CanvasRenderingContext2D, x0: number, y0: number, meia: number, esp: number, onda: number, fase: number, cor: string, W: number) {
  g.fillStyle = cor;
  const n = 24;
  for (const dx of [-W, 0, W]) {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = -1 + (2 * i) / n;
      const yc = y0 + onda * Math.sin(t * 1.6 + fase);
      const h = (esp / 2) * Math.pow(Math.max(0, 1 - t * t), 0.65);
      const x = x0 + dx + t * meia;
      if (i === 0) g.moveTo(x, yc - h);
      else g.lineTo(x, yc - h);
    }
    for (let i = n; i >= 0; i--) {
      const t = -1 + (2 * i) / n;
      const yc = y0 + onda * Math.sin(t * 1.6 + fase);
      const h = (esp / 2) * Math.pow(Math.max(0, 1 - t * t), 0.65);
      g.lineTo(x0 + dx + t * meia, yc + h);
    }
    g.closePath();
    g.fill();
  }
}

/** na textura da CABEÇA (UV da esfera do three): x = (yaw + π/2)/2π · W; y = (π/2 − pitch)/π · H */
const cabX = (yaw: number, W: number) => ((((yaw + Math.PI / 2) / TAU) % 1) + 1) % 1 * W;
const cabY = (pitch: number, H: number) => ((Math.PI / 2 - pitch) / Math.PI) * H;

function texCabeca(P: Pelagem): THREE.CanvasTexture | null {
  if (P.padrao === 'liso') return null;
  return canvasTex(1024, 512, (g, W, H) => {
    g.fillStyle = P.base;
    g.fillRect(0, 0, W, H);
    const rpx = W / TAU; // px por rad
    const rnd = rng(semente(P.especie + P.padrao + 'cab'));
    if (P.especie === 'vaca' && P.mancha !== '#fdf4e6') {
      // malhada: manchas atrás e dos lados — a FRENTE fica limpa (olho e sobrancelha leem)
      mancha(g, cabX(2.3, W), cabY(0.55, H), 0.75 * rpx, 0.55 * rpx, rnd, P.mancha, W);
      mancha(g, cabX(-2.05, W), cabY(-0.15, H), 0.5 * rpx, 0.42 * rpx, rnd, P.mancha, W);
      mancha(g, cabX(-1.25, W), cabY(1.05, H), 0.42 * rpx, 0.3 * rpx, rnd, P.mancha, W);
    } else if (P.especie === 'vaca') {
      // caramelo: estrela clara na testa, descendo até o focinho
      g.fillStyle = P.mancha;
      g.beginPath();
      const x0 = cabX(0, W);
      g.moveTo(x0 - 0.1 * rpx, cabY(1.25, H));
      g.quadraticCurveTo(x0 - 0.26 * rpx, cabY(0.75, H), x0 - 0.13 * rpx, cabY(0.3, H));
      g.quadraticCurveTo(x0 - 0.12 * rpx, cabY(-0.1, H), x0 - 0.3 * rpx, cabY(-0.5, H));
      g.lineTo(x0 + 0.3 * rpx, cabY(-0.5, H));
      g.quadraticCurveTo(x0 + 0.12 * rpx, cabY(-0.1, H), x0 + 0.13 * rpx, cabY(0.3, H));
      g.quadraticCurveTo(x0 + 0.26 * rpx, cabY(0.75, H), x0 + 0.1 * rpx, cabY(1.25, H));
      g.closePath();
      g.fill();
    } else if (P.padrao === 'listras') {
      // queixo e boca claros
      g.fillStyle = P.focinho;
      g.beginPath();
      g.ellipse(cabX(0, W), cabY(-0.62, H), 0.8 * rpx, 0.42 * rpx, 0, 0, TAU);
      g.fill();
      // testa: três listras curtas descendo (finas, pra não pesar a cara)
      for (const [yaw, len, esp] of [
        [0, 0.36, 0.085],
        [-0.2, 0.26, 0.07],
        [0.2, 0.26, 0.07],
      ] as const) {
        g.save();
        g.translate(cabX(yaw, W), cabY(0.98 - len / 2, H));
        g.rotate(Math.PI / 2 + yaw * 0.6);
        listra(g, 0, 0, (len / 2) * rpx, esp * rpx, 0, 0, P.mancha, 1e6);
        g.restore();
      }
      // bochechas: duas listras de cada lado, afinando pra frente
      for (const s of [-1, 1])
        for (const [p, k] of [
          [0.02, 1],
          [-0.2, 0.85],
        ] as const) {
          listra(g, cabX(s * 1.42, W), cabY(p, H), 0.36 * rpx * k, 0.085 * rpx, 0.02 * rpx, s, P.mancha, W);
        }
      // nuca: listras largas atrás
      for (let i = 0; i < 4; i++) listra(g, cabX(Math.PI, W), cabY(0.85 - i * 0.38, H), 0.85 * rpx, 0.11 * rpx, 0.04 * rpx, i, P.mancha, W);
    } else if (P.padrao === 'tricolor') {
      // mancha laranja na orelha direita e topo; escura atrás, do lado esquerdo
      mancha(g, cabX(-0.95, W), cabY(0.9, H), 0.62 * rpx, 0.45 * rpx, rnd, P.mancha, W);
      mancha(g, cabX(1.75, W), cabY(0.45, H), 0.55 * rpx, 0.5 * rpx, rnd, P.mancha2 ?? P.mancha, W);
      mancha(g, cabX(2.8, W), cabY(-0.2, H), 0.4 * rpx, 0.35 * rpx, rnd, P.mancha, W);
    }
  });
}

/** textura de uma parte do corpo (UV do torno: u em volta, 0,5 = frente; v ao longo) */
function texParte(P: Pelagem, parte: string): THREE.CanvasTexture | null {
  if (P.padrao === 'liso') return null;
  if (parte === 'cabeca') return texCabeca(P);
  const tronco = parte === 'tronco';
  const W = tronco ? 384 : 256,
    H = 256;
  const rnd = rng(semente(P.especie + P.padrao + parte));
  return canvasTex(W, H, (g) => {
    g.fillStyle = P.base;
    g.fillRect(0, 0, W, H);
    if (P.padrao === 'manchas') {
      // 2–3 manchas grandes, longe uma da outra
      const n = parte.startsWith('pescoco') ? 1 : tronco ? 4 : 2 + Math.floor(rnd() * 1.6);
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.25 + 0.5 * rnd()) / n) * W,
          y = H * (0.18 + 0.64 * rnd());
        const r = (tronco ? 0.13 : 0.2) * W * (0.8 + 0.5 * rnd());
        mancha(g, x, y, r, r * (0.75 + 0.4 * rnd()), rnd, P.mancha, W);
      }
    } else if (P.padrao === 'tricolor') {
      const n = tronco ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.2 + 0.6 * rnd()) / n) * W,
          y = H * (0.2 + 0.6 * rnd());
        const r = (tronco ? 0.14 : 0.21) * W * (0.8 + 0.4 * rnd());
        mancha(g, x, y, r, r * (0.8 + 0.3 * rnd()), rnd, i % 2 ? (P.mancha2 ?? P.mancha) : P.mancha, W);
      }
    } else {
      // listras: anéis incompletos centrados nas COSTAS do membro (u = 0) — a frente fica lisa
      const n = parte.startsWith('pescoco') ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const y = ((i + 0.5) / n) * H;
        listra(g, 0, y, W * (0.3 + 0.06 * rnd()), (H / n) * 0.34, H * 0.03, rnd() * TAU, P.mancha, W);
      }
    }
  });
}

/** liga a pelagem no Kit (uma textura por parte, cacheada) */
export function ligaPelagem(K: Kit, P: Pelagem) {
  const cache = new Map<string, THREE.Texture | null>();
  K.pelagem = (parte: string) => {
    if (!cache.has(parte)) {
      const t = texParte(P, parte);
      if (t) K.texs.add(t);
      cache.set(parte, t);
    }
    return cache.get(parte) ?? null;
  };
}

// ------------------------------------------------------------------ focinho (a BOCA mora aqui)

/** UV PLANA de frente: a textura do focinho é um desenho 2D visto de frente (u = x, v = y) */
function uvPlana(geo: THREE.BufferGeometry, rx: number, ry: number) {
  const P = geo.attributes.position as THREE.BufferAttribute;
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    uv[i * 2] = 0.5 + P.getX(i) / (2 * rx);
    uv[i * 2 + 1] = 0.5 + P.getY(i) / (2 * ry);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** cor da tinta da boca que lê no focinho */
const tintaBoca = '#5a1a32';

function pintaFocinho(P: Pelagem, expr: string, W: number, H: number): THREE.CanvasTexture {
  const vaca = P.especie === 'vaca';
  return canvasTex(W, H, (g) => {
    g.fillStyle = P.focinho;
    g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const mx = W / 2;
    if (vaca) {
      // brilho de vinil em cima e narinas de vírgula
      g.fillStyle = shade(P.focinho, 0.06);
      g.beginPath();
      g.ellipse(mx, H * 0.2, W * 0.3, H * 0.12, 0, 0, TAU);
      g.fill();
      for (const s of [-1, 1]) {
        g.fillStyle = P.nariz;
        g.save();
        g.translate(mx + s * W * 0.19, H * 0.37);
        g.rotate(s * 0.45);
        g.beginPath();
        g.ellipse(0, 0, W * 0.052, H * 0.105, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    } else {
      // pintinhas dos bigodes
      g.fillStyle = shade(P.focinho, -0.22);
      for (const s of [-1, 1])
        for (const [dx, dy] of [
          [0.22, 0.42],
          [0.29, 0.5],
          [0.21, 0.58],
        ])
          g.beginPath(), g.arc(mx + s * W * dx, H * dy, W * 0.014, 0, TAU), g.fill();
      // nariz: triângulo arredondado rosa
      g.fillStyle = P.nariz;
      g.beginPath();
      const ny = H * 0.2,
        nw = W * 0.11,
        nh = H * 0.15;
      g.moveTo(mx - nw, ny);
      g.quadraticCurveTo(mx, ny - nh * 0.32, mx + nw, ny);
      g.quadraticCurveTo(mx + nw * 0.9, ny + nh * 0.25, mx + nw * 0.18, ny + nh * 0.9);
      g.quadraticCurveTo(mx, ny + nh * 1.05, mx - nw * 0.18, ny + nh * 0.9);
      g.quadraticCurveTo(mx - nw * 0.9, ny + nh * 0.25, mx - nw, ny);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.ellipse(mx - nw * 0.35, ny + nh * 0.12, nw * 0.22, nh * 0.13, -0.3, 0, TAU);
      g.fill();
    }
    // ---- a boca, por expressão
    const u = W * (vaca ? 0.1 : 0.085);
    const my = H * (vaca ? 0.7 : 0.5);
    const e = normExpr(expr);
    g.strokeStyle = tintaBoca;
    g.lineWidth = u * (vaca ? 0.26 : 0.3);
    const aberta = (desenha: () => void, lingua: boolean) => {
      g.fillStyle = '#4a0f22';
      desenha();
      g.fill();
      if (lingua) {
        g.save();
        desenha();
        g.clip();
        g.fillStyle = '#ff7f98';
        g.beginPath();
        g.ellipse(mx, my + u * (vaca ? 1.1 : 1.15), u * 0.75, u * 0.5, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      g.lineWidth = u * 0.16;
      desenha();
      g.stroke();
    };
    if (!vaca) {
      // filtro: do nariz até o meio do "ω"
      g.lineWidth = u * 0.24;
      g.beginPath();
      g.moveTo(mx, H * 0.33);
      g.lineTo(mx, e === 'surpreso' ? H * 0.42 : my);
      g.stroke();
      g.lineWidth = u * 0.3;
    }
    if (e === 'feliz') {
      if (vaca)
        aberta(() => {
          g.beginPath();
          g.moveTo(mx - 1.45 * u, my - 0.25 * u);
          g.quadraticCurveTo(mx, my - 0.45 * u, mx + 1.45 * u, my - 0.25 * u);
          g.quadraticCurveTo(mx + 1.2 * u, my + 1.6 * u, mx, my + 1.6 * u);
          g.quadraticCurveTo(mx - 1.2 * u, my + 1.6 * u, mx - 1.45 * u, my - 0.25 * u);
          g.closePath();
        }, true);
      else
        aberta(() => {
          // ":D" de gato: o topo é o "ω", embaixo abre redondo
          g.beginPath();
          g.moveTo(mx - 1.15 * u, my - 0.05 * u);
          g.quadraticCurveTo(mx - 0.55 * u, my + 0.55 * u, mx, my);
          g.quadraticCurveTo(mx + 0.55 * u, my + 0.55 * u, mx + 1.15 * u, my - 0.05 * u);
          g.quadraticCurveTo(mx + 1.0 * u, my + 2.0 * u, mx, my + 2.0 * u);
          g.quadraticCurveTo(mx - 1.0 * u, my + 2.0 * u, mx - 1.15 * u, my - 0.05 * u);
          g.closePath();
        }, true);
    } else if (e === 'surpreso') {
      aberta(() => {
        g.beginPath();
        g.ellipse(mx, vaca ? my + 0.2 * u : H * 0.56, u * 0.5, u * 0.62, 0, 0, TAU);
      }, false);
    } else {
      g.beginPath();
      if (vaca) {
        if (e === 'serio') {
          g.moveTo(mx - 1.0 * u, my + 0.1 * u);
          g.lineTo(mx + 1.0 * u, my + 0.1 * u);
        } else if (e === 'focado' || e === 'determinado') {
          g.moveTo(mx - 0.95 * u, my);
          g.quadraticCurveTo(mx, my + 0.32 * u, mx + 0.95 * u, my);
        } else if (e === 'cansado') {
          g.moveTo(mx - 0.9 * u, my + 0.15 * u);
          g.quadraticCurveTo(mx - 0.4 * u, my - 0.2 * u, mx, my + 0.05 * u);
          g.quadraticCurveTo(mx + 0.4 * u, my + 0.3 * u, mx + 0.9 * u, my);
        } else g.arc(mx, my - 0.85 * u, 1.45 * u, Math.PI * 0.22, Math.PI * 0.78);
      } else {
        // o "ω": dois arquinhos a partir do filtro
        const fundo = e === 'serio' ? 0.05 : e === 'focado' || e === 'determinado' ? 0.28 : e === 'cansado' ? 0.18 : 0.5;
        const larg = e === 'serio' ? 0.75 : 1.05;
        g.moveTo(mx - larg * u, my - 0.12 * u + (e === 'cansado' ? 0.2 * u : 0));
        g.quadraticCurveTo(mx - 0.5 * larg * u, my + fundo * u * 2, mx, my);
        g.quadraticCurveTo(mx + 0.5 * larg * u, my + fundo * u * 2, mx + larg * u, my - 0.12 * u);
      }
      g.stroke();
    }
  });
}

// ------------------------------------------------------------------ cabeça

/** orienta um objeto: +Y local = `y`, +Z local o mais perto possível de `z` */
function orienta(o: THREE.Object3D, y: THREE.Vector3, z = new THREE.Vector3(0, 0, 1)) {
  const Y = y.clone().normalize();
  const Z = z.clone().addScaledVector(Y, -z.dot(Y)).normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

/** gota (mecha/tufo) com a parte grossa na base e a ponta apontando pra `dir` */
function tufo(K: Kit, pai: THREE.Object3D, base: THREE.Vector3, dir: THREE.Vector3, r: number, len: number, cor: string, achata = 0.75) {
  const m = K.mesh(torno(perfilGota(r, len), 16, 20), cor, { rampa: 'cabelo' });
  const g = new THREE.Group();
  g.position.copy(base);
  orienta(g, dir.clone().negate());
  m.scale.set(1, 1, achata);
  g.add(m);
  pai.add(g);
  return g;
}

/** o tamanho e o lugar do focinho (na cabeça) */
function medeFocinho(P: Pelagem) {
  const vaca = P.especie === 'vaca';
  const rx = vaca ? 0.255 : 0.142,
    ry = vaca ? 0.152 : 0.088,
    rz = vaca ? 0.165 : 0.082;
  // centro: na frente da metade de baixo da cabeça, saindo dela
  const cy = vaca ? -0.185 : -0.145;
  const zFace = HC * Math.sqrt(Math.max(0, 1 - Math.pow(cy / HB_BAIXO, 2)));
  const cz = vaca ? zFace - 0.07 : zFace - 0.045;
  return { rx, ry, rz, cy, cz, rotX: vaca ? 0.06 : 0.1 };
}

/** a marca da boca do bicho: na FRENTE do focinho, na altura da boca pintada (o gole mira aqui) */
export function bocaDoBicho(P: Pelagem): THREE.Vector3 {
  const vaca = P.especie === 'vaca';
  const { ry, rz, cy, cz, rotX } = medeFocinho(P);
  const vBoca = vaca ? 0.7 : 0.5; // fração da altura da textura (de cima)
  const yb = (0.5 - vBoca) * 2 * ry;
  const zb = rz * Math.sqrt(Math.max(0, 1 - Math.pow(yb / ry, 2))) * (vaca ? 0.9 : 1);
  return new THREE.Vector3(0, yb, zb + 0.01).applyEuler(new THREE.Euler(rotX, 0, 0)).add(new THREE.Vector3(0, cy, cz));
}

export function montaCabecaBicho(K: Kit, cab: Cabeca, P: Pelagem, chapeu = 'nada') {
  const head = cab.head;
  const cheio = CHAPEU_BICHO[chapeu] !== undefined;
  const vaca = P.especie === 'vaca';
  // ---------- focinho (com a boca pintada; troca por expressão)
  const { rx, ry, rz, cy, cz, rotX } = medeFocinho(P);
  const geo = new THREE.SphereGeometry(1, 48, 32);
  {
    const Pp = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < Pp.count; i++) {
      const x = Pp.getX(i),
        y = Pp.getY(i);
      let z = Pp.getZ(i);
      if (vaca) {
        // focinho de vaca: frente mais chata (um "feijão" largo), base um pouco mais larga que o topo
        if (z > 0) z *= 0.9;
        Pp.setXYZ(i, x * rx * (1 + 0.06 * (-y)), y * ry, z * rz);
      } else {
        // gato: dois lóbulos (o "w") — sulco no meio, só na metade de baixo
        const sulco = Math.exp(-Math.pow(x / 0.2, 2)) * clamp(-y * 1.6, 0, 1) * 0.16;
        Pp.setXYZ(i, x * rx, y * ry, z * rz * (z > 0 ? 1 - sulco : 1));
      }
    }
    geo.computeVertexNormals();
    uvPlana(geo, rx * 1.03, ry);
  }
  const W = 512,
    H = Math.round((W * ry) / (rx * 1.03));
  const cache = new Map<string, THREE.Texture>();
  const texBoca = (expr: string) => {
    const e = normExpr(expr);
    let t = cache.get(e);
    if (!t) {
      t = pintaFocinho(P, e, W, H);
      K.texs.add(t);
      cache.set(e, t);
    }
    return t;
  };
  const focinho = K.mesh(geo, '#ffffff', { map: texBoca('ok'), rampa: 'rosto', corBase: P.focinho });
  focinho.position.set(0, cy, cz);
  focinho.rotation.x = rotX;
  focinho.name = 'focinho';
  head.add(focinho);
  cab.boca.position.copy(bocaDoBicho(P));
  cab.extra = (expr: string) => {
    const t = texBoca(expr);
    const mat = focinho.material as THREE.MeshToonMaterial;
    if (mat.map !== t) mat.map = t;
  };

  if (vaca) {
    // ---------- chifrinhos: curtos, grossos, pontas redondas, abrindo pra cima e pra fora (boné e
    // gorro: furam a copa, de propósito; chapéu: ficam dentro da copa)
    for (const s of chapeu === 'chapeu' ? [] : [-1, 1]) {
      const p = sup(s * 0.5, 0.93, -0.03);
      const n = normalSup(sup(s * 0.5, 0.93));
      const g = new THREE.Group();
      g.position.copy(p);
      orienta(g, n.clone().add(new THREE.Vector3(s * 0.55, 0.35, 0)));
      const ch = K.mesh(torno(perfilMembro(0.115, 0.026, 0, 0.046, [{ t: 0.5, r: 0.04 }]), 20, 24), P.chifre);
      g.add(ch);
      head.add(g);
    }
    // ---------- orelhas laterais, caídas, viradas pra frente; dentro rosado
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.copy(sup(s * 1.3, 0.24, -0.04));
      g.rotation.set(0, s * 0.55, -s * 0.6);
      const fora = K.esfera(0.165, 0.078, 0.042, P.orelha[s > 0 ? 0 : 1]);
      fora.position.set(s * 0.13, 0, 0);
      g.add(fora);
      const dentro = K.esfera(0.115, 0.048, 0.02, P.orelhaIn, { ol: false });
      dentro.position.set(s * 0.145, -0.004, 0.026);
      g.add(dentro);
      head.add(g);
    }
    // ---------- topete entre os chifres (some debaixo de chapéu: furava a copa em espinhos)
    if (!cheio) {
      const topo = sup(0, 1.08, -0.01);
      const nt = normalSup(topo);
      tufo(K, head, topo, nt.clone().add(new THREE.Vector3(0, 0.1, 0.9)), 0.055, 0.16, P.tufo);
      tufo(K, head, sup(-0.2, 1.0, -0.01), nt.clone().add(new THREE.Vector3(-0.5, 0.2, 0.75)), 0.045, 0.12, P.tufo);
      tufo(K, head, sup(0.2, 1.0, -0.01), nt.clone().add(new THREE.Vector3(0.5, 0.2, 0.75)), 0.045, 0.12, P.tufo);
    }
  } else {
    // ---------- orelhas triangulares de pontas redondas, achatadas, viradas pra frente
    for (const s of [-1, 1]) {
      const p = sup(s * 0.56, 0.8, -0.07);
      const n = normalSup(sup(s * 0.56, 0.8));
      const g = new THREE.Group();
      g.position.copy(p);
      orienta(g, n.clone().multiplyScalar(0.55).add(new THREE.Vector3(s * 0.1, 0.85, 0)), new THREE.Vector3(s * 0.15, 0, 1));
      const perf = perfilMembro(0.215, 0.03, 0, 0.125, [{ t: 0.55, r: 0.085 }]);
      const fora = K.mesh(torno(perf, 24, 28), P.orelha[s > 0 ? 0 : 1]);
      fora.scale.set(1, 1, 0.42);
      g.add(fora);
      const dentro = K.mesh(torno(perfilMembro(0.17, 0.02, 0.02, 0.085, [{ t: 0.55, r: 0.06 }]), 20, 22), P.orelhaIn, { ol: false });
      dentro.scale.set(1, 1, 0.25);
      dentro.position.set(0, 0.0, 0.034);
      g.add(dentro);
      head.add(g);
    }
    // ---------- bigodes: três de cada lado, finos, sem contorno, abrindo em leque
    for (const s of [-1, 1])
      for (const [dy, ang] of [
        [0.012, 0.16],
        [-0.012, 0.0],
        [-0.036, -0.16],
      ] as const) {
        const len = 0.17;
        const p0 = new THREE.Vector3(s * rx * 0.72, cy + dy, cz + rz * 0.62);
        const d = new THREE.Vector3(s, ang, 0.18).normalize();
        const b = K.capsula(0.0055, len, P.chifre, { ol: false });
        b.position.copy(p0).addScaledVector(d, len / 2 + 0.02);
        b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        head.add(b);
      }
  }
}

// ------------------------------------------------------------------ chapéu no bicho

/** inclinação do referencial de cada chapéu (a mesma de cabelo.ts) */
const CHAPEU_BICHO: Record<string, number> = { bone: -0.27, gorro: -0.12, chapeu: -0.1 };

/**
 * Referencial do chapéu no BICHO: os olhos e a sobrancelha dele ficam mais altos que os da pessoa
 * (o focinho ocupa a metade de baixo) — o chapéu SOBE e encolhe um pouco, pousado no alto da cabeça;
 * senão a aba do boné cobria os olhos. Orelha de gato e chifre de vaca furam a copa (de propósito).
 */
export function chapeuDoBicho(head: THREE.Object3D, chapeu: string, P: Pelagem): { vol: number; frame: THREE.Group | null } {
  const inc = CHAPEU_BICHO[chapeu];
  if (inc === undefined) return { vol: 0, frame: null };
  const vaca = P.especie === 'vaca';
  const F = grp(head, 0, vaca ? 0.085 : 0.06, vaca ? -0.01 : 0, 'cabeloRef');
  F.rotation.x = inc;
  F.scale.setScalar(vaca ? 0.86 : 0.9);
  return { vol: 0, frame: F };
}

// ------------------------------------------------------------------ rabo

/** tubo que afina ao longo de uma curva, com a ponta redonda (UV: u em volta, v ao longo) */
function tuboAfinado(pts: THREE.Vector3[], r0: number, r1: number, nv = 48, nu = 18): THREE.BufferGeometry {
  const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const fr = curva.computeFrenetFrames(nv, false);
  const L = curva.getLength();
  const cap = Math.min(0.3, r1 / L);
  const p = new THREE.Vector3();
  return loft(
    (v, u, o) => {
      const i = Math.round(v * nv);
      curva.getPointAt(v, p);
      const th = (u - 0.5) * TAU;
      let r = lerp(r0, r1, v);
      if (v > 1 - cap) r *= Math.sqrt(Math.max(0, 1 - Math.pow((v - (1 - cap)) / cap, 2)));
      o.copy(p)
        .addScaledVector(fr.normals[i], r * Math.cos(th))
        .addScaledVector(fr.binormals[i], r * Math.sin(th));
    },
    nv,
    nu,
    { cima: true },
  );
}

export function montaRabo(K: Kit, M: Medidas, rig: Record<string, THREE.Object3D>, P: Pelagem, molas: Mola[]) {
  const hips = rig.hips;
  const o = new THREE.Vector3();
  M.pelve(-0.03, Math.PI, 0, o);
  const zb = o.z; // costas da pelve (negativo)
  const raiz = new THREE.Vector3(0, -0.03, zb + 0.03);
  const g = grp(hips, raiz.x, raiz.y, raiz.z, 'rabo');
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  let pts: THREE.Vector3[];
  let ponta: THREE.Vector3;
  if (P.especie === 'gato') {
    // S: sai pra trás, desce um pouco e sobe atrás das costas, com a ponta curvando pra fora
    pts = [V(0, 0, 0), V(0, -0.02, -0.1), V(0.02, -0.06, -0.22), V(0.06, 0.02, -0.33), V(0.1, 0.18, -0.36), V(0.15, 0.33, -0.3), V(0.21, 0.42, -0.22)];
    const geo = tuboAfinado(pts, 0.05, 0.04);
    g.add(K.pele(geo, P.base, 'rabo'));
    ponta = pts[pts.length - 1];
  } else {
    // vaca: fino, caindo em curva atrás das pernas, tufo escuro na ponta
    pts = [V(0, 0, 0), V(0, -0.02, -0.09), V(0.01, -0.12, -0.16), V(0.03, -0.3, -0.19), V(0.045, -0.46, -0.17)];
    const geo = tuboAfinado(pts, 0.024, 0.018);
    g.add(K.pele(geo, P.base, 'rabo'));
    ponta = pts[pts.length - 1];
    const d = ponta.clone().sub(pts[pts.length - 2]).normalize();
    const t = K.mesh(torno(perfilGota(0.05, 0.15), 16, 20), P.tufo, { rampa: 'cabelo' });
    const tg = new THREE.Group();
    tg.position.copy(ponta).addScaledVector(d, -0.01);
    orienta(tg, d.clone().negate());
    tg.add(t);
    g.add(tg);
  }
  // mola: o rabo atrasa e balança com o corpo (nos clipes); parado ele fica onde foi desenhado
  const dir = ponta.clone().normalize();
  molas.push({ g, rest: dir.clone(), L0: dir.clone(), len: ponta.length(), grav: 0, max: P.especie === 'gato' ? 0.35 : 0.5, tau: 0.22, w: 7 });
}

/** um look pronto de bicho (mesmas peças do elenco) */
export function lookDeBicho(especie: Especie, pelagem: string, extra: Partial<Look> = {}): Look {
  const P = pelagemDe({ especie, pelagem });
  return {
    corpo: { altura: 0.5, ombro: 0.5, peito: 0.55, busto: 0, cintura: 0.55, quadril: 0.5, barriga: 0.3, braco: 0.55, perna: 0.55, musculo: 0.1 },
    pele: P.base,
    olhos: P.olhos,
    cabelo: 'nada',
    corCabelo: P.sobr,
    expr: 'ok',
    cima: 'camiseta',
    corCima: '#7B5CFF',
    baixo: 'short',
    corBaixo: '#283272',
    pes: especie === 'vaca' ? 'casco' : 'pata',
    cabeca: 'nada',
    oculos: 'nada',
    brinco: 'nada',
    colar: 'nada',
    costas: 'nada',
    pulso: 'nada',
    bicho: { especie, pelagem },
    ...extra,
  };
}
