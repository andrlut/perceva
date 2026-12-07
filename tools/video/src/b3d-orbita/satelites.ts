// Órbita sem anel (24/11). O André: "só a órbita mesmo, girando, com alguns elementos onde a gente vai
// desbloqueando". Então: um RASTRO de pontinhos inclinado como o anel de um planeta (gira mesmo sem
// nenhum satélite) e até 6 SATÉLITES, um por área da vida, destravados na ordem do app (theme/dimensions:
// saúde, corpo, mente, prosperidade, vínculos, ofício). Cada satélite é um brinquedinho no mesmo toon +
// contorno da cabeça, com a cor da área.
//
// Contrato usado por orbita.ts: montaSatelites(cfg) → { grupo, anima(t, centro, roll), dispose }.
// `grupo` vai pra cena em coordenadas do mundo; `anima` recebe o centro da cabeça e o roll dela a cada quadro.
// Tudo é função de t (dá pra renderizar quadro solto no Remotion).
//
// A órbita é armada pela CÂMERA (revisão de 24/11): presa ao mundo, de perfil todo satélite ficava de lado
// (lasca) e o do lado da câmera parava na bochecha; de costas, o de trás virava presilha no cabelo. Agora a
// volta é a mesma de qualquer ângulo: a frente da órbita é sempre a frente da TELA, com profundidade real
// (passa na frente da gola, some atrás da cabeça). Quem arma é um gatilho que roda no começo de cada render.
//
// O desvio dos braços também é sozinho: o satélite acha o corpo na cena (o irmão com 'topo-corpo' visível)
// e se RECOLHE quando uma mão ou o objeto dela passa (encolher contínuo, nunca salta de lugar).
import * as THREE from 'three';
import { acabamentoDe } from './motor/acabamento';
import { canvasTex, Kit, loft, mix, shade, smooth, TAU, torno, type Perfil } from './motor/kit';

export type SatelitesCfg = {
  /** quantos estão desbloqueados (0..6) */
  n: number;
  /** a cor da pessoa (destaque) */
  cor: string;
  /** meia-altura da cabeça no mundo */
  raioCabeca: number;
  /** opcional: meia-largura da cabeça no mundo, COM cabelo (um black largo engoliria a órbita) */
  meiaLargura?: number;
  /**
   * o rastro de pontinhos (o "anel" da órbita). 25/11, o André: "não precisa desses anéis; só as coisas
   * flutuando nessa órbita fica mais harmônico" — então é opção, desligada por padrão.
   */
  rastro?: boolean;
};

/**
 * um pedaço do corpo que o satélite evita: segmento a→b com raio r (mundo); a = b é uma bola.
 * `tela`: conta também o que se cruza NA TELA. 'frente' = o satélite que passa na frente dele se recolhe
 * (braço, mão); 'sempre' = na frente ou atrás (o objeto na mão: no gole, o brilho espiando atrás do
 * copo virava faísca no nariz; na rosca, dois halteres na mão).
 */
export type Membro = { a: THREE.Vector3; b: THREE.Vector3; r: number; tela?: 'frente' | 'sempre' };

export type OpcoesAnima = {
  /** pose de FOTO (avatar de 72 px, card parado): ângulos fixos com a frente livre, em vez da volta */
  foto?: boolean;
};

export type Satelites = {
  grupo: THREE.Group;
  /** do centro da cabeça até a borda do satélite mais aberto (mundo): o enquadre de rosto precisa caber isso */
  raioVisual: number;
  /**
   * `evita` (opcional): sem ele, o satélite acha o corpo na cena sozinho; `[]` desliga o desvio.
   * `opc.foto`: pose de foto.
   */
  anima(t: number, centro: THREE.Vector3, roll: number, evita?: Membro[], opc?: OpcoesAnima): void;
  /** esquece a largura medida e o corpo achado: mede de novo no próximo `anima` (o corpo ou a cabeça foi trocado) */
  remede(): void;
  /** arma a órbita pra esta câmera (o gatilho do render chama sozinho; a folha chama pra medir) */
  olha(cam: THREE.Camera): void;
  dispose(): void;
};

/**
 * Os membros que cruzam a órbita, lidos dos ossos do corpo (shL/elL/wrL e o lado R): a linha dos ombros,
 * os braços, o antebraço esticado além do pulso (a mão) e, se a mão segura algo, uma bola em volta do
 * objeto (na rosca o halter de verdade e o halter-satélite liam como dois halteres na mão). Cacheado por corpo.
 */
type CacheMembros = { ossos: THREE.Object3D[]; m: Membro[]; props: Membro[]; ativos: Membro[] };
const CACHE_MEMBROS = new WeakMap<THREE.Object3D, CacheMembros>();
const MAO = new THREE.Vector3();
const CAIXA = new THREE.Box3();
const BOLA = new THREE.Sphere();
const PILHA: THREE.Object3D[] = [];
/** o objeto visível na mão (o grupo 'prop:<id>' de props.ts), sem closures no laço quente */
function objetoNaMao(pulso: THREE.Object3D): THREE.Object3D | null {
  PILHA.length = 0;
  PILHA.push(pulso);
  while (PILHA.length) {
    const o = PILHA.pop()!;
    if (!o.visible) continue;
    if (o.name.startsWith('prop:') && o.name !== 'prop:nada') return o;
    for (let i = 0; i < o.children.length; i++) PILHA.push(o.children[i]);
  }
  return null;
}
export function membrosDoCorpo(corpo: THREE.Object3D): Membro[] {
  let c = CACHE_MEMBROS.get(corpo);
  if (!c) {
    const ossos = ['shL', 'elL', 'wrL', 'shR', 'elR', 'wrR'].map((n) => corpo.getObjectByName(n));
    if (ossos.some((o) => !o)) return [];
    const v = () => new THREE.Vector3();
    c = {
      ossos: ossos as THREE.Object3D[],
      // a linha dos ombros só conta se bater: se contasse na tela, a passada da frente sumiria sempre
      // atrás da mão vazia é oclusão (com 'sempre' no antebraço, no comemorar sempre havia um sumido)
      m: [
        { a: v(), b: v(), r: 0.09 },
        { a: v(), b: v(), r: 0.065, tela: 'frente' },
        { a: v(), b: v(), r: 0.075, tela: 'frente' },
        { a: v(), b: v(), r: 0.065, tela: 'frente' },
        { a: v(), b: v(), r: 0.075, tela: 'frente' },
      ],
      props: [
        { a: v(), b: v(), r: 0, tela: 'sempre' },
        { a: v(), b: v(), r: 0, tela: 'sempre' },
      ],
      ativos: [],
    };
    CACHE_MEMBROS.set(corpo, c);
  }
  const [shL, elL, wrL, shR, elR, wrR] = c.ossos;
  const [ombros, bL, aL, bR, aR] = c.m;
  shL.getWorldPosition(ombros.a);
  shR.getWorldPosition(ombros.b);
  bL.a.copy(ombros.a);
  elL.getWorldPosition(bL.b);
  aL.a.copy(bL.b);
  wrL.getWorldPosition(aL.b);
  aL.b.add(MAO.subVectors(aL.b, aL.a).setLength(0.12));
  bR.a.copy(ombros.b);
  elR.getWorldPosition(bR.b);
  aR.a.copy(bR.b);
  wrR.getWorldPosition(aR.b);
  aR.b.add(MAO.subVectors(aR.b, aR.a).setLength(0.12));
  c.ativos.length = 0;
  for (let i = 0; i < c.m.length; i++) c.ativos.push(c.m[i]);
  for (let i = 0; i < 2; i++) {
    const obj = objetoNaMao(i ? wrR : wrL);
    if (!obj) continue;
    CAIXA.setFromObject(obj).getBoundingSphere(BOLA);
    const p = c.props[i];
    p.a.copy(BOLA.center);
    p.b.copy(BOLA.center);
    p.r = BOLA.radius * 0.85;
    c.ativos.push(p);
  }
  return c.ativos;
}

/** as 6 áreas, na ordem em que destravam (a mesma do app) */
export const AREAS = [
  { id: 'health', nome: 'Saúde', cor: '#FF6B7A' },
  { id: 'body', nome: 'Corpo', cor: '#FF8A3D' },
  { id: 'mind', nome: 'Mente', cor: '#B07BFF' },
  { id: 'wealth', nome: 'Prosperidade', cor: '#FFC83D' },
  { id: 'bonds', nome: 'Vínculos', cor: '#4DD0FF' },
  { id: 'craft', nome: 'Ofício', cor: '#2EC4B6' },
] as const;
export type AreaId = (typeof AREAS)[number]['id'];

// ---- a órbita, tudo em raios da cabeça (a cabeça vai do tamanho normal ao "Planeta", e há abacate e brócolis)
/**
 * Raio. Colada (1,55) os satélites dos lados viravam brinco; 1,85 passava da largura do enquadre de rosto
 * (o avatar de 72 px cortava o satélite). Com a órbita armada pela câmera, 1,7 já fica longe do rosto.
 */
const R_ORBITA = 1.7;
/**
 * com cabelo largo (meiaLargura), do cabelo ao centro do satélite: meio satélite e um fio de ar (com 0,36
 * a engrenagem do lado da câmera ainda raspava na concha do fone, por causa da perspectiva)
 */
const FOLGA_CABELO = 0.42;
/** o centro da órbita desce: a frente passa SOB o queixo (e sob o focinho da vaca), nunca no rosto */
const DESCE = 0.55;
/** frente pra baixo e +X um pouco mais baixo, como o anel de antes (0,34; −0,2), mais aberta: lê como órbita, não colar */
const INCL_X = 0.5;
const INCL_Z = -0.16;
/** meio-tamanho de um satélite */
const TAM = 0.29;
/** segundos por volta */
const PERIODO = 8;
const N_PONTOS = 64;
/**
 * Na frente o satélite cruza a gola. Parado ali ele vira broche, gravata-borboleta, pingente — e cobre o
 * decote com a base do pescoço. Então ele DEMORA pouco na frente (cruza num passe, ~5× mais rápido) e anda
 * normal nos lados e atrás da cabeça. É o andamento de um cometa no periélio: rápido onde está mais perto.
 * PRESSA = quanto do tempo some na frente; LARGURA = quão concentrado na frente (maior = mais estreito).
 */
const PRESSA = 0.88,
  LARGURA_PRESSA = 1.6;
/** tabela ângulo-no-tempo → ângulo-na-órbita (o inverso da "demora" acumulada), periódica */
const LUT_N = 1024;
const LUT = (() => {
  const M = 8192;
  const acum = new Float64Array(M + 1);
  let s = 0;
  for (let i = 0; i < M; i++) {
    acum[i] = s;
    const a = ((i + 0.5) / M) * TAU;
    s += 1 - PRESSA * Math.exp(LARGURA_PRESSA * (Math.cos(a - Math.PI / 2) - 1));
  }
  acum[M] = s;
  const inv = new Float64Array(LUT_N + 1);
  let j = 0;
  for (let k = 0; k <= LUT_N; k++) {
    const alvo = (k / LUT_N) * s;
    while (j < M - 1 && acum[j + 1] < alvo) j++;
    const u = Math.min(1, Math.max(0, (alvo - acum[j]) / Math.max(1e-12, acum[j + 1] - acum[j])));
    inv[k] = ((j + u) / M) * TAU;
  }
  return inv;
})();
/** ângulo no tempo (uniforme) → ângulo na órbita (0 = lado +X da tela, π/2 = frente, −π/2 = atrás da cabeça) */
const curva = (phi: number) => {
  const volta = Math.floor(phi / TAU);
  const x = ((phi - volta * TAU) / TAU) * LUT_N;
  const i = Math.min(LUT_N - 1, Math.floor(x));
  return volta * TAU + LUT[i] + (LUT[i + 1] - LUT[i]) * (x - i);
};
/** na frente o satélite fica 45% menor: anula a perspectiva (está mais perto) e cobre menos a gola */
const ENCOLHE_FRENTE = 0.45;
/** quanto o satélite vira pra fora da órbita (0 = sempre de frente pra câmera) */
const VIRA = 0.45;
/** raio dos pontinhos do rastro: o da frente de cada cauda e o do fim dela */
const P_MAX = 0.066,
  P_MIN = 0.02;
/**
 * O rastro SOME no setor da frente: os pontinhos sobre o decote desenhavam um colar de contas (tachas no
 * blazer, dois "olhinhos" no pescoço marrom). Os dois arcos dos lados bastam pra mostrar o giro.
 */
const rastroNaFrente = (sa: number) => 1 - smooth(0.5, 0.85, sa);
/**
 * No desvio, quanto vale a distância em profundidade (ao longo da câmera). Satélite ATRÁS do braço: vale
 * inteira (o braço o tapa, é oclusão; só recolhe se bater). Satélite NA FRENTE de um membro de `tela`
 * (braço, mão, objeto): vale 15% — parado em cima do braço ele lia como pulseira (comemorar) ou broche no
 * antebraço (gole), mesmo a um palmo de distância em profundidade; então ele se recolhe ao cruzar na tela.
 * Nos dois lados a conta é igual em profundidade zero: continua contínuo.
 */
const PESO_FRENTE = 0.15;
/** a faixa do recolher, em tamanhos de satélite a partir da pele do membro: larga = some devagar, sem estalo */
const FAIXA_RECOLHE = 2.2;
/**
 * Pose de foto: ângulos fixos por quantidade, frente livre. Primeiro os dois lados (um tico pra frente),
 * depois os lados de trás (ao lado da cabeça, mais altos) e, com 5 e 6, atrás da cabeça (escondidos).
 * Com 0, as duas caudas do rastro ficam nos lados.
 */
const VAGAS_FOTO = [0.3, Math.PI - 0.3, -0.55, Math.PI + 0.55, -Math.PI / 2 + 0.25, -Math.PI / 2 - 0.25];
const CAUDAS_FOTO = [0.3, Math.PI + 0.6];

type Obj = { g: THREE.Group; anima(t: number): void };

// ------------------------------------------------------------------ formas

type Contorno = (u: number, o: THREE.Vector2) => void;

/**
 * Almofada: um contorno fechado (anti-horário, visto de frente) inflado em volume. Cada anel é o mesmo
 * contorno encolhido pro centro, com espessura ±H; `e` < 1 achata as faces (biscoito), 1 = elipsoide;
 * `afina` > 0 afina a espessura pra borda (as pontas do brilho ficam finas, o miolo alto).
 * Dá um brinquedo fofo, sem quina, e normais lisas — o contorno (casca) não racha.
 */
function almofada(P: Contorno, H: number, e: number, afina = 0, nu = 128, nv = 22): THREE.BufferGeometry {
  const q = new THREE.Vector2();
  return loft(
    (v, u, o) => {
      const f = (v - 0.5) * Math.PI;
      const c = Math.cos(f),
        s = Math.sin(f);
      const rho = Math.pow(Math.max(0, c), e);
      P(u, q);
      o.set(q.x * rho, q.y * rho, Math.sign(s) * Math.pow(Math.abs(s), e) * H * (1 - afina * rho));
    },
    nv,
    nu,
    { baixo: true, cima: true },
  );
}

/**
 * Arredonda um contorno: reamostra por comprimento de arco (a ponta do coração anda devagar no parâmetro)
 * e passa uma média circular. Sem isso a cúspide e a fenda do coração viravam um vinco no meio dele.
 */
function suaviza(P: Contorno, n = 360, janela = 4, passes = 3): Contorno {
  const M = 2048;
  const d: THREE.Vector2[] = [];
  const L = [0];
  for (let i = 0; i <= M; i++) {
    const q = new THREE.Vector2();
    P(i / M, q);
    d.push(q);
    if (i) L.push(L[i - 1] + q.distanceTo(d[i - 1]));
  }
  let pts: THREE.Vector2[] = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * L[M];
    while (j < M && L[j] < s) j++;
    const t = (s - L[j - 1]) / Math.max(1e-9, L[j] - L[j - 1]);
    pts.push(d[j - 1].clone().lerp(d[j], t));
  }
  for (let p = 0; p < passes; p++) {
    const ant = pts;
    pts = ant.map((_, i) => {
      const a = new THREE.Vector2();
      for (let k = -janela; k <= janela; k++) a.add(ant[(i + k + n) % n]);
      return a.multiplyScalar(1 / (2 * janela + 1));
    });
  }
  return (u, o) => {
    const x = (((u % 1) + 1) % 1) * n;
    const i = Math.floor(x);
    o.copy(pts[i % n]).lerp(pts[(i + 1) % n], x - i);
  };
}

/** o coração clássico (curva de 16·sen³), centrado e com raio ~1, ponta e fenda arredondadas */
const contornoCoracao = suaviza((u, o) => {
  const t = -u * TAU;
  const s = Math.sin(t);
  o.set((16 * s * s * s) / 16.2, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.6) / 15.4);
});

/**
 * brilho de 4 pontas (o ícone "sparkles" da mente): lados côncavos de superelipse (expoente > 2), a ponta
 * de cima e a de baixo mais longas. Pétala gorda virava hélice / "X".
 */
const contornoBrilho = suaviza(
  (u, o) => {
    const s = u * TAU;
    const c = Math.cos(s),
      n = Math.sin(s);
    const p = 3.0;
    o.set(0.8 * Math.sign(c) * Math.pow(Math.abs(c), p), Math.sign(n) * Math.pow(Math.abs(n), p));
  },
  360,
  2,
  2,
);

const DENTES = 8;
/** engrenagem de 8 dentes, dente com canto redondo */
const contornoEngrenagem = (u: number, o: THREE.Vector2) => {
  const th = u * TAU;
  const w = (((th / TAU) * DENTES) % 1 + 1) % 1;
  const d = smooth(0.04, 0.2, w) - smooth(0.48, 0.64, w);
  const r = 0.74 + 0.26 * d;
  o.set(r * Math.cos(th), r * Math.sin(th));
};

/** disco de borda redonda (anilha, moeda): perfil de torno com eixo em Y, de −h a +h */
function disco(r: number, h: number, q: number, n = 6): Perfil {
  const p: Perfil = [{ y: -h, r: 0 }];
  for (let k = 0; k <= n; k++) {
    const a = -Math.PI / 2 + (k / n) * (Math.PI / 2);
    p.push({ y: -(h - q) + q * Math.sin(a), r: r - q + q * Math.cos(a) });
  }
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * (Math.PI / 2);
    p.push({ y: h - q + q * Math.sin(a), r: r - q + q * Math.cos(a) });
  }
  p.push({ y: h, r: 0 });
  return p;
}

// ------------------------------------------------------------------ os 6 satélites (cada um cabe num raio ~1)

/** saúde: coração que bate */
function coracao(K: Kit, cor: string): Obj {
  const g = new THREE.Group();
  const m = K.mesh(almofada(contornoCoracao, 0.4, 0.62), cor);
  g.add(m);
  return {
    g,
    anima(t) {
      // duas batidas curtas a cada 1,5 s: é saúde, não enfeite
      const f = (t % 1.5) / 1.5;
      const b = Math.exp(-(((f - 0.06) / 0.045) ** 2)) + 0.55 * Math.exp(-(((f - 0.22) / 0.045) ** 2));
      m.scale.setScalar(1 + 0.09 * b);
      g.rotation.set(0.1, 0.55 * Math.sin((TAU * t) / 3.6), 0.08 * Math.sin((TAU * t) / 2.7));
    },
  };
}

/** corpo: halter de anilhas */
function halter(K: Kit, cor: string): Obj {
  const g = new THREE.Group();
  const h = new THREE.Group();
  g.add(h);
  const barra = K.capsula(0.07, 1.56, '#ECE8FF');
  barra.rotation.z = Math.PI / 2;
  h.add(barra);
  const gA = torno(disco(0.4, 0.15, 0.08), 32, 28);
  gA.rotateZ(-Math.PI / 2);
  const gB = torno(disco(0.29, 0.09, 0.05), 32, 24);
  gB.rotateZ(-Math.PI / 2);
  for (const s of [-1, 1]) {
    const a = K.mesh(gA, cor);
    a.position.x = s * 0.47;
    h.add(a);
    const b = K.mesh(gB, shade(cor, -0.06));
    b.position.x = s * 0.69;
    h.add(b);
  }
  h.scale.setScalar(1 / 0.86);
  return {
    g,
    anima(t) {
      // na diagonal: deitado, passando na gola, virava gravata-borboleta
      g.rotation.set(0.22, 0.6 * Math.sin((TAU * t) / 4.2), 0.72 + 0.12 * Math.sin((TAU * t) / 3.1));
    },
  };
}

/** mente: brilho de 4 pontas com um brilhinho menor do lado (o ✦ do ícone), girando no próprio plano */
function brilho(K: Kit, cor: string): Obj {
  const g = new THREE.Group();
  const geo = almofada(contornoBrilho, 0.34, 0.8, 0.6, 160);
  const m = K.mesh(geo, cor);
  m.scale.setScalar(0.92);
  m.position.set(-0.06, -0.05, 0);
  g.add(m);
  const p = K.mesh(geo, mix(cor, '#ffffff', 0.35));
  p.scale.setScalar(0.36);
  p.position.set(0.62, 0.6, 0.06);
  p.rotation.z = 0.35;
  g.add(p);
  return {
    g,
    anima(t) {
      g.rotation.set(0, 0.2 * Math.sin((TAU * t) / 3.8), 0.25 * Math.sin((TAU * t) / 5.2));
      // o grande pisca devagar (respira), o pequeno gira: é o "acender" da ideia
      m.scale.setScalar(0.92 * (1 + 0.05 * Math.sin((TAU * t) / 1.9)));
      p.rotation.z = 0.35 + (TAU * t) / 4.5;
    },
  };
}

/** prosperidade: moeda dourada com aro e "$" dos dois lados */
function moeda(K: Kit, cor: string): Obj {
  const g = new THREE.Group();
  const perfil: Perfil = [
    { y: -0.17, r: 0 },
    { y: -0.17, r: 0.7 },
    { y: -0.155, r: 0.86 },
    { y: -0.11, r: 0.95 },
    { y: -0.05, r: 0.995 },
    { y: 0.05, r: 0.995 },
    { y: 0.11, r: 0.95 },
    { y: 0.155, r: 0.87 },
    { y: 0.17, r: 0.8 },
    { y: 0.16, r: 0.75 },
    { y: 0.115, r: 0.71 },
    { y: 0.105, r: 0.64 },
    { y: 0.105, r: 0 },
  ];
  const geo = torno(perfil, 40, 64);
  geo.rotateX(Math.PI / 2);
  g.add(K.mesh(geo, cor, { metal: true }));
  const tex = canvasTex(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = shade(cor, -0.2, -0.05);
    c.font = '900 104px Manrope, Arial Black, Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('$', w / 2, h / 2 + 6);
  });
  const gD = new THREE.CircleGeometry(0.6, 32);
  for (const lado of [1, -1]) {
    const d = K.mesh(gD, '#ffffff', { map: tex, transparent: true, polyOff: 2 });
    d.position.z = lado > 0 ? 0.109 : -0.173;
    d.rotation.y = lado > 0 ? 0 : Math.PI;
    g.add(d);
  }
  return {
    g,
    anima(t) {
      g.rotation.set(0.12, 0.95 * Math.sin((TAU * t) / 4.0), 0.14);
    },
  };
}

/**
 * vínculos: dois elos entrelaçados (um laço). Os planos dos elos abrem 1 rad entre si e os dois giram
 * juntos em volta da linha que une os centros: sempre há um elo aberto pra câmera (de lado, um só vira "G").
 */
function elos(K: Kit, cor: string): Obj {
  const g = new THREE.Group();
  const h = new THREE.Group();
  g.add(h);
  const a = K.toro(0.42, 0.12, cor, undefined, TAU, 14, 56);
  a.position.x = -0.25;
  a.rotation.x = -0.5;
  h.add(a);
  const b = K.toro(0.42, 0.12, mix(cor, '#ffffff', 0.45), undefined, TAU, 14, 56);
  b.position.x = 0.25;
  b.rotation.x = 0.5;
  h.add(b);
  h.scale.setScalar(1 / 0.82);
  return {
    g,
    anima(t) {
      g.rotation.set(0.1, 0.4 * Math.sin((TAU * t) / 4.6), 0.2);
      // ±0,6: com os planos abertos 1 rad, nenhum elo chega de quina (a 0,9 o claro ficava de lado e virava "G")
      h.rotation.x = 0.6 * Math.sin((TAU * t) / 6.5);
    },
  };
}

/** ofício: engrenagem girando, com o eixo claro no meio */
function engrenagem(K: Kit, cor: string): Obj {
  const g = new THREE.Group();
  g.add(K.mesh(almofada(contornoEngrenagem, 0.24, 0.42, 0, 192, 20), cor));
  const eixo = K.esfera(0.3, 0.3, 0.1, mix(cor, '#ffffff', 0.6));
  eixo.position.z = 0.22;
  g.add(eixo);
  const furo = K.esfera(0.12, 0.12, 0.05, shade(cor, -0.2), { ol: false });
  furo.position.z = 0.3;
  g.add(furo);
  return {
    g,
    anima(t) {
      g.rotation.set(0.16, 0.3 * Math.sin((TAU * t) / 4.4), -(TAU * t) / 7.5);
    },
  };
}

const FABRICA: Record<AreaId, (K: Kit, cor: string) => Obj> = {
  health: coracao,
  body: halter,
  mind: brilho,
  wealth: moeda,
  bonds: elos,
  craft: engrenagem,
};

const novoKit = () => new Kit('toon', acabamentoDe('polido'));

// ------------------------------------------------------------------ a órbita

const SEM: Membro[] = [];

export function montaSatelites(cfg: SatelitesCfg): Satelites {
  const grupo = new THREE.Group();
  grupo.name = 'satelites';
  const K = novoKit();
  const r = Math.max(0.12, cfg.raioCabeca);
  const n = Math.max(0, Math.min(AREAS.length, Math.round(cfg.n)));
  // cabelo largo (black, cachos, dreads) passa da cabeça: a órbita abre pra não entrar nele. Sem
  // cfg.meiaLargura, a largura é MEDIDA na cena no primeiro quadro (medeCabeca, abaixo)
  let R = R_ORBITA * r;
  /**
   * o semi-eixo da FRENTE/TRÁS não abre com o cabelo: aberto, a passada da frente descia pro peito (nos
   * dreads da Bia, 1,55 r abaixo do centro). Só os lados abrem; a frente fica sempre logo abaixo do queixo.
   */
  let RZ = R;
  const RInicial = Math.max(R, (cfg.meiaLargura ?? 0) + FOLGA_CABELO * r);
  let medida = cfg.meiaLargura != null;
  const cabecas = n > 0 ? n : 2;
  const passo = TAU / cabecas;
  let vao = 0;

  // o plano da órbita (inclinado): x = lado, z = frente; ângulo 0 = lado +X, π/2 = frente
  const plano = new THREE.Group();
  plano.name = 'orbita-plano';
  grupo.add(plano);

  // ---- o rastro: cada satélite puxa uma cauda de pontinhos que afinam pra trás. Sem satélite, duas
  // caudas vazias (cometas) — é o que mostra que a órbita GIRA até numa foto parada
  const geoP = new THREE.SphereGeometry(1, 10, 8);
  // a cor da pessoa puxada um tico pro violeta do palco: no fundo claro o amarelo e o ciano somiam
  const matP = new THREE.MeshBasicMaterial({ color: mix(cfg.cor, '#5a4aa8', 0.2), transparent: true, opacity: 0.8, depthWrite: false });
  const pontos = new THREE.InstancedMesh(geoP, matP, N_PONTOS);
  pontos.name = 'orbita-rastro';
  pontos.userData.ol = false;
  const comRastro = cfg.rastro === true;
  pontos.visible = comRastro;
  plano.add(pontos);
  /** tamanho de um ponto que está `atras` (radianos) da cabeça da sua cauda, numa cauda de comprimento `L` */
  const tamCauda = (atras: number, L: number) => {
    const u = vao > 0 ? (atras - vao) / (L - vao) : atras / L;
    return u >= 0 && u < 1 ? (P_MIN + (P_MAX - P_MIN) * Math.pow(1 - u, 1.5)) * r : 0;
  };
  // na volta, o tamanho de cada ponto é fixo (ele anda junto com a sua cauda); só a posição muda por quadro
  const raioPonto = new Float64Array(N_PONTOS);
  const defineR = (novo: number) => {
    R = novo;
    RZ = Math.min(R, R_ORBITA * r);
    vao = n > 0 ? (TAM * 1.25 * r) / R : 0;
    for (let k = 0; k < N_PONTOS; k++) {
      const phi = (k / N_PONTOS) * TAU;
      // quanto este ponto está ATRÁS da cabeça de cauda mais próxima (as cabeças ficam em i·passo)
      raioPonto[k] = tamCauda((((-phi) % passo) + passo) % passo, passo);
    }
  };
  defineR(RInicial);
  const mx = new THREE.Matrix4(),
    q0 = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    sc = new THREE.Vector3();

  // ---- os satélites
  const sats = AREAS.slice(0, n).map((a, i) => {
    const o = FABRICA[a.id](K, a.cor);
    const pivo = new THREE.Group();
    pivo.name = 'sat-' + a.id;
    pivo.add(o.g);
    grupo.add(pivo);
    return { o, pivo, ang: i * passo, fase: i * 1.37, a: 0 };
  });
  K.contornoTudo(grupo);

  // ---- o gatilho: uma malha que não desenha nada e é a PRIMEIRA da lista opaca. O onBeforeRender dela
  // roda antes de qualquer objeto ter a matriz de câmera calculada, então dá pra armar a órbita pra
  // câmera deste render. Os satélites e o rastro mudam de lugar DEPOIS do corte por frustum: sem corte.
  const geoG = new THREE.PlaneGeometry(1e-4, 1e-4);
  const matG = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
  const gatilho = new THREE.Mesh(geoG, matG);
  gatilho.name = 'orbita-gatilho';
  gatilho.renderOrder = -1e9;
  grupo.add(gatilho);
  grupo.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
  });

  // ---- o estado do último quadro (a folha de conferência lê `ultimo`)
  const est = {
    t: 0,
    centro: new THREE.Vector3(),
    roll: 0,
    evita: undefined as Membro[] | undefined,
    foto: false,
    /** de onde a câmera olha (yaw em volta da cabeça); 0 = de frente, até o primeiro render */
    yaw: 0,
  };
  const olho = new THREE.Vector3(0, 0, 1);

  // ---- o corpo, achado na cena: o irmão cuja 'topo-corpo' está visível (na fonte da cabeça ela é escondida)
  let corpo: THREE.Object3D | null = null;
  const wp = new THREE.Vector3();
  const acimaVisivel = (o: THREE.Object3D | null) => {
    for (; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  const achaCorpo = (cena: THREE.Object3D) => {
    if (corpo && corpo.parent === cena) return corpo;
    corpo = null;
    let dMin = Infinity;
    for (const c of cena.children) {
      if (c === grupo) continue;
      const topo = c.getObjectByName('topo-corpo');
      if (!topo || !acimaVisivel(topo)) continue;
      topo.getWorldPosition(wp);
      const d = Math.hypot(wp.x - est.centro.x, wp.z - est.centro.z);
      if (d < dMin) {
        dMin = d;
        corpo = c;
      }
    }
    return corpo;
  };
  const membrosDaCena = (): Membro[] => {
    const cena = grupo.parent;
    const c = cena ? achaCorpo(cena) : null;
    return c ? membrosDoCorpo(c) : SEM;
  };

  /**
   * Mede a cabeça na cena, uma vez: o irmão (fora o corpo) cujo visível contém o centro. A meia-largura é o
   * maior raio horizontal do que está visível na faixa de altura por onde os satélites passam NOS LADOS
   * (da altura do meio da cabeça até um tico abaixo do queixo): o black da Lúcia engolia os satélites e os
   * dreads da Bia viravam contas de cabelo. Orelha de vaca e topo do black (acima da faixa) e cabelo
   * comprido lá embaixo não abrem a órbita à toa.
   */
  const caixa = new THREE.Box3(),
    cx = new THREE.Box3();
  const medeCabeca = () => {
    const cena = grupo.parent;
    if (medida || !cena) return;
    medida = true;
    const c0 = achaCorpo(cena);
    const visiveis = (raiz: THREE.Object3D, fn: (m: THREE.Mesh) => void) =>
      raiz.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !m.userData.outline && m.geometry?.attributes.position) fn(m);
      });
    for (const filho of cena.children) {
      if (filho === grupo || filho === c0 || !filho.visible || (filho as THREE.Light).isLight) continue;
      filho.updateMatrixWorld(true);
      caixa.makeEmpty();
      visiveis(filho, (m) => {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        caixa.union(cx.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld));
      });
      if (caixa.isEmpty() || !caixa.containsPoint(est.centro)) continue;
      const y0 = est.centro.y - 1.15 * r,
        y1 = est.centro.y + 0.05 * r;
      let meia = 0;
      visiveis(filho, (m) => {
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          wp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (wp.y < y0 || wp.y > y1) continue;
          meia = Math.max(meia, Math.hypot(wp.x - est.centro.x, wp.z - est.centro.z));
        }
      });
      if (meia + FOLGA_CABELO * r > R) defineR(meia + FOLGA_CABELO * r);
      return;
    }
  };

  const w = new THREE.Vector3(),
    cp = new THREE.Vector3(),
    ab = new THREE.Vector3(),
    dv = new THREE.Vector3();
  const pertoDe = (pos: THREE.Vector3, m: Membro) => {
    ab.subVectors(m.b, m.a);
    const L2 = ab.lengthSq();
    const k = L2 > 1e-9 ? Math.max(0, Math.min(1, cp.subVectors(pos, m.a).dot(ab) / L2)) : 0;
    return cp.copy(m.a).addScaledVector(ab, k);
  };
  /**
   * O satélite se RECOLHE quando um membro passa perto (1 = inteiro, 0 = sumiu). É função contínua da
   * posição: sem decidir lado nem empurrar, ele nunca salta de lugar entre um quadro e outro. Na faixa
   * toda o satélite encolhido não encosta no membro.
   */
  const recolhe = (pos: THREE.Vector3, esc: number, evita: Membro[]) => {
    let k = 1;
    for (let i = 0; i < evita.length; i++) {
      const m = evita[i];
      dv.subVectors(pos, pertoDe(pos, m));
      const fundo = dv.dot(olho);
      if (m.tela === 'sempre' || (m.tela === 'frente' && fundo > 0)) dv.addScaledVector(olho, -fundo * (1 - PESO_FRENTE));
      k = Math.min(k, smooth(m.r, m.r + FAIXA_RECOLHE * esc, dv.length()));
    }
    return k;
  };

  /** põe tudo no lugar pro yaw da câmera guardado em `est` (só transformações: o render pode chamar) */
  const arma = () => {
    const { t, centro, roll, yaw } = est;
    olho.set(Math.sin(yaw), 0, Math.cos(yaw));
    // o roll da cabeça é em torno do Z do mundo: na tela ele aparece × cos(yaw) (de perfil, some)
    const rollTela = roll * Math.cos(yaw);
    plano.position.set(centro.x, centro.y - DESCE * r, centro.z);
    plano.rotation.set(INCL_X, yaw, INCL_Z + rollTela, 'YXZ');
    plano.updateMatrixWorld(true);
    const evita = est.evita ?? membrosDaCena();
    for (const s of sats) {
      const a = s.a;
      const sa = Math.sin(a);
      w.set(R * Math.cos(a), 0, RZ * sa);
      plano.localToWorld(w);
      // balanço pequeno, fora de fase entre eles; na frente não (desceria pro peito)
      if (!est.foto) w.y += 0.05 * r * Math.sin((TAU * t) / 2.6 + s.fase) * (1 - smooth(0.3, 0.8, sa));
      const esc = TAM * r * (1 - ENCOLHE_FRENTE * Math.max(0, sa) ** 2);
      const k = evita.length ? recolhe(w, esc, evita) : 1;
      if (k < 0.12) {
        // sumiu. Abaixo de 12% ele era um cisco de 2 px com contorno (sujeira na foto); o salto de 12% pra
        // zero não se vê. A visibilidade já foi decidida antes do gatilho, então ele vai pra longe do quadro
        // (encolhido a zero, o contorno de 1 px viraria um pontinho)
        s.pivo.position.set(w.x, w.y - 1e4, w.z);
        s.pivo.scale.setScalar(1e-3);
      } else {
        s.pivo.position.copy(w);
        s.pivo.scale.setScalar(esc * k);
      }
      // de frente pra câmera, virado um tanto (~24°) pra fora da órbita: nos lados ele não fica chapado
      s.pivo.rotation.set(0, yaw + Math.atan2(VIRA * Math.cos(a), 1 + VIRA * sa), rollTela * 0.6);
    }
  };

  const api: Satelites = {
    grupo,
    // getter: a largura da cabeça só é medida no primeiro quadro
    get raioVisual() {
      return R + TAM * r * 1.1;
    },
    anima(t, centro, roll, evita, opc) {
      est.t = t;
      est.centro.copy(centro);
      est.roll = roll;
      est.evita = evita;
      est.foto = !!opc?.foto;
      medeCabeca();
      // ângulo crescente = pra frente (do lado +X pra frente e daí pro −X): as caudas ficam em ângulo menor
      const giro = (TAU * t) / PERIODO;
      for (let i = 0; i < sats.length; i++) sats[i].a = est.foto ? VAGAS_FOTO[i] : curva(sats[i].ang + giro);
      // o rastro vive no plano da órbita (não depende da câmera): as instâncias sobem pra GPU antes do gatilho
      for (let k = 0; comRastro && k < N_PONTOS; k++) {
        let a: number, tam: number;
        if (est.foto) {
          a = (k / N_PONTOS) * TAU;
          tam = 0;
          const L = Math.min(passo, 1.15);
          const heads = n > 0 ? sats.length : CAUDAS_FOTO.length;
          for (let i = 0; i < heads; i++) {
            const h = n > 0 ? sats[i].a : CAUDAS_FOTO[i];
            tam = Math.max(tam, tamCauda((((h - a) % TAU) + TAU) % TAU, L));
          }
        } else {
          a = curva((k / N_PONTOS) * TAU + giro);
          tam = raioPonto[k];
        }
        p.set(R * Math.cos(a), 0, RZ * Math.sin(a));
        sc.setScalar(Math.max(tam * rastroNaFrente(Math.sin(a)), 1e-5));
        mx.compose(p, q0, sc);
        pontos.setMatrixAt(k, mx);
      }
      if (comRastro) pontos.instanceMatrix.needsUpdate = true;
      for (const s of sats) s.o.anima(t + s.fase);
      arma();
    },
    remede() {
      corpo = null;
      medida = cfg.meiaLargura != null;
      defineR(RInicial);
    },
    olha(cam) {
      const e = cam.matrixWorld.elements;
      const dx = e[12] - est.centro.x,
        dz = e[14] - est.centro.z;
      if (dx * dx + dz * dz > 1e-8) est.yaw = Math.atan2(dx, dz);
      arma();
      grupo.updateMatrixWorld(true);
    },
    dispose() {
      grupo.parent?.remove(grupo);
      delete grupo.userData.api;
      delete grupo.userData.ultimo;
      pontos.dispose();
      geoP.dispose();
      matP.dispose();
      geoG.dispose();
      matG.dispose();
      K.dispose();
    },
  };
  gatilho.onBeforeRender = (_r, _c, cam) => api.olha(cam);
  grupo.userData.api = api;
  grupo.userData.ultimo = est;
  return api;
}

/** SÓ pra folha de conferência: os 6 satélites em fila, tamanho 1, posados em t */
export function montaVitrine(t = 0, espaco = 2.3): { grupo: THREE.Group; anima(t: number): void; dispose(): void } {
  const grupo = new THREE.Group();
  const K = novoKit();
  const objs = AREAS.map((a, i) => {
    const o = FABRICA[a.id](K, a.cor);
    o.g.position.x = (i - (AREAS.length - 1) / 2) * espaco;
    // a pose do objeto mexe na rotação do grupo dele: põe num pivô pra posição ficar
    const pivo = new THREE.Group();
    pivo.position.x = o.g.position.x;
    o.g.position.x = 0;
    pivo.add(o.g);
    grupo.add(pivo);
    return o;
  });
  K.contornoTudo(grupo);
  const anima = (tt: number) => objs.forEach((o, i) => o.anima(tt + i * 1.37));
  anima(t);
  return {
    grupo,
    anima,
    dispose() {
      grupo.parent?.remove(grupo);
      K.dispose();
    },
  };
}
