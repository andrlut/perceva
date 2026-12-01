// Roupa como CASCA sobre o corpo: cada peça é o mesmo loft/torno do corpo com uma folga, aberta na
// barra e na gola, com o detalhe pintado em textura de canvas (gola, barra, punho canelado, costura,
// bolso, zíper, jeans). Simples e limpo: nada de ruído.
import * as THREE from 'three';
import { montaProtese } from './apoios';
import type { Look } from './tipos';
import { Kit, TAU, at, canvasTex, clamp, grp, lerp, loft, luma, mix, perfilMembro, shade, smooth, torno, type Perfil } from './kit';
import { linhasPorArco, th as thU, type Medidas } from './corpo';

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ pincéis
const linhaPontilhada = (g: Ctx, x0: number, y0: number, x1: number, y1: number, cor: string, w = 2, dash = 7) => {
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
const canelado = (g: Ctx, y0: number, y1: number, W: number, base: string, passo = 9) => {
  g.fillStyle = base;
  g.fillRect(0, y0, W, y1 - y0);
  g.fillStyle = shade(base, -0.06);
  for (let x = 0; x < W; x += passo) g.fillRect(x, y0, passo * 0.38, y1 - y0);
  g.fillStyle = shade(base, -0.12);
  g.fillRect(0, y0, W, 2);
  g.fillRect(0, y1 - 2, W, 2);
};
const roundRect = (g: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

/** cor de costura: contraste suave com o tecido */
const costura = (c: string) => (luma(c) > 0.55 ? shade(c, -0.22) : shade(c, 0.2, -0.05));

// ------------------------------------------------------------------ texturas de cima
// u (x do canvas) dá a volta, 0,5 = frente; v (y) vai da barra (embaixo do canvas) à gola (em cima).
function texCima(tipo: string, cor: string, cor2: string, pele: string): THREE.CanvasTexture {
  const S = 512;
  return canvasTex(S, S, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const st = costura(cor);
    // costuras laterais
    for (const u of [0.25, 0.75]) {
      g.fillStyle = shade(cor, -0.05);
      g.fillRect(u * W - 1.5, 0, 3, H);
    }
    const yv = (v: number) => (1 - v) * H;
    if (tipo === 'moletom') {
      canelado(g, yv(0.09), H, W, shade(cor, -0.04));
      // bolso canguru
      const x0 = 0.37 * W,
        x1 = 0.63 * W,
        y0 = yv(0.42),
        y1 = yv(0.1);
      g.fillStyle = shade(cor, -0.045);
      g.beginPath();
      g.moveTo(x0 + 22, y0);
      g.lineTo(x1 - 22, y0);
      g.lineTo(x1, y0 + 40);
      g.lineTo(x1, y1);
      g.lineTo(x0, y1);
      g.lineTo(x0, y0 + 40);
      g.closePath();
      g.fill();
      g.strokeStyle = shade(cor, -0.14);
      g.lineWidth = 3;
      g.stroke();
      linhaPontilhada(g, x0 + 26, y0 + 7, x1 - 26, y0 + 7, st, 2, 6);
      // aberturas do bolso
      g.strokeStyle = shade(cor, -0.2);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x0 + 2, y0 + 44);
      g.lineTo(x0 + 22, y0 + 2);
      g.moveTo(x1 - 2, y0 + 44);
      g.lineTo(x1 - 22, y0 + 2);
      g.stroke();
    } else if (tipo === 'jaqueta' || tipo === 'blazer') {
      if (tipo === 'blazer') {
        // camisa por baixo, em V
        g.fillStyle = cor2;
        g.beginPath();
        g.moveTo(0.4 * W, 0);
        g.lineTo(0.6 * W, 0);
        g.lineTo(0.5 * W, yv(0.55));
        g.closePath();
        g.fill();
        // lapelas
        g.strokeStyle = shade(cor, -0.18);
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(0.385 * W, 0);
        g.lineTo(0.46 * W, yv(0.62));
        g.lineTo(0.5 * W, yv(0.5));
        g.lineTo(0.54 * W, yv(0.62));
        g.lineTo(0.615 * W, 0);
        g.stroke();
        g.fillStyle = shade(cor, -0.2);
        for (const v of [0.4, 0.26]) {
          g.beginPath();
          g.arc(0.5 * W, yv(v), 6, 0, TAU);
          g.fill();
        }
        // bolsos com aba
        for (const u of [0.36, 0.64]) {
          g.fillStyle = shade(cor, -0.07);
          roundRect(g, u * W - 30, yv(0.24), 60, 14, 4);
          g.fill();
        }
      } else {
        // zíper
        g.fillStyle = shade(cor, -0.16);
        g.fillRect(0.5 * W - 4, 0, 8, H);
        g.fillStyle = '#e8eaf6';
        for (let y = 4; y < H; y += 9) g.fillRect(0.5 * W - 5, y, 10, 3);
        g.fillStyle = '#ffd36b';
        roundRect(g, 0.5 * W - 7, yv(0.82), 14, 26, 4);
        g.fill();
        // bolsos inclinados
        g.strokeStyle = shade(cor, -0.2);
        g.lineWidth = 4;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(0.5 * W + s * 50, yv(0.36));
          g.lineTo(0.5 * W + s * 78, yv(0.16));
          g.stroke();
        }
        canelado(g, yv(0.06), H, W, shade(cor, -0.06), 8);
        linhaPontilhada(g, 0, yv(0.62), W, yv(0.62), st, 2, 7);
      }
    } else if (tipo === 'camisa') {
      // carcela e botões
      g.fillStyle = shade(cor, -0.04);
      g.fillRect(0.5 * W - 10, 0, 20, H);
      g.strokeStyle = shade(cor, -0.12);
      g.lineWidth = 2;
      g.strokeRect(0.5 * W - 10, -2, 20, H + 4);
      g.fillStyle = cor2;
      for (let v = 0.86; v > 0.05; v -= 0.18) {
        g.beginPath();
        g.arc(0.5 * W, yv(v), 6, 0, TAU);
        g.fill();
      }
      // bolso no peito
      g.strokeStyle = shade(cor, -0.14);
      g.lineWidth = 3;
      roundRect(g, 0.585 * W, yv(0.7), 44, 46, 5);
      g.stroke();
    } else if (tipo === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
      g.fillStyle = shade(cor, -0.1);
      g.fillRect(0.5 * W - 8, 0, 16, H);
      g.fillStyle = '#ffffff';
      for (let v = 0.82; v > 0.1; v -= 0.2) {
        g.beginPath();
        g.arc(0.5 * W, yv(v), 6, 0, TAU);
        g.fill();
      }
    } else if (tipo === 'regata' || tipo === 'vestido' || tipo === 'blusa' || tipo === 'top') {
      // decote pintado (cor de pele), com viés
      const fundo = tipo === 'blusa' ? 0.1 : tipo === 'vestido' ? 0.16 : 0.2;
      for (const uc of [0.5, 0.0, 1.0]) {
        const larg = uc === 0.5 ? (tipo === 'blusa' ? 0.15 : 0.12) : 0.1;
        const prof = uc === 0.5 ? fundo : fundo * 0.45;
        g.fillStyle = pele;
        g.beginPath();
        g.ellipse(uc * W, 0, larg * W, prof * H, 0, 0, TAU);
        g.fill();
        g.strokeStyle = cor2 === cor ? shade(cor, -0.12) : cor2;
        g.lineWidth = 9;
        g.beginPath();
        g.ellipse(uc * W, 0, larg * W + 4, prof * H + 4, 0, 0, TAU);
        g.stroke();
      }
      if (tipo !== 'vestido') linhaPontilhada(g, 0, yv(0.06), W, yv(0.06), st, 2, 6);
      if (tipo === 'regata' && cor2 !== cor) {
        // listra lateral de esporte
        g.fillStyle = cor2;
        for (const u of [0.25, 0.75]) g.fillRect(u * W - 6, 0, 12, H);
      }
    } else {
      // camiseta / manga-longa
      linhaPontilhada(g, 0, yv(0.055), W, yv(0.055), st, 2, 6);
      if (cor2 !== cor) {
        // faixa no peito (esporte) ou estampa simples
        g.fillStyle = cor2;
        g.fillRect(0, yv(0.66), W, 16);
      }
    }
  });
}

function texManga(tipo: string, cor: string, cor2: string, longa: boolean): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    if (tipo === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
    }
    // costura de baixo do braço (u = 0 e 1 = parte de dentro... a gente põe atrás)
    g.fillStyle = shade(cor, -0.06);
    g.fillRect(0, 0, 3, H);
    if (!longa) linhaPontilhada(g, 0, H - 22, W, H - 22, costura(cor), 2, 6);
    if (tipo === 'regata' || (tipo === 'camiseta' && cor2 !== cor)) {
      g.fillStyle = cor2;
      g.fillRect(0, H - 40, W, 10);
    }
  });
}

function texCalca(tipo: string, cor: string, cor2: string): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    if (tipo === 'jeans') {
      // trama diagonal levíssima
      g.strokeStyle = shade(cor, 0.035);
      g.lineWidth = 2;
      for (let x = -H; x < W; x += 10) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + H, 0);
        g.stroke();
      }
      const ouro = '#e9b85a';
      // costuras laterais duplas
      for (const u of [0.25, 0.75]) {
        g.fillStyle = shade(cor, -0.08);
        g.fillRect(u * W - 2, 0, 4, H);
        linhaPontilhada(g, u * W - 7, 0, u * W - 7, H, ouro, 2, 6);
      }
    } else if (tipo === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
    } else if (tipo === 'legging' && cor2 !== cor) {
      g.fillStyle = cor2;
      for (const u of [0.25, 0.75]) g.fillRect(u * W - 7, 0, 14, H);
    } else if ((tipo === 'short' || tipo === 'bermuda') && cor2 !== cor) {
      g.fillStyle = cor2;
      for (const u of [0.25, 0.75]) g.fillRect(u * W - 6, 0, 12, H);
    } else {
      for (const u of [0.25, 0.75]) {
        g.fillStyle = shade(cor, -0.06);
        g.fillRect(u * W - 1.5, 0, 3, H);
      }
    }
  });
}

/** pelve da calça: cós, braguilha, bolsos */
function texPelve(tipo: string, cor: string, cor2: string): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const ouro = '#e9b85a';
    const yv = (v: number) => (1 - v) * H;
    if (tipo === 'jeans') {
      g.strokeStyle = shade(cor, 0.035);
      g.lineWidth = 2;
      for (let x = -H; x < W; x += 10) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + H, 0);
        g.stroke();
      }
      // braguilha em J
      g.strokeStyle = ouro;
      g.setLineDash([6, 5]);
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(0.53 * W, yv(0.86));
      g.lineTo(0.53 * W, yv(0.42));
      g.quadraticCurveTo(0.53 * W, yv(0.3), 0.505 * W, yv(0.28));
      g.stroke();
      // bolsos da frente (curvas)
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0.5 * W + s * 0.08 * W, yv(0.9));
        g.quadraticCurveTo(0.5 * W + s * 0.1 * W, yv(0.62), 0.5 * W + s * 0.2 * W, yv(0.6));
        g.stroke();
      }
      // bolsos de trás
      for (const uc of [0.09, 0.91]) {
        g.beginPath();
        g.moveTo(uc * W - 34, yv(0.8));
        g.lineTo(uc * W + 34, yv(0.8));
        g.lineTo(uc * W + 30, yv(0.42));
        g.lineTo(uc * W, yv(0.32));
        g.lineTo(uc * W - 30, yv(0.42));
        g.closePath();
        g.stroke();
      }
      g.setLineDash([]);
      // botão
      g.fillStyle = '#c9a24a';
      g.beginPath();
      g.arc(0.5 * W, yv(0.92), 7, 0, TAU);
      g.fill();
    } else if (tipo === 'pijama') {
      g.fillStyle = cor2;
      for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 12, H);
    } else if (tipo === 'calca') {
      g.strokeStyle = shade(cor, -0.12);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0.5 * W, yv(0.86));
      g.lineTo(0.5 * W, yv(0.35));
      g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(0.5 * W + s * 0.09 * W, yv(0.9));
        g.lineTo(0.5 * W + s * 0.17 * W, yv(0.62));
        g.stroke();
      }
    } else if ((tipo === 'short' || tipo === 'bermuda' || tipo === 'legging') && cor2 !== cor) {
      g.fillStyle = cor2;
      for (const u of [0.25, 0.75]) g.fillRect(u * W - 6, 0, 12, H);
    }
    if (tipo === 'short' || tipo === 'bermuda') {
      // costura do gancho (frente e trás): separa as pernas — sem ela o short lia minissaia
      g.strokeStyle = shade(cor, -0.16);
      g.lineWidth = 3;
      for (const u of [0.5, 0.0, 1.0]) {
        g.beginPath();
        g.moveTo(u * W, yv(0.8));
        g.lineTo(u * W, H);
        g.stroke();
      }
    }
  });
}

// ------------------------------------------------------------------ montagem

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
// a barra cobre o topo do quadril (acompanha a curva dele por fora): com a barra na cintura, o cós
// aparecia mais largo que a camiseta e lia "fralda"
const BARRA: Record<string, number> = { camiseta: -0.12, camisa: -0.12, blusa: -0.1, moletom: -0.14, jaqueta: -0.13, blazer: -0.15, 'manga-longa': -0.12, pijama: -0.12, regata: -0.11, vestido: -0.01, top: 0.12 };

export type Corpo3D = {
  peito: THREE.Group; // escala na respiração
  bracoL: THREE.Object3D[];
};

/** tubo fechado seguindo a seção do tronco/pelve num y (gola, barra, cós, colar) */
export function anelSecao(K: Kit, pt: (th: number, o: THREE.Vector3) => void, raio: number, cor: string, n = 64, ol = true): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const o = new THREE.Vector3();
    pt((i / n) * TAU, o);
    pts.push(o);
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const m = K.mesh(new THREE.TubeGeometry(curve, n * 2, raio, 10, true), cor, { ol });
  return m;
}

export function montaCorpo(K: Kit, M: Medidas, L: Look, rig: Record<string, THREE.Object3D>, pele: string) {
  const cima = L.cima || 'camiseta';
  const baixo = L.baixo || 'calca';
  const cor = L.corCima || '#b07bff';
  const cor2 = L.corCima2 || (cima === 'camiseta' || cima === 'moletom' ? cor : shade(cor, -0.12));
  const corB = L.corBaixo || '#283272';
  const corB2 = shade(corB, 0.18);
  const manga = MANGA[cima] ?? 'curta';
  const vestido = cima === 'vestido';
  const OFF = 0.013;

  // ---------- tronco (pele) — dentro do grupo "peito", que respira
  const spine = rig.spine;
  const peito = grp(spine, 0, 0, 0, 'peito');
  rig.peito = peito;
  const yOf = linhasPorArco(M.yBot, M.yTop, (y, t, o) => M.tronco(y, t, 0, o));
  const gT = loft((v, u, o) => M.tronco(yOf(v), thU(u), 0, o), 44, 40, { baixo: true, cima: true });
  // pele coberta pela camisa: sem contorno (o contorno da pele vazaria na cintura, que é côncava)
  peito.add(K.mesh(gT, pele, { ol: false }));

  // ---------- camisa (casca)
  // abaixo da cintura a casca acompanha o maior entre o tronco e a pelve (a barra cai por cima do quadril)
  const pTmp = new THREE.Vector3(),
    pTmp2 = new THREE.Vector3();
  const secCamisa = (y: number, t: number, off: number, o: THREE.Vector3) => {
    if (y >= 0) {
      M.tronco(y, t, off, o);
      return;
    }
    M.tronco(0, t, 0, pTmp);
    M.pelve(y + M.waistY, t, 0, pTmp2);
    const r1 = Math.hypot(pTmp.x, pTmp.z),
      r2 = Math.hypot(pTmp2.x, pTmp2.z);
    const q = r2 > r1 ? pTmp2 : pTmp;
    const rr = Math.max(r1, r2) || 1;
    o.set(q.x * (1 + (off + 0.004) / rr), y, q.z * (1 + (off + 0.004) / rr));
  };
  const hemY = BARRA[cima] ?? -0.06;
  // gola: altura onde a cúpula do ombro tem o raio do pescoço + folga
  const rGola = M.neckR + 0.022;
  const qG = Math.sqrt(Math.max(0, 1 - Math.pow(rGola / (M.shX + 0.004), 2)));
  const yGola = M.yS + qG * (M.yTop - M.yS) * 0.985;
  const yC = linhasPorArco(hemY, yGola, (y, t, o) => secCamisa(y, t, 0, o));
  const texC = texCima(cima, cor, cor2, pele);
  const camisa = K.mesh(
    loft((v, u, o) => secCamisa(yC(v), thU(u), OFF, o), 40, 48),
    '#ffffff',
    { map: texC, side: THREE.DoubleSide, corBase: cor },
  );
  peito.add(camisa);
  // barra e gola
  const corBarra = cima === 'moletom' || cima === 'jaqueta' ? shade(cor, -0.06) : shade(cor, -0.03);
  peito.add(anelSecao(K, (t, o) => secCamisa(hemY + 0.004, t, OFF + 0.002, o), 0.011, corBarra));
  const corGola = cima === 'camiseta' || cima === 'manga-longa' ? (cor2 !== cor ? cor2 : shade(cor, -0.08)) : cima === 'regata' || cima === 'vestido' || cima === 'blusa' || cima === 'top' ? (cor2 !== cor ? cor2 : shade(cor, -0.1)) : shade(cor, -0.1);
  // decote pintado (regata, vestido, blusa, top) já tem o viés na textura: sem anel na gola
  if (!['regata', 'vestido', 'blusa', 'top'].includes(cima)) peito.add(anelSecao(K, (t, o) => M.tronco(yGola - 0.004, t, OFF + 0.004, o), cima === 'moletom' ? 0.017 : 0.013, corGola));
  if (cima === 'moletom') {
    // capuz CAÍDO nas costas: um volume achatado atrás dos ombros (de frente ele só aparece como volume
    // atrás do pescoço); na frente, gola baixa e os cordões. O anel grosso em volta do pescoço lia boia.
    const pB = new THREE.Vector3();
    M.tronco(M.yS - 0.02, Math.PI, OFF, pB);
    const capuz = K.mesh(new THREE.SphereGeometry(1, 28, 18), '#ffffff', {
      map: canvasTex(256, 128, (g, W, H) => {
        g.fillStyle = shade(cor, -0.03);
        g.fillRect(0, 0, W, H);
        // a borda do capuz (forro) aparecendo em cima
        g.fillStyle = shade(cor, -0.12);
        g.fillRect(0, 0, W, H * 0.16);
        linhaPontilhada(g, 0, H * 0.22, W, H * 0.22, costura(cor), 2, 6);
      }),
      corBase: cor,
    });
    capuz.scale.set(M.shX * 0.78, 0.13, 0.07);
    capuz.position.set(0, M.yS - 0.06, pB.z - 0.035);
    capuz.rotation.x = -0.35;
    peito.add(capuz);
    // a "dobra" do capuz que encosta na nuca (liga o capuz à gola por trás)
    const dobra = K.mesh(new THREE.SphereGeometry(1, 24, 14), shade(cor, -0.06));
    dobra.scale.set(M.neckR * 1.9, 0.055, 0.06);
    dobra.position.set(0, yGola - 0.025, pB.z * 0.55);
    peito.add(dobra);
    for (const s of [-1, 1]) {
      const pF = new THREE.Vector3();
      M.tronco(yGola - 0.02, s * 0.3, OFF + 0.012, pF);
      const c = K.capsula(0.009, 0.09, '#f4f5ff', { ol: false });
      c.position.set(pF.x, pF.y - 0.06, pF.z + 0.01);
      c.rotation.x = 0.14;
      peito.add(c);
      const ponta = K.esfera(0.013, 0.018, 0.013, shade(cor, 0.25), { ol: false });
      ponta.position.set(pF.x, pF.y - 0.115, pF.z + 0.016);
      peito.add(ponta);
    }
  }
  if (cima === 'jaqueta' || cima === 'blazer' || cima === 'camisa') {
    // gola virada (duas abas)
    for (const s of [-1, 1]) {
      const p0 = new THREE.Vector3();
      M.tronco(yGola - 0.025, s * 0.55, OFF + 0.016, p0);
      const aba = K.caixa(0.085, 0.06, 0.016, 0.008, cima === 'blazer' ? shade(cor, -0.06) : shade(cor, -0.04));
      aba.position.copy(p0);
      aba.rotation.set(-0.5, s * 0.55, s * 0.62);
      peito.add(aba);
    }
  }

  // ---------- pelve (embaixo) + calça
  const hips = rig.hips;
  const yP = linhasPorArco(M.pBot, M.pTop, (y, t, o) => M.pelve(y, t, 0, o));
  const corPelve = vestido ? corB : baixo === 'saia' ? corB : corB;
  const texP = texPelve(baixo, corB, corB2);
  const pelve = K.mesh(loft((v, u, o) => M.pelve(yP(v), thU(u), 0.006, o), 30, 40, { baixo: true }), vestido ? corPelve : '#ffffff', { map: vestido ? null : texP, corBase: corB });
  // nomeada: no corpo de vidro a ponte pode afinar/esconder a peça da virilha (lia como "U"/fralda)
  pelve.name = 'pelve';
  hips.add(pelve);
  // cós
  // (o cós fica por baixo da barra da camisa: não precisa de anel)

  // saia / vestido: sino que abre a partir da cintura
  if (vestido || baixo === 'saia') {
    const corS = vestido ? cor : corB;
    const yTopS = vestido ? M.waistY + 0.02 : M.waistY + 0.045;
    const yHemS = -0.2;
    const sec = (y: number, t: number, o: THREE.Vector3) => {
      const yy = Math.max(y, -0.06);
      M.pelve(yy, t, 0.016, o);
      const fl = Math.max(0, -0.06 - y) * 0.42 + Math.max(0, yTopS - 0.02 - y) * 0.08;
      const rr = Math.hypot(o.x, o.z) || 1;
      o.set(o.x * (1 + fl / rr), y, o.z * (1 + fl / rr));
    };
    const saia = K.mesh(
      loft((v, u, o) => sec(lerp(yHemS, yTopS, v), thU(u), o), 22, 48),
      '#ffffff',
      {
        map: canvasTex(512, 256, (g, W, H) => {
          g.fillStyle = corS;
          g.fillRect(0, 0, W, H);
          g.fillStyle = shade(corS, -0.05);
          for (let x = 0; x < W; x += W / 12) g.fillRect(x, H * 0.2, 3, H);
          linhaPontilhada(g, 0, H - 18, W, H - 18, costura(corS), 2, 6);
          if (!vestido) {
            g.fillStyle = shade(corS, -0.08);
            g.fillRect(0, 0, W, 20);
          }
        }),
        side: THREE.DoubleSide,
      },
    );
    hips.add(saia);
    hips.add(anelSecao(K, (t, o) => sec(yHemS + 0.004, t, o), 0.011, shade(corS, -0.07)));
  }

  // ---------- braços
  const texM = texManga(cima, cor, cor2, manga === 'longa');
  for (const s of [1, -1]) {
    const Lr = s > 0 ? 'L' : 'R';
    const sh = rig['sh' + Lr];
    const el = rig['el' + Lr];
    sh.add(K.mesh(torno(M.pBraco, 24, 36), pele, { ol: manga !== 'longa' }));
    el.add(K.mesh(torno(M.pAnte, 24, 30), pele, { ol: manga !== 'longa' }));
    if (manga !== 'nenhuma') {
      const corte = manga === 'curta' ? 0.42 : 1.1;
      // manga justa sobre o deltoide (folga menor e boca quase reta: sem manga bufante)
      const pm = cascaPerfil(M.pBraco, OFF * 0.75, -M.LU * corte, manga === 'curta' ? 0.005 : 0);
      const mg = K.mesh(torno(pm, 24, 30, 0.25 * s), '#ffffff', { map: texM, side: THREE.DoubleSide, corBase: cor });
      sh.add(mg);
      if (manga === 'curta') {
        const yb = -M.LU * corte;
        const rb = raioEm(M.pBraco, yb) + OFF * 0.75 + 0.005;
        const anel = K.toro(rb, 0.01, shade(cor, -0.06));
        anel.rotation.x = Math.PI / 2;
        anel.position.y = yb + 0.004;
        sh.add(anel);
      } else {
        const yPunho = -M.LF + 0.035;
        const pa = cascaPerfil(M.pAnte, OFF, yPunho, 0.004);
        el.add(K.mesh(torno(pa, 24, 26, 0.25 * s), '#ffffff', { map: texM, side: THREE.DoubleSide, corBase: cor }));
        // punho canelado
        const rp = raioEm(M.pAnte, yPunho) + OFF + 0.006;
        const punho = K.mesh(
          torno(
            [
              { y: yPunho + 0.035, r: rp - 0.004 },
              { y: yPunho + 0.03, r: rp + 0.002 },
              { y: yPunho - 0.012, r: rp + 0.002 },
              { y: yPunho - 0.018, r: rp - 0.006 },
            ],
            24,
            8,
          ),
          '#ffffff',
          { map: canvasTex(128, 32, (g, W, H) => canelado(g, 0, H, W, cima === 'moletom' ? shade(cor, -0.05) : shade(cor, -0.08), 6)), side: THREE.DoubleSide },
        );
        el.add(punho);
      }
    }
  }

  // ---------- pernas
  const texL = texCalca(baixo, corB, corB2);
  const calcaLonga = ['jeans', 'calca', 'legging', 'pijama'].includes(baixo);
  const offL = baixo === 'legging' ? 0.006 : OFF;
  for (const s of [1, -1]) {
    const Lr = s > 0 ? 'L' : 'R';
    const hp = rig['hip' + Lr];
    const kn = rig['kn' + Lr];
    hp.add(K.mesh(torno(M.pCoxa, 26, 36), pele, { ol: vestido || baixo === 'saia' || !calcaLonga }));
    // prótese abaixo do joelho (frente corpo-tipos): sem canela de pele; com calça comprida a calça
    // cobre (fica só o tênis), com short/bermuda/saia a prótese aparece
    const pr = L.protese ?? 'nada';
    const ladoPr = pr !== 'nada' && pr.endsWith(s > 0 ? '-e' : '-d');
    const cobre = calcaLonga && !vestido && baixo !== 'saia';
    if (!ladoPr) kn.add(K.mesh(torno(M.pCanela, 26, 36), pele, { ol: !calcaLonga || vestido || baixo === 'saia' }));
    // encaixe na cor da pessoa (corChapeu = a cor do elenco), senão um tom da roupa de cima
    else if (!cobre) montaProtese(K, M, kn, pr.startsWith('lamina') ? 'lamina' : 'haste', L.corChapeu ?? shade(L.corCima || '#7b5cff', -0.05));
    if (vestido || baixo === 'saia') continue;
    if (calcaLonga) {
      // casca da calça LISA: envelope do perfil (o músculo não marca calombo através do tecido)
      hp.add(K.mesh(torno(envelope(cascaPerfil(M.pCoxa, offL, -M.LT - 1, 0)), 26, 34, 0.25 * s), '#ffffff', { map: texL, corBase: corB }));
      const yB = -M.LS + (baixo === 'jeans' ? 0.035 : 0.025);
      const pc = cascaPerfil(M.pCanela, offL, yB, baixo === 'legging' ? 0 : 0.01);
      kn.add(K.mesh(torno(baixo === 'legging' ? pc : envelope(pc), 26, 30, 0.25 * s), '#ffffff', { map: texL, side: THREE.DoubleSide, corBase: corB }));
      if (baixo === 'jeans') {
        // barra dobrada
        const rb = raioEm(M.pCanela, yB) + offL + 0.014;
        const barra = K.mesh(
          torno(
            [
              { y: yB + 0.045, r: rb - 0.004 },
              { y: yB + 0.04, r: rb + 0.004 },
              { y: yB + 0.002, r: rb + 0.004 },
              { y: yB - 0.004, r: rb - 0.006 },
            ],
            26,
            8,
          ),
          shade(corB, 0.12),
          { side: THREE.DoubleSide },
        );
        kn.add(barra);
      } else if (baixo !== 'legging') {
        const anel = K.toro(raioEm(M.pCanela, yB) + offL + 0.01, 0.009, shade(corB, -0.06));
        anel.rotation.x = Math.PI / 2;
        anel.position.y = yB;
        kn.add(anel);
      }
    } else {
      // bermuda / short
      // barra JUSTA à coxa (aberta ela fazia o short ler minissaia)
      const corte = baixo === 'bermuda' ? 0.8 : 0.42;
      const yB = -M.LT * corte;
      const pc = cascaPerfil(M.pCoxa, OFF, yB, 0.004);
      hp.add(K.mesh(torno(envelope(pc), 26, 30, 0.25 * s), '#ffffff', { map: texL, side: THREE.DoubleSide, corBase: corB }));
      const anel = K.toro(raioEm(M.pCoxa, yB) + OFF + 0.005, 0.01, shade(corB, -0.07));
      anel.rotation.x = Math.PI / 2;
      anel.position.y = yB + 0.004;
      hp.add(anel);
    }
  }
  return { peito, camisa };
}

/**
 * Envelope de uma casca de calça: do tornozelo pra cima o raio nunca diminui (a calça cai reta por
 * cima da panturrilha e da coxa — o músculo marca a silhueta, não calombos através do tecido). As
 * tampas (pontos com r = 0 nas pontas) ficam como estão.
 */
export function envelope(p: Perfil): Perfil {
  const out = p.map((q) => ({ ...q }));
  // perfil vai de cima (y maior) pra baixo; o corpo é do 1º ao último ponto com r > 0
  let i0 = 0;
  while (i0 < out.length && out[i0].r === 0) i0++;
  // acha o ponto de raio máximo da metade de cima (fim da tampa de cima)
  let iMax = i0;
  for (let i = i0; i < Math.min(out.length, i0 + 10); i++) if (out[i].r >= out[iMax].r) iMax = i;
  let acc = 0;
  for (let i = out.length - 1; i > iMax; i--) {
    if (out[i].r === 0) continue;
    acc = Math.max(acc, out[i].r);
    out[i].r = acc;
  }
  return out;
}

/** raio do perfil num y (interpolado) */
export function raioEm(p: Perfil, y: number): number {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i];
    if ((a.y >= y && b.y <= y) || (a.y <= y && b.y >= y)) {
      const t = (y - a.y) / (b.y - a.y || 1);
      return lerp(a.r, b.r, t);
    }
  }
  return p[Math.floor(p.length / 2)].r;
}

/**
 * Casca de um perfil de membro: mesmo perfil com folga, cortado em `yCorte` (aberto embaixo, com a boca
 * um pouco mais larga — `abre`). yCorte abaixo do fim = casca fechada inteira.
 */
export function cascaPerfil(p: Perfil, off: number, yCorte: number, abre: number): Perfil {
  const out: Perfil = [];
  const yMin = p[p.length - 1].y;
  if (yCorte <= yMin) return p.map((q, i) => ({ y: q.y + (i === 0 ? off : i === p.length - 1 ? -off : 0), r: q.r === 0 ? 0 : q.r + off }));
  for (let i = 0; i < p.length; i++) {
    const q = p[i];
    if (q.y < yCorte) break;
    out.push({ y: q.y + (i === 0 ? off : 0), r: q.r === 0 ? 0 : q.r + off });
  }
  const r = raioEm(p, yCorte) + off;
  const y0 = out[out.length - 1].y;
  const n = 4;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const y = lerp(y0, yCorte, t);
    out.push({ y, r: lerp(raioEm(p, y) + off, r + abre, smooth(0, 1, t)) });
  }
  return out;
}

export { clamp, at, mix, perfilMembro };
