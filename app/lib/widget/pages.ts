import type { LearningMediaKind, LearningMediaLocale } from '@/lib/db/types';
import { meanRatio, saturationRatio } from '@/lib/dedicacao/scale';
import { pickMedia } from '@/lib/learningMedia';
import { sponsorOf } from '@/lib/learningSponsor';
import { asAmount, defaultMeasureStep } from '@/lib/measure';
import { isMaterialLockedFor } from '@/lib/premium/constants';
import { isOpenOnDay, parseRecurrence } from '@/lib/recurrence';
import { SUB_SATURATION_30D } from '@/lib/saturation';
import type { LanguageCode } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { asCoinMultiplier, levelProgress, rewardForTaskSubs, type Difficulty } from '@/lib/xp';

import {
  DIMENSION_IDS,
  SUB_DIMENSION,
  SUB_IDS,
  type LearnData,
  type LearnRow,
  type PracticeRow,
  type PracticesData,
  type ProfileData,
  type RewardsData,
  type WidgetDimension,
} from './model';
import { abortable, widgetDateKey, withTimeout } from './store';

/**
 * Widget "Hoje" — what each page shows and what a tap does, read and written
 * with NO React and NO screen.
 *
 * The reads are written out here instead of going through lib/api: those
 * modules pull the theme and half the app in before a theme is chosen (see
 * index.js). What must NOT drift is the rules, and those are shared:
 * `isOpenOnDay` (the predicate Hoje and the calendar use), `rewardForTaskSubs`
 * (what a completion pays), `levelProgress`, the saturation curve of
 * "Praticada", the Premium window of Aprender and the audio's language pick.
 *
 * Security: no token of its own. Everything goes through the app's Supabase
 * client — same stored session, same RLS — and every write is one of the
 * app's own RPCs (complete_task, log_task_measure, redeem_reward_n,
 * undo_reward_redemption). Nothing here mints XP or coins by itself.
 *
 * A write that got no answer (timeout, connection lost) is never taken as
 * "it did not happen": measure, redeem and undo report it as `unknown`.
 * Callers give nothing back by hand on `unknown`; they read again.
 * (completePractice needs no such flag: it checks the day on the server
 * before every completion, so trying again is always safe.)
 */

/** A PostgREST error the SERVER produced (it has a code) — as opposed to a
 *  request that never got an answer (fetch failed, cancelled, timed out). */
function answered(error: { code?: string | null } | null | undefined): boolean {
  return typeof error?.code === 'string' && error.code.length > 0;
}

function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}

function addDays(d: Date, days: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

// ---------------------------------------------------------------- Práticas

interface TaskRecord {
  id: string;
  title: string;
  recurrence: unknown;
  coin_multiplier?: unknown;
  coin_stars?: number | null;
  measure_target?: number | string | null;
  measure_unit?: string | null;
  measure_step?: number | string | null;
  task_sub?: { sub_id: string; stars: number }[] | null;
}

/** Today's practices: the open ones in the person's order, then the ones
 *  already done today (kept on the list, marked, like "Feitas hoje"). */
export async function loadPractices(now: Date): Promise<PracticesData> {
  const dateKey = widgetDateKey(now);
  const [tasksRes, completionsRes, skipsRes] = await withTimeout(
    Promise.all([
      supabase
        .from('task')
        // `*`: the measure columns may not exist on the server yet.
        .select('*, task_sub(sub_id, stars)')
        .eq('is_archived', false)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('task_completion')
        .select('id, task_id, xp_granted, coins_granted')
        .eq('completed_local_date', dateKey)
        .order('completed_at', { ascending: true }),
      supabase.from('task_skip').select('task_id').eq('skipped_for', dateKey),
    ]),
  );
  const tasks = (must(tasksRes) ?? []) as TaskRecord[];
  const completions = must(completionsRes) ?? [];
  const skipped = new Set((must(skipsRes) ?? []).map((s) => s.task_id as string));

  const paid = new Map<string, { xp: number; coins: number; doneIds: string[] }>();
  for (const c of completions) {
    const id = c.task_id as string;
    const sum = paid.get(id) ?? { xp: 0, coins: 0, doneIds: [] };
    sum.xp += Number(c.xp_granted) || 0;
    sum.coins += Number(c.coins_granted) || 0;
    if (typeof c.id === 'string') sum.doneIds.push(c.id);
    paid.set(id, sum);
  }

  // The day's logged sums, only when some practice is measured (the table
  // exists wherever a measured practice does).
  const totals: Record<string, number> = {};
  if (tasks.some((t) => asAmount(t.measure_target) != null)) {
    const logs = must(
      await withTimeout(
        supabase.from('task_measure_log').select('task_id, amount').eq('local_date', dateKey),
      ),
    );
    for (const row of logs ?? []) {
      const id = row.task_id as string;
      totals[id] = (totals[id] ?? 0) + Number(row.amount);
    }
  }

  const open: PracticeRow[] = [];
  const done: PracticeRow[] = [];
  for (const t of tasks) {
    const subs = [...(t.task_sub ?? [])].sort(
      (a, b) => b.stars - a.stars || a.sub_id.localeCompare(b.sub_id),
    );
    const accent: PracticeRow['accent'] =
      subs.length > 0 ? (SUB_DIMENSION[subs[0].sub_id] ?? null) : t.coin_stars ? 'coin' : null;
    const target = asAmount(t.measure_target);
    const unit = t.measure_unit?.trim();
    const measure =
      target != null && unit
        ? {
            total: totals[t.id] ?? 0,
            target,
            unit,
            step: asAmount(t.measure_step) ?? defaultMeasureStep(unit),
          }
        : null;

    const got = paid.get(t.id);
    const isOpen =
      got != null ||
      isOpenOnDay({
        recurrence: parseRecurrence(t.recurrence),
        day: now,
        completionsOnDay: 0,
        skippedOnDay: skipped.has(t.id),
      });
    if (!isOpen) continue;
    const total = rewardForTaskSubs(
      subs.map((s) => ({ sub_id: s.sub_id, stars: s.stars as Difficulty })) as Parameters<
        typeof rewardForTaskSubs
      >[0],
      asCoinMultiplier(t.coin_multiplier),
      t.coin_stars,
    ).total;
    const pays = { xp: total.xp, coins: total.coins };
    if (got) {
      done.push({ id: t.id, title: t.title, accent, done: true, ...got, pays, measure });
      continue;
    }
    open.push({ id: t.id, title: t.title, accent, done: false, ...pays, pays, measure });
  }

  return { rows: [...open, ...done] };
}

export type CompleteResult =
  | { ok: true; xp: number; coins: number; completionId: string | null }
  /** `already`: the practice has a completion today (done in the app, or by
   *  an earlier tap) — not an error, the list just needs a fresh read. */
  | { ok: false; already: boolean };

/**
 * Complete a practice from the widget: the same RPC as a one-tap completion
 * in the app, with the practice's own stars and multiplier.
 *
 * complete_task is not idempotent, so the day is checked first: a practice
 * that already has a completion today is never paid a second time from
 * here (extra repetitions are the app's "+1").
 */
export async function completePractice(taskId: string, now: Date): Promise<CompleteResult> {
  try {
    const dateKey = widgetDateKey(now);
    const already = await withTimeout(
      supabase
        .from('task_completion')
        .select('id', { count: 'exact', head: true })
        .eq('task_id', taskId)
        .eq('completed_local_date', dateKey),
    );
    if (already.error) return { ok: false, already: false };
    if ((already.count ?? 0) > 0) return { ok: false, already: true };

    const { data, error } = await abortable((signal) =>
      supabase
        .rpc('complete_task', {
          p_task_id: taskId,
          p_completed_at: now.toISOString(),
          p_local_date: dateKey,
        })
        .abortSignal(signal),
    );
    if (error) return { ok: false, already: false };
    const paid = (data ?? {}) as { xp_granted?: number; coins_granted?: number; completion_id?: unknown };
    return {
      ok: true,
      xp: Number(paid.xp_granted) || 0,
      coins: Number(paid.coins_granted) || 0,
      completionId: typeof paid.completion_id === 'string' ? paid.completion_id : null,
    };
  } catch {
    return { ok: false, already: false };
  }
}

export type UncompleteResult =
  /** What the server took back with the completion. */
  | { ok: true; xp: number; coins: number }
  /** `gone`: the server answered, and it was not undone (typically there is
   *  no such completion any more: it was undone in the app). Otherwise there
   *  was no answer, and it may or may not have been undone. */
  | { ok: false; gone: boolean };

/**
 * Undo one completion, as the app's "desfazer" does: the same RPC, which
 * takes the XP and the coins it paid back off the character. Asking twice
 * for the same completion is safe: the second time it is simply not there.
 */
export async function uncompletePractice(completionId: string): Promise<UncompleteResult> {
  try {
    const { data, error } = await abortable((signal) =>
      supabase.rpc('delete_task_completion', { p_completion_id: completionId }).abortSignal(signal),
    );
    if (error) return { ok: false, gone: answered(error) };
    const back = (data ?? {}) as { xp_returned?: number; coins_returned?: number };
    return { ok: true, xp: Number(back.xp_returned) || 0, coins: Number(back.coins_returned) || 0 };
  } catch {
    return { ok: false, gone: false };
  }
}

export type MeasureResult =
  | { ok: true; total: number; completed: boolean; xp: number; coins: number }
  /** `unknown`: no answer — the amount may or may not have been logged. */
  | { ok: false; unknown: boolean };

/** Prática medida: log one step, like the "+" of the card. The server sums
 *  the day and completes the practice itself when the goal is reached. */
export async function logMeasureStep(
  taskId: string,
  amount: number,
  now: Date,
): Promise<MeasureResult> {
  try {
    const { data, error } = await abortable((signal) =>
      supabase
        .rpc('log_task_measure', {
          p_task_id: taskId,
          p_amount: amount,
          p_local_date: widgetDateKey(now),
        })
        .abortSignal(signal),
    );
    if (error) return { ok: false, unknown: !answered(error) };
    if (!data) return { ok: false, unknown: true };
    const res = data as {
      total?: number | string;
      completed?: boolean;
      completion?: { xp_granted?: number; coins_granted?: number } | null;
    };
    return {
      ok: true,
      total: Number(res.total) || 0,
      completed: res.completed === true,
      xp: Number(res.completion?.xp_granted) || 0,
      coins: Number(res.completion?.coins_granted) || 0,
    };
  } catch {
    return { ok: false, unknown: true };
  }
}

// ------------------------------------------------------------- Recompensas

interface RewardRecord {
  id: string;
  title: string;
  cost: number;
  is_one_shot?: boolean | null;
  reward_template?: TemplateTitle | TemplateTitle[] | null;
}

interface TemplateTitle {
  title?: string | null;
  title_pt?: string | null;
}

/** The balance and the rewards the person can still get (an owned one-shot
 *  is not on the list, as in the app). */
export async function loadRewards(language: LanguageCode): Promise<RewardsData> {
  const [characterRes, rewardsRes] = await withTimeout(
    Promise.all([
      supabase.from('character').select('coins').single(),
      supabase
        .from('reward')
        // No spaces inside the embed: PostgREST rejects them (lib/api/rewards).
        .select('*,reward_template:template_id(title,title_pt)')
        .eq('is_archived', false)
        .order('sort_order', { ascending: true }),
    ]),
  );
  const coins = Number((must(characterRes) as { coins?: number } | null)?.coins) || 0;
  const rewards = (must(rewardsRes) ?? []) as RewardRecord[];

  const oneShotIds = rewards.filter((r) => r.is_one_shot).map((r) => r.id);
  const owned = new Set<string>();
  if (oneShotIds.length > 0) {
    const rows = must(
      await withTimeout(
        supabase.from('reward_redemption').select('reward_id').in('reward_id', oneShotIds),
      ),
    );
    for (const row of rows ?? []) owned.add(row.reward_id as string);
  }

  return {
    coins,
    rows: rewards
      .filter((r) => !owned.has(r.id))
      .map((r) => {
        // A reward adopted from the catalogue takes its title from the
        // template, in the app's language; its own `title` is the fallback.
        const tpl = Array.isArray(r.reward_template) ? r.reward_template[0] : r.reward_template;
        const fromTemplate = tpl ? (language === 'pt' && tpl.title_pt ? tpl.title_pt : tpl.title) : null;
        return {
          id: r.id,
          title: fromTemplate || r.title,
          cost: Number(r.cost) || 0,
          oneShot: r.is_one_shot === true,
        };
      }),
  };
}

export type RedeemResult =
  | { ok: true; redemptionId: string | null }
  /** `short`: the server found the balance below the cost. `unknown`: no
   *  answer, and the redemption was not found when looked up — the coins
   *  may or may not have been spent. */
  | { ok: false; short: boolean; unknown: boolean };

/**
 * One unit, at the reward's current cost: the app's redeem RPC.
 *
 * redeem_reward_n is not idempotent, so the redemption is stamped with the
 * moment of the tap (`at`): when the answer is lost, that stamp is how the
 * redemption is looked up before anything is said to have failed.
 */
export async function redeemReward(rewardId: string, at: Date): Promise<RedeemResult> {
  const stamp = at.toISOString();
  try {
    const { data, error } = await abortable((signal) =>
      supabase
        .rpc('redeem_reward_n', { p_reward_id: rewardId, p_qty: 1, p_at: stamp })
        .abortSignal(signal),
    );
    if (!error) {
      const ids = (data as { redemption_ids?: string[] } | null)?.redemption_ids;
      return { ok: true, redemptionId: ids?.[0] ?? null };
    }
    if (answered(error)) {
      const message = error.message ?? '';
      // The server refuses a stamp too far from its own clock: the phone's
      // clock is wrong. The app sends no stamp for "now"; do the same.
      if (/in the future|in the past/i.test(message)) return redeemUnstamped(rewardId);
      return { ok: false, short: /insufficient coins/i.test(message), unknown: false };
    }
  } catch {
    // No answer: look it up below.
  }
  try {
    const found = await withTimeout(
      supabase
        .from('reward_redemption')
        .select('id')
        .eq('reward_id', rewardId)
        .eq('redeemed_at', stamp)
        .limit(1),
      LOOKUP_TIMEOUT_MS,
    );
    const id = (found.data?.[0] as { id?: string } | undefined)?.id;
    if (id) return { ok: true, redemptionId: id };
  } catch {
    // Still nothing known.
  }
  // Not there (yet): a request that left just before the time ran out may
  // still be on its way to being done. Only a later read can tell.
  return { ok: false, short: false, unknown: true };
}

/** Shorter than a write: the task has 30 s in all, and a read comes next. */
const LOOKUP_TIMEOUT_MS = 5_000;

/** The same redemption at the server's own "now" (no stamp to look up, so
 *  a lost answer here is simply not known). */
async function redeemUnstamped(rewardId: string): Promise<RedeemResult> {
  try {
    const { data, error } = await abortable(
      (signal) => supabase.rpc('redeem_reward_n', { p_reward_id: rewardId, p_qty: 1 }).abortSignal(signal),
      LOOKUP_TIMEOUT_MS,
    );
    if (!error) {
      const ids = (data as { redemption_ids?: string[] } | null)?.redemption_ids;
      return { ok: true, redemptionId: ids?.[0] ?? null };
    }
    return {
      ok: false,
      short: /insufficient coins/i.test(error.message ?? ''),
      unknown: !answered(error),
    };
  } catch {
    return { ok: false, short: false, unknown: true };
  }
}

export type UndoResult = { ok: true } | { ok: false; unknown: boolean };

/** Give a redemption back: refunds exactly what was paid. */
export async function undoRedemption(redemptionId: string): Promise<UndoResult> {
  try {
    const { error } = await abortable((signal) =>
      supabase.rpc('undo_reward_redemption', { p_redemption_id: redemptionId }).abortSignal(signal),
    );
    return error ? { ok: false, unknown: !answered(error) } : { ok: true };
  } catch {
    return { ok: false, unknown: true };
  }
}

// ------------------------------------------------------------------ Perfil

/**
 * "Praticada" in small: XP per dimension over the last 30 days against the
 * app's saturation ruler, the total, the 30 days before (for the trend) and
 * the level. Two windows by local day, like the cover's rings.
 */
export async function loadProfile(now: Date): Promise<ProfileData> {
  const today = widgetDateKey(now);
  const from = widgetDateKey(addDays(now, -29));
  const prevFrom = widgetDateKey(addDays(now, -59));
  const prevTo = widgetDateKey(addDays(now, -30));

  const [currentRes, previousRes, characterRes] = await withTimeout(
    Promise.all([
      supabase
        .from('task_completion')
        .select('xp_granted, task_completion_sub(sub_id, xp_granted)')
        .gte('completed_local_date', from)
        .lte('completed_local_date', today),
      supabase
        .from('task_completion')
        .select('xp_granted')
        .gte('completed_local_date', prevFrom)
        .lte('completed_local_date', prevTo),
      supabase.from('character').select('total_xp').single(),
    ]),
  );

  const subXp: Record<string, number> = {};
  let xp30 = 0;
  for (const c of must(currentRes) ?? []) {
    xp30 += Number(c.xp_granted) || 0;
    const subs = (c.task_completion_sub ?? []) as { sub_id: string; xp_granted: number }[];
    for (const s of subs) {
      const xp = Number(s.xp_granted) || 0;
      if (xp > 0) subXp[s.sub_id] = (subXp[s.sub_id] ?? 0) + xp;
    }
  }
  let xpPrev30 = 0;
  for (const c of must(previousRes) ?? []) xpPrev30 += Number(c.xp_granted) || 0;

  // The app's own curve (lib/dedicacao/scale), per sub; a dimension is the
  // mean of its two, which sit side by side in SUB_IDS.
  const subRatios = SUB_IDS.map((sub) => saturationRatio(subXp[sub] ?? 0, SUB_SATURATION_30D));

  const totalXp = Number((must(characterRes) as { total_xp?: number } | null)?.total_xp) || 0;
  return {
    level: levelProgress(totalXp).level,
    xp30,
    xpPrev30,
    ratios: DIMENSION_IDS.map((_, d) => meanRatio([subRatios[2 * d], subRatios[2 * d + 1]])),
    subRatios,
  };
}

// ---------------------------------------------------------------- Aprender

/** How many materials the page lists. Every row is a picture of its own to
 *  draw again on each change, so the list is kept short; the rest is one tap
 *  away, in the app. */
const LEARN_ROWS = 8;

interface MaterialRecord {
  id: string;
  slug: string;
  title_pt?: string | null;
  title_en?: string | null;
  dimension_id?: string | null;
  released_at?: string | null;
  sponsor?: unknown;
  learning_material_media?: MediaRecord[] | null;
}

interface MediaRecord {
  kind: LearningMediaKind;
  locale: LearningMediaLocale;
  duration_seconds?: number | null;
  path?: string | null;
}

/**
 * Materials that have an audio track the person may open: released, not
 * archived, and not behind the Premium window (the same rule as the app's
 * lock: free accounts open the last 30 days, partner content never locks).
 * Unread first, newest first. Listening pays nothing; nothing is marked read
 * from here.
 */
export async function loadLearn(language: LanguageCode, now: Date): Promise<LearnData> {
  const [materialsRes, viewsRes, profileRes] = await withTimeout(
    Promise.all([
      supabase
        .from('learning_material')
        .select(
          'id, slug, title_pt, title_en, dimension_id, released_at, sponsor, learning_material_media(kind, locale, duration_seconds, path)',
        )
        .eq('is_archived', false)
        .lte('released_at', now.toISOString())
        .order('released_at', { ascending: false })
        .limit(60),
      supabase.from('learning_view').select('material_id'),
      supabase.from('profile').select('subscription_tier').single(),
    ]),
  );
  const materials = (must(materialsRes) ?? []) as MaterialRecord[];
  const read = new Set((must(viewsRes) ?? []).map((v) => v.material_id as string));
  // Fails closed, like the app: an unreadable tier is treated as free.
  const isPremium =
    !profileRes.error &&
    (profileRes.data as { subscription_tier?: string } | null)?.subscription_tier === 'premium';

  const rows: LearnRow[] = [];
  for (const m of materials) {
    // The app's language when the track exists in it, else the other one
    // with its badge.
    const picked = pickMedia(m.learning_material_media ?? undefined, ['audio'], language);
    if (!picked) continue;
    const audio = picked.media;

    const sponsor = sponsorOf(m);
    if (isMaterialLockedFor(m.released_at, isPremium, sponsor != null, now.getTime())) continue;
    const title = (language === 'pt' ? m.title_pt : m.title_en) || m.title_pt || m.title_en || m.slug;
    const dimension = (DIMENSION_IDS as readonly string[]).includes(m.dimension_id ?? '')
      ? (m.dimension_id as WidgetDimension)
      : null;
    rows.push({
      slug: m.slug,
      title,
      dimension,
      minutes: audio.duration_seconds ? Math.max(1, Math.round(audio.duration_seconds / 60)) : null,
      otherLanguage: picked.isFallback ? audio.locale.toUpperCase() : null,
      sponsor: sponsor?.name ?? null,
      read: read.has(m.id),
      ...(audio.path ? { audioPath: audio.path } : {}),
    });
  }

  // Unread first; the query already ordered both halves newest first.
  rows.sort((a, b) => Number(a.read) - Number(b.read));
  return { rows: rows.slice(0, LEARN_ROWS), more: rows.length > LEARN_ROWS };
}
