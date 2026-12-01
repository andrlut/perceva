// Corpo paramétrico: medidas a partir de CorpoParams, seções do tronco e da pelve (calculadas, não
// um perfil fixo escalado), e os perfis de torno dos membros com lóbulos de músculo.
import * as THREE from 'three';
import type { CorpoParams } from './tipos';
import { TAU, clamp, curva, lerp, perfilMembro, smooth, type Perfil } from './kit';

/**
 * Pontos de partida; busto e quadril combinam com qualquer um (são ajustes por pessoa).
 * Rodada 3: os quatro se separam SÓ pela silhueta (folha-corpos, fileira preta): o esguio é fino de
 * tronco E de membro (~0,75× o médio), o médio tem um pouco de barriga, o largo é peso, o forte é "V".
 */
export const CORPOS: Record<'esguio' | 'medio' | 'largo' | 'forte', CorpoParams> = {
  esguio: { altura: 0.64, ombro: 0.1, peito: 0.04, busto: 0, cintura: 0, quadril: 0.15, barriga: 0, braco: 0, perna: 0.04, musculo: 0 },
  medio: { altura: 0.5, ombro: 0.5, peito: 0.55, busto: 0, cintura: 0.55, quadril: 0.5, barriga: 0.3, braco: 0.55, perna: 0.55, musculo: 0.1 },
  largo: { altura: 0.46, ombro: 0.72, peito: 0.82, busto: 0, cintura: 1, quadril: 0.9, barriga: 1, braco: 0.85, perna: 0.9, musculo: 0.05 },
  forte: { altura: 0.56, ombro: 1, peito: 0.95, busto: 0, cintura: 0.4, quadril: 0.45, barriga: 0, braco: 1, perna: 0.8, musculo: 1 },
};

/**
 * Cabeça: meio-elipsoide de cima (HA, HB, HC) + meio-elipsoide de baixo mais curto (HB_BAIXO) —
 * mais larga que alta, bochecha e queixo cheios e redondos, sem malha de queixo solta. Medidas no
 * espaço da CABEÇA; o grupo da cabeça é escalado por `hs` (proporção em cabeças, ver `medidas`).
 */
// SÉRIE (18/11): a cabeça do 2D dos vídeos é OVAL e mais alta que larga (48 × 58 no desenho, 0,83);
// a de baixo é mais comprida que a de cima (o queixo desce, os olhos ficam no meio da altura). O
// tamanho absoluto fica perto do de antes (cabelo, orelha e acessório têm folgas em unidades fixas);
// quem encolhe a cabeça no corpo é `hs`.
export const HA = 0.36,
  HB = 0.4,
  HB_BAIXO = 0.46,
  HC = 0.37;

/**
 * SÉRIE: o QUEIXO afina (o contorno do 2D desce em "V" suave: 0,98 da elipse na altura da boca, 0,9 a
 * 3/4 do caminho, 0,85 no queixo). `t` = quanto desceu na metade de baixo (0 no meio, 1 no queixo);
 * só a largura (x) afina, a fundura não.
 */
export const AFINA_QUEIXO = 0.15;
export const afina = (t: number) => 1 - AFINA_QUEIXO * Math.pow(Math.max(0, Math.min(1, t)), 3);
/** derivada de afina em t */
export const afinaD = (t: number) => (t <= 0 || t >= 1 ? (t >= 1 ? -3 * AFINA_QUEIXO : 0) : -3 * AFINA_QUEIXO * t * t);

/** altura do boneco em cabeças: adulto (padrão; 4,0 escolhido pelo André em 17/11, era 4,6), idoso e adolescente na mesma razão, e o chibi da demo */
// SÉRIE: o 2D tem 5,34 cabeças (crânio 56 de 299, src/boneco/estilos/serie/fisico.ts). O idoso tem o
// tronco 4% e a perna 2% mais curtos (a mesma cabeça) e o adolescente é mais baixo E de cabeça
// proporcionalmente maior — a escada de idades lê pela altura (Look.escala), não só pela cabeça.
export const CABECAS = { adulto: 5.3, idoso: 5.12, adolescente: 4.75, chibi: 3.1 } as const;

export type Medidas = ReturnType<typeof medidas>;

/** superelipse: sinal(x)·|x|^e */
const sp = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);
const gauss = (x: number, s: number) => Math.exp(-(x * x) / (s * s));

/**
 * Medidas do corpo. `cabecas` = altura total em cabeças (CABECAS): a cabeça encolhe (hs) e o corpo
 * alonga (pernas > tronco > pescoço) mantendo a altura total perto de 2,2 — quem encaixa o boneco num
 * desenho (a ponte do vídeo) mede tudo pelo rig, não por constante.
 */
export function medidas(c: CorpoParams, cabecas: number = CABECAS.adulto) {
  const k = (x: number) => clamp(x, 0, 1);
  const alt = k(c.altura),
    om = k(c.ombro),
    pe = k(c.peito),
    bu = k(c.busto),
    ci = k(c.cintura),
    qu = k(c.quadril),
    ba = k(c.barriga),
    br = k(c.braco),
    pn = k(c.perna),
    mu = k(c.musculo);
  // ---- proporção: cabeça (hs) × corpo (dB = quanto o corpo abaixo do queixo cresce)
  const N = clamp(cabecas, 2.8, 6);
  const Htot = 2.17 + 0.04 * (N - 3.1);
  // série: a cabeça (crânio, sem cabelo) cabe EXATAMENTE N vezes na altura (antes era aproximado)
  const hs = Htot / N / (HB + HB_BAIXO);
  const altCab = (HB + HB_BAIXO) * hs;
  const dB = Math.max(-0.15, Htot - altCab - 1.47);
  const kw = 1 + 0.42 * dB; // larguras do tronco: o adulto é mais largo que o chibi
  const kr = 1 + 0.22 * dB; // raio dos membros
  const sL = 0.88 + 0.24 * alt; // pernas
  const sT = 0.93 + 0.14 * alt; // tronco
  // ---- pernas
  const footH = 0.085;
  const LS = (0.37 + 0.275 * dB) * sL,
    LT = (0.37 + 0.275 * dB) * sL;
  const kp = (0.74 + 0.5 * pn) * kr;
  // o topo da coxa acompanha o quadril (sem "culote": a coxa não afina logo abaixo do cós)
  const rT0 = 0.088 * kp + 0.03 * qu * kr,
    rK = 0.062 * kp,
    rA = 0.047 * kp;
  const hipPivY = -0.05;
  const hipX = (0.08 + 0.05 * qu + 0.012 * ba) * kw;
  const hipY = footH + LS + LT - hipPivY;
  // ---- tronco (espaço da espinha; origem = cintura)
  const waistY = 0.07; // espinha acima do centro do quadril
  const TL = (0.5 + 0.25 * dB) * sT;
  const shY = TL - 0.085;
  const shX = (0.162 + 0.12 * om + 0.03 * mu) * kw;
  const wWaist = (0.112 + 0.13 * ci + 0.02 * ba) * kw;
  const wChest = (0.142 + 0.07 * pe + 0.04 * om + 0.02 * mu) * kw;
  const wS = shX + 0.004;
  const dWaistF = (0.096 + 0.07 * ci + 0.024 * ba) * kw,
    dWaistB = (0.09 + 0.045 * ci) * kw;
  const dChestF = (0.104 + 0.06 * pe + 0.012 * mu) * kw,
    dChestB = (0.1 + 0.04 * pe + 0.012 * mu) * kw;
  const dS = (0.094 + 0.03 * pe + 0.02 * mu) * kw;
  const yChest = 0.6 * TL,
    yBelly = 0.2 * TL,
    yS = shY + 0.012,
    yTop = TL + 0.02,
    yBot0 = 0.0,
    yBot = -0.11;
  const W = curva([
    [yBot0, wWaist * 0.98],
    [0.04, wWaist],
    [yBelly, lerp(wWaist, wChest, 0.35) + 0.01 * ba],
    [yChest, wChest],
    [yS, wS],
  ]);
  const DF = curva([
    [yBot0, dWaistF],
    [0.04, dWaistF],
    [yBelly, lerp(dWaistF, dChestF, 0.4)],
    [yChest, dChestF],
    [yS, dS],
  ]);
  const DB = curva([
    [yBot0, dWaistB],
    [0.04, dWaistB],
    [yBelly, lerp(dWaistB, dChestB, 0.45)],
    [yChest, dChestB],
    [yS, dS * 0.98],
  ]);
  const expT = 2 / 2.25; // superelipse um pouco "caixa de brinquedo"
  /** ponto do tronco em (y, th) com folga radial `off`; th = 0 é a frente (+Z) */
  const tronco = (y: number, th: number, off: number, o: THREE.Vector3) => {
    let w: number, dF: number, dB: number;
    if (y > yS) {
      const q = clamp((y - yS) / (yTop - yS), 0, 1);
      const f = Math.sqrt(Math.max(0, 1 - q * q));
      w = wS * f;
      dF = dS * f;
      dB = dS * 0.98 * f;
    } else if (y < yBot0) {
      const q = clamp((yBot0 - y) / (yBot0 - yBot), 0, 1);
      const f = Math.sqrt(Math.max(0, 1 - q * q));
      w = W(yBot0) * f;
      dF = DF(yBot0) * f;
      dB = DB(yBot0) * f;
    } else {
      w = W(y);
      dF = DF(y);
      dB = DB(y);
    }
    const s = Math.sin(th),
      cth = Math.cos(th);
    let x = w * sp(s, expT),
      z = (cth > 0 ? dF : dB) * sp(cth, expT);
    // lóbulos (radiais no plano xz)
    let bump = 0;
    const thF = Math.atan2(Math.sin(th), Math.cos(th)); // -pi..pi, 0 = frente
    // barriga: frente, entre cintura e peito
    bump += ba * 0.085 * gauss(y - lerp(0.04, yBelly, 0.75), 0.11) * gauss(thF, 0.95);
    // peitoral (músculo): dois lóbulos largos e altos, com "prateleira" embaixo
    const yPec = yChest + 0.02;
    const pecV = y < yPec ? gauss(y - yPec, 0.055) : gauss(y - yPec, 0.09);
    bump += mu * 0.03 * pecV * (gauss(thF - 0.5, 0.42) + gauss(thF + 0.5, 0.42));
    // busto: volume suave, levemente dividido, com a base mais marcada que o topo (lê no 3/4 sem
    // virar caricatura: 0,4 ≈ 3 cm de projeção)
    const yBu = yChest - 0.03;
    const buV = y < yBu ? gauss(y - yBu, 0.05) : gauss(y - yBu, 0.09);
    bump += bu * 0.075 * kw * buV * (0.8 * gauss(thF - 0.45, 0.4) + 0.8 * gauss(thF + 0.45, 0.4) + 0.2 * gauss(thF, 0.3));
    // trapézio (músculo): do pescoço ao ombro, em cima
    if (y > yS - 0.02) bump += mu * 0.022 * smooth(yS - 0.02, yTop - 0.03, y) * (1 - smooth(yTop - 0.04, yTop, y)) * gauss(Math.abs(thF) - Math.PI / 2, 0.7);
    // costas: escápulas de leve
    bump += 0.012 * (0.5 + mu) * gauss(y - yChest, 0.08) * (gauss(Math.abs(thF) - 2.55, 0.35));
    const rr = Math.hypot(x, z) || 1;
    const k2 = (bump + off) / rr;
    x += x * k2;
    z += z * k2;
    o.set(x, y, z);
  };
  // ---- pelve (espaço do quadril; origem = centro do quadril)
  const pTop = waistY + 0.075; // entra no tronco
  const pBot = -0.16;
  // o quadril é o que cobre o topo das coxas (+ folga), com a razão quadril/cintura limitada: quadril
  // alto vira ampulheta, nunca "fralda" (o cós mais largo que a barra da camiseta)
  const wHip = Math.min(hipX + rT0 + 0.016, wWaist * 1.55 + 0.02, (0.25 + 0.03 * ba) * kw);
  // o topo da pelve entra no tronco MAIS ESTREITO que ele (com contorno e tudo, nunca fura a camisa);
  // da cintura ao quadril a curva é longa (sem degrau seco)
  const PW = curva([
    [pTop, wWaist * 0.88],
    [waistY, wWaist * 0.95],
    [0.025, lerp(wWaist, wHip, 0.45)],
    [-0.025, lerp(wWaist, wHip, 0.86)],
    [-0.065, wHip],
    [-0.1, wHip * 0.95],
  ]);
  const dHipF = (0.11 + 0.02 * qu + 0.035 * ba) * kw,
    dHipB = (0.115 + 0.05 * qu) * kw;
  const PDF = curva([
    [pTop, dWaistF * 0.88],
    [waistY, dWaistF * 0.95],
    [-0.04, dHipF],
    [-0.1, dHipF * 0.86],
  ]);
  const PDB = curva([
    [pTop, dWaistB * 0.88],
    [waistY, dWaistB * 0.95],
    [-0.04, dHipB],
    [-0.1, dHipB * 0.9],
  ]);
  const pRound = -0.09;
  const pelve = (y: number, th: number, off: number, o: THREE.Vector3) => {
    let f = 1;
    const yy = Math.max(y, pRound);
    if (y < pRound) {
      const q = clamp((pRound - y) / (pRound - pBot), 0, 1);
      f = Math.sqrt(Math.max(0, 1 - q * q));
    }
    const w = PW(yy) * f,
      dF = PDF(yy) * f,
      dB = PDB(yy) * f;
    const s = Math.sin(th),
      cth = Math.cos(th);
    let x = w * sp(s, expT),
      z = (cth > 0 ? dF : dB) * sp(cth, expT);
    const thF = Math.atan2(Math.sin(th), Math.cos(th));
    let bump = 0;
    // bumbum: dois lóbulos atrás
    bump += (0.012 + 0.03 * qu) * gauss(y + 0.05, 0.06) * (gauss(Math.abs(thF) - Math.PI + 0.48, 0.42));
    bump += ba * 0.05 * gauss(y - 0.05, 0.07) * gauss(thF, 0.9);
    const rr = Math.hypot(x, z) || 1;
    const k2 = (bump + off) / rr;
    x += x * k2;
    z += z * k2;
    o.set(x, y, z);
  };
  // ---- braços
  const kb = (0.74 + 0.5 * br) * kr;
  const sA = 0.97 + 0.06 * alt;
  const LU = (0.29 + 0.13 * dB) * sA,
    LF = (0.26 + 0.12 * dB) * sA;
  const rS = 0.056 * kb,
    rE = 0.047 * kb,
    rW = 0.04 * kb + 0.004 * mu;
  // o músculo aparece na SILHUETA (ombro largo, braço grosso), não em calombo: deltoide discreto pra
  // manga curta ficar justa (sem manga bufante)
  const rD = rS * 1.05 + 0.012 * mu;
  const pBraco: Perfil = perfilMembro(0, rD, -LU, rE, [
    { t: 0.2, r: rS * 1.01 + 0.008 * mu },
    { t: 0.48, r: rS * 0.96 + 0.022 * mu },
    { t: 0.74, r: lerp(rS, rE, 0.7) + 0.008 * mu },
  ]);
  const pAnte: Perfil = perfilMembro(0, rE, -LF, rW, [
    { t: 0.24, r: rE * 1.05 + 0.014 * mu },
    { t: 0.62, r: lerp(rE, rW, 0.62) + 0.004 * mu },
  ]);
  const pCoxa: Perfil = perfilMembro(0, rT0, -LT, rK, [
    { t: 0.3, r: rT0 * 0.96 + 0.008 * mu },
    { t: 0.72, r: lerp(rT0, rK, 0.62) + 0.004 * mu },
  ]);
  const pCanela: Perfil = perfilMembro(0, rK, -LS, rA, [
    { t: 0.3, r: rK * 1.04 + 0.02 * mu },
    { t: 0.72, r: lerp(rK, rA, 0.78) },
  ]);
  // braço que não encosta na barriga: abdução mínima pro antebraço passar pela cintura com folga
  const ladoTronco = Math.max(wWaist + 0.012 + ba * 0.05, wHip * 0.82, wChest * 0.95);
  const abd = Math.max(0, Math.asin(clamp((ladoTronco + rE + 0.02 - shX) / (LU + LF * 0.6), -1, 1)) - 0.08);
  // ---- pescoço e cabeça (headY = do pivô do pescoço ao CENTRO da cabeça; o queixo fica `pescoco` acima)
  const neckY = TL - 0.012;
  // série: pescoço um tico mais grosso e mais curto (o do 2D vai do ombro ao queixo em 1/4 de cabeça)
  const neckR = (0.062 + 0.014 * mu + 0.004 * pe) * 1.08;
  const pescoco = 0.03 + 0.15 * dB;
  const headY = pescoco + HB_BAIXO * hs;
  const alturaDePe = hipY + waistY + neckY + headY + HB * hs;
  return {
    c,
    N,
    hs,
    dB,
    kw,
    mu,
    bu,
    footH,
    LS,
    LT,
    rT0,
    rK,
    rA,
    hipPivY,
    hipX,
    hipY,
    waistY,
    TL,
    shY,
    shX,
    yS,
    yTop,
    yBot,
    yChest,
    wWaist,
    wChest,
    wHip,
    tronco,
    pelve,
    pTop,
    pBot,
    LU,
    LF,
    rS,
    rE,
    rW,
    rD,
    pBraco,
    pAnte,
    pCoxa,
    pCanela,
    abd,
    neckY,
    neckR,
    headY,
    alturaDePe,
  };
}

/** largura/profundidade do tronco num y (pra acessórios encostarem na roupa) */
export function pontoTronco(M: Medidas, y: number, th: number, off: number): THREE.Vector3 {
  const o = new THREE.Vector3();
  M.tronco(y, th, off, o);
  return o;
}

/** distribui as linhas do loft por comprimento de arco do perfil (frente+lado), pra textura não esticar */
export function linhasPorArco(y0: number, y1: number, pt: (y: number, th: number, o: THREE.Vector3) => void, n = 300): (v: number) => number {
  const ys: number[] = [],
    L: number[] = [0];
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    a2 = new THREE.Vector3(),
    b2 = new THREE.Vector3();
  for (let i = 0; i <= n; i++) ys.push(lerp(y0, y1, i / n));
  for (let i = 1; i <= n; i++) {
    pt(ys[i - 1], 0, a);
    pt(ys[i], 0, b);
    pt(ys[i - 1], Math.PI / 2, a2);
    pt(ys[i], Math.PI / 2, b2);
    L.push(L[i - 1] + 0.5 * (a.distanceTo(b) + a2.distanceTo(b2)));
  }
  const tot = L[n];
  return (v: number) => {
    const d = v * tot;
    let i = 1;
    while (i < n && L[i] < d) i++;
    const t = (d - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]);
    return lerp(ys[i - 1], ys[i], t);
  };
}

export const th = (u: number) => (u - 0.5) * TAU;
