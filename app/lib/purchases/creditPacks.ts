/**
 * The AI credit packs (consumables). Mirror of CREDIT_PACKS in
 * supabase/functions/revenuecat-webhook/logic.ts: the WEBHOOK decides how many
 * credits a purchase adds; this list only says which store products the app
 * shows and the size it prints next to the store's price.
 *
 * Every product with the prefix is a pack and never touches Premium, so code
 * that reads "what did this account buy" must leave packs out
 * (hasEverHadPremium, the store codes' first-subscription rule).
 *
 * Decided by André on 2026-12-07: 10 credits for R$ 2,99 and 25 for R$ 4,99,
 * for every account, free included; a bought credit never expires. The price
 * on screen always comes from the store (priceString), never from here.
 */
export const CREDIT_PACK_PREFIX = 'perceva_credits_';

export const CREDIT_PACKS = [
  { id: 'perceva_credits_10', credits: 10 },
  { id: 'perceva_credits_25', credits: 25 },
] as const;

export type CreditPackId = (typeof CREDIT_PACKS)[number]['id'];

export function isCreditPack(productId: string): boolean {
  return productId.startsWith(CREDIT_PACK_PREFIX);
}
