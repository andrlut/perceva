import { useCallback, useMemo } from 'react';

import { mealsLiberado } from '@/lib/meals/flags';
import { useMealPractices } from '@/lib/meals/module';

/**
 * Practice kinds a day mission can name (`requirements[0].practice`) — how
 * the start flow recognizes the practice that counts.
 *
 *   meals   the Refeições practice (Comer bem, `lib/meals`): its day is
 *           complete when every meal is logged (a skipped meal counts), and
 *           that closes the day with one ordinary completion — which is what
 *           the mission counts. Which practices are Refeições lives only on
 *           this phone (`useMealPractices`). Behind `mealsLiberado()`: with
 *           the kill-switch off the kind does not exist and the mission that
 *           names it is not offered.
 */
export type PracticeKind = 'meals';

export interface PracticeKinds {
  /** false until this phone's list is loaded: "not known yet" ≠ "none". */
  ready: boolean;
  /** Whether a kind can be offered at all (its feature switched on). */
  available: (kind: string) => kind is PracticeKind;
  mealTaskIds: ReadonlySet<string>;
  isOfKind: (taskId: string, kind: string) => boolean;
}

export function usePracticeKinds(): PracticeKinds {
  const mealsOn = mealsLiberado();
  const meals = useMealPractices();
  const mealTaskIds = useMemo(
    () => new Set(mealsOn ? meals.taskIds : []),
    [mealsOn, meals.taskIds],
  );
  const available = useCallback(
    (kind: string): kind is PracticeKind => kind === 'meals' && mealsOn,
    [mealsOn],
  );
  const isOfKind = useCallback(
    (taskId: string, kind: string) => (kind === 'meals' ? mealTaskIds.has(taskId) : false),
    [mealTaskIds],
  );
  return { ready: !mealsOn || meals.ready, available, mealTaskIds, isOfKind };
}
