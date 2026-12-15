// Motor do boneco 3D de brinquedo (vinil): three puro, SEM React — serve ao Remotion, ao app e a
// uma página HTML. Sem estado entre quadros: criaBoneco é caro (cacheável); posa/segura são baratos e
// idempotentes; mola de cabelo é analítica (amostra a animação no passado, não integra).
//
// Convenções do rig (as da demo): Y pra cima; o boneco olha pra +Z; L = +X (lado esquerdo DELE);
// membros pendem em −Y; Euler 'XYZ' em radianos; juntas hips, spine, neck, shL, shR, elL, elR, hipL,
// hipR, knL, knR, ftL, ftR (+ head, wrL, wrR). Pose = objeto de poseRepouso().
import * as THREE from 'three';
import type { Boneco, Look, Pose3D, Prop, Vec3 } from './motor/tipos';
import { CONTORNO, Kit, clamp, grp, lerp, luma, marcaItem, mix, perfilMembro, torno } from './motor/kit';
import { CABECAS, CORPOS, HA, HB, HB_BAIXO, medidas, type Medidas } from './motor/corpo';
import { montaCorpo } from './motor/roupa';
import { cabecaVazia, montaCabeca, type Cabeca } from './motor/rosto';
import { montaCabelo, type Mola } from './motor/cabelo';
import { coresDoChapeu, montaChapeu } from './motor/chapeu';
import { PEGADAS, centroPunho, conforma, maoVazia, montaMao, trocaProp, type MaoRig } from './motor/props';
import { montaAcessorios, montaPes } from './motor/acessorios';
import { ANIM, JUNTAS, JUNTAS_EXTRA, beberCom, mistura, poseRepouso, roscaDupla } from './motor/anim';
import { lookDoElenco } from './motor/elenco';
import { acabamentoDe } from './motor/acabamento';
import { PELAGENS, bocaDoBicho, chapeuDoBicho, ligaPelagem, lookDeBicho, montaCabecaBicho, montaRabo, pelagemDe, rostoDoBicho } from './motor/bicho';
import { BASE_PESCOCO, baseDoPescoco } from './motor/pescoco';
import { CORPOS_NOVOS, type ResultadoCorpo } from './motor/corpoNovo';

export type { Boneco, Braco, CorpoParams, Look, Pecas, Perna, Pose3D, Prop, Vec3 } from './motor/tipos';
export { BASE_PESCOCO, CORPOS_NOVOS, coresDoChapeu };
export { ANIM, CABECAS, CORPOS, JUNTAS, JUNTAS_EXTRA, PELAGENS, beberCom, lookDeBicho, lookDoElenco, medidas, mistura, poseRepouso, roscaDupla };

type Interno = {
  K: Kit;
  M: Medidas;
  molas: Mola[];
  /** null no boneco que é só cabeça */
  maos: { L: MaoRig; R: MaoRig } | null;
  /** null no boneco que é só corpo */
  cab: Cabeca | null;
  pele: string;
  /** cor da mão-luva (pessoa: a pele; vaca: o casco; gato: a pata) */
  mao: string;
  topo: number;
};
const INT = new WeakMap<Boneco, Interno>();

const PALETA_PELE: Record<string, string> = { p1: '#f6d3b8', p2: '#e8b48f', p3: '#c98c63', p4: '#a86a45', p5: '#7a4a2c', p6: '#4e2e1c' };
const cor = (c: string | undefined, pal: Record<string, string>, def: string) => (!c ? def : c.startsWith('#') ? c : pal[c] ?? def);
/**
 * Cabelo quase preto vira marrom/ameixa MUITO escuro: preto puro não tem meio-tom na rampa e vira
 * mancha chapada ("uva", "orelha de Mickey"). O cabelo continua lendo preto.
 */
const corDeCabelo = (c: string) => (luma(c) < 0.16 ? mix(c, '#5a3a50', 0.55) : c);

/**
 * O que montar (01/12). Na cabeça em órbita cada boneco mostra só metade: 'corpo' deixa de fora rosto,
 * cabelo, chapéu e pescoço (fica o osso da cabeça e a marca da boca, que o gole usa) e 'cabeca' deixa de
 * fora corpo, roupa e mãos (ficam os ossos, que as poses usam). Só fica de fora o que nunca aparece.
 */
export type Parte = 'tudo' | 'corpo' | 'cabeca';

export function criaBoneco(look: Look, parte: Parte = 'tudo'): Boneco {
  // o corpo novo muda os ossos: aí a cabeça sozinha não sairia igual, então monta tudo
  const comCorpo = parte !== 'cabeca' || !!look.corpoNovo;
  const comCabeca = parte !== 'corpo';
  const M = medidas(look.corpo ?? CORPOS.medio, look.cabecas ?? CABECAS.adulto);
  // BICHO: a pelagem vira a pele (com textura por parte), o olho e a sobrancelha vêm dela
  const pel = look.bicho ? pelagemDe(look.bicho) : null;
  const pele = pel ? pel.base : cor(look.pele, PALETA_PELE, '#c98c63');
  const K = new Kit(look.estilo === 'suave' ? 'suave' : 'toon', acabamentoDe(look.acab), pele);
  if (pel) ligaPelagem(K, pel);
  const L: Look = pel
    ? { ...look, pele, olhos: look.olhos?.startsWith('#') ? look.olhos : pel.olhos, corCabelo: pel.sobr, barba: 'nada', ...(look.pes === 'casco' || look.pes === 'pata' ? { corPes: pel.pe } : {}) }
    : { ...look, pele, olhos: cor(look.olhos, {}, '#3b2416'), corCabelo: corDeCabelo(cor(look.corCabelo, {}, '#3b2416')) };
  const corMao = pel ? pel.mao : pele;
  // bicho de brinquedo quase não tem pescoço: mais grosso (o fino lia "palito" sob a cabeça grande)
  if (pel) M.neckR *= 1.5;
  const rig: Record<string, THREE.Object3D> = {};
  const root = new THREE.Group();
  root.name = 'boneco';
  rig.root = root;
  const hips = grp(root, 0, M.hipY, 0, 'hips');
  rig.hips = hips;
  const spine = grp(hips, 0, M.waistY, 0, 'spine');
  rig.spine = spine;
  const neck = grp(spine, 0, M.neckY, 0, 'neck');
  rig.neck = neck;
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R';
    const sh = grp(spine, s * M.shX, M.shY, 0, 'sh' + S);
    const el = grp(sh, 0, -M.LU, 0, 'el' + S);
    const wr = grp(el, 0, -M.LF, 0, 'wr' + S);
    rig['sh' + S] = sh;
    rig['el' + S] = el;
    rig['wr' + S] = wr;
    const hp = grp(hips, s * M.hipX, M.hipPivY, 0, 'hip' + S);
    const kn = grp(hp, 0, -M.LT, 0, 'kn' + S);
    const ft = grp(kn, 0, -M.LS, 0, 'ft' + S);
    rig['hip' + S] = hp;
    rig['kn' + S] = kn;
    rig['ft' + S] = ft;
  }
  // pescoço
  // (oval: largo de lado, mais raso de frente pra trás — o tronco é raso; alarga na base)
  // (no corpo da cabeça em órbita ele fica escondido, mas nasce: o material da pele é o primeiro de todos)
  if (parte !== 'cabeca') {
    const pesc = K.pele(torno(perfilMembro(M.headY * 0.55, M.neckR * 0.93, -0.02, M.neckR * 1.08, [{ t: 0.6, r: M.neckR }]), 22, 18), pele, 'pescoco');
    pesc.scale.z = 0.86;
    pesc.name = 'pescoco-malha';
    neck.add(pesc);
  }
  // cabeça, cabelo, chapéu
  const molas: Mola[] = [];
  let cab: Cabeca | null = null;
  if (comCabeca) {
    const c = (cab = montaCabeca(K, neck, M.headY, L, pele, M.hs, pel ? rostoDoBicho(pel) : undefined));
    if (pel) montaCabecaBicho(K, c, pel, L.cabeca);
    rig.head = c.head;
    // marcadores (não são juntas; quem encaixa o boneco num desenho mede por eles): o crânio sem cabelo e a boca
    rig.cranio = c.cranio;
    rig.boca = c.boca;
    // bicho não tem cabelo (o topete da vaca é dele): sem cabelo, o chapéu monta o próprio referencial
    const { vol, frame } = pel ? chapeuDoBicho(c.head, L.cabeca, pel) : montaCabelo(K, c.head, L.cabelo, L.corCabelo, L.cabeca, molas);
    // (27/11) o que o chapéu pendura em qualquer lugar do boneco leva a marca 'chapeu' (vitrine de peças)
    marcaItem(root, 'chapeu', () => montaChapeu(K, c.head, L.cabeca, vol, L.corChapeu ?? '#7b5cff', frame, molas));
  } else {
    const vazia = cabecaVazia(neck, M.headY, M.hs);
    if (pel) vazia.boca.position.copy(bocaDoBicho(pel));
    vazia.head.add(vazia.boca);
    for (const hex of coresDoChapeu(L.cabeca, L.corChapeu ?? '#7b5cff')) K.mat(hex);
    rig.head = vazia.head;
    rig.boca = vazia.boca;
  }
  // corpo e roupa: o humano, ou um CORPO NOVO (corpoNovo.ts) montado nos mesmos ossos
  const novo = comCorpo && L.corpoNovo ? CORPOS_NOVOS[L.corpoNovo] : undefined;
  let pos: ResultadoCorpo | void = undefined;
  // (só a cabeça: o osso do peito continua existindo, porque a respiração mexe nele)
  if (!comCorpo) rig.peito = grp(spine, 0, 0, 0, 'peito');
  else if (novo) pos = novo({ K, M, L, rig, pele, corMao, pecas: L.pecas ?? {}, engrossa: pel ? 1.5 : 1 });
  else {
    montaCorpo(K, M, L, rig, pele);
    montaPes(K, M, L, rig, pele);
    montaAcessorios(K, M, L, rig);
    if (L.orbita) baseDoPescoco(K, M, rig.spine, pele, { engrossa: pel ? 1.5 : 1 });
  }
  if (pel && comCorpo) montaRabo(K, M, rig, pel, molas);
  let maos: Interno['maos'] = null;
  if (comCorpo) {
    maos = { L: montaMao(K, rig.wrL, 'L', pos?.corMaoL ?? corMao), R: montaMao(K, rig.wrR, 'R', pos?.corMaoR ?? corMao) };
    pos?.depois?.(maos);
    // marcadores: o grupo de cada mão (luva + objeto)
    rig.maoL = maos.L.mao;
    rig.maoR = maos.R.mao;
  }
  K.contornoTudo(root);
  root.updateMatrixWorld(true);
  // (sem a cabeça montada, a altura é a do rig; quem usa 'corpo' mede o topo por conta própria)
  const caixa = new THREE.Box3();
  if (cab) caixa.setFromObject(cab.head);
  const topo = Math.max(M.alturaDePe, caixa.max.y) + 0.01;
  const b: Boneco = {
    root,
    rig,
    alturaDePe: topo,
    look: L,
    dispose: () => K.dispose(),
  };
  // saia e vestido abrem em sino: o braço pendurado abre um pouco mais pra não entrar nele
  // (o corpo novo mede o sino dele e já devolve M.abd com a folga certa)
  if (!novo && (L.cima === 'vestido' || L.baixo === 'saia')) M.abd += 0.17;
  INT.set(b, { K, M, molas, maos, cab, pele, mao: corMao, topo });
  if (maos) {
    segura(b, 'D', L.maoD ?? 'nada');
    segura(b, 'E', L.maoE ?? 'nada');
  }
  posa(b, poseRepouso(), 0);
  return b;
}

/** alguma malha deste boneco usa um material liso desta cor? (a ordem dos materiais: ver coresDoChapeu) */
export function usaCorLisa(b: Boneco, hex: string): boolean {
  return INT.get(b)!.K.lisas.has(hex);
}

/** troca o objeto da mão sem refazer o boneco (D = direita = R; E = esquerda = L) */
export function segura(b: Boneco, lado: 'D' | 'E', prop: Prop) {
  const I = INT.get(b)!;
  if (!I.maos) return;
  const m = lado === 'D' ? I.maos.R : I.maos.L;
  if (m.atual === prop && (prop !== 'nada' || m.aberta.visible || m.punho.visible || m.espalmada.visible)) return;
  trocaProp(I.K, m, prop, I.mao);
  if (lado === 'D') b.look.maoD = prop;
  else b.look.maoE = prop;
}

// ------------------------------------------------------------------ pose

const REST = poseRepouso();
const LADOS = ['L', 'R'] as const;
const vec = (p: Pose3D, k: string): Vec3 | undefined => {
  const v = (p as unknown as Record<string, unknown>)[k];
  return Array.isArray(v) ? (v as Vec3) : undefined;
};
const num = (p: Pose3D, k: string, d: number) => {
  const v = (p as unknown as Record<string, unknown>)[k];
  return typeof v === 'number' ? v : d;
};

function aplicaFK(b: Boneco, I: Interno, p: Pose3D) {
  const r = b.rig;
  for (const j of [...JUNTAS, ...JUNTAS_EXTRA]) {
    const o = r[j];
    if (!o) continue;
    const v = vec(p, j) ?? vec(REST, j) ?? ([0, 0, 0] as Vec3);
    o.rotation.set(v[0], v[1], v[2]);
  }
  r.shL.rotation.z += I.M.abd;
  r.shR.rotation.z -= I.M.abd;
  // postura (idoso): costas curvas, pescoço à frente, a cabeça compensa olhando pra frente, joelho mole
  const po = b.look.postura ?? 0;
  if (po > 0) {
    r.spine.rotation.x += 0.13 * po;
    r.neck.rotation.x += 0.16 * po;
    r.head.rotation.x -= 0.2 * po;
    r.shL.rotation.x -= 0.05 * po;
    r.shR.rotation.x -= 0.05 * po;
    r.knL.rotation.x += 0.07 * po;
    r.knR.rotation.x += 0.07 * po;
    r.hipL.rotation.x -= 0.05 * po;
    r.hipR.rotation.x -= 0.05 * po;
  }
  const M = I.M;
  const hl = r.hipL.rotation.x,
    hr = r.hipR.rotation.x,
    kl = r.knL.rotation.x,
    kr = r.knR.rotation.x;
  const drop = (h: number, k: number) => M.LT * (1 - Math.cos(h)) + M.LS * (1 - Math.cos(h + k));
  const d = Math.min(drop(hl, kl), drop(hr, kr));
  r.hips.position.y = M.hipY - d + num(p, 'hy', 0);
  const rootX = num(p, 'rootX', 0),
    rootY = num(p, 'rootY', 0),
    rootRy = num(p, 'rootRy', 0),
    sq = num(p, 'sq', 1),
    br = num(p, 'br', 1);
  r.root.position.set(rootX, rootY, 0);
  r.root.rotation.set(0, rootRy, 0);
  const si = 1 / Math.sqrt(sq);
  r.root.scale.set(si, sq, si);
  const k = br - 1;
  r.peito.scale.set(1 + k * 0.5, 1 + k * 0.35, 1 + k * 0.9);
  r.neck.position.y = M.neckY * (1 + k * 0.35);
  r.shL.position.y = r.shR.position.y = M.shY * (1 + k * 0.35);
  // mão: desliza o objeto ao longo do túnel (pesoX[2])
  for (const S of I.maos ? LADOS : []) {
    const m = I.maos![S];
    const peso = vec(p, 'peso' + S);
    if (m.atual !== 'nada') {
      const PG = PEGADAS[m.atual];
      const c = centroPunho(PG.rg);
      // a mão nunca sai do objeto: o deslize pedido pela pose fica na faixa do objeto
      const f = PG.faixa ?? [-1, 1];
      let sl = clamp(peso ? peso[2] : (PG.desliza ?? 0), f[0], f[1]);
      // no gole, a pegada do gole deste objeto (o copo vai pela metade, não pelo fundo)
      const bebe = vec(p, 'bebe' + S);
      if (bebe && bebe[0] > 0 && PG.gole?.desliza !== undefined) sl = lerp(sl, PG.gole.desliza, clamp(bebe[0], 0, 1));
      m.porta.position.set(c.x, c.y, c.z + sl);
      // cada dedo abraça o objeto na altura em que está (copo cônico, garrafa de cintura)
      const pega = m.pegas.get(m.atual);
      if (pega) conforma(pega, PG, sl);
    } else maoVazia(m, peso ? peso[1] : 0);
  }
}

const _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _q3 = new THREE.Quaternion(),
  _v = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _m = new THREE.Matrix4();

/** IK de dois ossos: põe o centro do punho no alvo (no mundo) com o peso dado; `dica` = pra onde vai o cotovelo (espaço da espinha, lado L) */
function ikBraco(b: Boneco, I: Interno, p: Pose3D, S: 'L' | 'R', alvoW: THREE.Vector3, peso: number, dica?: THREE.Vector3) {
  const r = b.rig,
    M = I.M;
  const sh = r['sh' + S],
    el = r['el' + S],
    wr = r['wr' + S];
  const spine = r.spine;
  // segundo osso: do cotovelo ao centro do punho (no referencial do cotovelo, com o punho como está)
  const m = I.maos![S];
  const rg = m.atual !== 'nada' ? PEGADAS[m.atual].rg : 0.012;
  const cL = centroPunho(rg);
  if (S === 'R') cL.x = -cL.x;
  const off = cL.clone().applyQuaternion(wr.quaternion).add(wr.position); // no espaço do cotovelo
  const L1 = M.LU,
    L2 = off.length();
  // alvo no espaço da espinha
  const T = spine.worldToLocal(alvoW.clone());
  const Sp = sh.position.clone();
  const v = T.clone().sub(Sp);
  let d = v.length();
  d = clamp(d, Math.abs(L1 - L2) + 1e-4, L1 + L2 - 1e-4);
  const vh = v.normalize();
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const alpha = Math.acos(cosA);
  const cosE = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
  const flex = Math.PI - Math.acos(cosE); // ângulo entre o braço e a linha cotovelo→punho
  const side = S === 'L' ? 1 : -1;
  const hint = dica ? new THREE.Vector3(side * dica.x, dica.y, dica.z) : new THREE.Vector3(side * 0.65, -1, -0.15);
  const pp = hint.sub(vh.clone().multiplyScalar(hint.dot(vh))).normalize();
  const u = vh.clone().multiplyScalar(Math.cos(alpha)).add(pp.clone().multiplyScalar(Math.sin(alpha))).normalize();
  const E = Sp.clone().addScaledVector(u, L1);
  const Tt = Sp.clone().addScaledVector(vh, d);
  const f = Tt.sub(E).normalize();
  // referencial do braço: +Y local = -u; o cotovelo dobra pra +Z local
  const yA = u.clone().negate();
  let zA = f.clone().sub(u.clone().multiplyScalar(f.dot(u)));
  if (zA.lengthSq() < 1e-8) zA = new THREE.Vector3(0, 0, 1).sub(u.clone().multiplyScalar(u.z));
  zA.normalize();
  const xA = new THREE.Vector3().crossVectors(yA, zA).normalize();
  _m.makeBasis(xA, yA, zA);
  const qSh = new THREE.Quaternion().setFromRotationMatrix(_m);
  // o "segundo osso" não é reto (o punho tem deslocamento): corrige a flexão pelo ângulo do deslocamento
  const offDir = off.clone().normalize(); // no referencial do cotovelo, sem flexão
  const base = Math.atan2(offDir.z, -offDir.y); // quanto o punho já aponta pra +Z
  const qEl = new THREE.Quaternion().setFromEuler(new THREE.Euler(-(flex - base), 0, 0));
  sh.quaternion.slerp(qSh, peso);
  el.quaternion.slerp(qEl, peso);
}

/** gira o punho pra o eixo do objeto apontar pra onde a pose (ou o objeto) manda; `eixoW` (mundo) manda acima de tudo */
function pegada(b: Boneco, I: Interno, p: Pose3D, S: 'L' | 'R', eixoW?: THREE.Vector3) {
  const m = I.maos![S];
  if (m.atual === 'nada') return;
  const P = PEGADAS[m.atual];
  const r = b.rig;
  const wr = r['wr' + S],
    el = r['el' + S];
  const e = vec(p, 'eixo' + S);
  // eixo NULO ([0,0,0]) = punho livre: o objeto segue a mão como a pose a deixou (quem posa já girou o
  // punho — ex.: a ponte do vídeo 2D→3D, que segura o halter "martelo", acompanhando o antebraço)
  if (!eixoW && e && e[0] === 0 && e[1] === 0 && e[2] === 0) return;
  let tgt: THREE.Vector3;
  if (eixoW) tgt = eixoW.clone().normalize();
  else {
    tgt = (e ? new THREE.Vector3(e[0], e[1], e[2]) : P.eixo.clone()).normalize();
    tgt.transformDirection(r.root.matrixWorld);
  }
  const a0 = P.cima.clone().transformDirection(m.porta.matrixWorld);
  if (P.simetrico && a0.dot(tgt) < 0) tgt.negate();
  const D = _q.setFromUnitVectors(a0, tgt);
  el.getWorldQuaternion(_q2);
  // wr.q = Qel^-1 · D · Qel · wr.q
  _q3.copy(_q2).invert().multiply(D).multiply(_q2).multiply(wr.quaternion);
  wr.quaternion.copy(_q3);
  wr.updateMatrixWorld(true);
  // rolo: a face do objeto (a capa do livro) vira pra frente do boneco, girando em volta do eixo
  if (P.face) {
    const f0 = P.face.clone().transformDirection(m.porta.matrixWorld);
    const quer = new THREE.Vector3(0, 0, 1).transformDirection(r.root.matrixWorld);
    f0.addScaledVector(tgt, -f0.dot(tgt));
    quer.addScaledVector(tgt, -quer.dot(tgt));
    if (f0.lengthSq() > 1e-6 && quer.lengthSq() > 1e-6) {
      f0.normalize();
      quer.normalize();
      // tanto faz qual capa: escolhe a que já está mais perto da frente
      if (f0.dot(quer) < 0) f0.negate();
      const R = new THREE.Quaternion().setFromUnitVectors(f0, quer);
      el.getWorldQuaternion(_q2);
      _q3.copy(_q2).invert().multiply(R).multiply(_q2).multiply(wr.quaternion);
      wr.quaternion.copy(_q3);
      wr.updateMatrixWorld(true);
    }
  }
}

/** posição do centro do punho no mundo */
function centroMundo(I: Interno, S: 'L' | 'R', out: THREE.Vector3) {
  const m = I.maos![S];
  const rg = m.atual !== 'nada' ? PEGADAS[m.atual].rg : 0.012;
  return out.copy(centroPunho(rg)).applyMatrix4(m.mao.matrixWorld);
}

/**
 * GOLE: leva a ponta do objeto (tampa, bico, borda, canudo) à BOCA. `bebe` = [peso do braço, peso da
 * inclinação, inclinação em rad acima da horizontal]. O objeto vem da frente e um pouco do lado da
 * mão, com a base pra cima e a ponta pra baixo, na boca (abaixo do nariz, nunca no olho); o cotovelo
 * vai pra fora e pra cima. A inclinação é no MUNDO (a cabeça pode ir pra trás à vontade); a direção
 * horizontal segue pra onde a cabeça olha. Quem segura a metade de baixo é a pose (pesoX[2]).
 */
function gole(b: Boneco, I: Interno, p: Pose3D, S: 'L' | 'R', bebe: Vec3, de?: THREE.Vector3, pesoDe = 0) {
  const r = b.rig,
    m = I.maos![S];
  const P = PEGADAS[m.atual as Exclude<Prop, 'nada'>];
  const w = clamp(bebe[0], 0, 1),
    wi = clamp(bebe[1], 0, 1),
    // cada objeto bebe do seu jeito (garrafa de ponta-cabeça, copo quase deitado, suco em pé, canudo);
    // quem posa pode mandar outra inclinação (a ponte do vídeo copia o desenho 2D); 0 = a do objeto
    incl = bebe[2] || P.gole?.incl || 0.9;
  const s = S === 'L' ? 1 : -1;
  // copo: a cabeça vai menos pra trás que na garrafa (a pose pede a da garrafa)
  if (P.gole?.cabeca !== undefined) {
    r.neck.rotation.x *= P.gole.cabeca;
    r.neck.updateMatrixWorld(true);
  }
  r.head.getWorldQuaternion(_q);
  const frente3 = new THREE.Vector3(0, 0, 1).applyQuaternion(_q); // pra onde o ROSTO aponta (com a cabeça pra trás)
  const fwd = frente3.clone();
  fwd.y = 0;
  fwd.normalize();
  const lado = new THREE.Vector3(0, 1, 0).cross(fwd).normalize(); // +X quando olha pra +Z
  const giro = P.gole?.giro ?? 0.22;
  const hor = fwd
    .clone()
    .multiplyScalar(-Math.cos(giro))
    .addScaledVector(lado, -s * Math.sin(giro));
  const ponta = hor.multiplyScalar(Math.cos(incl)).add(new THREE.Vector3(0, -Math.sin(incl), 0)).normalize();
  // em pé → inclinado (gira no plano vertical que contém a boca: nunca passa "de pistola" pra câmera)
  const eixoW = new THREE.Vector3(0, 1, 0).lerp(ponta, wi).normalize();
  const boca = r.boca.getWorldPosition(new THREE.Vector3());
  // copo e xícara (boca larga): o CENTRO da boca do copo fica na frente da boca, afastado do rosto o
  // quanto a inclinação pede — a borda de cima encosta no lábio, nenhuma parte entra na bochecha.
  // (Com o centro da borda NA boca, metade do copo entrava no rosto e o que sobrava lia "na bochecha".)
  if (P.borda) boca.addScaledVector(frente3, P.borda * Math.abs(Math.sin(incl)) + 0.016).y -= 0.01;
  const prop = m.props.get(m.atual)!;
  const tipL = new THREE.Vector3(0, P.ponta ?? 0.2, 0);
  const fk = { sh: r['sh' + S].quaternion.clone(), el: r['el' + S].quaternion.clone() };
  const cv = P.gole?.cotovelo;
  const dica = cv ? new THREE.Vector3(cv[0], cv[1], cv[2]) : new THREE.Vector3(1, 0.15, -0.05); // cotovelo pra fora e um pouco pra cima
  const inicio = centroMundo(I, S, new THREE.Vector3()); // a mão onde a pose (FK) a deixou
  // a pose ainda tem a mão num alvo (ex.: no copo que mexia): o gole parte de lá, sem estalo
  if (de && pesoDe > 0) inicio.lerp(de, clamp(pesoDe, 0, 1));
  const tenta = (alvo: THREE.Vector3) => {
    r['sh' + S].quaternion.copy(fk.sh);
    r['el' + S].quaternion.copy(fk.el);
    r['wr' + S].rotation.set(...(vec(p, 'wr' + S) ?? [0, 0, 0]));
    r['sh' + S].updateMatrixWorld(true);
    ikBraco(b, I, p, S, alvo, 1, dica);
    r['sh' + S].updateMatrixWorld(true);
    pegada(b, I, p, S, eixoW);
  };
  // 1) onde a mão tem que estar pra a ponta encostar na boca (com o objeto já na inclinação do quadro)
  const alvo = boca.clone().addScaledVector(ponta, -0.3);
  for (let it = 0; it < 4; it++) {
    tenta(alvo);
    const tip = prop.localToWorld(tipL.clone());
    alvo.add(_v2.copy(boca).sub(tip));
  }
  // 2) o braço VAI até lá: o alvo anda da mão da pose até a boca (IK cheio o tempo todo). Misturar
  // rotações (FK × IK) jogava o antebraço pra frente, apontando pra câmera, no meio da subida.
  if (w < 0.999) {
    // em arco: a mão sobe pela FRENTE do corpo (sem atravessar o peito)
    const fr = new THREE.Vector3(0, 0, 1).transformDirection(r.spine.matrixWorld);
    tenta(inicio.lerp(alvo, w).addScaledVector(fr, 0.14 * Math.sin(Math.PI * w)));
  }
}

const piscando = (t: number) => {
  const T = 3.3;
  const k = Math.floor(t / T);
  const h = Math.abs(Math.sin(k * 12.9898 + 4.1414) * 43758.5453) % 1;
  const ini = k * T + 0.6 + 2.2 * h;
  return t >= ini && t < ini + 0.12;
};

/**
 * Aplica a pose. Idempotente, sem estado. `t` (s) dirige o piscar; `historia` (a função da animação)
 * liga a mola analítica do cabelo/pompom: o motor amostra a pose no passado e calcula o atraso.
 */
export function posa(b: Boneco, p: Pose3D, t = 0, historia?: (t: number) => Pose3D) {
  const I = INT.get(b)!;
  // ---- mola: posição das âncoras no passado (antes de aplicar a pose atual)
  const passado: THREE.Vector3[][] = [];
  const H = 1 / 30,
    N = 6;
  if (historia && I.molas.length) {
    for (let k = 1; k <= N; k++) {
      aplicaFK(b, I, historia(t - k * H));
      b.root.updateMatrixWorld(true);
      passado.push(I.molas.map((ml) => ml.g.getWorldPosition(new THREE.Vector3())));
    }
  }
  aplicaFK(b, I, p);
  b.root.updateMatrixWorld(true);
  // ---- IK + pegada (duas passadas: a pegada gira o punho e mexe o centro do punho)
  for (const S of I.maos ? LADOS : []) {
    const bebe = vec(p, 'bebe' + S);
    const alvo = vec(p, 'alvo' + S);
    const peso = vec(p, 'peso' + S)?.[0] ?? 0;
    if (bebe && bebe[0] > 0 && I.maos![S].atual !== 'nada') {
      // o gole é IK cheio e o braço sem gole é FK (ou o alvo): em w→0 os dois não coincidem e o braço
      // estalava num quadro no começo e no fim do gole. Nos primeiros/últimos 30% do peso, o braço sai
      // do resultado sem gole e vai pro do gole aos poucos. Sempre parte do braço sem gole (o mesmo ponto
      // de partida em todo w: sem degrau em w = 0,3).
      const x = clamp(bebe[0] / 0.3, 0, 1);
      const k = x * x * (3 - 2 * x);
      const js = [b.rig['sh' + S], b.rig['el' + S], b.rig['wr' + S]];
      semGole(S, alvo, peso);
      const antes = k < 1 ? js.map((o) => o.quaternion.clone()) : undefined;
      gole(b, I, p, S, bebe, alvo && peso > 0 ? b.rig.head.localToWorld(new THREE.Vector3(alvo[0], alvo[1], alvo[2])) : undefined, peso);
      if (antes) {
        js.forEach((o, i) => o.quaternion.copy(antes[i].clone().slerp(o.quaternion, k)));
        b.rig['sh' + S].updateMatrixWorld(true);
      }
      continue;
    }
    semGole(S, alvo, peso);
  }
  function semGole(S: 'L' | 'R', alvo: Vec3 | undefined, peso: number) {
    if (alvo && peso > 0) {
      const alvoW = b.rig.head.localToWorld(new THREE.Vector3(alvo[0], alvo[1], alvo[2]));
      const fk = { sh: b.rig['sh' + S].quaternion.clone(), el: b.rig['el' + S].quaternion.clone() };
      let alvoAj = alvoW.clone();
      for (let it = 0; it < 3; it++) {
        b.rig['sh' + S].quaternion.copy(fk.sh);
        b.rig['el' + S].quaternion.copy(fk.el);
        b.rig['wr' + S].rotation.set(...(vec(p, 'wr' + S) ?? [0, 0, 0]));
        b.rig['sh' + S].updateMatrixWorld(true);
        const dv = vec(p, 'dica' + S); // pra onde vai o cotovelo (sem ela, o padrão do IK)
        ikBraco(b, I, p, S, alvoAj, peso, dv ? new THREE.Vector3(dv[0], dv[1], dv[2]) : undefined);
        b.rig['sh' + S].updateMatrixWorld(true);
        pegada(b, I, p, S);
        const c = centroMundo(I, S, _v);
        alvoAj = alvoAj.add(_v2.copy(alvoW).sub(c).multiplyScalar(peso));
      }
    } else pegada(b, I, p, S);
  }
  // ---- molas
  const down = new THREE.Vector3(0, -1, 0);
  I.molas.forEach((ml, i) => {
    const par = ml.g.parent!;
    par.getWorldQuaternion(_q);
    const restW = ml.rest.clone().applyQuaternion(_q).normalize();
    const g = Math.abs(ml.grav);
    const dirW = restW
      .clone()
      .multiplyScalar(1 - g)
      .addScaledVector(down, ml.grav >= 0 ? g : -g)
      .normalize();
    if (passado.length) {
      const p0 = ml.g.getWorldPosition(new THREE.Vector3());
      const lag = new THREE.Vector3();
      let ws = 0;
      for (let k = 1; k <= passado.length; k++) {
        const w = Math.exp((-k * H) / ml.tau) * Math.cos(ml.w * k * H);
        lag.addScaledVector(passado[k - 1][i].clone().sub(p0), w);
        ws += Math.exp((-k * H) / ml.tau);
      }
      lag.multiplyScalar(1.6 / Math.max(1e-6, ws));
      dirW.multiplyScalar(ml.len).add(lag).normalize();
    }
    // limita o desvio
    const ang = dirW.angleTo(restW);
    if (ang > ml.max) {
      _q2.setFromUnitVectors(restW, dirW);
      _q3.identity().slerp(_q2, ml.max / ang);
      dirW.copy(restW).applyQuaternion(_q3);
    }
    const dP = dirW.applyQuaternion(_q.invert());
    ml.g.quaternion.setFromUnitVectors(ml.L0, dP.normalize());
  });
  // ---- rosto
  if (I.cab) {
    const fech = (vec(p, 'olhosFechados')?.[0] ?? 0) > 0.5;
    // `piscaT`: o piscar decide pelo quadro inteiro (no meio das passadas do desfoque o olho virava um anel)
    const pisca = fech || piscando(num(p, 'piscaT', t));
    const tex = I.cab.texDe(p.ex ?? b.look.expr, pisca);
    I.cab.extra?.(p.ex ?? b.look.expr, pisca);
    const mat = I.cab.rosto.material as THREE.MeshToonMaterial;
    if (mat.map !== tex) {
      mat.map = tex;
      if (mat.emissiveMap) mat.emissiveMap = tex;
    }
  }
  b.root.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ cena, câmera, render

export function cena(b: Boneco, opts: { luz?: string } = {}): THREE.Scene {
  const sc = new THREE.Scene();
  const noite = opts.luz === 'noite';
  const A = INT.get(b)?.K.A;
  if (A && A.id !== 'atual' && !noite) {
    // acabamento novo: UMA luz principal (passa pela rampa) + ambiente hemisférico; o recorte vem do shader
    const Lz = A.luz;
    sc.add(new THREE.HemisphereLight(Lz.hemi[0], Lz.hemi[1], Lz.hemi[2]));
    const key = new THREE.DirectionalLight(Lz.key[0], Lz.key[1]);
    key.position.set(...Lz.key[2]);
    sc.add(key);
    if (Lz.fill) {
      const f = new THREE.DirectionalLight(Lz.fill[0], Lz.fill[1]);
      f.position.set(...Lz.fill[2]);
      sc.add(f);
    }
    if (Lz.rim) {
      const r = new THREE.DirectionalLight(Lz.rim[0], Lz.rim[1]);
      r.position.set(...Lz.rim[2]);
      sc.add(r);
    }
    sc.add(b.root);
    return sc;
  }
  sc.add(new THREE.HemisphereLight(noite ? 0xb8c4ff : 0xffffff, noite ? 0x3a2f7a : 0x6c5fb0, noite ? 0.9 : 1.15));
  const key = new THREE.DirectionalLight(noite ? 0xdfe4ff : 0xfff6ee, noite ? 1.6 : 2.15);
  key.position.set(1.9, 3.3, 4.6);
  sc.add(key);
  const fill = new THREE.DirectionalLight(0xc9d2ff, 0.45);
  fill.position.set(-3.5, 1.2, 2.5);
  sc.add(fill);
  const rim = new THREE.DirectionalLight(noite ? 0x7fd8ff : 0x9b82ff, 0.9);
  rim.position.set(-3, 2.4, -3.5);
  sc.add(rim);
  sc.add(b.root);
  return sc;
}

let RENDERER: THREE.WebGLRenderer | null = null;
/** um WebGLRenderer compartilhado por aba (preserveDrawingBuffer); devolve o canvas dele */
export function renderiza(sc: THREE.Scene, camera: THREE.Camera, w: number, h: number): HTMLCanvasElement {
  if (!RENDERER) {
    RENDERER = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    RENDERER.setPixelRatio(1);
    RENDERER.setClearColor(0x000000, 0);
  }
  RENDERER.setSize(w, h, false);
  CONTORNO.uViewH.value = h;
  if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
    const c = camera as THREE.PerspectiveCamera;
    if (Math.abs(c.aspect - w / h) > 1e-4) {
      c.aspect = w / h;
      c.updateProjectionMatrix();
    }
  }
  RENDERER.render(sc, camera);
  return RENDERER.domElement;
}

/**
 * Câmera de retrato do boneco: corpo inteiro, meio (da coxa pra cima), busto ou cabeça; yaw > 0 gira
 * pro lado esquerdo dele. Enquadra pelas medidas do PRÓPRIO boneco (a cabeça muda de tamanho com a
 * proporção). A câmera fica ~7° acima (a aba do boné lê de frente). `folga` abre o quadro; `sobra`
 * (unidades do mundo) reserva espaço em cima — pulo, braços pro alto: enquadre pela animação inteira.
 */
export function cameraPadrao(b: Boneco, enquadre: 'corpo' | 'busto' | 'cabeca' | 'meio' | 'rosto', aspect: number, yawGraus = 0, folga = 1, sobra = 0): THREE.PerspectiveCamera {
  const I = INT.get(b)!;
  const M = I.M;
  const fov = enquadre === 'corpo' ? 24 : 22;
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.05, 60);
  if (enquadre === 'rosto') {
    // AVATAR (círculo de 72 px): mira o ROSTO de verdade (a cabeça como a pose deixou — postura de
    // idoso inclui), um pouco abaixo do centro da cabeça (olhos no terço de cima do círculo); o quadro
    // cobre ~1,22 largura de cabeça: o rosto enche o círculo, o cabelo e o queixo encostam na borda.
    const hw = b.rig.head.getWorldPosition(new THREE.Vector3());
    const hsW = b.rig.head.getWorldScale(new THREE.Vector3()).y;
    const lado = HA * hsW * 2;
    const alvo = hw.clone().add(new THREE.Vector3(0, -0.1 * lado, 0));
    const tam = lado * 1.22 * folga;
    const t = Math.tan(((fov / 2) * Math.PI) / 180);
    const dist = tam / 2 / (t * Math.min(1, aspect));
    const yaw = (yawGraus * Math.PI) / 180;
    cam.position.set(alvo.x + Math.sin(yaw) * dist, alvo.y + dist * 0.06, alvo.z + Math.cos(yaw) * dist);
    cam.lookAt(alvo);
    cam.updateMatrixWorld();
    return cam;
  }
  const cabY = M.hipY + M.waistY + M.neckY + M.headY; // centro da cabeça, em pé
  const queixo = cabY - HB_BAIXO * M.hs;
  const ombroY = M.hipY + M.waistY + M.shY;
  const topo = I.topo + sobra;
  const larg = Math.max(HA * M.hs * 2.4, M.shX * 2 + 0.3);
  let alvoY: number, altura: number, largura: number;
  if (enquadre === 'corpo') {
    altura = topo + 0.16;
    alvoY = altura / 2 - 0.05;
    largura = Math.max(1.25, larg + 0.5);
  } else if (enquadre === 'meio') {
    // da coxa pra cima, com folga pros braços (mão à frente, objeto na mão)
    const baixo = M.hipY - 0.3;
    altura = topo - baixo + 0.12;
    alvoY = (topo + baixo) / 2;
    largura = Math.max(1.4, larg + 0.6);
  } else if (enquadre === 'busto') {
    const baixo = ombroY - 0.32;
    altura = topo - baixo + 0.1;
    alvoY = (topo + baixo) / 2;
    largura = larg + 0.2;
  } else {
    const baixo = queixo - 0.1;
    altura = topo - baixo + 0.08;
    alvoY = (topo + baixo) / 2;
    largura = HA * M.hs * 2.7;
  }
  altura *= folga;
  largura *= folga;
  const t = Math.tan(((fov / 2) * Math.PI) / 180);
  const dist = Math.max(altura / 2 / t, largura / 2 / (t * aspect));
  const yaw = (yawGraus * Math.PI) / 180;
  const base = b.root.position;
  const elev = 0.13;
  cam.position.set(base.x + Math.sin(yaw) * dist, alvoY + dist * elev, base.z + Math.cos(yaw) * dist);
  cam.lookAt(base.x, alvoY, base.z);
  cam.updateMatrixWorld();
  return cam;
}

/**
 * SÓ pra folha de comparação: troca a mão direita pela da demo antiga (mão-bola 0,074×0,08×0,066 com
 * uma garrafa-cilindro de raio 0,045 presa ao eixo da mão) — o "antes" da garrafa.
 */
export function garrafaAntiga(b: Boneco) {
  const I = INT.get(b)!;
  const K = I.K;
  const m = I.maos!.R;
  m.mao.visible = false;
  const g = grp(b.rig.wrR, 0, 0, 0, 'antiga');
  g.add(Object.assign(K.esfera(0.074, 0.08, 0.066, I.pele), {}).translateY(-0.07));
  const h = grp(g, 0, -0.12, 0.02);
  const corpo = K.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 16), '#4dd0ff');
  corpo.position.set(0, -0.03, 0.04);
  h.add(corpo);
  const tampa = K.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), '#f2f3ff');
  tampa.position.set(0, 0.095, 0.04);
  h.add(tampa);
  K.contornoTudo(g);
}

export { HB };
