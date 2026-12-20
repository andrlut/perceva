// ============================================================================
// apple-credential — keep what is needed to revoke Sign in with Apple later.
//
// Right after a native Sign in with Apple, the app posts the single-use
// `authorizationCode` here. This function exchanges it with Apple for a
// refresh token and stores it in public.apple_credential, a table no client
// role can read. `delete-account` uses that token to revoke the person's
// authorization before deleting the account (App Store Review Guideline
// 5.1.1(v), Apple TN3194). Nothing is ever returned to the app but `ok`.
//
// Guards, in order:
//   1. JWT checked server-side with auth.getUser() (same as delete-account
//      and perceva-ai). The uid never comes from the body.
//   2. The account must have an Apple identity; its `sub` comes from the
//      verified user, not from the body.
//   3. `client_id` must be one of our App IDs (APPLE_CLIENT_IDS).
//   4. The id_token Apple returns with the refresh token must carry the SAME
//      `sub` as the account's Apple identity. A code from another Apple ID
//      is refused and nothing is stored.
//
// Repeated sign-ins: every sign-in brings a fresh code, and the newest
// refresh token replaces the stored one (one row per account). The old token
// is NOT revoked: revoking ends the person's authorization of the app.
//
// Privacy: the code, the tokens, the client secret and the Apple `sub` are
// never logged. Logs carry the uid, an outcome word, the HTTP status and
// Apple's error code.
//
// Deploy with --no-verify-jwt, like perceva-ai: the gateway check is tied to
// the legacy signing secret, and the function verifies the JWT itself
// (getUser) before anything else.
// Secrets: APPLE_SIGNIN_TEAM_ID, APPLE_SIGNIN_KEY_ID, APPLE_SIGNIN_PRIVATE_KEY
// (the .p8). Without them the function answers `not_configured` and calls
// nobody.
// ============================================================================

import { createClient } from '@supabase/supabase-js';

import {
  exchangeAuthorizationCode,
  isAppleClientId,
  readAppleConfig,
} from '../_shared/apple.ts';
import { publishableKey, secretKey } from '../_shared/keys.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;

/** Apple's codes are short; this only keeps junk out. */
const MAX_CODE_CHARS = 2048;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function log(uid: string, outcome: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ fn: 'apple-credential', uid, outcome, ...extra }));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  try {
    // ── 1. Who is calling ───────────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return json(401, { error: 'missing_authorization' });
    }
    const userClient = createClient(SUPABASE_URL, publishableKey(), {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) return json(401, { error: 'invalid_token' });

    // ── 2. The body ─────────────────────────────────────────────────────────
    let body: { authorization_code?: unknown; client_id?: unknown };
    try {
      body = await req.json();
    } catch {
      return json(400, { error: 'bad_json' });
    }
    const code = typeof body?.authorization_code === 'string' ? body.authorization_code.trim() : '';
    const clientId = body?.client_id ?? 'perceva.app';
    if (!code || code.length > MAX_CODE_CHARS || !isAppleClientId(clientId)) {
      return json(400, { error: 'bad_request' });
    }

    // ── 3. The account's Apple identity (from the verified user) ────────────
    const appleIdentity = (user.identities ?? []).find((i) => i.provider === 'apple');
    const identitySub = appleIdentity?.identity_data?.sub;
    const appleSub =
      typeof identitySub === 'string' && identitySub ? identitySub : (appleIdentity?.id ?? '');
    if (!appleIdentity || !appleSub) {
      log(user.id, 'not_apple_account');
      return json(409, { error: 'not_apple_account' });
    }

    // ── 4. Secrets ──────────────────────────────────────────────────────────
    const config = readAppleConfig();
    if (!config) {
      log(user.id, 'not_configured');
      return json(503, { error: 'not_configured' });
    }

    // ── 5. Exchange the code with Apple ─────────────────────────────────────
    const exchanged = await exchangeAuthorizationCode(config, clientId, code);
    if (!exchanged.ok) {
      log(user.id, `exchange_${exchanged.reason}`, {
        status: exchanged.status,
        apple_error: exchanged.appleError,
      });
      if (exchanged.reason === 'unreachable') return json(502, { error: 'apple_unreachable' });
      if (exchanged.reason === 'config') return json(503, { error: 'not_configured' });
      return json(422, { error: 'code_rejected' });
    }
    if (exchanged.subject !== appleSub) {
      // A code from another Apple ID (or an unreadable id_token). Drop the
      // token: storing it would let this account revoke someone else.
      log(user.id, 'subject_mismatch');
      return json(403, { error: 'subject_mismatch' });
    }

    // ── 6. Store (newest wins) ──────────────────────────────────────────────
    const admin = createClient(SUPABASE_URL, secretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const row = {
      user_id: user.id,
      apple_sub: appleSub,
      client_id: clientId,
      refresh_token: exchanged.refreshToken,
    };
    // The code is spent by now, so a failed write cannot be repaired by the
    // app calling again: try twice here.
    let storeError: string | null = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { error, status } = await admin
        .from('apple_credential')
        .upsert(row, { onConflict: 'user_id' });
      // Decided on the error object and the HTTP status, never on the error
      // text: a gateway error can come with an empty body or no `message`.
      if (!error && status >= 200 && status < 300) {
        storeError = null;
        break;
      }
      // message only: `error.details` prints the failing row, token included
      const message: unknown = error?.message;
      storeError =
        typeof message === 'string' && message ? message.slice(0, 300) : `http_${status}`;
    }
    if (storeError) {
      log(user.id, 'store_failed', { detail: storeError });
      return json(500, { error: 'store_failed' });
    }

    log(user.id, 'stored');
    return json(200, { ok: true });
  } catch (err) {
    console.error('apple-credential unexpected:', err instanceof Error ? err.message : 'error');
    return json(500, { error: 'internal_error' });
  }
});
