import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { track } from '@/lib/analytics';
import {
  connectConsentKeys,
  hasCurrentConsent,
  useConnectConsents,
  useRevokeConnectConsent,
  type ConnectScope,
} from '@/lib/api/connectConsent';

import { addDays, rangeKeys, todayKey } from './dates';
import { CONNECT_HEALTH_ENABLED, CONNECT_SCREEN_TIME_ENABLED } from './flags';
import { healthProvider } from './health';
import { clearScreenTimeData, screenTimeAndroid } from './screenTimeAndroid';
import { clearScreenTimeIOSSelection, screenTimeIOS } from './screenTimeIOS';
import { useConnectPrefs } from './store';
import type { AppInfo, SourceAvailability } from './types';

/**
 * Conectividades — TanStack Query over the device providers (lib/connect/
 * health.ts, screenTimeAndroid.ts, screenTimeIOS.ts). Only the contract in
 * types.ts is used here, never a native module directly.
 *
 * Memory only: these queries live in the QueryClient, which this app never
 * persists, and nothing read here is written anywhere else (no AsyncStorage,
 * no server, no analytics). Each read takes an `enabled` built from "the
 * module is on AND the source is connected AND the OS access is there", so a
 * disconnected source stops reading on the render that disconnects it.
 *
 * Fresh when the person comes back: the root layout wires TanStack's
 * focusManager to AppState (app/_layout.tsx), and the access checks and the
 * day's reads use `refetchOnWindowFocus: 'always'`, so returning from
 * Settings › Acesso ao uso, the Health Connect sheet or the Saúde app
 * re-checks at once. useRefreshConnectOnFocus covers coming back to the
 * screen from inside the app. `query.refetch()` ignores `enabled`, so manual
 * refreshes go through useConnectRefresh (invalidate respects it).
 */

export type ConnectPlatform = 'android' | 'ios' | 'other';

export const CONNECT_PLATFORM: ConnectPlatform =
  Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'other';

/** Days on the "last 7" strips (today included). */
export const CONNECT_WEEK_DAYS = 7;

export const connectKeys = {
  all: ['connect-device'] as const,
  health: () => [...connectKeys.all, 'health'] as const,
  healthAvailability: () => [...connectKeys.health(), 'availability'] as const,
  healthAccess: () => [...connectKeys.health(), 'access'] as const,
  /** Everything read FROM the source (dropped on disconnect). */
  healthData: () => [...connectKeys.health(), 'data'] as const,
  healthDay: (date: string) => [...connectKeys.healthData(), 'day', date] as const,
  sleepNights: (from: string, to: string) =>
    [...connectKeys.healthData(), 'sleep', from, to] as const,
  screen: () => [...connectKeys.all, 'screen'] as const,
  screenAvailability: () => [...connectKeys.screen(), 'availability'] as const,
  screenAccess: () => [...connectKeys.screen(), 'access'] as const,
  screenData: () => [...connectKeys.screen(), 'data'] as const,
  screenDay: (date: string) => [...connectKeys.screenData(), 'day', date] as const,
  screenTotals: (from: string, to: string) =>
    [...connectKeys.screenData(), 'totals', from, to] as const,
  screenAppWeek: (from: string, to: string) =>
    [...connectKeys.screenData(), 'app-week', from, to] as const,
  launchableApps: () => [...connectKeys.screenData(), 'launchable'] as const,
  iosPicked: () => [...connectKeys.screenData(), 'ios-picked'] as const,
};

// ---------------------------------------------------------------------------
// Sources: availability + consent + local switch + OS access
// ---------------------------------------------------------------------------

export interface SourceState {
  /** null while it loads (or when the check failed: see availabilityFailed). */
  availability: SourceAvailability | null;
  availabilityFailed: boolean;
  /** The consent of the text this build shows is on file. */
  consented: boolean;
  /** Switched on on this device (lib/connect/store.ts). */
  switchedOn: boolean;
  /** Availability, consent and the local switch are all known. */
  loaded: boolean;
  /** Ready on this device + consent + switched on here. */
  connected: boolean;
  /**
   * The OS access, asked live: true / false, `null` where it cannot be
   * known (HealthKit hides denials), `undefined` while unknown or when the
   * source is not connected.
   */
  access: boolean | null | undefined;
  /** Connected and the access is not known to be missing: read now. */
  canRead: boolean;
  /** Connected, but asking the OS about the access failed (show an error, not a spinner). */
  accessFailed: boolean;
  /**
   * The consent receipts could not be read (offline at a cold start). A
   * source switched on here then shows an error, never the "Conectar" pitch.
   */
  consentFailed: boolean;
  /** There is something to revoke: a receipt on file or the switch on here. */
  canDisconnect: boolean;
}

function healthAvailability(): Promise<SourceAvailability> {
  if (!CONNECT_HEALTH_ENABLED) return Promise.resolve('disabled');
  return healthProvider.availability();
}

function screenAvailability(): Promise<SourceAvailability> {
  if (!CONNECT_SCREEN_TIME_ENABLED) return Promise.resolve('disabled');
  if (CONNECT_PLATFORM === 'android') return screenTimeAndroid.availability();
  if (CONNECT_PLATFORM === 'ios') return screenTimeIOS.availability();
  return Promise.resolve('notInBuild');
}

function screenHasAccess(): Promise<boolean> {
  if (CONNECT_PLATFORM === 'android') return screenTimeAndroid.hasAccess();
  if (CONNECT_PLATFORM === 'ios') return screenTimeIOS.hasAccess();
  return Promise.resolve(false);
}

/** Sleep, exercise and steps. `enabled` = the module is on. */
export function useHealthSource(enabled: boolean): SourceState {
  const avail = useQuery({
    queryKey: connectKeys.healthAvailability(),
    queryFn: healthAvailability,
    enabled,
    staleTime: 30_000,
    // Back from the Play Store (Health Connect installed) re-checks at once.
    refetchOnWindowFocus: 'always',
  });
  const consents = useConnectConsents(enabled);
  const { ready: prefsReady, prefs } = useConnectPrefs();

  const consented = hasCurrentConsent(consents.data, 'health');
  const connected = enabled && avail.data === 'ready' && consented && prefs.health;

  const access = useQuery({
    queryKey: connectKeys.healthAccess(),
    queryFn: () => healthProvider.hasAccess(),
    enabled: connected,
    refetchOnWindowFocus: 'always',
  });

  const accessValue = connected && access.isSuccess ? access.data : undefined;
  return {
    availability: avail.data ?? null,
    availabilityFailed: avail.isError,
    consented,
    switchedOn: prefs.health,
    loaded: avail.data != null && (consents.isSuccess || consents.isError) && prefsReady,
    connected,
    access: accessValue,
    canRead: connected && accessValue !== undefined && accessValue !== false,
    accessFailed: connected && access.isError,
    consentFailed: consents.isError,
    canDisconnect: consented || (prefsReady && prefs.health),
  };
}

/** Screen time (Android: UsageStats; iOS: the Screen Time API). */
export function useScreenTimeSource(enabled: boolean): SourceState {
  const avail = useQuery({
    queryKey: connectKeys.screenAvailability(),
    queryFn: screenAvailability,
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: 'always',
  });
  const consents = useConnectConsents(enabled);
  const { ready: prefsReady, prefs } = useConnectPrefs();

  const consented = hasCurrentConsent(consents.data, 'screen_time');
  const connected = enabled && avail.data === 'ready' && consented && prefs.screenTime;

  const access = useQuery({
    queryKey: connectKeys.screenAccess(),
    queryFn: screenHasAccess,
    enabled: connected,
    // Back from Settings › Acesso ao uso re-checks at once.
    refetchOnWindowFocus: 'always',
  });

  const accessValue = connected && access.isSuccess ? access.data : undefined;
  return {
    availability: avail.data ?? null,
    availabilityFailed: avail.isError,
    consented,
    switchedOn: prefs.screenTime,
    loaded: avail.data != null && (consents.isSuccess || consents.isError) && prefsReady,
    connected,
    access: accessValue,
    canRead: connected && accessValue === true,
    accessFailed: connected && access.isError,
    consentFailed: consents.isError,
    canDisconnect: consented || (prefsReady && prefs.screenTime),
  };
}

// ---------------------------------------------------------------------------
// Health reads
// ---------------------------------------------------------------------------

/** One local day of health data (today = "last night" + today's moves). */
export function useHealthDay(date: string, enabled: boolean) {
  return useQuery({
    queryKey: connectKeys.healthDay(date),
    queryFn: () => healthProvider.readDay(date),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: 'always',
  });
}

export interface NightSleep {
  date: string;
  asleepMinutes: number | null;
}

/** The last 7 nights ending on `to`, oldest first, one entry per date. */
export function useSleepNights(to: string, enabled: boolean) {
  const from = addDays(to, -(CONNECT_WEEK_DAYS - 1));
  return useQuery({
    queryKey: connectKeys.sleepNights(from, to),
    queryFn: async (): Promise<NightSleep[]> => {
      const rows = await healthProvider.readSleepRange(from, to);
      const byDate = new Map(rows.map((r) => [r.date, r.asleepMinutes]));
      // Pinned to the range, so a provider that skips empty nights still
      // gives the chart its 7 slots.
      return rangeKeys(from, to).map((date) => ({ date, asleepMinutes: byDate.get(date) ?? null }));
    },
    enabled,
    staleTime: 60_000,
  });
}

// ---------------------------------------------------------------------------
// Screen time reads (Android — iOS numbers never reach JS)
// ---------------------------------------------------------------------------

export function useScreenTimeDay(date: string, enabled: boolean) {
  return useQuery({
    queryKey: connectKeys.screenDay(date),
    queryFn: () => screenTimeAndroid.readDay(date),
    enabled: enabled && CONNECT_PLATFORM === 'android',
    staleTime: 30_000,
    refetchOnWindowFocus: 'always',
  });
}

export interface DayTotal {
  date: string;
  totalMinutes: number | null;
}

export interface ScreenTimeTotals {
  /** The last 7 days ending on `to`, oldest first (the chart). */
  week: DayTotal[];
  /** Mean of the 7 days BEFORE `to` that have data; null when none has. */
  previousAverage: number | null;
}

/** Totals of the 7 days ending on `to`, plus the mean of the 7 before it. */
export function useScreenTimeTotals(to: string, enabled: boolean) {
  const from = addDays(to, -CONNECT_WEEK_DAYS);
  return useQuery({
    queryKey: connectKeys.screenTotals(from, to),
    queryFn: async (): Promise<ScreenTimeTotals> => {
      const rows = await screenTimeAndroid.readRange(from, to);
      const byDate = new Map(rows.map((r) => [r.date, r.totalMinutes]));
      const all = rangeKeys(from, to).map((date) => ({
        date,
        totalMinutes: byDate.get(date) ?? null,
      }));
      const before = all.slice(0, -1).map((d) => d.totalMinutes).filter((m): m is number => m != null);
      return {
        week: all.slice(-CONNECT_WEEK_DAYS),
        previousAverage:
          before.length > 0 ? Math.round(before.reduce((a, b) => a + b, 0) / before.length) : null,
      };
    },
    enabled: enabled && CONNECT_PLATFORM === 'android',
    staleTime: 60_000,
  });
}

/** Apps with a launcher icon (the picker's list and the labels of the card). */
export function useLaunchableApps(enabled: boolean) {
  return useQuery({
    queryKey: connectKeys.launchableApps(),
    queryFn: async (): Promise<AppInfo[]> => screenTimeAndroid.listLaunchableApps(),
    enabled: enabled && CONNECT_PLATFORM === 'android',
    staleTime: 5 * 60_000,
  });
}

/** Minutes per package over the 7 days ending on `to` (the picker's order). */
export function useAppUsageWeek(to: string, enabled: boolean) {
  const from = addDays(to, -(CONNECT_WEEK_DAYS - 1));
  return useQuery({
    queryKey: connectKeys.screenAppWeek(from, to),
    queryFn: async (): Promise<Record<string, number>> => {
      const days = await Promise.all(rangeKeys(from, to).map((d) => screenTimeAndroid.readDay(d)));
      const out: Record<string, number> = {};
      for (const day of days) {
        for (const app of day.apps) out[app.packageName] = (out[app.packageName] ?? 0) + app.minutes;
      }
      return out;
    },
    enabled: enabled && CONNECT_PLATFORM === 'android',
    staleTime: 5 * 60_000,
  });
}

/** iOS: how many apps/categories are picked in Apple's picker. */
export function useIOSPickedCount(enabled: boolean) {
  return useQuery({
    queryKey: connectKeys.iosPicked(),
    queryFn: () => screenTimeIOS.pickedCount(),
    enabled: enabled && CONNECT_PLATFORM === 'ios',
  });
}

// ---------------------------------------------------------------------------
// Refresh, disconnect, analytics
// ---------------------------------------------------------------------------

/**
 * Pull-to-refresh of everything the module reads. Invalidate, not refetch:
 * it only touches the queries whose `enabled` holds, so a disconnected
 * source is never asked.
 */
export function useConnectRefresh(): () => Promise<unknown> {
  const qc = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectKeys.all }),
        qc.invalidateQueries({ queryKey: connectConsentKeys.all }),
      ]),
    [qc],
  );
}

/**
 * Re-check when the screen is focused again (back from the consent screen,
 * the app picker, or a system sheet that did not background the app). The
 * first focus is the mount itself, which already fetches.
 */
export function useRefreshConnectOnFocus(): void {
  const refresh = useConnectRefresh();
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return;
      }
      void refresh();
    }, [refresh]),
  );
}

/**
 * The only analytics of the module: that a source was switched on or off,
 * and on which platform. NEVER a value read from a source, a minute, a step
 * or a package name.
 */
export function trackConnect(kind: 'on' | 'off', source: ConnectScope): void {
  track(kind === 'on' ? 'connect_on' : 'connect_off', { source, platform: CONNECT_PLATFORM });
}

/**
 * Disconnect a source: stop reading AT ONCE (local switch off + the data
 * dropped from memory), then revoke what the OS lets us revoke and record
 * the revocation on the consent receipt. `disconnect` resolves with whether
 * the receipt was updated — the source is off locally either way — and
 * `retryRevoke` records it again when that failed (no network).
 */
export function useDisconnectSource(): {
  disconnect: (scope: ConnectScope) => Promise<{ revoked: boolean }>;
  retryRevoke: (scope: ConnectScope) => Promise<boolean>;
} {
  const qc = useQueryClient();
  const revoke = useRevokeConnectConsent();
  const { update } = useConnectPrefs();
  const revokeAsync = revoke.mutateAsync;

  const retryRevoke = useCallback(
    async (scope: ConnectScope) => {
      try {
        await revokeAsync(scope);
        return true;
      } catch {
        return false;
      }
    },
    [revokeAsync],
  );

  const disconnect = useCallback(
    async (scope: ConnectScope) => {
      await update(scope === 'health' ? { health: false } : { screenTime: false });
      const dataKey = scope === 'health' ? connectKeys.healthData() : connectKeys.screenData();
      const accessKey = scope === 'health' ? connectKeys.healthAccess() : connectKeys.screenAccess();
      qc.removeQueries({ queryKey: dataKey });
      qc.removeQueries({ queryKey: accessKey });
      trackConnect('off', scope);

      if (scope === 'health') {
        try {
          // Android revokes Health Connect (effective on the next process
          // start); iOS is a no-op. Reading already stopped above.
          await healthProvider.disconnect();
        } catch {
          // nothing more the app can do; the switch above already holds
        }
      } else {
        // Forget what stayed on the phone: the Android cache of finished days
        // and names, or the apps picked in Apple's picker.
        if (CONNECT_PLATFORM === 'android') await clearScreenTimeData();
        else if (CONNECT_PLATFORM === 'ios') await clearScreenTimeIOSSelection();
      }

      return { revoked: await retryRevoke(scope) };
    },
    [qc, update, retryRevoke],
  );

  return { disconnect, retryRevoke };
}

/**
 * Today's local key. State, not a bare todayKey() at render: the React
 * Compiler may cache a call without reactive inputs, and the day has to move
 * on when the app comes back after midnight.
 */
export function useTodayKey(): string {
  const [key, setKey] = useState(todayKey);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setKey(todayKey());
    });
    return () => sub.remove();
  }, []);
  return key;
}
