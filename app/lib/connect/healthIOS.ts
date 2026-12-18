import type { ObjectTypeIdentifier } from '@kingstinct/react-native-healthkit';
import { Linking, Platform, TurboModuleRegistry } from 'react-native';

import { translate } from '@/lib/i18n';

import { dayEnd, dayStart, rangeKeys, todayKey } from './dates';
import { CONNECT_HEALTH_ENABLED } from './flags';
import {
  appleWorkoutKind,
  blocksFromSamples,
  dedupeExercises,
  friendlySourceName,
  mainSleepByNight,
  msToMinutes,
  sleepQueryWindow,
  summarizeSleep,
  toIso,
  type SleepBlock,
  type SleepSampleInput,
} from './healthMath';
import type { AccessResult, HealthDay, HealthExercise, HealthProvider, SourceAvailability } from './types';

/**
 * Sleep, workouts and steps on iPhone, through HealthKit (the Saúde app).
 * Read in the foreground only, nothing stored — HealthKit itself is the
 * database (App Store 5.1.3: no health data in anything that reaches iCloud).
 *
 * HealthKit never says what the person denied: a denied read just comes back
 * empty. So requestAccess answers 'unknown', hasAccess can't answer true, and
 * an empty read is "no data" (steps null), never zero.
 *
 * GUARDED like lib/speech.ts. @kingstinct/react-native-healthkit builds its
 * Nitro hybrid objects at import time, which throws where Nitro or the
 * HealthKit objects are not compiled in (Expo Go, a binary older than 1.5.0).
 * So the package is only required after Nitro is found AND every hybrid
 * object it creates on import is registered; otherwise 'notInBuild'.
 */

type HealthKitLib = typeof import('@kingstinct/react-native-healthkit');
type NitroLib = typeof import('react-native-nitro-modules');

/** Every hybrid object the library's modules.ts creates when it is imported. */
const HYBRID_OBJECTS = [
  'CoreModule',
  'MedicationModule',
  'WorkoutsModule',
  'CharacteristicTypeModule',
  'QuantityTypeModule',
  'CategoryTypeModule',
  'CorrelationTypeModule',
  'ElectrocardiogramModule',
  'HeartbeatSeriesModule',
  'StateOfMindModule',
] as const;

const SLEEP = 'HKCategoryTypeIdentifierSleepAnalysis';
const STEPS = 'HKQuantityTypeIdentifierStepCount';
/**
 * Read only, and only these three. Never the workout ROUTE type: asking for
 * it without the workout type throws inside HealthKit.
 */
const READ_TYPES: readonly ObjectTypeIdentifier[] = [SLEEP, 'HKWorkoutTypeIdentifier', STEPS];

let lib: HealthKitLib | null | undefined;

function loadHealthKit(): HealthKitLib | null {
  if (lib !== undefined) return lib;
  lib = null;
  try {
    if (Platform.OS !== 'ios' || TurboModuleRegistry.get('NitroModules') == null) return lib;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NitroModules } = require('react-native-nitro-modules') as NitroLib;
    if (!HYBRID_OBJECTS.every((name) => NitroModules.hasHybridObject(name))) return lib;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    lib = require('@kingstinct/react-native-healthkit') as HealthKitLib;
  } catch {
    lib = null;
  }
  return lib;
}

async function availability(): Promise<SourceAvailability> {
  if (!CONNECT_HEALTH_ENABLED) return 'disabled';
  const hk = loadHealthKit();
  if (!hk) return 'notInBuild';
  try {
    // false on devices without the Health store (older iPads).
    return hk.isHealthDataAvailable() ? 'ready' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

async function client(): Promise<HealthKitLib | null> {
  return (await availability()) === 'ready' ? loadHealthKit() : null;
}

/**
 * Whether the permission sheet was already shown for every type we read.
 * Reading a type that was never asked for can bring the app down (library
 * README), so nothing is read before this says yes. It does NOT tell whether
 * the person allowed anything.
 */
async function sheetAnswered(hk: HealthKitLib): Promise<boolean> {
  const status = await hk.getRequestStatusForAuthorization({ toRead: READ_TYPES });
  return status === hk.AuthorizationRequestStatus.unnecessary;
}

/** Main sleep per night for every night in [from, to], from ONE query of the whole range. */
async function readNights(hk: HealthKitLib, from: string, to: string): Promise<Map<string, SleepBlock>> {
  const { start, end } = sleepQueryWindow(from, to);
  const samples = await hk.queryCategorySamples(SLEEP, {
    limit: 0, // all of them
    ascending: true,
    filter: { date: { startDate: start, endDate: end } },
  });
  const inputs: SleepSampleInput[] = [];
  for (const s of samples) {
    const a = s.startDate.getTime();
    const b = s.endDate.getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) continue;
    const source = s.sourceRevision?.source;
    const productType = s.sourceRevision?.productType;
    inputs.push({
      start: a,
      end: b,
      value: Number(s.value),
      sourceKey: source?.bundleIdentifier ?? 'unknown',
      sourceName: friendlySourceName(source?.bundleIdentifier, { name: source?.name, productType }),
      // Sleep stages come from the Apple Watch; an iPhone only knows bedtime.
      fromWearable: (productType ?? '').startsWith('Watch'),
    });
  }
  return mainSleepByNight(blocksFromSamples(inputs), rangeKeys(from, to));
}

/** Workouts that STARTED on the local day. */
async function readWorkouts(hk: HealthKitLib, date: string): Promise<HealthExercise[]> {
  const proxies = await hk.queryWorkoutSamples({
    limit: 0,
    ascending: true,
    filter: { date: { startDate: dayStart(date), endDate: dayEnd(date), strictStartDate: true } },
  });
  const list: HealthExercise[] = [];
  for (const w of proxies) {
    try {
      // Read only the fields used, straight off the proxy (toJSON would
      // also serialize events, activities and metadata for nothing).
      const s = w.startDate.getTime();
      const e = w.endDate.getTime();
      if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
      // HKWorkout.duration, in SECONDS — the active time, pauses excluded.
      const seconds = w.duration?.quantity;
      const minutes =
        typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
          ? Math.round(seconds / 60)
          : msToMinutes(e - s);
      const source = w.sourceRevision?.source;
      const exercise: HealthExercise = {
        start: toIso(s),
        end: toIso(e),
        minutes,
        kind: appleWorkoutKind(Number(w.workoutActivityType)),
      };
      const sourceName = friendlySourceName(source?.bundleIdentifier, {
        name: source?.name,
        productType: w.sourceRevision?.productType,
      });
      if (sourceName) exercise.sourceName = sourceName;
      list.push(exercise);
    } finally {
      // Each workout is a native proxy holding an HKWorkout; release it now
      // instead of waiting for the garbage collector.
      try {
        w.dispose();
      } catch {
        // already released
      }
    }
  }
  return dedupeExercises(list);
}

/**
 * Steps of the local day from a statistics query, which merges iPhone + Watch
 * without counting a step twice (a sum of samples would). The collection is
 * anchored at local midnight with a 1-day interval, so its buckets ARE local
 * days; the one of `date` is picked. No bucket / no sum = no data → null.
 */
async function readSteps(hk: HealthKitLib, date: string): Promise<number | null> {
  const start = dayStart(date);
  const buckets = await hk.queryStatisticsCollectionForQuantity(STEPS, ['cumulativeSum'], start, { day: 1 }, {
    filter: { date: { startDate: start, endDate: dayEnd(date) } },
    unit: 'count',
  });
  const bucket = buckets.find((b) => b.startDate != null && todayKey(b.startDate) === date);
  const sum = bucket?.sumQuantity?.quantity;
  return typeof sum === 'number' && Number.isFinite(sum) ? Math.round(sum) : null;
}

function emptyDay(date: string): HealthDay {
  return { date, sleep: null, exercises: [], steps: null };
}

export const healthIOS: HealthProvider = {
  get platformName() {
    return translate('conectividades.health.platformIOS', { defaultValue: 'Apple Health' });
  },

  availability,

  // Nothing to install: the Saúde app ships with iOS.
  openInstall: async () => {},

  async requestAccess(): Promise<AccessResult> {
    const hk = await client();
    if (!hk) return 'denied';
    // Resolves once the sheet is dealt with; it never tells what was allowed.
    await hk.requestAuthorization({ toRead: READ_TYPES });
    return 'unknown';
  },

  async hasAccess(): Promise<boolean | null> {
    const hk = await client();
    if (!hk) return false;
    // Never asked = certainly no access (and reading now could crash);
    // asked = unknowable, HealthKit hides denials.
    return (await sheetAnswered(hk)) ? null : false;
  },

  async readDay(date: string): Promise<HealthDay> {
    const hk = await client();
    if (!hk || !(await sheetAnswered(hk))) return emptyDay(date);
    const [nights, exercises, steps] = await Promise.all([
      readNights(hk, date, date),
      readWorkouts(hk, date),
      readSteps(hk, date),
    ]);
    const night = nights.get(date);
    return { date, sleep: night ? summarizeSleep(night) : null, exercises, steps };
  },

  async readSleepRange(from: string, to: string) {
    const keys = rangeKeys(from, to);
    if (keys.length === 0) return [];
    const hk = await client();
    const canRead = hk != null && (await sheetAnswered(hk));
    const nights = hk && canRead ? await readNights(hk, from, to) : new Map<string, SleepBlock>();
    return keys.map((date) => {
      const night = nights.get(date);
      return { date, asleepMinutes: night ? summarizeSleep(night).asleepMinutes : null };
    });
  },

  // An app can't revoke its own HealthKit access; the person does it in the
  // Saúde app. Callers stop reading at once.
  disconnect: async () => {},

  async openSettings(): Promise<void> {
    // x-apple-health:// opens the Saúde app (where the access is managed);
    // it is not a documented scheme, so a refusal falls back to Perceva's
    // page in Settings, which also lists the Health access.
    try {
      await Linking.openURL('x-apple-health://');
    } catch {
      await Linking.openSettings();
    }
  },
};
