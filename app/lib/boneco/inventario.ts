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
 * Neste ramo ainda não existe a caixa nem o inventário no app: eles chegam com a presença
 * (`useAvatarOwned` em lib/api/avatarOwned.ts e `presencaLiberada` em lib/presence/flags.ts). Na junção
 * dos dois ramos, o corpo de `useInventarioDoBoneco` passa a ser:
 *
 *   const owned = useAvatarOwned();
 *   const itens = useMemo(() => (owned.data ?? []).map(chaveDoItem), [owned.data]);
 *   return { itens, caixa: presencaLiberada() };
 *
 * Até lá: nada ganho e sem caixa, então a página não mostra nenhuma peça ganha (nem a Fantasia).
 */

/** a chave de uma linha do inventário, no formato que a página entende */
export const chaveDoItem = (r: { part: string; field: string; value: string }) => `${r.part}.${r.field}:${r.value}`;

const NENHUM: string[] = [];

export function useInventarioDoBoneco(): { itens: string[]; caixa: boolean } {
  return { itens: NENHUM, caixa: false };
}
