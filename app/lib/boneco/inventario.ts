import { useMemo } from 'react';
import { useAvatarOwned } from '@/lib/api/avatarOwned';
import { usePresence } from '@/lib/api/presence';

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
 * O inventário vem de `useAvatarOwned` (lib/api/avatarOwned.ts). A caixa existe quando o SERVIDOR liga a
 * presença pra esta conta (`usePresence`, a mesma leitura da Home, em cache): no Perceva Dev, uma conta
 * fora da lista da presença não vê fantasia trancada dizendo que sai de uma caixa que ela não tem.
 *
 * `pronto`: o editor só abre com o inventário lido (components/boneco/BonecoWeb). A página monta as
 * opções UMA vez, ao abrir: uma peça ganha que ela não desenhou (de evento ou de parceria, ou qualquer
 * fantasia sem a caixa) não aparece depois pela mensagem 'itens', que só destrava o que já está na tela.
 * `isLoading` (e não `isPending`) porque a consulta desligada (boneco fora desta build) fica 'pending'
 * pra sempre; com erro de leitura, o editor abre sem as ganhas (o servidor é quem confere).
 */

/** a chave de uma linha do inventário, no formato que a página entende */
export const chaveDoItem = (r: { part: string; field: string; value: string }) => `${r.part}.${r.field}:${r.value}`;

export function useInventarioDoBoneco(): { itens: string[]; caixa: boolean; pronto: boolean } {
  const owned = useAvatarOwned();
  const presence = usePresence();
  const itens = useMemo(() => (owned.data ?? []).map(chaveDoItem), [owned.data]);
  return { itens, caixa: presence.data?.enabled === true, pronto: !owned.isLoading && !presence.isLoading };
}
