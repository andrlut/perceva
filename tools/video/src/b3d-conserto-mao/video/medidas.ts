// Ponte 2D → 3D, parte 1: as MEDIDAS do boneco 3D viram a Proporcao do estilo 2D.
//
// O molde inteiro (poses com IK, pontoNaTela, maoNaTela, a cena `dentro`) calcula onde fica a mão, a
// boca e os pés pelo fk 2D (esqueleto.ts) com a Proporcao do estilo. Pra o 3D desenhar a mão onde o
// 2D acha que ela está, a Proporcao do estilo `brinquedo3d` é MEDIDA no próprio boneco 3D, em pé com
// todas as juntas zeradas: comprimento de cada osso, largura de ombro e quadril, tamanho da cabeça.
//
// Escala: U unidades do boneco 2D por unidade 3D (o 2D tem y pra baixo; o 3D, y pra cima).
//
// O que o motor tem que dar (com fallback quando não dá):
//   rig.hipL/R, knL, ftL, shL, elL, neck   — obrigatório (contrato)
//   rig.wrL (ou handL)                      — o punho; sem ele, o antebraço é estimado pelo braço
//   rig.head + rig.cranio (malha do crânio) — centro e tamanho da cabeça SEM cabelo; sem, a caixa da cabeça
//   rig.boca (Object3D na boca)             — a profundidade da boca (o giro do rosto no 3/4)
//   rig.maoL (a malha da mão)               — onde fica o centro da mão (a peça e o maoNaTela)
import * as THREE from 'three';
import type { Proporcao } from '../../boneco/esqueleto';
import { JUNTAS, posa, poseRepouso, type Boneco, type Pose3D } from './motorAtivo';

/** Unidades do 2D por unidade do 3D (o boneco médio fica com ~190 de altura, como os outros estilos). */
export const U = 100;

export type Medidas3D = {
  /** y da sola (o chão do boneco em pé) */
  solo: number;
  /** y do meio das juntas do quadril (a pélvis do 2D) */
  pelvisY: number;
  /** meia distância entre as juntas do quadril */
  quadrilX: number;
  coxa: number;
  canela: number;
  /** y do tornozelo (junta ft) acima da sola */
  tornozelo: number;
  /** comprimento do pé (calcanhar → ponta) */
  pe: number;
  ombroY: number;
  ombroX: number;
  braco: number;
  antebraco: number;
  /** punho → centro da mão */
  maoCentro: number;
  /** centro da cabeça (crânio) */
  cabecaY: number;
  /** altura e largura do crânio, sem cabelo */
  cabecaH: number;
  cabecaW: number;
  /** a boca no quadro da cabeça (x, y, z); z = o quanto ela fica à frente do centro */
  boca: [number, number, number];
  alturaDePe: number;
};

// fora da medida: as cascas de contorno, a peça da mão e o que está escondido (a mão fechada de
// reserva do motor fica invisível ao lado da aberta)
const naoConta = (o: THREE.Object3D) => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.outline || p.userData.peca || !p.visible) return true;
  return false;
};
/** caixa das malhas de `o` (sem as cascas de contorno e sem a peça da mão), no mundo */
export function caixaDe(o: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  o.updateMatrixWorld(true);
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh || naoConta(m)) return;
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.union(g.boundingBox!.clone().applyMatrix4(m.matrixWorld));
  });
  return box;
}

const porNome = (o: THREE.Object3D | undefined, nome: string) => (o ? (o.getObjectByName(nome) ?? undefined) : undefined);
const W = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

/** Pose com TODAS as juntas zeradas, em pé, sem giro: onde o boneco é medido. */
export function poseZero(): Pose3D {
  const p = poseRepouso() as unknown as Record<string, unknown>;
  for (const j of JUNTAS) p[j] = [0, 0, 0];
  Object.assign(p, { rootX: 0, rootY: 0, rootRy: 0, sq: 1, br: 1 });
  return p as unknown as Pose3D;
}

export function medidas3D(b: Boneco): Medidas3D {
  posa(b, poseZero(), 0);
  b.root.updateMatrixWorld(true);
  const r = b.rig;
  const hipL = W(r.hipL);
  const hipR = W(r.hipR);
  const knL = W(r.knL);
  const ftL = W(r.ftL);
  const shL = W(r.shL);
  const elL = W(r.elL);
  const wrO = r.wrL ?? r.handL;
  const wrL = wrO ? W(wrO) : elL.clone().add(new THREE.Vector3(0, -shL.distanceTo(elL) * 0.9, 0));
  const pe = caixaDe(r.ftL);
  const solo = pe.min.y;
  // a cabeça: o crânio marcado (sem cabelo); sem marca, a malha "cranio"; sem nada, a caixa da cabeça
  const headO = r.head ?? r.neck;
  const cranio = r.cranio ?? porNome(headO, 'cranio');
  const cb = caixaDe(cranio ?? headO);
  const cabecaC = cb.getCenter(new THREE.Vector3());
  const cabecaH = cb.max.y - cb.min.y;
  const cabecaW = cb.max.x - cb.min.x;
  const cabecaD = cb.max.z - cb.min.z;
  // a boca no quadro do centro do crânio
  const bocaW = r.boca ? W(r.boca) : new THREE.Vector3(cabecaC.x, cabecaC.y - 0.27 * cabecaH, cabecaC.z + 0.42 * cabecaD);
  // o centro da mão: a malha marcada; sem ela, um tico além do punho
  const maoO = r.maoL ?? porNome(wrO, 'mao');
  const maoC = maoO ? caixaDe(maoO).getCenter(new THREE.Vector3()) : wrL.clone().add(new THREE.Vector3(0, -0.05, 0));
  return {
    solo,
    pelvisY: (hipL.y + hipR.y) / 2,
    quadrilX: Math.abs(hipL.x - hipR.x) / 2,
    coxa: hipL.distanceTo(knL),
    canela: knL.distanceTo(ftL),
    tornozelo: ftL.y - solo,
    pe: pe.max.z - pe.min.z,
    ombroY: shL.y,
    ombroX: Math.abs(shL.x),
    braco: shL.distanceTo(elL),
    antebraco: elL.distanceTo(wrL),
    maoCentro: wrL.distanceTo(maoC),
    cabecaY: cabecaC.y,
    cabecaH,
    cabecaW,
    boca: [bocaW.x - cabecaC.x, bocaW.y - cabecaC.y, bocaW.z - cabecaC.z],
    alturaDePe: b.alturaDePe,
  };
}

/**
 * Medidas 3D → Proporcao 2D. O fk põe o ombro 1/4 do pescoço ABAIXO do "peito" e o centro da cabeça
 * pescoço + meia cabeça ACIMA dele; com o ombro (S) e o centro da cabeça (Hc) do 3D, o pescoço sai de
 * Hc − S = 1,25·pescoço + cabeça/2 e o peito do 2D fica um tico acima do ombro. Assim o fk do 2D põe
 * ombro, cabeça, cotovelo, punho, quadril, joelho e tornozelo EXATAMENTE onde o 3D em pé os tem.
 */
export function propDeMedidas(m: Medidas3D): Proporcao {
  const c = m.cabecaH;
  const pescoco = (m.cabecaY - m.ombroY - c / 2) / 1.25;
  const peitoY = m.ombroY + 0.25 * pescoco;
  return {
    cabeca: c * U,
    cabecaLarg: m.cabecaW * U,
    pescoco: pescoco * U,
    tronco: (peitoY - m.pelvisY) * U,
    ombros: m.ombroX * U,
    quadris: m.quadrilX * U,
    braco: m.braco * U,
    antebraco: m.antebraco * U,
    // o maoNaTela pega a mão a 45% do punho pra ponta: 0,45·mao = punho → centro da mão do 3D
    mao: (m.maoCentro / 0.45) * U,
    coxa: m.coxa * U,
    canela: m.canela * U,
    tornozelo: m.tornozelo * U,
    pe: m.pe * U,
  };
}
