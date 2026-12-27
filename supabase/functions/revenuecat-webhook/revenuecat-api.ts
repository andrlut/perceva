// ============================================================================
// revenuecat-webhook — the one read from RevenueCat's REST API (v2): does this
// account have an active Premium subscription right now, and in which
// environment? logic.ts asks it before a TRANSFER grants Premium.
//
// Configured by two function secrets. Without RC_SECRET_API_KEY there is no
// check (logic.ts then grants as before and logs it):
//   RC_SECRET_API_KEY  a V2 secret key with ONE permission, read-only:
//                      customer_information:subscriptions:read
//   RC_PROJECT_ID      the RevenueCat project id (proj…)
// The key only goes to api.revenuecat.com and never into an error or a log.
// ============================================================================

import { PREMIUM_ENTITLEMENT, type PremiumCheck } from './logic.ts';

const API = 'https://api.revenuecat.com';
/** Per request, so 3 pages and the writes stay well under RevenueCat's 60 s. */
const TIMEOUT_MS = 8_000;
/** 100 subscriptions a page; an account never gets near 300. */
const MAX_PAGES = 3;

type Environment = 'production' | 'sandbox';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

/**
 * The environment of a subscription that gives Premium now, production first,
 * or null. A promotional grant doesn't count: Premium given by hand is
 * `premium_source = 'manual'` in profile. One-off purchases aren't
 * subscriptions, so no credit pack can count.
 */
export function premiumEnvironment(subscriptions: readonly unknown[]): Environment | null {
  let found: Environment | null = null;
  for (const s of subscriptions) {
    if (!isObject(s) || s.gives_access !== true || s.store === 'promotional') continue;
    const entitlements = isObject(s.entitlements) && Array.isArray(s.entitlements.items)
      ? s.entitlements.items
      : [];
    if (!entitlements.some((e) => isObject(e) && e.lookup_key === PREMIUM_ENTITLEMENT)) continue;
    const environment = String(s.environment ?? '').toLowerCase();
    if (environment === 'production') return 'production';
    if (environment === 'sandbox') found = 'sandbox';
  }
  return found;
}

/** Errors carry only a code: no URL (it has the account id), no key. */
const failure = (code: string) => new Error(`revenuecat_api: ${code}`);

/** The next page, only on the API's own origin: the key never goes elsewhere. */
function nextPage(next: unknown): string | null {
  if (next === null || next === undefined || next === '') return null;
  if (typeof next !== 'string') throw failure('bad_response');
  let url: URL;
  try {
    url = new URL(next, API);
  } catch {
    throw failure('bad_response');
  }
  if (url.origin !== API) throw failure('bad_next_page');
  return url.href;
}

export interface ApiConfig {
  key: string;
  projectId: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Lists the account's subscriptions (both environments) and decides. Any
 *  answer that isn't a clean list throws, a 404 included: a TRANSFER always
 *  names an account RevenueCat knows. */
export function revenuecatPremium(
  { key, projectId, fetch: get = fetch, timeoutMs = TIMEOUT_MS }: ApiConfig,
): PremiumCheck {
  return async (uid) => {
    let url: string | null = `${API}/v2/projects/${encodeURIComponent(projectId)}` +
      `/customers/${encodeURIComponent(uid)}/subscriptions?limit=100`;
    const subscriptions: unknown[] = [];
    for (let page = 0; url; page++) {
      if (page === MAX_PAGES) throw failure('too_many_pages');
      let res: Response;
      try {
        res = await get(url, {
          headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
          // A redirect is refused, so the key only ever reaches this origin.
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        const timedOut = err instanceof DOMException &&
          (err.name === 'TimeoutError' || err.name === 'AbortError');
        throw failure(timedOut ? 'timeout' : 'network');
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw failure(`http_${res.status}`);
      }
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw failure('bad_json');
      }
      if (!isObject(body) || !Array.isArray(body.items)) throw failure('bad_response');
      subscriptions.push(...body.items);
      url = nextPage(body.next_page);
    }
    return premiumEnvironment(subscriptions);
  };
}

/** The check, from the function secrets. Null without a key. A key without a
 *  project id is a half-done setup: every TRANSFER then fails, loudly, until
 *  it is fixed, instead of quietly granting. */
export function premiumCheckFromEnv(
  read: (name: string) => string | undefined = (name) => Deno.env.get(name),
): PremiumCheck | null {
  const key = read('RC_SECRET_API_KEY')?.trim();
  if (!key) return null;
  const projectId = read('RC_PROJECT_ID')?.trim();
  if (!projectId) return () => Promise.reject(failure('missing_project_id'));
  return revenuecatPremium({ key, projectId });
}
