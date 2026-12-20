/**
 * Native Sign in with Apple → Supabase session (iPhone only).
 *
 * Flow: iOS shows Apple's own sheet and returns an identity token (audience =
 * this app's bundle id), and `supabase.auth.signInWithIdToken` exchanges it
 * for a session in a single POST. No redirect, no deep link. The session
 * lands in AsyncStorage via `persistSession` and AuthGate routes on the
 * resulting SIGNED_IN event, exactly as with Google (lib/auth/google.ts).
 *
 * What is different from Google, and why:
 * - NONCE. Apple tokens carry one. A random raw value is created here; its
 *   SHA-256 (lowercase hex) goes to Apple, the RAW value goes to Supabase,
 *   which hashes it again and compares with the token's `nonce` claim.
 *   Passing it on one side only breaks the sign-in ("Passed nonce and nonce
 *   in id_token should either both exist or not").
 * - NAME. Apple hands the person's name over ONCE, on the first
 *   authorization, and it is not inside the token, so Supabase never sees
 *   it: `handle_new_user` names the profile after the e-mail prefix (a random
 *   string when the person hides the e-mail). The name is kept on the device
 *   BEFORE calling Supabase (a failure after the sheet would lose it for
 *   good) and written to profile.display_name after the session exists, only
 *   over the name the server put there, never over one the person chose.
 * - AUTHORIZATION CODE. Single use, five minutes. It goes to the
 *   `apple-credential` Edge Function, which trades it for a refresh token
 *   kept on the server so `delete-account` can revoke Apple's authorization
 *   (App Store Review Guideline 5.1.1(v)). It is never stored on the device
 *   and never logged.
 *
 * GUARDED like lib/speech.ts and lib/shareImage.ts: both packages are only
 * `require`d after their native modules are found, so Android, the web and a
 * binary without the modules never load them. `expo-crypto` throws at import
 * without its native module; `expo-apple-authentication` asks for a native
 * view on iOS.
 *
 * Deliberately NOT done here:
 * - No Apple on Android or web: that is the web OAuth flow (Services ID, a
 *   secret that expires every six months, an inbound deep link), and the app
 *   handles no inbound auth links (lib/auth/deep-link.ts).
 * - No `auth.updateUser({ data: { full_name } })`: nothing reads it, and it
 *   would copy the name into every access token.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { AuthError, User } from '@supabase/supabase-js';
import type {
  AppleAuthenticationCredential,
  AppleAuthenticationFullName,
} from 'expo-apple-authentication';

import { supabase } from '@/lib/supabase';

/**
 * Kill-switch, shipped by OTA (same pattern as CONNECT_HEALTH_ENABLED in
 * lib/connect/flags.ts). Stays FALSE until the server side is live: the
 * Apple provider in Supabase, the `apple_credential` table, the
 * `apple-credential` function with its secrets, and `delete-account` with
 * the revocation step. With it off the iPhone shows e-mail only and none of
 * the code below runs.
 */
export const APPLE_SIGN_IN_ENABLED: boolean = false;

/** iPhone binary that carries both native modules (1.5.0 onward). */
const nativeModulesPresent: boolean = (() => {
  if (Platform.OS !== 'ios') return false;
  try {
    return (
      requireOptionalNativeModule('ExpoAppleAuthentication') != null &&
      requireOptionalNativeModule('ExpoCrypto') != null
    );
  } catch {
    return false;
  }
})();

/**
 * True only on an iPhone whose binary has the native pieces AND with the
 * kill-switch on. Synchronous, like `isGoogleSignInAvailable`, so screens
 * branch at render. False on Android, on the web and in Expo Go builds
 * without the module.
 */
export const isAppleSignInAvailable: boolean = APPLE_SIGN_IN_ENABLED && nativeModulesPresent;

type AppleLib = typeof import('expo-apple-authentication');
type CryptoLib = typeof import('expo-crypto');

let libs: { apple: AppleLib; crypto: CryptoLib } | null | undefined;

function loadLibs(): { apple: AppleLib; crypto: CryptoLib } | null {
  if (libs !== undefined) return libs;
  if (!isAppleSignInAvailable) return (libs = null);
  try {
    libs = {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      apple: require('expo-apple-authentication') as AppleLib,
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      crypto: require('expo-crypto') as CryptoLib,
    };
  } catch {
    libs = null;
  }
  return libs;
}

/**
 * The `expo-apple-authentication` package, for the one component that draws
 * Apple's native button (components/auth/AppleSignInButton). null wherever
 * `isAppleSignInAvailable` is false.
 */
export function loadAppleAuthentication(): AppleLib | null {
  return loadLibs()?.apple ?? null;
}

/** What the caller may want to know once the session exists. */
export interface AppleSignInSuccessInfo {
  /** The profile name changed after the first profile read: refetch
   *  `characterKeys.me()`. */
  nameUpdated: boolean;
  /** Supabase created the account in this very sign-in (created_at and
   *  last_sign_in_at, both server times, are seconds apart). A hint for
   *  copy only; the server decides what an existing account means. */
  newAccount: boolean;
  /** The account's e-mail is one of Apple's relay addresses (Hide My Email). */
  hiddenEmail: boolean;
}

export type AppleSignInResult =
  /** Session created. AuthGate takes over. */
  | ({ type: 'success' } & AppleSignInSuccessInfo)
  /** The person closed Apple's sheet. Not an error: stay silent. */
  | { type: 'cancelled' }
  /** A sign-in is already in flight (double tap). Ignore silently. */
  | { type: 'in_progress' }
  /** Not an iPhone, native module missing, or the kill-switch is off. */
  | { type: 'unavailable' }
  /** Apple's sheet failed (no Apple Account on the phone, no network, an
   *  unknown native error). `detail` carries the native code for the alert. */
  | { type: 'failed'; detail?: string }
  /** GoTrue rejected the token. Localize via localizeAuthError; the code
   *  `provider_disabled` means the Apple provider is off in Supabase. */
  | { type: 'supabase_error'; error: AuthError };

export interface AppleSignInOptions {
  /**
   * Name for a NEW profile when Apple sent no name and the e-mail is a
   * hidden (relay) address, whose prefix is a random string. Pass a
   * translated neutral word. Without it the profile keeps the prefix.
   */
  fallbackName?: string;
  /**
   * Called when the profile name was settled AFTER `signInWithApple` had
   * already answered: the awaited write gave up (4 s) and the detached
   * second try reached the server. Refetch `characterKeys.me()`. Never
   * called when the answer carried `nameUpdated: true`.
   */
  onNameApplied?: () => void;
}

// ── The name Apple gives once ────────────────────────────────────────────────

/** Same cap as useUpdateDisplayName (lib/api/profile.ts). */
const NAME_MAX = 40;

/** Device note: the name from a first authorization that has not reached the
 *  profile yet. Removed as soon as it does. Holds no token. */
const PENDING_NAME_KEY = 'perceva.appleName.v1';

/** What `handle_new_user` writes when no name comes with the account. */
const SERVER_DEFAULT_NAME = 'Adventurer';

const RELAY_DOMAIN = '@privaterelay.appleid.com';

interface PendingName {
  /** Apple's stable user id (`credential.user`, the identity's `sub`). */
  sub: string;
  name: string;
}

function nameFromApple(fullName: AppleAuthenticationFullName | null): string | null {
  if (!fullName) return null;
  const joined = [fullName.givenName, fullName.familyName]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ');
  const name = joined || (fullName.nickname ?? '').trim();
  if (!name) return null;
  return name.length > NAME_MAX ? name.slice(0, NAME_MAX).trim() : name;
}

async function readPendingName(): Promise<PendingName | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_NAME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingName> | null;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.name !== 'string') return null;
    if (!parsed.sub || !parsed.name) return null;
    return { sub: parsed.sub, name: parsed.name.slice(0, NAME_MAX) };
  } catch {
    return null;
  }
}

/** The conditional UPDATE: it only matches a row that still holds one of the
 *  `replaceable` (server-given) names, so sending it twice is harmless. */
function writeName(userId: string, name: string, replaceable: string[]) {
  return supabase
    .from('profile')
    .update({ display_name: name })
    .eq('id', userId)
    .in('display_name', replaceable)
    .select('id');
}

/**
 * Second and last try of the name write, after the awaited one failed or was
 * cut at 4 s. Detached: no time limit, never awaited by the sign-in, never
 * throws. Without it nothing would try again while the person stays signed
 * in, and a hidden-e-mail account would keep the relay prefix as its name.
 * `onSettled` runs when the server answered without an error, whether or not
 * a row changed here: the request that was cut may have landed, and then
 * the name is already there but the app has not read it.
 */
async function retryNameWrite(
  userId: string,
  name: string,
  replaceable: string[],
  pendingSub: string | null,
  waitFirst: boolean,
  onSettled: (() => void) | undefined,
): Promise<void> {
  try {
    // The first try failed at once (no connection, most likely): give it a moment.
    if (waitFirst) await new Promise((resolve) => setTimeout(resolve, 3000));
    const { error } = await writeName(userId, name, replaceable);
    // On an error the note stays: the next Apple sign-in on this phone tries again.
    if (error) return;
    if (pendingSub) {
      // Only the note of this sign-in: another Apple Account may have left one since.
      const note = await readPendingName();
      if (note && note.sub === pendingSub) {
        await AsyncStorage.removeItem(PENDING_NAME_KEY).catch(() => {});
      }
    }
    onSettled?.();
  } catch {
    // Same as an error: the note stays.
  }
}

/**
 * Write the name to profile.display_name, but ONLY over a value the server
 * put there (the e-mail prefix or 'Adventurer'). One conditional UPDATE, so
 * a name the person already chose is never touched, even in a race.
 * Returns true when a row changed within the awaited try. When that try
 * fails, one detached try follows (retryNameWrite) and reports through
 * `onLateWrite`.
 */
async function applyAppleName(
  user: User,
  appleSub: string,
  fallbackName: string | undefined,
  onLateWrite?: () => void,
): Promise<boolean> {
  const email = user.email ?? '';
  const prefix = email.split('@')[0] ?? '';
  const pending = await readPendingName();
  const fromApple = pending && pending.sub === appleSub ? pending.name : null;

  let name: string;
  let replaceable: string[];
  if (fromApple) {
    name = fromApple;
    replaceable = [prefix, SERVER_DEFAULT_NAME].filter(Boolean);
  } else if (fallbackName && prefix && hasHiddenEmail(user)) {
    name = fallbackName.trim().slice(0, NAME_MAX);
    replaceable = [prefix];
    if (!name) return false;
  } else {
    return false;
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 4000);
  try {
    const { data, error } = await writeName(user.id, name, replaceable).abortSignal(abort.signal);
    if (!error) {
      if (fromApple) await AsyncStorage.removeItem(PENDING_NAME_KEY).catch(() => {});
      return (data?.length ?? 0) > 0;
    }
  } catch {
    // handled below, like an error
  } finally {
    clearTimeout(timer);
  }
  // The sign-in does not wait any longer; the note stays until a write lands.
  void retryNameWrite(
    user.id,
    name,
    replaceable,
    fromApple ? appleSub : null,
    !abort.signal.aborted,
    onLateWrite,
  );
  return false;
}

// ── The authorization code, for revocation at account deletion ───────────────

/** The bundle id of THIS binary (perceva.app, or perceva.app.dev in the Dev
 *  app): Apple binds the code to it. `ExpoApplication` is linked in every
 *  build (a dependency of expo-notifications); it is read through the
 *  optional require because expo-application is not in package.json. */
function bundleId(): string {
  try {
    const id = requireOptionalNativeModule<{ applicationId?: string | null }>('ExpoApplication')
      ?.applicationId;
    return typeof id === 'string' && id ? id : 'perceva.app';
  } catch {
    return 'perceva.app';
  }
}

/**
 * Hand the single-use code to the server. Fire and forget: the sign-in does
 * not wait for it and does not fail with it. One retry, only when the
 * request never reached Apple (no network, or the function's 502). A stored
 * token missing at deletion time is handled by delete-account.
 * Never logs the code.
 */
async function storeAppleCredential(authorizationCode: string): Promise<void> {
  const body = { authorization_code: authorizationCode, client_id: bundleId() };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { error } = await supabase.functions.invoke('apple-credential', { body });
      if (!error) return;
      const status = (error as { context?: { status?: number } }).context?.status;
      const retryable = error.name === 'FunctionsFetchError' || status === 502;
      if (__DEV__) console.warn('[apple] credential not stored:', status ?? error.name);
      if (!retryable) return;
    } catch {
      // treated as "never reached the server": retry once
    }
    if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

// ── Sign in ──────────────────────────────────────────────────────────────────

function isNewAccount(user: User): boolean {
  const created = Date.parse(user.created_at);
  const signedIn = Date.parse(user.last_sign_in_at ?? '');
  return (
    Number.isFinite(created) && Number.isFinite(signedIn) && Math.abs(signedIn - created) < 10_000
  );
}

function hasHiddenEmail(user: User): boolean {
  return (user.email ?? '').toLowerCase().endsWith(RELAY_DOMAIN);
}

function nativeErrorCode(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

let inFlight = false;

/** Run the full native Sign in with Apple → Supabase exchange. */
export async function signInWithApple(options: AppleSignInOptions = {}): Promise<AppleSignInResult> {
  const loaded = loadLibs();
  if (!loaded) return { type: 'unavailable' };
  if (inFlight) return { type: 'in_progress' };
  inFlight = true;
  const { apple, crypto } = loaded;

  try {
    // Raw nonce → Supabase. SHA-256 hex of it → Apple (digestStringAsync
    // defaults to lowercase hex, the form GoTrue compares against).
    const rawNonce = crypto.randomUUID();
    const hashedNonce = await crypto.digestStringAsync(
      crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce,
    );

    let credential: AppleAuthenticationCredential;
    try {
      credential = await apple.signInAsync({
        requestedScopes: [
          apple.AppleAuthenticationScope.FULL_NAME,
          apple.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
    } catch (err) {
      const code = nativeErrorCode(err);
      // The person closed the sheet: a non-event.
      if (code === 'ERR_REQUEST_CANCELED') return { type: 'cancelled' };
      return { type: 'failed', detail: code ?? (err instanceof Error ? err.message : String(err)) };
    }

    // signInAsync already throws when these are missing; this is for the types.
    if (!credential.identityToken) return { type: 'failed', detail: 'null identityToken' };

    // Keep the one-time name BEFORE talking to Supabase.
    const appleName = nameFromApple(credential.fullName);
    if (appleName) {
      const note: PendingName = { sub: credential.user, name: appleName };
      await AsyncStorage.setItem(PENDING_NAME_KEY, JSON.stringify(note)).catch(() => {});
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error) return { type: 'supabase_error', error };
    if (!data.user) return { type: 'failed', detail: 'no user in session' };

    // From here the session exists and AuthGate may already be routing.
    if (credential.authorizationCode) void storeAppleCredential(credential.authorizationCode);
    const nameUpdated = await applyAppleName(
      data.user,
      credential.user,
      options.fallbackName,
      options.onNameApplied,
    );
    return {
      type: 'success',
      nameUpdated,
      newAccount: isNewAccount(data.user),
      hiddenEmail: hasHiddenEmail(data.user),
    };
  } catch (err) {
    return { type: 'failed', detail: err instanceof Error ? err.message : String(err) };
  } finally {
    inFlight = false;
  }
}
