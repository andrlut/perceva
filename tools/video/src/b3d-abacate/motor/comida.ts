// Personagens de COMIDA — o corpo É o alimento (abacate; brócolis como 2º da família).
// Mesmo rig (juntas, IK, pegada, gole), mesmas poses (ANIM) e objetos (props.ts), mesmos pés e mãos;
// braços e pernas curtos e finos ("de borracha") na cor `pele` do look. O rosto é o MESMO sistema de
// expressões em textura (rosto.ts → pintaRosto), pintado num decalque PLANO (mapaPlano) em vez do
// decalque esférico da cabeça.
//
// Espaço: tudo aqui é no espaço da ESPINHA (origem no quadril: waistY = 0). O corpo do alimento é um
// loft de seção elíptica: meia-largura W(y) (y local do corpo: 0 = polo de baixo, H = polo de cima),
// profundidade da frente dF·W e de trás dB·W, centro deslocado em z por z0. O corpo é rígido e vai na
// espinha; a cabeça não existe — o motor soma metade da rotação de pescoço+cabeça da pose na espinha
// (o abacate inteiro acena com o corpo, olha pros lados, joga pra trás no gole).
import * as THREE from 'three';
import type { Look } from './tipos';
import { Kit, TAU, canvasTex, grp, lerp, loft, perfilMembro, shade, smooth, torno } from './kit';
import { CORPOS, medidas, type Medidas } from './corpo';
import { BOCA_PITCH, mapaPlano, normExpr, pintaRosto, type Cabeca, type Pinta } from './rosto';

export const ehComida = (L: Pick<Look, 'especie'>) => L.especie === 'abacate' || L.especie === 'brocolis';

/** gerador determinístico (a textura é a mesma em todo quadro e em toda máquina) */
function rnd(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** pera: círculo grande embaixo (R1), pequeno em cima (R2) e uma ponte suave entre os dois equadores */
function pera(H: number, R1: number, R2: number) {
  const c1 = R1,
    c2 = H - R2;
  return (y: number) => {
    if (y <= 0 || y >= H) return 0;
    if (y < c1) return Math.sqrt(Math.max(0, R1 * R1 - (y - c1) ** 2));
    if (y > c2) return Math.sqrt(Math.max(0, R2 * R2 - (y - c2) ** 2));
    return lerp(R1, R2, smooth(c1, c2, y));
  };
}

export type Forma = {
  especie: 'abacate' | 'brocolis';
  /** abacate cortado ao meio: frente = polpa (plana-abaulada), costas = casca, quina no corte */
  metade: boolean;
  H: number;
  W: (y: number) => number;
  Wmax: number;
  dF: number;
  dB: number;
  /** base do corpo no espaço da espinha */
  y0: number;
  z0: number;
  /** centro do rosto (y do corpo), "raio" do rosto (escala das feições) e escala do olho */
  rosto: { y: number; R: number; olho: number };
  ombro: { y: number; z: number; x: number };
  /** braço e antebraço (o abacate precisa de braço comprido: a boca fica no meio do corpo) */
  braco: [number, number];
  /** coxa e canela */
  perna: [number, number];
  /** caroço (abacate cortado): centro (y do corpo) e raio */
  caroco: { y: number; r: number };
  /** o que passa do polo de cima (cabo, coroa do brócolis) */
  topo: number;
  /** meia-largura que conta pra câmera (a coroa do brócolis é mais larga que o talo) */
  largura: number;
  cores: { casca: string; polpa: string; polpa2: string; polpa3: string; caroco: string; tintaSobr: string };
};

export function formaDe(L: Look): Forma {
  if (L.especie === 'brocolis') {
    // talo curto e um pouco mais largo embaixo (fica em pé), coroa GRANDE: a coroa é a identidade
    const H = 0.66;
    return {
      especie: 'brocolis',
      metade: false,
      H,
      W: pera(H, 0.235, 0.215),
      Wmax: 0.235,
      dF: 0.88,
      dB: 0.88,
      y0: -0.07,
      z0: 0,
      rosto: { y: 0.37, R: 0.265, olho: 1.2 },
      ombro: { y: 0.23, z: 0, x: 0.95 },
      braco: [0.15, 0.14],
      perna: [0.19, 0.19],
      caroco: { y: 0, r: 0 },
      topo: 0.5,
      largura: 0.47,
      cores: { casca: '#c9e391', polpa: '#c9e391', polpa2: '#c9e391', polpa3: '#c9e391', caroco: '#3f7f2e', tintaSobr: '#2c5a1c' },
    };
  }
  const H = 1.14;
  const metade = L.corte !== 'inteiro';
  return {
    especie: 'abacate',
    metade,
    H,
    W: pera(H, 0.41, 0.285),
    Wmax: 0.41,
    dF: metade ? 0.3 : 0.78,
    dB: metade ? 0.8 : 0.78,
    y0: -0.08,
    z0: metade ? 0.1 : 0,
    rosto: { y: 0.795, R: 0.335, olho: 1.18 },
    ombro: { y: 0.56, z: metade ? 0.08 : 0, x: 0.97 },
    braco: [0.225, 0.2],
    perna: [0.15, 0.15],
    caroco: { y: 0.355, r: 0.158 },
    topo: 0.07,
    largura: 0.41,
    cores: { casca: metade ? '#3e6a24' : '#4d7f2c', polpa: '#eef0a8', polpa2: '#c6de72', polpa3: '#8fbf3c', caroco: '#8a552a', tintaSobr: '#4a2c16' },
  };
}

/** ponto da superfície do corpo (espaço da espinha); th = 0 é a frente (+Z); `off` = folga pra fora */
function secao(F: Forma, y: number, th: number, off: number, o: THREE.Vector3) {
  const w = F.W(y);
  const s = Math.sin(th),
    c = Math.cos(th);
  const d = (c >= 0 ? F.dF : F.dB) * w;
  return o.set((w + off) * s, F.y0 + y, F.z0 + (d + off) * c);
}
/** meia-largura do corpo numa profundidade z (pra braço não entrar no corpo) */
function xNaProfundidade(F: Forma, y: number, z: number) {
  const w = F.W(y);
  if (w <= 0) return 0;
  const d = (z >= F.z0 ? F.dF : F.dB) * w;
  const q = (z - F.z0) / Math.max(1e-6, d);
  return Math.abs(q) >= 1 ? 0 : w * Math.sqrt(1 - q * q);
}

/**
 * Medidas do rig pra um corpo de comida: pernas e braços curtos e finos, quadril dentro do corpo
 * (a coxa nasce escondida), ombro na lateral (um pouco atrás do corte no abacate cortado), e a
 * abdução mínima pro braço pendurado não entrar na barriga.
 */
export function medidasComida(F: Forma): Medidas {
  const base = medidas(CORPOS.esguio, 3.1);
  const footH = 0.085;
  const [LT, LS] = F.perna,
    hipPivY = -0.02;
  const hipY = footH + LS + LT - hipPivY;
  const rT0 = 0.058,
    rK = 0.05,
    rA = 0.045;
  const rS = 0.047,
    rE = 0.041,
    rW = 0.037;
  const [LU, LF] = F.braco;
  const pBraco = perfilMembro(0, rS, -LU, rE, [{ t: 0.5, r: (rS + rE) / 2 }]);
  const pAnte = perfilMembro(0, rE, -LF, rW, [{ t: 0.5, r: (rE + rW) / 2 }]);
  const pCoxa = perfilMembro(0, rT0, -LT, rK, [{ t: 0.5, r: (rT0 + rK) / 2 }]);
  const pCanela = perfilMembro(0, rK, -LS, rA, [{ t: 0.5, r: (rK + rA) / 2 }]);
  const shY = F.y0 + F.ombro.y;
  const shX = F.W(F.ombro.y) * F.ombro.x;
  // abdução: o menor ângulo em que o braço (e a mão no fim) passa por fora do corpo
  let abd = 0;
  for (let a = 0; a <= 1.4; a += 0.01) {
    let ok = true;
    for (let d = 0.05; d <= LU + LF + 0.08; d += 0.015) {
      const x = shX + d * Math.sin(a),
        y = shY - d * Math.cos(a);
      const folga = d > LU + LF ? 0.075 : rE + 0.02;
      if (x - folga < xNaProfundidade(F, y - F.y0, F.ombro.z)) {
        ok = false;
        break;
      }
    }
    if (ok) {
      abd = a;
      break;
    }
  }
  // as poses já abrem o braço ~0,12 (repouso)
  abd = Math.max(0, abd - 0.1);
  const neckY = F.y0 + F.rosto.y;
  const alturaDePe = hipY + F.y0 + F.H + F.topo;
  return {
    ...base,
    footH,
    LS,
    LT,
    rT0,
    rK,
    rA,
    hipPivY,
    hipX: F.especie === 'brocolis' ? 0.1 : 0.12,
    hipY,
    waistY: 0,
    shY,
    shX,
    LU,
    LF,
    rS,
    rE,
    rW,
    rD: rS,
    pBraco,
    pAnte,
    pCoxa,
    pCanela,
    abd,
    neckY,
    neckR: 0.05,
    headY: 0,
    hs: 1,
    alturaDePe,
  };
}

// ------------------------------------------------------------------ texturas

/** casca de abacate: verde com pintinhas (o "couro" granulado), sem ruído fino que suja a 72 px */
function texCasca(cor: string, seed: number, k = 1): THREE.CanvasTexture {
  return canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const r = rnd(seed);
    for (let i = 0; i < 700; i++) {
      const x = r() * W,
        y = r() * H,
        rr = (2 + r() * 4.5) * k;
      g.fillStyle = r() < 0.55 ? shade(cor, -0.055 * k) : shade(cor, 0.05 * k);
      g.beginPath();
      g.ellipse(x, y, rr * 1.15, rr, r() * 3, 0, TAU);
      g.fill();
    }
  });
}

/** talo do brócolis: fibras verticais claras */
function texTalo(cor: string): THREE.CanvasTexture {
  return canvasTex(512, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const r = rnd(7);
    // poucas fibras, bem suaves (muita fibra virava salsão)
    for (let i = 0; i < 18; i++) {
      const x = r() * W;
      g.fillStyle = r() < 0.5 ? shade(cor, 0.03) : shade(cor, -0.025);
      g.fillRect(x, 0, 2 + r() * 3, H);
    }
  });
}

/** florete: verde com bolinhas (os botõezinhos do brócolis) */
function texFlorete(cor: string): THREE.CanvasTexture {
  return canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, W, H);
    const r = rnd(11);
    for (let i = 0; i < 260; i++) {
      const x = r() * W,
        y = r() * H,
        rr = 2.5 + r() * 3.5;
      g.fillStyle = r() < 0.5 ? shade(cor, -0.045) : shade(cor, 0.045);
      g.beginPath();
      g.arc(x, y, rr, 0, TAU);
      g.fill();
    }
  });
}

/**
 * Polpa do abacate cortado, em projeção FRONTAL (uv plano): três faixas de toon por dentro do
 * contorno (verde vivo junto da casca → verde-amarelado → manteiga) e a cova do caroço.
 */
function texPolpa(F: Forma, yCaroco: number, rCaroco: number): { tex: THREE.CanvasTexture; ppu: number } {
  const CW = 512,
    CH = Math.round((CW * F.H) / (2 * F.Wmax));
  const ppu = CW / (2 * F.Wmax);
  const tex = canvasTex(CW, CH, (g) => {
    const X = (x: number) => (x + F.Wmax) * ppu,
      Y = (y: number) => (F.H - y) * ppu;
    const contorno = () => {
      g.beginPath();
      const N = 160;
      for (let i = 0; i <= N; i++) {
        const y = (F.H * (1 - Math.cos((Math.PI * i) / N))) / 2;
        const x = X(F.W(y));
        if (i === 0) g.moveTo(x, Y(y));
        else g.lineTo(x, Y(y));
      }
      for (let i = N; i >= 0; i--) {
        const y = (F.H * (1 - Math.cos((Math.PI * i) / N))) / 2;
        g.lineTo(X(-F.W(y)), Y(y));
      }
      g.closePath();
    };
    g.fillStyle = F.cores.polpa3;
    g.fillRect(0, 0, CW, CH);
    g.save();
    contorno();
    g.clip();
    g.fillStyle = F.cores.polpa;
    g.fill();
    // as faixas: traço do contorno (largura 2d = faixa d por dentro)
    g.lineJoin = 'round';
    g.strokeStyle = F.cores.polpa2;
    g.lineWidth = 2 * 0.07 * ppu;
    contorno();
    g.stroke();
    g.strokeStyle = F.cores.polpa3;
    g.lineWidth = 2 * 0.032 * ppu;
    contorno();
    g.stroke();
    // a cova do caroço: anel de polpa mais escura em volta dele
    g.fillStyle = shade(F.cores.polpa, -0.1, 0.05);
    g.beginPath();
    g.ellipse(X(0), Y(yCaroco), rCaroco * 1.2 * ppu, rCaroco * 1.26 * ppu, 0, 0, TAU);
    g.fill();
    g.restore();
  });
  return { tex, ppu };
}

/** UV plano (projeção frontal) numa janela do espaço do corpo */
function uvPlano(geo: THREE.BufferGeometry, F: Forma, x0: number, x1: number, y0: number, y1: number) {
  const P = geo.attributes.position as THREE.BufferAttribute;
  const U = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) U.setXY(i, (P.getX(i) - x0) / (x1 - x0), (P.getY(i) - F.y0 - y0) / (y1 - y0));
  U.needsUpdate = true;
}

// ------------------------------------------------------------------ montagem

export function montaComida(K: Kit, M: Medidas, F: Forma, L: Look, rig: Record<string, THREE.Object3D>, pele: string): Cabeca {
  const C = F.cores;
  const corpo = grp(rig.spine, 0, 0, 0, 'peito');
  rig.peito = corpo;
  // ombro um pouco atrás do corte (na casca)
  rig.shL.position.z = rig.shR.position.z = F.ombro.z;
  const yOf = (v: number) => (F.H * (1 - Math.cos(Math.PI * v))) / 2;
  let cranio: THREE.Mesh;
  const yCaroco = F.caroco.y,
    rCaroco = F.caroco.r;

  if (F.especie === 'abacate' && F.metade) {
    // ---- polpa (frente, abaulada) + casca (costas) + a borda da casca no corte + caroço
    const { tex } = texPolpa(F, yCaroco, rCaroco);
    const gF = loft((v, u, o) => secao(F, yOf(v), -Math.PI / 2 + u * Math.PI, 0, o), 56, 44, { baixo: true, cima: true });
    uvPlano(gF, F, -F.Wmax, F.Wmax, 0, F.H);
    cranio = K.mesh(gF, '#ffffff', { map: tex, rampa: 'rosto', corBase: C.polpa });
    corpo.add(cranio);
    const gB = loft((v, u, o) => secao(F, yOf(v), Math.PI / 2 + u * Math.PI, 0, o), 56, 44, { baixo: true, cima: true });
    corpo.add(K.mesh(gB, '#ffffff', { map: texCasca(C.casca, 3, 0.8), corBase: C.casca }));
    // borda: um tubo fechado no contorno do corte (passa pelos dois polos)
    const pts: THREE.Vector3[] = [];
    const N = 70;
    for (let i = 0; i <= N; i++) {
      const y = yOf(i / N);
      pts.push(new THREE.Vector3(F.W(y), F.y0 + y, F.z0));
    }
    for (let i = N - 1; i >= 1; i--) {
      const y = yOf(i / N);
      pts.push(new THREE.Vector3(-F.W(y), F.y0 + y, F.z0));
    }
    const borda = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 260, 0.017, 10, true);
    corpo.add(K.mesh(borda, shade(C.casca, -0.02)));
    // caroço: saindo ~55% da polpa, com um brilho
    const zF = F.z0 + F.dF * F.W(yCaroco);
    const car = K.esfera(rCaroco, rCaroco * 1.08, rCaroco * 0.92, C.caroco);
    car.position.set(0, F.y0 + yCaroco, zF - rCaroco * 0.92 * 0.42);
    corpo.add(car);
    const brilho = K.esfera(0.034, 0.022, 0.012, '#fff4e4', { basic: true, ol: false });
    brilho.position.set(-0.062, F.y0 + yCaroco + 0.075, car.position.z + rCaroco * 0.92 * 0.83);
    brilho.rotation.set(-0.5, -0.4, 0.5);
    corpo.add(brilho);
  } else {
    // ---- corpo inteiro (abacate com casca, ou o talo do brócolis)
    // inteiro: pintinha menor e mais calma (a casca é onde o rosto mora — ruído come o rosto a 72 px)
    const tex = F.especie === 'brocolis' ? texTalo(C.casca) : texCasca(C.casca, 5, 0.6);
    const g = loft((v, u, o) => secao(F, yOf(v), (u - 0.5) * TAU, 0, o), 56, 64, { baixo: true, cima: true });
    cranio = K.mesh(g, '#ffffff', { map: tex, rampa: 'corpo', corBase: C.casca });
    corpo.add(cranio);
  }
  cranio.name = 'cranio';

  // ---- topo: cabinho (abacate) ou coroa de floretes (brócolis)
  if (F.especie === 'abacate') {
    const cabo = K.capsula(0.022, 0.035, '#6b4426');
    cabo.position.set(0, F.y0 + F.H + 0.012, F.z0 - (F.metade ? 0.03 : 0));
    cabo.rotation.set(F.metade ? -0.35 : 0, 0, 0.18);
    corpo.add(cabo);
    if (!F.metade) {
      // folhinha: lê "fruta" de longe
      const folha = K.esfera(0.085, 0.014, 0.04, '#6fbf3e');
      folha.position.set(0.075, F.y0 + F.H + 0.05, -0.01);
      folha.rotation.set(0.1, 0.4, 0.5);
      corpo.add(folha);
    }
  } else {
    const verde = '#3f7f2e';
    const tF = texFlorete(verde);
    const cy = F.y0 + F.H + 0.07;
    const flo: [number, number, number, number][] = [
      // [ângulo, raio no anel, altura, raio do florete]
      [0, 0, 0.22, 0.21],
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): [number, number, number, number] => [(i / 8) * TAU + 0.2, 0.3, 0.06 + (i % 2) * 0.035, 0.175]),
      ...[0, 1, 2, 3, 4].map((i): [number, number, number, number] => [(i / 5) * TAU + 0.6, 0.17, 0.26, 0.16]),
      ...[-0.6, 0, 0.6].map((a): [number, number, number, number] => [a, 0.26, -0.05, 0.14]),
    ];
    for (const [a, r, h, rf] of flo) {
      const m = K.mesh(new THREE.SphereGeometry(1, 24, 18), '#ffffff', { map: tF, corBase: verde });
      m.scale.set(rf, rf * 0.92, rf);
      m.position.set(Math.sin(a) * r, cy + h, Math.cos(a) * r * 0.85);
      corpo.add(m);
    }
    // os cabinhos que ligam a coroa ao talo (aparecem entre os floretes de baixo)
    for (const a of [-0.5, 0.5]) {
      const c = K.capsula(0.045, 0.1, shade(C.casca, -0.04));
      c.position.set(Math.sin(a) * 0.12, cy - 0.06, 0.04);
      c.rotation.z = -a * 0.8;
      corpo.add(c);
    }
  }

  // ---- faixa (acessório): um gomo em volta da parte de cima, que nasce e morre na superfície
  if (L.cabeca === 'faixa') {
    // abacate: na testa (perto do topo); brócolis: logo abaixo da coroa
    const yb = F.especie === 'abacate' ? F.H - 0.17 : F.rosto.y + 0.13,
      hb = F.especie === 'abacate' ? 0.036 : 0.03;
    const corF = L.corChapeu ?? '#ff6b7a';
    const g = loft(
      (v, u, o) => {
        const y = yb - hb + 2 * hb * v;
        const q = (y - yb) / hb;
        secao(F, y, (u - 0.5) * TAU, 0.016 * Math.sqrt(Math.max(0, 1 - q * q)) + 0.002, o);
      },
      10,
      64,
    );
    const tx = canvasTex(512, 64, (c, W, H) => {
      c.fillStyle = corF;
      c.fillRect(0, 0, W, H);
      c.fillStyle = '#ffffff';
      c.fillRect(0, H * 0.42, W, H * 0.16);
    });
    corpo.add(K.mesh(g, '#ffffff', { map: tx, side: THREE.DoubleSide, corBase: corF }));
  }

  // ---- braços e pernas: tubos lisos, cor `pele`
  for (const s of [1, -1]) {
    const Lr = s > 0 ? 'L' : 'R';
    rig['sh' + Lr].add(K.mesh(torno(M.pBraco, 18, 24), pele));
    rig['el' + Lr].add(K.mesh(torno(M.pAnte, 18, 22), pele));
    rig['hip' + Lr].add(K.mesh(torno(M.pCoxa, 18, 24), pele));
    rig['kn' + Lr].add(K.mesh(torno(M.pCanela, 18, 24), pele));
  }

  // ---- rosto: decalque PLANO por cima da frente, mesmas expressões da cabeça
  const R = F.rosto.R;
  const meiaL = 0.86 * R,
    fy0 = F.rosto.y - 0.8 * R,
    fy1 = F.rosto.y + 0.62 * R;
  const mapa = mapaPlano(meiaL, fy0, fy1, F.rosto.y, R);
  const gR = loft((v, u, o) => secao(F, lerp(fy0, fy1, v), (u - 0.5) * 2 * 1.38, 0.0035, o), 24, 40);
  uvPlano(gR, F, -meiaL, meiaL, fy0, fy1);
  const pelePinta = F.especie === 'abacate' ? (F.metade ? C.polpa : C.casca) : C.casca;
  const P: Pinta = {
    pele: pelePinta,
    olhos: '#3b2416',
    corCabelo: C.tintaSobr,
    olho: F.rosto.olho,
    tinta: F.especie === 'abacate' && !F.metade ? { sobr: '#14200c', boca: '#ffb0c0', labio: '#ffc2cf', bocaInt: '#3d0c1a', escura: true } : { sobr: C.tintaSobr },
  };
  const cache = new Map<string, THREE.Texture>();
  const texDe = (expr: string | null | undefined, piscar: boolean) => {
    const e = normExpr(expr);
    const key = e + (piscar && e !== 'feliz' ? '|p' : '');
    let t = cache.get(key);
    if (!t) {
      t = pintaRosto(P, e, piscar && e !== 'feliz', mapa);
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      cache.set(key, t);
      K.texs.add(t);
    }
    return t;
  };
  const rosto = K.mesh(gR, '#ffffff', { map: texDe(L.expr, false), transparent: true, ol: false, emissive: 0.16, polyOff: 2, rampa: 'rosto' });
  rosto.renderOrder = 2;
  corpo.add(rosto);
  // marcador da boca (gole): na superfície, onde a boca é pintada
  const boca = new THREE.Object3D();
  boca.name = 'boca';
  secao(F, F.rosto.y + BOCA_PITCH * R, 0, 0, boca.position);
  corpo.add(boca);
  // a "cabeça" do rig: só um referencial no centro do rosto (alvo de IK, direção do olhar)
  const head = grp(rig.neck, 0, 0, 0, 'head');
  return { head, cranio, boca, rosto, texDe, orelhas: [] };
}
