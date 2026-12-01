// ROSTO v2 (frente "cabeça redonda · polido"): o mesmo layout do v1 (os marcadores — boca, olhos —
// não mudam de lugar), desenho refeito pra ler de 72 px a 1080:
//  - olho: branco com sombra da pálpebra em cima, íris com ARO escuro e degradê, pupila, brilho grande
//    do lado da LUZ (direita da imagem nos dois olhos) + um brilho pequeno do lado oposto;
//  - pálpebra de cima em LUA (cheia no meio, afinando pras pontas) com uma pontinha pra fora;
//  - sobrancelha em PINCEL (grossa por dentro, fina por fora, pontas redondas);
//  - boca desenhada (sorriso em lua, não um traço de espessura constante);
//  - bochecha com cor por tom de pele (na pele escura o rosado claro sumia ou virava mancha cinza).
import * as THREE from 'three';
import { TAU, clamp, luma, mix, shade } from './kit';

export type PintaV2 = { pele: string; olhos: string; corCabelo: string; barba?: string };
export type Janela = { TW: number; TH: number; PX: number; cx: (yaw: number) => number; cy: (pitch: number) => number };
export type Layout = { OLHO_YAW: number; OLHO_PITCH: number; BOCA_PITCH: number; SOBR_PITCH: number };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function tintasV2(P: PintaV2) {
  const lp = luma(P.pele);
  const escura = lp < 0.42,
    media = lp < 0.6;
  const boca = escura ? '#ff9fb2' : media ? '#6a1a36' : '#8e2a4a';
  const bocaInt = escura ? '#3a0a1a' : '#5a1530';
  const labio = escura ? '#ffb8c6' : media ? '#c45a74' : '#e0788e';
  const lc = luma(P.corCabelo);
  let sobr = lc > 0.6 ? shade(P.corCabelo, -0.34) : shade(P.corCabelo, -0.06);
  if (escura) sobr = '#140a10';
  else if (Math.abs(luma(sobr) - lp) < 0.25) sobr = shade(sobr, -0.2);
  // bochecha: na pele escura um rosa-coral mais denso (o rosa claro virava mancha acinzentada)
  const blush = escura ? 'rgba(236,84,104,A)' : media ? 'rgba(244,96,112,A)' : 'rgba(255,112,138,A)';
  const blushK = escura ? 1.25 : 1;
  return { boca, bocaInt, labio, sobr, escura, blush, blushK };
}

/** traço em PINCEL: polígono ao longo de uma quadrática, meia-largura de w0 (início) a w1 (fim), pontas redondas */
function pincel(g: CanvasRenderingContext2D, x0: number, y0: number, xc: number, yc: number, x1: number, y1: number, w0: number, w1: number) {
  const N = 24;
  const pt = (t: number) => ({ x: (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * xc + t * t * x1, y: (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * yc + t * t * y1 });
  const tg = (t: number) => {
    const dx = 2 * (1 - t) * (xc - x0) + 2 * t * (x1 - xc),
      dy = 2 * (1 - t) * (yc - y0) + 2 * t * (y1 - yc);
    const l = Math.hypot(dx, dy) || 1;
    return { x: dx / l, y: dy / l };
  };
  const a: { x: number; y: number }[] = [],
    b: { x: number; y: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = pt(t),
      d = tg(t);
    // perfil: cheio até o meio, afina na ponta (curva suave)
    const w = lerp(w0, w1, Math.pow(t, 1.4));
    a.push({ x: p.x - d.y * w, y: p.y + d.x * w });
    b.push({ x: p.x + d.y * w, y: p.y - d.x * w });
  }
  g.beginPath();
  g.moveTo(a[0].x, a[0].y);
  for (const p of a) g.lineTo(p.x, p.y);
  for (let i = b.length - 1; i >= 0; i--) g.lineTo(b[i].x, b[i].y);
  g.closePath();
  g.fill();
  g.beginPath();
  g.arc(x0, y0, w0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(x1, y1, w1, 0, TAU);
  g.fill();
}

export function pintaRostoV2(P: PintaV2, expr: string, piscar: boolean, J: Janela, Lt: Layout): THREE.CanvasTexture {
  const { TW, TH, PX, cx, cy } = J;
  const { OLHO_YAW, OLHO_PITCH, BOCA_PITCH, SOBR_PITCH } = Lt;
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const g = c.getContext('2d')!;
  const tinta = '#24152a';
  const T = tintasV2(P);
  const mx = cx(0),
    my = cy(BOCA_PITCH);

  // ---- barba (igual ao v1: forma sólida, borda limpa; a boca fica sempre à mostra)
  const corBarba = P.barba === 'rala' ? mix(P.pele, P.corCabelo, 0.62) : P.corCabelo;
  if (P.barba === 'rala' || P.barba === 'cheia') {
    const cheia = P.barba === 'cheia';
    g.save();
    g.fillStyle = corBarba;
    g.beginPath();
    if (cheia) {
      g.moveTo(cx(-1.32), cy(0.0));
      g.quadraticCurveTo(cx(-1.12), cy(-0.3), cx(-0.7), cy(-0.44));
      g.quadraticCurveTo(cx(-0.36), cy(-0.5), cx(-0.16), cy(-0.38));
      g.quadraticCurveTo(cx(0), cy(-0.35), cx(0.16), cy(-0.38));
      g.quadraticCurveTo(cx(0.36), cy(-0.5), cx(0.7), cy(-0.44));
      g.quadraticCurveTo(cx(1.12), cy(-0.3), cx(1.32), cy(0.0));
    } else {
      g.moveTo(cx(-1.3), cy(0.0));
      g.quadraticCurveTo(cx(-1.18), cy(-0.3), cx(-0.82), cy(-0.5));
      g.quadraticCurveTo(cx(-0.4), cy(-0.6), cx(-0.14), cy(-0.58));
      g.quadraticCurveTo(cx(0), cy(-0.6), cx(0.14), cy(-0.58));
      g.quadraticCurveTo(cx(0.4), cy(-0.6), cx(0.82), cy(-0.5));
      g.quadraticCurveTo(cx(1.18), cy(-0.3), cx(1.3), cy(0.0));
    }
    g.lineTo(cx(1.3), TH);
    g.lineTo(cx(-1.3), TH);
    g.closePath();
    g.fill();
    g.restore();
  }

  // ---- bochechas: oval macio + um pontinho de brilho (vinil) em cima
  const blush = (expr === 'feliz' ? 0.52 : expr === 'cansado' ? 0.18 : 0.36) * T.blushK;
  if (P.barba !== 'cheia')
    for (const s of [-1, 1]) {
      const x = cx(s * 0.64),
        y = cy(-0.29);
      const r = g.createRadialGradient(x, y, 0, x, y, 0.15 * PX);
      r.addColorStop(0, T.blush.replace('A', String(clamp(blush, 0, 1))));
      r.addColorStop(0.55, T.blush.replace('A', String(clamp(blush * 0.7, 0, 1))));
      r.addColorStop(1, T.blush.replace('A', '0'));
      g.fillStyle = r;
      g.beginPath();
      g.ellipse(x, y, 0.16 * PX, 0.11 * PX, 0, 0, TAU);
      g.fill();
    }

  // ---- olhos
  const ew = 0.172 * PX,
    eh = 0.212 * PX;
  const ey = cy(OLHO_PITCH);
  const LID: Record<string, number> = { cansado: 0.48, focado: 0.24, determinado: 0.1, serio: 0.12 };
  for (const s of [-1, 1]) {
    const ex = cx(s * OLHO_YAW);
    if (expr === 'feliz' || piscar) {
      // arco fechado em PINCEL (grosso no meio): feliz = ∩ sorrindo; piscar = ∪ relaxado
      g.fillStyle = tinta;
      const wv = 0.024 * PX;
      if (expr === 'feliz' && !piscar) {
        const yb = ey + eh * 0.22;
        pincel(g, ex - ew * 0.86, yb + eh * 0.12, ex, yb - eh * 0.62, ex + ew * 0.86, yb + eh * 0.12, wv * 0.55, wv * 0.55);
        // reforço no meio (o pincel afina numa ponta só)
        g.beginPath();
        g.ellipse(ex, yb - eh * 0.25, ew * 0.28, wv * 0.9, 0, 0, TAU);
        g.fill();
      } else {
        const yb = ey + eh * 0.05;
        pincel(g, ex - ew * 0.88, yb - eh * 0.1, ex, yb + eh * 0.5, ex + ew * 0.88, yb - eh * 0.1, wv * 0.5, wv * 0.5);
        g.beginPath();
        g.ellipse(ex, yb + eh * 0.2, ew * 0.3, wv * 0.85, 0, 0, TAU);
        g.fill();
      }
      continue;
    }
    const k = expr === 'surpreso' ? 1.1 : 1;
    const w = ew * k,
      h = eh * k;
    const lid = LID[expr] ?? 0;
    g.save();
    g.beginPath();
    g.ellipse(ex, ey, w, h, 0, 0, TAU);
    g.clip();
    // branco, com a sombra da pálpebra em cima (dá profundidade ao olho)
    const sg = g.createLinearGradient(0, ey - h, 0, ey + h);
    sg.addColorStop(0, '#e4ddf2');
    sg.addColorStop(0.24, '#ffffff');
    sg.addColorStop(1, '#ffffff');
    g.fillStyle = sg;
    g.fillRect(ex - w, ey - h, 2 * w, 2 * h);
    // íris: aro escuro + degradê (escuro em cima, claro embaixo) + lua clara embaixo
    const ix = ex - s * w * 0.05,
      iy = ey + h * 0.1,
      iw = w * (expr === 'surpreso' ? 0.56 : 0.76),
      ih = h * (expr === 'surpreso' ? 0.6 : 0.8);
    g.fillStyle = shade(P.olhos, -0.16);
    g.beginPath();
    g.ellipse(ix, iy, iw, ih, 0, 0, TAU);
    g.fill();
    const gr = g.createLinearGradient(0, iy - ih, 0, iy + ih);
    gr.addColorStop(0, shade(P.olhos, -0.08));
    gr.addColorStop(0.6, shade(P.olhos, 0.08));
    gr.addColorStop(1, shade(P.olhos, 0.26, 0.08));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(ix, iy, iw * 0.86, ih * 0.88, 0, 0, TAU);
    g.fill();
    // pupila
    g.fillStyle = '#120a14';
    g.beginPath();
    g.ellipse(ix, iy + ih * 0.03, iw * 0.46, ih * 0.5, 0, 0, TAU);
    g.fill();
    // brilhos: o grande do lado da luz (direita da imagem nos DOIS olhos), o pequeno do outro
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix + iw * 0.3, iy - ih * 0.36, iw * 0.34, ih * 0.29, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(ix - iw * 0.36, iy + ih * 0.38, iw * 0.13, ih * 0.11, 0, 0, TAU);
    g.fill();
    // pálpebra baixa (cansado/focado/sério): cobre o topo, RETA — nunca inclinada pra dentro
    if (lid > 0) {
      g.fillStyle = P.pele;
      g.beginPath();
      const yl = ey - h + 2 * h * lid;
      g.moveTo(ex - w - 4, ey - h - 4);
      g.lineTo(ex + w + 4, ey - h - 4);
      g.lineTo(ex + w + 4, yl - 4);
      g.quadraticCurveTo(ex, yl + (expr === 'cansado' ? 12 : 4), ex - w - 4, yl - 4);
      g.closePath();
      g.fill();
    }
    g.restore();
    // cílio de baixo: um risquinho só, do lado de fora
    g.strokeStyle = 'rgba(36,21,42,0.5)';
    g.lineCap = 'round';
    g.lineWidth = 0.012 * PX;
    g.beginPath();
    g.ellipse(ex, ey, w * 0.98, h * 0.98, 0, s > 0 ? Math.PI * 0.08 : Math.PI * 0.62, s > 0 ? Math.PI * 0.38 : Math.PI * 0.92);
    g.stroke();
    // pálpebra de cima em LUA: cheia no alto do olho, afinando pras pontas, com a pontinha pra fora
    g.fillStyle = tinta;
    if (lid > 0) {
      const yl = ey - h + 2 * h * lid;
      pincel(g, ex - s * w * 0.98, yl + 1, ex, yl + (expr === 'cansado' ? 14 : 6), ex + s * w * 1.02, yl - 2, 0.016 * PX, 0.02 * PX);
    } else {
      const N = 28;
      g.beginPath();
      // borda de dentro = o próprio contorno do olho (de 190° a 350°); de fora = o mesmo arco mais alto e largo
      for (let i = 0; i <= N; i++) {
        const a = Math.PI * (1.04 + 0.92 * (i / N));
        g.lineTo(ex + Math.cos(a) * w, ey + Math.sin(a) * h);
      }
      for (let i = N; i >= 0; i--) {
        const t = i / N;
        const a = Math.PI * (1.04 + 0.92 * t);
        // espessura: fina na ponta de dentro, cheia no alto, um pouco cheia na ponta de fora
        const lado = s > 0 ? t : 1 - t; // 0 = dentro, 1 = fora
        const th = (0.01 + 0.022 * Math.sin(Math.PI * Math.min(1, lado * 0.85 + 0.12))) * PX;
        g.lineTo(ex + Math.cos(a) * (w + th * 0.55), ey + Math.sin(a) * (h + th));
      }
      g.closePath();
      g.fill();
    }
    // a pontinha (cílio) pra fora, em pincel
    const yt = ey - h * (lid > 0 ? 0.28 : 0.42);
    const xt = ex + s * w * 0.9;
    pincel(g, xt, yt, xt + s * 0.035 * PX, yt - 0.03 * PX, xt + s * 0.07 * PX, yt - 0.035 * PX, 0.014 * PX, 0.005 * PX);
    if (expr === 'cansado') {
      g.strokeStyle = 'rgba(110,70,120,0.4)';
      g.lineWidth = 0.014 * PX;
      g.beginPath();
      g.arc(ex, ey + h * 0.62, w * 0.7, Math.PI * 0.22, Math.PI * 0.78);
      g.stroke();
    }
  }

  // ---- sobrancelhas em PINCEL (grossa por dentro, fina por fora); RETAS em sério/determinado
  g.fillStyle = T.sobr;
  for (const s of [-1, 1]) {
    const bx = cx(s * (OLHO_YAW + 0.02));
    let by = cy(SOBR_PITCH),
      inc = 0,
      arco = 0.03;
    if (expr === 'surpreso') {
      by = cy(SOBR_PITCH + 0.11);
      arco = 0.055;
    } else if (expr === 'serio') {
      by = cy(SOBR_PITCH - 0.06);
      arco = 0.004;
    } else if (expr === 'focado' || expr === 'determinado') {
      by = cy(SOBR_PITCH - (expr === 'focado' ? 0.05 : 0.03));
      arco = 0.008;
      inc = 0.008;
    } else if (expr === 'cansado') {
      inc = -0.05;
      by = cy(SOBR_PITCH - 0.03);
      arco = 0.012;
    } else if (expr === 'feliz') {
      by = cy(SOBR_PITCH + 0.03);
      arco = 0.04;
    }
    const half = 0.105 * PX;
    const xi = bx - s * half,
      xo = bx + s * half;
    const yi = by + inc * PX,
      yo = by - inc * PX * 0.5 + 0.012 * PX;
    pincel(g, xi, yi, bx, (yi + yo) / 2 - arco * PX * 2, xo, yo, 0.034 * PX, 0.016 * PX);
  }

  // ---- bigode
  if (P.barba === 'bigode' || P.barba === 'cheia') {
    let cb = P.barba === 'cheia' ? shade(P.corCabelo, 0.03) : P.corCabelo;
    if (Math.abs(luma(cb) - luma(P.pele)) < 0.2) cb = shade(cb, -0.28);
    g.fillStyle = cb;
    const yb = cy(BOCA_PITCH + 0.075);
    g.beginPath();
    g.moveTo(mx, yb - 0.022 * PX);
    g.quadraticCurveTo(mx + 0.09 * PX, yb - 0.045 * PX, mx + 0.15 * PX, yb + 0.03 * PX);
    g.quadraticCurveTo(mx + 0.08 * PX, yb + 0.02 * PX, mx, yb + 0.018 * PX);
    g.quadraticCurveTo(mx - 0.08 * PX, yb + 0.02 * PX, mx - 0.15 * PX, yb + 0.03 * PX);
    g.quadraticCurveTo(mx - 0.09 * PX, yb - 0.045 * PX, mx, yb - 0.022 * PX);
    g.fill();
  }

  // ---- boca
  if (P.barba === 'cheia') {
    g.fillStyle = shade(P.pele, 0.06);
    g.beginPath();
    g.ellipse(mx, my + 0.015 * PX, 0.13 * PX, 0.065 * PX, 0, 0, TAU);
    g.fill();
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const aberta = (desenha: () => void, dentes: boolean, lingua: boolean, w: number, h: number) => {
    g.fillStyle = T.bocaInt;
    desenha();
    g.fill();
    g.save();
    desenha();
    g.clip();
    if (lingua) {
      g.fillStyle = '#ff7f98';
      g.beginPath();
      g.ellipse(mx, my + h * 1.0, w * 0.6, h * 0.5, 0, 0, TAU);
      g.fill();
    }
    if (dentes) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(mx, my - h * 0.32, w * 0.92, h * 0.26, 0, 0, TAU);
      g.fill();
    }
    g.restore();
    g.strokeStyle = T.labio;
    g.lineWidth = 0.013 * PX;
    desenha();
    g.stroke();
  };
  if (expr === 'feliz') {
    const w = 0.15 * PX,
      h = 0.125 * PX;
    aberta(
      () => {
        g.beginPath();
        g.moveTo(mx - w, my - h * 0.25);
        g.quadraticCurveTo(mx, my - h * 0.42, mx + w, my - h * 0.25);
        g.bezierCurveTo(mx + w * 0.92, my + h * 0.7, mx + w * 0.4, my + h * 1.08, mx, my + h * 1.08);
        g.bezierCurveTo(mx - w * 0.4, my + h * 1.08, mx - w * 0.92, my + h * 0.7, mx - w, my - h * 0.25);
        g.closePath();
      },
      true,
      true,
      w,
      h,
    );
  } else if (expr === 'surpreso') {
    const w = 0.062 * PX,
      h = 0.082 * PX;
    aberta(
      () => {
        g.beginPath();
        g.ellipse(mx, my + 0.02 * PX, w, h, 0, 0, TAU);
      },
      false,
      false,
      w,
      h,
    );
  } else if (expr === 'ok') {
    // sorriso em LUA: borda de cima rasa, de baixo funda; cantos finos e redondos
    const w = 0.14 * PX;
    const yTop = my - 0.014 * PX;
    g.fillStyle = T.boca;
    g.beginPath();
    g.moveTo(mx - w, yTop - 0.006 * PX);
    g.quadraticCurveTo(mx, yTop + 0.045 * PX, mx + w, yTop - 0.006 * PX);
    g.quadraticCurveTo(mx, yTop + 0.145 * PX, mx - w, yTop - 0.006 * PX);
    g.closePath();
    g.fill();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(mx + s * w * 0.99, yTop - 0.004 * PX, 0.011 * PX, 0, TAU);
      g.fill();
    }
  } else {
    g.strokeStyle = T.boca;
    g.lineWidth = (T.escura ? 0.048 : 0.04) * PX;
    g.beginPath();
    if (expr === 'serio') {
      g.moveTo(mx - 0.095 * PX, my);
      g.lineTo(mx + 0.095 * PX, my);
    } else if (expr === 'focado' || expr === 'determinado') {
      const w = expr === 'focado' ? 0.07 : 0.085;
      g.moveTo(mx - w * PX, my - 0.01 * PX);
      g.quadraticCurveTo(mx, my + 0.024 * PX, mx + w * PX, my - 0.01 * PX);
    } else {
      // cansado
      g.moveTo(mx - 0.075 * PX, my + 0.01 * PX);
      g.quadraticCurveTo(mx - 0.03 * PX, my - 0.016 * PX, mx, my + 0.002 * PX);
      g.quadraticCurveTo(mx + 0.03 * PX, my + 0.018 * PX, mx + 0.075 * PX, my - 0.004 * PX);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
