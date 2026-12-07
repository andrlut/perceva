// Run from this folder:  deno test --no-lock --allow-env
//
// The read from RevenueCat's API, with a fake fetch: what counts as an active
// Premium subscription, and every way the answer can fail.

import assert from 'node:assert/strict';

import { premiumCheckFromEnv, premiumEnvironment, revenuecatPremium } from './revenuecat-api.ts';

const UID = '22222222-2222-4222-8222-222222222222';
const KEY = 'sk_test_never_logged';

const premium = { items: [{ object: 'entitlement', id: 'entl1', lookup_key: 'premium' }] };
const subscription = (extra: Record<string, unknown> = {}) => ({
  object: 'subscription',
  id: 'sub1',
  store: 'play_store',
  environment: 'production',
  status: 'active',
  gives_access: true,
  entitlements: premium,
  ...extra,
});

// ── What counts ─────────────────────────────────────────────────────────────

Deno.test('an active subscription with premium counts, in its own environment', () => {
  assert.equal(premiumEnvironment([subscription()]), 'production');
  assert.equal(premiumEnvironment([subscription({ environment: 'sandbox' })]), 'sandbox');
  assert.equal(premiumEnvironment([subscription({ environment: 'PRODUCTION' })]), 'production');
  for (const status of ['trialing', 'in_grace_period']) {
    assert.equal(premiumEnvironment([subscription({ status })]), 'production');
  }
});

Deno.test('production wins over sandbox, in any order', () => {
  const both = [subscription({ environment: 'sandbox' }), subscription()];
  assert.equal(premiumEnvironment(both), 'production');
  assert.equal(premiumEnvironment([...both].reverse()), 'production');
});

Deno.test('nothing else counts', () => {
  for (
    const s of [
      subscription({ gives_access: false, status: 'expired' }),
      subscription({ gives_access: false, status: 'in_billing_retry' }),
      subscription({ gives_access: false, status: 'paused' }),
      subscription({ gives_access: 'true' }),
      subscription({ gives_access: undefined }),
      subscription({ store: 'promotional' }),
      subscription({ entitlements: { items: [{ lookup_key: 'other' }] } }),
      subscription({ entitlements: { items: [] } }),
      subscription({ entitlements: undefined }),
      subscription({ entitlements: { items: 'premium' } }),
      subscription({ environment: undefined }),
      subscription({ environment: 'staging' }),
      null,
      'premium',
    ]
  ) {
    assert.equal(premiumEnvironment([s]), null, JSON.stringify(s));
  }
  assert.equal(premiumEnvironment([]), null);
});

// ── The request ─────────────────────────────────────────────────────────────

type Reply = Response | Error | ((url: string, init?: RequestInit) => Promise<Response>);

/** A fetch that answers in order and records what it was asked. */
function fakeFetch(...replies: Reply[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetch = (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const reply = replies.shift();
    if (!reply) return Promise.reject(new Error('unexpected request'));
    if (reply instanceof Error) return Promise.reject(reply);
    if (typeof reply === 'function') return reply(url, init);
    return Promise.resolve(reply);
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

const page = (items: unknown[], next_page: unknown = null) =>
  new Response(JSON.stringify({ object: 'list', items, next_page }), { status: 200 });

const check = (f: ReturnType<typeof fakeFetch>, timeoutMs?: number) =>
  revenuecatPremium({ key: KEY, projectId: 'proj1a2b', fetch: f.fetch, timeoutMs });

Deno.test('asks the account subscriptions in the project, with the key', async () => {
  const f = fakeFetch(page([subscription()]));
  assert.equal(await check(f)(UID), 'production');
  assert.equal(
    f.calls[0].url,
    `https://api.revenuecat.com/v2/projects/proj1a2b/customers/${UID}/subscriptions?limit=100`,
  );
  const headers = new Headers(f.calls[0].init?.headers);
  assert.equal(headers.get('Authorization'), `Bearer ${KEY}`);
  assert.ok(f.calls[0].init?.signal instanceof AbortSignal);
  assert.equal(f.calls[0].init?.redirect, 'error');
});

Deno.test('an account without subscriptions has no Premium', async () => {
  assert.equal(await check(fakeFetch(page([])))(UID), null);
});

Deno.test('follows the pages on the API and decides on all of them', async () => {
  const next = `/v2/projects/proj1a2b/customers/${UID}/subscriptions?starting_after=sub1`;
  const f = fakeFetch(
    page([subscription({ gives_access: false })], next),
    page([subscription({ environment: 'sandbox' })], `https://api.revenuecat.com${next}2`),
    page([]),
  );
  assert.equal(await check(f)(UID), 'sandbox');
  assert.deepEqual(f.calls.map((c) => c.url), [
    `https://api.revenuecat.com/v2/projects/proj1a2b/customers/${UID}/subscriptions?limit=100`,
    `https://api.revenuecat.com${next}`,
    `https://api.revenuecat.com${next}2`,
  ]);
});

Deno.test('the key never goes to another host, and pages are capped', async () => {
  for (const next of ['https://evil.example/steal', '//evil.example/x', 'http://api.revenuecat.com/v2/x']) {
    const f = fakeFetch(page([], next));
    await assert.rejects(check(f)(UID), /bad_next_page/);
    assert.equal(f.calls.length, 1);
  }
  const loop = fakeFetch(page([], '/v2/a'), page([], '/v2/b'), page([], '/v2/c'), page([]));
  await assert.rejects(check(loop)(UID), /too_many_pages/);
  assert.equal(loop.calls.length, 3);
});

Deno.test('any answer that is not a clean list fails, with neither the key nor the account id', async () => {
  const cases: [Reply, RegExp][] = [
    [new Response('{"type":"resource_missing"}', { status: 404 }), /http_404/],
    [new Response(`{"message":"${UID} ${KEY}"}`, { status: 400 }), /http_400/],
    [new Response('', { status: 401 }), /http_401/],
    [new Response('', { status: 403 }), /http_403/],
    [new Response('{"retryable":true}', { status: 429 }), /http_429/],
    [new Response('', { status: 500 }), /http_500/],
    [new Response('<html>', { status: 200 }), /bad_json/],
    [new Response('{"items":"no"}', { status: 200 }), /bad_response/],
    [new Response('[]', { status: 200 }), /bad_response/],
    [new Response('{"items":[],"next_page":7}', { status: 200 }), /bad_response/],
    [new TypeError(`error sending request for url (.../customers/${UID}) ${KEY}`), /network/],
  ];
  for (const [reply, expected] of cases) {
    const err = await check(fakeFetch(reply))(UID).catch((e: Error) => e);
    assert.ok(err instanceof Error);
    assert.match(err.message, expected);
    assert.ok(!err.message.includes(UID) && !err.message.includes(KEY), err.message);
  }
});

Deno.test('a slow API times out well before RevenueCat gives up', async () => {
  const hang = (_url: string, init?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    });
  await assert.rejects(check(fakeFetch(hang), 20)(UID), /revenuecat_api: timeout/);
});

// ── Configuration ───────────────────────────────────────────────────────────

Deno.test('no key means no check; a key without a project fails every check', async () => {
  const env = (vars: Record<string, string>) => (name: string) => vars[name];
  assert.equal(premiumCheckFromEnv(env({})), null);
  assert.equal(premiumCheckFromEnv(env({ RC_SECRET_API_KEY: '  ', RC_PROJECT_ID: 'p' })), null);
  const half = premiumCheckFromEnv(env({ RC_SECRET_API_KEY: KEY }));
  assert.ok(half);
  await assert.rejects(half(UID), /missing_project_id/);
  assert.equal(typeof premiumCheckFromEnv(env({ RC_SECRET_API_KEY: KEY, RC_PROJECT_ID: 'p' })), 'function');
});
