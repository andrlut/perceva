// CORPO NOVO (24/11/2026). A cabeça em órbita não imita a anatomia; o corpo humano imitava. Pedido do
// André: um corpo na MESMA linha da cabeça, que às vezes tem braço e perna flutuando, e peças que a pessoa
// troca (braço robótico, perna de prótese, tronco e braço fortes). Não imitar o corpo real evita
// comparação com ele.
//
// Contrato: cada corpo novo é uma função em motor/corpos/<id>.ts registrada em CORPOS_NOVOS. O motor
// já criou o rig (ossos e medidas M), a cabeça e o cabelo; a função monta o RESTO do corpo nos ossos
// (no lugar de montaCorpo + montaPes + montaAcessorios) e o motor monta as mãos depois. As poses, o IK
// do gole e as ações são as mesmas: as peças só ficam penduradas nos ossos.
import type * as THREE from 'three';
import type { Medidas } from './corpo';
import type { Kit } from './kit';
import type { MaoRig } from './props';
import type { Look, Pecas } from './tipos';
import { montaPecas } from './corpos/pecas';
import { montaSeixo } from './corpos/seixo';

export type CtxCorpo = {
  K: Kit;
  /** medidas do rig (mutável: M.abd abre os braços pendurados, se o tronco for largo) */
  M: Medidas;
  L: Look;
  rig: Record<string, THREE.Object3D>;
  /** a cor da pele (no bicho, a base da pelagem; use K.pele pra pele, que no bicho vira pelagem) */
  pele: string;
  /** a cor da mão-luva (pessoa: a pele; vaca: o casco; gato: a pata) */
  corMao: string;
  pecas: Pecas;
  /** 1,5 no bicho (o motor engrossa o pescoço dele); passe pra baseDoPescoco */
  engrossa: number;
};

export type ResultadoCorpo = {
  /** cor da luva de cada mão (ex.: metal no braço robótico) */
  corMaoL?: string;
  corMaoR?: string;
  /** chamado depois que o motor monta as mãos (rig.maoL / rig.maoR já existem) */
  depois?: (maos: { L: MaoRig; R: MaoRig }) => void;
};

export type MontaCorpoNovo = (c: CtxCorpo) => ResultadoCorpo | void;

export const CORPOS_NOVOS: Record<string, MontaCorpoNovo> = {
  seixo: montaSeixo,
  pecas: montaPecas,
};
