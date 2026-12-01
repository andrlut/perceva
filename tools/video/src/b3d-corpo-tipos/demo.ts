// Frente corpo-tipos na demo: formato de corpo, idade com altura própria e recursos de inclusão, em
// cima do elenco. Motor, contorno e luzes são os DESTA cópia (./motor); o adaptador é o padrão
// (../b3d-demo/padrao), com duas extensões que vivem só aqui:
//  - cadeira de rodas: toda ação vira uma versão SENTADA (empurrar o aro, empinar, rosca, gole…);
//  - um `posa` que entende três chaves a mais: giroRoda (as rodas giram), empurraL/R (a mão vai a um
//    ponto do aro de empurrar, via o alvo de IK do motor) e empina (a cadeira inclina no eixo da roda).
import * as THREE from 'three';
import * as M from './motor';
import { CONTORNO, TAU, ease, luma } from './motor/kit';
import { SENTADO } from './motor/anim';
import { PESSOAS, idadeDe } from './motor/elenco';
import type { Ajuste, Variante } from '../b3d-demo/contrato';
import { ELENCO, montaPadrao, type MotorPadrao } from '../b3d-demo/padrao';

type Boneco = M.Boneco;
type Look = M.Look;
type Pose3D = M.Pose3D;
type CorpoParams = M.CorpoParams;
type Vec3 = M.Vec3;
type PoseObj = Record<string, unknown>;
type Pessoa = (typeof PESSOAS)[number];
type Tipo = keyof typeof M.TIPOS;
type Idade = keyof typeof M.IDADES;

const P = (o: PoseObj) => o as unknown as Pose3D;
const copia = (p: Pose3D): PoseObj => ({ ...(p as unknown as PoseObj) });
const vec = (p: PoseObj, k: string): Vec3 | undefined => (Array.isArray(p[k]) ? (p[k] as Vec3) : undefined);
const frac = (x: number) => x - Math.floor(x);

// ------------------------------------------------------------------ ajustes

const FORMATO: Ajuste = {
  id: 'formato',
  nome: 'Formato',
  padrao: 'pessoa',
  opcoes: [
    { id: 'pessoa', nome: 'Do personagem' },
    { id: 'medio', nome: 'Médio' },
    { id: 'pera', nome: 'Pera' },
    { id: 'maca', nome: 'Maçã' },
    { id: 'ampulheta', nome: 'Ampulheta' },
    { id: 'retangulo', nome: 'Retângulo' },
    { id: 'trianguloInv', nome: 'Triângulo invertido' },
    { id: 'saliente', nome: 'Barriga saliente' },
    { id: 'muitoAlto', nome: 'Muito alto' },
    { id: 'baixo', nome: 'Baixo' },
  ],
};

const IDADE: Ajuste = {
  id: 'idade',
  nome: 'Idade',
  padrao: 'pessoa',
  opcoes: [
    { id: 'pessoa', nome: 'Do personagem' },
    { id: 'adolescente', nome: 'Adolescente' },
    { id: 'jovem', nome: 'Jovem adulto' },
    { id: 'adulto', nome: 'Adulto' },
    { id: 'idoso', nome: 'Idoso' },
  ],
};

const RECURSO: Ajuste = {
  id: 'recurso',
  nome: 'Recurso',
  padrao: 'nada',
  opcoes: [
    { id: 'nada', nome: 'Nenhum' },
    { id: 'cadeira', nome: 'Cadeira de rodas' },
    { id: 'protese', nome: 'Prótese' },
    { id: 'bengala', nome: 'Bengala' },
    { id: 'gestante', nome: 'Gestante' },
    { id: 'aparelho', nome: 'Aparelho auditivo' },
  ],
};

/**
 * O visor enquadra cada boneco pela altura DELE, então a altura própria (idade, muito alto, baixo) não
 * aparece sozinha: a régua fica no mundo, com um traço por cabeça do adulto médio (o 4º = o adulto).
 */
const REGUA: Ajuste = {
  id: 'regua',
  nome: 'Régua',
  padrao: 'com',
  opcoes: [
    { id: 'com', nome: 'Com régua' },
    { id: 'sem', nome: 'Sem régua' },
  ],
};

// ------------------------------------------------------------------ look

/** o ajuste de gênero de corpoDe (motor/elenco.ts), sem a idade: busto e quadril são da pessoa */
function doGenero(c: CorpoParams, p: Pessoa): CorpoParams {
  if (p.genero !== 'f') return c;
  return {
    ...c,
    busto: p.idade === 'jovem' ? 0.3 : p.idade === 'idoso' ? 0.32 : 0.4,
    quadril: Math.min(1, c.quadril + 0.2),
    ombro: Math.max(0, c.ombro - 0.12),
    cintura: Math.max(0, c.cintura - 0.05),
    musculo: Math.max(0, c.musculo - 0.05),
  };
}

/** a roupa de esporte do elenco (mostra o corpo) com o formato, a idade e o recurso escolhidos */
function lookDe(pid: string, aj: Record<string, string>): Look {
  const L: Look = M.lookDoElenco(pid, 'esporte');
  const fmt = aj.formato ?? 'pessoa',
    ida = aj.idade ?? 'pessoa',
    rec = aj.recurso ?? 'nada';
  const p = PESSOAS.find((x) => x.id === pid)!;
  if (fmt !== 'pessoa' || ida !== 'pessoa') {
    // o corpo de partida (o tipo da pessoa ou o formato), o gênero por cima e a idade por cima de tudo
    const c0: CorpoParams = { ...(fmt === 'pessoa' ? M.CORPOS[p.corpo] : fmt === 'medio' ? M.CORPOS.medio : M.TIPOS[fmt as Tipo]) };
    const c = doGenero(c0, p);
    const idade: Idade = ida === 'pessoa' ? idadeDe(p) : (ida as Idade);
    const I = M.IDADES[idade];
    // como no elenco: "Do personagem" só mexe no corpo do adolescente e do idoso; a idade escolhida sempre mexe
    const ajusta = ida !== 'pessoa' || idade === 'adolescente' || idade === 'idoso';
    const est = (c0.estatura ?? 1) * I.estatura;
    L.corpo = { ...(ajusta ? I.ajuste(c) : c), estatura: est };
    // a cabeça fica do tamanho da do adulto: é o corpo que cresce ou encolhe
    L.cabecas = Math.abs(est - 1) < 1e-3 ? M.CABECAS.adulto : M.cabecasPara(est);
    L.postura = I.postura;
    if (ida === 'idoso' && luma(L.corCabelo) < 0.6) L.corCabelo = '#d8d8e2';
    if (ida === 'adolescente') L.barba = 'nada';
  }
  if (rec === 'cadeira') {
    L.apoio = 'cadeira';
    L.maoD = 'nada';
    L.costas = 'nada';
  } else if (rec === 'bengala') {
    L.apoio = 'bengala';
    L.maoD = 'bengala';
  } else if (rec === 'protese') {
    L.protese = 'haste-d';
    // calça comprida cobre a prótese (só o tênis aparece): troca por short/bermuda
    if (L.baixo === 'legging') L.baixo = 'short';
    else if (['jeans', 'calca', 'pijama'].includes(L.baixo)) L.baixo = 'bermuda';
  } else if (rec === 'gestante') {
    L.corpo = { ...L.corpo, gestacao: 1, busto: p.genero === 'f' ? Math.max(L.corpo.busto, 0.5) : L.corpo.busto };
  } else if (rec === 'aparelho') L.aparelho = true;
  return L;
}

// ------------------------------------------------------------------ ações sentadas (cadeira de rodas)

const A = M.ANIM;

/** pernas e quadril da pose sentada (a cadeira é medida destes números), raiz parada */
function sentaPernas(p: PoseObj, livres: ('L' | 'R')[] = []): Pose3D {
  p.hipL = [SENTADO.quadril, 0, 0.07];
  p.hipR = [SENTADO.quadril, 0, -0.07];
  p.knL = [SENTADO.joelho, 0, 0];
  p.knR = [SENTADO.joelho, 0, 0];
  p.ftL = [0.08, 0, 0];
  p.ftR = [0.08, 0, 0];
  p.hips = [0, 0, 0];
  p.hy = SENTADO.hy;
  p.rootX = 0;
  p.rootY = 0;
  p.rootRy = 0;
  p.sq = 1;
  // mão livre: no aro (o motor resolve o braço até o aro da cadeira)
  for (const S of livres) {
    p['aro' + S] = [1, 0, 0];
    p['peso' + S] = [0, 1, 0];
  }
  return P(p);
}

/** a ação de cima do corpo, sentado: `livres` = as mãos que não fazem nada e vão ao aro */
const sentada = (fn: (t: number) => Pose3D, livres: ('L' | 'R')[], extra?: (p: PoseObj, t: number) => void) => (t: number) => {
  const p = copia(fn(t));
  extra?.(p, t);
  return sentaPernas(p, livres);
};

/**
 * Empurrar o aro (andar/correr): a mão pega atrás do topo e empurra até a frente junto com o aro (a
 * roda gira o mesmo ângulo), solta, volta por cima e por fora; a roda segue no embalo.
 */
function empurrar(T: number, inclina: number, ex: string | null) {
  const f0 = -0.5,
    f1 = 1.0,
    D = f1 - f0,
    C = 0.7,
    a = 0.5;
  return (t: number) => {
    const p = copia(A.respirar(t));
    const n = Math.floor(t / T),
      u = frac(t / T);
    let phi: number,
      lift = 0,
      out = 0,
      giro: number,
      k: number;
    if (u < a) {
      k = ease(u / a);
      phi = f0 + D * k;
      giro = n * (D + C) + D * k;
    } else {
      const v = (u - a) / (1 - a);
      k = 1 - ease(v);
      phi = f1 - D * ease(v);
      lift = 0.09 * Math.sin(Math.PI * v);
      out = 0.035 * Math.sin(Math.PI * v);
      giro = n * (D + C) + D + C * v;
    }
    p.giroRoda = [giro, 0, 0];
    p.empurraL = [phi, lift, out];
    p.empurraR = [phi, lift, out];
    p.pesoL = [1, 1, 0];
    p.pesoR = [1, 1, 0];
    p.spine = [inclina * (0.35 + 0.65 * k), 0, 0];
    p.neck = [-inclina * 0.55 * k, 0, 0];
    p.ex = ex;
    return sentaPernas(p);
  };
}

/** empinar (o "pular" de quem está na cadeira): a cadeira inclina no eixo da roda grande, mãos no aro */
function empinar(t: number): Pose3D {
  const p = copia(A.respirar(t));
  const u = frac(t / 2.4);
  const w = u < 0.15 ? ease(u / 0.15) : u < 0.6 ? 1 : u < 0.8 ? 1 - ease((u - 0.6) / 0.2) : 0;
  p.empina = [w * (0.3 + 0.025 * Math.sin(t * 7)), 0, 0];
  p.spine = [0.06 + 0.04 * w, 0, 0];
  p.neck = [-0.08 * w, 0, 0];
  p.ex = w > 0.3 ? 'feliz' : null;
  return sentaPernas(p, ['L', 'R']);
}

/** em pé com a bengala na mão direita: ela vai à frente junto com a perna ESQUERDA */
function andarBengala(t: number): Pose3D {
  const p = copia(A.andar(t));
  const s = Math.sin((t / 1.05) * TAU);
  p.shR = [-0.2 - 0.22 * s, 0, -0.2];
  p.elR = [-0.32, 0, 0];
  p.pesoR = [0, 1, 0];
  p.eixoR = [0, 1, 0];
  p.spine = [0.07, -0.06 * s, 0];
  return P(p);
}

const ANIM_EXTRA: Record<string, (t: number) => Pose3D> = {
  cadeiraAndar: empurrar(1.3, 0.12, null),
  cadeiraCorrer: empurrar(0.72, 0.24, 'determinado'),
  cadeiraEmpinar: empinar,
  cadeiraRosca: sentada(A.rosca, ['L']),
  cadeiraBeber: sentada(A.beber, ['L']),
  cadeiraAcenar: sentada(A.acenar, ['L']),
  cadeiraComemorar: sentada(A.comemorar, [], (p) => {
    p.spine = [-0.04, 0, 0];
  }),
  cadeiraDancar: sentada(A.dancar, []),
  bengalaAndar: andarBengala,
};

type Acao = { anim: string; maoD?: string; maoE?: string };
const SO_MAOS = { maoD: 'nada', maoE: 'nada' };
/** toda ação da demo tem uma versão sentada coerente */
const ACAO_CADEIRA: Record<string, Acao> = {
  parado: { anim: 'sentado', ...SO_MAOS },
  andar: { anim: 'cadeiraAndar', ...SO_MAOS },
  correr: { anim: 'cadeiraCorrer', ...SO_MAOS },
  pular: { anim: 'cadeiraEmpinar', ...SO_MAOS },
  rosca: { anim: 'cadeiraRosca', maoD: 'halter', maoE: 'nada' },
  beber: { anim: 'cadeiraBeber', maoD: 'copo', maoE: 'nada' },
  acenar: { anim: 'cadeiraAcenar', ...SO_MAOS },
  comemorar: { anim: 'cadeiraComemorar', ...SO_MAOS },
  dancar: { anim: 'cadeiraDancar', ...SO_MAOS },
};
/** parado e andar com a bengala na mão; nas outras ações ela fica de lado (a mão é da ação) */
const ACAO_BENGALA: Record<string, Acao> = {
  parado: { anim: 'bengala', maoD: 'bengala', maoE: 'nada' },
  andar: { anim: 'bengalaAndar', maoD: 'bengala', maoE: 'nada' },
};

// ------------------------------------------------------------------ posa com cadeira

/** as duas rodas grandes da cadeira (grupos com o plano da roda em YZ) */
const RODAS = new WeakMap<THREE.Object3D, THREE.Object3D[]>();
function rodasDe(root: THREE.Object3D): THREE.Object3D[] {
  let r = RODAS.get(root);
  if (!r) {
    const cad = root.getObjectByName('cadeira');
    r = cad ? cad.children.filter((o) => (o as THREE.Group).isGroup && Math.abs(o.rotation.y - Math.PI / 2) < 1e-4) : [];
    RODAS.set(root, r);
  }
  return r;
}

const _v = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  EIXO_X = new THREE.Vector3(1, 0, 0);

function posa(b: Boneco, p: Pose3D, t = 0, historia?: (t: number) => Pose3D) {
  const q = p as unknown as PoseObj;
  const rodas = rodasDe(b.root);
  const giro = vec(q, 'giroRoda')?.[0] ?? 0;
  for (const r of rodas) r.rotation.z = giro;
  const empurra = (['L', 'R'] as const).filter((S) => vec(q, 'empurra' + S));
  if (empurra.length && rodas.length === 2) {
    // 1ª passada só pra ter a cabeça e a raiz no lugar; o alvo de IK do motor é no espaço da cabeça
    M.posa(b, p, t);
    const alvos: PoseObj = {};
    for (const S of empurra) {
      const [phi, lift, out] = vec(q, 'empurra' + S)!;
      const roda = rodas.find((r) => Math.sign(r.position.x) === (S === 'L' ? 1 : -1))!;
      const { x, y: R, z: zR } = roda.position;
      const raio = R - 0.05 + lift;
      _v.set(x + Math.sign(x) * (0.045 + out), R + raio * Math.cos(phi), zR + raio * Math.sin(phi));
      b.root.localToWorld(_v);
      b.rig.head.worldToLocal(_v);
      alvos['alvo' + S] = [_v.x, _v.y, _v.z];
    }
    M.posa(b, P({ ...q, ...alvos }), t, historia);
  } else M.posa(b, p, t, historia);
  // empinar: a raiz gira em volta do eixo da roda grande (o corpo e a cadeira juntos, rígidos)
  const th = vec(q, 'empina')?.[0] ?? 0;
  if (th > 1e-4 && rodas.length) {
    const eixo = _v.set(0, rodas[0].position.y, rodas[0].position.z).multiply(b.root.scale);
    _q.setFromAxisAngle(EIXO_X, -th);
    b.root.position.add(eixo.clone().sub(eixo.applyQuaternion(_q)));
    b.root.rotation.x = -th;
    b.root.updateMatrixWorld(true);
  }
}

const MOTOR = {
  criaBoneco: M.criaBoneco,
  posa,
  segura: M.segura,
  cena: M.cena,
  ANIM: { ...M.ANIM, ...ANIM_EXTRA },
} as unknown as MotorPadrao;

// ------------------------------------------------------------------ régua

/** uma cabeça do adulto médio (4,0 cabeças), em unidades do mundo */
const PASSO = M.medidas(M.CORPOS.medio, M.CABECAS.adulto).alturaDePe / M.CABECAS.adulto;

function regua(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'regua-demo';
  const mat = new THREE.MeshBasicMaterial({ color: '#8f80e8', transparent: true, opacity: 0.75, depthWrite: false });
  const forte = new THREE.MeshBasicMaterial({ color: '#7b5cff', transparent: true, opacity: 1, depthWrite: false });
  const base = new Map<THREE.Material, number>([
    [mat, 0.75],
    [forte, 1],
  ]);
  // no enquadre de rosto (câmera perto) a régua some: lá ela só sobra na borda do quadro
  const some = (_r: unknown, _s: unknown, cam: THREE.Camera, _g: unknown, m: THREE.Material) => {
    const d = Math.hypot(cam.position.x, cam.position.z);
    m.opacity = (base.get(m) ?? 1) * Math.min(1, Math.max(0, (d - 3.6) / 0.8));
  };
  const n = 5;
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, n * PASSO, 8), mat);
  haste.position.y = (n * PASSO) / 2;
  g.add(haste);
  for (let i = 1; i <= n; i++) {
    const adulto = i === M.CABECAS.adulto;
    const traco = new THREE.Mesh(new THREE.BoxGeometry(adulto ? 0.2 : 0.11, adulto ? 0.012 : 0.008, 0.012), adulto ? forte : mat);
    traco.position.set(adulto ? 0.05 : 0.03, i * PASSO, 0);
    g.add(traco);
  }
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.onBeforeRender = some as unknown as THREE.Object3D['onBeforeRender'];
  });
  g.position.set(-0.68, 0, -0.18);
  return g;
}

function liberaRegua(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
}

// ------------------------------------------------------------------ variante

export const variante: Variante = {
  id: 'corpo-tipos',
  grupo: 'Corpo',
  titulo: 'Tipos de corpo',
  resumo: 'Nove formatos, idade com altura própria e recursos de inclusão (cadeira, prótese, bengala) no elenco.',
  personagens: ELENCO,
  ajustes: [FORMATO, IDADE, RECURSO, REGUA],
  monta(pid, aj) {
    const rec = aj.recurso ?? 'nada';
    const extra = rec === 'cadeira' ? ACAO_CADEIRA : rec === 'bengala' ? ACAO_BENGALA : undefined;
    const d = montaPadrao(MOTOR, CONTORNO, lookDe(pid, aj), extra ? { acaoExtra: extra } : {});
    let { topo, cabecaY } = d;
    if (rec === 'cadeira') {
      // sentado, a cabeça fica bem mais baixa: o enquadre (corpo e rosto) mede a cabeça na pose sentada
      d.anima('parado', 0.6);
      const y = d.root.getObjectByName('head')!.getWorldPosition(new THREE.Vector3()).y;
      topo += y - cabecaY;
      cabecaY = y;
    }
    // a mesma câmera pra todo mundo (a do "muito alto"): a altura de cada idade e formato aparece
    const topoQuadro = 2.6;
    if ((aj.regua ?? 'com') === 'sem') return { ...d, topo, cabecaY, topoQuadro };
    const r = regua();
    d.cena.add(r);
    return {
      ...d,
      topo,
      cabecaY,
      topoQuadro,
      dispose() {
        d.cena.remove(r);
        liberaRegua(r);
        d.dispose();
      },
    };
  },
};
