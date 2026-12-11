import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { track } from '@/lib/analytics/track';
import type { TaskWithSubs } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';
import { noonOfDateKey } from '@/lib/time';

import { dateKeyFromLocal } from './history';
import { type CompleteTaskResult, invalidateCompletionSurfaces, taskKeys } from './tasks';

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

const measureKeys = {
  all: [...taskKeys.all, 'measure'] as const,
  /** The day's logged sum per practice id. */
  totals: (dateKey: string) => [...measureKeys.all, 'totals', dateKey] as const,
  logs: (taskId: string, dateKey: string) => [...measureKeys.all, 'logs', taskId, dateKey] as const,
};

type MeasureTotals = Record<string, number>;

/**
 * The day's logged sum per measured practice. `enabled` is "there is a
 * measured practice on screen": on a server that has not got the table yet
 * there cannot be one, so the query is never sent there.
 */
export function useMeasureTotals(dateKey: string, enabled: boolean) {
  return useQuery({
    queryKey: measureKeys.totals(dateKey),
    enabled,
    queryFn: async (): Promise<MeasureTotals> => {
      const { data, error } = await supabase
        .from('task_measure_log')
        .select('task_id, amount')
        .eq('local_date', dateKey);
      if (error) throw error;
      const totals: MeasureTotals = {};
      for (const row of (data ?? []) as { task_id: string; amount: number | string }[]) {
        totals[row.task_id] = (totals[row.task_id] ?? 0) + Number(row.amount);
      }
      return totals;
    },
  });
}

interface MeasureLog {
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

/** One practice on one local day — what both writes act on. */
interface MeasureTarget {
  taskId: string;
  dateKey: string;
}

/**
 * After a write: the server's sum replaces the optimistic one, and the day's
 * log list reloads. Only a completion created or refunded touches the rest of
 * the app (XP, coins, quests, the day's lists) — a partial log is one number.
 */
function useSettleMeasure() {
  const queryClient = useQueryClient();
  return {
    queryClient,
    settle: ({ taskId, dateKey }: MeasureTarget, total: number, completionChanged: boolean) => {
      const key = measureKeys.totals(dateKey);
      if (queryClient.getQueryData(key)) {
        queryClient.setQueryData<MeasureTotals>(key, (old) => ({ ...old, [taskId]: Number(total) }));
      } else {
        // The day's sums had not loaded yet (and onMutate cancelled the read).
        queryClient.invalidateQueries({ queryKey: key });
      }
      queryClient.invalidateQueries({ queryKey: measureKeys.logs(taskId, dateKey) });
      if (completionChanged) invalidateCompletionSurfaces(queryClient);
    },
    // A failed write: whatever was shown ahead of the answer is re-read.
    reload: () => queryClient.invalidateQueries({ queryKey: measureKeys.all }),
  };
}

interface LogMeasureResult {
  /** The day's sum after this log. */
  total: number;
  /** Set when THIS log reached the target and completed the practice. */
  completion: CompleteTaskResult | null;
}

export function useLogMeasure() {
  const { queryClient, settle, reload } = useSettleMeasure();
  return useMutation({
    mutationFn: async (p: {
      task: TaskWithSubs;
      amount: number;
      dateKey: string;
    }): Promise<LogMeasureResult> => {
      // A past day: should this log complete the practice, the completion is
      // stamped at noon of that day, as every retro completion is.
      const retro = p.dateKey !== dateKeyFromLocal(new Date());
      const { data, error } = await supabase.rpc('log_task_measure', {
        p_task_id: p.task.id,
        p_amount: p.amount,
        p_local_date: p.dateKey,
        ...(retro ? { p_completed_at: noonOfDateKey(p.dateKey).toISOString() } : {}),
      });
      if (error) throw error;
      return data as LogMeasureResult;
    },
    onMutate: async ({ task, amount, dateKey }) => {
      const key = measureKeys.totals(dateKey);
      // A read that started before the write must not land on top of the bump.
      await queryClient.cancelQueries({ queryKey: key });
      // Nothing loaded yet = nothing to bump (a partial map would read as
      // "the other practices have no logs").
      queryClient.setQueryData<MeasureTotals>(key, (old) =>
        old ? { ...old, [task.id]: (old[task.id] ?? 0) + amount } : old,
      );
    },
    onSuccess: (result, { task, dateKey }) => {
      settle({ taskId: task.id, dateKey }, result.total, result.completion != null);
      // Counts only: never the amount, the unit or the practice.
      track('measure_log');
      if (result.completion) track('measure_auto_complete');
    },
    onError: reload,
  });
}

export function useDeleteMeasureLog() {
  const { settle, reload } = useSettleMeasure();
  return useMutation({
    mutationFn: async (p: MeasureTarget & { logId: number }) => {
      const { data, error } = await supabase.rpc('delete_task_measure_log', {
        p_log_id: p.logId,
      });
      if (error) throw error;
      // completion_undone: removing the log dropped the sum below the target
      // and the automatic completion was refunded.
      return data as { total: number; completion_undone: boolean };
    },
    onSuccess: (result, target) => settle(target, result.total, result.completion_undone),
    onError: reload,
  });
}
