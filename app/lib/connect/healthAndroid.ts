import { Linking, Platform, TurboModuleRegistry } from 'react-native';
import type { RecordResult } from 'react-native-health-connect';

import { translate } from '@/lib/i18n';

import { dayEnd, dayStart, rangeKeys } from './dates';
import { CONNECT_HEALTH_ENABLED } from './flags';
import {
  blocksFromSessions,
  dedupeExercises,
  friendlySourceName,
  healthConnectExerciseKind,
  isWearableDeviceType,
  mainSleepByNight,
  msToMinutes,
  parseInstant,
  sleepQueryWindow,
  summarizeSleep,
  toIso,
  type SleepBlock,
  type SleepSessionInput,
} from './healthMath';
import type { AccessResult, HealthDay, HealthExercise, HealthProvider, SourceAvailability } from './types';

/**
 * Sleep, exercise and steps on Android, through Health Connect (Samsung
 * Health, Fitbit, Garmin… write there; Android 14+ also counts steps itself).
 * Read in the foreground only, nothing stored: every call asks Health Connect.
 *
 * GUARDED like lib/speech.ts. react-native-health-connect resolves its
 * TurboModule ('HealthConnect') at import time and the Android branch throws
 * through TurboModuleRegistry.getEnforcing where the native code is missing:
 * Expo Go, and every store binary older than the one that added it (they
 * still get this bundle by OTA). So the package is only required after the
 * module is found; without it the source answers 'notInBuild'.
 */

type HealthConnectLib = typeof import('react-native-health-connect');

/** Package of the Health Connect provider (the app on Android 13-, the system module on 14+). */
const HC_PROVIDER = 'com.google.android.apps.healthdata';

/** Read only, and only these three (each one more is another justification in the Play review). */
const READ_TYPES = ['SleepSession', 'ExerciseSession', 'Steps'] as const;

/** Health Connect pages read results (1000 records a page by default); a stop for a runaway token. */
const MAX_PAGES = 20;

/**
 * Exercise counts on the day it STARTED. The read reaches a few hours past
 * midnight so a session that crosses it is found whichever way Health
 * Connect matches interval records to the range (overlap or containment).
 */
const EXERCISE_SPILL_MS = 6 * 3_600_000;

let lib: HealthConnectLib | null | undefined;

function loadHealthConnect(): HealthConnectLib | null {
  if (lib !== undefined) return lib;
  try {
    lib =
      Platform.OS === 'android' && TurboModuleRegistry.get('HealthConnect') != null
        ? // eslint-disable-next-line @typescript-eslint/no-require-imports
          (require('react-native-health-connect') as HealthConnectLib)
        : null;
  } catch {
    lib = null;
  }
  return lib;
}

async function availability(): Promise<SourceAvailability> {
  if (!CONNECT_HEALTH_ENABLED) return 'disabled';
  const hc = loadHealthConnect();
  if (!hc) return 'notInBuild';
  try {
    const status = await hc.getSdkStatus(HC_PROVIDER);
    if (status === hc.SdkAvailabilityStatus.SDK_AVAILABLE) return 'ready';
    // Android 9–13 without the Health Connect app, or with one too old.
    if (status === hc.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'needsInstall';
    // Android 8, no Play services, a work profile…
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

let initialized: Promise<HealthConnectLib> | null = null;

/**
 * The library, ready to call — or null when the source can't be used now.
 * Every Health Connect call needs initialize() first (the native client is
 * created there); a failed init is forgotten so the next call retries (e.g.
 * right after the person installs Health Connect).
 */
async function client(): Promise<HealthConnectLib | null> {
  if ((await availability()) !== 'ready') return null;
  const hc = loadHealthConnect();
  if (!hc) return null;
  if (!initialized) {
    const pending = hc.initialize(HC_PROVIDER).then((ok) => {
      if (!ok) throw new Error('health_connect_init_failed');
      return hc;
    });
    pending.catch(() => {
      if (initialized === pending) initialized = null;
    });
    initialized = pending;
  }
  return initialized;
}

async function grantedReadTypes(hc: HealthConnectLib): Promise<Set<string>> {
  const granted = await hc.getGrantedPermissions();
  return new Set(granted.filter((p) => p.accessType === 'read').map((p) => p.recordType));
}

function between(start: Date, end: Date) {
  return { operator: 'between' as const, startTime: start.toISOString(), endTime: end.toISOString() };
}

async function readAll<T extends 'SleepSession' | 'ExerciseSession'>(
  hc: HealthConnectLib,
  recordType: T,
  start: Date,
  end: Date,
): Promise<RecordResult<T>[]> {
  const out: RecordResult<T>[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await hc.readRecords(recordType, {
      timeRangeFilter: between(start, end),
      ...(pageToken ? { pageToken } : {}),
    });
    out.push(...res.records);
    // The last page comes back with a null token (an empty string on some Android 12/13).
    pageToken = res.pageToken || undefined;
    if (!pageToken) break;
  }
  return out;
}

/** Main sleep per night for every night in [from, to], from ONE read of the whole range. */
async function readNights(hc: HealthConnectLib, from: string, to: string): Promise<Map<string, SleepBlock>> {
  const { start, end } = sleepQueryWindow(from, to);
  const records = await readAll(hc, 'SleepSession', start, end);
  const sessions: SleepSessionInput[] = [];
  for (const r of records) {
    const s = parseInstant(r.startTime);
    const e = parseInstant(r.endTime);
    if (s == null || e == null || e <= s) continue;
    const stages: { start: number; end: number; stage: number }[] = [];
    for (const st of r.stages ?? []) {
      const a = parseInstant(st.startTime);
      const b = parseInstant(st.endTime);
      if (a != null && b != null && b > a) stages.push({ start: a, end: b, stage: Number(st.stage) });
    }
    const origin = r.metadata?.dataOrigin;
    sessions.push({
      start: s,
      end: e,
      stages,
      sourceKey: origin ?? 'unknown',
      sourceName: friendlySourceName(origin),
      fromWearable: isWearableDeviceType(r.metadata?.device?.type),
    });
  }
  return mainSleepByNight(blocksFromSessions(sessions), rangeKeys(from, to));
}

async function readExercises(hc: HealthConnectLib, date: string): Promise<HealthExercise[]> {
  const start = dayStart(date).getTime();
  const end = dayEnd(date).getTime();
  const records = await readAll(hc, 'ExerciseSession', new Date(start), new Date(end + EXERCISE_SPILL_MS));
  const list: HealthExercise[] = [];
  for (const r of records) {
    const s = parseInstant(r.startTime);
    const e = parseInstant(r.endTime);
    if (s == null || e == null || e <= s || s < start || s >= end) continue;
    const exercise: HealthExercise = {
      start: toIso(s),
      end: toIso(e),
      minutes: msToMinutes(e - s),
      kind: healthConnectExerciseKind(Number(r.exerciseType)),
    };
    const title = r.title?.trim();
    if (title) exercise.title = title;
    const sourceName = friendlySourceName(r.metadata?.dataOrigin);
    if (sourceName) exercise.sourceName = sourceName;
    list.push(exercise);
  }
  return dedupeExercises(list);
}

/**
 * Steps of the local day. aggregate, never a sum of records: it removes the
 * overlap between sources by the priority the person set in Health Connect,
 * and Samsung Health writes the day as one long record that a mid-day read
 * would miss. An aggregate over nothing comes back as 0 with no origin —
 * that is "no step data", not zero steps.
 */
async function readSteps(hc: HealthConnectLib, date: string): Promise<number | null> {
  const res = await hc.aggregateRecord({
    recordType: 'Steps',
    timeRangeFilter: between(dayStart(date), dayEnd(date)),
  });
  if (!res.dataOrigins?.length) return null;
  const total = Number(res.COUNT_TOTAL);
  return Number.isFinite(total) ? Math.round(total) : null;
}

function emptyDay(date: string): HealthDay {
  return { date, sleep: null, exercises: [], steps: null };
}

async function openInstall(): Promise<void> {
  try {
    await Linking.openURL(`market://details?id=${HC_PROVIDER}&url=healthconnect%3A%2F%2Fonboarding`);
  } catch {
    await Linking.openURL(`https://play.google.com/store/apps/details?id=${HC_PROVIDER}`);
  }
}

export const healthAndroid: HealthProvider = {
  get platformName() {
    return translate('conectividades.health.platformAndroid', { defaultValue: 'Health Connect' });
  },

  availability,

  openInstall,

  async requestAccess(): Promise<AccessResult> {
    const hc = await client();
    if (!hc) return 'denied';
    // The sheet's own answer is ignored: what counts is what is granted after
    // it (some types may have been granted before). An empty sheet that
    // resolves at once = the person refused twice; only Health Connect's
    // settings can grant from then on (openSettings).
    await hc.requestPermission(READ_TYPES.map((recordType) => ({ accessType: 'read' as const, recordType })));
    const granted = await grantedReadTypes(hc);
    const count = READ_TYPES.filter((t) => granted.has(t)).length;
    if (count === READ_TYPES.length) return 'granted';
    return count === 0 ? 'denied' : 'partial';
  },

  async hasAccess(): Promise<boolean | null> {
    const hc = await client();
    if (!hc) return false;
    const granted = await grantedReadTypes(hc);
    // A partial grant still reads what it can (readDay skips the rest); the
    // card's "faltou algo?" hint points to the missing types.
    return READ_TYPES.some((t) => granted.has(t));
  },

  async readDay(date: string): Promise<HealthDay> {
    const hc = await client();
    if (!hc) return emptyDay(date);
    // A partial grant reads what it can: a type without permission would
    // throw a SecurityException, so it is simply not read.
    const granted = await grantedReadTypes(hc);
    const [night, exercises, steps] = await Promise.all([
      granted.has('SleepSession') ? readNights(hc, date, date).then((m) => m.get(date) ?? null) : null,
      granted.has('ExerciseSession') ? readExercises(hc, date) : [],
      granted.has('Steps') ? readSteps(hc, date) : null,
    ]);
    return { date, sleep: night ? summarizeSleep(night) : null, exercises, steps };
  },

  async readSleepRange(from: string, to: string) {
    const keys = rangeKeys(from, to);
    if (keys.length === 0) return [];
    const hc = await client();
    const canRead = hc != null && (await grantedReadTypes(hc)).has('SleepSession');
    const nights = hc && canRead ? await readNights(hc, from, to) : new Map<string, SleepBlock>();
    return keys.map((date) => {
      const night = nights.get(date);
      return { date, asleepMinutes: night ? summarizeSleep(night).asleepMinutes : null };
    });
  },

  async disconnect(): Promise<void> {
    // Revoking only takes effect when the app process restarts (Health
    // Connect platform rule); until then reads still work. Callers stop
    // reading at once on their own — this is the clean-up for the next launch.
    try {
      const hc = await client();
      await hc?.revokeAllPermissions();
    } catch {
      // nothing to revoke, or Health Connect unreachable: the access stays
      // managed in Health Connect's settings
    }
  },

  async openSettings(): Promise<void> {
    const status = await availability();
    if (status === 'needsInstall') return openInstall();
    const hc = loadHealthConnect();
    // Only with Health Connect present: the native side starts the settings
    // intent without a fallback, and an intent nobody handles would throw.
    if (status === 'ready' && hc) {
      try {
        hc.openHealthConnectSettings();
        return;
      } catch {
        // fall through to the app's own settings page
      }
    }
    await Linking.openSettings();
  },
};
