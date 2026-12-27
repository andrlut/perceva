// ============================================================================
// revenuecat-webhook — RevenueCat → profile.subscription_tier bridge.
//
// RevenueCat POSTs subscription lifecycle events here (configured in its
// dashboard under Project → Integrations → Webhooks). This function is the
// ONLY writer of subscription_tier for paid subscriptions; the app keeps
// reading profile.subscription_tier exactly as before (P1 architecture
// unchanged — RevenueCat just becomes who maintains the flag).
//
// Only HTTP and auth live here. What each event does, and who may overwrite
// whom: logic.ts. The writes: store.ts. The read from RevenueCat's API, and
// its optional secrets: revenuecat-api.ts.
//
// Identity: the app calls Purchases.logIn(auth.uid) after login, so
// app_user_id is the Supabase user UUID. Anonymous RC ids
// ($RCAnonymousID:...) can still appear (purchase before login); those are
// acknowledged and skipped — RC re-sends entitlements under the real id on
// the logIn alias event.
//
// Security notes:
//   - Deploy with --no-verify-jwt (RevenueCat cannot send a Supabase JWT).
//     Auth is a shared secret instead: the dashboard's "Authorization header
//     value" must exactly match the RC_WEBHOOK_SECRET function secret.
//   - The trigger lock_subscription_tier only blocks 'authenticated'/'anon'
//     roles; this function's service_role writes pass through by design.
// ============================================================================

import { createClient } from '@supabase/supabase-js';

import { secretKey } from '../_shared/keys.ts';
import { handleEvent, type RcEvent } from './logic.ts';
import { premiumCheckFromEnv } from './revenuecat-api.ts';
import { supabaseStore } from './store.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SECRET_KEY = secretKey();
const RC_WEBHOOK_SECRET = Deno.env.get('RC_WEBHOOK_SECRET')!;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  // ── Shared-secret auth (exact match with the dashboard-configured value) ──
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!RC_WEBHOOK_SECRET || authHeader !== RC_WEBHOOK_SECRET) {
    return json({ error: 'unauthorized' }, 401);
  }

  let event: RcEvent;
  try {
    const body = await req.json();
    event = body?.event ?? {};
  } catch {
    return json({ error: 'bad_json' }, 400);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    // Per request, so a new RevenueCat API secret counts at once.
    const premium = premiumCheckFromEnv();
    return json(await handleEvent(event, supabaseStore(admin), { premium }), 200);
  } catch (err) {
    // Non-200 → RevenueCat retries with backoff, which is what we want for
    // transient DB errors.
    console.error('webhook error:', err);
    return json({ error: 'internal_error' }, 500);
  }
});
