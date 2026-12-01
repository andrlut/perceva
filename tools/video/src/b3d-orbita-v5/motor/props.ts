// Mãos-luva de brinquedo (palma + 4 dedos + polegar, cada um um tubo gordinho com contorno próprio)
// e objetos de mão gordinhos, de tampa grande, proporcionais à mão. A mão FECHADA abraça o objeto de
// verdade: cada dedo é uma faixa que dá a volta no objeto NA ALTURA DELE (o raio do dedo segue o
// perfil do objeto — copo cônico, garrafa de cintura), o polegar fecha por cima do indicador e a palma
// encosta do lado de fora. Abaixo do fundo do objeto o dedo fecha em punho (não flutua no ar).
//
// Referencial da mão ESQUERDA (a direita é o espelho em X): pulso na origem, mão pendendo em −Y,
// palma virada pra −X (pro corpo), polegar pra +Z (frente). O túnel do punho corre em +Z; o
// indicador fica em +Z (do lado do polegar) e o mínimo em −Z.
// Cada objeto é montado no PRÓPRIO referencial: centro da pegada na origem, eixo comprido em +Y.
import * as THREE from 'three';
import type { Prop } from './tipos';
import { Kit, TAU, at, canvasTex, clamp, grp, loft, shade, smooth, torno, type Perfil } from './kit';

export type Pegada = {
  /** raio NOMINAL do túnel do punho (onde a palma fica); os dedos seguem `perfil` */
  rg: number;
  /** direção, no referencial do objeto, que o motor alinha com `eixo` */
  cima: THREE.Vector3;
  /** pra onde `cima` aponta por padrão, no espaço do boneco */
  eixo: THREE.Vector3;
  /** dá pra virar de ponta-cabeça sem diferença (halter) */
  simetrico?: boolean;
  /** do centro da pegada até a ponta que vai na BOCA (tampa, bico, borda, canudo), ao longo de +Y */
  ponta?: number;
  /** raio da borda que encosta no lábio (copo, xícara): o gole põe a boca do copo NA FRENTE da boca */
  borda?: number;
  /** o gole deste objeto: inclinação (rad abaixo da horizontal; negativo = o objeto fica quase em pé,
   *  canudo) e giro (rad: de quão do lado da mão o objeto chega). Sem isso, o que a pose pedir. */
  gole?: {
    incl: number;
    giro?: number;
    /** pra onde vai o cotovelo (espaço da espinha, lado L): copo = baixo e pra fora; garrafa = alto */
    cotovelo?: [number, number, number];
    /** quanto da cabeça pra trás que a pose pede (1 = tudo; copo bebe com a cabeça quase reta) */
    cabeca?: number;
    /** onde a mão pega no gole (o deslize; − = mais pra cima): o copo é pego pelo MEIO, não pelo fundo */
    desliza?: number;
  };
  /** direção do objeto (no referencial dele) que vira pra FRENTE do boneco, girando em volta do eixo (a capa do livro) */
  face?: THREE.Vector3;
  /** quanto o objeto sobe na mão por padrão (a mão pega a parte de BAIXO, sobra objeto à vista em cima) */
  desliza?: number;
  /** até onde o objeto pode deslizar (a mão nunca sai do objeto: o gole pede mais, o copo é curto) */
  faixa?: [number, number];
  /** raio externo do objeto ao longo do eixo dele: [y, r] crescente em y (o dedo encosta aqui) */
  perfil: [number, number][];
  /** dedos: ângulo (graus, em volta do túnel; 0 = +X, 90 = +Y) onde nascem e quanto dão a volta (− = horário) */
  dedos?: [number, number];
  /** polegar: onde nasce e quanto dá a volta */
  polegar?: [number, number];
};

const UP = new THREE.Vector3(0, 1, 0);
const constante = (r: number, a: number, b: number): [number, number][] => [
  [a, r],
  [b, r],
];
// Rodada 3: todo objeto de mão tem ≥ 1,3× a altura do punho e sobra acima E abaixo dele, e uma cor
// que contrasta com qualquer pele (branco, ou uma cor viva da paleta) — nada some na mão.
// Conserto da mão (18/11): rg = o raio do objeto onde a mão pega; perfil = o contorno que os dedos abraçam.
export const PEGADAS: Record<Exclude<Prop, 'nada'>, Pegada> = {
  garrafa: {
    rg: 0.05,
    cima: UP,
    eixo: UP,
    ponta: 0.205,
    faixa: [-0.04, 0.1],
    gole: { incl: 0.85 },
    perfil: [
      [-0.168, 0.03],
      [-0.158, 0.052],
      [-0.14, 0.058],
      [-0.06, 0.058],
      [-0.03, 0.049],
      [0.03, 0.049],
      [0.06, 0.057],
      [0.1, 0.057],
      [0.13, 0.047],
      [0.19, 0.047],
    ],
  },
  copo: {
    rg: 0.058,
    cima: UP,
    eixo: UP,
    ponta: 0.17,
    borda: 0.066,
    gole: { incl: 0.3, giro: 0.04, cotovelo: [0.25, -0.6, 0.75], cabeca: 0.45, desliza: -0.025 },
    desliza: 0.03,
    faixa: [0.0, 0.035],
    perfil: [
      [-0.075, 0.05],
      [-0.063, 0.054],
      [0.164, 0.068],
      [0.17, 0.07],
    ],
  },
  coqueteleira: {
    rg: 0.069,
    cima: UP,
    eixo: UP,
    ponta: 0.235,
    desliza: 0.02,
    gole: { incl: 0.62, giro: 0.16 },
    faixa: [0.0, 0.04],
    perfil: [
      [-0.085, 0.058],
      [-0.076, 0.066],
      [0.105, 0.072],
      [0.11, 0.076],
      [0.148, 0.076],
    ],
  },
  suco: {
    rg: 0.057,
    cima: UP,
    eixo: UP,
    ponta: 0.27,
    desliza: 0.03,
    gole: { incl: -1.15, giro: 0.1, cotovelo: [0.25, -0.6, 0.75], cabeca: 0.1, desliza: 0.0 },
    faixa: [0.0, 0.04],
    perfil: [
      [-0.075, 0.05],
      [-0.063, 0.054],
      [0.184, 0.066],
      [0.19, 0.068],
    ],
  },
  xicara: {
    rg: 0.064,
    cima: UP,
    eixo: UP,
    ponta: 0.12,
    borda: 0.062,
    gole: { incl: 0.3, giro: 0.04, cotovelo: [0.25, -0.6, 0.75], cabeca: 0.45, desliza: 0.0 },
    desliza: 0.04,
    faixa: [0.02, 0.05],
    perfil: [
      [-0.085, 0.054],
      [-0.075, 0.062],
      [0.12, 0.066],
    ],
  },
  planta: {
    rg: 0.057,
    cima: UP,
    eixo: UP,
    desliza: 0.03,
    faixa: [0.0, 0.04],
    perfil: [
      [-0.085, 0.05],
      [0.05, 0.064],
      [0.052, 0.072],
      [0.085, 0.072],
    ],
  },
  // a barra fina: o punho fecha (dedos dão mais volta, polegar por cima dos dedos)
  halter: { rg: 0.021, cima: UP, eixo: new THREE.Vector3(0, 0, 1), simetrico: true, perfil: constante(0.021, -0.053, 0.053), dedos: [-12, -262], polegar: [62, 120] },
  maleta: { rg: 0.016, cima: new THREE.Vector3(0, 0, -1), eixo: UP, perfil: constante(0.016, -0.066, 0.066), dedos: [-12, -262], polegar: [62, 120] },
  // a lombada no túnel e o livro pendurado em −Y da mão: os dedos dão a volta por cima e descem pelo
  // lado de dentro, o polegar desce pelo lado de fora — o vão (embaixo) é por onde a capa sai
  livro: { rg: 0.03, cima: new THREE.Vector3(0, 0, -1), eixo: UP, face: new THREE.Vector3(1, 0, 0), perfil: constante(0.036, -0.15, 0.15), dedos: [10, 222], polegar: [-14, -46] },
};

// ------------------------------------------------------------------ medidas da luva

const LARG = 0.118; // largura da mão (ao longo do túnel)
const N_DEDOS = 4;
const DW = LARG / N_DEDOS; // passo entre os dedos
const DR = 0.0168; // meia-espessura do dedo (radial)
const DZ = DW * 0.57; // meia-largura do dedo (ao longo do túnel): um tico de sobreposição = luva
/** indicador (+Z, junto do polegar) → mínimo (−Z): quanto cada dedo dá a volta e a espessura */
const DEDOS = [
  { volta: 1.0, r: 1.0 },
  { volta: 1.09, r: 1.04 },
  { volta: 1.03, r: 1.0 },
  { volta: 0.86, r: 0.9 },
];
const zDedo = (i: number) => LARG / 2 - DW * (i + 0.5);
export const centroPunho = (rg: number) => new THREE.Vector3(-0.024 - rg * 0.32, -0.082 - rg * 0.62, 0);
const RAD = Math.PI / 180;

/** raio do objeto em y (referencial do objeto); 0 fora dele */
export function raioDoPerfil(perfil: [number, number][], y: number): number {
  if (y < perfil[0][0] || y > perfil[perfil.length - 1][0]) return 0;
  for (let i = 1; i < perfil.length; i++) {
    if (y <= perfil[i][0]) {
      const [y0, r0] = perfil[i - 1],
        [y1, r1] = perfil[i];
      return r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-9, y1 - y0);
    }
  }
  return perfil[perfil.length - 1][1];
}

/**
 * Tubo gordinho de ponta redonda ao longo de uma curva (dedo, polegar): seção elíptica com meia-
 * espessura `rr` e meia-largura `rw` (largura no eixo `W`), as duas pontas fechadas em cúpula, a ponta
 * de cima (o fim da curva) um tico mais cheia — dedo de luva de brinquedo. Uma malha só por dedo:
 * contorno limpo, sem costura.
 */
export function tuboDedo(pts: THREE.Vector3[], W: THREE.Vector3, rr: number, rw: number, cheia = 1.1): THREE.BufferGeometry {
  const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const L = cv.getLength();
  const cap = Math.min(Math.max(rr, rw) * 0.95, L * 0.45);
  const T = new THREE.Vector3(),
    Th = new THREE.Vector3(),
    Wv = new THREE.Vector3(),
    P = new THREE.Vector3();
  return loft(
    (v, u, o) => {
      // amostra mais denso nas pontas (cúpulas redondas)
      const s01 = 0.5 - 0.5 * Math.cos(Math.PI * v);
      const s = s01 * L;
      cv.getPointAt(s01, P);
      cv.getTangentAt(clamp(s01, 0.001, 0.999), T);
      Th.crossVectors(W, T);
      if (Th.lengthSq() < 1e-9) Th.set(1, 0, 0);
      Th.normalize();
      Wv.crossVectors(T, Th).normalize();
      let f = 1;
      if (s < cap) f = Math.sqrt(Math.max(0, 1 - Math.pow((cap - s) / cap, 2)));
      else if (s > L - cap) f = Math.sqrt(Math.max(0, 1 - Math.pow((s - (L - cap)) / cap, 2)));
      f *= 1 + (cheia - 1) * smooth(0.45, 0.85, s / L);
      const th = (u - 0.5) * TAU;
      o.copy(P)
        .addScaledVector(Wv, rw * f * Math.sin(th))
        .addScaledVector(Th, rr * f * Math.cos(th));
    },
    26,
    14,
    { baixo: true, cima: true },
  );
}

/** pontos de um arco em volta do túnel (centro C, raio R, em z), de a0 a a1 (rad) */
const arco = (C: THREE.Vector3, R: number, z: number, a0: number, a1: number, n = 9) => {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push(new THREE.Vector3(C.x + R * Math.cos(a), C.y + R * Math.sin(a), z));
  }
  return out;
};

const ZW = new THREE.Vector3(0, 0, 1);

/** palma de luva: um bloco arredondado do pulso aos nós, um pouco mais fino que largo */
function palma(K: Kit, pele: string) {
  const p = K.caixa(0.05, 0.098, LARG + 0.004, 0.024, pele);
  p.position.set(-0.002, -0.05, 0);
  return p;
}

/**
 * Mão RELAXADA (repouso, andar): palma de luva + 4 dedos juntos, levemente curvos pro lado da
 * palma, polegar ao longo da borda da frente apontando pra BAIXO (de frente ele é um volume com
 * contorno; apontado pra câmera virava argola). A mão gira ~43° pra o DORSO ficar de frente e o
 * polegar pro meio do corpo (como no 2D): de gume, a mão pendurada lia um graveto fino.
 */
export function maoAberta(K: Kit, pele: string): THREE.Group {
  const g = new THREE.Group();
  const h = new THREE.Group();
  h.rotation.y = -0.75;
  g.add(h);
  h.add(palma(K, pele));
  const comp = [0.064, 0.072, 0.067, 0.054];
  DEDOS.forEach((d, i) => {
    const z = zDedo(i) * 0.96;
    const c = comp[i];
    const pts = [new THREE.Vector3(0.0, -0.07, z), new THREE.Vector3(-0.002, -0.09 - c * 0.35, z), new THREE.Vector3(-0.01, -0.092 - c * 0.75, z * 0.98), new THREE.Vector3(-0.024, -0.09 - c, z * 0.96)];
    h.add(K.mesh(tuboDedo(pts, ZW, DR * 0.92 * d.r, DZ * 0.95), pele));
  });
  const pol = [new THREE.Vector3(0.0, -0.022, 0.044), new THREE.Vector3(-0.012, -0.05, 0.066), new THREE.Vector3(-0.022, -0.083, 0.07), new THREE.Vector3(-0.03, -0.102, 0.062)];
  h.add(K.mesh(tuboDedo(pol, new THREE.Vector3(1, 0, 0.4).normalize(), 0.019, 0.019, 1.06), pele));
  return g;
}

/**
 * Mão ESPALMADA (acenar, comemorar, "oi"): a palma de luva aberta, os 4 dedos retos em leque e o
 * polegar bem pra fora — a silhueta de uma mão aberta, que lê de longe.
 */
export function maoEspalmada(K: Kit, pele: string): THREE.Group {
  const g = new THREE.Group();
  g.add(palma(K, pele));
  const ang = [22, 7, -8, -23].map((a) => a * RAD);
  const comp = [0.07, 0.078, 0.072, 0.058];
  DEDOS.forEach((d, i) => {
    const z0 = zDedo(i) * 0.92;
    const dir = new THREE.Vector3(0, -Math.cos(ang[i]), Math.sin(ang[i]));
    const p0 = new THREE.Vector3(0.0, -0.075, z0);
    const p1 = p0.clone().addScaledVector(dir, comp[i] * 0.55);
    const p2 = p0.clone().addScaledVector(dir, comp[i]).add(new THREE.Vector3(-0.008, 0, 0));
    g.add(K.mesh(tuboDedo([p0, p1, p2], new THREE.Vector3(0, Math.sin(ang[i]), Math.cos(ang[i])), DR * 0.9 * d.r, DZ * 0.92), pele));
  });
  const pol = [new THREE.Vector3(-0.002, -0.03, 0.04), new THREE.Vector3(-0.006, -0.045, 0.074), new THREE.Vector3(-0.01, -0.058, 0.1), new THREE.Vector3(-0.014, -0.064, 0.118)];
  g.add(K.mesh(tuboDedo(pol, new THREE.Vector3(1, 0, 0), 0.019, 0.019, 1.06), pele));
  return g;
}

/** a mão fechada: os dedos (pra o motor ajustar o raio de cada um ao perfil, quadro a quadro) */
export type Pega = THREE.Group & { userData: { dedos: { m: THREE.Mesh; R0: number; z: number }[]; pol: { m: THREE.Mesh; R0: number; z: number }; C: THREE.Vector3 } };

/**
 * Mão FECHADA em volta de um objeto (ou punho vazio). Os dedos são faixas que dão a volta em torno do
 * túnel (centro em centroPunho(rg), eixo +Z), cada uma no raio do objeto NA ALTURA dela (o motor
 * reajusta quadro a quadro — `conforma`); o polegar fecha por cima do indicador; a palma (dorso) liga
 * o pulso aos nós, do lado de fora do objeto.
 */
export function maoFechada(K: Kit, pele: string, P: Pick<Pegada, 'rg' | 'perfil' | 'dedos' | 'polegar' | 'desliza'> | null): Pega {
  const g = new THREE.Group() as Pega;
  const rg = P ? P.rg : 0.012;
  const C = centroPunho(rg);
  // objeto grosso (copo, garrafa): os dedos dão ~meia volta e as PONTAS ficam à vista do lado oposto
  // à palma, onde o polegar (que vem pelo outro lado) encontra elas; punho vazio: volta inteira
  const [dI, dV] = P?.dedos ?? (P ? [-14, -192] : [-14, -258]);
  const [pI, pV] = P?.polegar ?? (P ? [64, 128] : [64, 118]);
  const sl = P?.desliza ?? 0;
  const raio = (z: number) => {
    if (!P) return DR * 1.25;
    const r = raioDoPerfil(P.perfil, z - sl);
    return r > 0 ? r + DR * 0.82 : DR * 1.25;
  };
  const dedos: { m: THREE.Mesh; R0: number; z: number }[] = [];
  DEDOS.forEach((d, i) => {
    const z = zDedo(i);
    const R = raio(z);
    const a0 = dI * RAD,
      a1 = (dI + dV * d.volta) * RAD;
    // o arco começa DENTRO da palma (nó) e termina na ponta do dedo
    const pts = arco(new THREE.Vector3(0, 0, 0), R, 0, a0 - Math.sign(dV) * 0.25, a1, 12);
    const m = K.mesh(tuboDedo(pts, ZW, DR * d.r, DZ, 1.12), pele);
    m.position.set(C.x, C.y, z);
    g.add(m);
    dedos.push({ m, R0: R, z });
  });
  // punho VAZIO: o miolo fecha o túnel (de frente ele era um anel com buraco)
  if (!P) {
    const miolo = K.esfera(DR * 1.6, DR * 1.6, LARG * 0.44, pele, {}, 20);
    miolo.position.copy(C);
    g.add(miolo);
  }
  // palma/dorso: do pulso aos nós, do lado de fora do objeto (entre onde nascem os dedos e o polegar)
  const aP = ((dI + pI) / 2) * RAD;
  const Rn = raio(0) + DR * 0.4;
  const nos = new THREE.Vector3(C.x + Rn * Math.cos(aP), C.y + Rn * Math.sin(aP), 0);
  const pulso = new THREE.Vector3(0.004, -0.004, 0);
  const eixo = nos.clone().sub(pulso);
  const meio = pulso.clone().addScaledVector(eixo, 0.55);
  const dorso = K.esfera(0.04, eixo.length() * 0.5 + 0.034, LARG / 2 + 0.006, pele, {}, 28);
  dorso.position.copy(meio);
  dorso.rotation.z = Math.atan2(eixo.y, eixo.x) + Math.PI / 2;
  g.add(dorso);
  // polegar: nasce no dorso (do lado do indicador), dá a volta por cima do objeto e fecha por cima
  // da ponta do indicador
  const zp = LARG / 2 - DW * 0.45;
  const Rp = raio(zp) + DR * 0.9;
  const p0 = pI * RAD,
    p1 = (pI + pV) * RAD;
  const ptsP = [meio.clone().setZ(zp - 0.006), ...arco(new THREE.Vector3(0, 0, 0), Rp, 0, p0, p1, 8).map((q) => q.add(C).setZ(zp))];
  // o polegar é desenhado em coordenadas da mão (a âncora no dorso); fica num grupo no centro C
  const mp = K.mesh(tuboDedo(ptsP.map((q) => q.clone().sub(new THREE.Vector3(C.x, C.y, 0))), ZW, 0.0195, 0.0195, 1.08), pele);
  mp.position.set(C.x, C.y, 0);
  g.add(mp);
  g.userData = { dedos, pol: { m: mp, R0: Rp, z: zp }, C };
  return g;
}

/** ajusta o raio de cada dedo ao perfil do objeto, dado quanto ele deslizou na mão (barato: só escala) */
export function conforma(pega: Pega, P: Pegada, desliza: number) {
  const U = pega.userData;
  if (!U?.dedos) return;
  for (const d of U.dedos) {
    const r = raioDoPerfil(P.perfil, d.z - desliza);
    const R = r > 0 ? r + DR * 0.82 : DR * 1.25;
    const k = R / d.R0;
    d.m.scale.set(k, k, 1);
  }
}

// ------------------------------------------------------------------ objetos

const rotulo = (base: string, faixa: string, desenho: (g: CanvasRenderingContext2D, W: number, H: number) => void) =>
  canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    desenho(g, W, H);
    void faixa;
  });

/** torno com o perfil dado de baixo pra cima, opcionalmente com textura */
const corpoTorno = (K: Kit, p: Perfil, cor: string, map?: THREE.Texture) => K.mesh(torno(p, 32, Math.max(12, p.length * 3)), map ? '#ffffff' : cor, { map: map ?? null });

export function montaProp(K: Kit, id: Prop): THREE.Group {
  const g = new THREE.Group();
  g.name = 'prop:' + id;
  if (id === 'garrafa') {
    const tex = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = '#5fd6ff';
      c.fillRect(0, 0, W, H);
      // rótulo branco na parte de baixo (abaixo da mão)
      const y0 = H * 0.6,
        y1 = H * 0.86;
      c.fillStyle = '#ffffff';
      c.fillRect(0, y0, W, y1 - y0);
      c.fillStyle = '#7b5cff';
      for (const x of [0.25, 0.75]) {
        // gota
        const cx = x * W,
          cy = (y0 + y1) / 2 + 4;
        c.beginPath();
        c.moveTo(cx, cy - 22);
        c.quadraticCurveTo(cx + 15, cy, cx + 13, cy + 8);
        c.arc(cx, cy + 8, 13, 0, Math.PI);
        c.quadraticCurveTo(cx - 15, cy, cx, cy - 22);
        c.fill();
      }
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillRect(W * 0.38, 0, 10, y0 - 6);
    });
    const p: Perfil = [
      { y: -0.17, r: 0 },
      { y: -0.168, r: 0.03 },
      { y: -0.158, r: 0.052 },
      { y: -0.14, r: 0.058 },
      { y: -0.06, r: 0.058 },
      { y: -0.03, r: 0.049 },
      { y: 0.03, r: 0.049 },
      { y: 0.06, r: 0.057 },
      { y: 0.1, r: 0.057 },
      { y: 0.13, r: 0.045 },
      { y: 0.148, r: 0.034 },
      { y: 0.152, r: 0 },
    ];
    g.add(corpoTorno(K, p, '#5fd6ff', tex));
    // tampa grande
    const tp: Perfil = [
      { y: 0.14, r: 0 },
      { y: 0.14, r: 0.046 },
      { y: 0.19, r: 0.047 },
      { y: 0.2, r: 0.04 },
      { y: 0.205, r: 0 },
    ];
    g.add(corpoTorno(K, tp, '#f4f5ff'));
    const alca = K.toro(0.022, 0.008, '#f4f5ff', {}, TAU, 8, 20);
    alca.position.set(0, 0.215, 0);
    g.add(alca);
  } else if (id === 'halter') {
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 18), '#c9ccdc', { metal: true }), 0, 0, 0));
    for (const s of [-1, 1]) {
      const anilha: Perfil = [
        { y: -0.03, r: 0 },
        { y: -0.03, r: 0.07 },
        { y: -0.022, r: 0.086 },
        { y: 0.022, r: 0.086 },
        { y: 0.03, r: 0.07 },
        { y: 0.03, r: 0 },
      ];
      const a = K.mesh(torno(anilha, 36, 14), '#3a3d52');
      a.position.y = s * 0.098;
      g.add(a);
      const aro = K.toro(0.06, 0.009, '#ff8a3d', { ol: false });
      aro.rotation.x = Math.PI / 2;
      aro.position.y = s * 0.13;
      g.add(aro);
      g.add(at(K.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 18), '#9aa0c4'), 0, s * 0.062, 0));
    }
  } else if (id === 'copo') {
    // copo de agua "de vidro": corpo claro azulado, agua azul ate 3/4, brilho vertical, borda clara.
    // A mao pega o terco de baixo; sobra copo acima (e um pouco abaixo) do punho.
    const y0 = -0.075,
      y1 = 0.17;
    const p: Perfil = [
      { y: y0, r: 0 },
      { y: y0, r: 0.05 },
      { y: y0 + 0.012, r: 0.054 },
      { y: y1 - 0.006, r: 0.068 },
      { y: y1, r: 0.07 },
      { y: y1 - 0.004, r: 0.062 },
      { y: y1 - 0.03, r: 0 },
    ];
    const agua = 0.74; // fracao da altura com agua
    const tex = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = '#eaf7ff';
      c.fillRect(0, 0, W, H);
      const yA = H * (1 - agua);
      const gr = c.createLinearGradient(0, yA, 0, H);
      gr.addColorStop(0, '#8fdcff');
      gr.addColorStop(1, '#4fbcf2');
      c.fillStyle = gr;
      c.fillRect(0, yA, W, H - yA);
      c.fillStyle = '#c9eeff';
      c.fillRect(0, yA - 5, W, 7);
      c.fillStyle = 'rgba(255,255,255,0.8)';
      c.fillRect(W * 0.58, H * 0.06, 12, H * 0.82);
      c.fillRect(W * 0.64, H * 0.12, 5, H * 0.6);
    });
    g.add(corpoTorno(K, p, '#eaf7ff', tex));
    g.add(at(K.mesh(new THREE.CircleGeometry(0.064, 28), '#5cc8ff', { ol: false }), 0, y0 + (y1 - y0) * agua + 0.004, 0, -Math.PI / 2));
  } else if (id === 'coqueteleira') {
    // coqueteleira de whey: corpo LARGO e baixo, tampa de rosca com bico e tampinha, laranja inteira
    // (uma garrafa estreita azul lia como refrigerante/cerveja)
    const cor = '#ff8a3d',
      cor2 = '#e8681c';
    const tex = canvasTex(256, 256, (c, W, H) => {
      c.fillStyle = cor;
      c.fillRect(0, 0, W, H);
      // escala de medida (tracos brancos) e o "po" no fundo
      c.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 5; i++) c.fillRect(W * 0.66, H * (0.16 + i * 0.12), i % 2 ? 14 : 24, 4);
      c.fillStyle = '#fff1df';
      c.fillRect(0, H * 0.86, W, H * 0.14);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(W * 0.3, H * 0.08, 10, H * 0.7);
    });
    const p: Perfil = [
      { y: -0.085, r: 0 },
      { y: -0.085, r: 0.058 },
      { y: -0.076, r: 0.066 },
      { y: 0.11, r: 0.072 },
      { y: 0.118, r: 0.068 },
      { y: 0.112, r: 0 },
    ];
    g.add(corpoTorno(K, p, cor, tex));
    const tampa: Perfil = [
      { y: 0.105, r: 0 },
      { y: 0.105, r: 0.076 },
      { y: 0.148, r: 0.076 },
      { y: 0.17, r: 0.058 },
      { y: 0.176, r: 0 },
    ];
    g.add(corpoTorno(K, tampa, cor2));
    // bico (no centro, pra a ponta ir na boca) e a tampinha
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.05, 16), cor2), 0, 0.2, 0));
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 16), '#fff1df'), 0, 0.229, 0));
    const ala = K.toro(0.028, 0.009, cor2, {}, Math.PI, 8, 16);
    ala.position.set(0.05, 0.176, 0);
    g.add(ala);
  } else if (id === 'suco') {
    // copo alto: vidro claro na base e na borda, suco laranja no meio, canudo listrado e rodela
    const y0 = -0.075,
      y1 = 0.19;
    const p: Perfil = [
      { y: y0, r: 0 },
      { y: y0, r: 0.05 },
      { y: y0 + 0.012, r: 0.054 },
      { y: y1 - 0.006, r: 0.066 },
      { y: y1, r: 0.068 },
      { y: y1 - 0.004, r: 0.06 },
      { y: y1 - 0.03, r: 0 },
    ];
    g.add(
      corpoTorno(
        K,
        p,
        '#ffa51f',
        canvasTex(128, 128, (c, W, H) => {
          c.fillStyle = '#fff6e8';
          c.fillRect(0, 0, W, H);
          const gr = c.createLinearGradient(0, H * 0.14, 0, H * 0.94);
          gr.addColorStop(0, '#ffb02e');
          gr.addColorStop(1, '#ff8a1f');
          c.fillStyle = gr;
          c.fillRect(0, H * 0.14, W, H * 0.8);
          c.fillStyle = '#ffd27a';
          c.fillRect(0, H * 0.14, W, 4);
          c.fillStyle = 'rgba(255,255,255,0.55)';
          c.fillRect(W * 0.6, H * 0.18, 6, H * 0.66);
        }),
      ),
    );
    g.add(at(K.mesh(new THREE.CircleGeometry(0.06, 28), '#ffc46b', { ol: false }), 0, y1 - 0.034, 0, -Math.PI / 2));
    // canudo listrado (a ponta e a "boca" do suco)
    const can = K.mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.2, 12),
      '#ffffff',
      {
        map: canvasTex(32, 128, (c, W, H) => {
          c.fillStyle = '#ffffff';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#ff4f6d';
          for (let y = 0; y < H; y += 24) c.fillRect(0, y, W, 12);
        }),
      },
    );
    can.position.set(-0.012, 0.17, 0.0);
    can.rotation.z = 0.12;
    g.add(can);
    // rodela de laranja na borda
    const rod = K.mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.014, 24, 1, false, 0, Math.PI), '#ffb43d');
    rod.position.set(0.062, y1 - 0.004, 0);
    rod.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    g.add(rod);
  } else if (id === 'xicara') {
    // caneca branca alta com faixa violeta: a mao pega embaixo, a alca fica pra FORA (+X), acima do punho
    const p: Perfil = [
      { y: -0.085, r: 0 },
      { y: -0.085, r: 0.054 },
      { y: -0.075, r: 0.062 },
      { y: 0.12, r: 0.066 },
      { y: 0.124, r: 0.06 },
      { y: 0.105, r: 0 },
    ];
    g.add(
      corpoTorno(
        K,
        p,
        '#f4f5ff',
        canvasTex(128, 128, (c, W, H) => {
          c.fillStyle = '#f7f7ff';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#7b5cff';
          c.fillRect(0, H * 0.12, W, H * 0.12);
          c.fillStyle = '#ffc83d';
          c.beginPath();
          c.arc(W * 0.75, H * 0.42, 7, 0, TAU);
          c.fill();
        }),
      ),
    );
    g.add(at(K.mesh(new THREE.CircleGeometry(0.058, 28), '#6b3a22', { ol: false }), 0, 0.112, 0, -Math.PI / 2));
    const asa = K.toro(0.036, 0.012, '#f4f5ff', {}, Math.PI * 1.2, 8, 20);
    asa.position.set(0.068, 0.07, 0);
    asa.rotation.set(0, 0, -Math.PI * 0.6);
    g.add(asa);
  } else if (id === 'planta') {
    // vaso BRANCO com faixa terracota (marrom sumia na mao) e folhas grandes
    const vaso: Perfil = [
      { y: -0.085, r: 0 },
      { y: -0.085, r: 0.05 },
      { y: 0.05, r: 0.064 },
      { y: 0.052, r: 0.072 },
      { y: 0.085, r: 0.072 },
      { y: 0.085, r: 0.062 },
      { y: 0.07, r: 0 },
    ];
    g.add(
      corpoTorno(
        K,
        vaso,
        '#f4f5ff',
        canvasTex(128, 128, (c, W, H) => {
          c.fillStyle = '#f6f4ff';
          c.fillRect(0, 0, W, H);
          c.fillStyle = '#e0784e';
          c.fillRect(0, 0, W, H * 0.22);
        }),
      ),
    );
    g.add(at(K.mesh(new THREE.CircleGeometry(0.064, 24), '#5a3a2a', { ol: false }), 0, 0.074, 0, -Math.PI / 2));
    g.add(at(K.capsula(0.009, 0.09, '#3dbb6c'), 0, 0.13, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4;
      const f = K.esfera(0.034, 0.075, 0.014, i % 2 ? '#3dd68c' : '#2fbf75', {}, 16);
      f.position.set(Math.cos(a) * 0.045, 0.15 + (i % 2) * 0.035, Math.sin(a) * 0.045);
      f.rotation.set(0, -a, 0.95);
      g.add(f);
    }
  } else if (id === 'maleta') {
    // alça no túnel (eixo Y), postes descendo pra +Z, a maleta pendurada em +Z
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 14), '#4a2f1a'), 0, 0, 0));
    for (const s of [-1, 1]) {
      const p = K.capsula(0.014, 0.03, '#4a2f1a');
      p.position.set(0, s * 0.062, 0.03);
      p.rotation.x = Math.PI / 2;
      g.add(p);
    }
    const caixa = K.caixa(0.075, 0.27, 0.19, 0.022, '#9a6332');
    caixa.position.set(0, 0, 0.145);
    g.add(caixa);
    for (const s of [-1, 1]) for (const x of [-1, 1]) g.add(at(K.caixa(0.012, 0.03, 0.022, 0.004, '#ffc83d', { ol: false, metal: true }), x * 0.04, s * 0.07, 0.07));
  } else if (id === 'livro') {
    // livro GRANDE de capa clara: lombada no tunel (eixo Y), o livro pendurado em +Z, capa virada pra +X
    // (o motor gira o punho pra capa olhar pra frente do boneco; de lado ele era so um gume)
    const capa = K.caixa(0.064, 0.3, 0.25, 0.014, '#fff0c9');
    capa.position.set(0, 0, 0.105);
    g.add(capa);
    const folhas = K.caixa(0.05, 0.28, 0.235, 0.006, '#ffffff', { ol: false });
    folhas.position.set(0, 0, 0.114);
    g.add(folhas);
    // lombada violeta e titulo
    g.add(at(K.caixa(0.068, 0.3, 0.04, 0.01, '#7b5cff'), 0, 0, 0.0));
    for (const s of [-1, 1]) {
      g.add(at(K.caixa(0.004, 0.2, 0.05, 0.002, '#7b5cff', { ol: false }), s * 0.033, 0, 0.13));
      g.add(at(K.caixa(0.004, 0.14, 0.014, 0.002, '#ffc83d', { ol: false }), s * 0.033, 0, 0.18));
    }
  }
  K.contornoTudo(g);
  return g;
}

export type MaoRig = {
  /** grupo da mão (espelhado no lado direito) */
  mao: THREE.Group;
  /** mão relaxada (repouso) */
  aberta: THREE.Group;
  /** mão espalmada (acenar, comemorar) */
  espalmada: THREE.Group;
  /** punho vazio (pra correr etc.) */
  punho: THREE.Group;
  /** porta-objeto: no centro do túnel, girado pro eixo do objeto (+Y) virar o túnel (+Z) */
  porta: THREE.Group;
  pegas: Map<string, Pega>;
  props: Map<Prop, THREE.Group>;
  atual: Prop;
};

export function montaMao(K: Kit, wr: THREE.Object3D, lado: 'L' | 'R', pele: string): MaoRig {
  const mao = grp(wr, 0, 0, 0, 'mao' + lado);
  if (lado === 'R') mao.scale.x = -1;
  const aberta = maoAberta(K, pele);
  mao.add(aberta);
  const espalmada = maoEspalmada(K, pele);
  espalmada.visible = false;
  mao.add(espalmada);
  const punho = maoFechada(K, pele, null);
  punho.visible = false;
  mao.add(punho);
  const porta = new THREE.Group();
  mao.add(porta);
  K.contornoTudo(mao);
  return { mao, aberta, espalmada, punho, porta, pegas: new Map(), props: new Map(), atual: 'nada' };
}

/** mostra a mão vazia: 1 = punho, −1 = espalmada, 0 = relaxada */
export function maoVazia(m: MaoRig, fecha: number) {
  m.punho.visible = fecha > 0.5;
  m.espalmada.visible = fecha < -0.5;
  m.aberta.visible = !m.punho.visible && !m.espalmada.visible;
}

/** troca o objeto da mão (barato: monta uma vez por objeto e guarda) */
export function trocaProp(K: Kit, m: MaoRig, prop: Prop, pele: string) {
  m.props.forEach((g) => (g.visible = false));
  m.pegas.forEach((g) => (g.visible = false));
  m.atual = prop;
  if (prop === 'nada') {
    maoVazia(m, 0);
    return;
  }
  const P = PEGADAS[prop];
  // cada objeto tem a SUA pegada (raio, perfil, volta dos dedos)
  let pega = m.pegas.get(prop);
  if (!pega) {
    pega = maoFechada(K, pele, P);
    K.contornoTudo(pega);
    m.mao.add(pega);
    m.pegas.set(prop, pega);
  }
  pega.visible = true;
  m.aberta.visible = false;
  m.espalmada.visible = false;
  m.punho.visible = false;
  let g = m.props.get(prop);
  if (!g) {
    g = montaProp(K, prop);
    m.porta.add(g);
    m.props.set(prop, g);
  }
  g.visible = true;
  m.porta.position.copy(centroPunho(P.rg));
  m.porta.rotation.set(Math.PI / 2, 0, 0);
  m.porta.updateMatrix();
}

export { shade };
