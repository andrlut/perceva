// The requests store.ts really sends (supabase-js with a fake fetch). The
// conditions in the URL are what protects a manual Premium, so they're pinned.

import assert from 'node:assert/strict';

import { createClient } from '@supabase/supabase-js';

import type { Store } from './logic.ts';
import { supabaseStore } from './store.ts';

const ANA = '11111111-1111-4111-8111-111111111111';

async function capture(
  use: (store: Store) => Promise<unknown>,
  reply: () => Response = () => new Response(null, { status: 204 }),
) {
  const calls: { method?: string; path: string; params: Record<string, string>; body: unknown }[] =
    [];
  const fetch = (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({
      method: init?.method,
      path: url.pathname,
      params: Object.fromEntries(url.searchParams),
      body: JSON.parse(String(init?.body)),
    });
    return Promise.resolve(reply());
  };
  const admin = createClient('http://db.invalid', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetch as typeof globalThis.fetch },
  });
  const result = await use(supabaseStore(admin));
  return { calls, result };
}

const options = { sanitizeOps: false, sanitizeResources: false };

Deno.test('grant is one conditional UPDATE that skips a manual Premium', options, async () => {
  for (
    const [source, replaces, inList] of [
      ['revenuecat', ['revenuecat', 'revenuecat_sandbox'], 'revenuecat,revenuecat_sandbox'],
      ['revenuecat_sandbox', ['revenuecat_sandbox'], 'revenuecat_sandbox'],
    ] as const
  ) {
    const { calls } = await capture((s) => s.grantPremium(ANA, source, replaces));
    assert.deepEqual(calls, [{
      method: 'PATCH',
      path: '/rest/v1/profile',
      params: {
        id: `eq.${ANA}`,
        or: `(subscription_tier.neq.premium,premium_source.in.(${inList}))`,
      },
      body: { subscription_tier: 'premium', premium_source: source },
    }]);
  }
});

Deno.test('revoke only reaches the given sources and resets the source', options, async () => {
  const { calls } = await capture((s) => s.revokePremium(ANA, ['revenuecat_sandbox']));
  assert.deepEqual(calls, [{
    method: 'PATCH',
    path: '/rest/v1/profile',
    params: { id: `eq.${ANA}`, premium_source: 'in.(revenuecat_sandbox)' },
    body: { subscription_tier: 'free', premium_source: 'manual' },
  }]);
});

Deno.test('a purchase and a refund go through their RPCs', options, async () => {
  const tx = { uid: ANA, transaction: 'GPA.1', sandbox: false };
  const args = { p_user: ANA, p_transaction: 'GPA.1', p_sandbox: false };
  for (
    const [use, rpc, body] of [
      [(s: Store) => s.addCredits({ ...tx, credits: 100 }), 'ai_credit_purchase', {
        ...args,
        p_credits: 100,
      }],
      [(s: Store) => s.refundCredits(tx), 'ai_credit_purchase_refund', args],
    ] as const
  ) {
    const { calls, result } = await capture(use, () => Response.json('done'));
    assert.equal(result, 'done');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, `/rest/v1/rpc/${rpc}`);
    assert.deepEqual(calls[0].body, body);
  }
});

Deno.test('a failed write becomes an exception without the user id', options, async () => {
  const tx = { uid: ANA, transaction: 'GPA.1', sandbox: false };
  // A network failure names the URL, and Premium writes have the id in it.
  const replies: [RegExp, () => Response][] = [
    [/permission denied/, () => Response.json({ message: 'permission denied' }, { status: 403 })],
    [/error sending request/, () => {
      throw new TypeError(`error sending request for url (http://db.invalid/profile?id=eq.${ANA})`);
    }],
  ];
  for (const [expected, reply] of replies) {
    for (
      const use of [
        (s: Store) => s.grantPremium(ANA, 'revenuecat', ['revenuecat']),
        (s: Store) => s.revokePremium(ANA, ['revenuecat']),
        (s: Store) => s.addCredits({ ...tx, credits: 100 }),
        (s: Store) => s.refundCredits(tx),
      ]
    ) {
      await assert.rejects(capture(use, reply), (e: Error) =>
        expected.test(e.message) && !Deno.inspect(e).includes(ANA));
    }
  }
});
