import * as Haptics from 'expo-haptics';
import { type ReactNode, useState } from 'react';
import { Alert } from 'react-native';

import { MeasureLogSheet } from '@/components/practices/MeasureLogSheet';
import { useLogMeasure, useMeasureTotals } from '@/lib/api/measure';
import type { CompleteTaskResult } from '@/lib/api/tasks';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { isMeasured, type Measured, measureStepOf } from '@/lib/measure';

/** What a measured practice hands its TaskCard (the card's `measure` prop). */
export interface CardMeasure {
  /** The day's logged sum. */
  total: number;
  /** The "+" button: one step. */
  onStep: () => void;
  /** Holding the "+", or swiping right: the exact-amount sheet. */
  onOpen: () => void;
}

interface Options {
  /** The local day the screen is showing. */
  dateKey: string;
  /** The practices the screen lists that day (decides whether the day's
   *  sums are fetched at all). */
  tasks: readonly TaskWithSubs[] | undefined;
  /** A log reached the target and the server completed the practice. */
  onAutoComplete: (completion: CompleteTaskResult) => void;
}

/**
 * Prática medida on a list of TaskCards — the same behaviour on every screen
 * that lists practices (Hoje, the calendar's day, Todas as práticas):
 *
 *   - the card's button adds one step instead of completing;
 *   - holding it, or swiping right, opens the sheet for an exact amount;
 *   - the practice completes on the server when the sum reaches the target.
 *
 * `cardMeasure(task)` is the card's `measure` prop (undefined for a yes/no
 * practice); `sheet` is rendered once by the host.
 */
export function useMeasureCards({ dateKey, tasks, onAutoComplete }: Options): {
  cardMeasure: (task: TaskWithSubs) => CardMeasure | undefined;
  sheet: ReactNode;
} {
  const { t } = useT();
  const totals = useMeasureTotals(dateKey, tasks?.some(isMeasured) ?? false).data;
  const logMeasure = useLogMeasure();
  const [sheetTask, setSheetTask] = useState<Measured<TaskWithSubs> | null>(null);

  const log = (task: Measured<TaskWithSubs>, amount: number, fromSheet = false) => {
    // One at a time: the progress on screen is what the next log adds to.
    if (logMeasure.isPending) return;
    if (!fromSheet) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    logMeasure.mutate(
      { task, amount, dateKey },
      {
        onSuccess: (result) => {
          if (fromSheet) setSheetTask(null);
          if (result.completion) onAutoComplete(result.completion);
        },
        onError: (err) =>
          Alert.alert(
            t('measure.errors.log'),
            err instanceof Error ? err.message : t('common.unknownError'),
          ),
      },
    );
  };

  const cardMeasure = (task: TaskWithSubs): CardMeasure | undefined =>
    isMeasured(task)
      ? {
          total: totals?.[task.id] ?? 0,
          onStep: () => log(task, measureStepOf(task)),
          onOpen: () => setSheetTask(task),
        }
      : undefined;

  const sheet = (
    <MeasureLogSheet
      task={sheetTask}
      dateKey={dateKey}
      total={sheetTask ? totals?.[sheetTask.id] ?? 0 : 0}
      logging={logMeasure.isPending}
      onLog={(amount) => sheetTask && log(sheetTask, amount, true)}
      onClose={() => setSheetTask(null)}
    />
  );

  return { cardMeasure, sheet };
}
