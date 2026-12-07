// Run from this folder:  deno test --no-lock --allow-env
// (no Deno installed? npx -y deno test --no-lock --allow-env)
//
// The rules, with an in-memory profile table for Premium. Credit calls are
// only recorded: crediting once, refunds and the sandbox list live in SQL and
// are tested in supabase/tests/ai_credit_purchase.sql.

import assert from 'node:assert/strict';

import {
  CREDIT_PACKS,
  type CreditPacks,
  handleEvent,
  type PremiumCheck,
  type RcEvent,
  type Store,
} from './logic.ts';

const ANA = '11111111-1111-4111-8111-111111111111';
const BIA = '22222222-2222-4222-8222-222222222222';
const PACKS: CreditPacks = { perceva_credits_test: 100 };

type Row = { tier: 'free' | 'premium'; source: string };
const FREE: Row = { tier: 'free', source: 'manual' };
const MANUAL: Row = { tier: 'premium', source: 'manual' };
const PAID: Row = { tier: 'premium', source: 'revenuecat' };
const TEST: Row = { tier: 'premium', source: 'revenuecat_sandbox' };

/** Premium writes over `rows` following the Store contract; credit calls are
 *  only recorded. */
function fakeStore(rows: Record<string, Row>) {
  const credits: Parameters<Store['addCredits']>[0][] = [];
  const refunds: Parameters<Store['refundCredits']>[0][] = [];
  const store: Store = {
    grantPremium(uid, source, replaces) {
      const row = rows[uid];
      if (row && (row.tier !== 'premium' || (replaces as readonly string[]).includes(row.source))) {
        rows[uid] = { tier: 'premium', source };
      }
      return Promise.resolve();
    },
    revokePremium(uid, revokes) {
      if (rows[uid] && (revokes as readonly string[]).includes(rows[uid].source)) {
        rows[uid] = { ...FREE };
      }
      return Promise.resolve();
    },
    addCredits(purchase) {
      credits.push(purchase);
      return Promise.resolve('credited');
    },
    refundCredits(purchase) {
      refunds.push(purchase);
      return Promise.resolve('refunded');
    },
  };
  return { store, credits, refunds };
}

/** Runs events in order over a copy of `start`. */
async function run(
  events: RcEvent[],
  start: Record<string, Row> = { [ANA]: FREE, [BIA]: FREE },
  packs: CreditPacks = PACKS,
  premium: PremiumCheck | null = null,
) {
  const rows: Record<string, Row> = structuredClone(start);
  const { store, credits, refunds } = fakeStore(rows);
  const alerts: string[] = [];
  const bodies: Record<string, unknown>[] = [];
  for (const e of events) {
    bodies.push(await handleEvent(e, store, { packs, alert: (m) => alerts.push(m), premium }));
  }
  return { ana: rows[ANA], bia: rows[BIA], credits, refunds, alerts, bodies };
}

const sub = (type: string, extra: RcEvent = {}): RcEvent => ({
  id: 'evt-sub',
  type,
  app_user_id: ANA,
  product_id: 'perceva_premium:monthly',
  entitlement_ids: ['premium'],
  environment: 'PRODUCTION',
  store: 'PLAY_STORE',
  transaction_id: 'GPA.SUB',
  ...extra,
});

const pack = (extra: RcEvent = {}): RcEvent => ({
  id: 'evt-pack',
  type: 'NON_RENEWING_PURCHASE',
  app_user_id: ANA,
  product_id: 'perceva_credits_test',
  entitlement_ids: null,
  environment: 'PRODUCTION',
  store: 'PLAY_STORE',
  transaction_id: 'GPA.PACK-1',
  original_transaction_id: 'GPA.PACK-1',
  ...extra,
});

const transfer = (extra: RcEvent = {}): RcEvent => ({
  id: 'evt-transfer',
  type: 'TRANSFER',
  transferred_from: [ANA],
  transferred_to: [BIA],
  environment: 'PRODUCTION',
  store: 'APP_STORE',
  ...extra,
});

// ── One-off purchase: Premium needs an explicit entitlement ─────────────────

for (
  const [name, entitlement_ids, expected] of [
    ['null', null, FREE],
    ['missing', undefined, FREE],
    ['empty', [], FREE],
    ['another one', ['other'], FREE],
    ['a string, not a list', 'premium', FREE],
    ['premium', ['premium'], PAID],
    ['premium among others', ['other', 'premium'], PAID],
  ] as const
) {
  Deno.test(`NON_RENEWING_PURCHASE, entitlement_ids ${name} → ${expected.tier}`, async () => {
    const { ana } = await run([
      sub('NON_RENEWING_PURCHASE', { product_id: 'something_else', entitlement_ids }),
    ]);
    assert.deepEqual(ana, expected);
  });
}

// ── Subscriptions: same rule as before ──────────────────────────────────────

for (
  const type of [
    'INITIAL_PURCHASE',
    'RENEWAL',
    'UNCANCELLATION',
    'PRODUCT_CHANGE',
    'SUBSCRIPTION_EXTENDED',
  ]
) {
  Deno.test(`${type}: grants with premium or null, not with [] or another`, async () => {
    for (const entitlement_ids of [['premium'], null]) {
      assert.deepEqual((await run([sub(type, { entitlement_ids })])).ana, PAID);
    }
    for (const entitlement_ids of [[], ['other']]) {
      assert.deepEqual((await run([sub(type, { entitlement_ids })])).ana, FREE);
    }
  });
}

Deno.test('EXPIRATION: revokes with premium or null, not with [] or another', async () => {
  for (const entitlement_ids of [['premium'], null]) {
    const { ana } = await run([sub('EXPIRATION', { entitlement_ids })], { [ANA]: PAID });
    assert.deepEqual(ana, FREE);
  }
  for (const entitlement_ids of [[], ['other']]) {
    const { ana } = await run([sub('EXPIRATION', { entitlement_ids })], { [ANA]: PAID });
    assert.deepEqual(ana, PAID);
  }
});

for (const type of ['CANCELLATION', 'BILLING_ISSUE', 'REFUND_REVERSED', 'TEST', 'SOMETHING_NEW']) {
  Deno.test(`${type} on a subscription changes nothing`, async () => {
    for (const row of [FREE, PAID, MANUAL]) {
      const { ana, alerts } = await run([sub(type)], { [ANA]: row });
      assert.deepEqual(ana, row);
      assert.deepEqual(alerts, []);
    }
  });
}

Deno.test('subscription life: buy, renew, cancel, expire, all repeated', async () => {
  const cycle = ['INITIAL_PURCHASE', 'RENEWAL', 'CANCELLATION'].flatMap((t) => [sub(t), sub(t)]);
  assert.deepEqual((await run(cycle)).ana, PAID);
  const { ana } = await run([...cycle, sub('EXPIRATION'), sub('EXPIRATION')]);
  assert.deepEqual(ana, FREE);
});

Deno.test('the user is found among the aliases; an anonymous one is skipped', async () => {
  const anon = '$RCAnonymousID:abc';
  const found = await run([
    sub('INITIAL_PURCHASE', { app_user_id: anon, original_app_user_id: anon, aliases: [anon, ANA] }),
  ]);
  assert.deepEqual(found.ana, PAID);
  const skipped = await run([sub('INITIAL_PURCHASE', { app_user_id: anon })]);
  assert.deepEqual(skipped.bodies, [{ ok: true, ignored: 'anonymous_user' }]);
});

// ── TRANSFER ────────────────────────────────────────────────────────────────

Deno.test('TRANSFER moves Premium, carries no entitlement, can repeat', async () => {
  const { ana, bia } = await run([transfer(), transfer()], { [ANA]: PAID, [BIA]: FREE });
  assert.deepEqual(ana, FREE);
  assert.deepEqual(bia, PAID);
});

Deno.test('TRANSFER keeps a manual Premium on both sides', async () => {
  const from = await run([transfer()], { [ANA]: MANUAL, [BIA]: FREE });
  assert.deepEqual([from.ana, from.bia], [MANUAL, PAID]);
  const to = await run([transfer()], { [ANA]: PAID, [BIA]: MANUAL });
  assert.deepEqual([to.ana, to.bia], [FREE, MANUAL]);
});

Deno.test('a sandbox TRANSFER leaves real Premium alone on both sides', async () => {
  const { ana, bia } = await run(
    [transfer({ environment: 'SANDBOX' })],
    { [ANA]: PAID, [BIA]: PAID },
  );
  assert.deepEqual([ana, bia], [PAID, PAID]);
});

Deno.test('TRANSFER without environment: revokes either source, and what it grants can always end', async () => {
  const event = transfer({ environment: undefined });
  for (const from of [PAID, TEST]) {
    const { ana, bia } = await run([event], { [ANA]: from, [BIA]: FREE });
    assert.deepEqual([ana, bia], [FREE, TEST]);
  }
  for (const environment of ['PRODUCTION', 'SANDBOX']) {
    const end = sub('EXPIRATION', { app_user_id: BIA, environment });
    assert.deepEqual((await run([event, end])).bia, FREE);
  }
  assert.deepEqual((await run([event], { [ANA]: FREE, [BIA]: PAID })).bia, PAID);
});

// ── TRANSFER confirmed with RevenueCat's API ────────────────────────────────

/** A fake API: what RevenueCat says about each account. */
function api(answers: Record<string, 'production' | 'sandbox' | null>) {
  const asked: string[] = [];
  const check: PremiumCheck = (uid) => {
    asked.push(uid);
    return Promise.resolve(answers[uid] ?? null);
  };
  return { check, asked };
}

Deno.test('without the API, TRANSFER grants as before and says so in the log', async () => {
  const { bia, alerts } = await run([transfer()], { [ANA]: PAID, [BIA]: FREE });
  assert.deepEqual(bia, PAID);
  assert.deepEqual(alerts.map((a) => a.split(' ')[1]), ['transfer_unverified']);
  const nobody = await run([transfer({ transferred_to: [] })], { [ANA]: PAID });
  assert.deepEqual(nobody.alerts, []);
});

Deno.test('with the API, only an account RevenueCat confirms gets Premium', async () => {
  const { check, asked } = api({ [BIA]: null });
  const { ana, bia, bodies, alerts } = await run(
    [transfer()],
    { [ANA]: PAID, [BIA]: FREE },
    PACKS,
    check,
  );
  assert.deepEqual([ana, bia], [FREE, FREE]);
  assert.deepEqual(asked, [BIA]);
  assert.deepEqual(bodies, [
    { ok: true, transferred: { from: [ANA], to: [] }, not_granted: [BIA] },
  ]);
  assert.deepEqual(alerts.map((a) => a.split(' ')[1]), ['transfer_without_premium']);
  assert.ok(!alerts[0].includes(BIA) && !alerts[0].includes(ANA));
});

/** Bia after one TRANSFER, when RevenueCat says `answer` about her. */
const biaAfter = async (
  answer: 'production' | 'sandbox' | null,
  bia: Row = FREE,
  event = transfer(),
) => (await run([event], { [ANA]: FREE, [BIA]: bia }, PACKS, api({ [BIA]: answer }).check)).bia;

Deno.test('with the API, the source is the environment RevenueCat confirms', async () => {
  for (const environment of ['PRODUCTION', 'SANDBOX', undefined]) {
    assert.deepEqual(await biaAfter('production', FREE, transfer({ environment })), PAID);
    assert.deepEqual(await biaAfter('sandbox', FREE, transfer({ environment })), TEST);
  }
  const { alerts } = await run([transfer()], undefined, PACKS, api({ [BIA]: 'production' }).check);
  assert.deepEqual(alerts, []);
});

Deno.test('with the API, a confirmed sandbox never replaces a real Premium or a manual one', async () => {
  assert.deepEqual(await biaAfter('sandbox', PAID), PAID);
  assert.deepEqual(await biaAfter('sandbox', MANUAL), MANUAL);
  assert.deepEqual(await biaAfter('production', MANUAL), MANUAL);
  assert.deepEqual(await biaAfter('production', TEST), PAID);
});

Deno.test('with the API, a refused account keeps what it had', async () => {
  for (const row of [FREE, PAID, TEST, MANUAL]) assert.deepEqual(await biaAfter(null, row), row);
});

Deno.test('with the API, the origin side is unchanged: revoked by the event environment', async () => {
  const { check } = api({ [BIA]: 'production' });
  const real = await run([transfer()], { [ANA]: PAID, [BIA]: FREE }, PACKS, check);
  assert.deepEqual(real.ana, FREE);
  const sandbox = await run([transfer({ environment: 'SANDBOX' })], { [ANA]: PAID, [BIA]: FREE }, PACKS, check);
  assert.deepEqual(sandbox.ana, PAID);
  const manual = await run([transfer()], { [ANA]: MANUAL, [BIA]: FREE }, PACKS, check);
  assert.deepEqual(manual.ana, MANUAL);
});

Deno.test('with the API, each destination is asked on its own', async () => {
  const CAI = '33333333-3333-4333-8333-333333333333';
  const { check, asked } = api({ [BIA]: 'production', [CAI]: null });
  const { bodies } = await run(
    [transfer({ transferred_to: [BIA, CAI, 'not-a-uuid'] })],
    { [ANA]: FREE, [BIA]: FREE, [CAI]: FREE },
    PACKS,
    check,
  );
  assert.deepEqual(asked, [BIA, CAI]);
  assert.deepEqual(bodies, [
    { ok: true, transferred: { from: [ANA], to: [BIA] }, not_granted: [CAI] },
  ]);
});

Deno.test('with the API, only TRANSFER asks; every other event works as before', async () => {
  const { check, asked } = api({});
  const events = [
    sub('INITIAL_PURCHASE'), sub('RENEWAL'), sub('NON_RENEWING_PURCHASE'), sub('EXPIRATION'),
    pack(), pack({ type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' }),
    pack({ type: 'TRANSFER', transferred_from: [ANA], transferred_to: [BIA] }),
  ];
  const { ana, credits, refunds } = await run(events, undefined, PACKS, check);
  assert.deepEqual(asked, []);
  assert.deepEqual(ana, FREE);
  assert.deepEqual([credits.length, refunds.length], [1, 1]);
});

Deno.test('with the API down, TRANSFER fails so RevenueCat retries, and the retry finishes it', async () => {
  let up = false;
  const flaky: PremiumCheck = () =>
    up ? Promise.resolve('production') : Promise.reject(new Error('revenuecat_api: timeout'));
  const rows: Record<string, Row> = { [ANA]: PAID, [BIA]: FREE };
  const { store } = fakeStore(rows);
  const options = { alert: () => {}, premium: flaky };
  await assert.rejects(handleEvent(transfer(), store, options), /timeout/);
  assert.deepEqual([rows[ANA], rows[BIA]], [FREE, FREE]);
  up = true;
  await handleEvent(transfer(), store, options);
  await handleEvent(transfer(), store, options);
  assert.deepEqual([rows[ANA], rows[BIA]], [FREE, PAID]);
});

// ── Manual Premium ──────────────────────────────────────────────────────────

Deno.test('manual Premium survives a whole subscription, in either environment', async () => {
  for (const environment of ['PRODUCTION', 'SANDBOX']) {
    const events = ['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'CANCELLATION', 'EXPIRATION'];
    const { ana } = await run(events.map((t) => sub(t, { environment })), { [ANA]: MANUAL });
    assert.deepEqual(ana, MANUAL);
  }
});

// ── Sandbox subscriptions ───────────────────────────────────────────────────

const SANDBOX = { environment: 'SANDBOX' };

Deno.test('a license tester gets Premium in sandbox and loses it when it expires', async () => {
  const bought = [sub('INITIAL_PURCHASE', SANDBOX), sub('RENEWAL', SANDBOX)];
  assert.deepEqual((await run(bought)).ana, TEST);
  assert.deepEqual((await run([...bought, sub('EXPIRATION', SANDBOX)])).ana, FREE);
});

Deno.test('sandbox events never touch a real subscription', async () => {
  const { ana } = await run(
    ['INITIAL_PURCHASE', 'RENEWAL', 'EXPIRATION'].map((t) => sub(t, SANDBOX)),
    { [ANA]: PAID },
  );
  assert.deepEqual(ana, PAID);
});

Deno.test('a real purchase takes over a sandbox one', async () => {
  const both = [sub('INITIAL_PURCHASE', SANDBOX), sub('INITIAL_PURCHASE')];
  assert.deepEqual((await run([...both, sub('EXPIRATION', SANDBOX)])).ana, PAID);
  assert.deepEqual((await run([...both, sub('EXPIRATION')])).ana, FREE);
});

// ── Credit packs ────────────────────────────────────────────────────────────

Deno.test('CREDIT_PACKS holds exactly the two packs the app sells', async () => {
  assert.deepEqual(CREDIT_PACKS, { perceva_credits_10: 10, perceva_credits_25: 25 });
  const { ana, credits, alerts } = await run(
    [
      pack({ product_id: 'perceva_credits_10' }),
      pack({ product_id: 'perceva_credits_25', transaction_id: 'GPA.PACK-2', quantity: 4 }),
    ],
    { [ANA]: FREE },
    CREDIT_PACKS,
  );
  assert.deepEqual(credits.map((c) => [c.transaction, c.credits]), [
    ['GPA.PACK-1', 10],
    ['GPA.PACK-2', 25],
  ]);
  assert.deepEqual(ana, FREE);
  assert.deepEqual(alerts, []);
  for (const product_id of ['perceva_credits_test', 'perceva_credits_10:buy', 'Perceva_credits_10']) {
    const unknown = await run([pack({ product_id })], { [ANA]: FREE }, CREDIT_PACKS);
    assert.deepEqual(unknown.credits, []);
  }
});

Deno.test('a known pack goes with its transaction, the same on every repeat', async () => {
  const { credits, ana, bodies, alerts } = await run([
    pack(),
    pack(),
    pack({ id: 'evt-again', app_user_id: BIA }),
    pack({ id: 'evt-2', transaction_id: ' GPA.PACK-2 ' }),
  ]);
  const first = { uid: ANA, credits: 100, transaction: 'GPA.PACK-1', sandbox: false };
  assert.deepEqual(credits, [
    first,
    first,
    { ...first, uid: BIA },
    { ...first, transaction: 'GPA.PACK-2' },
  ]);
  assert.deepEqual(bodies[0], { ok: true, credits: 'credited' });
  assert.deepEqual(ana, FREE);
  assert.deepEqual(alerts, []);
});

Deno.test('the amount comes from the table, never from the name or the event', async () => {
  const { credits } = await run([pack({ quantity: 50, price: 999 })]);
  assert.equal(credits[0].credits, 100);
  for (
    const product_id of [
      'perceva_credits_9999',
      'perceva_credits_test:buy',
      'perceva_credits_',
      'perceva_credits_constructor',
    ]
  ) {
    const unknown = await run([pack({ product_id })]);
    assert.deepEqual(unknown.credits, []);
    assert.deepEqual(unknown.bodies, [{ ok: true, ignored: 'unknown_credit_pack' }]);
    assert.equal(unknown.alerts.length, 1);
  }
});

Deno.test('no event about a pack ever writes Premium, even tied to the entitlement', async () => {
  const touched = () => Promise.reject(new Error('touched Premium'));
  const store: Store = {
    grantPremium: touched,
    revokePremium: touched,
    addCredits: () => Promise.resolve('credited'),
    refundCredits: () => Promise.resolve('refunded'),
  };
  const types = [
    'NON_RENEWING_PURCHASE', 'INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE',
    'SUBSCRIPTION_EXTENDED', 'EXPIRATION', 'CANCELLATION', 'TRANSFER',
  ];
  for (const type of types) {
    for (const product_id of ['perceva_credits_test', 'perceva_credits_unknown']) {
      for (const entitlement_ids of [null, [], ['premium'], ['other']]) {
        const moved = { transferred_from: [ANA], transferred_to: [BIA] };
        const event = pack({ type, product_id, entitlement_ids, ...moved });
        await handleEvent(event, store, { packs: PACKS, alert: () => {} });
      }
    }
  }
});

Deno.test('a sandbox pack is told apart from a real one with the same id', async () => {
  const { credits } = await run([pack(SANDBOX), pack()]);
  assert.deepEqual(credits.map((c) => c.sandbox), [true, false]);
});

Deno.test('a pack without a user, transaction or environment is only logged', async () => {
  for (
    const [extra, reason] of [
      [{ app_user_id: '$RCAnonymousID:abc' }, 'anonymous_credit_purchase'],
      [{ transaction_id: null }, 'invalid_credit_event'],
      [{ transaction_id: '  ' }, 'invalid_credit_event'],
      [{ environment: undefined }, 'invalid_credit_event'],
    ] as const
  ) {
    const { credits, bodies, alerts } = await run([pack(extra)]);
    assert.deepEqual(credits, []);
    assert.deepEqual(bodies, [{ ok: true, ignored: reason }]);
    assert.equal(alerts.length, 1);
  }
});

// ── Refund of a pack ────────────────────────────────────────────────────────

const refund = (extra: RcEvent = {}) =>
  pack({ id: 'evt-refund', type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT', ...extra });

Deno.test('a refund goes with the purchase transaction and leaves Premium alone', async () => {
  const { refunds, bodies, alerts, ana } = await run(
    [refund(), refund(), refund(SANDBOX)],
    { [ANA]: PAID },
  );
  const first = { uid: ANA, transaction: 'GPA.PACK-1', sandbox: false };
  assert.deepEqual(refunds, [first, first, { ...first, sandbox: true }]);
  assert.deepEqual(bodies[0], { ok: true, refund: 'refunded' });
  assert.deepEqual(alerts, []);
  assert.deepEqual(ana, PAID);
});

Deno.test('a refund needs neither the table nor a known user', async () => {
  const gone = await run([refund({ product_id: 'perceva_credits_retired' })], {}, CREDIT_PACKS);
  assert.equal(gone.refunds.length, 1);
  const anonymous = await run([refund({ app_user_id: '$RCAnonymousID:abc' })]);
  assert.deepEqual(anonymous.refunds, [
    { uid: null, transaction: 'GPA.PACK-1', sandbox: false },
  ]);
});

Deno.test('a negative price proves a refund whatever the reason', async () => {
  for (const cancel_reason of ['DEVELOPER_INITIATED', 'UNKNOWN', undefined]) {
    assert.equal((await run([refund({ cancel_reason, price: -0.9 })])).refunds.length, 1);
  }
});

Deno.test('without proof of a refund nothing is taken, only logged', async () => {
  for (
    const event of [
      refund({ cancel_reason: 'UNSUBSCRIBE' }),
      refund({ cancel_reason: 'BILLING_ERROR', price: 0 }),
      refund({ cancel_reason: 'UNKNOWN', price: 4.9 }),
      refund({ cancel_reason: undefined, price: null }),
      refund({ type: 'EXPIRATION' }),
      refund({ type: 'REFUND_REVERSED' }),
      refund({ transaction_id: null }),
      refund({ environment: undefined }),
    ]
  ) {
    const { refunds, credits, alerts } = await run([event]);
    assert.deepEqual([refunds.length, credits.length, alerts.length], [0, 0, 1]);
  }
});

// ── Log and failures ────────────────────────────────────────────────────────

Deno.test('only a result that needs a person is logged; all answer 200', async () => {
  const answer = (result: string): Store => ({
    grantPremium: () => Promise.resolve(),
    revokePremium: () => Promise.resolve(),
    addCredits: () => Promise.resolve(result),
    refundCredits: () => Promise.resolve(result),
  });
  const alerts: string[] = [];
  const send = (event: RcEvent, result: string) =>
    handleEvent(event, answer(result), { packs: PACKS, alert: (m) => alerts.push(m.split(' ')[1]) });

  for (const result of ['credited', 'duplicate', 'already_refunded', 'sandbox_not_allowed', 'no_account']) {
    assert.deepEqual(await send(pack(), result), { ok: true, credits: result });
  }
  for (const result of ['refunded', 'duplicate', 'no_purchase']) {
    assert.deepEqual(await send(refund(), result), { ok: true, refund: result });
  }
  assert.deepEqual(alerts, [
    'credits_already_refunded',
    'credits_sandbox_not_allowed',
    'credits_no_account',
    'refund_no_purchase',
  ]);
});

Deno.test('the log has the event and the product, and nothing about the person', async () => {
  const { alerts } = await run([
    pack({
      product_id: 'perceva_credits_9999',
      original_app_user_id: BIA,
      aliases: ['$RCAnonymousID:abc'],
      country_code: 'BR',
      price: 4.9,
      subscriber_attributes: { $email: { value: 'someone@example.invalid' } },
    }),
  ]);
  assert.deepEqual(alerts, [
    'webhook: unknown_credit_pack ' + JSON.stringify({
      event_id: 'evt-pack',
      type: 'NON_RENEWING_PURCHASE',
      product_id: 'perceva_credits_9999',
      store: 'PLAY_STORE',
      environment: 'PRODUCTION',
    }),
  ]);
});

Deno.test('a failed write throws, so RevenueCat retries', async () => {
  const fail = () => Promise.reject(new Error('db down'));
  const store: Store = {
    grantPremium: fail,
    revokePremium: fail,
    addCredits: fail,
    refundCredits: fail,
  };
  for (const event of [sub('RENEWAL'), sub('EXPIRATION'), transfer(), pack(), refund()]) {
    await assert.rejects(handleEvent(event, store, { packs: PACKS, alert: () => {} }), /db down/);
  }
});
