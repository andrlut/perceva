import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { DimensionId } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';

import { aiKeys } from './ai';
import { dateKeyFromLocal } from './history';

/**
 * "Resumo da semana" — the week that closed (Monday to Sunday, in the
 * device's timezone), in exact numbers from the `week_summary` RPC (no AI,
 * same for everyone), plus the AI's 3 observations and 1 suggestion for
 * Premium (Edge Function `perceva-ai`, action `week`, cached server-side in
 * `week_insight` — generated once per week).
 *
 * Rewards can be a PENALTY here (the owner pays coins to smoke or drink), so
 * the reward block speaks in DAYS since the last redemption and the screen
 * never celebrates one.
 */

export interface WeekCmp {
  this: number;
  /** null when the account did not exist the week before. */
  prev: number | null;
  /** Average of the 4 weeks before (or as many as the account lived). */
  avg4: number | null;
}

export type DayState = 'complete' | 'cleared' | 'settled' | 'none' | 'open' | 'future';

export interface WeekSummary {
  week: {
    start: string;
    end: string;
    today: string;
    tz: string;
    complete: boolean;
    days_elapsed: number;
    first_week: string;
    avg_weeks: number;
  };
  practices: {
    completions: WeekCmp;
    active_days: WeekCmp;
    by_dimension: { dimension_id: DimensionId; completions: WeekCmp; xp: WeekCmp }[];
    coins_only: number;
  };
  dedication: { xp: WeekCmp };
  days: {
    closed: WeekCmp;
    complete: number;
    list: { date: string; state: DayState; done: number; skipped: number; open: number }[];
  };
  coins: { earned: WeekCmp; spent: WeekCmp; balance: number | null };
  rewards: {
    reward_id: string;
    title: string;
    icon: string | null;
    times: number;
    coins: number;
    last_in_week: string;
    days_since_last: number;
    days_without_before: number | null;
    previous_best_gap_days: number | null;
    is_longest_streak_ever: boolean;
    redemptions_total: number;
  }[];
  mood: {
    days_logged: number;
    avg: { this: number | null; prev: number | null; avg4: number | null };
    best: { date: string; mood: number } | null;
    worst: { date: string; mood: number } | null;
    days: { date: string; mood: number }[];
    top_tags: {
      tag: string;
      label_pt: string | null;
      label_en: string | null;
      valence: number | null;
      days: number;
    }[];
  };
  life: null | {
    scenes: { n: number; text: string; dimension_id: DimensionId; completions: number }[];
    in_scenes: number;
    total: number;
  };
}

export interface WeekInsight {
  week_start: string;
  locale: 'pt' | 'en';
  observations: string[];
  suggestion: { title: string; why: string; dimension_id: DimensionId } | null;
  created_at: string;
}

export type WeekInsightFailure =
  | 'week_open'
  | 'premium_required'
  | 'too_old'
  | 'empty_week'
  /** Already written once and then deleted: never written again (#607). */
  | 'week_done'
  | 'no_consent'
  | 'not_allowed'
  | 'disabled'
  | 'rate_minute'
  | 'rate_day'
  | 'rate_month'
  | 'budget'
  | 'ai_failed'
  | 'not_configured'
  | 'server'
  | 'network';

export type WeekInsightResult =
  | { ok: true; cached: boolean; insight: WeekInsight }
  | { ok: false; reason: WeekInsightFailure };

export const weekSummaryKeys = {
  all: ['weekSummary'] as const,
  summary: (start: string) => [...weekSummaryKeys.all, 'summary', start] as const,
  insight: (start: string) => [...weekSummaryKeys.all, 'insight', start] as const,
  written: (start: string) => [...weekSummaryKeys.all, 'written', start] as const,
};

// ─── Dates ───────────────────────────────────────────────────────────────────

function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Monday (YYYY-MM-DD, local) of the week that contains `d`. */
export function mondayOf(d: Date): string {
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const isoDow = (local.getDay() + 6) % 7; // Monday = 0
  local.setDate(local.getDate() - isoDow);
  return dateKeyFromLocal(local);
}

export function shiftWeek(start: string, weeks: number): string {
  const d = parseKey(start);
  d.setDate(d.getDate() + weeks * 7);
  return dateKeyFromLocal(d);
}

/** The week that closed most recently — what Monday's summary is about. */
export function lastClosedWeek(now = new Date()): string {
  return shiftWeek(mondayOf(now), -1);
}

/** The device's IANA zone; the server falls back to São Paulo on anything odd. */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    return 'America/Sao_Paulo';
  }
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export function useWeekSummary(start: string) {
  return useQuery({
    queryKey: weekSummaryKeys.summary(start),
    staleTime: 1000 * 60 * 2,
    queryFn: async (): Promise<WeekSummary> => {
      const { data, error } = await supabase.rpc('week_summary', {
        p_week_start: start,
        p_tz: deviceTimeZone(),
      });
      if (error) throw error;
      return data as WeekSummary;
    },
  });
}

/** The cached observations of a week, or null. RLS: own rows only. */
export function useWeekInsight(start: string, enabled: boolean) {
  return useQuery({
    queryKey: weekSummaryKeys.insight(start),
    enabled,
    staleTime: Infinity,
    queryFn: async (): Promise<WeekInsight | null> => {
      const { data, error } = await supabase
        .from('week_insight')
        .select('week_start,locale,observations,suggestion,created_at')
        .eq('week_start', start)
        .limit(1);
      if (error) throw error;
      return (data?.[0] as WeekInsight | undefined) ?? null;
    },
  });
}

/**
 * Was this week already written? The server writes a week once and locks it
 * in the credits ledger (perceva-ai/week.ts, `week_done`), which the person
 * can read but not delete. Asked only when there are no observations: a
 * locked week without them is one the person deleted, so the card says so
 * instead of offering (or auto-running) a request the server would refuse.
 * The server stays the lock; a failed read here just falls back to it.
 */
export function useWeekWritten(start: string, enabled: boolean) {
  return useQuery({
    queryKey: weekSummaryKeys.written(start),
    enabled,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from('ai_credit_ledger')
        .select('id')
        .eq('kind', 'usage')
        .eq('feature', 'week')
        .eq('status', 'ok')
        .like('ref', `week:${start}:%`)
        .limit(1);
      if (error) throw error;
      return (data ?? []).length > 0;
    },
  });
}

/** Deletes the week's observations (RLS: own rows only). The numbers of the
 *  week are not touched, and the ledger keeps the week locked. */
export function useDeleteWeekInsight() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (start: string): Promise<void> => {
      const { error } = await supabase.from('week_insight').delete().eq('week_start', start);
      if (error) throw error;
    },
    onSuccess: async (_data, start) => {
      // A `false` read before the week was written would offer (or auto-run)
      // a new request: forget it, so the card asks the ledger again.
      await qc.resetQueries({ queryKey: weekSummaryKeys.written(start) });
      qc.setQueryData(weekSummaryKeys.insight(start), null);
    },
  });
}

/** Asks the AI for the week's observations (Premium). Resolves with the
 *  insight or a typed failure — never throws for a business outcome. */
export function useGenerateWeekInsight() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { start: string; locale: string }): Promise<WeekInsightResult> => {
      const { data, error } = await supabase.functions.invoke('perceva-ai', {
        body: {
          action: 'week',
          week_start: params.start,
          locale: params.locale === 'en' ? 'en' : 'pt',
          tz: deviceTimeZone(),
        },
      });
      if (error || !data) return { ok: false, reason: 'network' };
      return data as WeekInsightResult;
    },
    onSuccess: (res, params) => {
      if (res.ok) qc.setQueryData(weekSummaryKeys.insight(params.start), res.insight);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: aiKeys.access() }),
  });
}
