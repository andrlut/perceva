import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  CoinMultiplier,
  DimensionId,
  Recurrence,
  SubId,
  TaskSub,
  TaskTemplateWithSubs,
  TaskType,
  TaskWithSubs,
} from '@/lib/db/types';
import { asAmount, type MeasureFields } from '@/lib/measure';
import { isOpenOnDay, legacyTaskTypeFor, parseRecurrence } from '@/lib/recurrence';
import type { WeekStart } from '@/lib/settings';
import { clockToSql, parseClock } from './aboutMe';
import { supabase } from '@/lib/supabase';
import { SUB_META } from '@/theme/dimensions';
import { asCoinMultiplier, rewardForTaskSubs } from '@/lib/xp';

import { characterKeys, type CharacterWithProfile } from './character';
import { historyKeys } from './history';
import { presenceKeys } from './presence';
import { questKeys } from './quests';

export const taskKeys = {
  all: ['tasks'] as const,
  pending: () => [...taskKeys.all, 'pending'] as const,
  /** All non-archived tasks the user owns — full list for the Manage hub. */
  active: () => [...taskKeys.all, 'active'] as const,
  /** Archived tasks — the Manage hub's restore / delete section. */
  archived: () => [...taskKeys.all, 'archived'] as const,
  detail: (id: string) => [...taskKeys.all, 'detail', id] as const,
  templates: () => [...taskKeys.all, 'templates'] as const,
  templatesBySub: (subId: SubId) =>
    [...taskKeys.all, 'templates', 'sub', subId] as const,
};

export interface TaskFormInput {
  title: string;
  description: string | null;
  task_type: TaskType;
  recurrence: Recurrence;
  target_count: number;
  /** N sub allocations, sum of stars 1..5 (DB-enforced via set_task_subs). */
  subs: TaskSub[];
  /** Optional Ionicons name override — null means auto-derive from
   *  primary sub at render time. */
  icon: string | null;
  /** Coins relative to XP (0 / 0.5 / 1 / 2) — the practice's default. */
  coin_multiplier: CoinMultiplier;
  /** Stars of a coins-only practice (`subs` empty); null otherwise. */
  coin_stars: TaskSub['stars'] | null;
  /** The practice's reminder as local "HH:MM", or null for none. */
  reminder_time: string | null;
  /** Prática medida: the daily target, or null for a yes/no practice. */
  measure: { target: number; unit: string; step: number | null } | null;
}

// ─── Row shapes coming from PostgREST ────────────────────────────────────

interface TaskSubRow {
  sub_id: string;
  stars: number;
}

interface TaskRow {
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
  icon: string | null;
  coin_multiplier: number | string | null;
  coin_stars: number | null;
  /** Postgres `time` ("HH:MM:SS"). Absent on a server that has not got the
   *  column yet, which reads as "no reminder". */
  reminder_time?: string | null;
  /** Postgres `numeric`. Absent on a server without the columns yet, which
   *  reads as a yes/no practice. */
  measure_target?: number | string | null;
  measure_unit?: string | null;
  measure_step?: number | string | null;
  task_sub: TaskSubRow[] | null;
}

interface TaskTemplateRow {
  id: string;
  title: string;
  description: string | null;
  task_type: TaskType;
  recurrence: unknown;
  target_count: number;
  sort_order: number;
  icon: string | null;
  task_template_sub: TaskSubRow[] | null;
}

/** Resolve a sub's parent dim. Throws on unknown sub — should be impossible
 *  given the DB FK + NOT NULL constraint, but loud failure beats silent
 *  miscategorization. */
export function dimensionForSub(subId: SubId): DimensionId {
  const meta = SUB_META[subId];
  if (!meta) throw new Error(`Unknown sub_id: ${subId}`);
  return meta.dimensionId;
}

/** Sort sub allocations by stars desc, then by sub_id asc as a stable
 *  tiebreaker. (Alphabetic label sort would have to bind to a locale; we
 *  don't need locale-correct ordering for what is a UI-level disambiguation.) */
function sortSubs(subs: TaskSub[]): TaskSub[] {
  return [...subs].sort((a, b) => {
    if (a.stars !== b.stars) return b.stars - a.stars;
    return a.sub_id.localeCompare(b.sub_id);
  });
}

function pickPrimary(subs: TaskSub[]): SubId {
  // Caller should ensure at least one sub. Fallback to first SubId in catalog
  // would mask a bug, so throw instead.
  if (subs.length === 0) throw new Error('Task has no subs');
  return subs[0]!.sub_id;
}

/** coin_stars from the row, clamped to 1..5; null stays null. */
/** Postgres `time` ("21:00:00") → the "HH:MM" the app works with. Anything
 *  that is not a valid time of day reads as no reminder. */
export function asReminderTime(v: string | null | undefined): string | null {
  return clockToSql(parseClock(v));
}

/** The three measure columns of a row. A target with no unit (or the other
 *  way round) cannot be stored, and is read as "not measured" all the same. */
export function measureFromRow(row: {
  measure_target?: number | string | null;
  measure_unit?: string | null;
  measure_step?: number | string | null;
}): MeasureFields {
  const target = asAmount(row.measure_target);
  const unit = row.measure_unit?.trim() || null;
  if (target == null || unit == null) {
    return { measure_target: null, measure_unit: null, measure_step: null };
  }
  return { measure_target: target, measure_unit: unit, measure_step: asAmount(row.measure_step) };
}

export function asStars(v: number | null | undefined): TaskSub['stars'] | null {
  if (v == null) return null;
  return Math.max(1, Math.min(5, Math.round(v))) as TaskSub['stars'];
}

function mapTaskRow(t: TaskRow): TaskWithSubs {
  const rawSubs: TaskSub[] = (t.task_sub ?? []).map((r) => ({
    sub_id: r.sub_id as SubId,
    stars: Math.max(1, Math.min(5, r.stars)) as TaskSub['stars'],
  }));
  const subs = sortSubs(rawSubs);
  const primarySub = subs.length > 0 ? pickPrimary(subs) : ('sleep' as SubId);
  const totalStars = subs.reduce((s, x) => s + x.stars, 0);
  return {
    id: t.id,
    character_id: t.character_id,
    title: t.title,
    description: t.description,
    task_type: t.task_type,
    recurrence: parseRecurrence(t.recurrence),
    target_count: t.target_count ?? 1,
    is_archived: t.is_archived,
    created_at: t.created_at,
    updated_at: t.updated_at,
    template_id: t.template_id,
    reminder_time: asReminderTime(t.reminder_time),
    ...measureFromRow(t),
    icon: t.icon,
    coin_multiplier: asCoinMultiplier(t.coin_multiplier),
    coin_stars: asStars(t.coin_stars),
    subs,
    primary_sub_id: primarySub,
    primary_dimension_id: dimensionForSub(primarySub),
    total_stars: totalStars,
  };
}

function mapTaskTemplateRow(t: TaskTemplateRow): TaskTemplateWithSubs {
  const rawSubs: TaskSub[] = (t.task_template_sub ?? []).map((r) => ({
    sub_id: r.sub_id as SubId,
    stars: Math.max(1, Math.min(5, r.stars)) as TaskSub['stars'],
  }));
  const subs = sortSubs(rawSubs);
  const primarySub = subs.length > 0 ? pickPrimary(subs) : ('sleep' as SubId);
  const totalStars = subs.reduce((s, x) => s + x.stars, 0);
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    task_type: t.task_type,
    recurrence: parseRecurrence(t.recurrence),
    target_count: t.target_count ?? 1,
    sort_order: t.sort_order,
    icon: t.icon,
    subs,
    primary_sub_id: primarySub,
    primary_dimension_id: dimensionForSub(primarySub),
    total_stars: totalStars,
  };
}

// ─── Home buckets ────────────────────────────────────────────────────────

export interface TodayCompletedEntry {
  task: TaskWithSubs;
  /** Total completions logged today (≥ 1). */
  count: number;
  /** Most recent completion id — used by undo. */
  latestCompletionId: string;
  /** Sum of XP/coins across today's completions of this task. */
  totalXp: number;
  totalCoins: number;
}

export interface TodayActivity {
  /** Tasks the user logged at least one completion for today. */
  completed: TodayCompletedEntry[];
  /** Tasks explicitly skipped today. */
  skipped: TaskWithSubs[];
}

export interface HomeBuckets {
  /**
   * The "Hoje" list: every practice scheduled for today with zero
   * completions today and no skip today — decided by `isOpenOnDay`, the
   * same predicate `useDayDetail` applies to any other day.
   *
   * `target_count` deliberately plays no part: one completion closes the
   * practice for the day and extra reps go through the completed drawer's
   * "+1". The period target is carried by the SCHEDULE (a Mon–Fri practice
   * presents itself five times a week), never by re-listing a card on a day
   * it was already done.
   */
  today: TaskWithSubs[];
  /** Roll-up of "what happened today" — feeds the drawer at the bottom. */
  todayActivity: TodayActivity;
  /**
   * Every non-archived practice that has a reminder, scheduled today or not:
   * what the notification layer arms from (lib/notifications/taskReminders).
   * Whether TODAY's reminder still applies is read off `today` above, so an
   * optimistic completion or skip silences it in the same frame.
   */
  reminderTasks: TaskWithSubs[];
}


/** Local YYYY-MM-DD for `d`. Never `toISOString().slice(0, 10)` — that is
 *  the UTC day, which is off by one for any evening east of Greenwich.
 *  `task_skip.skipped_for` and `task_completion.completed_local_date` both
 *  store the *local* calendar day, so every key we compare against them
 *  has to be built from the local components. */
function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local YYYY-MM-DD for the device's "today". */
function todayLocalDateKey(): string {
  return localDateKey(new Date());
}

/**
 * The buckets query, as options: Home reads it through `useHomeBuckets`, and
 * the practice reminders (lib/notifications/useTaskReminders) observe the
 * SAME cache entry. One fetch feeds both. `dayKey` is the local day the
 * entry is for — a caller that outlives a midnight passes its own.
 */
export function homeBucketsQueryOptions(
  weekStart: WeekStart = 'monday',
  dayKey: string = todayLocalDateKey(),
) {
  return {
    queryKey: [...taskKeys.pending(), weekStart, dayKey] as const,
    queryFn: () => fetchHomeBuckets(),
  };
}

async function fetchHomeBuckets(): Promise<HomeBuckets> {
  const today = new Date();
  // Counts below range on `completed_local_date`, NOT on `completed_at`.
  // The two disagree for every row written before the column existed
  // (backfilled as the UTC day) and for anything logged near midnight, and
  // useDayDetail in lib/api/history.ts keys the calendar off the local
  // column. Both hooks answer "was this done on day D?" and must count the
  // same rows, or Home and History contradict each other on the same task.
  const todayKey = todayLocalDateKey();

  const { data: tasks, error: taskErr } = await supabase
    .from('task')
    .select('*, task_sub(sub_id, stars)')
    .eq('is_archived', false)
    // User-controlled order via /tasks Alocadas drag-reorder. Matches
    // useActiveTasks so the home Today buckets render in the same
    // sequence the user set on the Manage screen. created_at is the
    // defensive tiebreaker for rows that share a sort_order.
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
  if (taskErr) throw taskErr;

  const allTasks = ((tasks ?? []) as TaskRow[]).map(mapTaskRow);

  const { data: completionsToday, error: compErr } = await supabase
    .from('task_completion')
    .select('id, task_id, xp_granted, coins_granted')
    .eq('completed_local_date', todayKey)
    .order('completed_at', { ascending: false });
  if (compErr) throw compErr;
  const doneToday = new Map<string, number>();
  // Drawer-data: latest completion id (first row, since desc order),
  // count, and per-task XP/coin sums for the day.
  const todayCompletionData = new Map<
    string,
    { latestId: string; xp: number; coins: number }
  >();
  (completionsToday ?? []).forEach((c) => {
    doneToday.set(c.task_id, (doneToday.get(c.task_id) ?? 0) + 1);
    const cur = todayCompletionData.get(c.task_id);
    if (cur) {
      cur.xp += c.xp_granted;
      cur.coins += c.coins_granted;
    } else {
      todayCompletionData.set(c.task_id, {
        latestId: c.id,
        xp: c.xp_granted,
        coins: c.coins_granted,
      });
    }
  });

  // Today's explicit skips — used to hide tasks the user opted out of.
  // Skips no longer shrink a period target: they remove the practice from
  // that ONE day, exactly as they do on every other day in useDayDetail.
  const { data: skipsToday, error: skipTodayErr } = await supabase
    .from('task_skip')
    .select('task_id')
    .eq('skipped_for', todayKey);
  if (skipTodayErr) throw skipTodayErr;
  const skippedToday = new Set((skipsToday ?? []).map((s) => s.task_id));

  const buckets: HomeBuckets = {
    today: [],
    todayActivity: { completed: [], skipped: [] },
    reminderTasks: allTasks.filter((t) => t.reminder_time != null),
  };

  // Build today activity drawer data first — relies on allTasks for hydration.
  const tasksById = new Map(allTasks.map((t) => [t.id, t]));
  for (const [taskId, data] of todayCompletionData.entries()) {
    const task = tasksById.get(taskId);
    if (!task) continue;
    buckets.todayActivity.completed.push({
      task,
      count: doneToday.get(taskId) ?? 1,
      latestCompletionId: data.latestId,
      totalXp: data.xp,
      totalCoins: data.coins,
    });
  }
  for (const skippedId of skippedToday) {
    const task = tasksById.get(skippedId);
    if (task) buckets.todayActivity.skipped.push(task);
  }

  // ONE predicate decides "still open today", and useDayDetail applies the
  // very same one to every other day — so Home and the Calendar can never
  // again disagree about the same practice on the same date.
  //
  // Unscheduled weekly/monthly (no weekday / no day-of-month) are false by
  // construction: isScheduledOn returns false for them, so they never reach
  // Hoje and live only on "Todas as práticas" / Gerenciar. That keeps Hoje a
  // short, clearable list — the thing the day-cleared ritual depends on.
  for (const t of allTasks) {
    if (
      !isOpenOnDay({
        recurrence: t.recurrence,
        day: today,
        completionsOnDay: doneToday.get(t.id) ?? 0,
        skippedOnDay: skippedToday.has(t.id),
      })
    ) {
      continue;
    }
    buckets.today.push(t);
  }

  return buckets;
}

export function useHomeBuckets(weekStart: WeekStart = 'monday') {
  // `weekStart` no longer changes what the buckets contain (the open rule is
  // per-day, not per-period) but stays in the key so existing cache entries
  // don't collide. The local-day segment is what matters now: without it the
  // cache would still answer "today" with yesterday's list after midnight.
  return useQuery(homeBucketsQueryOptions(weekStart));
}

/** All non-archived tasks for the current user, ordered by creation. */
export function useActiveTasks() {
  return useQuery({
    queryKey: taskKeys.active(),
    queryFn: async (): Promise<TaskWithSubs[]> => {
      const { data, error } = await supabase
        .from('task')
        .select('*, task_sub(sub_id, stars)')
        .eq('is_archived', false)
        // sort_order is the user-controlled order set via drag-reorder
        // on the Manage screen's Mine tab. created_at is the tiebreaker
        // for tasks that share a sort_order (shouldn't happen after the
        // backfill, but defensive).
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as TaskRow[]).map(mapTaskRow);
    },
  });
}

/** Archived (soft-deleted) tasks, most recently archived first. */
export function useArchivedTasks() {
  return useQuery({
    queryKey: taskKeys.archived(),
    queryFn: async (): Promise<TaskWithSubs[]> => {
      const { data, error } = await supabase
        .from('task')
        .select('*, task_sub(sub_id, stars)')
        .eq('is_archived', true)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as TaskRow[]).map(mapTaskRow);
    },
  });
}

/**
 * Partner-campaign progress (`partnerKeys.statuses()` in ./partners —
 * spelled out so the import stays one-way, partners → tasks). The server
 * counts the campaign streak from the adopted practice's completions and
 * skips, and `adopted` from the task row, so every mutation below that
 * touches either busts it.
 */
const PARTNER_STATUS_KEY = ['partners', 'status'] as const;

/**
 * Everything a completion created or undone can change: the day's lists,
 * XP and coins, history, quests, the partner card. One list for every writer
 * of completions (complete_task here, log_task_measure in ./measure).
 */
export function invalidateCompletionSurfaces(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
  queryClient.invalidateQueries({ queryKey: characterKeys.me() });
  queryClient.invalidateQueries({ queryKey: historyKeys.all });
  // The whole quests namespace (active + standalone progress hooks like
  // useSubStarsProgress) — completing a task can move the star count for
  // any accumulate_sub_stars quest the sub touches.
  queryClient.invalidateQueries({ queryKey: questKeys.all });
  queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
  // A conclusão acende o dia (e paga o registro) por gatilho no banco.
  queryClient.invalidateQueries({ queryKey: presenceKeys.all });
}

/**
 * Every cache that renders the task TABLE, busted together. Any task
 * create / edit / archive / restore / delete / re-schedule must call this:
 * Home's buckets and the Manage lists are obvious, but the History
 * day-detail (`historyKeys`) ALSO reads `task` to build a day's open list
 * — "Todas as práticas" and the Calendar day view pull their open lists
 * from it, so a new or re-scheduled practice never showed up there until
 * something else happened to refetch history.
 */
export function invalidateTaskSurfaces(queryClient: QueryClient, taskId?: string) {
  queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
  queryClient.invalidateQueries({ queryKey: taskKeys.active() });
  queryClient.invalidateQueries({ queryKey: taskKeys.archived() });
  queryClient.invalidateQueries({ queryKey: historyKeys.all });
  queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
  if (taskId) queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
}

/** Same floor/ceiling the form applies (1..99 per period). */
function clampTargetCount(n: number): number {
  return Math.max(1, Math.min(99, Math.round(n) || 1));
}

/** The list in `orderedIds` order; anything the caller left out keeps
 *  its previous relative order at the tail. */
function reorderById(list: TaskWithSubs[], orderedIds: string[]): TaskWithSubs[] {
  const byId = new Map(list.map((t) => [t.id, t]));
  const next = orderedIds
    .map((id) => byId.get(id))
    .filter((t): t is TaskWithSubs => !!t);
  const seen = new Set(orderedIds);
  for (const t of list) {
    if (!seen.has(t.id)) next.push(t);
  }
  return next;
}

/**
 * Change only WHEN a practice happens — the Manage screen's drag across
 * groups. Periodicity edits keep the template link by product convention
 * (see task-form's `breaksTemplateLink`), so this touches nothing else.
 *
 * `orderedIds` (optional) is the global order the drop implied; it is
 * written by `reorder_tasks` right after the update, and applied in the
 * SAME optimistic frame: the row lands in its new group at the slot the
 * finger left it, once, instead of first at its old sort position and
 * then hopping one round-trip later. One rollback covers both.
 */
export function useSetTaskRecurrence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      taskId: string;
      recurrence: Recurrence;
      targetCount: number;
      orderedIds?: string[];
    }) => {
      const targetCount = clampTargetCount(params.targetCount);
      const { error } = await supabase
        .from('task')
        .update({
          task_type: legacyTaskTypeFor(params.recurrence),
          recurrence: params.recurrence,
          target_count: targetCount,
        })
        .eq('id', params.taskId);
      if (error) throw error;
      if (params.orderedIds && params.orderedIds.length > 0) {
        // The reschedule is the change that matters and it has committed;
        // a failed order write must not roll it back in the cache and tell
        // the user the save failed. onSettled's refetch converges the
        // order to whatever the server holds.
        const { error: orderErr } = await supabase.rpc('reorder_tasks', {
          p_ids: params.orderedIds,
        });
        if (orderErr) console.warn('[reorder_tasks] after reschedule failed', orderErr);
      }
    },
    onMutate: async (params) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.active() });
      const prev = queryClient.getQueryData<TaskWithSubs[]>(taskKeys.active());
      if (prev) {
        const patched = prev.map((t) =>
          t.id === params.taskId
            ? {
                ...t,
                task_type: legacyTaskTypeFor(params.recurrence),
                recurrence: params.recurrence,
                target_count: clampTargetCount(params.targetCount),
              }
            : t,
        );
        queryClient.setQueryData<TaskWithSubs[]>(
          taskKeys.active(),
          params.orderedIds ? reorderById(patched, params.orderedIds) : patched,
        );
      }
      return { prev };
    },
    onError: (_err, _params, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(taskKeys.active(), ctx.prev);
    },
    onSettled: (_data, _err, params) => {
      invalidateTaskSurfaces(queryClient, params.taskId);
    },
  });
}

/** Bring an archived task back. The server re-checks the free-tier cap on
 *  this transition (same trigger as create), so a free user can't dodge
 *  the limit by archive → create → restore. */
export function useRestoreTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (taskId: string) => {
      const { error } = await supabase
        .from('task')
        .update({ is_archived: false })
        .eq('id', taskId);
      if (error) throw error;
    },
    onSuccess: (_data, taskId) => {
      invalidateTaskSurfaces(queryClient, taskId);
    },
  });
}

/**
 * Hard delete via RPC, archived practices only. Since 2026-10-15 (owner,
 * option A) its completion history goes with it — cascade — while the XP and
 * coins it already paid stay on the character. The server still refuses a
 * practice linked to a quest; its error is a stable English phrase the
 * screen maps to localized copy.
 */
export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (taskId: string) => {
      const { error } = await supabase.rpc('delete_task', { p_task_id: taskId });
      if (error) throw error;
    },
    onSuccess: (_data, taskId) => {
      invalidateTaskSurfaces(queryClient, taskId);
    },
  });
}

/**
 * Batch reorder the user's active tasks. Pass the full active list in
 * the order the user wants — sort_order is rewritten 1..N server-side.
 * Optimistic: we update the cached active list immediately so the drag
 * feels weightless, then reconcile on settle.
 *
 * Mirrors `useReorderRewards` — same RPC shape (`reorder_tasks(uuid[])`),
 * same optimistic + rollback pattern.
 */
export function useReorderTasks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (orderedIds: string[]) => {
      const { error } = await supabase.rpc('reorder_tasks', {
        p_ids: orderedIds,
      });
      if (error) throw error;
    },
    onMutate: async (orderedIds) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.active() });
      const prev = queryClient.getQueryData<TaskWithSubs[]>(taskKeys.active());
      if (prev) {
        queryClient.setQueryData<TaskWithSubs[]>(
          taskKeys.active(),
          reorderById(prev, orderedIds),
        );
      }
      return { prev };
    },
    onError: (_err, _ids, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(taskKeys.active(), ctx.prev);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.active() });
      queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
      // History day-detail also pulls tasks from the same table — bust
      // its cache so a reorder done on the Manage screen shows up next
      // time the user opens a past day.
      queryClient.invalidateQueries({ queryKey: ['history'] });
    },
  });
}

// ─── Completion ──────────────────────────────────────────────────────────

export interface CompleteTaskResult {
  completion_id: string;
  xp_granted: number;
  coins_granted: number;
  total_stars: number;
}

/**
 * complete_task RPC — fans out per sub. Optional sub_overrides lets the
 * user adjust per-sub stars at completion time (long-press popup). When
 * omitted, the task's default subs apply.
 *
 * Optimistic update: we drop the task from the buckets cache (single-target
 * only — multi-target tasks need a refetch) and bump character XP by the
 * computed total. Per-dim XP is bumped per sub.
 *
 * `times` (the long-press sheet's "quantas vezes", default 1) logs the same
 * completion N times — N rows, each undoable on its own — by calling
 * complete_task N times in sequence. Something done in amounts ("1% da
 * renda investido" × 10) is N units of one practice, not a bigger star.
 * The one-tap check never passes it.
 */
export function useCompleteTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      task: TaskWithSubs;
      /** Snapshot of the subs used for this completion (defaults to task.subs). */
      subs: TaskSub[];
      completedAt?: string;
      completedLocalDate?: string;
      /** Coins for THIS log relative to its XP. Omitted → the practice's
       *  default, resolved server-side (authoritative even when this
       *  client's copy of the task is stale). */
      coinMultiplier?: CoinMultiplier;
      /** How many times to log it (default 1). See the header. */
      times?: number;
      /** Coins-only practice: the stars for THIS log. Omitted → the
       *  practice's coin_stars, resolved server-side. */
      coinStars?: number;
    }): Promise<CompleteTaskResult> => {
      const times = Math.max(1, Math.floor(params.times ?? 1));
      const localDate = params.completedLocalDate ?? todayLocalDateKey();
      let total: CompleteTaskResult | null = null;
      // Sequential, not parallel: each call reads the target/period state
      // the previous one wrote.
      for (let i = 0; i < times; i += 1) {
        const { data, error } = await supabase.rpc('complete_task', {
          p_task_id: params.task.id,
          ...(params.completedAt ? { p_completed_at: params.completedAt } : {}),
          p_local_date: localDate,
          p_sub_overrides: params.subs.map((s) => ({
            sub_id: s.sub_id,
            stars: s.stars,
          })),
          ...(params.coinMultiplier !== undefined
            ? { p_coin_multiplier: params.coinMultiplier }
            : {}),
          ...(params.coinStars !== undefined ? { p_coin_stars: params.coinStars } : {}),
        });
        if (error) throw error;
        const r = data as CompleteTaskResult;
        total = total
          ? {
              completion_id: r.completion_id,
              xp_granted: total.xp_granted + r.xp_granted,
              coins_granted: total.coins_granted + r.coins_granted,
              total_stars: total.total_stars + r.total_stars,
            }
          : r;
      }
      return total as CompleteTaskResult;
    },

    onMutate: async (params) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: taskKeys.pending() }),
        queryClient.cancelQueries({ queryKey: characterKeys.me() }),
      ]);

      // The live buckets query is keyed [...taskKeys.pending(), weekStart]
      // (see useHomeBuckets), so an exact-key getQueryData(taskKeys.pending())
      // would never match it. getQueriesData/setQueriesData prefix-match
      // every weekStart variant; the snapshot keeps [key, data] pairs so
      // rollback can restore each entry.
      const prevBuckets = queryClient.getQueriesData<HomeBuckets>({
        queryKey: taskKeys.pending(),
      });
      const prevChar = queryClient.getQueryData<CharacterWithProfile>(characterKeys.me());

      const reward = rewardForTaskSubs(
        params.subs,
        params.coinMultiplier ?? params.task.coin_multiplier,
        params.coinStars ?? params.task.coin_stars,
      );
      const times = Math.max(1, Math.floor(params.times ?? 1));

      // Optimistic removal from "pending today" on any live tap (no
      // completedAt). The Home open list drops a task after its FIRST
      // completion of the day regardless of target_count — filterActedToday
      // does exactly that on the refetch frame, and extra reps happen via
      // the completed drawer's "+", so removing multi-target tasks here too
      // matches the settled state. Without this they lingered on the card
      // until the (now heavier, multi-query) refetch landed, reading as
      // "it didn't disappear" (e.g. a 5×/week "Trabalho"). The day-cleared
      // celebration is separately gated on the settled frame (isPending /
      // isFetching), so an early-empty `today` can't misfire it.
      const isLive = !params.completedAt;
      const t = params.task;
      if (isLive) {
        const removeFrom = (arr: TaskWithSubs[]) => arr.filter((x) => x.id !== t.id);
        // Preserve todayActivity as-is — onSettled refetch will rebuild
        // it with the new completion. Optimistic only handles "card
        // disappeared" feedback, drawer doesn't need to react instantly.
        queryClient.setQueriesData<HomeBuckets>(
          { queryKey: taskKeys.pending() },
          (old) =>
            old
              ? {
                  ...old,
                  today: removeFrom(old.today),
                }
              : old,
        );
      }

      if (prevChar) {
        // Bump per-dim XP by summing the subs that map to each dim.
        const dimDelta = new Map<DimensionId, number>();
        for (const ps of reward.perSub) {
          const dim = dimensionForSub(ps.sub_id);
          dimDelta.set(dim, (dimDelta.get(dim) ?? 0) + ps.xp * times);
        }
        queryClient.setQueryData<CharacterWithProfile>(characterKeys.me(), {
          ...prevChar,
          character: {
            ...prevChar.character,
            total_xp: prevChar.character.total_xp + reward.total.xp * times,
            coins: prevChar.character.coins + reward.total.coins * times,
          },
          dimensions: prevChar.dimensions.map((d) => {
            const delta = dimDelta.get(d.dimension_id) ?? 0;
            return delta === 0 ? d : { ...d, xp: d.xp + delta };
          }),
        });
      }

      return { prevBuckets, prevChar };
    },

    onError: (_err, _params, ctx) => {
      // Restore every snapshotted buckets variant (one per weekStart key).
      if (ctx?.prevBuckets) {
        for (const [key, data] of ctx.prevBuckets) {
          queryClient.setQueryData(key, data);
        }
      }
      if (ctx?.prevChar) queryClient.setQueryData(characterKeys.me(), ctx.prevChar);
    },

    onSettled: () => invalidateCompletionSurfaces(queryClient),
  });
}

// ─── Skip ────────────────────────────────────────────────────────────────

/**
 * Optimistically drop the given task ids from the live "pending" buckets
 * (today) across every keyed cache entry. Crucially LEAVES
 * todayActivity untouched so ringDone stays server-truth until the refetch
 * frame — the same invariant useCompleteTask relies on for the once-per-day
 * day-cleared celebration. Shared by the single + bulk skip mutations.
 */
function dropTasksFromPendingBuckets(
  queryClient: QueryClient,
  taskIds: Set<string>,
) {
  const removeFrom = (arr: TaskWithSubs[]) =>
    arr.filter((x) => !taskIds.has(x.id));
  queryClient.setQueriesData<HomeBuckets>(
    { queryKey: taskKeys.pending() },
    (old) =>
      old
        ? {
            ...old,
            today: removeFrom(old.today),
          }
        : old,
  );
}

/** Skip a task for a local date (defaults to today). Removes it from that
 *  ONE day's open list without logging a completion. No XP involved. */
export function useSkipTaskToday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: { taskId: string; date?: string }) => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) throw userErr;
      const userId = userData.user?.id;
      if (!userId) throw new Error('Not authenticated');
      const { error } = await supabase.from('task_skip').upsert(
        {
          task_id: params.taskId,
          character_id: userId,
          skipped_for: params.date ?? todayLocalDateKey(),
        },
        { onConflict: 'task_id,skipped_for' },
      );
      if (error) throw error;
    },
    // Optimistic removal — without it the swiped card springs BACK into
    // place and only vanishes one network round-trip later, so clearing
    // several practices in a row flickers and feels broken (the real
    // skip-velocity bottleneck). Snapshot every weekStart variant for
    // rollback; drop the task immediately; reconcile on settle.
    onMutate: async (params) => {
      // Optimistic removal applies to TODAY's live buckets only — a dated
      // (past-day) skip must not strip the task from today's list.
      if (params.date) return { prevBuckets: undefined };
      await queryClient.cancelQueries({ queryKey: taskKeys.pending() });
      const prevBuckets = queryClient.getQueriesData<HomeBuckets>({
        queryKey: taskKeys.pending(),
      });
      dropTasksFromPendingBuckets(queryClient, new Set([params.taskId]));
      return { prevBuckets };
    },
    onError: (_err, _params, ctx) => {
      if (ctx?.prevBuckets) {
        for (const [key, data] of ctx.prevBuckets) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
      // The Home day-view reads a past day's skips from the History day
      // cache — refresh it so a dated skip moves the card to the drawer.
      queryClient.invalidateQueries({ queryKey: historyKeys.all });
      queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
    },
  });
}

/**
 * Bulk skip — "Fechar o dia": skip every remaining today practice in one
 * shot. A single array upsert (not N looped round-trips) + one
 * invalidation. Reuses the same optimistic removal so the Hoje list
 * empties in one frame, which lets the EXISTING day-cleared celebration
 * fire (remaining → 0). Because the skipped tasks were DUE today, ringDone
 * increments on the refetch frame, so the ringDone > 0 celebration guard
 * holds. No new RPC needed — the array upsert is atomic enough.
 */
export function useSkipTasksBulk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: { taskIds: string[]; date?: string }) => {
      if (params.taskIds.length === 0) return;
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) throw userErr;
      const userId = userData.user?.id;
      if (!userId) throw new Error('Not authenticated');
      const skippedFor = params.date ?? todayLocalDateKey();
      const rows = params.taskIds.map((id) => ({
        task_id: id,
        character_id: userId,
        skipped_for: skippedFor,
      }));
      const { error } = await supabase
        .from('task_skip')
        .upsert(rows, { onConflict: 'task_id,skipped_for' });
      if (error) throw error;
    },
    onMutate: async (params) => {
      // Same rule as the single skip: a dated (past-day) bulk close must
      // not strip today's list. The caller hides those cards itself.
      if (params.date) return { prevBuckets: undefined };
      await queryClient.cancelQueries({ queryKey: taskKeys.pending() });
      const prevBuckets = queryClient.getQueriesData<HomeBuckets>({
        queryKey: taskKeys.pending(),
      });
      dropTasksFromPendingBuckets(queryClient, new Set(params.taskIds));
      return { prevBuckets };
    },
    onError: (_err, _params, ctx) => {
      if (ctx?.prevBuckets) {
        for (const [key, data] of ctx.prevBuckets) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
      // The Home day-view and the Calendar both read the day through
      // historyKeys — without this a past-day bulk close never lands.
      queryClient.invalidateQueries({ queryKey: historyKeys.all });
      queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
    },
  });
}

/** Undo a skip — reverses useSkipTaskToday. */
export function useUnskipTaskToday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: { taskId: string; date?: string }) => {
      const { error } = await supabase
        .from('task_skip')
        .delete()
        .eq('task_id', params.taskId)
        .eq('skipped_for', params.date ?? todayLocalDateKey());
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
      // Past-day unskip: refresh the History day cache the Home day-view
      // reads, so the card leaves the Skipped drawer.
      queryClient.invalidateQueries({ queryKey: historyKeys.all });
      queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
    },
  });
}

// ─── CRUD ────────────────────────────────────────────────────────────────

export function useTask(id: string | null | undefined) {
  return useQuery({
    queryKey: id ? taskKeys.detail(id) : ['tasks', 'detail', 'none'],
    enabled: !!id,
    queryFn: async (): Promise<TaskWithSubs | null> => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('task')
        .select('*, task_sub(sub_id, stars)')
        .eq('id', id)
        .single();
      if (error) throw error;
      return mapTaskRow(data as TaskRow);
    },
  });
}

/**
 * One practice by id, archived or not, read fresh on every mount; null when
 * it no longer exists (deleted). For a screen that must not act on a cached
 * copy (Comer bem's switch-on restores the archived practice it pinned).
 */
export function useTaskLookup(id: string | null) {
  return useQuery({
    queryKey: id ? [...taskKeys.detail(id), 'lookup'] : ['tasks', 'detail', 'none', 'lookup'],
    enabled: !!id,
    staleTime: 0,
    refetchOnMount: 'always',
    // One fresh read per visit is the point; a refetch on focus or reconnect
    // only churns the screen that waits on it.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async (): Promise<TaskWithSubs | null> => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('task')
        .select('*, task_sub(sub_id, stars)')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data ? mapTaskRow(data as TaskRow) : null;
    },
  });
}

/** The form's measure → the three columns (all null for a yes/no practice:
 *  the table's check constraint wants them to move together). */
function measureColumns(measure: TaskFormInput['measure']) {
  return {
    measure_target: measure?.target ?? null,
    measure_unit: measure?.unit ?? null,
    measure_step: measure?.step ?? null,
  };
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: TaskFormInput): Promise<string> => {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr) throw userErr;
      const userId = userData.user?.id;
      if (!userId) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('task')
        .insert({
          character_id: userId,
          title: input.title,
          description: input.description,
          task_type: input.task_type,
          recurrence: input.recurrence,
          target_count: input.target_count,
          icon: input.icon,
          coin_multiplier: input.coin_multiplier,
          coin_stars: input.coin_stars,
          // Sent only when set: a practice with no reminder writes exactly
          // what it wrote before the column existed.
          ...(input.reminder_time != null ? { reminder_time: input.reminder_time } : {}),
          ...(input.measure != null ? measureColumns(input.measure) : {}),
        })
        .select('id')
        .single();
      if (error) throw error;
      const taskId = (data as { id: string }).id;

      const { error: subsErr } = await supabase.rpc('set_task_subs', {
        p_task_id: taskId,
        p_subs: input.subs.map((s) => ({ sub_id: s.sub_id, stars: s.stars })),
      });
      if (subsErr) throw subsErr;

      return taskId;
    },
    onSuccess: (taskId) => {
      invalidateTaskSurfaces(queryClient, taskId);
    },
  });
}

/** Extended update input. When `dropTemplateLink` is true, the underlying
 *  UPDATE also nulls out `task.template_id` — used when the user has edited
 *  title/description/subs of a template-adopted task, which by product
 *  convention converts the task into a truly custom one (and, when free-tier
 *  limits land, counts the custom slot toward the limit). */
export interface TaskUpdateInput extends TaskFormInput {
  dropTemplateLink?: boolean;
  /** True when the reminder differs from what the practice had on load. */
  reminderChanged?: boolean;
  /** True when target, unit or step differ from what the practice had. */
  measureChanged?: boolean;
}

export function useUpdateTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: TaskUpdateInput) => {
      const patch: Record<string, unknown> = {
        title: input.title,
        description: input.description,
        task_type: input.task_type,
        recurrence: input.recurrence,
        target_count: input.target_count,
        icon: input.icon,
        coin_multiplier: input.coin_multiplier,
        // Written BEFORE set_task_subs: an empty sub list is only accepted
        // once the practice carries its coin stars.
        coin_stars: input.coin_stars,
      };
      // Written only when the form changed it (see TaskUpdateInput): an edit
      // that never touched the reminder leaves the column alone.
      if (input.reminderChanged) {
        patch.reminder_time = input.reminder_time;
      }
      // Same rule for the measure: all three columns together, or none.
      if (input.measureChanged) {
        Object.assign(patch, measureColumns(input.measure));
      }
      if (input.dropTemplateLink) {
        patch.template_id = null;
      }
      const { error } = await supabase
        .from('task')
        .update(patch)
        .eq('id', taskId);
      if (error) throw error;

      const { error: subsErr } = await supabase.rpc('set_task_subs', {
        p_task_id: taskId,
        p_subs: input.subs.map((s) => ({ sub_id: s.sub_id, stars: s.stars })),
      });
      if (subsErr) throw subsErr;
    },
    onSuccess: () => {
      invalidateTaskSurfaces(queryClient, taskId);
    },
  });
}

export interface UndoCompletionResult {
  xp_returned: number;
  coins_returned: number;
}

export function useUndoCompletion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (completionId: string): Promise<UndoCompletionResult> => {
      const { data, error } = await supabase.rpc('delete_task_completion', {
        p_completion_id: completionId,
      });
      if (error) throw error;
      return data as UndoCompletionResult;
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
      queryClient.invalidateQueries({ queryKey: characterKeys.me() });
      queryClient.invalidateQueries({ queryKey: historyKeys.all });
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
      queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
      queryClient.invalidateQueries({ queryKey: presenceKeys.all });
    },
  });
}

export function useArchiveTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (taskId: string) => {
      const { error } = await supabase
        .from('task')
        .update({ is_archived: true })
        .eq('id', taskId);
      if (error) throw error;
    },
    onSuccess: (_data, taskId) => {
      invalidateTaskSurfaces(queryClient, taskId);
    },
  });
}

// ─── Templates ───────────────────────────────────────────────────────────

export function useTaskTemplates() {
  return useQuery({
    queryKey: taskKeys.templates(),
    queryFn: async (): Promise<TaskTemplateWithSubs[]> => {
      const { data, error } = await supabase
        .from('task_template')
        .select('*, task_template_sub(sub_id, stars)')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return ((data ?? []) as TaskTemplateRow[]).map(mapTaskTemplateRow);
    },
  });
}

/**
 * Complete a system task_template **directly**, without first adopting it
 * into the user's personal task list. XP/coins still accrue;
 * the resulting task_completion row has task_id=null and template_id set.
 *
 * Used by the "Geral" tab so users can mark a one-off thing they did
 * (e.g. "read 20 min today, but I don't read every day") without
 * cluttering their daily list with an adoption.
 */
export function useCompleteTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      templateId: string;
      subOverrides?: { sub_id: string; stars: number }[];
      /** Local YYYY-MM-DD to file this under; defaults to the device's today. */
      completedLocalDate?: string;
    }): Promise<{
      completion_id: string;
      xp_granted: number;
      coins_granted: number;
      total_stars: number;
    }> => {
      const { data, error } = await supabase.rpc('complete_template', {
        p_template_id: params.templateId,
        // Must be sent explicitly: complete_template defaults p_local_date
        // to `(now() at time zone 'UTC')::date`, so omitting it files a
        // UTC−3 evening completion under tomorrow — on the wrong calendar
        // cell, in the wrong Dedicação window. Mirrors useCompleteTask.
        p_local_date: params.completedLocalDate ?? todayLocalDateKey(),
        p_sub_overrides: params.subOverrides ?? null,
      });
      if (error) throw error;
      return data as {
        completion_id: string;
        xp_granted: number;
        coins_granted: number;
        total_stars: number;
      };
    },
    onSuccess: () => {
      // Same invalidations as complete_task — XP/coins surfaces depend on
      // these refreshing.
      queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
      queryClient.invalidateQueries({ queryKey: characterKeys.me() });
      queryClient.invalidateQueries({ queryKey: ['dedicacao'] });
    },
  });
}

/**
 * Atomically clone a task_template into the user's task list. Returns the
 * new task id. Invalidates task lists + character (so any quest progress
 * counters that depend on task list refresh).
 */
export interface StartTaskFromTemplateInput {
  templateId: string;
  /** Optional: override the template's default task_type (the server
   *  allowlist is the same pair — `monthly` rides as 'daily'). */
  taskTypeOverride?: TaskType;
  /** Optional: explicit recurrence object override (e.g. {type:'weekly', days:[1,3,5]}). */
  recurrenceOverride?: Record<string, unknown> | null;
  /** Optional: override per-period target count (e.g. 3 for "3x/week"). */
  targetCountOverride?: number;
}

export function useStartTaskFromTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: string | StartTaskFromTemplateInput,
    ): Promise<string> => {
      // Back-compat: callers that still pass a bare templateId string keep
      // working. New callers pass the object form with optional overrides.
      const payload: StartTaskFromTemplateInput =
        typeof input === 'string' ? { templateId: input } : input;

      const { data, error } = await supabase.rpc('start_task_from_template', {
        p_template_id: payload.templateId,
        p_task_type_override: payload.taskTypeOverride ?? null,
        p_recurrence_override: payload.recurrenceOverride ?? null,
        p_target_count_override: payload.targetCountOverride ?? null,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      invalidateTaskSurfaces(queryClient);
      queryClient.invalidateQueries({ queryKey: characterKeys.me() });
    },
  });
}
