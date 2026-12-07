// Texturas caras reaproveitadas entre bonecos (01/12): a pintura do cabelo era o maior custo de montar uma
// cabeça, e trocar os óculos ou o brinco repintava o cabelo inteiro. A chave precisa ter TUDO o que muda
// os pixels. Cada boneco (Kit) conta como um uso; a textura só pode sair da placa quando ninguém usa.
// As que ficam sem uso esperam um pouco (trocar e destrocar é comum no editor), até um teto em bytes.
import type * as THREE from 'three';

type Guardada = { chave: string; tex: THREE.Texture; usos: number; bytes: number };
const GUARDADAS = new Map<string, Guardada>();
/** o teto das texturas SEM uso: ~10 texturas de cabelo (512 × 256 com mipmaps) */
export const SOBRA_MAX = 7 * 1024 * 1024;
let sobra = 0;

/** a textura da chave (pinta se ainda não existir) e conta mais um uso; devolva com `devolve` */
export function pega(chave: string, pinta: () => THREE.Texture): THREE.Texture {
  let g = GUARDADAS.get(chave);
  if (!g) {
    const tex = pinta();
    const im = tex.image as { width: number; height: number };
    g = { chave, tex, usos: 0, bytes: Math.ceil((im.width * im.height * 4 * 4) / 3) };
    GUARDADAS.set(chave, g);
  } else if (g.usos === 0) sobra -= g.bytes;
  g.usos++;
  return g.tex;
}

/** um boneco deixou de usar a textura; as sem uso mais antigas saem quando passam do teto */
export function devolve(chave: string) {
  const g = GUARDADAS.get(chave);
  if (!g || g.usos === 0) return;
  g.usos--;
  if (g.usos > 0) return;
  // vai pro fim da fila: a ordem do Map é a de quem ficou sem uso há mais tempo
  GUARDADAS.delete(chave);
  GUARDADAS.set(chave, g);
  sobra += g.bytes;
  for (const v of GUARDADAS.values()) {
    if (sobra <= SOBRA_MAX) break;
    if (v.usos > 0) continue;
    GUARDADAS.delete(v.chave);
    sobra -= v.bytes;
    v.tex.dispose();
  }
}

/** só pra conferir em teste: quantas texturas existem, quantas sem uso e os bytes sem uso */
export function contaReuso() {
  let semUso = 0;
  for (const g of GUARDADAS.values()) if (!g.usos) semUso++;
  return { total: GUARDADAS.size, semUso, bytesSemUso: sobra };
}
