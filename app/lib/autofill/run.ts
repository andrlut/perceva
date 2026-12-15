import { dateKeyFromLocal } from '@/lib/api/history';
import { healthProvider } from '@/lib/connect/health';
import { screenTimeAndroid } from '@/lib/connect/screenTimeAndroid';
import type { HealthDay, ScreenTimeDay } from '@/lib/connect/types';
import { parseRecurrence } from '@/lib/recurrence';
import { supabase } from '@/lib/supabase';
import { noonOfDateKey } from '@/lib/time';

import {
  autoFillCandidates,
  autoFillWindow,
  type AutoFillItem,
  type AutoRule,
  type AutoTask,
  dayKeyOf,
  type DayValue,
  healthValue,
  planAutoFill,
  screenValue,
  sourceOf,
} from './rules';

/**
 * Prática automática — one run: read what is missing, complete what met the
 * goal. Pure of React; the component (AutoFillSync) decides WHEN to run.
 *
 *   1. The bound practices (not archived), their completions and skips in
 *      the window — from the server.
 *   2. The candidate days (rules.ts) — so only those days are read.
 *   3. The values of those days — from the phone (Health Connect / HealthKit,
 *      UsageStats). Never sent anywhere.
 *   4. complete_task for each day that met the goal, one at a time, with the
 *      practice's defaults (stars, multiplier), stamped at noon of a past
 *      day like every retro completion. Only the completion reaches the
 *      server — the same row a tap on the check writes.
 *
 * Idempotent: a day already done, skipped or completed by this phone before
 * is never touched again, so opening the app ten times pays once. Nothing
 * is ever undone or deleted here.
 */

export interface AutoFillRunInput {
  rules: Readonly<Record<string, AutoRule>>;
  marked: ReadonlySet<string>;
  /** The source may be read now (connected + OS access). */
  canReadHealth: boolean;
  canReadScreen: boolean;
}

export interface AutoFillRunResult {
  /** Completed in this run, oldest day first. */
  completed: AutoFillItem[];
  /** At least one completion failed (left for the next run). */
  failed: boolean;
}

interface TaskRow {
  id: string;
  title: string;
  recurrence: unknown;
  created_at: string;
}

async function loadServerState(taskIds: string[], from: string) {
  const [tasks, completions, skips] = await Promise.all([
    supabase
      .from('task')
      .select('id, title, recurrence, created_at')
      .in('id', taskIds)
      .eq('is_archived', false),
    supabase
      .from('task_completion')
      .select('task_id, completed_local_date')
      .in('task_id', taskIds)
      .gte('completed_local_date', from),
    supabase
      .from('task_skip')
      .select('task_id, skipped_for')
      .in('task_id', taskIds)
      .gte('skipped_for', from),
  ]);
  if (tasks.error) throw tasks.error;
  if (completions.error) throw completions.error;
  if (skips.error) throw skips.error;

  const autoTasks: AutoTask[] = ((tasks.data ?? []) as TaskRow[]).map((t) => ({
    id: t.id,
    title: t.title,
    recurrence: parseRecurrence(t.recurrence),
    createdKey: dateKeyFromLocal(new Date(t.created_at)),
  }));
  const done = new Set(
    ((completions.data ?? []) as { task_id: string; completed_local_date: string }[]).map((r) =>
      dayKeyOf(r.task_id, r.completed_local_date),
    ),
  );
  const skipped = new Set(
    ((skips.data ?? []) as { task_id: string; skipped_for: string }[]).map((r) =>
      dayKeyOf(r.task_id, r.skipped_for),
    ),
  );
  return { autoTasks, done, skipped };
}

/** A read that fails gives "not read" (undefined), never "no data". */
async function settle<T>(p: Promise<T>): Promise<T | undefined> {
  try {
    return await p;
  } catch {
    return undefined;
  }
}

export async function runAutoFill(input: AutoFillRunInput): Promise<AutoFillRunResult> {
  const readable = Object.fromEntries(
    Object.entries(input.rules).filter(([, r]) =>
      sourceOf(r.metric) === 'health' ? input.canReadHealth : input.canReadScreen,
    ),
  );
  const taskIds = Object.keys(readable);
  if (taskIds.length === 0) return { completed: [], failed: false };

  const todayKey = dateKeyFromLocal(new Date());
  const window = autoFillWindow(todayKey);
  const { autoTasks, done, skipped } = await loadServerState(taskIds, window[0]);

  const candidates = autoFillCandidates({
    todayKey,
    tasks: autoTasks,
    rules: readable,
    done,
    skipped,
    marked: input.marked,
  });
  if (candidates.length === 0) return { completed: [], failed: false };

  // Read each needed day once per source, in parallel.
  const healthDays = [
    ...new Set(candidates.filter((c) => sourceOf(c.rule.metric) === 'health').map((c) => c.dateKey)),
  ];
  const screenDays = [
    ...new Set(candidates.filter((c) => c.rule.metric === 'screen').map((c) => c.dateKey)),
  ];
  const [healthRead, screenRead] = await Promise.all([
    Promise.all(healthDays.map((d) => settle(healthProvider.readDay(d)))),
    Promise.all(screenDays.map((d) => settle(screenTimeAndroid.readDay(d)))),
  ]);
  const health = new Map<string, HealthDay | undefined>(healthDays.map((d, i) => [d, healthRead[i]]));
  const screen = new Map<string, ScreenTimeDay | undefined>(
    screenDays.map((d, i) => [d, screenRead[i]]),
  );

  const valueOf = (rule: AutoRule, dateKey: string): DayValue | undefined => {
    if (rule.metric === 'screen') {
      const day = screen.get(dateKey);
      return day ? screenValue(rule.apps, day) : undefined;
    }
    const day = health.get(dateKey);
    return day ? healthValue(rule.metric, day) : undefined;
  };

  const plan = planAutoFill(candidates, todayKey, valueOf);
  const completed: AutoFillItem[] = [];
  let failed = false;
  // One at a time: each completion reads the state the previous one wrote.
  for (const item of plan) {
    const isToday = item.dateKey === todayKey;
    const { error } = await supabase.rpc('complete_task', {
      p_task_id: item.taskId,
      p_completed_at: (isToday ? new Date() : noonOfDateKey(item.dateKey)).toISOString(),
      p_local_date: item.dateKey,
    });
    if (error) {
      failed = true;
      continue;
    }
    completed.push(item);
  }
  return { completed, failed };
}
