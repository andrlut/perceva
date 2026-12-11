import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { track } from '@/lib/analytics/track';
import type { TaskWithSubs } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';

import { characterKeys } from './character';
import { dateKeyFromLocal, type DayDetail, historyKeys } from './history';
import { questKeys } from './quests';
import {
  type CompleteTaskResult,
  type HomeBuckets,
  PARTNER_STATUS_KEY,
  taskKeys,
} from './tasks';

/**
 * Prática medida — the network half (rules: lib/measure.ts; server:
 * migration 20261211000002_task_measure).
 *
 * The app never decides that a measured practice is done. It logs an amount
 * (log_task_measure) and the SERVER completes the practice when the day's
 * sum reaches the target — once, by the same path as any completion. So
 * there is no optimistic completion here: only the progress moves ahead of
 * the answer.
 */

export const measureKeys = {
  all: [...taskKeys.all, 'measure'] as const,
  logs: (taskId: string, dateKey: string) => [...measureKeys.all, taskId, dateKey] as const,
};

export interface MeasureLog {
  id: number;
  amount: number;
  logged_at: string;
}

/** The logs of one practice on one local day, newest first (the sheet's
 *  list, each with its own undo). */
export function useMeasureLogs(taskId: string | null, dateKey: string) {
  return useQuery({
    queryKey: measureKeys.logs(taskId ?? 'none', dateKey),
    enabled: taskId != null,
    queryFn: async (): Promise<MeasureLog[]> => {
      const { data, error } = await supabase
        .from('task_measure_log')
        .select('id, amount, logged_at')
        .eq('task_id', taskId as string)
        .eq('local_date', dateKey)
        .order('logged_at', { ascending: false });
      if (error) throw error;
      return ((data ?? []) as { id: number; amount: number | string; logged_at: string }[]).map(
        (r) => ({ id: r.id, amount: Number(r.amount), logged_at: r.logged_at }),
      );
    },
  });
}

/** A log or its undo can create or refund a completion: everything a
 *  completion touches is refreshed, plus the progress itself. */
function invalidateMeasureSurfaces(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: taskKeys.pending() });
  queryClient.invalidateQueries({ queryKey: measureKeys.all });
  queryClient.invalidateQueries({ queryKey: historyKeys.all });
  queryClient.invalidateQueries({ queryKey: characterKeys.me() });
  queryClient.invalidateQueries({ queryKey: questKeys.all });
  queryClient.invalidateQueries({ queryKey: PARTNER_STATUS_KEY });
}

export interface LogMeasureParams {
  task: TaskWithSubs;
  amount: number;
  /** A past day (retro): its local key, and a moment on it for the
   *  completion's timestamp should this log complete the practice. */
  localDate?: string;
  completedAt?: string;
}

export interface LogMeasureResult {
  log_id: number;
  /** The day's sum after this log. */
  total: number;
  target: number;
  /** True when THIS log completed the practice. */
  completed: boolean;
  completion: CompleteTaskResult | null;
}

export function useLogMeasure() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: LogMeasureParams): Promise<LogMeasureResult> => {
      const { data, error } = await supabase.rpc('log_task_measure', {
        p_task_id: params.task.id,
        p_amount: params.amount,
        p_local_date: params.localDate ?? dateKeyFromLocal(new Date()),
        ...(params.completedAt ? { p_completed_at: params.completedAt } : {}),
      });
      if (error) throw error;
      const r = data as LogMeasureResult;
      return { ...r, total: Number(r.total), target: Number(r.target) };
    },
    onMutate: async (params) => {
      // The sum is read from two places — Hoje's buckets (today) and the
      // History day entry (any day, and today on the calendar and on Todas
      // as práticas). Both move now; the refetch on settle corrects them.
      const dateKey = params.localDate ?? dateKeyFromLocal(new Date());
      const dayKey = [...historyKeys.all, 'day', dateKey];
      const bump = (totals: Record<string, number> | undefined) => ({
        ...totals,
        [params.task.id]: (totals?.[params.task.id] ?? 0) + params.amount,
      });
      await Promise.all([
        queryClient.cancelQueries({ queryKey: taskKeys.pending() }),
        queryClient.cancelQueries({ queryKey: dayKey }),
      ]);
      if (!params.localDate) {
        queryClient.setQueriesData<HomeBuckets>({ queryKey: taskKeys.pending() }, (old) =>
          old ? { ...old, measureToday: bump(old.measureToday) } : old,
        );
      }
      queryClient.setQueriesData<DayDetail>({ queryKey: dayKey }, (old) =>
        old ? { ...old, measureTotals: bump(old.measureTotals) } : old,
      );
    },
    onSuccess: (result) => {
      // Counts only: never the amount, the unit or the practice.
      track('measure_log');
      if (result.completed) track('measure_auto_complete');
    },
    // No rollback snapshot: success or failure, the refetch below restores
    // the server's sum.
    onSettled: () => invalidateMeasureSurfaces(queryClient),
  });
}

export interface DeleteMeasureLogResult {
  total: number;
  target: number | null;
  /** True when removing this log dropped the sum below the target and the
   *  automatic completion was refunded. */
  completion_undone: boolean;
}

export function useDeleteMeasureLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (logId: number): Promise<DeleteMeasureLogResult> => {
      const { data, error } = await supabase.rpc('delete_task_measure_log', {
        p_log_id: logId,
      });
      if (error) throw error;
      return data as DeleteMeasureLogResult;
    },
    onSettled: () => invalidateMeasureSurfaces(queryClient),
  });
}
