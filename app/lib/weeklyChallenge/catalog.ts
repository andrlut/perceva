import type { SubId } from '@/lib/db/types';
import { DIMENSION_ORDER, SUBS_BY_DIM } from '@/theme/dimensions';

/**
 * O catálogo de desafios LIVRES do app: três por sub-área. Cada um é uma
 * ação concreta que cabe numa semana e que a própria pessoa marca como
 * feita. O texto mora no i18n (`weeklyChallenge.catalog.<id>`), nas duas
 * línguas; aqui fica só a chave e a área.
 *
 * O id vai pro servidor como `template_id` (minúsculas, dígitos e `_`), e o
 * app traduz por ele: quem aceitou em português e trocou a língua lê o
 * desafio na língua nova. Um id que sair do catálogo continua legível pelo
 * `title` gravado na hora do aceite.
 *
 * Regra de texto: verbo no infinitivo, uma ação, sem número de dias seguidos
 * nem cobrança (docs/brand/00-espinha.md §7).
 */
export interface CatalogChallenge {
  id: string;
  subId: SubId;
}

const PER_SUB = 3;

/** As 12 sub-áreas, na ordem de exibição do app. */
const SUBS: readonly SubId[] = DIMENSION_ORDER.flatMap((dim) => SUBS_BY_DIM[dim]);

export const CHALLENGE_CATALOG: readonly CatalogChallenge[] = SUBS.flatMap((subId) =>
  Array.from({ length: PER_SUB }, (_, i) => ({ id: `${subId}_${i + 1}`, subId })),
);

const BY_ID = new Map(CHALLENGE_CATALOG.map((c) => [c.id, c]));

export function catalogChallenge(id: string | null | undefined): CatalogChallenge | null {
  return (id && BY_ID.get(id)) || null;
}

/** A chave de i18n do texto de um desafio do catálogo. */
export function catalogTextKey(id: string): string {
  return `weeklyChallenge.catalog.${id}`;
}
