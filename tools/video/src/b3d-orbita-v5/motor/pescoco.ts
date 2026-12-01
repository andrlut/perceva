// A base do pescoço na cabeça em órbita (24/11/2026): o pescoço some, mas o COMEÇO dele fica — um
// morrinho de pele (a base, o trapézio) saindo da gola de verdade da roupa. É o topo do corpo: a cabeça
// flutua a VAO dele (orbita.ts mede pela malha chamada 'topo-corpo'). Todo corpo, humano ou novo, tem uma.
import type * as THREE from 'three';
import type { Medidas } from './corpo';
import { type Kit, torno } from './kit';

/** quanto da base aparece acima do ponto do pescoço (M.neckY) e a largura (× raio do pescoço) */
export const BASE_PESCOCO = { altura: 0.085, largura: 1.0 };

/**
 * Monta a base do pescoço no grupo `pai` (a espinha, no corpo humano), com o pé em `y`. `engrossa`
 * desfaz o pescoço grosso do bicho (1,5). Usa K.pele: no bicho sai com a pelagem.
 */
export function baseDoPescoco(
  K: Kit,
  M: Medidas,
  pai: THREE.Object3D,
  pele: string,
  o: { engrossa?: number; altura?: number; largura?: number; y?: number } = {},
): THREE.Mesh {
  const altura = o.altura ?? BASE_PESCOCO.altura;
  const nr = (M.neckR / (o.engrossa ?? 1)) * (o.largura ?? BASE_PESCOCO.largura);
  const perfil: { y: number; r: number }[] = [{ y: altura, r: 0 }];
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    perfil.push({ y: altura * Math.cos(a), r: nr * Math.sin(a) });
  }
  perfil.push({ y: -0.05, r: nr * 1.04 }, { y: -0.07, r: 0 });
  const base = K.pele(torno(perfil, 26, 14), pele, 'pescoco');
  base.scale.z = 0.86;
  base.position.y = o.y ?? M.neckY;
  base.name = 'topo-corpo';
  pai.add(base);
  return base;
}
