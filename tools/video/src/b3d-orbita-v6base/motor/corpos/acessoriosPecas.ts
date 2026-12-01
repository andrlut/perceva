// Acessórios do corpo "Peças" (25/11/2026). O gancho onde moram relógio e pulseira — e, na próxima
// tarefa, cinto, pochete, blusa amarrada na cintura, chaveiro, mochila, bolsa transversal, colares, fone
// no pescoço e smartwatch. pecas.ts monta o corpo e chama montaAcessoriosPecas no FIM (braços e pernas
// já montados), com tudo o que um acessório precisa saber das peças: a superfície do tronco e onde fica
// a cintura, a peça do quadril (no dividido), o sino da saia, a gola, os antebraços e os ombros. Quem
// desenha um acessório novo mexe só aqui.
//
// Espaços: o tronco mora no grupo 'peito' (filho da espinha, mesma origem dela: a cintura do rig); o
// quadril e o sino moram nos quadris (rig.hips). Um acessório pendurado no grupo da peça acompanha a
// pose sozinho (a espinha dobra o tronco inteiro).
import * as THREE from 'three';
import { TAU, type Kit, type Perfil } from '../kit';
import { raioEm } from '../roupa';
import type { Medidas } from '../corpo';
import type { Look } from '../tipos';

/** a superfície de uma peça (seixo), no espaço do grupo dela */
export type SuperficiePeca = {
  /** o grupo onde a peça mora: o acessório entra nele e acompanha a pose */
  grupo: THREE.Object3D;
  /** ponto da superfície. s: 0 = polo de baixo, 1 = topo. th: 0 = frente, π = costas, +π/2 = o lado esquerdo dele (+X) */
  ponto: (s: number, th: number, o: THREE.Vector3) => THREE.Vector3;
  /** a normal pra fora no mesmo (s, th), unitária */
  normal: (s: number, th: number, o: THREE.Vector3) => THREE.Vector3;
  /** o s que passa na altura y (espaço do grupo). No seixo a altura só depende de s: th não muda nada */
  sDeY: (y: number, th?: number) => number;
  /** a seção na altura y, do eixo até a superfície: meia-largura de lado (W), frente (F) e costas (B) */
  secao: (y: number) => { W: number; F: number; B: number };
  /**
   * a linha da cintura (onde o cinto vai), espaço do grupo. Tronco inteiro: o meio do cós pintado; com
   * saia, a boca dela (onde ela abraça o tronco). Tronco dividido: a barra da roupa de cima (a cintura
   * de verdade é a do quadril); com saia, o encontro com o sino (aproximado). Quadril: o meio do cós.
   * Sino: logo abaixo da boca (inteiro) ou do topo (dividido).
   */
  yCos: number;
  /** a altura do polo de baixo e a do topo da peça (no tronco, o topo é a gola) */
  yBase: number;
  yTopo: number;
};

/** a peça do antebraço de um lado */
export type Antebraco = {
  /** o grupo da peça (filho do cotovelo; no braço forte é achatado em Z). No robótico, o próprio cotovelo */
  seg: THREE.Object3D;
  /** o perfil de torno da peça, em volta de Y no espaço de seg: o raio numa altura é raioEm(perfil, y) */
  perfil: Perfil;
  /** a ponta de baixo da peça (perto da bolinha do punho), no espaço de seg; o pulso fica logo acima */
  yF: number;
  /** a manga longa cobre o antebraço (o punho canelado engrossa a ponta: afaste mais) */
  coberto: boolean;
  /** braço robótico (manopla facetada de metal) */
  robo: boolean;
};

export type CtxAcessoriosPecas = {
  K: Kit;
  M: Medidas;
  L: Look;
  rig: Record<string, THREE.Object3D>;
  /** a cor da pele (no bicho, a base da pelagem: use K.pele pra sair com a textura) */
  pele: string;
  /** o vão entre as peças (0 no 'unidos') */
  vao: number;
  /** membros presos ('unidos') ou flutuando */
  unidos: boolean;
  /** o tronco: a peça inteira (inteiro = true, o padrão) ou o peito do dividido; grupo = 'peito' */
  tronco: SuperficiePeca & { inteiro: boolean };
  /** a peça do quadril do tronco dividido (onde o cinto vai); null no inteiro e com saia */
  quadril: SuperficiePeca | null;
  /**
   * o sino da saia ou do vestido (nos dois troncos), nos quadris; null sem saia. No tronco inteiro a boca
   * dele é aberta e abraça o tronco (o tronco continua por dentro): o cinto da saia vai em sino.yCos
   */
  sino: SuperficiePeca | null;
  /** o buraco da gola, no grupo do tronco: a altura do plano e os raios de lado (rx) e de frente (rz) */
  gola: { y: number; rx: number; rz: number };
  antebracos: { L: Antebraco; R: Antebraco };
  /** o centro da bola de cada ombro no espaço da espinha (= do tronco) e o raio dela (alça de mochila) */
  ombros: { L: THREE.Vector3; R: THREE.Vector3; raio: { L: number; R: number } };
  /** a roupa, pra combinar cor e saber o que cobre */
  roupa: { cima: string; baixo: string; cor: string; cor2: string; corBaixo: string; manga: 'curta' | 'longa' | 'nenhuma'; saia: boolean };
};

export function montaAcessoriosPecas(c: CtxAcessoriosPecas): void {
  pulso(c);
}

/** relógio ou pulseira no antebraço esquerdo (o robótico não leva) */
function pulso(c: CtxAcessoriosPecas) {
  const { K, L } = c;
  if (!L.pulso || L.pulso === 'nada') return;
  const a = c.antebracos.L;
  if (a.robo) return;
  const y = a.yF + 0.03;
  const r = raioEm(a.perfil, y) + (a.coberto ? 0.012 : 0.004);
  if (L.pulso === 'relogio') {
    const pul = K.toro(r + 0.004, 0.011, '#2b3050', { ol: false });
    pul.rotation.x = Math.PI / 2;
    pul.position.y = y;
    a.seg.add(pul);
    const vis = K.mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 24), '#ffc83d', { metal: true });
    vis.rotation.z = Math.PI / 2;
    vis.position.set(r + 0.01, y, 0);
    a.seg.add(vis);
  } else {
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * TAU;
      const b = K.esfera(0.011, 0.011, 0.011, '#ff7aa8', { ol: false }, 10);
      b.position.set((r + 0.006) * Math.cos(ang), y, (r + 0.006) * Math.sin(ang));
      a.seg.add(b);
    }
  }
}
