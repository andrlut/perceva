// ============================================================================
// revenuecat-webhook — the rules: given one RevenueCat event, what changes.
// No network and no database here, so every rule is covered by logic.test.ts.
// index.ts authenticates the request; store.ts does the writes.
// ============================================================================

export type RcEvent = Record<string, unknown>;

// ── Premium: who may overwrite whom ─────────────────────────────────────────
//
// profile.premium_source says who wrote the Premium in that row:
//   manual              Studio grant. Never written or revoked from here. It is
//                       also the column default, so "manual Premium" means
//                       tier = 'premium' AND source = 'manual'.
//   revenuecat          a real store subscription.
//   revenuecat_sandbox  not confirmed as real: a test subscription (license
//                       testers, TestFlight, App Review), or a TRANSFER that
//                       came without an environment. It does give Premium,
//                       but never takes the place of a real one.

type PremiumSource = 'revenuecat' | 'revenuecat_sandbox';

interface Ownership {
  /** The source a grant writes. */
  source: PremiumSource;
  /** Premium rows a grant may overwrite (rows without Premium always can be). */
  replaces: readonly PremiumSource[];
  /** Rows a revoke may reach. */
  revokes: readonly PremiumSource[];
}

const ANY: readonly PremiumSource[] = ['revenuecat', 'revenuecat_sandbox'];
const UNCONFIRMED: readonly PremiumSource[] = ['revenuecat_sandbox'];

const REAL: Ownership = { source: 'revenuecat', replaces: ANY, revokes: ANY };
const TEST: Ownership = { source: 'revenuecat_sandbox', replaces: UNCONFIRMED, revokes: UNCONFIRMED };

function ownership(event: RcEvent): Ownership {
  switch (event.environment) {
    case 'PRODUCTION':
      return REAL;
    case 'SANDBOX':
      return TEST;
    default:
      // Only some TRANSFERs. The revoke reaches both, as it always did, and
      // what it grants can be ended by an EXPIRATION from either environment.
      return { source: 'revenuecat_sandbox', replaces: UNCONFIRMED, revokes: ANY };
  }
}

/**
 * Asks RevenueCat which environment an active Premium subscription of this
 * account is in, or null when it has none (revenuecat-api.ts). Throws when
 * RevenueCat can't answer, so the webhook fails and RevenueCat retries.
 */
export type PremiumCheck = (uid: string) => Promise<'production' | 'sandbox' | null>;

/** How a Premium confirmed by RevenueCat's API is written. */
const CONFIRMED = { production: REAL, sandbox: TEST } as const;

export const PREMIUM_ENTITLEMENT = 'premium';

const GRANT_EVENTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'PRODUCT_CHANGE',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_EXTENDED',
]);

// ── AI credit packs (consumables) ───────────────────────────────────────────

/** Every product with this prefix is a credit pack and never touches Premium,
 *  even if someone attaches it to the entitlement in the dashboard. */
const CREDIT_PREFIX = 'perceva_credits_';

export type CreditPacks = Readonly<Record<string, number>>;

/**
 * The only source of how many credits a pack is worth: exact store product id
 * → credits. Never read an amount from the product name or from the event
 * (`quantity` included). A product not listed here is only logged. The packs
 * the app sells (decided by André, 2026-12-07); the price lives in the stores.
 */
export const CREDIT_PACKS: CreditPacks = {
  perceva_credits_10: 10,
  perceva_credits_25: 25,
};

/** What ties a purchase to its refund: the store's transaction id, plus the
 *  environment (the ledger keeps test purchases under their own refs). */
interface PackTransaction {
  transaction: string;
  sandbox: boolean;
}

// ── Event → action ──────────────────────────────────────────────────────────
//
//   product perceva_credits_* (checked first, whatever the event type)
//       → never touches Premium. A NON_RENEWING_PURCHASE of a listed pack adds
//         its credits and a proven refund takes back what is left of them;
//         anything else is logged for a person to look at.
//   INITIAL_PURCHASE / RENEWAL / UNCANCELLATION / PRODUCT_CHANGE /
//   SUBSCRIPTION_EXTENDED
//       → grant Premium.
//   NON_RENEWING_PURCHASE
//       → grant Premium, only with an explicit 'premium' entitlement.
//   EXPIRATION
//       → revoke. CANCELLATION is deliberately a no-op: it means auto-renew
//         was turned off, and access legally continues until EXPIRATION.
//   TRANSFER
//       → revoke every transferred_from id. The event names no product, so a
//         transferred_to id is granted only if RevenueCat's API confirms an
//         active Premium (as its environment); without the API, as before,
//         and logged.
//   anything else → acknowledged and ignored (200, so RC stops retrying).
//
// Every grant and revoke follows the ownership rules above.

type Action =
  | { do: 'grant' | 'revoke'; uid: string }
  | { do: 'transfer'; from: string[]; to: string[] }
  | ({ do: 'credit'; uid: string; credits: number } & PackTransaction)
  | ({ do: 'refund'; uid: string | null } & PackTransaction)
  /** `alert`: nothing changed, but a person should look at it. */
  | { do: 'ignore'; reason: string; alert?: boolean };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUid = (id: unknown): id is string => typeof id === 'string' && UUID_RE.test(id);

const uids = (ids: unknown): string[] => (Array.isArray(ids) ? ids.filter(isUid) : []);

/** First Supabase-UUID-shaped id among the ids RC knows for this user. */
function resolveUid(event: RcEvent): string | null {
  const aliases = Array.isArray(event.aliases) ? event.aliases : [];
  return [event.app_user_id, event.original_app_user_id, ...aliases].find(isUid) ?? null;
}

function decide(event: RcEvent, packs: CreditPacks): Action {
  const type = String(event.type ?? '');
  const product = typeof event.product_id === 'string' ? event.product_id : '';

  // Before any Premium rule: a pack can't reach them whatever the event says.
  if (product.startsWith(CREDIT_PREFIX)) return decideCredits(event, type, product, packs);

  // A list decides. Without one (RC sends null for a product that has no
  // entitlement), only a one-off purchase is turned away: it must name
  // 'premium'. TRANSFER never carries the field.
  const entitlements = event.entitlement_ids;
  const allowed = Array.isArray(entitlements)
    ? entitlements.includes(PREMIUM_ENTITLEMENT)
    : type !== 'NON_RENEWING_PURCHASE';
  if (!allowed) return { do: 'ignore', reason: 'other_entitlement' };

  if (type === 'TRANSFER') {
    // Entitlement moved between accounts (e.g. same store account, new
    // Perceva login). RC sends both sides as arrays of app_user_ids.
    return {
      do: 'transfer',
      from: uids(event.transferred_from),
      to: uids(event.transferred_to),
    };
  }

  const uid = resolveUid(event);
  // Anonymous purchase: nothing to write yet; RC re-notifies after logIn.
  if (!uid) return { do: 'ignore', reason: 'anonymous_user' };

  if (GRANT_EVENTS.has(type)) return { do: 'grant', uid };
  if (type === 'EXPIRATION') return { do: 'revoke', uid };
  return { do: 'ignore', reason: type };
}

function decideCredits(
  event: RcEvent,
  type: string,
  product: string,
  packs: CreditPacks,
): Action {
  const flag = (reason: string): Action => ({ do: 'ignore', reason, alert: true });
  const tx = packTransaction(event);
  const uid = resolveUid(event);

  // A refund goes by what was credited, not by the table, so it still works
  // for a pack that has left the table or changed size.
  if (isRefund(event)) {
    return tx ? { do: 'refund', uid, ...tx } : flag('invalid_credit_event');
  }

  if (type !== 'NON_RENEWING_PURCHASE') return flag(`credits_${type}`);
  if (!Object.hasOwn(packs, product)) return flag('unknown_credit_pack');
  if (!tx) return flag('invalid_credit_event');
  // Unlike a subscription, RC won't send a consumable again after logIn.
  if (!uid) return flag('anonymous_credit_purchase');
  return { do: 'credit', uid, credits: packs[product], ...tx };
}

/**
 * A refunded pack arrives as a CANCELLATION. CUSTOMER_SUPPORT is the refund
 * reason, but the docs don't name the one a consumable refunded by Google
 * gets, so a negative price (what RC sends on refunds) counts too. Anything
 * else is only logged: no credits are taken without proof of a refund.
 */
function isRefund(event: RcEvent): boolean {
  return event.type === 'CANCELLATION' &&
    (event.cancel_reason === 'CUSTOMER_SUPPORT' ||
      (typeof event.price === 'number' && event.price < 0));
}

/** Null when the event lacks what makes it safe to change the balance. */
function packTransaction(event: RcEvent): PackTransaction | null {
  const { transaction_id: id, environment: env } = event;
  const transaction = typeof id === 'string' ? id.trim() : '';
  if (!transaction || (env !== 'PRODUCTION' && env !== 'SANDBOX')) return null;
  return { transaction, sandbox: env === 'SANDBOX' };
}

// ── Running the action ──────────────────────────────────────────────────────

export interface Store {
  /** Makes the row Premium with this source, unless it is already Premium
   *  from a source not in `replaces` (a manual one never is). */
  grantPremium(
    uid: string,
    source: PremiumSource,
    replaces: readonly PremiumSource[],
  ): Promise<void>;
  /** Back to free, only if the row's source is in `revokes`. */
  revokePremium(uid: string, revokes: readonly PremiumSource[]): Promise<void>;
  /** Adds a pack to the ledger, once per transaction. Returns what happened
   *  (the results are listed in the ai_credit_purchase migration). */
  addCredits(p: { uid: string; credits: number } & PackTransaction): Promise<string>;
  /** Takes back what is left of a refunded pack, once per transaction, from
   *  whoever received it. `uid` is only who the event names. */
  refundCredits(p: { uid: string | null } & PackTransaction): Promise<string>;
}

/** What goes to the log: enough to find the event in RevenueCat, and nothing
 *  about the person (no user ids, no transaction id, no price, no country). */
function logFields(event: RcEvent): Record<string, unknown> {
  const { id, type, product_id, store, environment, cancel_reason } = event;
  return { event_id: id, type, product_id, store, environment, cancel_reason };
}

export interface HandleOptions {
  packs?: CreditPacks;
  /** Where what a person should look at goes. */
  alert?: (message: string) => void;
  /** Null while RevenueCat's API isn't configured. */
  premium?: PremiumCheck | null;
}

/** Applies one event and returns the 200 body. Throws when a write or the
 *  Premium check fails, so RevenueCat retries. Every write is safe to repeat. */
export async function handleEvent(
  event: RcEvent,
  store: Store,
  { packs = CREDIT_PACKS, alert = console.error, premium = null }: HandleOptions = {},
): Promise<Record<string, unknown>> {
  const action = decide(event, packs);
  const own = ownership(event);
  const { source, replaces, revokes } = own;
  const warn = (reason: string) =>
    alert(`webhook: ${reason} ${JSON.stringify(logFields(event))}`);

  switch (action.do) {
    case 'grant':
      await store.grantPremium(action.uid, source, replaces);
      return { ok: true, action: 'granted', uid: action.uid };
    case 'revoke':
      await store.revokePremium(action.uid, revokes);
      return { ok: true, action: 'revoked', uid: action.uid };
    case 'transfer': {
      for (const uid of action.from) await store.revokePremium(uid, revokes);
      if (!premium && action.to.length) warn('transfer_unverified');
      const granted: string[] = [];
      const refused: string[] = [];
      for (const uid of action.to) {
        let to: Ownership | null = own;
        if (premium) {
          const environment = await premium(uid);
          to = environment ? CONFIRMED[environment] : null;
        }
        if (!to) {
          refused.push(uid);
          continue;
        }
        await store.grantPremium(uid, to.source, to.replaces);
        granted.push(uid);
      }
      const transferred = { from: action.from, to: granted };
      if (!refused.length) return { ok: true, transferred };
      warn('transfer_without_premium');
      return { ok: true, transferred, not_granted: refused };
    }
    case 'credit': {
      const { do: _, ...purchase } = action;
      const result = await store.addCredits(purchase);
      if (result !== 'credited' && result !== 'duplicate') warn(`credits_${result}`);
      return { ok: true, credits: result };
    }
    case 'refund': {
      const { do: _, ...purchase } = action;
      const result = await store.refundCredits(purchase);
      if (result !== 'refunded' && result !== 'duplicate') warn(`refund_${result}`);
      return { ok: true, refund: result };
    }
    case 'ignore':
      if (action.alert) warn(action.reason);
      return { ok: true, ignored: action.reason };
  }
}
