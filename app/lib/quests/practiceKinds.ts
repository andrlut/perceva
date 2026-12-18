import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useCharacter } from '@/lib/api/character';

/**
 * Practice kinds a day mission can name (`requirements[0].practice`) — how
 * the start flow recognizes the practice that counts.
 *
 *   meals   the Refeições practice (Comer bem, `lib/meals`): its day is
 *           complete when every meal is logged (a skipped meal counts), and
 *           that closes the day with one ordinary completion — which is what
 *           the mission counts.
 *
 * What makes a practice "Refeições" lives only on this phone: the meals
 * store keeps one config per practice under `perceva.meals.v1.<character>`.
 * This reads just the ids of that map — the same answer as
 * `useMealPractices().taskIds` in `lib/meals/store.ts`, kept as a reader of
 * its own so Missões builds without that module. With both on one branch,
 * swapping this for `useMealPractices()` is a one-line change.
 *
 * Re-read on focus: the mission sends people to the practice form to make
 * the Refeições practice, and the board must see it when they come back.
 */
const MEALS_KEY_PREFIX = 'perceva.meals.v1.';

export interface PracticeKinds {
  /** false until the phone's list was read at least once for this account. */
  ready: boolean;
  /** Bumps on every read — lets a caller wait for the read after a return. */
  version: number;
  mealTaskIds: ReadonlySet<string>;
  isOfKind: (taskId: string, kind: string) => boolean;
}

const EMPTY: ReadonlySet<string> = new Set();

export function usePracticeKinds(): PracticeKinds {
  const owner = useCharacter().data?.character.id ?? null;
  const [read, setRead] = useState<{ owner: string; ids: ReadonlySet<string>; version: number } | null>(
    null,
  );
  const seq = useRef(0);

  useFocusEffect(
    useCallback(() => {
      if (!owner) return;
      let alive = true;
      void AsyncStorage.getItem(`${MEALS_KEY_PREFIX}${owner}`)
        .then((raw) => mealIdsFrom(raw))
        .catch(() => EMPTY)
        .then((ids) => {
          if (!alive) return;
          seq.current += 1;
          setRead({ owner, ids, version: seq.current });
        });
      return () => {
        alive = false;
      };
    }, [owner]),
  );

  const current = read && read.owner === owner ? read : null;
  const mealTaskIds = current?.ids ?? EMPTY;
  const isOfKind = useCallback(
    (taskId: string, kind: string) => (kind === 'meals' ? mealTaskIds.has(taskId) : false),
    [mealTaskIds],
  );

  return { ready: current != null, version: current?.version ?? 0, mealTaskIds, isOfKind };
}

/** The practice ids in the stored meals state; anything unreadable = none. */
export function mealIdsFrom(raw: string | null): ReadonlySet<string> {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as { configs?: unknown };
    const configs = parsed?.configs;
    if (!configs || typeof configs !== 'object') return EMPTY;
    return new Set(Object.keys(configs as Record<string, unknown>));
  } catch {
    return EMPTY;
  }
}
