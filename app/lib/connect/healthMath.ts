import { addDays, dayStart, todayKey } from './dates';
import type { ExerciseKind, HealthExercise, HealthSleep, SleepStages } from './types';

/**
 * Pure helpers of the health source, shared by Health Connect (Android) and
 * HealthKit (iOS). No native call, no storage: the providers read, these
 * shape. Timestamps are epoch milliseconds; days are local 'YYYY-MM-DD' keys.
 */

// ---------------------------------------------------------------------------
// Time and intervals
// ---------------------------------------------------------------------------

export interface Interval {
  start: number;
  end: number;
}

/**
 * Parses an ISO instant into epoch ms, or null. Health Connect serializes a
 * java.time.Instant, which may carry up to nine fractional digits, while
 * Hermes' Date.parse only promises three, so the extra digits are dropped
 * before parsing instead of turning the whole record into NaN.
 */
export function parseInstant(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value.replace(/(\.\d{3})\d+/, '$1'));
  return Number.isFinite(ms) ? ms : null;
}

export function toIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function msToMinutes(ms: number): number {
  return Math.max(0, Math.round(ms / 60_000));
}

/** Local wall-clock `hour`:00 of the day `key` (DST-safe: built from calendar fields). */
export function localTime(key: string, hour: number): Date {
  const d = dayStart(key);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** Union of intervals: sorted, overlapping or touching ones fused, empty ones dropped. */
export function mergeIntervals(xs: readonly Interval[]): Interval[] {
  const sorted = xs
    .filter((x) => x.end > x.start)
    .map((x) => ({ start: x.start, end: x.end }))
    .sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else out.push(iv);
  }
  return out;
}

/** Total length of the union of `xs`, so overlaps are never counted twice. */
export function totalMs(xs: readonly Interval[]): number {
  return mergeIntervals(xs).reduce((sum, iv) => sum + (iv.end - iv.start), 0);
}

/** The parts of `from` not covered by `minus`. */
export function subtractIntervals(from: readonly Interval[], minus: readonly Interval[]): Interval[] {
  const cuts = mergeIntervals(minus);
  const out: Interval[] = [];
  for (const iv of mergeIntervals(from)) {
    let cursor = iv.start;
    for (const cut of cuts) {
      if (cut.end <= cursor) continue;
      if (cut.start >= iv.end) break;
      if (cut.start > cursor) out.push({ start: cursor, end: cut.start });
      cursor = Math.max(cursor, cut.end);
      if (cursor >= iv.end) break;
    }
    if (cursor < iv.end) out.push({ start: cursor, end: iv.end });
  }
  return out;
}

/** `xs` cut to [start, end). */
export function clipIntervals(xs: readonly Interval[], start: number, end: number): Interval[] {
  const out: Interval[] = [];
  for (const x of xs) {
    const a = Math.max(x.start, start);
    const b = Math.min(x.end, end);
    if (b > a) out.push({ start: a, end: b });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Which night a sleep belongs to
// ---------------------------------------------------------------------------

/**
 * A sleep belongs to the night of the local day it ENDS on, when it ends
 * between 00:00 and 18:00 — "last night" is the sleep you woke up from today.
 * Sleep that ends in the evening (18:00–24:00) is a nap or a late-day rest
 * and belongs to no night.
 */
export const NIGHT_END_CUTOFF_HOUR = 18;
/** Reads start at noon of the day before: no real night starts earlier than that. */
export const NIGHT_QUERY_START_HOUR = 12;

/** The window that holds every night ending on a day in [from, to]: one query for the whole range. */
export function sleepQueryWindow(from: string, to: string): { start: Date; end: Date } {
  return {
    start: localTime(addDays(from, -1), NIGHT_QUERY_START_HOUR),
    end: localTime(to, NIGHT_END_CUTOFF_HOUR),
  };
}

/** The night (local date key) a sleep ending at `endMs` belongs to, or null for an evening sleep. */
export function nightOf(endMs: number): string | null {
  const end = new Date(endMs);
  return end.getHours() < NIGHT_END_CUTOFF_HOUR ? todayKey(end) : null;
}

// ---------------------------------------------------------------------------
// Sleep stages
// ---------------------------------------------------------------------------

/** What a stretch of a sleep record says the person was doing. */
export type SleepKind =
  | 'asleep' // asleep, stage not told
  | 'light'
  | 'deep'
  | 'rem'
  | 'awake'
  | 'outOfBed'
  | 'inBed'
  | 'unknown';

const ASLEEP_KINDS: ReadonlySet<SleepKind> = new Set(['asleep', 'light', 'deep', 'rem']);
const STAGED_KINDS: ReadonlySet<SleepKind> = new Set(['light', 'deep', 'rem']);
const AWAKE_KINDS: ReadonlySet<SleepKind> = new Set(['awake', 'outOfBed']);

/**
 * Health Connect SleepSessionRecord.STAGE_TYPE_*: 0 UNKNOWN, 1 AWAKE,
 * 2 SLEEPING, 3 OUT_OF_BED, 4 LIGHT, 5 DEEP, 6 REM, 7 AWAKE_IN_BED (7 is newer
 * than the constants of react-native-health-connect 4.1.3, so it is matched
 * by number here). UNKNOWN stays out of every total: nothing says it was sleep.
 */
export function healthConnectSleepKind(stage: number): SleepKind {
  switch (stage) {
    case 1:
    case 7:
      return 'awake';
    case 2:
      return 'asleep';
    case 3:
      return 'outOfBed';
    case 4:
      return 'light';
    case 5:
      return 'deep';
    case 6:
      return 'rem';
    default:
      return 'unknown';
  }
}

/**
 * HKCategoryValueSleepAnalysis: 0 inBed, 1 asleepUnspecified, 2 awake,
 * 3 asleepCore, 4 asleepDeep, 5 asleepREM. Apple's "Core" is light sleep
 * (N1 + N2), so it fills the `light` slot.
 */
export function appleSleepKind(value: number): SleepKind {
  switch (value) {
    case 0:
      return 'inBed';
    case 1:
      return 'asleep';
    case 2:
      return 'awake';
    case 3:
      return 'light';
    case 4:
      return 'deep';
    case 5:
      return 'rem';
    default:
      return 'unknown';
  }
}

export interface SleepPiece extends Interval {
  kind: SleepKind;
}

export interface SleepSourceInfo {
  /** Package (Android) or bundle id (iOS) of what recorded it — never logged. */
  sourceKey: string;
  sourceName?: string;
  /** Recorded by a watch / ring / band, which measures sleep instead of guessing it. */
  fromWearable: boolean;
}

/** One continuous sleep as one source recorded it. */
export interface SleepBlock extends SleepSourceInfo {
  start: number;
  end: number;
  pieces: SleepPiece[];
}

/**
 * Two stretches of the same source closer than this are one sleep (a source
 * that splits the night at a long awakening). Wider gaps keep a nap apart
 * from the night.
 */
const JOIN_GAP_MS = 90 * 60_000;

/**
 * When several sources recorded the same night, a richer record (stages,
 * a wearable) wins only among those that hold at least this share of the
 * longest one — so a watch-tracked nap never beats the real night logged by
 * another app.
 */
const MAIN_SLEEP_MIN_SHARE = 0.5;

function groupBySource<T extends { sourceKey: string }>(xs: readonly T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const x of xs) {
    const g = groups.get(x.sourceKey);
    if (g) g.push(x);
    else groups.set(x.sourceKey, [x]);
  }
  return [...groups.values()];
}

/**
 * The pieces of one Health Connect session. A session with no asleep stage
 * (no stages at all, or only awake / unknown marks) is still a sleep: the
 * whole session minus the awake stretches it does mark — so a stageless
 * session counts its full duration as asleep.
 */
function sessionPieces(start: number, end: number, stages: readonly { start: number; end: number; stage: number }[]): SleepPiece[] {
  const pieces: SleepPiece[] = stages
    .map((s) => ({ start: s.start, end: s.end, kind: healthConnectSleepKind(s.stage) }))
    .filter((p) => p.end > p.start && p.kind !== 'unknown');
  if (pieces.some((p) => ASLEEP_KINDS.has(p.kind))) return pieces;
  const awake = pieces.filter((p) => AWAKE_KINDS.has(p.kind));
  const asleep = subtractIntervals([{ start, end }], awake).map((iv) => ({ ...iv, kind: 'asleep' as const }));
  return [...asleep, ...awake];
}

export interface SleepSessionInput extends SleepSourceInfo {
  start: number;
  end: number;
  stages: readonly { start: number; end: number; stage: number }[];
}

/** Health Connect sessions → blocks: one per session, same-source sessions close together joined. */
export function blocksFromSessions(sessions: readonly SleepSessionInput[]): SleepBlock[] {
  const out: SleepBlock[] = [];
  for (const group of groupBySource(sessions)) {
    const sorted = group.filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
    let cur: SleepBlock | null = null;
    for (const s of sorted) {
      const pieces = sessionPieces(s.start, s.end, s.stages);
      if (cur && s.start <= cur.end + JOIN_GAP_MS) {
        cur.end = Math.max(cur.end, s.end);
        cur.pieces.push(...pieces);
        cur.fromWearable = cur.fromWearable || s.fromWearable;
        cur.sourceName = cur.sourceName ?? s.sourceName;
      } else {
        cur = {
          sourceKey: s.sourceKey,
          sourceName: s.sourceName,
          fromWearable: s.fromWearable,
          start: s.start,
          end: s.end,
          pieces,
        };
        out.push(cur);
      }
    }
  }
  return out;
}

export interface SleepSampleInput extends SleepSourceInfo {
  start: number;
  end: number;
  /** HKCategoryValueSleepAnalysis. */
  value: number;
}

/**
 * HealthKit samples → blocks. HealthKit has no session, only flat samples per
 * source, so each source's ASLEEP samples are chained (gaps up to
 * JOIN_GAP_MS) and the block spans first sleep to final wake. Awake samples
 * join the block they fall in; "in bed" is ignored (it says nothing about
 * sleeping, and with only "in bed" there is no sleep to report).
 */
export function blocksFromSamples(samples: readonly SleepSampleInput[]): SleepBlock[] {
  const out: SleepBlock[] = [];
  for (const group of groupBySource(samples)) {
    const pieces: SleepPiece[] = group
      .map((s) => ({ start: s.start, end: s.end, kind: appleSleepKind(s.value) }))
      .filter((p) => p.end > p.start);
    const asleep = pieces.filter((p) => ASLEEP_KINDS.has(p.kind)).sort((a, b) => a.start - b.start);
    const awake = pieces.filter((p) => AWAKE_KINDS.has(p.kind));
    const info: SleepSourceInfo = {
      sourceKey: group[0].sourceKey,
      sourceName: group.find((s) => s.sourceName)?.sourceName,
      fromWearable: group.some((s) => s.fromWearable),
    };
    const blocks: SleepBlock[] = [];
    let cur: SleepBlock | null = null;
    for (const p of asleep) {
      if (cur && p.start <= cur.end + JOIN_GAP_MS) {
        cur.end = Math.max(cur.end, p.end);
        cur.pieces.push(p);
      } else {
        cur = { ...info, start: p.start, end: p.end, pieces: [p] };
        blocks.push(cur);
      }
    }
    for (const b of blocks) {
      b.pieces.push(...awake.filter((a) => a.end > b.start && a.start < b.end));
    }
    out.push(...blocks);
  }
  return out;
}

function asleepIntervals(block: SleepBlock): Interval[] {
  return mergeIntervals(block.pieces.filter((p) => ASLEEP_KINDS.has(p.kind)));
}

function hasStages(block: SleepBlock): boolean {
  return block.pieces.some((p) => STAGED_KINDS.has(p.kind));
}

/**
 * The main sleep of each night in `keys`. Per source, the longest block of
 * the night (naps are shorter); across sources ONE wins — never a sum, since
 * two apps recording the same night overlap and the OS does not expose the
 * person's source priority. Among the sources holding at least half of the
 * longest record: the one with stages, then a wearable, then the longest.
 */
export function mainSleepByNight(blocks: readonly SleepBlock[], keys: readonly string[]): Map<string, SleepBlock> {
  const wanted = new Set(keys);
  type Scored = { block: SleepBlock; asleepMs: number; staged: boolean };
  const perNight = new Map<string, Map<string, Scored>>();
  for (const block of blocks) {
    const night = nightOf(block.end);
    if (night == null || !wanted.has(night)) continue;
    const asleepMs = totalMs(asleepIntervals(block));
    if (asleepMs <= 0) continue;
    let bySource = perNight.get(night);
    if (!bySource) {
      bySource = new Map();
      perNight.set(night, bySource);
    }
    const prev = bySource.get(block.sourceKey);
    if (!prev || asleepMs > prev.asleepMs) {
      bySource.set(block.sourceKey, { block, asleepMs, staged: hasStages(block) });
    }
  }

  const out = new Map<string, SleepBlock>();
  for (const [night, bySource] of perNight) {
    const candidates = [...bySource.values()];
    const longest = Math.max(...candidates.map((c) => c.asleepMs));
    const best = candidates
      .filter((c) => c.asleepMs >= longest * MAIN_SLEEP_MIN_SHARE)
      .sort(
        (a, b) =>
          Number(b.staged) - Number(a.staged) ||
          Number(b.block.fromWearable) - Number(a.block.fromWearable) ||
          b.asleepMs - a.asleepMs,
      )[0];
    if (best) out.set(night, best.block);
  }
  return out;
}

/**
 * A block as the contract's HealthSleep. asleepMinutes counts only asleep
 * stretches (never awake / out of bed / in bed).
 *
 * Stages exist only when the source told them (light, deep or REM present).
 * Generic "asleep" bits inside a staged record (Health Connect SLEEPING, Apple
 * asleepUnspecified) go into `light`: it is the stage most of the night is in,
 * and that way deep + light + REM always add up to asleepMinutes. `awake`
 * is the time awake BETWEEN the start and the end of the sleep — awakenings
 * where the person got out of bed included, since they were awake too.
 */
export function summarizeSleep(block: SleepBlock): HealthSleep {
  const asleep = asleepIntervals(block);
  const asleepMinutes = msToMinutes(totalMs(asleep));
  let stages: SleepStages | null = null;
  if (hasStages(block)) {
    const minutesOf = (kind: SleepKind) => msToMinutes(totalMs(block.pieces.filter((p) => p.kind === kind)));
    const deep = minutesOf('deep');
    const rem = minutesOf('rem');
    const awakeIvs = subtractIntervals(
      clipIntervals(block.pieces.filter((p) => AWAKE_KINDS.has(p.kind)), block.start, block.end),
      asleep,
    );
    stages = {
      deep,
      rem,
      light: Math.max(0, asleepMinutes - deep - rem),
      awake: msToMinutes(totalMs(awakeIvs)),
    };
  }
  const sleep: HealthSleep = {
    start: toIso(block.start),
    end: toIso(block.end),
    asleepMinutes,
    stages,
  };
  if (block.sourceName) sleep.sourceName = block.sourceName;
  return sleep;
}

// ---------------------------------------------------------------------------
// Exercise
// ---------------------------------------------------------------------------

function kindTable(groups: Partial<Record<ExerciseKind, readonly number[]>>): ReadonlyMap<number, ExerciseKind> {
  const table = new Map<number, ExerciseKind>();
  for (const [kind, codes] of Object.entries(groups) as [ExerciseKind, readonly number[]][]) {
    for (const code of codes) table.set(code, kind);
  }
  return table;
}

/** Health Connect ExerciseSessionRecord.EXERCISE_TYPE_* (react-native-health-connect `ExerciseType`). */
const HEALTH_CONNECT_KINDS = kindTable({
  walking: [79 /* WALKING */, 37 /* HIKING */],
  running: [56 /* RUNNING */, 57 /* RUNNING_TREADMILL */],
  cycling: [8 /* BIKING */, 9 /* BIKING_STATIONARY */],
  strength: [
    70 /* STRENGTH_TRAINING */, 81 /* WEIGHTLIFTING */, 13 /* CALISTHENICS */,
    1 /* BACK_EXTENSION */, 3 /* BARBELL_SHOULDER_PRESS */, 6 /* BENCH_PRESS */,
    7 /* BENCH_SIT_UP */, 15 /* CRUNCH */, 17 /* DEADLIFT */, 18, 19, 20, 21, 22, 23, 24 /* DUMBBELL_* */,
    30 /* FORWARD_TWIST */, 42 /* LAT_PULL_DOWN */, 43 /* LUNGE */, 49 /* PLANK */,
    67 /* SQUAT */, 77 /* UPPER_TWIST */,
  ],
  swimming: [73 /* SWIMMING_OPEN_WATER */, 74 /* SWIMMING_POOL */],
  yoga: [83 /* YOGA */, 48 /* PILATES */, 71 /* STRETCHING */, 33 /* GUIDED_BREATHING */],
  hiit: [
    36 /* HIGH_INTENSITY_INTERVAL_TRAINING */, 10 /* BOOT_CAMP */, 12 /* BURPEE */,
    40 /* JUMPING_JACK */, 41 /* JUMP_ROPE */,
  ],
  sports: [
    2 /* BADMINTON */, 4 /* BASEBALL */, 5 /* BASKETBALL */, 11 /* BOXING */, 14 /* CRICKET */,
    27 /* FENCING */, 28 /* FOOTBALL_AMERICAN */, 29 /* FOOTBALL_AUSTRALIAN */, 31 /* FRISBEE_DISC */,
    32 /* GOLF */, 34 /* GYMNASTICS */, 35 /* HANDBALL */, 38 /* ICE_HOCKEY */, 44 /* MARTIAL_ARTS */,
    50 /* RACQUETBALL */, 52 /* ROLLER_HOCKEY */, 55 /* RUGBY */, 64 /* SOCCER */, 65 /* SOFTBALL */,
    66 /* SQUASH */, 75 /* TABLE_TENNIS */, 76 /* TENNIS */, 78 /* VOLLEYBALL */, 80 /* WATER_POLO */,
  ],
});

/** HKWorkoutActivityType (react-native-healthkit `WorkoutActivityType`). */
const APPLE_KINDS = kindTable({
  walking: [52 /* walking */, 24 /* hiking */],
  running: [37 /* running */],
  cycling: [13 /* cycling */, 74 /* handCycling */],
  strength: [50 /* traditionalStrengthTraining */, 20 /* functionalStrengthTraining */, 59 /* coreTraining */],
  swimming: [46 /* swimming */],
  yoga: [57 /* yoga */, 66 /* pilates */, 29 /* mindAndBody */, 62 /* flexibility */, 72 /* taiChi */],
  hiit: [63 /* highIntensityIntervalTraining */, 11 /* crossTraining */, 64 /* jumpRope */],
  sports: [
    1 /* americanFootball */, 2 /* archery */, 3 /* australianFootball */, 4 /* badminton */,
    5 /* baseball */, 6 /* basketball */, 7 /* bowling */, 8 /* boxing */, 9 /* climbing */,
    10 /* cricket */, 12 /* curling */, 18 /* fencing */, 21 /* golf */, 22 /* gymnastics */,
    23 /* handball */, 25 /* hockey */, 27 /* lacrosse */, 28 /* martialArts */, 34 /* racquetball */,
    36 /* rugby */, 41 /* soccer */, 42 /* softball */, 43 /* squash */, 47 /* tableTennis */,
    48 /* tennis */, 49 /* trackAndField */, 51 /* volleyball */, 54 /* waterPolo */,
    56 /* wrestling */, 65 /* kickboxing */, 75 /* discSports */, 79 /* pickleball */,
  ],
});

export function healthConnectExerciseKind(type: number): ExerciseKind {
  return HEALTH_CONNECT_KINDS.get(type) ?? 'other';
}

export function appleWorkoutKind(type: number): ExerciseKind {
  return APPLE_KINDS.get(type) ?? 'other';
}

/**
 * Drops sessions that are the same workout recorded twice (the watch app and
 * Strava, say): two sessions overlapping for at least half of the shorter one
 * cannot both be real — nobody trains twice at once. The longer one stays;
 * on a tie, the one with a specific kind.
 */
export function dedupeExercises(list: readonly HealthExercise[]): HealthExercise[] {
  const span = (e: HealthExercise) => ({ start: Date.parse(e.start), end: Date.parse(e.end) });
  const ranked = [...list].sort(
    (a, b) => b.minutes - a.minutes || Number(a.kind === 'other') - Number(b.kind === 'other'),
  );
  const kept: HealthExercise[] = [];
  for (const e of ranked) {
    const s = span(e);
    const duplicate = kept.some((k) => {
      const o = span(k);
      const overlap = Math.min(s.end, o.end) - Math.max(s.start, o.start);
      const shorter = Math.min(s.end - s.start, o.end - o.start);
      return shorter > 0 && overlap >= shorter * 0.5;
    });
    if (!duplicate) kept.push(e);
  }
  return kept.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

// ---------------------------------------------------------------------------
// Source names
// ---------------------------------------------------------------------------

/** Apps that write sleep / exercise / steps to Health Connect, by package. */
const ANDROID_SOURCES: Readonly<Record<string, string>> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.google.android.apps.healthdata': 'Health Connect',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.ouraring.oura': 'Oura',
  'com.strava': 'Strava',
  'com.urbandroid.sleep': 'Sleep as Android',
  'com.northcube.sleepcycle': 'Sleep Cycle',
  'com.huawei.health': 'Huawei Health',
  'com.mi.health': 'Mi Fitness',
  'com.xiaomi.hm.health': 'Zepp Life',
  'com.huami.watch.hmwatchmanager': 'Zepp',
  'com.withings.wiscale2': 'Withings',
  'com.polar.polarflow': 'Polar Flow',
  'com.nike.plusgps': 'Nike Run Club',
  'com.whoop.android': 'WHOOP',
};

/**
 * Human name of what recorded a sample. Android gives only a package, so
 * known ones get their app name and unknown ones none. On iOS the Apple
 * devices write as "com.apple.health.<device id>" under the device's name —
 * often "Apple Watch de <owner>" — so they are named by kind of device
 * instead; other apps keep the name HealthKit reports.
 */
export function friendlySourceName(
  id: string | null | undefined,
  ios?: { name?: string; productType?: string },
): string | undefined {
  if (!id) return ios?.name || undefined;
  const known = ANDROID_SOURCES[id];
  if (known) return known;
  if (id.toLowerCase().startsWith('com.apple.health')) {
    const product = ios?.productType ?? '';
    if (product.startsWith('Watch')) return 'Apple Watch';
    if (product.startsWith('iPhone')) return 'iPhone';
  }
  return ios?.name || undefined;
}

/** Health Connect Device.TYPE_WATCH (1), TYPE_RING (4), TYPE_FITNESS_BAND (6). */
export function isWearableDeviceType(type: number | null | undefined): boolean {
  return type === 1 || type === 4 || type === 6;
}
