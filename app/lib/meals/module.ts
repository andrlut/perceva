import { useEffect, useMemo } from 'react';

import { useCharacter } from '@/lib/api/character';
import { useActiveTasks } from '@/lib/api/tasks';
import type { TaskWithSubs } from '@/lib/db/types';
import { useModuleEnabled, useSetModule } from '@/lib/modules';

import { mealsLiberado } from './flags';
import type { MealConfig } from './rules';
import { useMeals } from './store';

/**
 * Comer bem as a MODULE (key `refeicoes`, lib/modules.ts). Under it lives
 * ONE ordinary practice: the module's practice is the first active practice
 * (in the person's own order) that has a meal config on this phone. A person
 * who already had a Refeições practice keeps it: the module adopts it, it
 * never makes a second one.
 *
 * The practice lists (Hoje, Todas) leave out every Refeições practice, on or
 * off: on, the Hoje card is the door; off, the module is invisible (nothing
 * is deleted, the days and completions stay). The calendar, the history and
 * the connector still show it: it is an ordinary practice there.
 */
export interface MealsModule {
  /** This build offers the module (`mealsLiberado`). */
  available: boolean;
  /** The module is on. false while the profile loads (fails closed). */
  on: boolean;
  /** Profile, meals on this phone and the practice list are loaded. */
  known: boolean;
  /** The module's practice, or null (none yet, or not known yet). */
  task: TaskWithSubs | null;
  config: MealConfig | null;
}

export function useMealsModule(): MealsModule {
  const available = mealsLiberado();
  const character = useCharacter();
  const on = useModuleEnabled('refeicoes');
  const meals = useMeals();
  const active = useActiveTasks();
  const known = available && character.data != null && meals.ready && active.data != null;
  const task = useMemo(
    () => (known ? (active.data ?? []).find((x) => meals.state.configs[x.id] != null) ?? null : null),
    [known, active.data, meals.state.configs],
  );
  return {
    available,
    on: available && on,
    known,
    task,
    config: task ? meals.state.configs[task.id] ?? null : null,
  };
}

/**
 * The practices the lists leave out: every Refeições practice on this phone.
 * Empty while the meals are not known yet (the lists show everything until
 * then; the store loads from the phone in a few milliseconds).
 */
export function useMealsHiddenIds(): ReadonlySet<string> {
  const available = mealsLiberado();
  const meals = useMeals();
  const sig = available && meals.ready ? Object.keys(meals.state.configs).sort().join(',') : '';
  return useMemo(() => new Set(sig ? sig.split(',') : []), [sig]);
}

/** Once per session: the switch-on write below runs at most once. */
let adoptTried = false;

/**
 * Whoever already had a Refeições practice before it became a module starts
 * with the module ON: their practice left the lists, and without this the
 * meals would vanish from the screen. Only while the flag was never written
 * (a person who switched it off keeps it off). One write, ever.
 */
export function useAdoptMealsModule(): void {
  const available = mealsLiberado();
  const character = useCharacter();
  const meals = useMeals();
  const setModule = useSetModule();
  const stored = character.data?.profile.modules as Record<string, unknown> | null | undefined;
  const never = character.data != null && !(stored != null && 'refeicoes' in stored);
  const has = meals.ready && Object.keys(meals.state.configs).length > 0;
  const { mutate } = setModule;
  useEffect(() => {
    if (!available || !never || !has || adoptTried) return;
    adoptTried = true;
    mutate({ key: 'refeicoes', value: true });
  }, [available, never, has, mutate]);
}
