// Ponte 2D → 3D, parte 2: o CONVERSOR de pose. Recebe o que o Estilo recebe (as Juntas 2D do fk, já
// com a vista) e devolve as rotações das juntas 3D (convenções do rig: Y pra cima, olha pra +Z, L = +X,
// membro pendurado em −Y, Euler 'XYZ'), de modo que a PROJEÇÃO do boneco 3D (câmera ortográfica de
// frente) caia em cima do desenho 2D.
//
// Lados: o 2D numera os membros 0/1 pela tela. De FRENTE, 0 = o da esquerda da tela = o lado DIREITO
// dele (R, −X) e 1 = L. De 3/4 e perfil (o 2D olha pra +x), 1 = o da FRENTE (o que vem pra câmera) =
// R, e 0 = o de trás = L. A mão que segura é a 1.
//
// De FRENTE os ângulos do 2D estão no plano da tela; o escorço (osso mais curto que o comprimento
// dele) vira profundidade: dz = ±√(L² − projeção²). O sinal sai de pistas do 2D (bracoNaFrente/
// bracoAtras, antebraço pra cima, a canela que some atrás do joelho = a perna que chuta pra trás).
// Pra cada osso, a direção no mundo vira direção no quadro da junta-mãe e daí Euler (abre em z, depois
// balança em x — o ângulo menor dos dois jeitos possíveis).
//
// De 3/4 e PERFIL o 2D desenha o membro de lado (plano sagital) e encolhe a largura do corpo por
// `largura` = cos(giro). O corpo 3D gira em Y por acos(largura) e braços/pernas balançam no plano
// sagital dele (rotation.x). Pernas e tronco usam o ângulo do 2D como está (a altura do pé fica exata
// — pé no chão); os braços usam o ângulo COMPENSADO, cuja projeção tem a direção do 2D (o punho vai
// pro lado certo da tela, só um tico mais curto quando o braço está na horizontal).
//
// A cabeça no 3/4: o 2D põe a boca 0,2 da largura da cabeça à frente do centro (o rosto meio de
// frente). A cabeça 3D gira de volta pra câmera o quanto precisa pra boca cair ali (o copo do `beber`
// mira a boca do 2D). No perfil, idem (0,4).
//
// Punho, pela PEGA da peça: copo, garrafa e coqueteleira são `em-pe` — a mão fica "de pé" no mundo (o
// punho compensa o antebraço), com uma inclinação pra boca quando o antebraço sobe (o gole); é o que
// impede a peça de virar pistola. O halter é `martelo` — o punho segue o antebraço e a barra (no Z da
// mão) fica pendurada PARALELA À TELA (o comprimento à vista; pra frente as anilhas viravam "OO") e em
// pé na rosca de 3/4; de frente o punho gira 90° e a barra fica atravessada, perpendicular ao antebraço.
import * as THREE from 'three';
import { ROSTO, type Juntas, type P, type Proporcao } from '../../boneco/esqueleto';

const RAD = Math.PI / 180;
export type Vec3 = [number, number, number];
export type Lado = 'L' | 'R';

/** índice 2D (0/1) → lado do boneco 3D, pela vista */
export const ladoDe = (vista: Juntas['vista'], i: 0 | 1): Lado => (vista === 'frente' ? (i === 0 ? 'R' : 'L') : i === 0 ? 'L' : 'R');

/** giro do corpo em Y (rad): o 2D desenha os ombros com meia largura × cos(giro) */
export const giroDe = (j: Juntas) => (j.vista === 'frente' ? 0 : Math.acos(Math.max(0.05, Math.min(1, j.largura))));

export type Pega = 'em-pe' | 'martelo';

export type ConvOpts = {
  /** escala 2D/3D (U de medidas.ts) */
  U: number;
  /** a boca no quadro do centro da cabeça 3D (x, y, z) */
  boca: Vec3;
  /** como cada mão 2D (0/1) segura a peça (null = solta) */
  pegas: [Pega | null, Pega | null];
};

export type Conversao = {
  juntas: Record<string, Vec3>;
  rootRy: number;
  /** onde o meio das juntas do quadril tem que cair no mundo 3D (x, y) */
  pelvis: [number, number];
  sq: number;
  /** a orientação de MUNDO que certas juntas querem (mão em pé, pé no chão) — o refino de 3/4 recalcula a rotação local delas */
  mundo: Record<string, THREE.Quaternion>;
  /**
   * pra onde aponta o eixo da peça de cada mão (chaves `eixoL`/`eixoR` da Pose3D, espaço do boneco):
   * `em-pe` = pra cima, inclinado pra boca no gole; `martelo` = [0,0,0] (punho livre: a peça segue o
   * punho que a conversão calculou). O motor gira o punho pra cumprir.
   */
  eixos: Record<string, Vec3>;
};

const len = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const razao = (a: P, b: P, L: number) => (L > 1e-6 ? Math.min(1, len(a, b) / L) : 1);

const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'XYZ');
const _v = new THREE.Vector3();
const qDe = (v: Vec3) => new THREE.Quaternion().setFromEuler(_e.set(v[0], v[1], v[2], 'XYZ'));
const mul = (a: THREE.Quaternion, b: THREE.Quaternion) => new THREE.Quaternion().multiplyQuaternions(a, b);

/**
 * A rotação (Euler XYZ, y = 0) da junta que leva o osso de repouso (0, −1, 0) até a direção `d` do
 * MUNDO, sendo `pai` a rotação de mundo da junta-mãe. Dois jeitos resolvem (abrir até 90° e balançar,
 * ou abrir além de 90° quase sem balançar); fica o de menor balanço — braço pra cima abre pelo lado.
 */
function eulerPara(d: THREE.Vector3, pai: THREE.Quaternion): Vec3 {
  const l = _v.copy(d).normalize().applyQuaternion(_q.copy(pai).invert());
  const sx = Math.max(-1, Math.min(1, l.x));
  const c = Math.sqrt(Math.max(0, 1 - sx * sx));
  if (c < 1e-4) return [0, 0, Math.asin(sx)];
  const opA = { g: Math.asin(sx), a: Math.atan2(-l.z / c, -l.y / c) };
  const opB = { g: Math.PI - Math.asin(sx), a: Math.atan2(l.z / c, l.y / c) };
  if (opB.g > Math.PI) opB.g -= 2 * Math.PI;
  const o = Math.abs(opB.a) < Math.abs(opA.a) - 0.3 ? opB : opA;
  return [o.a, 0, o.g];
}

/** direção 3D (mundo, de frente) de um osso desenhado com ângulo `a` (graus) e razão de escorço `r` */
const dirFrente = (a: number, r: number, sinal: number) => new THREE.Vector3(r * Math.sin(a * RAD), -r * Math.cos(a * RAD), sinal * Math.sqrt(Math.max(0, 1 - r * r)));

/** 3/4: o ângulo sagital (rad) cuja projeção, com o corpo girado `th`, tem a direção do ângulo 2D `a` (graus) */
const compensa = (a: number, sinT: number) => Math.atan2(Math.sin(a * RAD) / Math.max(0.2, sinT), Math.cos(a * RAD));

/** A rotação de mundo que deixa a mão "de pé" (como pendurada), virada pro corpo, inclinada `tilt` (rad) em x. */
const qDePe = (yaw: number, tilt: number) => qDe([tilt, 0, 0]).premultiply(qDe([0, yaw, 0]));

export function converte(j: Juntas, prop: Proporcao, o: ConvOpts): Conversao {
  const J: Record<string, Vec3> = {};
  const mundo: Record<string, THREE.Quaternion> = {};
  const eixos: Record<string, Vec3> = {};
  const eixoDe = (L: Lado, i: 0 | 1, tilt: number, ergue = -1) => {
    const pg = pega(i);
    if (pg === 'em-pe') eixos[`eixo${L}`] = [0, Math.cos(tilt), Math.sin(tilt)];
    else if (pg === 'martelo') {
      if (ergue < 0) eixos[`eixo${L}`] = [0, 0, 0];
      else {
        // 3/4: pendurado, a barra fica PARALELA À TELA (no corpo girado `yaw`, a direção que a câmera
        // de frente vê de lado: o comprimento inteiro à vista, anilhas de perfil) e inclinada ~22° (a
        // ponta de trás baixa). Pra frente do corpo ela ficava a 34° da câmera e as duas anilhas viravam
        // dois aros "OO" na frente da virilha. Na rosca ela ERGUE junto com o antebraço até ficar em pé
        // (halter de pé ao lado do ombro: anilha em cima e embaixo, lê "halter")
        const k = Math.max(0, Math.min(1, (ergue - 35 * RAD) / (65 * RAD)));
        const w = k * k * (3 - 2 * k);
        const tau = 22 * RAD;
        const d: Vec3 = [Math.cos(yaw) * Math.cos(tau), -Math.sin(tau), Math.sin(yaw) * Math.cos(tau)];
        const e: Vec3 = [d[0] * (1 - w), d[1] * (1 - w) + w, d[2] * (1 - w)];
        const n = Math.hypot(e[0], e[1], e[2]) || 1;
        eixos[`eixo${L}`] = [e[0] / n, e[1] / n, e[2] / n];
      }
    }
  };
  const yaw = giroDe(j);
  const qRoot = qDe([0, yaw, 0]);
  const sy = 1 - 0.08 * j.amassa;
  const pega = (i: 0 | 1) => o.pegas[i];

  if (j.vista === 'frente') {
    J.hips = [0, 0, 0];
    J.spine = [0, 0, -j.ang.tronco * RAD];
    J.neck = [0, 0, -(j.ang.cabeca - j.ang.tronco) * RAD];
    J.head = [0, 0, 0];
    const qSpine = mul(qRoot, qDe(J.spine));
    for (const i of [0, 1] as const) {
      const L = ladoDe('frente', i);
      // braço: escorço pelo comprimento; pra frente ou pra trás pelas pistas do 2D
      const rb = razao(j.ombro[i], j.cotovelo[i], prop.braco);
      const anteCima = Math.abs(j.ang.antebraco[i]) > 95;
      const sb = j.bracoAtras[i] ? -1 : j.bracoNaFrente[i] || anteCima ? 1 : -1;
      J[`sh${L}`] = eulerPara(dirFrente(j.ang.braco[i], rb, sb), qSpine);
      const qSh = mul(qSpine, qDe(J[`sh${L}`]));
      // antebraço: o cotovelo só dobra pra frente
      const ra = razao(j.cotovelo[i], j.punho[i], prop.antebraco);
      J[`el${L}`] = eulerPara(dirFrente(j.ang.antebraco[i], ra, 1), qSh);
      const qEl = mul(qSh, qDe(J[`el${L}`]));
      J[`wr${L}`] = pega(i) === 'em-pe' ? eulerDe(mul(qEl.clone().invert(), qDePe(yaw, 0))) : pega(i) === 'martelo' ? [0, Math.PI / 2, 0] : [0, 0, 0];
      eixoDe(L, i, 0);
      // perna: a coxa que encurta vem pra câmera (joelho pra frente); a canela que some atrás do
      // joelho (razão < 0,5) é a perna que chuta pra trás — aí a coxa também vai pra trás
      const rc = razao(j.quadril[i], j.joelho[i], prop.coxa * sy);
      const rs = razao(j.joelho[i], j.tornozelo[i], prop.canela * sy);
      const tras = rs < 0.5;
      J[`hip${L}`] = eulerPara(dirFrente(j.ang.coxa[i], rc, tras ? -1 : 1), qRoot);
      const qHip = mul(qRoot, qDe(J[`hip${L}`]));
      J[`kn${L}`] = eulerPara(dirFrente(j.ang.canela[i], rs, -1), qHip);
      const qKn = mul(qHip, qDe(J[`kn${L}`]));
      // pé: no chão, chato e pra frente; no ar chutando pra trás, segue a canela com a ponta esticada
      J[`ft${L}`] = tras ? [0.35, 0, 0] : eulerDe(mul(qKn.clone().invert(), qRoot));
    }
  } else {
    const sinT = Math.sin(yaw);
    const lam = j.ang.tronco * RAD;
    J.hips = [0, 0, 0];
    J.spine = [lam, 0, 0];
    // o rosto volta pra câmera até a boca cair onde o 2D a põe (ROSTO[vista].boca, em largura de cabeça)
    const bocaX = (ROSTO[j.vista].boca[0] * prop.cabecaLarg) / o.U;
    const bz = Math.max(0.05, o.boca[2]);
    const giroRosto = Math.asin(Math.max(-1, Math.min(1, bocaX / bz)));
    const volta = Math.max(-0.6, Math.min(0, giroRosto - yaw));
    J.neck = [(j.ang.cabeca - j.ang.tronco) * RAD, volta, 0];
    J.head = [0, 0, 0];
    for (const i of [0, 1] as const) {
      const L = ladoDe(j.vista, i);
      const fora = L === 'L' ? 1 : -1;
      // perna no plano sagital, ângulo do 2D como está (a altura do tornozelo fica exata)
      const ft = j.ang.coxa[i] * RAD;
      const fs = j.ang.canela[i] * RAD;
      J[`hip${L}`] = [-ft, 0, fora * 0.02];
      J[`kn${L}`] = [ft - fs, 0, 0];
      // pé: o ângulo do 2D (90 = deitado pra frente) → elevação da ponta
      const elev = (j.ang.pe[i] - 90) * RAD;
      J[`ft${L}`] = [fs - elev, 0, 0];
      mundo[`ft${L}`] = mul(qRoot, qDe([-elev, 0, 0]));
      // braço: ângulo compensado; abre um tico pra fora pra não entrar no tronco
      const fa = compensa(j.ang.braco[i], sinT);
      const ff = compensa(j.ang.antebraco[i], sinT);
      J[`sh${L}`] = [-(fa + lam), 0, fora * 0.09];
      J[`el${L}`] = [fa - ff, 0, 0];
      if (pega(i) === 'em-pe') {
        // o gole: o antebraço que sobe além de ~110° inclina a peça pra boca (topo pra trás)
        const tilt = -Math.min(1.05, Math.max(0, ff - 110 * RAD) * 0.95);
        const qEl = mul(mul(mul(mul(qRoot, qDe(J.hips)), qDe(J.spine)), qDe(J[`sh${L}`])), qDe(J[`el${L}`]));
        mundo[`wr${L}`] = qDePe(yaw, tilt);
        J[`wr${L}`] = eulerDe(mul(qEl.clone().invert(), mundo[`wr${L}`]));
        eixoDe(L, i, tilt);
      } else if (pega(i) === 'martelo') {
        J[`wr${L}`] = [0, 0, 0];
        eixoDe(L, i, 0, Math.abs(ff));
      } else {
        const fm = compensa(j.ang.mao[i], sinT);
        J[`wr${L}`] = [(ff - fm) * 0.6, 0, 0];
      }
    }
  }
  return {
    juntas: J,
    rootRy: yaw,
    pelvis: [j.pelvis[0] / o.U, -j.pelvis[1] / o.U],
    sq: sy,
    mundo,
    eixos,
  };
}

const W = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

/**
 * Refino do 3/4 e do perfil, DEPOIS de posar o boneco com a conversão (e com a pélvis no lugar): o
 * braço compensado e a perna sagital deixam punho e tornozelo a uns 2–4% da altura de onde o fk 2D os
 * põe. Aqui cada membro faz um IK de dois ossos até o ponto que projeta EXATAMENTE no punho/tornozelo
 * do 2D — o alvo anda ao longo da FRENTE do corpo (o membro continua no plano dele, sem cruzar pro
 * lado), com o cotovelo/joelho do lado em que já estavam. A mão em pé e o pé são recalculados a partir
 * da orientação de mundo que a conversão pediu. Escreve as rotações novas em `juntas` (devolve true
 * quando mexeu; aí o chamador posa de novo).
 */
export function refinaDeLado(rig: Record<string, THREE.Object3D>, j: Juntas, c: Conversao, U: number): boolean {
  if (j.vista === 'frente') return false;
  const yaw = c.rootRy;
  const frente = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const sinT = Math.max(0.2, Math.sin(yaw));
  const ik = (sup: string, mid: string, fim: string, ponta: string | null, alvo: P) => {
    const oS = rig[sup];
    const oM = rig[mid];
    const oF = rig[fim];
    if (!oS || !oM || !oF || !oS.parent) return;
    const S = W(oS);
    const E = W(oM);
    const F = W(oF);
    const a = S.distanceTo(E);
    const b = E.distanceTo(F);
    const T = F.clone().addScaledVector(frente, (alvo[0] / U - F.x) / sinT);
    T.y = -alvo[1] / U;
    // fora do alcance andando só pra frente (o `mexer` leva a mão na frente do peito, e o braço de
    // brinquedo é curto): a profundidade do alvo desliza pra a do ombro — lá a distância 3D é a do 2D,
    // que o IK do 2D já deixou dentro do alcance. Fica o menor deslize que alcança.
    const alcance = a + b - 1e-3;
    if (T.distanceTo(S) > alcance) {
      const zPlano = S.z;
      const z0 = T.z;
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 14; k++) {
        const m = (lo + hi) / 2;
        T.z = z0 + (zPlano - z0) * m;
        if (T.distanceTo(S) > alcance) lo = m;
        else hi = m;
      }
      T.z = z0 + (zPlano - z0) * hi;
    }
    const D = T.clone().sub(S);
    const d = Math.max(Math.abs(a - b) + 1e-4, Math.min(a + b - 1e-4, D.length()));
    const u = D.normalize();
    const v = E.clone().sub(S);
    v.addScaledVector(u, -v.dot(u));
    if (v.lengthSq() < 1e-10) v.copy(frente);
    v.normalize();
    const cosA = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)));
    const E2 = S.clone().addScaledVector(u, a * cosA).addScaledVector(v, a * Math.sqrt(1 - cosA * cosA));
    const T2 = S.clone().addScaledVector(u, d);
    const qP = oS.parent.getWorldQuaternion(new THREE.Quaternion());
    c.juntas[sup] = eulerPara(E2.clone().sub(S), qP);
    const q1 = mul(qP, qDe(c.juntas[sup]));
    c.juntas[mid] = eulerPara(T2.clone().sub(E2), q1);
    const q2 = mul(q1, qDe(c.juntas[mid]));
    if (ponta && c.mundo[ponta]) c.juntas[ponta] = eulerDe(mul(q2.clone().invert(), c.mundo[ponta]));
  };
  for (const i of [0, 1] as const) {
    const L = ladoDe(j.vista, i);
    ik(`sh${L}`, `el${L}`, rig[`wr${L}`] ? `wr${L}` : `hand${L}`, `wr${L}`, j.punho[i]);
    ik(`hip${L}`, `kn${L}`, `ft${L}`, `ft${L}`, j.tornozelo[i]);
  }
  return true;
}

function eulerDe(q: THREE.Quaternion): Vec3 {
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  return [e.x, e.y, e.z];
}
