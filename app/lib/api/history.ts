import { useQuery, type QueryClient } from '@tanstack/react-query';

import {
  asReminderTime,
  asStars,
  dimensionForSub,
  fetchMeasureTotals,
  measureFromRow,
} from '@/lib/api/tasks';
import type { CoinMultiplier, SubId, TaskSub, TaskType, TaskWithSubs } from '@/lib/db/types';
import { isOpenOnDay, parseRecurrence } from '@/lib/recurrence';
import type { WeekStart } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { asCoinMultiplier } from '@/lib/xp';

export const historyKeys = {
  all: ['history'] as const,
  daily: (fromKey: string, toKey: string) =>
    [...historyKeys.all, 'daily', fromKey, toKey] as const,
  day: (dateKey: string, weekStart: WeekStart = 'monday') =>
    [...historyKeys.all, 'day', dateKey, weekStart] as const,
};

/**
 * All-time completions and distinct days with at least one — the
 * progression signals of the unlock gates (lib/unlock). Under
 * `historyKeys.all`, so every completion mutation invalidates it with the
 * rest of the history. One column over the wire; a hard user has a few
 * thousand rows, fine.
 */
export function useCompletionStats() {
  return useQuery({
    queryKey: [...historyKeys.all, 'stats'] as const,
    queryFn: async (): Promise<{ total: number; days: number }> => {
      const { data, error } = await supabase
        .from('task_completion')
        .select('completed_local_date');
      if (error) throw error;
      const rows = (data ?? []) as { completed_local_date: string }[];
      return {
        total: rows.length,
        days: new Set(rows.map((r) => r.completed_local_date)).size,
      };
    },
  });
}

export interface DailySummaryEntry {
  /** Local-date key in `YYYY-MM-DD` form — the stored `completed_local_date`. */
  dateKey: string;
  totalXp: number;
  totalCoins: number;
  completionCount: number;
  /** XP per sub actually practiced that day, from the completion snapshots. */
  bySub: Partial<Record<SubId, number>>;
}

interface CompletionTaskJoin {
  id: string;
  title: string;
}

interface CompletionSubJoin {
  sub_id: string;
  stars: number;
  xp_granted: number;
  coins_granted: number;
}

interface DailyCompletionRow {
  id: string;
  task_id: string;
  completed_at: string;
  xp_granted: number;
  coins_granted: number;
  total_stars: number;
  coin_multiplier: number | string | null;
  task_completion_sub: CompletionSubJoin[] | null;
  task: CompletionTaskJoin | null;
}

/**
 * Convert a Date to a "YYYY-MM-DD" key in the device's *local* timezone.
 * Local-day keys are how the user thinks about days, not UTC.
 */
export function dateKeyFromLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Dias inteiros entre duas chaves 'YYYY-MM-DD'.
 *
 * Via Date.UTC de propósito: as chaves já foram resolvidas no fuso local
 * por `dateKeyFromLocal`, então reinterpretá-las como datas locais aqui
 * reintroduziria o horário de verão na subtração.
 */
export function daysBetweenKeys(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const a = Date.UTC(fy!, fm! - 1, fd!);
  const b = Date.UTC(ty!, tm! - 1, td!);
  return Math.round((b - a) / 86400000);
}

/** Local start-of-day for the given date. */
export function startOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Local end-of-day for the given date (next day's 00:00 minus 1 ms). */
export function endOfLocalDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

/**
 * Aggregate completions per local day across [from, to]. Used to render
 * the History calendar heatmap. Per-sub XP comes from the completion
 * snapshots so multi-sub tasks split honestly across pillars.
 *
 * Grouping is on the stored `completed_local_date`, not on `completed_at`
 * re-derived client-side: `mood_log.logged_for` and the Dedicação windows
 * both key off that column, so a late-evening completion has to land in
 * the same cell as the mood the user logged for the same day.
 */
export function useDailySummary(from: Date, to: Date) {
  const fromKey = dateKeyFromLocal(from);
  const toKey = dateKeyFromLocal(to);

  return useQuery({
    queryKey: historyKeys.daily(fromKey, toKey),
    queryFn: async (): Promise<Map<string, DailySummaryEntry>> => {
      const { data: completions, error: compErr } = await supabase
        .from('task_completion')
        .select(
          'id, completed_local_date, xp_granted, coins_granted, task_completion_sub(sub_id, xp_granted)',
        )
        .gte('completed_local_date', fromKey)
        .lte('completed_local_date', toKey);
      if (compErr) throw compErr;

      const map = new Map<string, DailySummaryEntry>();
      ((completions ?? []) as unknown as Array<{
        id: string;
        completed_local_date: string;
        xp_granted: number;
        coins_granted: number;
        task_completion_sub: { sub_id: string; xp_granted: number }[] | null;
      }>).forEach((c) => {
        const key = c.completed_local_date;
        const entry = map.get(key) ?? {
          dateKey: key,
          totalXp: 0,
          totalCoins: 0,
          completionCount: 0,
          bySub: {},
        };
        entry.totalXp += c.xp_granted;
        entry.totalCoins += c.coins_granted;
        entry.completionCount += 1;
        for (const subRow of c.task_completion_sub ?? []) {
          const sub = subRow.sub_id as SubId;
          entry.bySub[sub] = (entry.bySub[sub] ?? 0) + subRow.xp_granted;
        }
        map.set(key, entry);
      });

      return map;
    },
  });
}

export interface DayCompletion {
  id: string;
  taskId: string;
  taskTitle: string;
  /** Per-sub stars actually used, pulled from the snapshot. */
  subs: TaskSub[];
  /** Sum of stars across subs (cached on the row). */
  totalStars: number;
  xpGranted: number;
  coinsGranted: number;
  /** Coins relative to XP this log used — what the drawer's "+1" repeats. */
  coinMultiplier: CoinMultiplier;
  completedAt: string;
}

/**
 * Rebuild a minimal renderable task purely from a completion snapshot, for
 * rows whose live task is no longer in the active list — it was archived,
 * or deleted outright. The snapshot already carries everything a completed
 * row needs to draw (title + subs → primary dimension), so an archived
 * task's past completions keep rendering (and stay undoable) instead of
 * silently vanishing from the drawer while the day's XP hero still counts
 * their XP. The non-visual fields are placeholders; only `title`, `id`, and
 * the derived `primary_dimension_id` reach the UI.
 */
export function taskFromCompletionSnapshot(c: DayCompletion): TaskWithSubs {
  const subs = c.subs; // already sorted stars-desc by useDayDetail
  const primary = subs[0]?.sub_id ?? ('sleep' as SubId);
  return {
    id: c.taskId,
    character_id: '',
    title: c.taskTitle,
    description: null,
    task_type: 'daily',
    recurrence: { type: 'daily' },
    target_count: 1,
    is_archived: true,
    created_at: c.completedAt,
    updated_at: c.completedAt,
    template_id: null,
    reminder_time: null,
    measure_target: null,
    measure_unit: null,
    measure_step: null,
    icon: null,
    coin_multiplier: c.coinMultiplier,
    // No sub rows = a coins-only log; its stars live on the completion.
    coin_stars: subs.length === 0 ? asStars(c.totalStars) : null,
    subs,
    primary_sub_id: primary,
    primary_dimension_id: dimensionForSub(primary),
    total_stars: c.totalStars,
  };
}

export interface DayDetail {
  dateKey: string;
  completions: DayCompletion[];
  /**
   * Practices still open on this day — candidates for (retro) logging.
   *
   * Decided by the single shared predicate `isOpenOnDay`: scheduled on the
   * day AND zero completions on the day AND not skipped on the day. The
   * schedule filter lives HERE (it used to be re-applied, identically, by
   * every consumer) so this list is directly renderable.
   */
  openTasks: TaskWithSubs[];
  /**
   * Active practices CREATED AFTER this day, not completed or skipped on it —
   * loggable on the day ("fiz yoga sexta e só criei a prática no sábado"),
   * never "open". They stay out of `openTasks` so a practice created today
   * does not reopen every past day the user had closed (DaySeal); the day
   * views show them in their own block. No schedule filter: a practice that
   * did not exist yet had no schedule on that day — any of them can be
   * logged. Always empty for today.
   */
  laterTasks: TaskWithSubs[];
  /** Tasks skipped on this specific day (task_skip rows). Each entry is
   *  hydrated to the live task; rows whose task no longer exists are
   *  filtered out. Used by the History "Skipped" drawer and the day
   *  stats row. */
  skipped: TaskWithSubs[];
  totalXp: number;
  totalCoins: number;
  /** Prática medida: this day's logged sum per practice id. */
  measureTotals: Record<string, number>;
}

interface TaskRowFull {
  id: string;
  character_id: string;
  title: string;
  description: string | null;
  task_type: TaskType;
  recurrence: unknown;
  target_count: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  template_id: string | null;
  reminder_time?: string | null;
  measure_target?: number | string | null;
  measure_unit?: string | null;
  measure_step?: number | string | null;
  icon: string | null;
  coin_multiplier: number | string | null;
  coin_stars: number | null;
  task_sub: { sub_id: string; stars: number }[] | null;
}

function hydrateTask(raw: TaskRowFull, recurrence: TaskWithSubs['recurrence']): TaskWithSubs {
  const subs: TaskSub[] = (raw.task_sub ?? [])
    .map((r) => ({
      sub_id: r.sub_id as SubId,
      stars: Math.max(1, Math.min(5, r.stars)) as TaskSub['stars'],
    }))
    .sort((a, b) => b.stars - a.stars);
  const primary = subs[0]?.sub_id ?? ('sleep' as SubId);
  const totalStars = subs.reduce((s, x) => s + x.stars, 0);
  return {
    id: raw.id,
    character_id: raw.character_id,
    title: raw.title,
    description: raw.description,
    task_type: raw.task_type,
    recurrence,
    target_count: raw.target_count ?? 1,
    is_archived: raw.is_archived,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    template_id: raw.template_id,
    reminder_time: asReminderTime(raw.reminder_time),
    ...measureFromRow(raw),
    icon: raw.icon,
    coin_multiplier: asCoinMultiplier(raw.coin_multiplier),
    coin_stars: asStars(raw.coin_stars),
    subs,
    primary_sub_id: primary,
    primary_dimension_id: dimensionForSub(primary),
    total_stars: totalStars,
  };
}

/**
 * Take practices just logged or skipped on a PAST day off its cached lists
 * now, then refetch. Past days have no optimistic layer (the live hooks only
 * patch today's buckets), so a screen that writes one and closes would hand
 * back cards that are already done — and a tap on one pays XP and coins
 * again. For writers that can't reach the day view's own hidden set.
 */
export async function closeTasksOnDay(
  queryClient: QueryClient,
  dateKey: string,
  taskIds: ReadonlySet<string>,
): Promise<void> {
  const dayKey = [...historyKeys.all, 'day', dateKey];
  // A read that started before the write must not land on top of the patch.
  await queryClient.cancelQueries({ queryKey: dayKey });
  queryClient.setQueriesData<DayDetail>({ queryKey: dayKey }, (old) =>
    old
      ? {
          ...old,
          openTasks: old.openTasks.filter((task) => !taskIds.has(task.id)),
          laterTasks: old.laterTasks.filter((task) => !taskIds.has(task.id)),
        }
      : old,
  );
  queryClient.invalidateQueries({ queryKey: historyKeys.all });
}

/**
 * For a single local day: the completions logged that day plus the
 * currently-active tasks that haven't been completed for that day yet
 * (retro-logging candidates).
 */
export function useDayDetail(date: Date, weekStart: WeekStart = 'monday') {
  const dayEnd = endOfLocalDay(date);
  const dateKey = dateKeyFromLocal(date);

  return useQuery({
    queryKey: historyKeys.day(dateKey, weekStart),
    queryFn: async (): Promise<DayDetail> => {
      const { data: comps, error: compErr } = await supabase
        .from('task_completion')
        .select(
          'id, task_id, completed_at, xp_granted, coins_granted, total_stars, coin_multiplier, task_completion_sub(sub_id, stars, xp_granted, coins_granted), task:task_id(id, title)',
        )
        .eq('completed_local_date', dateKey)
        .order('completed_at', { ascending: true });
      if (compErr) throw compErr;

      const compRows = (comps ?? []) as unknown as DailyCompletionRow[];

      const completions: DayCompletion[] = compRows.map((c) => {
        const subs: TaskSub[] = (c.task_completion_sub ?? [])
          .map((s) => ({
            sub_id: s.sub_id as SubId,
            stars: Math.max(1, Math.min(5, s.stars)) as TaskSub['stars'],
          }))
          .sort((a, b) => b.stars - a.stars);
        return {
          id: c.id,
          taskId: c.task_id,
          taskTitle: c.task?.title ?? '(deleted task)',
          subs,
          totalStars: c.total_stars ?? subs.reduce((s, x) => s + x.stars, 0),
          xpGranted: c.xp_granted,
          coinsGranted: c.coins_granted,
          coinMultiplier: asCoinMultiplier(c.coin_multiplier),
          completedAt: c.completed_at,
        };
      });

      const completionCountThisDay = new Map<string, number>();
      compRows.forEach((c) => {
        completionCountThisDay.set(
          c.task_id,
          (completionCountThisDay.get(c.task_id) ?? 0) + 1,
        );
      });

      // Every active task, in the user's drag-reorder sort_order (set on the
      // /tasks screen) so the day view follows the home buckets' sequence —
      // created_at is the defensive tiebreaker. Split below: tasks that
      // already existed on the day can be OPEN on it; the ones created
      // later are only loggable (`laterTasks`).
      const { data: tasks, error: taskErr } = await supabase
        .from('task')
        .select('*, task_sub(sub_id, stars)')
        .eq('is_archived', false)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (taskErr) throw taskErr;

      const allRows = (tasks ?? []) as TaskRowFull[];
      const existed = (t: TaskRowFull) =>
        new Date(t.created_at).getTime() <= dayEnd.getTime();
      const taskRows = allRows.filter(existed);

      // Skips for the selected day — tasks the user explicitly opted
      // out of go to the Skipped drawer, not the open list.
      const { data: skipsThisDay, error: skipDayErr } = await supabase
        .from('task_skip')
        .select('task_id')
        .eq('skipped_for', dateKey);
      if (skipDayErr) throw skipDayErr;
      const skippedThisDayIds = new Set(
        (skipsThisDay ?? []).map((s) => s.task_id),
      );

      // One completion on the day closes the practice for that day, for
      // every recurrence type — the same predicate fetchHomeBuckets uses
      // for today, so the two surfaces cannot drift. This used to ask a
      // PERIOD question here ("doneWeek < target"), which is what kept a
      // weekly target-5 practice on the list after it was already logged
      // three times that day.
      const openTasks: TaskWithSubs[] = taskRows
        .map((t) => ({ raw: t, recurrence: parseRecurrence(t.recurrence) }))
        .filter(({ raw, recurrence }) =>
          isOpenOnDay({
            recurrence,
            day: date,
            completionsOnDay: completionCountThisDay.get(raw.id) ?? 0,
            skippedOnDay: skippedThisDayIds.has(raw.id),
          }),
        )
        .map(({ raw, recurrence }) => hydrateTask(raw, recurrence));

      // Hydrate skip rows for the Skipped drawer — reuses the same
      // skippedThisDayIds set already fetched for the openTasks filter.
      const tasksById = new Map(
        taskRows.map((t) => [t.id, hydrateTask(t, parseRecurrence(t.recurrence))]),
      );
      const skipped: TaskWithSubs[] = [];
      for (const id of skippedThisDayIds) {
        const t = tasksById.get(id);
        if (t) skipped.push(t);
      }

      // Created after the day: loggable there, never open (see DayDetail).
      // Skips are looked up across every task, not just the ones that
      // existed — a skip filed on such a day must still hide the card.
      const laterTasks: TaskWithSubs[] = allRows
        .filter(
          (t) =>
            !existed(t) &&
            (completionCountThisDay.get(t.id) ?? 0) === 0 &&
            !skippedThisDayIds.has(t.id),
        )
        .map((t) => hydrateTask(t, parseRecurrence(t.recurrence)));
      for (const id of skippedThisDayIds) {
        if (tasksById.has(id)) continue;
        const raw = allRows.find((t) => t.id === id);
        if (raw) skipped.push(hydrateTask(raw, parseRecurrence(raw.recurrence)));
      }

      const totalXp = completions.reduce((s, c) => s + c.xpGranted, 0);
      const totalCoins = completions.reduce((s, c) => s + c.coinsGranted, 0);

      const measureTotals = await fetchMeasureTotals(
        allRows.some((t) => t.measure_target != null),
        dateKey,
      );

      return {
        dateKey,
        completions,
        openTasks,
        laterTasks,
        skipped,
        totalXp,
        totalCoins,
        measureTotals,
      };
    },
  });
}
