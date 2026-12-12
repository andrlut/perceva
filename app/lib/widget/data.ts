import AsyncStorage from '@react-native-async-storage/async-storage';

import { detectDeviceLanguage } from '@/lib/i18n/detect';
import { asAmount } from '@/lib/measure';
import { isOpenOnDay, parseRecurrence } from '@/lib/recurrence';
import { SETTINGS_STORAGE_KEY, type LanguageCode } from '@/lib/settings';
import { supabase } from '@/lib/supabase';

/**
 * Widget "Hoje" — what it shows, read with NO React and NO screen.
 *
 * Runs in the headless task the system starts to draw the widget, so the
 * import surface is kept to style-free leaves on purpose (see the theme gate
 * in index.js): lib/api/tasks would pull half the app in before the theme is
 * chosen. That is why the three reads are written out here instead of going
 * through fetchHomeBuckets. What must NOT drift is the rule, and that is
 * shared: `isOpenOnDay`, the same predicate Hoje and the calendar use.
 *
 * Security: no token of its own. It reads through the app's Supabase client
 * (same stored session, same RLS) and writes only through complete_task.
 */

/** How many practices fit the widget; the rest become "+N". */
export const WIDGET_MAX_ROWS = 4;

export interface WidgetRow {
  id: string;
  title: string;
  /** Prática medida: the day's progress. The row opens the app instead of
   *  completing (the amount is typed there). */
  measure: { total: number; target: number; unit: string } | null;
}

export type TodayWidgetState =
  | { kind: 'signedOut' }
  /** Could not load and there is nothing from today to fall back on. */
  | { kind: 'unavailable' }
  | {
      kind: 'ready';
      userId: string;
      dateKey: string;
      /** Open today, in the person's own order, capped at WIDGET_MAX_ROWS. */
      rows: WidgetRow[];
      /** Open practices beyond `rows`. */
      more: number;
      /** Distinct practices with a completion today / those plus the open. */
      done: number;
      total: number;
      /** True when this is the last state that loaded, not a fresh read. */
      stale: boolean;
    };

const CACHE_KEY = 'perceva.widget.today.v1';

/** The local day as YYYY-MM-DD (lib/api/history has the app's copy; it is
 *  not imported here because of what it would drag in). */
export function widgetDateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The app's language, from the stored settings; the device's on first run. */
export async function widgetLanguage(): Promise<LanguageCode> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    const stored = raw ? JSON.parse(raw).language : null;
    if (stored === 'pt' || stored === 'en') return stored;
  } catch {
    // Unreadable settings → the device's language.
  }
  return detectDeviceLanguage();
}

interface TaskRow {
  id: string;
  title: string;
  recurrence: unknown;
  measure_target?: number | string | null;
  measure_unit?: string | null;
}

async function readToday(userId: string, now: Date): Promise<TodayWidgetState> {
  const dateKey = widgetDateKey(now);
  const [tasks, completions, skips] = await Promise.all([
    supabase
      .from('task')
      // `*`: the measure columns may not exist on the server yet.
      .select('*')
      .eq('is_archived', false)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase.from('task_completion').select('task_id').eq('completed_local_date', dateKey),
    supabase.from('task_skip').select('task_id').eq('skipped_for', dateKey),
  ]);
  if (tasks.error) throw tasks.error;
  if (completions.error) throw completions.error;
  if (skips.error) throw skips.error;

  const doneIds = new Set((completions.data ?? []).map((c) => c.task_id as string));
  const skippedIds = new Set((skips.data ?? []).map((s) => s.task_id as string));

  const open = ((tasks.data ?? []) as TaskRow[]).filter((t) =>
    isOpenOnDay({
      recurrence: parseRecurrence(t.recurrence),
      day: now,
      completionsOnDay: doneIds.has(t.id) ? 1 : 0,
      skippedOnDay: skippedIds.has(t.id),
    }),
  );
  const shown = open.slice(0, WIDGET_MAX_ROWS);

  // The day's sums, only when a measured practice is on the widget (the
  // table exists wherever a measured practice does).
  const totals: Record<string, number> = {};
  if (shown.some((t) => asAmount(t.measure_target) != null)) {
    const logs = await supabase
      .from('task_measure_log')
      .select('task_id, amount')
      .eq('local_date', dateKey);
    if (logs.error) throw logs.error;
    for (const row of logs.data ?? []) {
      totals[row.task_id as string] = (totals[row.task_id as string] ?? 0) + Number(row.amount);
    }
  }

  return {
    kind: 'ready',
    userId,
    dateKey,
    rows: shown.map((t) => {
      const target = asAmount(t.measure_target);
      const unit = t.measure_unit?.trim();
      return {
        id: t.id,
        title: t.title,
        measure: target != null && unit ? { total: totals[t.id] ?? 0, target, unit } : null,
      };
    }),
    more: open.length - shown.length,
    done: doneIds.size,
    total: doneIds.size + open.length,
    stale: false,
  };
}

/**
 * What the widget should show now. Never throws: offline it answers with the
 * last state that loaded today for this same account (marked stale), and
 * failing that, with "unavailable".
 */
export async function loadTodayWidgetState(now: Date = new Date()): Promise<TodayWidgetState> {
  let userId: string | null = null;
  try {
    const { data } = await supabase.auth.getSession();
    userId = data.session?.user.id ?? null;
  } catch {
    // An unreadable session is treated as signed out below.
  }
  if (!userId) {
    await AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
    return { kind: 'signedOut' };
  }

  try {
    const state = await readToday(userId, now);
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(state)).catch(() => {});
    return state;
  } catch {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      const cached = raw ? (JSON.parse(raw) as TodayWidgetState) : null;
      if (
        cached?.kind === 'ready' &&
        cached.userId === userId &&
        cached.dateKey === widgetDateKey(now)
      ) {
        return { ...cached, stale: true };
      }
    } catch {
      // Fall through.
    }
    return { kind: 'unavailable' };
  }
}

const completing = new Set<string>();

/**
 * Complete a practice from the widget: the same RPC as a one-tap completion
 * in the app, with the practice's own stars and multiplier.
 *
 * complete_task is not idempotent, and the widget is redrawn only after the
 * answer — so a second tap on the same circle must not pay twice: one call
 * at a time per practice, and none at all when the practice already has a
 * completion today. Returns false when nothing was completed.
 */
export async function completeFromWidget(taskId: string, now: Date = new Date()): Promise<boolean> {
  if (completing.has(taskId)) return false;
  completing.add(taskId);
  try {
    const dateKey = widgetDateKey(now);
    const already = await supabase
      .from('task_completion')
      .select('id', { count: 'exact', head: true })
      .eq('task_id', taskId)
      .eq('completed_local_date', dateKey);
    if (already.error || (already.count ?? 0) > 0) return false;

    const { error } = await supabase.rpc('complete_task', {
      p_task_id: taskId,
      p_completed_at: now.toISOString(),
      p_local_date: dateKey,
    });
    return !error;
  } catch {
    return false;
  } finally {
    completing.delete(taskId);
  }
}
