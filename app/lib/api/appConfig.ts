import { useQuery, type Query } from '@tanstack/react-query';
import * as Updates from 'expo-updates';
import { Linking, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/**
 * app_config — tiny public-read key/value store for release facts the JS
 * bundle cannot know about itself. An OTA update can never reach a binary
 * with an OLDER runtime, so "there's a newer build in the store" has to come
 * from outside the bundle: this table is that outside.
 *
 * The app reads only the keys its read policy lists (`app_config_public_read`,
 * since migration 20261215000001: android_release and ios_release). Every
 * other row is server-only. A new key the app must read = a migration that
 * rewrites that list, starting from its LAST definition.
 *
 * One row per store, both read the same way:
 *   android_release  {"version": "1.5.0", "package": "perceva.app", "min_os": 26}
 *   ios_release      {"version": "1.5.0", "app_id": "6800913672"}
 *   - version      the newest build LIVE in that store.
 *   - min_os       optional: the oldest system that build installs on (Android
 *                  API level, iOS major version). Phones below it are never
 *                  told to update, nor locked: the store has nothing for them.
 *   - min_version  optional: binaries older than it sit behind the update
 *                  screen (MinVersionGate). Ignored when above `version`.
 *
 * RELEASE RITUAL (via /db-migration; the client never writes):
 *   - when a build goes LIVE in a store, set that store's `version` (and
 *     `min_os` when the build raised the minimum system, as 1.5.0 does on
 *     Android: API 26). There is no `ios_release` row until the first iPhone
 *     release after this code — INSERT it then; an UPDATE would match nothing.
 *   - `min_version` only when an older binary can no longer work (a server
 *     change it cannot survive), and only once the new build reaches EVERYONE
 *     in that store — a staged rollout would lock out people the store has no
 *     update for yet. Removing the key unlocks a phone on its next read: a
 *     locked phone re-reads every minute and on every return to the app.
 *   - MIN_VERSION_GATE_ENABLED below is the OTA kill-switch.
 */

/** OTA kill-switch for the minimum-version lock. False = nobody is locked. */
export const MIN_VERSION_GATE_ENABLED = true;

export interface StoreRelease {
  /** Newest version live in this store. */
  version: string;
  /** Oldest binary still allowed to run; null = no lock. */
  minVersion: string | null;
  /** Oldest system the newest build installs on; null = any. */
  minOs: number | null;
  /** Android package (Play Store). */
  package: string;
  /** App Store numeric id. */
  appId: string;
}

type StorePlatform = 'android' | 'ios';

const DEFAULT_PACKAGE = 'perceva.app';
const DEFAULT_APP_ID = '6800913672';

/** The store this binary came from; null on web (no store, no row). */
export const STORE_PLATFORM: StorePlatform | null =
  Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : null;

/**
 * The store binary's own version (runtimeVersion follows the app version under
 * the appVersion policy). Null wherever the update pipeline is off — Expo Go,
 * dev clients (Perceva Dev) and web — which hides the store card and the lock
 * there: fail-open, never decided by the shape of a dev runtime string.
 */
export const BINARY_VERSION: string | null = Updates.isEnabled
  ? Updates.runtimeVersion || null
  : null;

export const appConfigKeys = {
  all: ['appConfig'] as const,
  storeRelease: (platform: StorePlatform) =>
    ['appConfig', `${platform}_release`] as const,
};

async function fetchStoreRelease(platform: StorePlatform): Promise<StoreRelease | null> {
  const { data, error } = await supabase
    .from('app_config')
    .select('value')
    .eq('key', `${platform}_release`)
    .maybeSingle();
  if (error) throw error;
  const value = (data?.value ?? null) as Record<string, unknown> | null;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  const version = text(value?.version);
  if (!version) return null;
  let minVersion = text(value?.min_version);
  // A row cannot require a version it does not offer: a min above `version`
  // is a typo or a write made before the build went live. Never lock on it.
  if (minVersion != null && isVersionNewer(minVersion, version)) minVersion = null;
  const rawMinOs = value?.min_os;
  const minOs =
    typeof rawMinOs === 'number' ? rawMinOs : parseInt(text(rawMinOs) ?? '', 10);
  return {
    version,
    minVersion,
    minOs: Number.isFinite(minOs) ? minOs : null,
    package: text(value?.package) ?? DEFAULT_PACKAGE,
    appId: text(value?.app_id) ?? DEFAULT_APP_ID,
  };
}

/**
 * Can this phone install the store's newest build? Android compares the API
 * level, iOS the major system version. Unknown or unreadable = yes.
 */
export function deviceCanInstall(release: StoreRelease | null | undefined): boolean {
  const min = release?.minOs ?? null;
  if (min == null) return true;
  const current =
    typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10);
  return !Number.isFinite(current) || current >= min;
}

/** True when this binary must update before it can be used. */
export function lockApplies(release: StoreRelease | null | undefined): boolean {
  return (
    MIN_VERSION_GATE_ENABLED &&
    STORE_PLATFORM != null &&
    release?.minVersion != null &&
    isVersionNewer(release.minVersion, BINARY_VERSION) &&
    deviceCanInstall(release)
  );
}

type ReleaseQuery = Query<StoreRelease | null, Error, StoreRelease | null, readonly string[]>;

/**
 * This store's release row. `enabled` lets the root gate wait for a session:
 * app_config is readable only when signed in. `watchLock` (the gate) makes a
 * LOCKED phone re-read every minute and on every return to the app, so taking
 * min_version back reaches it fast; an unlocked phone keeps the 15-minute pace.
 */
export function useStoreRelease(enabled = true, watchLock = false) {
  return useQuery({
    queryKey: appConfigKeys.storeRelease(STORE_PLATFORM ?? 'android'),
    queryFn: () => fetchStoreRelease(STORE_PLATFORM as StorePlatform),
    enabled: enabled && STORE_PLATFORM != null,
    staleTime: 1000 * 60 * 15,
    refetchInterval: watchLock
      ? (q: ReleaseQuery) => (lockApplies(q.state.data) ? 60_000 : false)
      : false,
    refetchOnWindowFocus: watchLock
      ? (q: ReleaseQuery) => (lockApplies(q.state.data) ? 'always' : true)
      : true,
  });
}

/** Opens this app's page in the store, app first, web as the fallback. */
export function openStorePage(release: StoreRelease | null | undefined): void {
  if (STORE_PLATFORM === 'ios') {
    const id = release?.appId ?? DEFAULT_APP_ID;
    Linking.openURL(`itms-apps://apps.apple.com/app/id${id}`).catch(() => {
      Linking.openURL(`https://apps.apple.com/app/id${id}`).catch(() => {});
    });
    return;
  }
  const pkg = release?.package ?? DEFAULT_PACKAGE;
  Linking.openURL(`market://details?id=${pkg}`).catch(() => {
    Linking.openURL(`https://play.google.com/store/apps/details?id=${pkg}`).catch(() => {});
  });
}

/**
 * True when `latest` is a strictly newer dotted version than `current`.
 * Segment-wise numeric compare ("1.10.0" > "1.9.0"); a missing/unparsable
 * side compares as not-newer — fail closed, never nag (or lock) on bad data.
 */
export function isVersionNewer(latest: string, current: string | null): boolean {
  if (!current) return false;
  const parse = (v: string) => v.trim().split('.').map((s) => parseInt(s, 10));
  const a = parse(latest);
  const b = parse(current);
  if (a.some(Number.isNaN) || b.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
