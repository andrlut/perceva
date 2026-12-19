import { useEffect, useMemo } from 'react';

import { useCharacter } from '@/lib/api/character';
import { useActiveTasks, useArchiveTask, useRestoreTask } from '@/lib/api/tasks';
import type { TaskWithSubs } from '@/lib/db/types';
import { useModuleEnabled, useSetModule } from '@/lib/modules';

import { mealsLiberado } from './flags';
import type { MealConfig } from './rules';
import { type MealsState, setMealModuleTask, useMeals } from './store';

/**
 * Comer bem as a MODULE (key `refeicoes`, lib/modules.ts). Under it lives
 * ONE ordinary practice, pinned on this phone (`MealsState.module`) when the
 * module is set up. Before the pin, it is the first active practice (in the
 * person's own order) with a meal config: whoever already had a Refeições
 * practice keeps it, the module adopts it and never makes a second one.
 *
 * Only that practice is Refeições. With the module on it is not in the
 * practice lists (Hoje, Todas): the Hoje card is its door, and it still keeps
 * the day open until its meals close it. Switching the module off archives
 * it (useSwitchOffMeals) and switching it on again restores the same
 * practice (/refeicoes): off, nothing is left open on any day, and the
 * calendar and the connector keep its history like any archived practice.
 * A second practice with a config from before the module is a plain one.
 */
export interface MealsModule {
  /** This build offers the module (`mealsLiberado`). */
  available: boolean;
  /** The module is on. false while the profile loads (fails closed). */
  on: boolean;
  /** Profile, meals on this phone and the practice list are loaded. */
  known: boolean;
  /** The module's practice id, active or archived; null when there is none
   *  yet (or it is not known yet). */
  taskId: string | null;
  /** That practice while it is active; null when archived or missing. */
  task: TaskWithSubs | null;
  config: MealConfig | null;
}

function moduleTaskId(state: MealsState, active: readonly TaskWithSubs[]): string | null {
  return state.module ?? active.find((x) => state.configs[x.id] != null)?.id ?? null;
}

export function useMealsModule(): MealsModule {
  const available = mealsLiberado();
  const character = useCharacter();
  const on = useModuleEnabled('refeicoes');
  const meals = useMeals();
  const active = useActiveTasks();
  const known = available && character.data != null && meals.ready && active.data != null;
  const taskId = known ? moduleTaskId(meals.state, active.data ?? []) : null;
  const task = useMemo(
    () => (taskId ? (active.data ?? []).find((x) => x.id === taskId) ?? null : null),
    [taskId, active.data],
  );
  return {
    available,
    on: available && on,
    known,
    taskId,
    task,
    config: taskId ? meals.state.configs[taskId] ?? null : null,
  };
}

/**
 * The practice the lists leave out (and Hoje counts as open on its own): the
 * module's, while the module is on. Once pinned it is known as soon as this
 * phone's meals are read, without waiting for the practice list (or a cold
 * start would flash it as a plain card). null otherwise — the lists show
 * everything until the module is known.
 */
export function useMealsListHiddenId(): string | null {
  const mod = useMealsModule();
  const meals = useMeals();
  if (!mod.on) return null;
  if (meals.ready && meals.state.module) return meals.state.module;
  return mod.task?.id ?? null;
}

/** The practices that are "Refeições", for other features (the Missões
 *  "Comer bem" mission): the module's, while the module is on and set up.
 *  With the module off there are none (its invite opens /refeicoes, which
 *  restores or creates the practice and switches the module on). While
 *  `ready` is false nothing is known yet — never read that as "none". */
export function useMealPractices(): { ready: boolean; taskIds: string[] } {
  const mod = useMealsModule();
  const id = mod.on && mod.task && mod.config ? mod.task.id : null;
  const taskIds = useMemo(() => (id ? [id] : []), [id]);
  return { ready: mod.known, taskIds };
}

/** The accounts this session already tried to switch on (one write each). */
const adoptTried = new Set<string>();

/**
 * Whoever already had a Refeições practice before it became a module starts
 * with the module ON: their practice left the lists, and without this the
 * meals would vanish from the screen. Only while the flag was never written
 * (a person who switched it off keeps it off) and only for a practice that is
 * still active. One write per account.
 *
 * Also pins the module's practice once the module is on, so reordering the
 * practices, or a second one with a config, never moves it.
 */
export function useAdoptMealsModule(): void {
  const mod = useMealsModule();
  const character = useCharacter();
  const meals = useMeals();
  const owner = character.data?.character.id ?? null;
  const stored = character.data?.profile.modules as Record<string, unknown> | null | undefined;
  const never = character.data != null && !(stored != null && 'refeicoes' in stored);
  const adoptable = never && mod.task != null && mod.config != null;
  const { mutate } = useSetModule();
  useEffect(() => {
    if (!owner || !adoptable || adoptTried.has(owner)) return;
    adoptTried.add(owner);
    mutate({ key: 'refeicoes', value: true });
  }, [owner, adoptable, mutate]);

  const pin = mod.on && meals.ready && meals.state.module == null ? mod.task?.id ?? null : null;
  const { update } = meals;
  useEffect(() => {
    if (pin) void setMealModuleTask(update, pin);
  }, [pin, update]);
}

/**
 * Switching the module off: the practice goes to the archive first, then the
 * switch. If the switch fails the practice comes back, so "on" never ends up
 * without its practice. Rejects while the module is not known yet (nothing
 * changes then).
 */
export function useSwitchOffMeals(): () => Promise<void> {
  const mod = useMealsModule();
  const archive = useArchiveTask();
  const restore = useRestoreTask();
  const setModule = useSetModule();
  return async () => {
    if (!mod.known) throw new Error('meals_not_ready');
    const id = mod.task?.id ?? null;
    if (id) await archive.mutateAsync(id);
    try {
      await setModule.mutateAsync({ key: 'refeicoes', value: false });
    } catch (e) {
      if (id) restore.mutate(id);
      throw e;
    }
  };
}
