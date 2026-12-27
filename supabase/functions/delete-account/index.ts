// ============================================================================
// delete-account — permanently delete the *requester's own* account.
//
// Apple 5.1.1(v) + Google Play data-deletion policy require an in-app,
// self-service account deletion. This function:
//   1. Authenticates the caller from their JWT (never trusts a body-supplied
//      uid — the uid is extracted from the verified token only).
//   2. Sign in with Apple accounts: revokes the person's Apple authorization
//      with the refresh token `apple-credential` stored at sign-in (Apple
//      TN3194). Best effort: Apple being down, a missing token or missing
//      secrets never stop the deletion. It runs BEFORE the delete because
//      the stored token goes away with the cascade.
//   3. Uses a secret-key (admin) client to delete the auth user, which
//      CASCADES the entire personal data tree (profile → character → tasks/
//      rewards/skills/quests/psych/learning/etc.). See
//      docs/publish/delete-account.md (CASCADE AUDIT): zero orphan tables.
//
// Response: { ok: true, apple } where `apple` is
//   'none'            the account has no Apple identity and no stored token
//   'revoked'         Apple confirmed the revocation
//   'no_token'        Apple account, but no token was ever stored
//   'failed'          Apple refused or could not be reached (after 2 tries)
//   'not_configured'  the APPLE_SIGNIN_* secrets are missing
// For the last three the app tells the person how to remove Perceva from
// their Apple Account by hand (Apple's manual path).
//
// Security notes:
//   - The secret key (SUPABASE_SECRET_KEYS, see ../_shared/keys.ts) lives only
//     in this server-side function's environment, never in the client.
//   - We verify the token with the publishable key + the caller's Authorization
//     header (getUser validates the JWT signature and expiry server-side).
//   - CORS is permissive on the response but auth is enforced: no valid JWT,
//     no deletion.
// ============================================================================

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import { readAppleConfig, revokeRefreshToken } from '../_shared/apple.ts';
import { publishableKey, secretKey } from '../_shared/keys.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_PUBLISHABLE_KEY = publishableKey();
const SUPABASE_SECRET_KEY = secretKey();

// Permissive CORS — the app calls this from a native fetch context.
// Auth is enforced via the JWT, not via origin, so `*` is acceptable here.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type AppleOutcome = 'none' | 'revoked' | 'no_token' | 'failed' | 'not_configured';

/**
 * Revoke the person's Sign in with Apple authorization. Never throws and
 * never blocks the deletion. Logs an outcome word, the HTTP status and
 * Apple's error code; never the token.
 */
async function revokeAppleAccess(
  admin: SupabaseClient,
  uid: string,
  hasAppleIdentity: boolean,
): Promise<AppleOutcome> {
  try {
    const { data: row, error } = await admin
      .from('apple_credential')
      .select('client_id, refresh_token')
      .eq('user_id', uid)
      .maybeSingle();
    if (error) {
      // Also the path when the table is not there yet (function deployed
      // before the migration).
      console.error('apple revoke: read failed (non-fatal):', error.message);
      return hasAppleIdentity ? 'failed' : 'none';
    }
    if (!row) return hasAppleIdentity ? 'no_token' : 'none';

    const config = readAppleConfig();
    if (!config) {
      console.error('apple revoke: APPLE_SIGNIN_* secrets missing (non-fatal)');
      return 'not_configured';
    }

    for (let attempt = 1; attempt <= 2; attempt++) {
      const result = await revokeRefreshToken(
        config,
        row.client_id as string,
        row.refresh_token as string,
      );
      if (result.ok) {
        console.log(`apple revoke: revoked (attempt ${attempt})`);
        return 'revoked';
      }
      console.error(
        `apple revoke: ${result.reason} (attempt ${attempt}, status ${result.status ?? '-'}, ` +
          `apple_error ${result.appleError ?? '-'})`,
      );
      if (result.reason !== 'unreachable') return 'failed';
    }
    return 'failed';
  } catch (err) {
    console.error('apple revoke: unexpected (non-fatal):', err instanceof Error ? err.message : 'error');
    return 'failed';
  }
}

Deno.serve(async (req) => {
  // ── CORS preflight ────────────────────────────────────────────────────────
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Only POST mutates. Reject anything else early.
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  try {
    // ── 1. Extract + verify the caller's JWT ─────────────────────────────────
    // The Authorization header carries the user's access token. We create a
    // client bound to that header and ask Supabase Auth who it belongs to.
    // getUser() validates the signature/expiry, so a forged or stale token
    // yields no user and we bail. The uid comes ONLY from this verified token.
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return json({ error: 'missing_authorization' }, 401);
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return json({ error: 'invalid_token' }, 401);
    }

    const uid = user.id; // trusted: derived from the verified JWT only

    // ── 2. Service-role client for the privileged delete ─────────────────────
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // ── 2·0. Sign in with Apple: revoke before the cascade takes the token ───
    const hasAppleIdentity = (user.identities ?? []).some((i) => i.provider === 'apple');
    const apple = await revokeAppleAccess(adminClient, uid, hasAppleIdentity);

    // ── 2a. (Optional, defensive) explicit personal-tree delete ──────────────
    // Deleting the auth user (2b) already CASCADES the whole personal tree via
    // profile → character → * (see the cascade audit — zero orphans today).
    // This explicit profile delete is NOT strictly required. It's kept as a
    // cheap, idempotent belt-and-suspenders: it removes the personal tree
    // first, so if a future table is ever added with a broken/missing cascade,
    // deletion still degrades safely instead of silently orphaning PII. If it
    // errors we do NOT abort — the authoritative deleteUser below is what
    // matters.
    const { error: profileError } = await adminClient
      .from('profile')
      .delete()
      .eq('id', uid);
    if (profileError) {
      // Log only; the cascade from deleteUser is the source of truth.
      console.error('profile pre-delete (non-fatal):', profileError.message);
    }

    // ── 2b. Authoritative delete: remove the auth user ───────────────────────
    // This is the operation that guarantees the account is gone and cascades
    // profile/character/all personal rows. shouldSoftDelete=false → hard delete.
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(
      uid,
      false,
    );

    if (deleteError) {
      console.error('deleteUser failed:', deleteError.message);
      return json({ error: 'delete_failed', detail: deleteError.message }, 500);
    }

    // ── 3. Success ───────────────────────────────────────────────────────────
    return json({ ok: true, apple }, 200);
  } catch (err) {
    console.error('unexpected error:', err);
    return json({ error: 'internal_error' }, 500);
  }
});
