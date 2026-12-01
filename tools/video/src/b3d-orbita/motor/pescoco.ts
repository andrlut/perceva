// A base do pescoço na cabeça em órbita. 24/11/2026: o pescoço some, mas o começo dele ficava — um
// morrinho de pele saindo da gola. 25/11 (o André): "não gosto desse toco; a ideia não é ter um elevado
// de pescoço, é só manter a cor da pele onde seria a conexão". Então virou uma TAMPA de pele RENTE: fecha
// o buraco da gola seguindo a curva do ombro, quase plana, sem subir. É o topo do corpo: a cabeça flutua
// a VAO dele (orbita.ts mede pela malha chamada 'topo-corpo'). Todo corpo, humano ou novo, tem uma.
import type * as THREE from 'three';
import type { Medidas } from './corpo';
import { type Kit, torno } from './kit';

/**
 * quanto a tampa sobe acima do pé dela (o plano da gola) e a largura (× raio do pescoço). A altura é só a
 * curva do ombro continuando até o meio: o bastante pra não ler buraco, nunca o bastante pra ler pescoço.
 */
export const BASE_PESCOCO = { altura: 0.016, largura: 1.0 };

/**
 * Monta a tampa no grupo `pai` (a espinha, no corpo humano), com o pé em `y`. `engrossa` desfaz o
 * pescoço grosso do bicho (1,5). Usa K.pele: no bicho sai com a pelagem. A saia da tampa desce por
 * dentro do corpo (de lado não sobra fresta entre a tampa e a borda da gola).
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
  // calota baixa (elipse achatada): a borda chega no plano da gola quase na horizontal, como o ombro
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2);
    perfil.push({ y: altura * Math.cos(a), r: nr * Math.sin(a) });
  }
  perfil.push({ y: -0.004, r: nr * 1.005 }, { y: -0.05, r: nr * 1.03 }, { y: -0.07, r: 0 });
  const base = K.pele(torno(perfil, 32, 16), pele, 'pescoco');
  base.scale.z = 0.86;
  base.position.y = o.y ?? M.neckY;
  base.name = 'topo-corpo';
  pai.add(base);
  return base;
}
