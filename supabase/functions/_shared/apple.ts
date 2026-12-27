// ============================================================================
// Sign in with Apple, server side: the client secret, the code exchange and
// the token revocation. Shared by `apple-credential` (stores the refresh
// token at sign-in) and `delete-account` (revokes it before deleting).
//
// Why this exists: App Store Review Guideline 5.1.1(v) asks apps that offer
// Sign in with Apple to revoke the person's tokens when the account is
// deleted, and Supabase Auth keeps no Apple token (it only verifies the
// identity token). Apple's flow (TN3194): exchange the single-use
// authorization code at /auth/token, keep the refresh token, call
// /auth/revoke with it at deletion.
//
// Only Web APIs are used (fetch, crypto.subtle, btoa/atob), so this file also
// runs under Node 20+ for the tests. `Deno.env` is touched only inside
// readAppleConfig's default argument.
//
// NEVER log: the authorization code, any token, the client secret, the key.
// What may be logged: HTTP status and Apple's `error` code (invalid_grant…).
// ============================================================================

const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
const APPLE_REVOKE_URL = 'https://appleid.apple.com/auth/revoke';
const APPLE_AUDIENCE = 'https://appleid.apple.com';

/** Lifetime of the client secret we mint per call. Apple allows up to six
 *  months; five minutes is all one request needs. */
const CLIENT_SECRET_TTL_SECONDS = 300;

/** How long one call to Apple may take before we give up. */
const APPLE_TIMEOUT_MS = 5000;

/** App IDs (bundle ids) whose authorization codes this project accepts. The
 *  code is bound to the App ID that asked for it, and the same id must be
 *  used again to revoke. */
export const APPLE_CLIENT_IDS = ['perceva.app', 'perceva.app.dev'] as const;
export type AppleClientId = (typeof APPLE_CLIENT_IDS)[number];

export function isAppleClientId(value: unknown): value is AppleClientId {
  return typeof value === 'string' && (APPLE_CLIENT_IDS as readonly string[]).includes(value);
}

export interface AppleConfig {
  /** 10-character Team ID (JWT `iss`). */
  teamId: string;
  /** 10-character Key ID of the Sign in with Apple key (JWT header `kid`). */
  keyId: string;
  /** The .p8 file: PKCS#8 PEM. */
  privateKeyPem: string;
}

type EnvGetter = (name: string) => string | undefined;

/** The three function secrets, or null when any is missing. */
export function readAppleConfig(
  env: EnvGetter = (name) => Deno.env.get(name),
): AppleConfig | null {
  const teamId = (env('APPLE_SIGNIN_TEAM_ID') ?? '').trim();
  const keyId = (env('APPLE_SIGNIN_KEY_ID') ?? '').trim();
  const privateKeyPem = (env('APPLE_SIGNIN_PRIVATE_KEY') ?? '').trim();
  if (!teamId || !keyId || !privateKeyPem) return null;
  return { teamId, keyId, privateKeyPem };
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

/**
 * .p8 → DER bytes (an ArrayBuffer, what importKey takes). Tolerant on
 * purpose, because the secret is pasted by hand: the whole file, only its
 * base64 body, real line breaks or literal "\n" all work.
 */
export function pemToDer(pem: string): ArrayBuffer {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(body);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return buffer;
}

/**
 * The `client_secret` Apple asks for: a JWT signed with ES256 (ECDSA, P-256,
 * SHA-256) by the Sign in with Apple key.
 *   header  { alg: 'ES256', kid: <Key ID> }
 *   claims  { iss: <Team ID>, iat, exp, aud: 'https://appleid.apple.com',
 *             sub: <the App ID used as client_id> }
 * WebCrypto's ECDSA signature is already the raw r||s pair JWS wants.
 */
export async function buildClientSecret(
  config: AppleConfig,
  clientId: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<string> {
  const header = { alg: 'ES256', kid: config.keyId };
  const claims = {
    iss: config.teamId,
    iat: nowSeconds,
    exp: nowSeconds + CLIENT_SECRET_TTL_SECONDS,
    aud: APPLE_AUDIENCE,
    sub: clientId,
  };
  const signingInput = `${base64UrlJson(header)}.${base64UrlJson(claims)}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(config.privateKeyPem),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64Url(new Uint8Array(signature))}`;
}

/** `sub` of a JWT that came straight from Apple over TLS (no signature
 *  check needed for that reason). null when it cannot be read. */
export function subjectOfIdToken(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null;
  const part = idToken.split('.')[1];
  if (!part) return null;
  try {
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = new TextDecoder().decode(
      Uint8Array.from(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4)), (c) =>
        c.charCodeAt(0),
      ),
    );
    const sub = (JSON.parse(json) as { sub?: unknown }).sub;
    return typeof sub === 'string' && sub ? sub : null;
  } catch {
    return null;
  }
}

/** What went wrong, in the three ways the callers treat differently. */
export type AppleFailure =
  /** Apple answered 4xx: the code or token is not good (used, expired, of
   *  another App ID) or the client secret is wrong. Retrying will not help. */
  | 'rejected'
  /** Network error, timeout or 5xx. The code may still be unused. */
  | 'unreachable'
  /** The key in the secrets could not sign (wrong paste, wrong key type). */
  | 'config';

export type AppleExchangeResult =
  | { ok: true; refreshToken: string; subject: string | null }
  | { ok: false; reason: AppleFailure; status: number | null; appleError: string | null };

export type AppleRevokeResult =
  | { ok: true }
  | { ok: false; reason: AppleFailure; status: number | null; appleError: string | null };

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

async function postForm(
  url: string,
  form: Record<string, string>,
  fetchImpl: FetchLike,
): Promise<{ status: number; body: Record<string, unknown> } | null> {
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(APPLE_TIMEOUT_MS),
    });
    let body: Record<string, unknown> = {};
    try {
      const parsed: unknown = await res.json();
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      // /auth/revoke answers 200 with an empty body
    }
    return { status: res.status, body };
  } catch {
    return null;
  }
}

function appleErrorOf(body: Record<string, unknown>): string | null {
  return typeof body.error === 'string' ? body.error.slice(0, 60) : null;
}

/**
 * Exchange the single-use authorization code (valid for five minutes) for a
 * refresh token. No redirect_uri: the native sheet uses none.
 */
export async function exchangeAuthorizationCode(
  config: AppleConfig,
  clientId: AppleClientId,
  authorizationCode: string,
  fetchImpl: FetchLike = fetch,
): Promise<AppleExchangeResult> {
  let clientSecret: string;
  try {
    clientSecret = await buildClientSecret(config, clientId);
  } catch {
    return { ok: false, reason: 'config', status: null, appleError: null };
  }
  const res = await postForm(
    APPLE_TOKEN_URL,
    {
      client_id: clientId,
      client_secret: clientSecret,
      code: authorizationCode,
      grant_type: 'authorization_code',
    },
    fetchImpl,
  );
  if (!res || res.status >= 500) {
    return { ok: false, reason: 'unreachable', status: res?.status ?? null, appleError: null };
  }
  if (res.status !== 200) {
    return { ok: false, reason: 'rejected', status: res.status, appleError: appleErrorOf(res.body) };
  }
  const refreshToken = res.body.refresh_token;
  if (typeof refreshToken !== 'string' || !refreshToken) {
    return { ok: false, reason: 'rejected', status: 200, appleError: 'no_refresh_token' };
  }
  return { ok: true, refreshToken, subject: subjectOfIdToken(res.body.id_token) };
}

/**
 * Revoke a refresh token. Apple answers 200 with an empty body when the
 * token was revoked OR was already invalid, so repeating the call is safe.
 * Revoking ends the person's authorization of the app as a whole: never call
 * this to "replace" a token, only when the account is being deleted.
 */
export async function revokeRefreshToken(
  config: AppleConfig,
  clientId: string,
  refreshToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<AppleRevokeResult> {
  let clientSecret: string;
  try {
    clientSecret = await buildClientSecret(config, clientId);
  } catch {
    return { ok: false, reason: 'config', status: null, appleError: null };
  }
  const res = await postForm(
    APPLE_REVOKE_URL,
    {
      client_id: clientId,
      client_secret: clientSecret,
      token: refreshToken,
      token_type_hint: 'refresh_token',
    },
    fetchImpl,
  );
  if (!res || res.status >= 500) {
    return { ok: false, reason: 'unreachable', status: res?.status ?? null, appleError: null };
  }
  if (res.status !== 200) {
    return { ok: false, reason: 'rejected', status: res.status, appleError: appleErrorOf(res.body) };
  }
  return { ok: true };
}
