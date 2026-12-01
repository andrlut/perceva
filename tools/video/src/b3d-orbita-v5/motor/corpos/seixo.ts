// Corpo novo "Seixo" (24/11/2026). O tronco é UMA pedra de rio em pé, lisa: sem ombro, cintura, peito
// nem quadril — a mesma linha da cabeça em órbita (redonda, de brinquedo, nada de anatomia, nada pra
// comparar com um corpo de verdade). A roupa é vestida NA pedra: a de cima em cima, a de baixo embaixo,
// uma barra no meio e o decote de verdade no topo, com a base do pescoço (pele) saindo dele.
//
// Membros 'soltos' (o padrão, a identidade): sem braço nem perna. A mão e o pé flutuam onde estariam,
// como a cabeça; a manga comprida e a barra da calça viram um punho flutuante preso à mão e ao pé (a
// roupa continua lendo). Membros 'unidos': braço e perna de macarrão — tubo de espessura uniforme, uma
// cápsula por osso, a junta é a própria ponta redonda (dobra contínua), sem músculo.
//
// Peças por lado: braço forte (munhequeira em dois tons e a luva maior; tubo grosso com um calombo
// redondo), robótico (metal, juntas, um brilho na cor da pessoa), perna forte (calçado maior com a
// tornozeleira da mesma família), prótese (lâmina de corrida ou haste com tênis) e robótica. Tronco
// forte = a pedra larga em cima (cunha redonda): lê forte, nunca gordo.
//
// A pedra é funda: o gole do motor, pensado pro peito raso do humano, passava a mão por dentro dela.
// Aqui o alvo do IK contorna a pedra (ver "o gole contorna a pedra", lá embaixo).
//
// Proporção de brinquedo: perna a 0,6 e braço a 0,85 do corpo humano (com a perna inteira a pedra boiava
// longe do pé e o vão lia defeito). O corpo muda medidas do rig (M é mutável pelo contrato): LT, LS, LU,
// LF, hipY, shY/shX e abd — sempre junto com os ossos, pra pose, drop do pé e IK do gole continuarem certos.
import * as THREE from 'three';
import type { CtxCorpo, ResultadoCorpo } from '../corpoNovo';
import type { Medidas } from '../corpo';
import { type MaoRig, PEGADAS, centroPunho } from '../props';
import type { Braco, Perna } from '../tipos';
import { type Kit, type Perfil, TAU, at, canvasTex, clamp, grp, lerp, loft, luma, mix, perfilMembro, shade, smooth, torno } from '../kit';
import { montaPes } from '../acessorios';
import { baseDoPescoco } from '../pescoco';
import { anelSecao, cascaPerfil, raioEm } from '../roupa';

/** o mesmo vão da cabeça (orbita.ts): a mão solta guarda pelo menos isso de ar da pedra */
const VAO = 0.05;
/** a luva vazia do braço forte no soltos (no unido, 1,25: o punho do tubo grosso pede a mão maior) */
const MAO_FORTE = 1.35;
/** folga do alvo do IK (o centro da mão com o copo) até a pedra, e do copo em pé acima dela */
const FOLGA_IK = 0.11;
const FOLGA_COPO = 0.085;
/** quanto o centro da mão anda (espaço da espinha) quando o motor gira o punho pro copo ficar em pé */
const GIRO_X = 0.035;
const GIRO_Y = 0.11;
const GIRO_Z = -0.1;
/** comprimento da perna (coxa e canela) e do braço em relação ao corpo humano */
const PERNA = 0.6;
const BRACO = 0.85;
const METAL = '#a3abd2';
const JUNTA = '#3d4270';
const CARBONO = '#2b3050';
const LINER = '#aab0d2';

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
/** decote pintado (pele na frente e atrás); os outros têm gola de verdade (um anel) */
const DECOTE = new Set(['regata', 'vestido', 'blusa', 'top']);
const CALCA_LONGA = new Set(['jeans', 'calca', 'legging', 'pijama']);
/** onde fica a barra da roupa de cima (fração da altura da pedra, de baixo pra cima) */
const BARRA: Record<string, number> = { moletom: 0.33, jaqueta: 0.34, blazer: 0.33, top: 0.5 };

// ------------------------------------------------------------------ a pedra

type Pedra = {
  yb: number;
  yt: number;
  H: number;
  R: number;
  kz: number;
  /** y da maior largura */
  yMax: number;
  /** meia-largura num y (espaço da espinha) */
  r(y: number): number;
  /** ponto da superfície com folga `off`; th = 0 é a frente (+Z) */
  sec(y: number, th: number, off: number, o?: THREE.Vector3): THREE.Vector3;
  /** v da textura (comprimento de arco, 0 = fundo) ↔ y */
  yDeV(v: number): number;
  vDeY(y: number): number;
  /** comprimento de arco total (do fundo ao topo): v × tot = distância pela superfície */
  tot: number;
};

/**
 * A pedra: uma superelipse de revolução (seção elíptica, mais rasa de frente pra trás), com o ponto mais
 * largo deslocado. A padrão é quase um ovo de pé; a forte sobe o ponto largo e fica mais "cheia" (cunha
 * redonda, larga em cima). A largura acompanha só de leve o corpo da pessoa: a identidade é a pedra.
 */
function pedra(M: Medidas, forte: boolean, unidos: boolean): Pedra {
  // no unido as coxas saem do fundo: um fundo redondo e baixo ficava pendurado entre elas (lia
  // fralda). Ele sobe um pouco e fica rombudo — a pedra ASSENTA nas pernas.
  const yb = unidos ? -0.235 : -0.27;
  const yt = M.neckY + 0.012;
  const H = yt - yb;
  const R = lerp(0.245 * M.kw, M.wChest * 1.18, 0.3) * (forte ? 1.26 : 1);
  const kz = forte ? 0.78 : 0.74;
  // expoente da superelipse embaixo e em cima: 2 = oval (seixo), mais = mais cheio (o forte: ombro
  // largo e fundo rombudo — firme, sem virar pião)
  const pB = forte ? 3.1 : unidos ? 2.9 : 2.1,
    pC = forte ? 3.0 : 2.25;
  // o ponto mais largo um pouco acima do meio: peito de quem está de pé confiante (embaixo leria barriga)
  const sMax = forte ? 0.68 : 0.55;
  const g = Math.log(0.5) / Math.log(sMax);
  const r = (y: number) => {
    const s = clamp((y - yb) / H, 0, 1);
    const q = Math.pow(s, g);
    const p = q < 0.5 ? pB : pC;
    // o forte afina embaixo (o "V" redondo: ombro largo, base firme e mais estreita — nunca tambor)
    const v = forte ? 0.85 + 0.15 * Math.min(1, s / sMax) : 1;
    return R * v * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * q - 1), p)), 1 / p);
  };
  // comprimento de arco (média da frente e do lado): a textura não estica no topo nem no fundo
  const N = 600;
  const ys: number[] = [];
  const L: number[] = [0];
  for (let i = 0; i <= N; i++) ys.push(yb + (H * i) / N);
  for (let i = 1; i <= N; i++) {
    const dy = ys[i] - ys[i - 1],
      dr = r(ys[i]) - r(ys[i - 1]);
    L.push(L[i - 1] + 0.5 * (Math.hypot(dy, dr) + Math.hypot(dy, dr * kz)));
  }
  const tot = L[N];
  const yDeV = (v: number) => {
    const d = clamp(v, 0, 1) * tot;
    let i = 1;
    while (i < N && L[i] < d) i++;
    return lerp(ys[i - 1], ys[i], (d - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]));
  };
  const vDeY = (y: number) => {
    const f = clamp((y - yb) / H, 0, 1) * N;
    const i = Math.min(N - 1, Math.floor(f));
    return lerp(L[i], L[i + 1], f - i) / tot;
  };
  const sec = (y: number, th: number, off: number, o = new THREE.Vector3()) => {
    const rr = r(y);
    return o.set((rr + off) * Math.sin(th), y, (rr * kz + off) * Math.cos(th));
  };
  return { yb, yt, H, R, kz, yMax: yb + H * sMax, r, sec, yDeV, vDeY, tot };
}

/** assenta um objeto na pedra: +Z local = a normal, +Y local = subindo pela superfície */
function pousa(P: Pedra, obj: THREE.Object3D, y: number, th: number, off: number) {
  const e = 0.004;
  const p = P.sec(y, th, off);
  const dV = P.sec(y + e, th, off).sub(P.sec(y - e, th, off));
  const dU = P.sec(y, th + e, off).sub(P.sec(y, th - e, off));
  const n = new THREE.Vector3().crossVectors(dU, dV).normalize();
  if (n.dot(new THREE.Vector3(p.x, 0, p.z)) < 0) n.negate();
  const up = dV.normalize();
  up.addScaledVector(n, -up.dot(n)).normalize();
  const x = new THREE.Vector3().crossVectors(up, n);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, n));
  obj.position.copy(p);
  return obj;
}

// ------------------------------------------------------------------ textura da roupa na pedra

type Tinta = {
  cima: string;
  baixo: string;
  cor: string;
  cor2: string;
  corB: string;
  corB2: string;
  pele: string;
  /** barra da roupa de cima, topo da de baixo (o cós), a gola, o fundo do decote na frente e atrás */
  vHem: number;
  vCos: number;
  vGola: number;
  vDecF: number;
  vDecB: number;
};

const costura = (c: string) => (luma(c) > 0.55 ? shade(c, -0.22) : shade(c, 0.2, -0.05));
type Ctx = CanvasRenderingContext2D;
const pontilhado = (g: Ctx, x0: number, y0: number, x1: number, y1: number, cor: string, w = 3, dash = 9) => {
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
const canelado = (g: Ctx, y0: number, y1: number, W: number, base: string, passo = 12) => {
  g.fillStyle = base;
  g.fillRect(0, y0, W, y1 - y0);
  g.fillStyle = shade(base, -0.06);
  for (let x = 0; x < W; x += passo) g.fillRect(x, y0, passo * 0.38, y1 - y0);
};

/**
 * Uma textura só pra pedra inteira (u dá a volta, 0,5 = frente; v sobe do fundo ao topo): embaixo a roupa
 * de baixo (costura do gancho na frente e atrás — é ela que diz "calça" e não "saia"), em cima a de cima
 * com o detalhe de cada peça, e o decote em pele.
 */
function texPedra(t: Tinta): THREE.CanvasTexture {
  return canvasTex(1024, 1024, (g, W, H) => {
    const yv = (v: number) => (1 - v) * H;
    const U = (u: number) => u * W;
    // ---------------- de baixo
    const yC = yv(t.vCos);
    g.fillStyle = t.corB;
    g.fillRect(0, yC, W, H - yC);
    g.save();
    g.beginPath();
    g.rect(0, yC, W, H - yC);
    g.clip();
    const altB = H - yC;
    const yb = (f: number) => yC + f * altB; // f = 0 no cós, 1 no fundo
    const b = t.baixo;
    if (b === 'jeans') {
      g.strokeStyle = shade(t.corB, 0.035);
      g.lineWidth = 2;
      for (let x = -H; x < W; x += 12) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + H, 0);
        g.stroke();
      }
      const ouro = '#e9b85a';
      for (const u of [0.25, 0.75]) {
        g.fillStyle = shade(t.corB, -0.08);
        g.fillRect(U(u) - 2, yC, 4, altB);
        pontilhado(g, U(u) - 8, yC, U(u) - 8, H, ouro, 2.5, 8);
      }
      // braguilha em J e bolsos da frente e de trás
      g.strokeStyle = ouro;
      g.lineWidth = 3;
      g.setLineDash([8, 6]);
      g.beginPath();
      g.moveTo(U(0.525), yb(0.04));
      g.lineTo(U(0.525), yb(0.32));
      g.quadraticCurveTo(U(0.525), yb(0.4), U(0.505), yb(0.42));
      g.stroke();
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(U(0.5 + s * 0.085), yb(0.02));
        g.quadraticCurveTo(U(0.5 + s * 0.1), yb(0.26), U(0.5 + s * 0.19), yb(0.28));
        g.stroke();
      }
      for (const uc of [0.09, 0.91]) {
        g.beginPath();
        g.moveTo(U(uc) - 40, yb(0.1));
        g.lineTo(U(uc) + 40, yb(0.1));
        g.lineTo(U(uc) + 36, yb(0.36));
        g.lineTo(U(uc), yb(0.44));
        g.lineTo(U(uc) - 36, yb(0.36));
        g.closePath();
        g.stroke();
      }
      g.setLineDash([]);
    } else if (b === 'pijama') {
      g.fillStyle = t.corB2;
      for (let x = 0; x < W; x += 44) g.fillRect(x, yC, 14, altB);
    } else if (b === 'legging' || b === 'short' || b === 'bermuda') {
      g.fillStyle = t.corB2;
      for (const u of [0.25, 0.75]) g.fillRect(U(u) - 8, yC, 16, altB);
    } else if (b === 'calca') {
      g.strokeStyle = shade(t.corB, -0.12);
      g.lineWidth = 3;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(U(0.5 + s * 0.09), yb(0.02));
        g.lineTo(U(0.5 + s * 0.17), yb(0.3));
        g.stroke();
      }
      for (const u of [0.25, 0.75]) {
        g.fillStyle = shade(t.corB, -0.06);
        g.fillRect(U(u) - 1.5, yC, 3, altB);
      }
    }
    if (b !== 'saia') {
      // costura do gancho: frente, por baixo e atrás
      g.strokeStyle = shade(t.corB, -0.16);
      g.lineWidth = 4;
      for (const u of [0.5, 0.0, 1.0]) {
        if (b === 'jeans' && u === 0.5) continue;
        g.beginPath();
        g.moveTo(U(u), yb(b === 'jeans' ? 0.42 : 0.3));
        g.lineTo(U(u), H);
        g.stroke();
      }
      if (b === 'jeans') {
        g.beginPath();
        g.moveTo(U(0.5), yb(0.42));
        g.lineTo(U(0.5), H);
        g.stroke();
      }
    }
    g.restore();

    // ---------------- faixa de pele do top (barriga de fora: só o top curto)
    if (t.vHem > t.vCos + 1e-3) {
      g.fillStyle = t.pele;
      g.fillRect(0, yv(t.vHem), W, yC - yv(t.vHem));
    }

    // ---------------- de cima
    const yH = yv(t.vHem);
    const yG = yv(t.vGola);
    g.fillStyle = t.cor;
    g.fillRect(0, 0, W, yH);
    const yc = (f: number) => yH + f * (yG - yH); // f = 0 na barra, 1 na gola
    const c = t.cima;
    const st = costura(t.cor);
    for (const u of [0.25, 0.75]) {
      g.fillStyle = shade(t.cor, -0.05);
      g.fillRect(U(u) - 1.5, 0, 3, yH);
    }
    if (c === 'moletom') {
      canelado(g, yc(0.1), yH, W, shade(t.cor, -0.04));
      // bolso canguru
      const x0 = U(0.4),
        x1 = U(0.6),
        y0 = yc(0.48),
        y1 = yc(0.12);
      g.fillStyle = shade(t.cor, -0.045);
      g.beginPath();
      g.moveTo(x0 + 24, y0);
      g.lineTo(x1 - 24, y0);
      g.lineTo(x1, y0 + 44);
      g.lineTo(x1, y1);
      g.lineTo(x0, y1);
      g.lineTo(x0, y0 + 44);
      g.closePath();
      g.fill();
      g.strokeStyle = shade(t.cor, -0.16);
      g.lineWidth = 4;
      g.stroke();
      pontilhado(g, x0 + 28, y0 + 8, x1 - 28, y0 + 8, st, 2.5, 7);
    } else if (c === 'jaqueta') {
      g.fillStyle = shade(t.cor, -0.16);
      g.fillRect(U(0.5) - 5, 0, 10, yH);
      g.fillStyle = '#e8eaf6';
      for (let y = 4; y < yH; y += 11) g.fillRect(U(0.5) - 6, y, 12, 4);
      g.fillStyle = '#ffd36b';
      g.beginPath();
      g.roundRect(U(0.5) - 8, yc(0.8), 16, 30, 5);
      g.fill();
      g.strokeStyle = shade(t.cor, -0.2);
      g.lineWidth = 5;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(U(0.5 + s * 0.05), yc(0.42));
        g.lineTo(U(0.5 + s * 0.085), yc(0.18));
        g.stroke();
      }
      canelado(g, yc(0.08), yH, W, shade(t.cor, -0.06), 10);
      pontilhado(g, 0, yc(0.66), W, yc(0.66), st, 2.5, 9);
    } else if (c === 'blazer') {
      // camisa por baixo, em V, e as lapelas
      g.fillStyle = t.cor2;
      g.beginPath();
      g.moveTo(U(0.43), yG);
      g.lineTo(U(0.57), yG);
      g.lineTo(U(0.5), yc(0.42));
      g.closePath();
      g.fill();
      g.strokeStyle = shade(t.cor, -0.2);
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(U(0.415), yG);
      g.lineTo(U(0.465), yc(0.58));
      g.lineTo(U(0.5), yc(0.42));
      g.lineTo(U(0.535), yc(0.58));
      g.lineTo(U(0.585), yG);
      g.stroke();
      g.fillStyle = shade(t.cor, -0.22);
      for (const f of [0.3, 0.16]) {
        g.beginPath();
        g.arc(U(0.5), yc(f), 8, 0, TAU);
        g.fill();
      }
      for (const u of [0.4, 0.6]) {
        g.fillStyle = shade(t.cor, -0.07);
        g.beginPath();
        g.roundRect(U(u) - 34, yc(0.24), 68, 16, 5);
        g.fill();
      }
    } else if (c === 'camisa') {
      g.fillStyle = shade(t.cor, -0.04);
      g.fillRect(U(0.5) - 12, 0, 24, yH);
      g.strokeStyle = shade(t.cor, -0.12);
      g.lineWidth = 2;
      g.strokeRect(U(0.5) - 12, -2, 24, yH + 4);
      g.fillStyle = t.cor2;
      for (let f = 0.86; f > 0.05; f -= 0.2) {
        g.beginPath();
        g.arc(U(0.5), yc(f), 7, 0, TAU);
        g.fill();
      }
      g.strokeStyle = shade(t.cor, -0.14);
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(U(0.56), yc(0.78), 50, 54, 6);
      g.stroke();
    } else if (c === 'pijama') {
      g.fillStyle = t.cor2;
      for (let x = 0; x < W; x += 44) g.fillRect(x, 0, 14, yH);
      g.fillStyle = shade(t.cor, -0.1);
      g.fillRect(U(0.5) - 10, 0, 20, yH);
      g.fillStyle = '#ffffff';
      for (let f = 0.82; f > 0.1; f -= 0.22) {
        g.beginPath();
        g.arc(U(0.5), yc(f), 7, 0, TAU);
        g.fill();
      }
    } else if (c === 'regata' && t.cor2 !== t.cor) {
      // listra lateral de esporte
      g.fillStyle = t.cor2;
      for (const u of [0.25, 0.75]) g.fillRect(U(u) - 8, 0, 16, yH);
    } else if ((c === 'camiseta' || c === 'manga-longa') && t.cor2 !== t.cor) {
      g.fillStyle = t.cor2;
      g.fillRect(0, yc(0.62), W, 18);
    }
    if (c !== 'vestido' && c !== 'moletom' && c !== 'jaqueta') pontilhado(g, 0, yc(0.05), W, yc(0.05), st, 2.5, 8);
    // ---------------- gola: acima dela é pele (fica sob a base do pescoço) e o decote
    g.fillStyle = t.pele;
    g.fillRect(0, 0, W, yG + 2);
    if (DECOTE.has(c)) {
      const trim = t.cor2 !== t.cor ? t.cor2 : shade(t.cor, -0.12);
      const larg = c === 'blusa' ? 0.2 : 0.17;
      const elipses: [number, number, number][] = [
        [0.5, larg, yv(t.vDecF) - yG],
        [0.0, 0.13, yv(t.vDecB) - yG],
        [1.0, 0.13, yv(t.vDecB) - yG],
      ];
      g.strokeStyle = trim;
      g.lineWidth = 22;
      for (const [uc, lw, ph] of elipses) {
        g.beginPath();
        g.ellipse(U(uc), yG, lw * W, ph, 0, 0, TAU);
        g.stroke();
      }
      g.fillStyle = t.pele;
      for (const [uc, lw, ph] of elipses) {
        g.beginPath();
        g.ellipse(U(uc), yG, lw * W, ph, 0, 0, TAU);
        g.fill();
      }
      g.fillRect(0, 0, W, yG + 2);
    }
  });
}

// ------------------------------------------------------------------ peças pequenas

/** perfil de torno de uma "tampa": cilindro de raio r de y0 a y1, fechado em cúpula em cima, boca um tico aberta embaixo */
function perfilTampa(r: number, y0: number, y1: number, abre = 0.004, cupula = 0.7): Perfil {
  const p: Perfil = [];
  const h = r * cupula;
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    p.push({ y: y1 - h + h * Math.cos(a), r: r * Math.sin(a) });
  }
  p[0].r = 0;
  p.push({ y: y0 + 0.006, r: r });
  p.push({ y: y0, r: r + abre });
  return p;
}

/** perfil de uma barra/punho ABERTO (tubo curto de borda redonda), de y0 a y1 */
function perfilBarra(r: number, y0: number, y1: number): Perfil {
  return [
    { y: y1 - 0.004, r: r - 0.007 },
    { y: y1, r: r - 0.003 },
    { y: y1 - 0.001, r: r + 0.003 },
    { y: y1 - 0.006, r: r + 0.005 },
    { y: y0 + 0.006, r: r + 0.005 },
    { y: y0, r: r + 0.002 },
    { y: y0 + 0.003, r: r - 0.004 },
  ];
}

/** tubo reto (cápsula) de a até b */
function tubo(K: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, cor: string, o: Parameters<Kit['mesh']>[2] = {}): THREE.Mesh {
  const m = K.capsula(r, Math.max(1e-3, a.distanceTo(b)), cor, o);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** anel fino em volta do eixo Y (ou de outro eixo, girando o resultado) */
function anel(K: Kit, R: number, t: number, cor: string, y: number, o: Parameters<Kit['mesh']>[2] = {}): THREE.Mesh {
  const m = K.toro(R, t, cor, o, TAU, 10, 36);
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
}

/** brilho: cor cheia sem luz (lê "aceso") */
const brilho = (K: Kit, R: number, t: number, cor: string, y: number) => anel(K, R, t, cor, y, { basic: true });

// ------------------------------------------------------------------ montagem

export function montaSeixo(c: CtxCorpo): ResultadoCorpo {
  const { K, M, L, rig, pele, corMao, pecas } = c;
  const soltos = pecas.membros !== 'unidos';
  const forte = pecas.tronco === 'forte';
  const cima = L.cima || 'camiseta';
  const baixo = L.baixo || 'calca';
  const vestido = cima === 'vestido';
  const saia = vestido || baixo === 'saia';
  const cor = L.corCima || '#b07bff';
  const cor2 = L.corCima2 || (cima === 'camiseta' || cima === 'moletom' ? cor : shade(cor, -0.12));
  const corB = vestido ? cor : L.corBaixo || '#283272';
  const corB2 = shade(corB, 0.18);
  const manga = MANGA[cima] ?? 'curta';
  const acento = L.corChapeu || '#4DD0FF';
  // o "aceso" do robótico: com destaque claro (amarelo, creme) clarear virava fita adesiva, não luz
  const luz = luma(acento) > 0.6 ? '#7fe8ff' : mix(acento, '#ffffff', 0.25);
  const braco: Record<'L' | 'R', Braco> = { L: pecas.bracoE ?? 'padrao', R: pecas.bracoD ?? 'padrao' };
  const perna: Record<'L' | 'R', Perna> = { L: pecas.pernaE ?? 'padrao', R: pecas.pernaD ?? 'padrao' };
  // prótese: a escolha da pessoa; sem ela, lâmina de corrida na roupa de esporte e haste no resto
  const lamina = pecas.protese
    ? pecas.protese === 'lamina'
    : cima === 'regata' || cima === 'top' || ['short', 'legging', 'bermuda'].includes(baixo);

  // perna de brinquedo: com a perna inteira a pedra boiava longe dos pés (o vão lia defeito). O joelho e o
  // pé sobem no osso e o quadril desce junto (o pé continua no chão, as poses e o drop do motor também)
  const dL = (M.LT + M.LS) * (1 - PERNA);
  M.LT *= PERNA;
  M.LS *= PERNA;
  M.hipY -= dL;
  M.alturaDePe -= dL;
  // o braço acompanha (com o comprido a mão chegava no joelho); o IK do gole lê M.LU e o osso do punho
  M.LU *= BRACO;
  M.LF *= BRACO;
  for (const S of ['L', 'R'] as const) {
    rig['kn' + S].position.y = -M.LT;
    rig['ft' + S].position.y = -M.LS;
    rig['el' + S].position.y = -M.LU;
    rig['wr' + S].position.y = -M.LF;
  }

  const P = pedra(M, forte, !soltos);
  const peito = grp(rig.spine, 0, 0, 0, 'peito');
  rig.peito = peito;

  // ---------------- base do pescoço saindo da gola de verdade
  // Um pouco mais larga e mais baixa que a do corpo humano: lê como o começo do pescoço e o alto dos
  // ombros (o decote da pessoa), não como um toco. O pé dela fica dentro da pedra e a junção é a gola.
  const altN = 0.06;
  const largN = 1.1;
  const nr = (M.neckR / c.engrossa) * largN;
  const domo = (h: number) => (h < 0 ? nr * (1 + 0.04 * clamp(-h / 0.05, 0, 1)) : h >= altN ? 0 : nr * Math.sqrt(1 - (h / altN) ** 2));
  let yGola = P.yt - 0.02,
    yBase = yGola - altN;
  for (let k = 1; k >= 0.6; k -= 0.02) {
    // a gola: onde a pedra tem k × o raio do pescoço
    let y = P.yt;
    while (y > P.yb && P.r(y) < k * nr) y -= 0.0005;
    const yB = y - altN * Math.sqrt(Math.max(0, 1 - k * k));
    let ok = true;
    for (let yy = y + 0.001; yy < P.yt; yy += 0.002) if (P.r(yy) > domo(yy - yB) - 0.002) ok = false;
    for (let yy = yB - 0.05; yy < y - 0.004; yy += 0.002) if (P.r(yy) < domo(yy - yB) + 0.002) ok = false;
    if (ok) {
      yGola = y;
      yBase = yB;
      break;
    }
  }
  const base = baseDoPescoco(K, M, peito, pele, { engrossa: c.engrossa, y: yBase, altura: altN, largura: largN });
  // a seção da base acompanha a da pedra: a gola fica num plano só (sem a pele sobrar na frente)
  base.scale.z = P.kz;

  // ---------------- alturas da roupa
  const fBarra = BARRA[cima] ?? 0.36;
  const yHem = P.yb + P.H * fBarra;
  const yCos = cima === 'top' ? P.yb + P.H * 0.42 : yHem;
  const vGola = P.vDeY(yGola);
  // fundo do decote medido PELA SUPERFÍCIE (no forte, de topo largo e chato, medir em altura abria um prato de pele)
  const decF = cima === 'regata' || cima === 'top' ? 0.165 : cima === 'blusa' ? 0.12 : 0.145;
  const tinta: Tinta = {
    cima,
    baixo,
    cor,
    cor2,
    corB,
    corB2,
    pele,
    vHem: vestido ? 0.001 : P.vDeY(yHem),
    vCos: vestido ? 0.001 : P.vDeY(yCos),
    vGola,
    vDecF: vGola - decF / P.tot,
    vDecB: vGola - 0.095 / P.tot,
  };
  const geo = loft((v, u, o) => P.sec(P.yDeV(v), (u - 0.5) * TAU, 0, o), 64, 72, { baixo: true, cima: true });
  const seixo = K.mesh(geo, '#ffffff', { map: texPedra(tinta), corBase: cor });
  seixo.name = 'seixo';
  peito.add(seixo);

  // barra (e o cós do top curto), gola
  const corBarra = cima === 'moletom' || cima === 'jaqueta' ? shade(cor, -0.06) : shade(cor, -0.03);
  if (!vestido) peito.add(anelSecao(K, (t, o) => P.sec(yHem + 0.002, t, 0.003, o), 0.011, corBarra));
  if (cima === 'top') peito.add(anelSecao(K, (t, o) => P.sec(yCos, t, 0.003, o), 0.01, shade(corB, -0.06)));
  if (!DECOTE.has(cima)) {
    const corGola = cima === 'camiseta' || cima === 'manga-longa' ? (cor2 !== cor ? cor2 : shade(cor, -0.08)) : shade(cor, -0.1);
    peito.add(anelSecao(K, (t, o) => P.sec(yGola - 0.004, t, 0.005, o), cima === 'moletom' ? 0.016 : 0.012, corGola));
  }
  if (cima === 'camisa' || cima === 'jaqueta' || cima === 'blazer') {
    // gola virada: duas abas assentadas na pedra, abrindo pros lados
    for (const s of [-1, 1]) {
      const aba = K.caixa(0.085, 0.05, 0.014, 0.008, cima === 'blazer' ? shade(cor, -0.06) : shade(cor, -0.04));
      const g = pousa(P, new THREE.Group(), yGola - 0.028, s * 0.42, 0.01);
      aba.rotation.z = s * 0.5;
      g.add(aba);
      peito.add(g);
    }
  }
  if (cima === 'moletom') {
    // capuz caído nas costas e os cordões na frente
    const capuz = K.esfera(P.R * 0.62, 0.085, 0.045, shade(cor, -0.03));
    peito.add(pousa(P, new THREE.Group(), yGola - 0.075, Math.PI, 0.02).add(capuz));
    for (const s of [-1, 1]) {
      const g = pousa(P, new THREE.Group(), yGola - 0.05, s * 0.3, 0.01);
      g.add(at(K.capsula(0.008, 0.07, '#f4f5ff', { ol: false }), 0, -0.02, 0));
      g.add(at(K.esfera(0.012, 0.017, 0.012, shade(cor, 0.25), { ol: false }), 0, -0.07, 0.002));
      peito.add(g);
    }
  }

  // ---------------- saia e vestido: um sino que sai da barra e passa um pouco do fundo da pedra
  let rSaia: ((y: number) => number) | null = null;
  let zSaia: ((y: number) => number) | null = null;
  if (saia) {
    const yTop = vestido ? P.yb + P.H * 0.4 : yHem + 0.01;
    const yFim = P.yb - 0.07;
    // envoltória (a saia nunca entra na pedra) + a abertura do sino
    const env = (y: number) => {
      let m = 0;
      for (let yy = y; yy <= yTop; yy += 0.01) m = Math.max(m, P.r(yy));
      return Math.max(m, P.r(yTop));
    };
    const abre = (y: number) => 0.3 * Math.max(0, yTop - 0.02 - y);
    rSaia = (y: number) => (y > yTop || y < yFim ? 0 : env(y) + 0.008 + abre(y));
    zSaia = (y: number) => (y > yTop || y < yFim ? 0 : env(y) * P.kz + 0.008 + abre(y));
    const corS = vestido ? cor : corB;
    const sec = (y: number, th: number, o: THREE.Vector3) => {
      const e = env(y);
      const a = abre(y) + 0.008;
      return o.set((e + a) * Math.sin(th), y, (e * P.kz + a) * Math.cos(th));
    };
    const sk = K.mesh(
      loft((v, u, o) => sec(lerp(yFim, yTop, v), (u - 0.5) * TAU, o), 24, 56),
      '#ffffff',
      {
        map: canvasTex(512, 256, (g, W, H) => {
          g.fillStyle = corS;
          g.fillRect(0, 0, W, H);
          g.fillStyle = shade(corS, -0.05);
          for (let x = 0; x < W; x += W / 14) g.fillRect(x, H * 0.25, 3, H);
          pontilhado(g, 0, H - 16, W, H - 16, costura(corS), 2, 6);
        }),
        side: THREE.DoubleSide,
        corBase: corS,
      },
    );
    peito.add(sk);
    peito.add(anelSecao(K, (t, o) => sec(yFim + 0.004, t, o), 0.011, shade(corS, -0.07)));
    if (vestido) peito.add(anelSecao(K, (t, o) => sec(yTop - 0.004, t, o), 0.009, cor2 !== cor ? cor2 : shade(cor, -0.1)));
  }

  // ---------------- ombros
  // A folga entre a mão e a pedra vem de onde o ombro fica, NÃO de abrir o braço: o motor soma M.abd em
  // toda pose, e com ele grande o braço erguido (acenar, comemorar, pular) passava por cima da cabeça.
  // Então a abertura fica pequena e fixa, e cada ombro vai pra fora até a mão solta guardar um VÃO da
  // pedra (e o braço unido passar o cotovelo com folga). No unido, uma ponte de macarrão liga a pedra
  // ao ombro.
  const rBr = 0.044 * M.kw;
  const rPe = M.rA + 0.012;
  const grosso = (S: 'L' | 'R') => (braco[S] === 'forte' ? 1.65 : 1);
  const yS = M.shY - 0.035;
  const ABD = 0.04;
  // o volume do corpo num y (espaço da espinha): a pedra e, se houver, o sino da saia
  const largura = (y: number) => Math.max(y > P.yb && y < P.yt ? P.r(y) : 0, rSaia ? rSaia(y) : 0);
  const fundura = (y: number) => Math.max(y > P.yb && y < P.yt ? P.r(y) * P.kz : 0, zSaia ? zSaia(y) : 0);
  /**
   * O ponto (x, y, z) está a pelo menos `f` do corpo? Devolve o menor q das seções vizinhas (a seção num
   * y' a dy de distância conta engordada por √(f² − dy²): o volume "pedra + bola de raio f", que
   * arredonda o topo e o fundo). q ≥ 1 = fora.
   */
  const qCorpo = (x: number, y: number, z: number, f: number) => {
    let q = Infinity;
    for (let i = -8; i <= 8; i++) {
      const dy = (f * i) / 8;
      const w = largura(y + dy);
      if (w <= 0) continue;
      const e = Math.sqrt(Math.max(0, f * f - dy * dy));
      q = Math.min(q, (x / (w + e)) ** 2 + (z / (fundura(y + dy) + e)) ** 2);
    }
    return q;
  };
  /** quanto afastar o ponto do eixo da pedra (no plano xz) pra ele ficar a `f` do corpo; 1 = já está */
  const escalaFora = (x: number, y: number, z: number, f: number) => {
    if (Math.hypot(x, z) < 1e-4) return 1;
    let s = 1;
    for (let i = 0; i < 4; i++) {
      const q = qCorpo(s * x, y, s * z, f);
      if (q >= 1) break;
      s *= 1.002 / Math.sqrt(q);
    }
    return s;
  };
  // ponto do braço esquerdo na pose (ombro em x0; o motor soma a abertura ABD no z do ombro)
  const _qa = new THREE.Quaternion(),
    _qb = new THREE.Quaternion(),
    _e = new THREE.Euler(),
    _cot = new THREE.Vector3();
  type V3 = [number, number, number];
  const pontoBraco = (x0: number, sh: V3, el: V3, d: number, o: THREE.Vector3) => {
    _qa.setFromEuler(_e.set(sh[0], sh[1], sh[2] + ABD));
    if (d <= M.LU) return o.set(0, -d, 0).applyQuaternion(_qa).add(_cot.set(x0, yS, 0));
    _qb.setFromEuler(_e.set(el[0], el[1], el[2]));
    return o
      .set(0, -(d - M.LU), 0)
      .applyQuaternion(_qb)
      .add(_cot.set(0, -M.LU, 0))
      .applyQuaternion(_qa)
      .add(_cot.set(x0, yS, 0));
  };
  // as poses em que o braço passa mais perto da pedra: o repouso (com a respiração) guarda o VÃO; o
  // balanço de andar e de correr só não pode encostar (no unido, só a mão: o braço é do tubo)
  const POSES: [V3, V3, boolean][] = [
    [[0, 0, 0.135], [-0.12, 0, 0], true],
    [[0.8, 0, 0.2], [-1.35, 0, 0], false],
    [[-0.8, 0, 0.2], [-1.35, 0, 0], false],
    [[0.4, 0, 0.1], [-0.32, 0, 0], false],
    [[-0.4, 0, 0.1], [-0.5, 0, 0], false],
  ];
  // o punho flutuante do soltos (raio, quanto sobe acima do punho): a braçadeira, a munhequeira, a manga
  const punhoSolto = (S: 'L' | 'R'): [number, number] =>
    !soltos ? [0, 0] : braco[S] === 'robotico' ? [0.066, 0.1] : braco[S] === 'forte' ? [0.088, 0.1] : manga === 'longa' ? [0.058, 0.06] : [0, 0];
  const ombroX = (S: 'L' | 'R') => {
    const k = braco[S] === 'forte' ? (soltos ? MAO_FORTE : 1.25) : 1;
    const rMao = 0.06 * k;
    const LT = M.LU + M.LF;
    const [rPu, hPu] = punhoSolto(S);
    const p = new THREE.Vector3();
    for (let x0 = P.r(yS); x0 < 0.6; x0 += 0.002) {
      let ok = true;
      for (const [sh, el, repouso] of POSES) {
        // no balanço a mão vai fechada ou com o objeto: o punho fica ~0,03 pro lado da palma e a mão em
        // volta de uma garrafa, mais ~0,03 (a pegada do objeto não cresce no forte). No unido o ombro
        // abre mais 0,012 sem custo (a ponte só cresce) e o balanço com garrafa não encosta
        const vao = repouso ? (soltos ? VAO : 0.012) : 0.045 + 0.03 * k + (soltos ? 0 : 0.012);
        for (let d = !repouso ? LT : soltos ? LT - hPu : M.LU * 0.85; d <= LT + 0.16 && ok; d += 0.01) {
          pontoBraco(x0, sh, el, d, p);
          // (o braço forte unido tem o calombo: +20% no meio do braço)
          const f = d >= LT ? rMao + vao : soltos ? rPu + vao : rBr * grosso(S) * (braco[S] === 'forte' ? 1.2 : 1) + 0.01;
          if (qCorpo(p.x, p.y, p.z, f) < 1) ok = false;
        }
        if (!ok) break;
      }
      if (ok) return x0;
    }
    return 0.6;
  };
  const xOmbro = { L: ombroX('L'), R: ombroX('R') };
  for (const S of ['L', 'R'] as const) rig['sh' + S].position.x = (S === 'L' ? 1 : -1) * xOmbro[S];
  M.shY = yS;
  M.shX = Math.max(xOmbro.L, xOmbro.R);
  // (saia e vestido: o motor abre +0,17 depois de montar; aqui a folga já conta o sino, então desconta)
  M.abd = ABD;

  // ---------------- braços
  for (const S of ['L', 'R'] as const) {
    const s = S === 'L' ? 1 : -1;
    const sh = rig['sh' + S],
      el = rig['el' + S],
      wr = rig['wr' + S];
    const tipo = braco[S];
    const g = grosso(S);
    if (soltos) {
      // o punho flutuante vai preso à mão (gira com ela): a manga comprida, a munhequeira do forte, o metal do robótico
      const [rPu] = punhoSolto(S);
      if (tipo === 'robotico') {
        // braçadeira de dois segmentos com a faixa acesa SALTADA entre eles (recolhida, ela sumia)
        wr.add(K.mesh(torno(perfilTampa(0.062, -0.012, 0.03, 0.002, 0.01), 22, 8), METAL, { metal: true }));
        wr.add(K.mesh(torno(perfilTampa(0.058, 0.046, 0.1), 22, 12), METAL, { metal: true }));
        wr.add(at(K.mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.03, 26), luz, { basic: true }), 0, 0.038, 0));
        wr.add(anel(K, 0.063, 0.007, JUNTA, -0.006, { ol: false }));
      } else if (tipo === 'forte') {
        // munhequeira larga e alta em dois tons (na manga comprida, o punho da manga, grosso): com a mão
        // maior, é ela que diz "forte" de longe
        const corP = manga === 'longa' ? cor : acento;
        wr.add(K.mesh(torno(perfilTampa(rPu, -0.015, 0.1, 0.004, 0.45), 24, 14), corP, { corBase: corP }));
        const faixa = manga === 'longa' ? shade(cor, -0.12) : '#f4f5ff';
        wr.add(at(K.mesh(new THREE.CylinderGeometry(rPu + 0.004, rPu + 0.004, 0.026, 26, 1, true), faixa, { side: THREE.DoubleSide }), 0, 0.03, 0));
      } else if (manga === 'longa') {
        const corP = cima === 'moletom' || cima === 'jaqueta' ? shade(cor, -0.05) : cor;
        const p = K.mesh(torno(perfilTampa(rPu, -0.01, 0.06), 22, 14), '#ffffff', {
          map: canvasTex(128, 64, (gg, W, H) => canelado(gg, 0, H, W, corP, 8)),
          corBase: corP,
        });
        wr.add(p);
      }
      // relógio: sem punho, uma pulseira FECHADA encostada na mão (um anel em volta do vazio lia alfinete)
      if (S === 'L' && L.pulso === 'relogio') {
        if (rPu > 0) relogio(K, wr, rPu, 0.012);
        else {
          wr.add(K.mesh(torno(perfilTampa(0.052, -0.012, 0.032, 0.002, 0.3), 22, 12), '#2b3050'));
          const vis = K.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 24), '#ffc83d', { metal: true });
          vis.rotation.z = Math.PI / 2;
          vis.position.set(0.055, 0.008, 0);
          wr.add(vis);
        }
      }
      continue;
    }
    // ---- unidos: macarrão
    const r = rBr * g;
    // a ponte, da lateral da pedra até o ombro (parada: o braço gira na bola da ponta dela)
    {
      const ombro = new THREE.Vector3(s * xOmbro[S], yS, 0);
      const dentro = new THREE.Vector3(s * (P.r(yS) - r * 0.8), yS, 0);
      const manga0 = manga !== 'nenhuma' && tipo !== 'robotico';
      const rp = tipo === 'robotico' ? r * 0.9 : manga0 ? r + 0.009 : r;
      const geoP = new THREE.CapsuleGeometry(rp, Math.max(1e-3, ombro.distanceTo(dentro)), 6, 16);
      const ponte = tipo === 'robotico' ? K.mesh(geoP, JUNTA) : manga0 ? K.mesh(geoP, cor, { corBase: cor }) : K.pele(geoP, pele, 'braco' + S);
      ponte.position.copy(ombro).add(dentro).multiplyScalar(0.5);
      ponte.rotation.z = Math.PI / 2;
      peito.add(ponte);
    }
    // forte: tubo bem mais grosso com um calombo redondo no braço e outro menor no antebraço (lê de
    // frente: com 16% o calombo sumia na silhueta)
    const inch = tipo === 'forte' ? 0.28 : 0;
    const pU: Perfil = perfilMembro(0, r, -M.LU, r * (tipo === 'forte' ? 0.94 : 1), inch ? [{ t: 0.35, r: r * (1 + inch) }, { t: 0.66, r: r * (1 + inch * 0.5) }] : []);
    const pF: Perfil = perfilMembro(0, r * (tipo === 'forte' ? 0.94 : 1), -M.LF, r * (tipo === 'forte' ? 0.88 : 0.94), inch ? [{ t: 0.35, r: r * 1.18 }] : []);
    if (tipo === 'robotico') {
      sh.add(at(K.esfera(r * 1.12, r * 1.12, r * 1.12, JUNTA), 0, 0, 0));
      sh.add(K.mesh(torno(perfilMembro(-0.02, r * 0.92, -M.LU + 0.02, r * 0.86), 20, 24), METAL, { metal: true }));
      for (const f of [0.38, 0.62]) sh.add(anel(K, r * 0.9 + 0.003, 0.006, JUNTA, -M.LU * f, { ol: false }));
      el.add(at(K.esfera(r * 1.06, r * 1.06, r * 1.06, JUNTA), 0, 0, 0));
      const ar = brilho(K, r * 1.1, 0.0075, luz, 0);
      ar.rotation.set(0, Math.PI / 2, 0);
      el.add(ar);
      el.add(K.mesh(torno(perfilMembro(-0.02, r * 0.86, -M.LF + 0.01, r * 0.78), 20, 24), METAL, { metal: true }));
      el.add(tubo(K, new THREE.Vector3(s * r * 0.84, -M.LF * 0.28, 0), new THREE.Vector3(s * r * 0.8, -M.LF * 0.7, 0), 0.0085, luz, { basic: true }));
      el.add(anel(K, r * 0.82, 0.009, JUNTA, -M.LF + 0.012, { ol: false }));
    } else {
      sh.add(K.pele(torno(pU, 22, 30), pele, 'braco' + S, { ol: manga !== 'longa' }));
      el.add(K.pele(torno(pF, 22, 26), pele, 'ante' + S, { ol: manga !== 'longa' }));
    }
    // mangas (no robótico a comprida vai arregaçada no cotovelo: o metal aparece)
    if (manga !== 'nenhuma') {
      const longa = manga === 'longa' && tipo !== 'robotico';
      const corte = manga === 'curta' ? -M.LU * 0.46 : longa ? -M.LU - 1 : -M.LU + 0.03;
      const base0 = tipo === 'robotico' ? perfilMembro(0, r * 1.05, -M.LU, r) : pU;
      sh.add(K.mesh(torno(cascaPerfil(base0, 0.009, corte, longa ? 0 : 0.004), 22, 26), cor, { side: THREE.DoubleSide, corBase: cor }));
      if (!longa) {
        const yb = corte;
        sh.add(anel(K, raioEm(base0, yb) + 0.012, tipo === 'robotico' ? 0.016 : 0.01, shade(cor, -0.06), yb + 0.004));
      } else {
        const yP = -M.LF + 0.035;
        el.add(K.mesh(torno(cascaPerfil(pF, 0.009, yP, 0.004), 22, 24), cor, { side: THREE.DoubleSide, corBase: cor }));
        el.add(anel(K, raioEm(pF, yP) + 0.013, 0.012, shade(cor, -0.08), yP + 0.006));
      }
    }
    if (S === 'L' && L.pulso === 'relogio') relogio(K, el, r + (manga === 'longa' ? 0.02 : 0.006), -M.LF + 0.045);
  }

  // ---------------- pernas e pés
  montaPes(K, M, L, rig, pele);
  for (const S of ['L', 'R'] as const) {
    const hp = rig['hip' + S],
      kn = rig['kn' + S],
      ft = rig['ft' + S];
    const tipo = perna[S];
    const pe = ft.getObjectByName('pe');
    if (pe && (tipo === 'robotica' || (tipo === 'protese' && lamina))) pe.parent!.remove(pe);
    else if (pe && tipo === 'forte') pe.scale.setScalar(1.18 * (soltos ? 1.24 : 1.14));
    if (tipo === 'robotica') peRobo(K, M, ft, luz);
    const calca = CALCA_LONGA.has(baixo) && !saia;
    if (soltos) {
      if (tipo === 'protese') protese(K, M, kn, lamina, acento, true, rPe);
      else if (tipo === 'robotica') {
        // um toco de canela em metal logo acima da junta do tornozelo (a barra da "calça" do robô)
        kn.add(K.mesh(torno(perfilTampa(0.05, -M.LS + 0.04, -M.LS + 0.1), 22, 14), METAL, { metal: true }));
        kn.add(anel(K, 0.051, 0.008, JUNTA, -M.LS + 0.07, { ol: false }));
      } else if (calca || tipo === 'forte') {
        // a barra da calça: um anel aberto assentado na gola do calçado (no osso da canela, segue a perna
        // que não está lá). Fechada em cúpula ela lia "chapéu" no tênis. No forte o calçado é maior: a
        // barra sobe e alarga junto (senão some dentro do cabedal) e ganha a faixa clara; sem calça ela
        // vira a tornozeleira na cor de destaque — a mesma família da munhequeira do braço forte.
        const f = tipo === 'forte';
        const r = (baixo === 'legging' || !calca ? M.rA + 0.016 : M.rA + 0.026) * (f ? 1.42 : 1);
        const h = (!calca ? 0.05 : baixo === 'legging' ? 0.032 : baixo === 'jeans' ? 0.05 : 0.045) * (f ? 1.5 : 1);
        const y0 = -M.LS - 0.008 + (f ? 0.03 : 0);
        const corH = !calca ? acento : baixo === 'jeans' ? shade(corB, 0.12) : corB;
        kn.add(K.mesh(torno(perfilBarra(r, y0, y0 + h), 24, 8), corH, { side: THREE.DoubleSide, corBase: corH }));
        if (f) kn.add(at(K.mesh(new THREE.CylinderGeometry(r + 0.007, r + 0.007, h * 0.3, 26, 1, true), '#f4f5ff', { side: THREE.DoubleSide }), 0, y0 + h * 0.5, 0));
        else if (baixo === 'pijama') kn.add(anel(K, r + 0.004, 0.008, shade(corB, -0.08), y0 + h * 0.5, { ol: false }));
      }
      continue;
    }
    // ---- unidos
    const k = tipo === 'forte' ? 1.45 : 1;
    const r = rPe * k;
    const inch = tipo === 'forte' ? 0.22 : 0;
    // a coxa forte (com o calombo) encostava na outra: o quadril dela abre o que ela engrossou
    if (tipo === 'forte') hp.position.x += (S === 'L' ? 1 : -1) * (r * (1 + inch) - rPe) * 0.6;
    const pT: Perfil = perfilMembro(0, r, -M.LT, r * (tipo === 'forte' ? 0.94 : 1), inch ? [{ t: 0.35, r: r * (1 + inch) }, { t: 0.7, r: r * (1 + inch * 0.5) }] : []);
    const pS: Perfil = perfilMembro(0, r * (tipo === 'forte' ? 0.94 : 1), -M.LS, r * (tipo === 'forte' ? 0.86 : 1), inch ? [{ t: 0.3, r: r * (1 + inch * 0.6) }] : []);
    if (tipo === 'robotica') {
      hp.add(K.mesh(torno(perfilMembro(0, r * 0.92, -M.LT + 0.02, r * 0.84), 20, 24), METAL, { metal: true }));
      for (const f of [0.45, 0.68]) hp.add(anel(K, r * 0.88 + 0.003, 0.006, JUNTA, -M.LT * f, { ol: false }));
      kn.add(at(K.esfera(r * 1.02, r * 1.02, r * 1.02, JUNTA), 0, 0, 0));
      const ar = brilho(K, r * 1.06, 0.0075, luz, 0);
      ar.rotation.set(0, Math.PI / 2, 0);
      kn.add(ar);
      kn.add(K.mesh(torno(perfilMembro(-0.02, r * 0.84, -M.LS + 0.01, r * 0.72), 20, 24), METAL, { metal: true }));
      kn.add(tubo(K, new THREE.Vector3(0, -M.LS * 0.25, r * 0.82), new THREE.Vector3(0, -M.LS * 0.68, r * 0.74), 0.0085, luz, { basic: true }));
    } else {
      hp.add(K.pele(torno(pT, 22, 30), pele, 'coxa' + S, { ol: saia || !calca }));
      if (tipo === 'protese') protese(K, M, kn, lamina, acento, false, r);
      else kn.add(K.pele(torno(pS, 22, 30), pele, 'canela' + S, { ol: saia || !calca }));
    }
    if (saia) continue;
    // calça: na prótese e na robótica ela vai arregaçada até o joelho (a peça aparece)
    const curta = !calca || tipo === 'protese' || tipo === 'robotica';
    const baseT = tipo === 'robotica' ? perfilMembro(0, r * 1.02, -M.LT, r) : pT;
    if (!calca) {
      const yB = -M.LT * (baixo === 'bermuda' ? 0.78 : 0.4);
      hp.add(K.mesh(torno(cascaPerfil(baseT, 0.01, yB, 0.004), 22, 26), corB, { side: THREE.DoubleSide, corBase: corB }));
      hp.add(anel(K, raioEm(baseT, yB) + 0.014, 0.01, shade(corB, -0.07), yB + 0.004));
    } else if (curta) {
      const yB = -M.LT + 0.02;
      hp.add(K.mesh(torno(cascaPerfil(baseT, 0.01, yB, 0.006), 22, 26), corB, { side: THREE.DoubleSide, corBase: corB }));
      hp.add(anel(K, raioEm(baseT, yB) + 0.016, 0.017, shade(corB, 0.1), yB + 0.01));
    } else {
      hp.add(K.mesh(torno(cascaPerfil(pT, 0.01, -M.LT - 1, 0), 22, 28), corB, { corBase: corB }));
      const yB = -M.LS + 0.025;
      kn.add(K.mesh(torno(cascaPerfil(pS, 0.01, yB, 0.01), 22, 26), corB, { side: THREE.DoubleSide, corBase: corB }));
      if (baixo === 'jeans') kn.add(anel(K, raioEm(pS, yB) + 0.02, 0.016, shade(corB, 0.12), yB + 0.012));
      else if (baixo !== 'legging') kn.add(anel(K, raioEm(pS, yB) + 0.016, 0.009, shade(corB, -0.06), yB));
    }
  }

  // ---------------- o gole (e todo alvo de IK) contorna a pedra
  // O motor leva a mão da pose até a boca em reta, com um arco de 0,14 pra frente: a fundura do peito
  // humano. A pedra é funda (R·kz ≈ 0,2) e, na subida, a mão e o copo atravessavam ela. O único ponto do
  // motor que lê o alvo do braço é o ikBraco, pela spine.worldToLocal: aqui a pedra empurra pra FRENTE o
  // alvo que cair perto dela (a folga da mão, e a do copo em pé acima dela). O empurrão nasce em zero na
  // mão onde a pose deixou (senão o braço pularia no 1º quadro do gole) e chega inteiro em 0,12 de
  // caminho. Pedido de conserto limpo no relatório: um gancho afastaAlvo no contrato do corpo novo.
  let maosR: { L: MaoRig; R: MaoRig } | null = null;
  const w2l = rig.spine.worldToLocal.bind(rig.spine);
  const _c = new THREE.Vector3();
  rig.spine.worldToLocal = (v: THREE.Vector3) => {
    const p = w2l(v);
    if (!maosR || p.z < -0.05) return p;
    let d = Infinity;
    for (const S of ['L', 'R'] as const) {
      const m = maosR[S];
      _c.copy(centroPunho(m.atual !== 'nada' ? PEGADAS[m.atual].rg : 0.012)).applyMatrix4(m.mao.matrixWorld);
      d = Math.min(d, w2l(_c).distanceTo(p));
    }
    const peso = smooth(0.0, 0.09, d);
    if (peso <= 0) return p;
    // a folga é medida onde a mão VAI parar, não no alvo: o IK resolve com o punho pendurado e depois o
    // motor gira o punho pro copo ficar em pé — o centro da mão sobe ~0,11 e volta ~0,1 pro corpo
    // (medido no gole inteiro, nos dois troncos). O empurrão é RADIAL (do eixo da pedra pra fora): do
    // lado ele abre a mão, na frente ele adianta — a mão sobe contornando a pedra.
    const fx = p.x - Math.sign(p.x) * GIRO_X,
      fy = p.y + GIRO_Y,
      fz = p.z + GIRO_Z;
    let s = escalaFora(fx, fy, fz, FOLGA_IK);
    for (const dy of [0.06, 0.13, 0.2]) s = Math.max(s, escalaFora(fx, fy + dy, fz, FOLGA_COPO));
    if (s > 1) {
      p.x += (s - 1) * fx * peso;
      p.z += (s - 1) * fz * peso;
    }
    return p;
  };

  const corMaoL = braco.L === 'robotico' ? METAL : corMao;
  const corMaoR = braco.R === 'robotico' ? METAL : corMao;
  return {
    corMaoL,
    corMaoR,
    depois(maos) {
      maosR = maos;
      for (const S of ['L', 'R'] as const) {
        const m = maos[S];
        // forte: só a luva vazia cresce. A pegada do objeto fica 1:1 (os dedos são do raio do objeto) e
        // o objeto também (o IK mede o punho sem escala)
        if (braco[S] === 'forte') for (const g of [m.aberta, m.espalmada, m.punho]) g.scale.multiplyScalar(soltos ? MAO_FORTE : 1.25);
        if (braco[S] === 'robotico') maoRobo(K, m, luz);
      }
      // rabo do bicho: nasce nas costas da pedra (e não da pelve humana, que ficaria dentro dela), mais
      // curto — com a perna de brinquedo o tufo encostava no chão e lia uma terceira perna
      const rabo = rig.hips.getObjectByName('rabo');
      if (rabo) {
        const vaca = L.bicho?.especie === 'vaca';
        const yR = vaca ? P.yb + 0.42 * P.H : rabo.position.y - M.waistY;
        rabo.position.y = yR + M.waistY;
        rabo.position.z = P.sec(yR, Math.PI, 0).z + 0.02;
        if (vaca) rabo.scale.setScalar(0.52);
      }
    },
  };
}

/** relógio: pulseira e mostrador dourado do lado de fora do pulso esquerdo */
function relogio(K: Kit, pai: THREE.Object3D, r: number, y: number) {
  pai.add(anel(K, r + 0.004, 0.011, '#2b3050', y, { ol: false }));
  const vis = K.mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 24), '#ffc83d', { metal: true });
  vis.rotation.z = Math.PI / 2;
  vis.position.set(r + 0.01, y, 0);
  pai.add(vis);
}

/**
 * Pé robótico no lugar do calçado (mesma escala e mesmo chão do montaPes): calcanhar e peito do pé em
 * metal, separados por uma junta escura, a biqueira também articulada, sola escura e um filete aceso.
 * Lê "máquina" pelo recorte em segmentos, não por detalhe miúdo.
 */
function peRobo(K: Kit, M: Medidas, ft: THREE.Object3D, luz: string) {
  const fh = M.footH;
  const sola0 = grp(ft, 0, -fh, 0, 'pe');
  sola0.scale.setScalar(1.18);
  const g = grp(sola0, 0, fh, 0);
  g.add(at(K.caixa(0.122, 0.026, 0.24, 0.012, JUNTA), 0, -fh + 0.013, 0.036));
  // calcanhar
  g.add(at(K.caixa(0.11, 0.07, 0.1, 0.03, METAL, { metal: true }), 0, -fh + 0.058, -0.02));
  // peito do pé e biqueira (dois segmentos, junta escura no meio)
  g.add(at(K.caixa(0.112, 0.056, 0.075, 0.024, METAL, { metal: true }), 0, -fh + 0.052, 0.07));
  g.add(at(K.caixa(0.104, 0.044, 0.06, 0.02, METAL, { metal: true }), 0, -fh + 0.045, 0.135));
  for (const z of [0.033, 0.106]) g.add(at(K.caixa(0.1, 0.036, 0.012, 0.005, JUNTA, { ol: false }), 0, -fh + 0.046, z));
  // filete aceso dos dois lados
  for (const s of [-1, 1]) g.add(tubo(K, new THREE.Vector3(s * 0.057, -fh + 0.045, -0.04), new THREE.Vector3(s * 0.057, -fh + 0.045, 0.02), 0.0075, luz, { basic: true }));
  // tornozelo: junta escura com o anel aceso
  g.add(at(K.esfera(0.042, 0.036, 0.042, JUNTA), 0, -0.002, -0.006));
  const b = brilho(K, 0.044, 0.008, luz, -0.002);
  b.position.z = -0.006;
  g.add(b);
}

/**
 * Prótese abaixo do joelho, no osso do joelho (kn: joelho na origem, tornozelo em −LS). UNIDA: encaixe
 * na cor da pessoa (com bolinhas: lúdico, não hospitalar), adaptador escuro e a lâmina de corrida em "J"
 * (sem calçado) ou a haste de metal até o calçado. SOLTA: só a parte de baixo, flutuando como o pé.
 */
function protese(K: Kit, M: Medidas, kn: THREE.Object3D, lamina: boolean, cor: string, solta: boolean, rK: number) {
  const LS = M.LS;
  let y1: number;
  const chao = -LS - M.footH;
  if (solta) {
    // SOLTA: um encaixe curto e reto (um disco de cantos redondos, em carbono, com o anel na cor da
    // pessoa e o liner aparecendo em cima), uma junta escura e a peça de baixo. Afunilado e de bolinhas
    // ele lia taça/copo em cima do tênis. A haste sobe mais (o metal tem que aparecer).
    const yTop = chao + (lamina ? 0.25 : 0.36);
    y1 = yTop - 0.058;
    const rr = rK * 0.9 + 0.01;
    kn.add(K.mesh(torno(perfilTampa(rr * 0.84, yTop - 0.02, yTop + 0.02, 0, 0.95), 22, 12), LINER));
    const perfil: Perfil = [
      { y: y1, r: 0 },
      { y: y1 + 0.003, r: rr * 0.62 },
      { y: y1 + 0.012, r: rr * 0.94 },
      { y: y1 + 0.024, r: rr },
      { y: yTop - 0.006, r: rr },
      { y: yTop, r: rr * 0.97 },
      { y: yTop + 0.002, r: rr * 0.88 },
    ];
    kn.add(K.mesh(torno(perfil, 28, 18), CARBONO, { side: THREE.DoubleSide }));
    kn.add(anel(K, rr + 0.003, 0.0105, cor, y1 + 0.03));
    kn.add(at(K.esfera(0.03, 0.022, 0.03, CARBONO), 0, y1 - 0.008, 0));
    // a lâmina solta: o J mais fundo e mais grosso de perfil (é de perfil que ela se lê); de frente ela
    // continua uma fita, não uma bota
    if (lamina) laminaJ(K, kn, y1 - 0.012, chao, cor, 1.9, 0.021, 1.3);
    else {
      const fim = -LS + 0.02;
      const h = y1 - 0.025 - fim;
      kn.add(at(K.mesh(new THREE.CylinderGeometry(0.019, 0.019, h, 16), METAL, { metal: true }), 0, (y1 - 0.025 + fim) / 2, 0));
      kn.add(anel(K, 0.024, 0.008, cor, (y1 + fim) / 2));
      kn.add(at(K.esfera(0.03, 0.025, 0.03, CARBONO), 0, fim + 0.008, 0));
    }
    return;
  }
  const tex = canvasTex(256, 128, (c, W, H) => {
    c.fillStyle = cor;
    c.fillRect(0, 0, W, H);
    c.fillStyle = shade(cor, 0.18);
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.arc((i + (j % 2) * 0.5) * (W / 10), H * (0.2 + j * 0.18), 5, 0, TAU);
        c.fill();
      }
    c.fillStyle = shade(cor, -0.14);
    c.fillRect(0, H * 0.88, W, H * 0.12);
  });
  kn.add(
    K.mesh(
      torno(
        [
          { y: -0.06, r: rK * 1.08 + 0.01 },
          { y: -0.04, r: rK * 1.1 + 0.01 },
          { y: 0.035, r: rK * 1.07 + 0.008 },
          { y: 0.05, r: rK * 1.02 + 0.004 },
        ],
        24,
        8,
      ),
      LINER,
      { side: THREE.DoubleSide },
    ),
  );
  const y0 = -0.045;
  y1 = -Math.max(0.12, 0.46 * LS);
  const perfil: Perfil = [
    { y: y1 - 0.02, r: 0 },
    { y: y1 - 0.012, r: 0.03 },
    { y: y1 + 0.02, r: 0.05 },
    { y: -0.24 * LS, r: rK * 0.95 + 0.012 },
    { y: -0.1 * LS, r: rK * 1.12 + 0.014 },
    { y: y0, r: rK * 1.16 + 0.016 },
    { y: y0 + 0.012, r: rK * 1.1 + 0.012 },
  ];
  kn.add(K.mesh(torno(perfil, 28, 20), '#ffffff', { map: tex, corBase: cor, side: THREE.DoubleSide }));
  const ad = K.mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.045, 18), CARBONO);
  ad.position.y = y1 - 0.028;
  kn.add(ad);
  if (!lamina) {
    const fim = -LS + 0.02;
    const h = y1 - 0.05 - fim;
    const haste = K.mesh(new THREE.CylinderGeometry(0.017, 0.017, h, 16), METAL, { metal: true });
    haste.position.y = (y1 - 0.05 + fim) / 2;
    kn.add(haste);
    kn.add(at(K.esfera(0.029, 0.025, 0.029, CARBONO), 0, fim + 0.008, 0));
    return;
  }
  laminaJ(K, kn, y1 - 0.04, chao, cor, 2.8, 0.015);
}

/** lâmina de corrida: placa curva em J (fina na dobra, larga de lado), a ponta apoiada no chão à frente */
function laminaJ(K: Kit, pai: THREE.Object3D, y0: number, chao: number, cor: string, sx: number, raio: number, arco = 1) {
  const sp = y0 - chao;
  const pts = [
    new THREE.Vector3(0, y0, 0.0),
    new THREE.Vector3(0, y0 - 0.3 * sp, -0.03 * arco),
    new THREE.Vector3(0, chao + 0.36 * sp, -0.05 * arco),
    new THREE.Vector3(0, chao + 0.07, -0.012 * arco),
    new THREE.Vector3(0, chao + 0.022, 0.07 * arco),
    new THREE.Vector3(0, chao + 0.016, 0.15 * arco),
  ];
  const lam = K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, raio, 10), CARBONO);
  lam.scale.x = sx;
  pai.add(lam);
  const sola = K.caixa(Math.max(0.06, 0.075 * (sx / 2.8)), 0.016, 0.1, 0.007, cor);
  sola.position.set(0, chao + 0.008, 0.115 * arco);
  pai.add(sola);
}

/**
 * A mão do braço robótico: metal de verdade (o mesmo acabamento da braçadeira), uma junta escura
 * atravessando os nós dos dedos e um ponto aceso no dorso — sem isso, pequena, ela lia "luva cinza".
 * A mão que segura objeto é montada pelo motor depois (na troca de objeto), na cor da mão do corpo:
 * a troca do Map de pegadas é interceptada pra ela nascer igual (pedido de conserto limpo no relatório:
 * a cor da mão por lado no motor). Só as malhas da MÃO estão na pegada; o objeto fica na porta.
 */
function maoRobo(K: Kit, m: MaoRig, luz: string) {
  const mat = K.mat(METAL, { metal: true });
  const pinta = (o: THREE.Object3D) =>
    o.traverse((x) => {
      const ms = x as THREE.Mesh;
      if (ms.isMesh && !ms.userData.outline && !ms.userData.robo) ms.material = mat;
    });
  const marca = (ms: THREE.Mesh) => {
    ms.userData.robo = true;
    return ms;
  };
  /** o ponto aceso (com um aro escuro) assentado no dorso: +X local = pra fora da mão */
  const led = (pai: THREE.Object3D, x: number, y: number, rz = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    g.rotation.z = rz;
    g.add(marca(at(K.esfera(0.007, 0.024, 0.024, JUNTA, { ol: false }), -0.002, 0, 0)));
    g.add(marca(at(K.esfera(0.008, 0.016, 0.016, luz, { basic: true }), 0.001, 0, 0)));
    pai.add(g);
  };
  /** o dorso da mão fechada (a esfera de raio x 0,04 em props.ts): o ponto mais de fora dele */
  const dorso = (g: THREE.Object3D) => {
    for (const c of g.children) {
      const ms = c as THREE.Mesh;
      if (ms.isMesh && ms.geometry.type === 'SphereGeometry' && Math.abs(ms.scale.x - 0.04) < 1e-6) return ms;
    }
    return null;
  };
  const ledNoDorso = (g: THREE.Object3D) => {
    const d = dorso(g);
    if (!d) return;
    const a = d.rotation.z;
    led(g, d.position.x + 0.04 * Math.cos(a), d.position.y + 0.04 * Math.sin(a), a);
  };
  pinta(m.aberta);
  pinta(m.espalmada);
  pinta(m.punho);
  // aberta (a palma vai num grupo girado) e espalmada: a junta nos nós e o ponto no dorso (+X)
  for (const h of [m.aberta.children[0], m.espalmada]) {
    if (!h) continue;
    h.add(marca(at(K.caixa(0.06, 0.022, 0.13, 0.008, JUNTA), -0.002, -0.088, 0)));
    led(h, 0.024, -0.045);
  }
  ledNoDorso(m.punho);
  const veste = (v: THREE.Object3D) => {
    pinta(v);
    ledNoDorso(v);
    K.contornoTudo(v);
  };
  m.pegas.forEach(veste);
  const orig = m.pegas.set.bind(m.pegas);
  m.pegas.set = (k, v) => {
    veste(v);
    return orig(k, v);
  };
}
