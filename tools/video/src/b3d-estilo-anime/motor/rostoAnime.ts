// ROSTO ANIME (cel-shading) pintado no mesmo decalque do rosto de vinil (mapaRosto.ts), sem copiar
// personagem nenhum — só as convenções do gênero:
//  - olho GRANDE e alto, na metade de baixo do rosto; abertura em ovo, linha de cílio grossa em cima
//    (com "asa" pra fora quando `cilios`), traço fino embaixo, dobra da pálpebra;
//  - íris em gradiente (escura em cima, clara embaixo, meia-lua de luz no fundo), pupila, aro, e
//    DOIS brilhos (o grande do lado da luz, o pequeno do lado oposto) — o mesmo lado nos dois olhos;
//  - esclera com a sombra da pálpebra (faixa lilás clara embaixo do cílio);
//  - nariz mínimo (um traço do lado da sombra), boca pequena, sobrancelha fina e alta;
//  - bochecha em mancha suave + hachura de três riscos quando feliz;
//  - sombra da franja na testa (faixa translúcida com a borda em dentes, onde a franja termina).
// Lúdico: as proporções do olho são de brinquedo (grandes, redondas), nunca "realistas".
import * as THREE from 'three';
import { TAU, luma, mix, shade } from './kit';
import { PX, TH, TW, cx, cy } from './mapaRosto';

/** layout do rosto anime (rad, no elipsoide da cabeça) — o desenho e os marcadores usam os mesmos */
export const LAYOUT_ANIME = {
  olhoYaw: 0.47,
  olhoPitch: -0.12,
  narizPitch: -0.33,
  bocaPitch: -0.52,
  sobrPitch: 0.17,
};

export type PintaAnime = {
  pele: string;
  olhos: string;
  corCabelo: string;
  barba?: string;
  /** cílio marcado com "asa" (olho redondo) × olho amendoado de traço mais reto */
  cilios: boolean;
  /** pitch (rad) onde a franja termina na testa: a sombra dela vai até aqui (null = testa limpa) */
  franja: number | null;
};

const TINTA = '#2a1a2e';

function tintas(P: PintaAnime) {
  const lp = luma(P.pele);
  const escura = lp < 0.42;
  const boca = escura ? '#ff9db2' : lp < 0.6 ? '#6a1834' : '#a8324f';
  const bocaInt = escura ? '#3d0c1a' : '#6e1a34';
  // sobrancelha: cor do cabelo, mas sempre com contraste contra a pele
  const lc = luma(P.corCabelo);
  let sobr = lc > 0.6 ? shade(P.corCabelo, -0.38) : shade(P.corCabelo, -0.06);
  if (escura) sobr = '#140a10';
  else if (Math.abs(luma(sobr) - lp) < 0.25) sobr = shade(sobr, -0.22);
  // traço do nariz: a pele um pouco mais escura (pele escura: um pouco mais clara)
  const nariz = escura ? shade(P.pele, 0.14) : mix(P.pele, '#6a2c3a', 0.35);
  return { boca, bocaInt, sobr, nariz, escura };
}

/** abertura do olho (ovo): canto de dentro, arco alto em cima, fundo redondo */
function abertura(g: CanvasRenderingContext2D, ex: number, ey: number, w: number, h: number, s: number, cil: boolean) {
  const topo = cil ? 1.08 : 0.92;
  g.beginPath();
  g.moveTo(ex - s * w, ey + h * 0.12);
  g.bezierCurveTo(ex - s * w * 0.72, ey - h * topo, ex + s * w * 0.5, ey - h * (topo + 0.08), ex + s * w * 1.02, ey - h * 0.1);
  g.bezierCurveTo(ex + s * w * 0.78, ey + h * 0.95, ex - s * w * 0.55, ey + h * 1.02, ex - s * w, ey + h * 0.12);
  g.closePath();
}
/** só a linha de cima (o cílio) */
function linhaCima(g: CanvasRenderingContext2D, ex: number, ey: number, w: number, h: number, s: number, cil: boolean) {
  const topo = cil ? 1.08 : 0.92;
  g.beginPath();
  g.moveTo(ex - s * w * 0.98, ey + h * 0.1);
  g.bezierCurveTo(ex - s * w * 0.72, ey - h * topo, ex + s * w * 0.5, ey - h * (topo + 0.08), ex + s * w * 1.02, ey - h * 0.1);
}

export function pintaRostoAnime(P0: PintaAnime, expr: string, piscar: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const g = c.getContext('2d')!;
  let P = P0;
  const T = tintas(P);
  // íris de anime: olho muito escuro não mostra o gradiente — clareia e satura até ler a cor
  {
    // (HSL em sRGB: no linear, clarear um castanho escuro puxa pro rosa)
    const c = new THREE.Color(P.olhos);
    const h = { h: 0, s: 0, l: 0 };
    c.getHSL(h, THREE.SRGBColorSpace);
    c.setHSL(h.h, Math.min(0.75, Math.max(h.s, 0.5)), Math.max(h.l, 0.4), THREE.SRGBColorSpace);
    P = { ...P, olhos: '#' + c.getHexString() };
  }
  const A = LAYOUT_ANIME;
  const mx = cx(0),
    my = cy(A.bocaPitch);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // ---- sombra da franja na testa (translúcida: funciona em qualquer tom de pele)
  if (P.franja != null) {
    const yb = cy(P.franja);
    g.fillStyle = T.escura ? 'rgba(20,6,30,0.24)' : 'rgba(96,40,110,0.14)';
    g.beginPath();
    g.moveTo(cx(-1.45), 0);
    g.lineTo(cx(1.45), 0);
    g.lineTo(cx(1.45), yb - 0.1 * PX);
    // borda em dentes (as pontas das mechas)
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const u = 1 - i / n;
      const x = cx(-1.4 + 2.8 * u);
      const centro = 1 - Math.abs(u - 0.5) * 2; // a sombra desce mais no meio (franja mais longa)
      const y = yb + (i % 2 ? 0.035 : -0.03) * PX - (1 - centro) * 0.14 * PX;
      g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
  }

  // ---- bochechas: mancha suave (+ hachura quando feliz)
  const blush = expr === 'feliz' ? 0.42 : expr === 'surpreso' ? 0.32 : expr === 'cansado' ? 0.12 : 0.26;
  if (P.barba !== 'cheia')
    for (const s of [-1, 1]) {
      const x = cx(s * 0.7),
        y = cy(-0.36);
      const r = g.createRadialGradient(x, y, 0, x, y, 0.15 * PX);
      r.addColorStop(0, `rgba(255,100,135,${blush})`);
      r.addColorStop(1, 'rgba(255,100,135,0)');
      g.fillStyle = r;
      g.beginPath();
      g.ellipse(x, y, 0.16 * PX, 0.085 * PX, 0, 0, TAU);
      g.fill();
      if (expr === 'feliz' || expr === 'surpreso') {
        g.strokeStyle = T.escura ? 'rgba(255,150,175,0.75)' : 'rgba(225,70,110,0.55)';
        g.lineWidth = 0.011 * PX;
        for (let k = -1; k <= 1; k++) {
          const hx = x + k * 0.05 * PX;
          g.beginPath();
          g.moveTo(hx + 0.018 * PX, y - 0.03 * PX);
          g.lineTo(hx - 0.018 * PX, y + 0.03 * PX);
          g.stroke();
        }
      }
    }

  // ---- olhos
  const cil = P.cilios;
  const ew = 0.235 * PX,
    eh = (cil ? 0.29 : 0.25) * PX;
  const ey = cy(A.olhoPitch);
  const LID: Record<string, number> = { cansado: 0.46, focado: 0.26, determinado: 0.16, serio: 0.2 };
  for (const s of [-1, 1]) {
    const ex = cx(s * A.olhoYaw);
    if (expr === 'feliz' || piscar) {
      g.strokeStyle = TINTA;
      g.lineWidth = 0.042 * PX;
      g.beginPath();
      if (expr === 'feliz' && !piscar) {
        // olho fechado de alegria: arco pra cima, grosso, com a pontinha do cílio
        g.moveTo(ex - s * ew * 0.92, ey + eh * 0.32);
        g.quadraticCurveTo(ex, ey - eh * 0.72, ex + s * ew * 0.92, ey + eh * 0.26);
        g.stroke();
      } else {
        // piscar: arco pra baixo, relaxado
        g.moveTo(ex - s * ew * 0.92, ey + eh * 0.05);
        g.quadraticCurveTo(ex, ey + eh * 0.55, ex + s * ew * 0.95, ey - eh * 0.02);
        g.stroke();
      }
      if (cil) {
        g.lineWidth = 0.022 * PX;
        g.beginPath();
        const x0 = ex + s * ew * 0.9,
          y0 = ey + (expr === 'feliz' && !piscar ? eh * 0.22 : -eh * 0.02);
        g.moveTo(x0, y0);
        g.lineTo(x0 + s * 0.05 * PX, y0 - 0.035 * PX);
        g.stroke();
      }
      continue;
    }
    const k = expr === 'surpreso' ? 1.1 : 1;
    const w = ew * k,
      h = eh * k;
    const lid = LID[expr] ?? 0;
    g.save();
    abertura(g, ex, ey, w, h, s, cil);
    g.clip();
    // esclera + a sombra da pálpebra
    g.fillStyle = '#ffffff';
    g.fillRect(ex - w * 1.2, ey - h * 1.3, 2.4 * w, 2.6 * h);
    g.fillStyle = '#d8d2f2';
    g.beginPath();
    g.ellipse(ex, ey - h * 0.95, w * 1.3, h * 0.42, 0, 0, TAU);
    g.fill();
    // íris (alta), em gradiente
    const sur = expr === 'surpreso';
    const ix = ex + s * w * 0.04,
      iy = ey + h * (sur ? 0.08 : 0.16),
      iw = w * (sur ? 0.5 : 0.66),
      ih = h * (sur ? 0.62 : 0.9);
    const gr = g.createLinearGradient(0, iy - ih, 0, iy + ih);
    gr.addColorStop(0, shade(P.olhos, -0.22));
    gr.addColorStop(0.45, P.olhos);
    gr.addColorStop(1, shade(P.olhos, 0.3, 0.1));
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(ix, iy, iw, ih, 0, 0, TAU);
    g.fill();
    // meia-lua de luz no fundo da íris
    g.save();
    g.beginPath();
    g.ellipse(ix, iy, iw, ih, 0, 0, TAU);
    g.clip();
    g.fillStyle = shade(P.olhos, 0.42, 0.15);
    g.globalAlpha = 0.75;
    g.beginPath();
    g.ellipse(ix, iy + ih * 0.95, iw * 0.82, ih * 0.5, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    // a sombra da pálpebra também cai na íris
    g.fillStyle = 'rgba(20,8,30,0.35)';
    g.beginPath();
    g.ellipse(ix, iy - ih * 1.05, iw * 1.4, ih * 0.5, 0, 0, TAU);
    g.fill();
    g.restore();
    // aro da íris
    g.strokeStyle = shade(P.olhos, -0.3);
    g.lineWidth = 0.011 * PX;
    g.beginPath();
    g.ellipse(ix, iy, iw, ih, 0, 0, TAU);
    g.stroke();
    // pupila
    g.fillStyle = '#160c1c';
    g.beginPath();
    g.ellipse(ix, iy - ih * 0.04, iw * (sur ? 0.36 : 0.46), ih * (sur ? 0.36 : 0.5), 0, 0, TAU);
    g.fill();
    // dois brilhos: o grande do lado da luz (+X), o pequeno do outro lado, embaixo
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix + iw * 0.3, iy - ih * 0.38, iw * 0.34, ih * 0.25, -0.5, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(ix - iw * 0.36, iy + ih * 0.36, iw * 0.15, ih * 0.11, 0, 0, TAU);
    g.fill();
    // pálpebra baixa (cansado, sério...): a pele cobre o topo, borda RETA (nunca "bravo")
    if (lid > 0) {
      g.fillStyle = P.pele;
      const yl = ey - h + 2 * h * lid;
      g.beginPath();
      g.moveTo(ex - w * 1.3, ey - h * 1.4);
      g.lineTo(ex + w * 1.3, ey - h * 1.4);
      g.lineTo(ex + w * 1.3, yl);
      g.quadraticCurveTo(ex, yl + (expr === 'cansado' ? 0.03 * PX : 0.012 * PX), ex - w * 1.3, yl);
      g.closePath();
      g.fill();
    }
    g.restore();
    // traço de baixo: fino, só a metade de fora
    g.strokeStyle = 'rgba(42,26,46,0.75)';
    g.lineWidth = 0.011 * PX;
    g.beginPath();
    g.moveTo(ex + s * w * 0.85, ey + h * 0.45);
    g.quadraticCurveTo(ex + s * w * 0.3, ey + h * 1.0, ex - s * w * 0.25, ey + h * 0.98);
    g.stroke();
    // cílio de cima, grosso
    g.strokeStyle = TINTA;
    g.lineWidth = (cil ? 0.048 : 0.038) * PX;
    if (lid > 0) {
      const yl = ey - h + 2 * h * lid;
      g.beginPath();
      g.moveTo(ex - s * w * 0.98, yl + 0.01 * PX);
      g.quadraticCurveTo(ex, yl + (expr === 'cansado' ? 0.03 * PX : 0.012 * PX), ex + s * w * 1.02, yl - 0.004 * PX);
      g.stroke();
    } else {
      linhaCima(g, ex, ey, w, h, s, cil);
      g.stroke();
      // dobra da pálpebra (fina, acima do cílio, só no meio)
      g.strokeStyle = 'rgba(42,26,46,0.42)';
      g.lineWidth = 0.009 * PX;
      g.beginPath();
      g.moveTo(ex - s * w * 0.55, ey - h * (cil ? 1.12 : 0.98));
      g.quadraticCurveTo(ex + s * w * 0.1, ey - h * (cil ? 1.34 : 1.18), ex + s * w * 0.8, ey - h * (cil ? 0.98 : 0.86));
      g.stroke();
    }
    // asa do cílio (pra fora e pra cima) — só com cílio
    if (cil) {
      g.strokeStyle = TINTA;
      g.lineWidth = 0.026 * PX;
      const x0 = ex + s * w * 0.98,
        y0 = lid > 0 ? ey - h + 2 * h * lid : ey - h * 0.12;
      g.beginPath();
      g.moveTo(x0 - s * 0.01 * PX, y0 + 0.004 * PX);
      g.lineTo(x0 + s * 0.06 * PX, y0 - 0.04 * PX);
      g.stroke();
      g.lineWidth = 0.018 * PX;
      g.beginPath();
      g.moveTo(x0 - s * 0.03 * PX, y0 - 0.02 * PX);
      g.lineTo(x0 + s * 0.025 * PX, y0 - 0.07 * PX);
      g.stroke();
    }
    if (expr === 'cansado') {
      g.strokeStyle = 'rgba(110,70,120,0.35)';
      g.lineWidth = 0.012 * PX;
      g.beginPath();
      g.arc(ex, ey + h * 0.85, w * 0.6, Math.PI * 0.25, Math.PI * 0.75);
      g.stroke();
    }
  }

  // ---- sobrancelhas: finas e altas
  g.strokeStyle = T.sobr;
  g.lineWidth = (cil ? 0.026 : 0.036) * PX;
  for (const s of [-1, 1]) {
    const bx = cx(s * (A.olhoYaw + 0.03));
    let p = A.sobrPitch,
      inc = 0, // + = a ponta de dentro desce
      arco = 0.03;
    if (expr === 'surpreso') {
      p += 0.08;
      arco = 0.045;
    } else if (expr === 'feliz') {
      p += 0.03;
      arco = 0.04;
    } else if (expr === 'serio') {
      p -= 0.02;
      arco = 0.005;
    } else if (expr === 'focado' || expr === 'determinado') {
      p -= 0.03;
      arco = 0.008;
      inc = 0.012;
    } else if (expr === 'cansado') {
      p -= 0.01;
      inc = -0.04;
      arco = 0.012;
    }
    const by = cy(p);
    const half = 0.11 * PX;
    const xi = bx - s * half,
      xo = bx + s * half;
    const yi = by + inc * PX,
      yo = by + 0.012 * PX - inc * PX * 0.4;
    g.beginPath();
    g.moveTo(xi, yi);
    g.quadraticCurveTo(bx - s * 0.02 * PX, (yi + yo) / 2 - arco * PX, xo, yo);
    g.stroke();
  }

  // ---- nariz: um traço curto do lado da sombra (−X), e um pontinho de luz na ponta
  g.strokeStyle = T.nariz;
  g.lineWidth = 0.017 * PX;
  g.beginPath();
  g.moveTo(cx(-0.045), cy(A.narizPitch + 0.05));
  g.quadraticCurveTo(cx(-0.05), cy(A.narizPitch - 0.01), cx(-0.012), cy(A.narizPitch - 0.02));
  g.stroke();

  // ---- bigode / barba (traço anime: forma sólida simples, a boca por cima)
  if (P.barba === 'bigode' || P.barba === 'cheia' || P.barba === 'rala') {
    let cb = P.corCabelo;
    if (Math.abs(luma(cb) - luma(P.pele)) < 0.2) cb = shade(cb, -0.28);
    g.fillStyle = P.barba === 'rala' ? `${cb}66` : cb;
    if (P.barba !== 'bigode') {
      g.beginPath();
      g.moveTo(cx(-1.2), cy(-0.2));
      g.quadraticCurveTo(cx(-0.8), cy(-0.62), cx(0), cy(-0.78));
      g.quadraticCurveTo(cx(0.8), cy(-0.62), cx(1.2), cy(-0.2));
      g.lineTo(cx(1.2), TH);
      g.lineTo(cx(-1.2), TH);
      g.closePath();
      g.fill();
    }
    if (P.barba !== 'rala') {
      const yb = cy(A.bocaPitch + 0.07);
      g.beginPath();
      g.moveTo(mx, yb - 0.02 * PX);
      g.quadraticCurveTo(mx + 0.08 * PX, yb - 0.04 * PX, mx + 0.12 * PX, yb + 0.03 * PX);
      g.quadraticCurveTo(mx + 0.06 * PX, yb + 0.015 * PX, mx, yb + 0.015 * PX);
      g.quadraticCurveTo(mx - 0.06 * PX, yb + 0.015 * PX, mx - 0.12 * PX, yb + 0.03 * PX);
      g.quadraticCurveTo(mx - 0.08 * PX, yb - 0.04 * PX, mx, yb - 0.02 * PX);
      g.fill();
    }
    if (P.barba === 'cheia') {
      g.fillStyle = shade(P.pele, 0.04);
      g.beginPath();
      g.ellipse(mx, my + 0.012 * PX, 0.1 * PX, 0.05 * PX, 0, 0, TAU);
      g.fill();
    }
  }

  // ---- boca: pequena
  const aberta = (desenha: () => void, lingua: boolean, w: number, h: number) => {
    g.fillStyle = T.bocaInt;
    desenha();
    g.fill();
    if (lingua) {
      g.save();
      desenha();
      g.clip();
      g.fillStyle = '#ff7f98';
      g.beginPath();
      g.ellipse(mx, my + h * 1.0, w * 0.62, h * 0.5, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    g.strokeStyle = T.escura ? '#ffb3c2' : shade(T.bocaInt, 0.05);
    g.lineWidth = 0.012 * PX;
    desenha();
    g.stroke();
  };
  if (expr === 'feliz') {
    const w = 0.1 * PX,
      h = 0.1 * PX;
    aberta(
      () => {
        g.beginPath();
        g.moveTo(mx - w, my - h * 0.15);
        g.quadraticCurveTo(mx, my - h * 0.28, mx + w, my - h * 0.15);
        g.quadraticCurveTo(mx + w * 0.75, my + h * 0.95, mx, my + h * 0.95);
        g.quadraticCurveTo(mx - w * 0.75, my + h * 0.95, mx - w, my - h * 0.15);
        g.closePath();
      },
      true,
      w,
      h,
    );
  } else if (expr === 'surpreso') {
    const w = 0.042 * PX,
      h = 0.058 * PX;
    aberta(
      () => {
        g.beginPath();
        g.ellipse(mx, my + 0.02 * PX, w, h, 0, 0, TAU);
      },
      false,
      w,
      h,
    );
  } else {
    g.strokeStyle = T.boca;
    g.lineWidth = (T.escura ? 0.032 : 0.026) * PX;
    g.beginPath();
    if (expr === 'serio') {
      g.moveTo(mx - 0.05 * PX, my);
      g.lineTo(mx + 0.05 * PX, my);
    } else if (expr === 'focado' || expr === 'determinado') {
      g.moveTo(mx - 0.05 * PX, my - 0.004 * PX);
      g.quadraticCurveTo(mx, my + 0.014 * PX, mx + 0.05 * PX, my - 0.004 * PX);
    } else if (expr === 'cansado') {
      g.moveTo(mx - 0.05 * PX, my + 0.008 * PX);
      g.quadraticCurveTo(mx - 0.02 * PX, my - 0.012 * PX, mx, my + 0.002 * PX);
      g.quadraticCurveTo(mx + 0.02 * PX, my + 0.014 * PX, mx + 0.05 * PX, my - 0.002 * PX);
    } else {
      // ok: sorriso pequeno, com o "gancho" de canto (lê a 72 px)
      g.arc(mx, my - 0.07 * PX, 0.085 * PX, Math.PI * 0.27, Math.PI * 0.73);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** onde a franja de cada penteado anime termina na testa (pitch, rad) — a sombra dela vai até ali */
const FRANJA: Record<string, number | null> = { curto: 0.3, chanel: 0.24, longo: 0.28, rabo: 0.33, coque: 0.33, ondulado: 0.3, cachinhos: 0.5, cacheado: 0.45, black: 0.48, trancas: null, fade: null, raspado: null, calvo: null };
/** chapéu de aba joga sombra larga na testa */
const SOMBRA_CHAPEU: Record<string, number> = { bone: 0.25, chapeu: 0.24, gorro: 0.32 };
export function franjaAnime(cabelo: string, cabeca: string): number | null {
  if (SOMBRA_CHAPEU[cabeca] !== undefined) return SOMBRA_CHAPEU[cabeca];
  return FRANJA[cabelo] ?? null;
}
