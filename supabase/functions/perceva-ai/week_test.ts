// The "one per week" lock (#607) as the handler applies it: a week already
// written and then deleted answers `week_done` before reserving anything,
// and before the model is called. Fakes only, no network and no database:
//   cd supabase/functions/perceva-ai && npx deno test week_test.ts

import { handleWeek, type WeekEnv } from './week.ts';

const START = lastClosedMonday();

/** A Monday whose Sunday has passed, whatever day the test runs. */
function lastClosedMonday(): string {
  const d = new Date(Date.now() - 10 * 86_400_000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function plusDays(key: string, n: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const summary = {
  week: { start: START, end: plusDays(START, 6), today: plusDays(START, 8), tz: 'America/Sao_Paulo', complete: true, avg_weeks: 0 },
  practices: { completions: { this: 3, prev: null, avg4: null }, active_days: { this: 2, prev: null, avg4: null }, by_dimension: [], coins_only: 0 },
  mood: { days_logged: 2 },
};

/** A thenable query builder: every filter returns itself, awaiting yields `data`. */
function query(data: unknown) {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'like', 'in', 'order', 'limit']) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok);
  return q;
}

function env(ledger: { status: string; created_at: string }[]) {
  const calls = { begin: 0, model: 0 };
  const e = {
    db: {
      rpc: () => Promise.resolve({ data: summary, error: null }),
      from: (t: string) => query(t === 'profile' ? [{ subscription_tier: 'premium' }] : []),
    },
    admin: {
      from: () => query(ledger),
      rpc: (name: string) => {
        if (name === 'ai_begin') calls.begin += 1;
        return Promise.resolve({ data: { ok: false, reason: 'budget' }, error: null });
      },
    },
    uid: 'u1',
    anthropic: { messages: { create: () => { calls.model += 1; throw new Error('model called'); } } },
    configured: true,
  } as unknown as WeekEnv;
  return { e, calls };
}

function equal(actual: unknown, expected: unknown, what: string) {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}

Deno.test('deleted observations: week_done, nothing reserved, model not called', async () => {
  const { e, calls } = env([{ status: 'ok', created_at: new Date().toISOString() }]);
  const r = await handleWeek({ week_start: START, locale: 'pt' }, e);
  equal(r.body.ok, false, 'ok');
  equal(r.body.reason, 'week_done', 'reason');
  equal(calls.begin, 0, 'ai_begin calls');
  equal(calls.model, 0, 'model calls');
});

Deno.test('a request still in flight is retryable, not week_done', async () => {
  const { e, calls } = env([{ status: 'pending', created_at: new Date().toISOString() }]);
  const r = await handleWeek({ week_start: START, locale: 'pt' }, e);
  equal(r.body.reason, 'rate_minute', 'reason');
  equal(calls.begin, 0, 'ai_begin calls');
});

Deno.test('a week never written reaches ai_begin', async () => {
  const { e, calls } = env([]);
  const r = await handleWeek({ week_start: START, locale: 'pt' }, e);
  equal(calls.begin, 1, 'ai_begin calls');
  equal(r.body.reason, 'budget', 'reason');
});
