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
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Kit, TAU, at, canvasTex, clamp, grp, lerp, loft, mix, shade, smooth, torno, type MatOpts, type Perfil } from './kit';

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
  let vAnel = NaN,
    f = 1;
  return loft(
    (v, u, o) => {
      // (01/12) o ponto da curva e a seção são os mesmos no anel inteiro: uma conta por anel, não por vértice
      if (v !== vAnel) {
        vAnel = v;
        // amostra mais denso nas pontas (cúpulas redondas)
        const s01 = 0.5 - 0.5 * Math.cos(Math.PI * v);
        const s = s01 * L;
        cv.getPointAt(s01, P);
        cv.getTangentAt(clamp(s01, 0.001, 0.999), T);
        Th.crossVectors(W, T);
        if (Th.lengthSq() < 1e-9) Th.set(1, 0, 0);
        Th.normalize();
        Wv.crossVectors(T, Th).normalize();
        f = 1;
        if (s < cap) f = Math.sqrt(Math.max(0, 1 - Math.pow((cap - s) / cap, 2)));
        else if (s > L - cap) f = Math.sqrt(Math.max(0, 1 - Math.pow((s - (L - cap)) / cap, 2)));
        f *= 1 + (cheia - 1) * smooth(0.45, 0.85, s / L);
      }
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
//
// Passe de detalhe (27/11, a vitrine de peças mostra cada objeto sozinho, grande, girando): cada um tem
// que ler como PRODUTO no close e continuar limpo no avatar de 72 px. A régua é a dos acessórios de
// 25/11: o detalhe é PINTADO na textura (rosca, recartilhado, costura, escala, nervura, páginas) e as
// peças 3D a mais são poucas e miúdas, sem contorno (miúda com contorno vira borrão preto de longe).
// A silhueta, o tamanho e o referencial ficaram os de antes; o contorno que os dedos abraçam (o perfil
// da PEGADAS) é o mesmo — só o que fica ACIMA da mão (borda, tampa) ganhou forma nova.
// Copo, suco, caneca e vaso são OCOS: a parede desce por dentro até a água / o suco / o chá / a terra
// (antes um cone tampava a boca e o líquido não aparecia).

const VIOLETA = '#7b5cff',
  OURO = '#f4c04e',
  BRANCO = '#f4f5ff',
  CREME = '#fff1df';

type Ctx2 = CanvasRenderingContext2D;

/** malha sem contorno (peça miúda) */
const miuda = (K: Kit, geo: THREE.BufferGeometry, cor: string, o: MatOpts = {}) => K.mesh(geo, cor, { ol: false, ...o });

/** o v da textura do torno em cada ponto do perfil: a fração do comprimento de arco (o perfil sobe no começo) */
function vsDoPerfil(p: Perfil): number[] {
  const L = [0];
  for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i].y - p[i - 1].y, p[i].r - p[i - 1].r));
  return L.map((l) => l / L[L.length - 1]);
}
/** o v na altura y da parede de FORA (o primeiro trecho que sobe) */
function vEmY(p: Perfil, vs: number[], y: number): number {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i];
    if (b.y > a.y && y >= a.y && y <= b.y) return lerp(vs[i - 1], vs[i], (y - a.y) / (b.y - a.y));
  }
  return y < p[0].y ? 0 : 1;
}
/** a linha do canvas de um v (o canvas tem o topo em v = 1) */
const linhaV = (v: number, H: number) => (1 - v) * H;

/**
 * Torno pelos PONTOS do perfil (cada trecho dividido em pedaços de até `passo`): borda, lábio e bisel
 * pequenos ficam exatos sem pagar dezenas de anéis na parede reta. O v da textura é o comprimento de
 * arco, como no torno do Kit (vsDoPerfil serve pros dois).
 */
function tornoFino(p: Perfil, nu: number, passo: number): THREE.BufferGeometry {
  const S: { y: number; r: number; s: number }[] = [{ y: p[0].y, r: p[0].r, s: 0 }];
  let L = 0;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i].y - p[i - 1].y, p[i].r - p[i - 1].r);
    const n = Math.max(1, Math.ceil(d / passo));
    for (let k = 1; k <= n; k++) S.push({ y: lerp(p[i - 1].y, p[i].y, k / n), r: lerp(p[i - 1].r, p[i].r, k / n), s: L + (d * k) / n });
    L += d;
  }
  const nv = S.length - 1;
  const geo = loft(
    (v, u, o) => {
      const q = S[Math.round(v * nv)];
      const th = (u - 0.5) * TAU;
      o.set(q.r * Math.sin(th), q.y, q.r * Math.cos(th));
    },
    nv,
    nu,
    { baixo: p[0].r < 1e-4, cima: p[p.length - 1].r < 1e-4 },
  );
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) uv.setY(i * (nu + 1) + j, S[i].s / L);
  uv.needsUpdate = true;
  return geo;
}

type Ret = [number, number, number, number];
/**
 * Caixa arredondada com cada face num retângulo [u0, v0, u1, v1] da textura (u0 > u1 espelha). A ordem
 * é a do BoxGeometry: +X, −X, +Y, −Y, +Z, −Z. Em cada face o u e o v correm como no RoundedBoxGeometry:
 * +X: u cresce pra −Z, v pra +Y · −X: u pra +Z · ±Y: u pra +X, v pra −Z (+Y) / +Z (−Y) · +Z: u pra +X · −Z: u pra −X.
 */
function caixaUV(w: number, h: number, d: number, seg: number, r: number, rets: Ret[]): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const por = uv.count / 6;
  for (let i = 0; i < uv.count; i++) {
    const [u0, v0, u1, v1] = rets[Math.min(5, Math.floor(i / por))];
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  uv.needsUpdate = true;
  return g;
}
/** caixa arredondada simples (seg 1 = 3 por aresta): miudeza */
const caixinha = (w: number, h: number, d: number, r: number, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));

/** a gota do Perceva */
function gota(c: Ctx2, cx: number, cy: number, s: number, cor: string) {
  c.fillStyle = cor;
  c.beginPath();
  c.moveTo(cx, cy - 22 * s);
  c.quadraticCurveTo(cx + 15 * s, cy, cx + 13 * s, cy + 8 * s);
  c.arc(cx, cy + 8 * s, 13 * s, 0, Math.PI);
  c.quadraticCurveTo(cx - 15 * s, cy, cx, cy - 22 * s);
  c.fill();
}
function estrela(c: Ctx2, cx: number, cy: number, R: number, cor: string, kx = 1, a0 = -Math.PI / 2) {
  c.fillStyle = cor;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = a0 + (i * Math.PI) / 5;
    const rr = i % 2 ? R * 0.45 : R;
    c.lineTo(cx + Math.cos(a) * rr * kx, cy + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}
/** costura pontilhada num retângulo arredondado */
function costuraRet(c: Ctx2, x: number, y: number, w: number, h: number, r: number, cor: string, lw = 2.4, dash: number[] = [7, 5]) {
  c.save();
  c.strokeStyle = cor;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.setLineDash(dash);
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.stroke();
  c.restore();
}
function costuraLinha(c: Ctx2, x0: number, y0: number, x1: number, y1: number, cor: string, lw = 2.4, dash: number[] = [7, 5]) {
  c.save();
  c.strokeStyle = cor;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.setLineDash(dash);
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
  c.restore();
}
/** pintinhas pseudo-aleatórias (bolhas, polpa, terra), sempre as mesmas */
function salpica(c: Ctx2, n: number, x0: number, y0: number, w: number, h: number, r0: number, r1: number, cor: string, semente = 1) {
  let s = semente * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  c.fillStyle = cor;
  for (let i = 0; i < n; i++) {
    const x = x0 + rnd() * w,
      y = y0 + rnd() * h,
      r = r0 + rnd() * (r1 - r0);
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
}

// ---------------------------------------------------------------- garrafinha
function garrafa(K: Kit, g: THREE.Group) {
  const AZUL = '#5fd6ff',
    PEGA = '#38b4ec';
  // o mesmo perfil de antes (é o que os dedos abraçam)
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
  const vs = vsDoPerfil(p);
  const tex = canvasTex(512, 512, (c, W, H) => {
    const Y = (y: number) => linhaV(vEmY(p, vs, y), H);
    c.fillStyle = AZUL;
    c.fillRect(0, 0, W, H);
    // o ar acima da água, mais claro, e a linha d'água ondulada
    const yA = Y(0.088);
    c.fillStyle = '#a6ebff';
    c.fillRect(0, 0, W, yA);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4;
    c.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const yy = yA + 2.5 * Math.sin((x / W) * TAU * 6);
      if (x) c.lineTo(x, yy);
      else c.moveTo(x, yy);
    }
    c.stroke();
    // marcas de medida
    c.fillStyle = 'rgba(255,255,255,0.92)';
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.roundRect(W * 0.5, Y(0.044 + i * 0.015) - 2, i % 2 ? 14 : 26, 4, 2);
      c.fill();
    }
    // a faixa de pegada na cintura: silicone mais escuro, com frisos
    const a = Y(0.036),
      b = Y(-0.036);
    c.fillStyle = PEGA;
    c.fillRect(0, a, W, b - a);
    c.fillStyle = 'rgba(255,255,255,0.3)';
    for (let yy = a + 8; yy < b - 5; yy += 10) c.fillRect(0, yy, W, 3);
    c.fillStyle = shade(PEGA, -0.12);
    c.fillRect(0, a, W, 3);
    c.fillRect(0, b - 3, W, 3);
    // o rótulo branco embaixo, dois filetes violeta e a gota do Perceva na frente e atrás
    const r0 = Y(-0.066),
      r1 = Y(-0.146);
    c.fillStyle = '#ffffff';
    c.fillRect(0, r0, W, r1 - r0);
    c.fillStyle = VIOLETA;
    c.fillRect(0, r0 + 6, W, 4);
    c.fillRect(0, r1 - 10, W, 4);
    for (const u of [0.42, 0.92]) gota(c, u * W, (r0 + r1) / 2 + 3, 1.2, VIOLETA);
    // o pé violeta (a curva da base e o fundo)
    const pe = Y(-0.155);
    c.fillRect(0, pe, W, H - pe);
    // o brilho do plástico
    c.fillStyle = 'rgba(255,255,255,0.62)';
    c.beginPath();
    c.roundRect(W * 0.33, Y(0.122), 11, Y(0.045) - Y(0.122), 5);
    c.fill();
    c.beginPath();
    c.roundRect(W * 0.33, Y(-0.042), 11, Y(-0.062) - Y(-0.042), 5);
    c.fill();
  });
  g.add(K.mesh(torno(p, 36, 48), '#ffffff', { map: tex }));
  // a tampa de rosca: frisos de pegada em volta, o aro violeta embaixo e a alça de dedo em cima
  const tp: Perfil = [
    { y: 0.14, r: 0 },
    { y: 0.14, r: 0.046 },
    { y: 0.1435, r: 0.0476 },
    { y: 0.188, r: 0.0476 },
    { y: 0.196, r: 0.044 },
    { y: 0.2025, r: 0.034 },
    { y: 0.205, r: 0 },
  ];
  const vt = vsDoPerfil(tp);
  const texT = canvasTex(256, 128, (c, W, H) => {
    c.fillStyle = BRANCO;
    c.fillRect(0, 0, W, H);
    const a = linhaV(vt[3], H),
      b = linhaV(vt[2], H);
    for (let x = 0; x < W; x += 8) {
      c.fillStyle = '#d3d6ee';
      c.fillRect(x, a + 2, 3, b - a - 4);
      c.fillStyle = '#ffffff';
      c.fillRect(x + 3, a + 2, 1.5, b - a - 4);
    }
  });
  g.add(K.mesh(tornoFino(tp, 32, 0.012), '#ffffff', { map: texT }));
  const aro = miuda(K, new THREE.TorusGeometry(0.0477, 0.0036, 6, 40), VIOLETA);
  aro.rotation.x = Math.PI / 2;
  aro.position.y = 0.1425;
  g.add(aro);
  const alca = K.toro(0.021, 0.0085, BRANCO, {}, TAU, 10, 28);
  alca.position.set(0, 0.214, 0);
  g.add(alca);
}

// ---------------------------------------------------------------- halter
/**
 * Cabeça sextavada (o halter de borracha de casa, que se reconhece na hora; a anilha redonda e grossa
 * lia pneu de carrinho): hexágono de cantos redondos — apótema `A`, raio do canto `rc` — com meia-
 * espessura `hw` e um arredondado `ch` nas duas faces. Os lados planos ficam virados pra 0°, 60°… (+Z
 * é um lado plano). As faces são anéis do mesmo hexágono em escala (o v da textura vai do centro de
 * uma face ao centro da outra, um degrau por anel: `faixas` diz a escala de cada anel da face).
 */
function sextavado(A: number, rc: number, hw: number, ch: number, faixas: number[], k = 4): { geo: THREE.BufferGeometry; nb: number } {
  const dc = (A - rc) / Math.cos(Math.PI / 6);
  const pts: [number, number][] = [];
  for (let c = 0; c < 6; c++) {
    const fc = (c * Math.PI) / 3 + Math.PI / 6;
    const cx = dc * Math.sin(fc),
      cz = dc * Math.cos(fc);
    for (let i = 0; i <= k; i++) {
      const a = fc - Math.PI / 6 + ((Math.PI / 3) * i) / k;
      pts.push([cx + rc * Math.sin(a), cz + rc * Math.cos(a)]);
    }
  }
  const nu = pts.length;
  // os anéis (y, escala): a face de baixo do centro pra borda, o arredondado, o lado, e o espelho em cima
  const borda: [number, number][] = [];
  for (const f of [0, 1 / 3, 2 / 3, 1]) {
    const phi = (f * Math.PI) / 2;
    borda.push([-hw + ch - ch * Math.cos(phi), 1 - (ch - ch * Math.sin(phi)) / A]);
  }
  const baixo: [number, number][] = [...faixas.map((s) => [-hw, s] as [number, number]), ...borda];
  const aneis = [...baixo, ...[...baixo].reverse().map(([y, s]) => [-y, s] as [number, number])];
  const nv = aneis.length - 1;
  const geo = loft(
    (v, u, o) => {
      const [y, s] = aneis[Math.round(v * nv)];
      const [x, z] = pts[Math.round(u * nu) % nu];
      o.set(x * s, y, z * s);
    },
    nv,
    nu,
    { baixo: true, cima: true },
  );
  return { geo, nb: baixo.length };
}

function halter(K: Kit, g: THREE.Group) {
  const BORRACHA = '#3a3d52',
    LARANJA = '#ff8a3d';
  // a cabeça vai de ±0,086 a ±0,132 (dentro do comprimento de antes, que ia até a tampa cromada em
  // ±0,1365); a gola cromada de ±0,080 a ±0,086. Sobra pegador recartilhado à mostra dos dois lados da
  // mão (que cobre ±0,065)
  const HW = 0.023,
    YC = 0.109,
    GOLA = 0.083,
    PEG = 0.08;
  // a barra com o pegador recartilhado (losangos) até a gola, as pontas lisas dentro das cabeças
  const texB = canvasTex(128, 256, (c, W, H) => {
    c.fillStyle = '#d5d8ea';
    c.fillRect(0, 0, W, H);
    const a = H * (0.5 - PEG / 0.2),
      b = H * (0.5 + PEG / 0.2);
    c.fillStyle = '#a6aac6';
    c.fillRect(0, a, W, b - a);
    c.save();
    c.beginPath();
    c.rect(0, a + 3, W, b - a - 6);
    c.clip();
    c.lineWidth = 2.2;
    c.strokeStyle = '#7b80a3';
    for (let x = -H; x < W + H; x += 8) {
      c.beginPath();
      c.moveTo(x, a);
      c.lineTo(x + (b - a), b);
      c.moveTo(x, b);
      c.lineTo(x + (b - a), a);
      c.stroke();
    }
    c.restore();
    c.fillStyle = '#f0f2fb';
    c.fillRect(0, a - 3, W, 3);
    c.fillRect(0, b, W, 3);
  });
  g.add(K.mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 24, 1), '#ffffff', { map: texB, metal: true }));
  // as cabeças sextavadas de borracha: face lisa com um filete laranja em hexágono, o arredondado da
  // borda pegando luz, os lados lisos (nada de gomo: gomo em volta vira banda de rodagem)
  // a face: o miolo (escala 0 → 0,5), o filete laranja, a borda da face; depois o arredondado e o lado
  const FACE = [0, 0.45, 0.6, 0.68];
  const { geo, nb } = sextavado(0.076, 0.014, HW, 0.0075, FACE);
  // uma cor por faixa entre dois anéis, da face de baixo até o lado (a face de cima é o espelho)
  const CORES = [BORRACHA, LARANJA, '#41445c', '#41445c', '#4b4f6b', '#575b7a', '#4b4f6b', BORRACHA];
  const nv = 2 * nb - 1;
  const texA = canvasTex(16, 256, (c, W, H) => {
    for (let i = 0; i < nv; i++) {
      c.fillStyle = CORES[i < nb ? i : nv - 1 - i];
      c.fillRect(0, linhaV((i + 1) / nv, H), W, H / nv + 0.5);
    }
  });
  for (const s of [-1, 1]) {
    g.add(at(K.mesh(geo, '#ffffff', { map: texA }), 0, s * YC, 0));
    // a gola cromada onde a barra entra na cabeça, com um friso laranja
    g.add(at(K.mesh(new THREE.CylinderGeometry(0.0265, 0.0265, 0.006, 24), '#9aa0c4', { metal: true }), 0, s * GOLA, 0));
    const friso = miuda(K, new THREE.TorusGeometry(0.0268, 0.0022, 6, 32), LARANJA);
    friso.rotation.x = Math.PI / 2;
    friso.position.y = s * GOLA;
    g.add(friso);
  }
}

// ---------------------------------------------------------------- copo d'água
function copo(K: Kit, g: THREE.Group) {
  // a água quase na borda: o vidro vazio é só um filete (~8% da altura). Com a linha d'água em 0,112 o
  // trecho que chega na boca no gole era vidro vazio, e lia copo vazio ou de plástico fosco
  const y0 = -0.075,
    y1 = 0.17,
    yA = 0.15;
  // por fora, o perfil de antes; a borda vira um lábio redondo e a parede desce por dentro até a água
  const p: Perfil = [
    { y: y0, r: 0 },
    { y: y0, r: 0.05 },
    { y: y0 + 0.012, r: 0.054 },
    { y: y1 - 0.006, r: 0.068 },
    { y: y1 - 0.0018, r: 0.0697 },
    { y: y1 + 0.0006, r: 0.0675 },
    { y: y1 - 0.0016, r: 0.0648 },
    { y: yA + 0.003, r: 0.0602 },
    { y: yA, r: 0.0595 },
    { y: yA, r: 0 },
  ];
  const vs = vsDoPerfil(p);
  const tex = canvasTex(256, 512, (c, W, H) => {
    const Y = (y: number) => linhaV(vEmY(p, vs, y), H);
    const R = (v: number) => linhaV(v, H);
    // o fundo grosso de vidro (a base e a curva dela)
    c.fillStyle = '#d4f1ff';
    c.fillRect(0, R(vs[2]), W, H - R(vs[2]));
    // a água: degradê até a linha d'água
    const ya = Y(yA);
    const gr = c.createLinearGradient(0, ya, 0, Y(y0 + 0.012));
    gr.addColorStop(0, '#91dcff');
    gr.addColorStop(1, '#46b4ee');
    c.fillStyle = gr;
    c.fillRect(0, ya, W, Y(y0 + 0.012) - ya);
    // o fundo de vidro visto por dentro da água
    c.fillStyle = '#bfe8ff';
    c.fillRect(0, Y(y0 + 0.026), W, Y(y0 + 0.012) - Y(y0 + 0.026));
    c.fillStyle = '#ffffff';
    c.fillRect(0, Y(y0 + 0.026) - 2, W, 2);
    // o vidro vazio acima da água: um filete azul-lavanda bem claro (o tom da vitrine), não branco chapado
    c.fillStyle = '#dcefff';
    c.fillRect(0, R(vs[3]), W, ya - R(vs[3]));
    // facetas sutis (12 em volta)
    for (let k = 0; k < 12; k++) {
      const x = (k / 12) * W;
      c.fillStyle = '#c8e6fa';
      c.fillRect(x, R(vs[3]), 2.5, ya - R(vs[3]));
      c.fillStyle = 'rgba(20,90,170,0.13)';
      c.fillRect(x, ya, 2.5, Y(y0 + 0.026) - ya);
    }
    // o menisco
    c.fillStyle = '#ffffff';
    c.fillRect(0, ya - 2, W, 4);
    c.fillStyle = '#c6efff';
    c.fillRect(0, ya + 2, W, 6);
    // bolhinhas
    salpica(c, 16, 0, ya + 22, W, Y(y0 + 0.03) - ya - 30, 2, 4.2, 'rgba(225,247,255,0.95)', 3);
    // os reflexos verticais do vidro: atravessam da borda até perto do fundo (fortes no vidro vazio,
    // mais fracos dentro d'água), em três lados pra vitrine girando sempre ter um à vista
    for (const [u, w, k] of [
      [0.3, 9, 1],
      [0.62, 6, 0.7],
      [0.88, 7, 0.8],
    ]) {
      c.fillStyle = `rgba(255,255,255,${0.5 * k})`;
      c.beginPath();
      c.roundRect(W * u, ya, w, Y(-0.045) - ya, w / 2);
      c.fill();
      c.fillStyle = `rgba(255,255,255,${0.95 * k})`;
      c.beginPath();
      c.roundRect(W * u, R(vs[3]) + 2, w, ya - R(vs[3]) + 10, w / 2);
      c.fill();
    }
    // a borda: lábio branco
    c.fillStyle = '#ffffff';
    c.fillRect(0, R(vs[6]), W, R(vs[3]) - R(vs[6]));
    // por dentro, acima da água
    c.fillStyle = '#d5effc';
    c.fillRect(0, R(vs[8]), W, R(vs[6]) - R(vs[8]));
    c.fillStyle = '#a9dcf6';
    c.fillRect(0, R(vs[8]), W, 5);
    // a superfície da água: anel claro na borda e o miolo
    c.fillStyle = '#7fd2ff';
    c.fillRect(0, 0, W, R(vs[8]));
    c.fillStyle = '#b9ebff';
    c.fillRect(0, R(vs[8]) * 0.74, W, R(vs[8]) * 0.12);
  });
  g.add(K.mesh(tornoFino(p, 36, 0.05), '#ffffff', { map: tex }));
}

// ---------------------------------------------------------------- coqueteleira
function coqueteleira(K: Kit, g: THREE.Group) {
  const COR = '#ff8a3d',
    TAMPA = '#6a4cf0';
  const p: Perfil = [
    { y: -0.085, r: 0 },
    { y: -0.085, r: 0.058 },
    { y: -0.076, r: 0.066 },
    { y: 0.11, r: 0.072 },
    { y: 0.118, r: 0.068 },
    { y: 0.112, r: 0 },
  ];
  const vs = vsDoPerfil(p);
  // a vitrine gira: a janela fica em u ≈ 0,42, a escala de relevo do outro lado (u ≈ 0,12) e a gota do
  // Perceva atrás (u ≈ 0,88); o anel de pegada dá a volta inteira a 1/3 da altura
  const tex = canvasTex(512, 512, (c, W, H) => {
    const Y = (y: number) => linhaV(vEmY(p, vs, y), H);
    c.fillStyle = COR;
    c.fillRect(0, 0, W, H);
    // o pé: base mais escura e um filete claro
    const pe = Y(-0.071);
    c.fillStyle = '#e8681c';
    c.fillRect(0, pe, W, H - pe);
    c.fillStyle = '#ffd2b0';
    c.fillRect(0, pe - 5, W, 4);
    // o anel de pegada: faixa um tom abaixo, com um filete claro em cima e embaixo, em volta toda
    const ga = Y(-0.006),
      gb = Y(-0.034);
    c.fillStyle = '#f0782a';
    c.fillRect(0, ga, W, gb - ga);
    c.fillStyle = 'rgba(255,255,255,0.22)';
    for (let yy = ga + 9; yy < gb - 6; yy += 9) c.fillRect(0, yy, W, 2.5);
    c.fillStyle = '#ffd2b0';
    c.fillRect(0, ga - 4, W, 4);
    c.fillRect(0, gb, W, 4);
    // a escala de relevo do outro lado: traços claros e um filete vertical
    const xs = W * 0.1;
    c.fillStyle = '#ffd2b0';
    c.fillRect(xs, Y(0.082), 3, Y(0.006) - Y(0.082));
    for (let i = 0; i < 5; i++) c.fillRect(xs, Y(0.016 + i * 0.016) - 1.5, i % 2 ? 12 : 22, 3);
    // a gota do Perceva atrás: adesivo (borda branca, gota violeta)
    gota(c, W * 0.88, Y(0.042), 2.05, '#ffffff');
    gota(c, W * 0.88, Y(0.042), 1.62, TAMPA);
    // a janela (o plástico claro) com a bebida e a escala de medida
    const x0 = W * 0.34,
      x1 = W * 0.5,
      ja = Y(0.092),
      jb = Y(-0.058);
    c.fillStyle = '#ffc49a';
    c.beginPath();
    c.roundRect(x0, ja, x1 - x0, jb - ja, 14);
    c.fill();
    c.save();
    c.beginPath();
    c.roundRect(x0, ja, x1 - x0, jb - ja, 14);
    c.clip();
    const yb = Y(0.03);
    c.fillStyle = CREME;
    c.fillRect(x0, yb, x1 - x0, jb - yb);
    c.fillStyle = '#ffffff';
    c.fillRect(x0, yb - 3, x1 - x0, 6);
    salpica(c, 7, x0 + 6, yb + 4, x1 - x0 - 12, 10, 1.6, 3, '#ffffff', 5);
    c.restore();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath();
    c.roundRect(x0, ja, x1 - x0, jb - ja, 14);
    c.stroke();
    // a escala (traços na borda da janela)
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 7; i++) c.fillRect(x0 + 4, Y(-0.04 + i * 0.019) - 1.5, i % 2 ? 12 : 22, 3);
    // os brilhos
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.beginPath();
    c.roundRect(W * 0.27, Y(0.1), 12, Y(-0.06) - Y(0.1), 6);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.beginPath();
    c.roundRect(W * 0.6, Y(0.08), 7, Y(-0.04) - Y(0.08), 4);
    c.fill();
  });
  g.add(K.mesh(tornoFino(p, 40, 0.04), '#ffffff', { map: tex }));
  // a tampa de rosca violeta (a grafite pesava no avatar): anel com frisos de pegada, filete laranja e o
  // topo quase reto (a cúpula com bico e argola lia copo de transição de bebê)
  const tp: Perfil = [
    { y: 0.104, r: 0 },
    { y: 0.104, r: 0.0745 },
    { y: 0.107, r: 0.0775 },
    { y: 0.145, r: 0.0775 },
    { y: 0.1505, r: 0.0745 },
    { y: 0.1565, r: 0.0695 },
    { y: 0.1605, r: 0.06 },
    { y: 0.162, r: 0.045 },
    { y: 0.1625, r: 0 },
  ];
  const vt = vsDoPerfil(tp);
  const texT = canvasTex(512, 256, (c, W, H) => {
    c.fillStyle = TAMPA;
    c.fillRect(0, 0, W, H);
    const a = linhaV(vt[3], H),
      b = linhaV(vt[2], H);
    for (let x = 0; x < W; x += 8) {
      c.fillStyle = '#4f35cc';
      c.fillRect(x, a + 4, 3, b - a - 10);
      c.fillStyle = '#9580ff';
      c.fillRect(x + 3, a + 4, 1.6, b - a - 10);
    }
    c.fillStyle = COR;
    c.fillRect(0, b - 5, W, 4);
    c.fillStyle = '#5a3fe0';
    c.fillRect(0, linhaV(vt[5], H), W, 3);
  });
  g.add(K.mesh(tornoFino(tp, 40, 0.02), '#ffffff', { map: texT }));
  // o pescoço do bico (nasce de um pé cônico no topo reto) e o bico laranja (furo escuro em cima: é a
  // ponta que vai na boca, na mesma altura de antes)
  g.add(
    K.mesh(
      tornoFino(
        [
          { y: 0.158, r: 0 },
          { y: 0.158, r: 0.03 },
          { y: 0.1655, r: 0.0285 },
          { y: 0.172, r: 0.0225 },
          { y: 0.205, r: 0.0185 },
          { y: 0.212, r: 0.017 },
          { y: 0.2135, r: 0 },
        ],
        20,
        0.02,
      ),
      TAMPA,
    ),
  );
  const bico: Perfil = [
    { y: 0.209, r: 0 },
    { y: 0.209, r: 0.0138 },
    { y: 0.229, r: 0.0122 },
    { y: 0.2335, r: 0.0095 },
    { y: 0.2335, r: 0.0058 },
    { y: 0.227, r: 0.0048 },
    { y: 0.227, r: 0 },
  ];
  const vb = vsDoPerfil(bico);
  const texBico = canvasTex(64, 64, (c, W, H) => {
    c.fillStyle = COR;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#5a2a10';
    c.fillRect(0, 0, W, linhaV(vb[4], H));
  });
  g.add(K.mesh(tornoFino(bico, 20, 0.01), '#ffffff', { map: texBico }));
  // a tampinha flip do bico, aberta: um copinho laranja com o miolo escuro (o mesmo do furo do bico),
  // tombado pra fora, o fundo apoiado na tampa contra o pé do bico e a boca virada pra cima e pra fora
  // (de lado ou de ponta, fechada, ela lia porca ou bolinha). Fica em −X (u = 0,25), o lado da tampa
  // que no gole vai pro QUEIXO, longe do rosto (do lado +Z/+X ela encostava no lábio de cima); na
  // vitrine aparece de 3/4 na 1ª e na 2ª vista e atrás do bico na 3ª
  const tf: Perfil = [
    { y: 0, r: 0 },
    { y: 0.0015, r: 0.0105 },
    { y: 0.005, r: 0.0138 },
    { y: 0.019, r: 0.0146 },
    { y: 0.021, r: 0.0134 },
    { y: 0.021, r: 0.0094 },
    { y: 0.0085, r: 0.0088 },
    { y: 0.0085, r: 0 },
  ];
  const vf = vsDoPerfil(tf);
  const texFlip = canvasTex(64, 64, (c, W, H) => {
    c.fillStyle = COR;
    c.fillRect(0, 0, W, H);
    // um filete claro perto da boca e o miolo escuro
    c.fillStyle = '#ffd2b0';
    c.fillRect(0, linhaV(vf[3], H) - 1, W, 2);
    c.fillStyle = '#5a2a10';
    c.fillRect(0, 0, W, linhaV(vf[5], H));
  });
  const TOMBO = 0.6;
  const dir = new THREE.Vector3(-Math.cos(TOMBO), Math.sin(TOMBO), 0);
  const flip = K.mesh(tornoFino(tf, 18, 0.008), '#ffffff', { map: texFlip });
  flip.quaternion.setFromUnitVectors(UP, dir);
  // o ponto mais baixo (a quina do fundo) encosta no topo da tampa (0,1625)
  flip.position.set(-0.03, 0.171, 0);
  g.add(flip);
  // a dobradiça: uma lingueta do pé do bico até o fundo da tampinha
  g.add(at(miuda(K, caixinha(0.012, 0.0045, 0.012, 0.0018), TAMPA), -0.034, 0.1638, 0));
  // a argola de carregar na borda da tampa, deitada pra fora: uma ponta no ombro (E1) e a outra no
  // topo (E2), desenhada em +X e girada pra −Z. Do lado +X ela entrava no rosto no gole (conferido na
  // folha GoleToque: 116 de 209 vértices dentro da cabeça antes; −Z fica do lado do queixo, livre)
  const E1 = new THREE.Vector2(0.068, 0.153),
    E2 = new THREE.Vector2(0.036, 0.161);
  const ala = K.toro(E1.distanceTo(E2) / 2, 0.0075, TAMPA, {}, Math.PI, 10, 18);
  ala.position.set(0, (E1.y + E2.y) / 2, -(E1.x + E2.x) / 2);
  ala.rotation.set(0, Math.PI / 2, Math.atan2(E1.y - E2.y, E1.x - E2.x));
  g.add(ala);
}

// ---------------------------------------------------------------- suco
function suco(K: Kit, g: THREE.Group) {
  const y0 = -0.075,
    y1 = 0.19,
    yS = 0.171;
  const p: Perfil = [
    { y: y0, r: 0 },
    { y: y0, r: 0.05 },
    { y: y0 + 0.012, r: 0.054 },
    { y: y1 - 0.006, r: 0.066 },
    { y: y1 - 0.0018, r: 0.0677 },
    { y: y1 + 0.0006, r: 0.0655 },
    { y: y1 - 0.0016, r: 0.0628 },
    { y: yS + 0.003, r: 0.0602 },
    { y: yS, r: 0.0596 },
    { y: yS, r: 0 },
  ];
  const vs = vsDoPerfil(p);
  const tex = canvasTex(256, 512, (c, W, H) => {
    const Y = (y: number) => linhaV(vEmY(p, vs, y), H);
    const R = (v: number) => linhaV(v, H);
    c.fillStyle = '#fff3df';
    c.fillRect(0, 0, W, H);
    const ys = Y(yS);
    const gr = c.createLinearGradient(0, ys, 0, Y(y0 + 0.012));
    gr.addColorStop(0, '#ffb12e');
    gr.addColorStop(1, '#ff861c');
    c.fillStyle = gr;
    c.fillRect(0, ys, W, Y(y0 + 0.012) - ys);
    // a polpa
    salpica(c, 40, 0, ys + 10, W, Y(y0 + 0.03) - ys - 14, 1.2, 2.6, 'rgba(255,214,120,0.9)', 7);
    // o fundo grosso de vidro e o pé
    c.fillStyle = '#ffe4b8';
    c.fillRect(0, Y(y0 + 0.024), W, Y(y0 + 0.012) - Y(y0 + 0.024));
    c.fillStyle = '#fff6e8';
    c.fillRect(0, R(vs[2]), W, H - R(vs[2]));
    // a linha do suco
    c.fillStyle = '#ffd27a';
    c.fillRect(0, ys - 2, W, 6);
    // gotinhas de condensação (copo gelado)
    salpica(c, 11, 0, Y(0.15), W, Y(-0.03) - Y(0.15), 2.4, 4, 'rgba(255,255,255,0.75)', 11);
    // os reflexos
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.beginPath();
    c.roundRect(W * 0.3, Y(0.17), 8, Y(-0.04) - Y(0.17), 4);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath();
    c.roundRect(W * 0.62, Y(0.16), 5, Y(0.06) - Y(0.16), 3);
    c.fill();
    // a borda e o lado de dentro
    c.fillStyle = '#ffffff';
    c.fillRect(0, R(vs[6]), W, R(vs[3]) - R(vs[6]));
    c.fillStyle = '#fde6c4';
    c.fillRect(0, R(vs[8]), W, R(vs[6]) - R(vs[8]));
    // a superfície do suco
    c.fillStyle = '#ffae36';
    c.fillRect(0, 0, W, R(vs[8]));
    salpica(c, 14, 0, 4, W, R(vs[8]) - 10, 1.2, 2.4, 'rgba(255,220,140,0.95)', 13);
  });
  g.add(K.mesh(tornoFino(p, 36, 0.05), '#ffffff', { map: tex }));
  // gelo: dois cubos boiando, a ponta acima da borda
  for (const [x, z, ry, rx, rz] of [
    [-0.03, 0.022, 0.5, 0.35, 0.25],
    [0.017, -0.03, 1.1, -0.25, 0.4],
  ]) {
    const gelo = K.mesh(caixinha(0.029, 0.027, 0.029, 0.007, 2), '#e8fbff');
    gelo.position.set(x, yS + 0.017, z);
    gelo.rotation.set(rx, ry, rz);
    g.add(gelo);
  }
  // o canudo listrado em espiral (a ponta é a "boca" do suco)
  const can = K.mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.2, 14),
    '#ffffff',
    {
      map: canvasTex(32, 128, (c, W, H) => {
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, W, H);
        c.fillStyle = '#ff4f6d';
        const P = 24;
        for (let y = -2 * P; y < H + 2 * P; y += P) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(W, y + P);
          c.lineTo(W, y + P * 1.5);
          c.lineTo(0, y + P * 0.5);
          c.closePath();
          c.fill();
        }
      }),
    },
  );
  can.position.set(-0.012, 0.17, 0.0);
  can.rotation.z = 0.12;
  g.add(can);
  // a rodela de laranja encaixada na borda: casca, a parte branca e os gomos nas duas faces
  const rod: Perfil = [
    { y: -0.006, r: 0 },
    { y: -0.006, r: 0.0335 },
    { y: -0.0045, r: 0.0358 },
    { y: 0.0045, r: 0.0358 },
    { y: 0.006, r: 0.0335 },
    { y: 0.006, r: 0 },
  ];
  const vr = vsDoPerfil(rod);
  const texR = canvasTex(320, 256, (c, W, H) => {
    const R = (v: number) => linhaV(v, H);
    c.fillStyle = '#ff9418';
    c.fillRect(0, 0, W, H);
    // as duas faces: v vai do centro (0 ou 1) até a borda (vr[1] ou vr[4]); r em metros
    const face = (vC: number, vB: number) => {
      const V = (r: number) => R(lerp(vC, vB, r / 0.0335));
      const lo = (a: number, b: number) => [Math.min(V(a), V(b)), Math.abs(V(b) - V(a))] as const;
      let [y, h] = lo(0, 0.0335);
      c.fillStyle = '#fff2d6';
      c.fillRect(0, y, W, h);
      [y, h] = lo(0.003, 0.029);
      c.fillStyle = '#ffb52c';
      c.fillRect(0, y, W, h);
      [y, h] = lo(0.006, 0.02);
      c.fillStyle = '#ffc94f';
      c.fillRect(0, y, W, h);
      // os gomos: 10 divisões brancas
      [y, h] = lo(0.003, 0.029);
      c.fillStyle = '#fff2d6';
      for (let k = 0; k < 10; k++) c.fillRect((k / 10) * W - 2.5, y, 5, h);
    };
    face(0, vr[1]);
    face(1, vr[4]);
  });
  const rodela = K.mesh(tornoFino(rod, 30, 0.02), '#ffffff', { map: texR });
  rodela.position.set(0.07, y1 + 0.002, 0);
  rodela.rotation.x = Math.PI / 2;
  g.add(rodela);
}

// ---------------------------------------------------------------- caneca de chá
function xicara(K: Kit, g: THREE.Group) {
  const yT = 0.104;
  const p: Perfil = [
    { y: -0.085, r: 0 },
    { y: -0.085, r: 0.054 },
    { y: -0.075, r: 0.062 },
    { y: 0.12, r: 0.066 },
    { y: 0.1236, r: 0.0656 },
    { y: 0.1256, r: 0.0628 },
    { y: 0.1236, r: 0.0598 },
    { y: yT + 0.003, r: 0.0588 },
    { y: yT, r: 0.0582 },
    { y: yT, r: 0 },
  ];
  const vs = vsDoPerfil(p);
  // a frente da vitrine é o u ≈ 0,42; a asa (+X) fica em u = 0,75
  const tex = canvasTex(512, 512, (c, W, H) => {
    const Y = (y: number) => linhaV(vEmY(p, vs, y), H);
    const R = (v: number) => linhaV(v, H);
    c.fillStyle = '#f7f7ff';
    c.fillRect(0, 0, W, H);
    // o pé sem esmalte e um filete violeta
    c.fillStyle = '#dcd6f2';
    c.fillRect(0, Y(-0.074), W, H - Y(-0.074));
    c.fillStyle = VIOLETA;
    c.fillRect(0, Y(-0.066) - 2, W, 4);
    // a boca mergulhada no esmalte violeta (por fora e por dentro) e um filete abaixo
    c.fillRect(0, R(vs[7]), W, Y(0.1) - R(vs[7]));
    c.fillRect(0, Y(0.09) - 2, W, 4);
    // o motivo da frente: lua crescente e estrelinhas (Contemplar)
    const cx = W * 0.5,
      cy = Y(0.052);
    c.fillStyle = '#ffc83d';
    c.beginPath();
    c.arc(cx, cy, 24, 0, TAU);
    c.fill();
    c.fillStyle = '#f7f7ff';
    c.beginPath();
    c.arc(cx + 11, cy - 7, 21, 0, TAU);
    c.fill();
    estrela(c, cx + 34, cy - 18, 8, VIOLETA);
    estrela(c, cx + 28, cy + 16, 5.5, VIOLETA);
    estrela(c, cx - 30, cy - 22, 4.5, '#ffc83d');
    // o céu em volta: estrelinhas espalhadas (fora da asa, u 0,7–0,8, e da etiqueta, u ≈ 0,3 no alto),
    // pra caneca girando nunca mostrar um lado liso
    for (const [u, y, r, cor] of [
      [0.11, 0.052, 13, VIOLETA],
      [0.19, -0.012, 9, '#ffc83d'],
      [0.27, -0.04, 11, VIOLETA],
      [0.36, 0.058, 8.5, '#ffc83d'],
      [0.635, 0.042, 12, VIOLETA],
      [0.665, -0.035, 8.5, '#ffc83d'],
      [0.85, 0.055, 12.5, VIOLETA],
      [0.885, -0.03, 9.5, '#ffc83d'],
    ] as [number, number, number, string][])
      estrela(c, u * W, Y(y), r, cor, 0.85);
    // atrás (u = 0 / 1, na costura): um ramo de chá — caule e quatro folhas com nervura
    const ramo = (x: number, y: number, k: number) => {
      c.strokeStyle = '#2a9d62';
      c.lineWidth = 4 * k;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - 5 * k, y + 34 * k);
      c.quadraticCurveTo(x + 7 * k, y, x, y - 32 * k);
      c.stroke();
      const folha = (fx: number, fy: number, a: number, L: number, w: number) => {
        c.save();
        c.translate(x + fx * k, y + fy * k);
        c.rotate(a);
        c.fillStyle = '#35cc7e';
        c.beginPath();
        c.ellipse(0, (-L / 2) * k, w * k * 0.85, (L / 2) * k, 0, 0, TAU);
        c.fill();
        c.strokeStyle = '#c9f7dc';
        c.lineWidth = 2 * k;
        c.beginPath();
        c.moveTo(0, -3 * k);
        c.lineTo(0, (-L + 5) * k);
        c.stroke();
        c.restore();
      };
      folha(1, -30, 0.12, 28, 8.5);
      folha(4, -10, 1.0, 26, 8);
      folha(1, 4, -0.95, 26, 8);
      folha(1, 20, 0.85, 20, 6.5);
    };
    ramo(0, Y(0.012), 1.75);
    ramo(W, Y(0.012), 1.75);
    // a marca do chá na parede de dentro
    c.fillStyle = '#8a4f26';
    c.fillRect(0, R(vs[8]), W, 4);
    // o chá: borda mais escura, o miolo âmbar e um reflexo
    c.fillStyle = '#b06a32';
    c.fillRect(0, 0, W, R(vs[8]));
    c.fillStyle = '#c98443';
    c.fillRect(0, 0, W, R(vs[8]) * 0.72);
    c.fillStyle = '#db9d5c';
    c.fillRect(0, 0, W, R(vs[8]) * 0.35);
  });
  g.add(K.mesh(tornoFino(p, 40, 0.04), '#ffffff', { map: tex }));
  // a asa: sólida, em D, violeta (a branca fininha de antes lia translúcida)
  const curvaAsa = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.056, 0.104, 0),
      new THREE.Vector3(0.088, 0.108, 0),
      new THREE.Vector3(0.107, 0.093, 0),
      new THREE.Vector3(0.109, 0.067, 0),
      new THREE.Vector3(0.095, 0.045, 0),
      new THREE.Vector3(0.06, 0.039, 0),
    ],
    false,
    'centripetal',
  );
  g.add(K.mesh(new THREE.TubeGeometry(curvaAsa, 28, 0.0108, 10, false), VIOLETA));
  // o saquinho de chá: a linha desce por dentro, passa pela borda e a etiqueta pende do lado de fora
  const th = (0.3 - 0.5) * TAU;
  const d = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
  const P = (r: number, y: number) => d.clone().multiplyScalar(r).setY(y);
  const linha = new THREE.CatmullRomCurve3([P(0.042, yT - 0.004), P(0.056, 0.122), P(0.0635, 0.1295), P(0.0695, 0.123), P(0.0705, 0.1), P(0.0705, 0.088)], false, 'centripetal');
  g.add(miuda(K, new THREE.TubeGeometry(linha, 20, 0.0011, 5, false), '#f3e9d2'));
  const texEtq = canvasTex(64, 64, (c, W, H) => {
    c.fillStyle = '#ffc83d';
    c.fillRect(0, 0, W, H);
    // uma folhinha de chá
    c.fillStyle = '#2fbf75';
    c.beginPath();
    c.ellipse(W / 2, H * 0.55, W * 0.16, H * 0.26, 0.5, 0, TAU);
    c.fill();
    c.strokeStyle = '#d9ffe9';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(W * 0.4, H * 0.75);
    c.lineTo(W * 0.6, H * 0.35);
    c.stroke();
  });
  // a etiqueta: a face de fora (+Z da caixa) com a folhinha, o resto amarelo liso (canto da textura)
  const liso: Ret = [0.02, 0.02, 0.06, 0.06];
  const etq = K.mesh(caixaUV(0.024, 0.027, 0.003, 1, 0.0035, [liso, liso, liso, liso, [0, 0, 1, 1], liso]), '#ffffff', { map: texEtq, ol: false });
  etq.position.copy(P(0.0725, 0.074));
  etq.rotation.y = th;
  g.add(etq);
}

// ---------------------------------------------------------------- planta
/** folha fechada (lâmina com espessura) ao longo de +Y, a face de cima em +Z: dobrada no meio, a ponta cai */
function folhaGeo(L: number, W: number, dobra = 0.18, cai = 0.14): THREE.BufferGeometry {
  return loft(
    (v, u, o) => {
      // gordinha: ponta redonda (não de lança) e lâmina com corpo
      const w = W * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.42);
      const t = 0.0048 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.04)), 0.5) + 0.0003;
      const th = (u - 0.5) * TAU;
      const x = w * Math.sin(th);
      o.set(x, v * L, t * Math.cos(th) + dobra * Math.abs(x) - cai * L * v * v);
    },
    14,
    16,
    { baixo: true, cima: true },
  );
}
/**
 * A folha pintada: em cima (u 0,25–0,75) a nervura central e as laterais; o verso e a nervura de baixo
 * num verde de G alto e R/B baixos. A sombra do toon é tingida de violeta e na folha ela guarda só
 * ~(0,89; 0,52; 0,79) do RGB: um verde comum virava verde-azulado escuro, e a nervura misturada com
 * branco virava cinza-lilás. Com o brilho próprio da folha (emissive 0,38), o verso fecha em ~#3acf72 (>= #35cc7e).
 */
function texFolha(cor: string): THREE.CanvasTexture {
  return canvasTex(128, 256, (c, W, H) => {
    const X = (u: number) => u * W,
      Y = (v: number) => linhaV(v, H);
    c.fillStyle = '#46ff78';
    c.fillRect(0, 0, W, H);
    c.fillStyle = cor;
    c.fillRect(X(0.25), 0, X(0.5), H);
    c.fillStyle = shade(cor, -0.08);
    c.fillRect(X(0.25), 0, X(0.04), H);
    c.fillRect(X(0.71), 0, X(0.04), H);
    const nerv = mix(cor, '#e6ffe9', 0.45);
    c.strokeStyle = nerv;
    c.lineCap = 'round';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(X(0.5), Y(0.02));
    c.lineTo(X(0.5), Y(0.9));
    c.stroke();
    c.lineWidth = 3.4;
    for (let k = 0; k < 4; k++) {
      const v0 = 0.16 + k * 0.17;
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(X(0.5), Y(v0));
        c.quadraticCurveTo(X(0.5 + s * 0.1), Y(v0 + 0.035), X(0.5 + s * 0.19), Y(v0 + 0.13));
        c.stroke();
      }
    }
    // a nervura de baixo (na costura, u = 0 / 1): verde claro
    c.lineWidth = 3;
    c.strokeStyle = '#7cff9c';
    for (const x of [1, W - 1]) {
      c.beginPath();
      c.moveTo(x, Y(0.02));
      c.lineTo(x, Y(0.9));
      c.stroke();
    }
  });
}
function planta(K: Kit, g: THREE.Group) {
  const TERRA = '#e0784e';
  // por fora o perfil de antes; a borda ganha lábio e a parede desce por dentro até a terra
  const yS = 0.07;
  const p: Perfil = [
    { y: -0.085, r: 0 },
    { y: -0.085, r: 0.05 },
    { y: 0.05, r: 0.064 },
    { y: 0.052, r: 0.072 },
    { y: 0.084, r: 0.072 },
    { y: 0.0875, r: 0.0705 },
    { y: 0.0888, r: 0.0665 },
    { y: 0.0865, r: 0.0628 },
    { y: 0.083, r: 0.0618 },
    { y: yS + 0.002, r: 0.0606 },
    { y: yS, r: 0.06 },
    { y: yS, r: 0 },
  ];
  const vs = vsDoPerfil(p);
  const tex = canvasTex(512, 512, (c, W, H) => {
    const Y = (y: number) => linhaV(vEmY(p, vs, y), H);
    const R = (v: number) => linhaV(v, H);
    c.fillStyle = '#f6f4ff';
    c.fillRect(0, 0, W, H);
    // a faixa terracota da borda (por fora e o lábio) e o lado de dentro mais escuro
    c.fillStyle = TERRA;
    c.fillRect(0, R(vs[8]), W, Y(0.0505) - R(vs[8]));
    c.fillStyle = '#f2976f';
    c.fillRect(0, R(vs[6]) - 3, W, R(vs[5]) - R(vs[6]) + 6);
    c.fillStyle = '#b95e3c';
    c.fillRect(0, R(vs[10]), W, R(vs[8]) - R(vs[10]));
    // um filete e uma fileira de bolinhas terracota no corpo branco
    c.fillStyle = TERRA;
    c.fillRect(0, Y(0.03) - 2, W, 4);
    for (let k = 0; k < 14; k++) {
      c.beginPath();
      c.arc(((k + 0.5) / 14) * W, Y(0.004), 7, 0, TAU);
      c.fill();
    }
    // a sombra embaixo e o fundo
    c.fillStyle = '#ddd8f2';
    c.fillRect(0, Y(-0.075), W, H - Y(-0.075));
    // a terra: escura na borda, migalhas claras
    const t0 = R(vs[10]);
    c.fillStyle = '#5a3a2a';
    c.fillRect(0, 0, W, t0);
    c.fillStyle = '#432a1e';
    c.fillRect(0, t0 - 10, W, 10);
    salpica(c, 70, 0, 0, W, t0 - 12, 1.5, 3.4, '#7d5541', 17);
    salpica(c, 30, 0, 0, W, t0 - 12, 1, 2.2, '#9a6d52', 19);
  });
  g.add(K.mesh(tornoFino(p, 36, 0.05), '#ffffff', { map: tex }));
  // pedrinhas na terra
  for (const [x, z, s] of [
    [0.034, 0.022, 1],
    [-0.03, 0.03, 0.8],
    [0.02, -0.038, 0.9],
  ]) {
    const pd = K.esfera(0.0075 * s, 0.0052 * s, 0.0068 * s, '#dcd3c4', { ol: false }, 10);
    pd.position.set(x, yS + 0.002, z);
    g.add(pd);
  }
  // o caule e 5 folhas largas em espiral (as de baixo bem abertas, as de cima mais em pé). No avatar de
  // 72 px elas têm que somar um tufo verde VIVO (6 folhas estreitas viravam uma mancha escura): lâmina
  // larga e pouco dobrada, e um tico de brilho próprio pra sombra do toon não escurecer o verso
  g.add(at(K.capsula(0.0075, 0.075, '#3dbb6c'), 0, 0.118, 0));
  const texs = [texFolha('#36cf72'), texFolha('#48dc84')];
  const FOLHAS = [
    { y: 0.1, L: 0.114, W: 0.056, e: 0.16 },
    { y: 0.11, L: 0.11, W: 0.055, e: 0.3 },
    { y: 0.122, L: 0.104, W: 0.052, e: 0.5 },
    { y: 0.134, L: 0.095, W: 0.047, e: 0.76 },
    { y: 0.145, L: 0.084, W: 0.041, e: 1.02 },
  ];
  FOLHAS.forEach((f, i) => {
    const fg = new THREE.Group();
    fg.position.set(0, f.y, 0);
    fg.rotation.y = 0.6 + i * 2.4;
    const m = K.mesh(folhaGeo(f.L, f.W, 0.11), '#ffffff', { map: texs[i % 2], emissive: 0.38 });
    m.rotation.x = -(Math.PI / 2 - f.e);
    fg.add(m);
    g.add(fg);
  });
}

// ---------------------------------------------------------------- pasta executiva
function maleta(K: Kit, g: THREE.Group) {
  const COURO = '#9a6332',
    ALCA = '#4a2f1a';
  const LINHA = mix(COURO, '#fff6e6', 0.58);
  // atlas: A = as faces largas (couro com chanfro, costura recuada e grão), B = as estreitas (a emenda
  // das duas metades no meio, costurada dos dois lados)
  const A: Ret = [0, 0, 0.68, 1],
    B: Ret = [0.7, 0, 1, 1];
  const tex = canvasTex(512, 512, (c, W, H) => {
    c.fillStyle = COURO;
    c.fillRect(0, 0, W, H);
    // A
    const wa = W * 0.68;
    salpica(c, 220, 0, 0, wa, H, 0.8, 1.8, 'rgba(70,35,10,0.18)', 23);
    c.fillStyle = shade(COURO, -0.06);
    c.fillRect(0, 0, wa, 16);
    c.fillRect(0, H - 16, wa, 16);
    c.fillRect(0, 0, 16, H);
    c.fillRect(wa - 16, 0, 16, H);
    costuraRet(c, 30, 30, wa - 60, H - 60, 20, LINHA, 3.2, [9, 6]);
    // B
    const xb = W * 0.7,
      wb = W * 0.3;
    c.fillStyle = shade(COURO, -0.03);
    c.fillRect(xb, 0, wb, H);
    c.fillStyle = '#4a2a12';
    c.fillRect(xb + wb / 2 - 4, 0, 8, H);
    c.fillStyle = shade(COURO, 0.06);
    c.fillRect(xb + wb / 2 + 4, 0, 3, H);
    for (const k of [0.22, 0.78]) costuraLinha(c, xb + wb * k, 0, xb + wb * k, H, LINHA, 3, [9, 6]);
  });
  // a caixa
  const caixa = K.mesh(caixaUV(0.075, 0.27, 0.19, 3, 0.02, [A, A, B, B, B, B]), '#ffffff', { map: tex });
  caixa.position.set(0, 0, 0.145);
  g.add(caixa);
  // os fechos dourados nas duas faces, perto da borda de cima, com a lingueta que dobra por cima
  for (const s of [-1, 1])
    for (const y of [-0.072, 0.072]) {
      g.add(at(miuda(K, caixinha(0.006, 0.034, 0.028, 0.0026), OURO, { metal: true }), s * 0.0395, y, 0.073));
      const tambor = miuda(K, new THREE.CylinderGeometry(0.0062, 0.0062, 0.004, 14), '#e0ac36', { metal: true });
      tambor.rotation.z = Math.PI / 2;
      tambor.position.set(s * 0.0435, y, 0.077);
      g.add(tambor);
      g.add(at(miuda(K, new THREE.BoxGeometry(0.0012, 0.009, 0.0022), '#5a3a12'), s * 0.0456, y, 0.077));
    }
  // as cantoneiras de metal nos dois cantos de baixo (os pés)
  for (const sy of [-1, 1]) g.add(at(miuda(K, caixinha(0.0815, 0.026, 0.026, 0.0075, 2), '#e2b53e', { metal: true }), 0, sy * 0.1235, 0.24 - 0.0115));
  // a alça: pegador de couro costurado (o túnel da mão), pontas redondas, hastes com anel e base dourados
  const texAlca = canvasTex(128, 64, (c, W, H) => {
    c.fillStyle = ALCA;
    c.fillRect(0, 0, W, H);
    // u = 0,5 é o lado de cima da alça (−Z)
    c.fillStyle = shade(ALCA, -0.06);
    c.fillRect(W * 0.5 - 2, 0, 4, H);
    for (const k of [0.42, 0.58]) costuraLinha(c, W * k, 2, W * k, H - 2, mix(ALCA, '#fff6e6', 0.55), 2, [5, 4]);
  });
  const pega = K.mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 18, 1), '#ffffff', { map: texAlca });
  g.add(pega);
  for (const s of [-1, 1]) {
    g.add(at(K.esfera(0.016, 0.016, 0.016, ALCA, {}, 18), 0, s * 0.065, 0));
    const haste = K.capsula(0.011, 0.034, ALCA);
    haste.position.set(0, s * 0.07, 0.027);
    haste.rotation.x = Math.PI / 2;
    g.add(haste);
    g.add(at(miuda(K, new THREE.TorusGeometry(0.0125, 0.0034, 6, 20), OURO, { metal: true }), 0, s * 0.07, 0.043));
    g.add(at(miuda(K, caixinha(0.03, 0.03, 0.005, 0.002), OURO, { metal: true }), 0, s * 0.07, 0.0485));
  }
}

// ---------------------------------------------------------------- livro
function livro(K: Kit, g: THREE.Group) {
  // lombada no túnel (eixo Y), o livro pendurado em +Z, as capas viradas pra ±X (a capa +X vai pra
  // frente do boneco). Capas duras que passam um pouco do miolo, lombada redonda, páginas pautadas na
  // borda e um fitilho saindo embaixo.
  const CAPA = '#7b5cff',
    LOMBADA = '#6347e6';
  // atlas 640×512: C = a capa (proporção da capa), P = as páginas, S = liso (bordas das capas)
  const C0 = 0.656;
  const C: Ret = [0, 0, C0, 1],
    Cesp: Ret = [C0, 0, 0, 1],
    P: Ret = [0.68, 0, 0.83, 1],
    S: Ret = [0.88, 0.1, 0.98, 0.9];
  const tex = canvasTex(640, 512, (c, W, H) => {
    // C: a lombada fica à esquerda (x = 0), o corte à direita
    const wc = W * C0;
    c.fillStyle = CAPA;
    c.fillRect(0, 0, wc, H);
    c.fillStyle = shade(CAPA, -0.08);
    c.fillRect(0, 0, 26, H);
    c.fillStyle = shade(CAPA, 0.06);
    c.fillRect(26, 0, 4, H);
    // o vinco da dobradiça e a moldura dourada
    c.strokeStyle = OURO;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(52, 30, wc - 82, H - 60, 14);
    c.stroke();
    c.lineWidth = 1.6;
    c.beginPath();
    c.roundRect(62, 40, wc - 102, H - 80, 10);
    c.stroke();
    // o livro pende pela lombada: o "em cima" do desenho é o lado da lombada (x = 0). A etiqueta do
    // título (sem letra: duas linhas) perto da lombada e a estrela embaixo dela
    const ey = H / 2;
    c.fillStyle = CREME;
    c.beginPath();
    c.roundRect(96, ey - 124, 108, 248, 14);
    c.fill();
    c.fillStyle = CAPA;
    c.beginPath();
    c.roundRect(122, ey - 88, 20, 176, 10);
    c.fill();
    c.fillStyle = '#b9a8ff';
    c.beginPath();
    c.roundRect(158, ey - 60, 15, 120, 7);
    c.fill();
    estrela(c, 300, ey, 50, OURO, 1, Math.PI);
    // P: as páginas (linhas finas ao longo da borda) e a sombra junto das capas
    const xp = W * 0.68,
      wp = W * 0.15;
    c.fillStyle = '#fff6e2';
    c.fillRect(xp, 0, wp, H);
    for (let x = xp + 3; x < xp + wp - 2; x += 3.2) {
      c.fillStyle = (Math.round(x) % 7) % 2 ? '#e9dcc0' : '#efe4cc';
      c.fillRect(x, 0, 1.3, H);
    }
    c.fillStyle = 'rgba(120,90,40,0.18)';
    c.fillRect(xp, 0, 6, H);
    c.fillRect(xp + wp - 6, 0, 6, H);
    // S
    c.fillStyle = shade(CAPA, -0.04);
    c.fillRect(W * 0.86, 0, W * 0.14, H);
  });
  // as capas: a face de fora (+X na da frente, −X na de trás) leva o desenho; as bordas, liso
  for (const s of [-1, 1]) {
    const rets: Ret[] = s > 0 ? [Cesp, S, S, S, S, S] : [S, C, S, S, S, S];
    const capa = K.mesh(caixaUV(0.009, 0.3, 0.228, 3, 0.0044, rets), '#ffffff', { map: tex });
    capa.position.set(s * 0.0295, 0, 0.114);
    g.add(capa);
  }
  // o miolo
  const miolo = K.mesh(caixaUV(0.0492, 0.286, 0.219, 1, 0.003, [P, P, P, P, P, P]), '#ffffff', { map: tex });
  miolo.position.set(0, 0, 0.1095);
  g.add(miolo);
  // a lombada redonda: dois frisos dourados e a etiqueta no meio (u = 0,5 é o lado de fora, −Z)
  const texL = canvasTex(256, 256, (c, W, H) => {
    c.fillStyle = LOMBADA;
    c.fillRect(0, 0, W, H);
    c.fillStyle = OURO;
    for (const v of [0.08, 0.13, 0.87, 0.92]) c.fillRect(0, linhaV(v, H) - 3, W, 6);
    c.fillStyle = CREME;
    c.beginPath();
    c.roundRect(W * 0.4, linhaV(0.62, H), W * 0.2, H * 0.24, 6);
    c.fill();
    c.fillStyle = LOMBADA;
    c.fillRect(W * 0.46, linhaV(0.58, H), W * 0.08, H * 0.16);
  });
  g.add(K.mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.3, 28, 1, true), '#ffffff', { map: texL }));
  // as pontas da lombada: MEIO disco, só a metade de fora (−Z), um tico recuado. O disco inteiro cobria
  // o topo das capas e do miolo e o livro lia um tubo deitado em cima de uma caixa
  for (const s of [-1, 1]) g.add(at(K.mesh(new THREE.CircleGeometry(0.034, 16, s > 0 ? 0 : Math.PI, Math.PI), LOMBADA), 0, s * 0.1495, 0, (s * -Math.PI) / 2));
  // o cabeceado: o cordão listrado creme e coral na cabeça e no pé do miolo, junto da lombada
  const texCab = canvasTex(16, 64, (c, W, H) => {
    c.fillStyle = CREME;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#ff6b7a';
    for (let y = 0; y < H; y += 8) c.fillRect(0, y, W, 4);
  });
  for (const s of [-1, 1]) {
    const cab = miuda(K, new THREE.CylinderGeometry(0.0042, 0.0042, 0.05, 10, 1), '#ffffff', { map: texCab });
    cab.rotation.z = Math.PI / 2;
    cab.position.set(0, s * 0.1445, 0.031);
    g.add(cab);
  }
  // o fitilho: sai do miolo pelo PÉ (a ponta lateral, −Y), cai rente a ela (o livro pende pela lombada,
  // então pra baixo é +Z) e passa do corte de baixo com a ponta em V
  const L = 0.15;
  const fit = new THREE.Shape();
  fit.moveTo(-0.0062, 0);
  fit.lineTo(0.0062, 0);
  fit.lineTo(0.0062, L);
  fit.lineTo(0, L - 0.009);
  fit.lineTo(-0.0062, L);
  fit.closePath();
  const geoF = new THREE.ExtrudeGeometry(fit, { depth: 0.0016, bevelEnabled: false });
  // o y da forma → +Z (cai), a espessura → −Y (pra fora do pé), o x da forma → +X (base destra)
  geoF.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)));
  const fitilho = miuda(K, geoF, '#ff6b7a');
  fitilho.position.set(0.006, -0.1432, 0.125);
  g.add(fitilho);
}

export function montaProp(K: Kit, id: Prop): THREE.Group {
  const g = new THREE.Group();
  g.name = 'prop:' + id;
  if (id === 'garrafa') garrafa(K, g);
  else if (id === 'halter') halter(K, g);
  else if (id === 'copo') copo(K, g);
  else if (id === 'coqueteleira') coqueteleira(K, g);
  else if (id === 'suco') suco(K, g);
  else if (id === 'xicara') xicara(K, g);
  else if (id === 'planta') planta(K, g);
  else if (id === 'maleta') maleta(K, g);
  else if (id === 'livro') livro(K, g);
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
