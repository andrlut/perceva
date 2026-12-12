/**
 * Perceva Premium — client-side constants for the P1 conversion layer.
 *
 * P1 has NO payment gateway (RevenueCat lands in P2), but since P1.1 the
 * free-tier limits and the instrument gate ARE enforced server-side (BEFORE
 * INSERT triggers — see migration 20260707000001_premium_free_limits_p1_1 and
 * limits.ts). This file holds the feature flags, hardcoded plan pricing
 * metadata and the instrument-gate membership that the paywall UI reads.
 */

/**
 * Master kill-switch for the purchase CTA. Flipped on in P2 with the
 * RevenueCat wiring — but it is only half the gate: the paywall sells only
 * when `PURCHASES_ENABLED && purchasesAvailable()` (native module present +
 * platform API key in the build). Expo Go, pre-1.3.0 binaries and iOS
 * builds without the Apple key keep rendering "Em breve" automatically.
 * Flip back to false to kill sales everywhere via OTA.
 */
export const PURCHASES_ENABLED: boolean = true;

/**
 * Learn premium gate (2026-10-02): free abre os materiais dos últimos 30
 * dias (janela móvel, a mesma das "Novidades do mês"), Premium abre o acervo.
 * A regra vive em `learnGate.ts`; este flag é o kill-switch (false = nada
 * tranca, via OTA).
 */
export const PREMIUM_LEARN_ENABLED: boolean = true;

/** The free window of the Learn gate: materials released in the last 30 days. */
export const FREE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The Learn gate's rule itself (who it is for and why: learnGate.ts). It
 * lives in this import-free file so code that runs with no screen — the
 * Android widget — applies the very same rule as the app.
 */
export function isMaterialLockedFor(
  releasedAt: string | null | undefined,
  isPremium: boolean,
  sponsored = false,
  now: number = Date.now(),
): boolean {
  if (!PREMIUM_LEARN_ENABLED || isPremium || sponsored || !releasedAt) return false;
  const released = new Date(releasedAt).getTime();
  if (Number.isNaN(released)) return false;
  return now - released > FREE_WINDOW_MS;
}

export type PlanId = 'annual' | 'monthly';

export interface PremiumPlan {
  id: PlanId;
  /** Pre-selected + carries the "N meses grátis" badge (calculado do preço
   *  real da loja quando o offering carrega; fallback no i18n). */
  highlighted: boolean;
}

/**
 * Plan catalog. Copy (price, equivalence, badge) lives in i18n under
 * `premium.plan.<id>` so each locale formats its own currency string; the
 * screen receives this array as its source of truth so P2 can swap it for a
 * RevenueCat offering without touching the layout. Annual is pre-selected.
 */
export const PREMIUM_PLANS: readonly PremiumPlan[] = [
  { id: 'annual', highlighted: true },
  { id: 'monthly', highlighted: false },
] as const;

/**
 * Psych instruments behind the paywall. The self-assessment instruments
 * (`avaliacao_v1` / `avaliacao_v2`) are intentionally absent — they stay 100%
 * free. Decision (Artur, 2026-07-26): `disc` and `tipos` moved to free as
 * funnel entry points; the four remaining deep instruments stay premium.
 * Must mirror the server-side list in enforce_premium_instrument()
 * (migration 20260726000002).
 */
export const PREMIUM_INSTRUMENT_IDS: ReadonlySet<string> = new Set([
  'big_five_120',
  'schwartz_pvq',
  'ecr_r',
  'strengths',
]);

export function isInstrumentPremium(instrumentId: string): boolean {
  return PREMIUM_INSTRUMENT_IDS.has(instrumentId);
}

/**
 * Maps a psych instrument id → the slug used for its premium-teaser i18n keys
 * (`premium.teaser.<slug>.{title,line}`) and, later, analytics events.
 */
export const INSTRUMENT_TEASER_SLUG: Record<string, string> = {
  big_five_120: 'bigFive',
  schwartz_pvq: 'schwartz',
  ecr_r: 'ecrR',
  disc: 'disc',
  strengths: 'strengths',
  tipos: 'types',
};

/**
 * Where the premium screen was opened from. Logged to console in P1 (see
 * `premium.tsx`); becomes an analytics event in P3. The `?source=` route
 * param is validated against this union before use.
 */
export type PremiumSource =
  | 'limit-modal'
  | 'badge'
  | 'instrument'
  | 'settings'
  | 'learn'
  | 'modules'
  /** The partner campaign's Perceva Premium discount (`/campaign/[id]`). */
  | 'partner'
  /** The AI observations card of the week in review (`/week`). */
  | 'week';

const PREMIUM_SOURCES: readonly PremiumSource[] = [
  'limit-modal',
  'badge',
  'instrument',
  'settings',
  'learn',
  'modules',
  'partner',
  'week',
] as const;

export function normalizePremiumSource(
  raw: string | string[] | undefined,
): PremiumSource | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && (PREMIUM_SOURCES as readonly string[]).includes(value)
    ? (value as PremiumSource)
    : null;
}
