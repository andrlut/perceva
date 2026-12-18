import { useMemo } from 'react';
import { useAvatarOwned } from '@/lib/api/avatarOwned';
import { presencaLiberada } from '@/lib/presence/flags';

/**
 * As peças GANHAS do boneco que a página do editor precisa saber (protocolo 2, 18/12):
 *  - `itens`: o inventário da conta (tabela `avatar_owned`), cada peça como `parte.campo:valor`
 *    ('corpo.fantasia:vaca'); a página destrava só essas;
 *  - `caixa`: a Caixa do dia existe pra esta conta. Com ela, as peças que saem na caixa aparecem
 *    trancadas pra quem não tem (dizendo de onde vêm); sem ela, só aparecem as que a pessoa tem.
 *
 * Quem garante é o servidor: o `set_avatar` da v4 recusa (`item_required`) uma peça ganha fora do
 * inventário. Este arquivo só decide o que a página MOSTRA.
 *
 * O inventário vem de `useAvatarOwned` (lib/api/avatarOwned.ts) e a caixa de `presencaLiberada`
 * (lib/presence/flags.ts), que chegam com a presença.
 */

/** a chave de uma linha do inventário, no formato que a página entende */
export const chaveDoItem = (r: { part: string; field: string; value: string }) => `${r.part}.${r.field}:${r.value}`;

export function useInventarioDoBoneco(): { itens: string[]; caixa: boolean } {
  const owned = useAvatarOwned();
  const itens = useMemo(() => (owned.data ?? []).map(chaveDoItem), [owned.data]);
  return { itens, caixa: presencaLiberada() };
}
