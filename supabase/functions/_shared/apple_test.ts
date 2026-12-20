// Run from a function folder that has a deno.json (from this one Deno falls back to the
// repository's package.json):  cd ../apple-credential && npx -y deno@2.9.6 test --no-lock ../_shared/apple_test.ts
// Also runs without Deno:  node --test apple_test.ts   (Node 24)
//
// No network and no real key: a throwaway P-256 key is generated here, the
// client secret is verified with its public half, and Apple is a fake fetch.

import assert from 'node:assert/strict';

import {
  type AppleConfig,
  buildClientSecret,
  exchangeAuthorizationCode,
  isAppleClientId,
  pemToDer,
  readAppleConfig,
  revokeRefreshToken,
  subjectOfIdToken,
} from './apple.ts';

type TestFn = (name: string, fn: () => void | Promise<void>) => void;
const deno = (globalThis as { Deno?: { test: TestFn } }).Deno;
const test: TestFn = deno ? deno.test : (await import('node:test')).test;

function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

// No return type on purpose: the inferred one is backed by a plain
// ArrayBuffer, which is what crypto.subtle.verify accepts.
function fromB64Url(text: string) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function throwawayKey(): Promise<{ pem: string; publicKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const lines = b64(der).match(/.{1,64}/g) ?? [];
  return {
    pem: `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----\n`,
    publicKey: pair.publicKey,
  };
}

function fakeIdToken(sub: string): string {
  const enc = (v: unknown) =>
    b64(new TextEncoder().encode(JSON.stringify(v)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${enc({ alg: 'none' })}.${enc({ sub, iss: 'https://appleid.apple.com' })}.x`;
}

function fakeFetch(status: number, body: unknown, seen: { url?: string; form?: URLSearchParams }) {
  return (url: string, init: RequestInit): Promise<Response> => {
    seen.url = url;
    seen.form = new URLSearchParams(String(init.body));
    return Promise.resolve(
      new Response(body === null ? '' : JSON.stringify(body), { status }),
    );
  };
}

test('client secret: ES256, Apple claims, five minutes, verifies with the public key', async () => {
  const { pem, publicKey } = await throwawayKey();
  const cfg: AppleConfig = { teamId: 'TEAM123456', keyId: 'KEY1234567', privateKeyPem: pem };
  const jwt = await buildClientSecret(cfg, 'perceva.app', 1_800_000_000);
  const [h, p, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(new TextDecoder().decode(fromB64Url(h))), {
    alg: 'ES256',
    kid: 'KEY1234567',
  });
  assert.deepEqual(JSON.parse(new TextDecoder().decode(fromB64Url(p))), {
    iss: 'TEAM123456',
    iat: 1_800_000_000,
    exp: 1_800_000_300,
    aud: 'https://appleid.apple.com',
    sub: 'perceva.app',
  });
  const signature = fromB64Url(s);
  assert.equal(signature.length, 64); // raw r||s, what JWS ES256 expects
  assert.equal(
    await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      signature,
      new TextEncoder().encode(`${h}.${p}`),
    ),
    true,
  );
});

test('the key is accepted as pasted: whole file, body only, literal \\n', async () => {
  const { pem } = await throwawayKey();
  const whole = new Uint8Array(pemToDer(pem));
  const bodyOnly = new Uint8Array(pemToDer(pem.replace(/-----[A-Z ]+-----/g, '')));
  const escaped = new Uint8Array(pemToDer(pem.replace(/\n/g, '\\n')));
  assert.ok(whole.length > 100);
  assert.deepEqual(bodyOnly, whole);
  assert.deepEqual(escaped, whole);
});

test('config: null unless the three secrets exist', () => {
  const env = (vars: Record<string, string>) => (name: string) => vars[name];
  assert.equal(readAppleConfig(env({})), null);
  assert.equal(
    readAppleConfig(env({ APPLE_SIGNIN_TEAM_ID: 'T', APPLE_SIGNIN_KEY_ID: 'K' })),
    null,
  );
  assert.deepEqual(
    readAppleConfig(
      env({ APPLE_SIGNIN_TEAM_ID: ' T ', APPLE_SIGNIN_KEY_ID: 'K', APPLE_SIGNIN_PRIVATE_KEY: 'P' }),
    ),
    { teamId: 'T', keyId: 'K', privateKeyPem: 'P' },
  );
});

test('only our App IDs are accepted', () => {
  assert.equal(isAppleClientId('perceva.app'), true);
  assert.equal(isAppleClientId('perceva.app.dev'), true);
  assert.equal(isAppleClientId('other.app'), false);
  assert.equal(isAppleClientId(undefined), false);
});

test('exchange: sends the form Apple documents and returns the refresh token and subject', async () => {
  const { pem } = await throwawayKey();
  const cfg: AppleConfig = { teamId: 'TEAM123456', keyId: 'KEY1234567', privateKeyPem: pem };
  const seen: { url?: string; form?: URLSearchParams } = {};
  const result = await exchangeAuthorizationCode(
    cfg,
    'perceva.app',
    'the-code',
    fakeFetch(200, { refresh_token: 'r-token', id_token: fakeIdToken('001.abc') }, seen),
  );
  assert.deepEqual(result, { ok: true, refreshToken: 'r-token', subject: '001.abc' });
  assert.equal(seen.url, 'https://appleid.apple.com/auth/token');
  assert.equal(seen.form?.get('client_id'), 'perceva.app');
  assert.equal(seen.form?.get('code'), 'the-code');
  assert.equal(seen.form?.get('grant_type'), 'authorization_code');
  assert.equal(seen.form?.has('redirect_uri'), false);
  assert.equal(seen.form?.get('client_secret')?.split('.').length, 3);
});

test('exchange: 400 is rejected (with Apple error code), 5xx and network are unreachable', async () => {
  const { pem } = await throwawayKey();
  const cfg: AppleConfig = { teamId: 'T', keyId: 'K', privateKeyPem: pem };
  assert.deepEqual(
    await exchangeAuthorizationCode(cfg, 'perceva.app', 'c', fakeFetch(400, { error: 'invalid_grant' }, {})),
    { ok: false, reason: 'rejected', status: 400, appleError: 'invalid_grant' },
  );
  assert.deepEqual(
    await exchangeAuthorizationCode(cfg, 'perceva.app', 'c', fakeFetch(503, null, {})),
    { ok: false, reason: 'unreachable', status: 503, appleError: null },
  );
  assert.deepEqual(
    await exchangeAuthorizationCode(cfg, 'perceva.app', 'c', () => Promise.reject(new Error('offline'))),
    { ok: false, reason: 'unreachable', status: null, appleError: null },
  );
  assert.deepEqual(
    await exchangeAuthorizationCode(cfg, 'perceva.app', 'c', fakeFetch(200, { access_token: 'a' }, {})),
    { ok: false, reason: 'rejected', status: 200, appleError: 'no_refresh_token' },
  );
});

test('a key that cannot sign is a config failure, and Apple is never called', async () => {
  const cfg: AppleConfig = { teamId: 'T', keyId: 'K', privateKeyPem: 'bm90IGEga2V5' };
  let called = false;
  const spy = () => {
    called = true;
    return Promise.resolve(new Response('', { status: 200 }));
  };
  assert.deepEqual(await exchangeAuthorizationCode(cfg, 'perceva.app', 'c', spy), {
    ok: false,
    reason: 'config',
    status: null,
    appleError: null,
  });
  assert.deepEqual(await revokeRefreshToken(cfg, 'perceva.app', 't', spy), {
    ok: false,
    reason: 'config',
    status: null,
    appleError: null,
  });
  assert.equal(called, false);
});

test('revoke: 200 with an empty body is success; the form carries the refresh token hint', async () => {
  const { pem } = await throwawayKey();
  const cfg: AppleConfig = { teamId: 'T', keyId: 'K', privateKeyPem: pem };
  const seen: { url?: string; form?: URLSearchParams } = {};
  assert.deepEqual(await revokeRefreshToken(cfg, 'perceva.app', 'r-token', fakeFetch(200, null, seen)), {
    ok: true,
  });
  assert.equal(seen.url, 'https://appleid.apple.com/auth/revoke');
  assert.equal(seen.form?.get('token'), 'r-token');
  assert.equal(seen.form?.get('token_type_hint'), 'refresh_token');
  assert.deepEqual(
    await revokeRefreshToken(cfg, 'perceva.app', 'r', fakeFetch(400, { error: 'invalid_client' }, {})),
    { ok: false, reason: 'rejected', status: 400, appleError: 'invalid_client' },
  );
});

test('subject of an id token; garbage is null', () => {
  assert.equal(subjectOfIdToken(fakeIdToken('001.xyz')), '001.xyz');
  assert.equal(subjectOfIdToken('nope'), null);
  assert.equal(subjectOfIdToken(undefined), null);
});
