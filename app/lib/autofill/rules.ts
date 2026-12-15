import { addDays } from '@/lib/connect/dates';
import type { HealthDay, ScreenTimeDay } from '@/lib/connect/types';
import type { Recurrence } from '@/lib/db/types';
import { isScheduledOn } from '@/lib/recurrence';
import { noonOfDateKey } from '@/lib/time';

/**
 * Prática automática — the PURE half: which (practice, day) the
 * Conectividades data completes. No React, no network, no native module.
 *
 * A practice can be bound to a source read on this phone (lib/connect):
 * sleep, steps, exercise, or (Android) the screen time of chosen apps. When
 * a day's value meets the practice's goal, the app completes the practice
 * for that day by the normal path (complete_task) — the value itself never
 * leaves the phone (privacy option A, proposed to the owner).
 *
 * The goal's DIRECTION comes from the source, not from a setting: screen
 * time is a ceiling ("no máximo 30 min"), the others are a floor ("pelo
 * menos 7 h"). Nothing here touches the measured practice (lib/measure),
 * which keeps its own server-side sum.
 */

export type AutoMetric = 'sleep' | 'steps' | 'exercise' | 'screen';

export const AUTO_METRICS: readonly AutoMetric[] = ['sleep', 'steps', 'exercise', 'screen'];

export interface AutoRule {
  metric: AutoMetric;
  /**
   * The goal, in the metric's own unit: hours of sleep, steps, minutes of
   * exercise, minutes of screen time.
   */
  target: number;
  /** Screen time only: the Android packages summed. Empty = the whole phone. */
  apps: string[];
}

/** Today plus the 6 days before it: a week away from the app is covered,
 *  and it is about what Android keeps of the screen-time events. */
export const AUTOFILL_DAYS = 7;

export type AutoDirection = 'atLeast' | 'atMost';

export function directionOf(metric: AutoMetric): AutoDirection {
  return metric === 'screen' ? 'atMost' : 'atLeast';
}

/** Bounds of a goal the form accepts, per metric. */
export const AUTO_TARGET_BOUNDS: Record<AutoMetric, { min: number; max: number; fallback: number }> = {
  sleep: { min: 1, max: 14, fallback: 7 },
  steps: { min: 100, max: 100_000, fallback: 8000 },
  exercise: { min: 1, max: 600, fallback: 30 },
  screen: { min: 1, max: 1440, fallback: 30 },
};

export function isValidTarget(metric: AutoMetric, target: number): boolean {
  const b = AUTO_TARGET_BOUNDS[metric];
  return Number.isFinite(target) && target >= b.min && target <= b.max;
}

/** The metric reads health data (sleep, steps, exercise) or screen time. */
export function sourceOf(metric: AutoMetric): 'health' | 'screen' {
  return metric === 'screen' ? 'screen' : 'health';
}

/**
 * One day of one metric, as read on the phone. The value is in the metric's
 * unit (hours for sleep); null = no data for that day — never a zero
 * (on iPhone a denied read looks empty, and Android may keep nothing).
 */
export type DayValue = number | null;

export type DayVerdict =
  /** The goal was met: this day may be completed. */
  | 'met'
  /** The goal was not met, and the day is over (or can no longer change). */
  | 'missed'
  /** Today, still in play: steps can grow; screen time is judged tomorrow. */
  | 'pending'
  /** Nothing was read. */
  | 'unknown';

export function judgeDay(rule: AutoRule, value: DayValue, isToday: boolean): DayVerdict {
  if (value == null) return 'unknown';
  if (directionOf(rule.metric) === 'atMost') {
    // A ceiling can only be judged once the day is over.
    if (isToday) return value > rule.target ? 'missed' : 'pending';
    return value <= rule.target ? 'met' : 'missed';
  }
  if (value >= rule.target) return 'met';
  // Last night's sleep is final in the morning; steps and exercise still grow.
  return isToday && rule.metric !== 'sleep' ? 'pending' : 'missed';
}

/** What the planner needs of a practice. */
export interface AutoTask {
  id: string;
  title: string;
  recurrence: Recurrence;
  /** Local day the practice was created: no day before it is completed. */
  createdKey: string;
}

/** `taskId|YYYY-MM-DD` — the key of a (practice, day). */
export function dayKeyOf(taskId: string, dateKey: string): string {
  return `${taskId}|${dateKey}`;
}

export interface AutoFillCandidatesInput {
  todayKey: string;
  tasks: readonly AutoTask[];
  rules: Readonly<Record<string, AutoRule>>;
  /** (practice, day) already completed, by hand or not. */
  done: ReadonlySet<string>;
  /** (practice, day) skipped ("hoje não"). */
  skipped: ReadonlySet<string>;
  /** (practice, day) this phone already completed once. Never again, even
   *  when that completion was undone: undoing is the person's word. */
  marked: ReadonlySet<string>;
}

export interface AutoFillItem {
  taskId: string;
  title: string;
  dateKey: string;
}

export interface AutoFillCandidate extends AutoFillItem {
  rule: AutoRule;
}

/** The window, oldest first: today and the AUTOFILL_DAYS - 1 days before. */
export function autoFillWindow(todayKey: string): string[] {
  const out: string[] = [];
  for (let i = AUTOFILL_DAYS - 1; i >= 0; i -= 1) out.push(addDays(todayKey, -i));
  return out;
}

/**
 * Every (practice, day) that MAY be completed, before any value is read —
 * so the sync reads only the days that matter. A day is a candidate when:
 *   - the practice is bound to a source and the day is inside the window;
 *   - the practice existed that day and was SCHEDULED on it (the same
 *     isScheduledOn that puts it in Hoje);
 *   - the day is not done, not skipped, and was never auto-completed here;
 *   - it is not today for a ceiling (screen time is judged once the day ends).
 */
export function autoFillCandidates(input: AutoFillCandidatesInput): AutoFillCandidate[] {
  const out: AutoFillCandidate[] = [];
  const window = autoFillWindow(input.todayKey);
  for (const task of input.tasks) {
    const rule = input.rules[task.id];
    if (!rule) continue;
    for (const dateKey of window) {
      if (dateKey < task.createdKey) continue;
      if (dateKey === input.todayKey && directionOf(rule.metric) === 'atMost') continue;
      if (!isScheduledOn(task.recurrence, noonOfDateKey(dateKey))) continue;
      const key = dayKeyOf(task.id, dateKey);
      if (input.done.has(key) || input.skipped.has(key) || input.marked.has(key)) continue;
      out.push({ taskId: task.id, title: task.title, dateKey, rule });
    }
  }
  return out;
}

/**
 * The candidates whose day met the goal, oldest day first. `valueOf` gives
 * the day's value for a rule, or undefined when it was not read (no access,
 * a read that failed): such a day is simply left for a later run.
 */
export function planAutoFill(
  candidates: readonly AutoFillCandidate[],
  todayKey: string,
  valueOf: (rule: AutoRule, dateKey: string) => DayValue | undefined,
): AutoFillItem[] {
  const out: AutoFillItem[] = [];
  for (const c of candidates) {
    const value = valueOf(c.rule, c.dateKey);
    if (value === undefined) continue;
    if (judgeDay(c.rule, value, c.dateKey === todayKey) !== 'met') continue;
    out.push({ taskId: c.taskId, title: c.title, dateKey: c.dateKey });
  }
  return out.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0));
}

// ── From what the phone read to a day's value ───────────────────────────

/** Health: hours of sleep, steps, minutes of exercise. null = nothing read
 *  (an empty workout list reads as "none recorded", never as zero: on iPhone
 *  a denied read looks exactly like it). */
export function healthValue(metric: AutoMetric, day: HealthDay): DayValue {
  switch (metric) {
    case 'sleep':
      return day.sleep ? day.sleep.asleepMinutes / 60 : null;
    case 'steps':
      return day.steps;
    case 'exercise':
      return day.exercises.length > 0 ? day.exercises.reduce((sum, e) => sum + e.minutes, 0) : null;
    case 'screen':
      return null;
  }
}

/** Screen time (Android): minutes of the chosen apps (the whole phone when
 *  none was chosen). null = the system kept nothing for that day. */
export function screenValue(apps: readonly string[], day: ScreenTimeDay): DayValue {
  if (!day.known) return null;
  if (apps.length === 0) return day.totalMinutes;
  const chosen = new Set(apps);
  return day.apps.reduce((sum, a) => (chosen.has(a.packageName) ? sum + a.minutes : sum), 0);
}
