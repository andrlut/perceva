// Adaptador padrão: qualquer cópia do motor que mantenha a API de src/boneco3d/motor.ts
// (criaBoneco, posa, segura, cena, ANIM) vira BonecoDemo com isto. A frente passa o próprio motor e o
// CONTORNO do próprio kit (cada cópia tem o seu uniform).
import * as THREE from 'three';
import type { BonecoDemo, Personagem } from './contrato';

type Pose = unknown;
type Anim = (t: number) => Pose;
export type MotorPadrao = {
  criaBoneco(look: never): { root: THREE.Group; rig: Record<string, THREE.Object3D>; alturaDePe: number; look: { expr: string; maoD?: string; maoE?: string }; dispose(): void };
  posa(b: never, p: never, t?: number, historia?: never): void;
  segura(b: never, lado: 'D' | 'E', prop: never): void;
  cena(b: never, opts?: { luz?: string }): THREE.Scene;
  ANIM: Record<string, Anim>;
};
export type Contorno = { uViewH: { value: number } };

/** ação → animação + o que vai em cada mão (undefined = o que o look já segura) */
const ACAO: Record<string, { anim: string; maoD?: string; maoE?: string }> = {
  parado: { anim: 'respirar' },
  andar: { anim: 'andar' },
  correr: { anim: 'correr', maoD: 'nada', maoE: 'nada' },
  pular: { anim: 'pular', maoD: 'nada', maoE: 'nada' },
  rosca: { anim: 'rosca', maoD: 'halter', maoE: 'nada' },
  beber: { anim: 'beber', maoD: 'copo', maoE: 'nada' },
  acenar: { anim: 'acenar', maoD: 'nada', maoE: 'nada' },
  comemorar: { anim: 'comemorar', maoD: 'nada', maoE: 'nada' },
  dancar: { anim: 'dancar', maoD: 'nada', maoE: 'nada' },
};

/** monta um BonecoDemo a partir de um look, com o motor de uma cópia */
export function montaPadrao(M: MotorPadrao, C: Contorno, look: unknown, opts: { luz?: string; acaoExtra?: typeof ACAO } = {}): BonecoDemo {
  const b = M.criaBoneco(look as never);
  const maoD0 = b.look.maoD ?? 'nada',
    maoE0 = b.look.maoE ?? 'nada';
  const cena = M.cena(b as never, opts.luz ? { luz: opts.luz } : {});
  // mede a cabeça na pose parada (a postura do idoso já leva a cabeça pra frente e pra baixo)
  M.posa(b as never, M.ANIM.respirar(0.6) as never, 0.6);
  b.root.updateMatrixWorld(true);
  const cab = (b.rig.head ?? b.rig.neck).getWorldPosition(new THREE.Vector3());
  const tabela = { ...ACAO, ...(opts.acaoExtra ?? {}) };
  let atual = '';
  return {
    cena,
    root: b.root,
    topo: b.alturaDePe,
    cabecaY: cab.y,
    anima(acao, t) {
      const a = tabela[acao] ?? tabela.parado;
      if (atual !== acao) {
        M.segura(b as never, 'D', (a.maoD ?? maoD0) as never);
        M.segura(b as never, 'E', (a.maoE ?? maoE0) as never);
        atual = acao;
      }
      const fn = M.ANIM[a.anim] ?? M.ANIM.respirar;
      M.posa(b as never, fn(t) as never, t, fn as never);
    },
    expressao(id) {
      b.look.expr = id;
    },
    prepara(h) {
      C.uViewH.value = h;
    },
    dispose() {
      cena.remove(b.root);
      b.dispose();
    },
  };
}

/** o elenco de sempre, na ordem da folha */
export const ELENCO: Personagem[] = [
  { id: 'bia', nome: 'Bia' },
  { id: 'caio', nome: 'Caio' },
  { id: 'marina', nome: 'Marina' },
  { id: 'theo', nome: 'Theo' },
  { id: 'lucia', nome: 'Lúcia' },
  { id: 'rafa', nome: 'Rafa' },
  { id: 'celia', nome: 'Dona Célia' },
  { id: 'antonio', nome: 'Seu Antônio' },
  { id: 'leo', nome: 'Léo' },
];

export const CONTEXTOS = {
  id: 'contexto',
  nome: 'Roupa',
  padrao: 'esporte',
  opcoes: [
    { id: 'esporte', nome: 'Esporte' },
    { id: 'rua', nome: 'Rua' },
    { id: 'casa', nome: 'Casa' },
    { id: 'trabalho', nome: 'Trabalho' },
  ],
};
