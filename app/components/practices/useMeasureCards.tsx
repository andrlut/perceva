import * as Haptics from 'expo-haptics';
import { type ReactNode, useState } from 'react';
import { Alert } from 'react-native';

import { MeasureLogSheet } from '@/components/practices/MeasureLogSheet';
import { type LogMeasureResult, useLogMeasure } from '@/lib/api/measure';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { isMeasured, type Measured, measureStepOf } from '@/lib/measure';

interface Options {
  /** The local day the screen is showing. */
  dateKey: string;
  /** Set when that day is in the past: a moment on it (noon, as the retro
   *  completions use), for the completion a log may create. */
  completedAt?: string;
  /** That day's logged sum per practice id. */
  totals: Record<string, number> | undefined;
  /** A log reached the target and the server completed the practice. */
  onAutoComplete?: (task: Measured<TaskWithSubs>, result: LogMeasureResult) => void;
}

/** What a measured practice changes on its TaskCard. Empty for a yes/no one,
 *  so a host can spread it over its own props unconditionally. */
export interface MeasureCardProps {
  measureTotal?: number;
  onComplete?: () => void;
  onCheckLongPress?: () => void;
  onSwipeComplete?: () => void;
}

/**
 * Prática medida on a list of TaskCards — the same behaviour on every screen
 * that lists practices (Hoje, the calendar's day, Todas as práticas):
 *
 *   - the card's button adds one step instead of completing;
 *   - holding it, or swiping right, opens the sheet for an exact amount;
 *   - the practice completes on the server when the sum reaches the target.
 *
 * `cardProps(task)` goes AFTER the host's own TaskCard props; `sheet` is
 * rendered once by the host.
 */
export function useMeasureCards({ dateKey, completedAt, totals, onAutoComplete }: Options): {
  cardProps: (task: TaskWithSubs) => MeasureCardProps;
  sheet: ReactNode;
  isPending: boolean;
} {
  const { t } = useT();
  const logMeasure = useLogMeasure();
  const [sheetTask, setSheetTask] = useState<Measured<TaskWithSubs> | null>(null);

  const handleLogged = (task: Measured<TaskWithSubs>, result: LogMeasureResult) => {
    if (result.completed) onAutoComplete?.(task, result);
  };

  const addStep = (task: Measured<TaskWithSubs>) => {
    // One at a time: the progress on screen is what the next tap adds to.
    if (logMeasure.isPending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    logMeasure.mutate(
      {
        task,
        amount: measureStepOf(task),
        ...(completedAt ? { localDate: dateKey, completedAt } : {}),
      },
      {
        onSuccess: (result) => handleLogged(task, result),
        onError: (err) =>
          Alert.alert(
            t('measure.errors.log'),
            err instanceof Error ? err.message : t('common.unknownError'),
          ),
      },
    );
  };

  const cardProps = (task: TaskWithSubs): MeasureCardProps => {
    if (!isMeasured(task)) return {};
    const open = () => setSheetTask(task);
    return {
      measureTotal: totals?.[task.id] ?? 0,
      onComplete: () => addStep(task),
      onCheckLongPress: open,
      onSwipeComplete: open,
    };
  };

  const sheet = (
    <MeasureLogSheet
      task={sheetTask}
      dateKey={dateKey}
      completedAt={completedAt}
      total={sheetTask ? totals?.[sheetTask.id] ?? 0 : 0}
      onClose={() => setSheetTask(null)}
      onLogged={handleLogged}
    />
  );

  return { cardProps, sheet, isPending: logMeasure.isPending };
}
