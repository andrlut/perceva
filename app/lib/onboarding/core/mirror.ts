/**
 * The sentences of the mirror (screen 4), as i18n keys. No text lives here:
 * the wording is in `onboarding.mirror.*` and the rules (M1 to M5, with the
 * TOP, LOW and TAIL tables) are section 3.5 of the copy deck.
 */
import type { AreaId } from './types';
import { AREA_ORDER } from './types';

/** Keys relative to `onboarding.mirror.`. */
export type MirrorKey =
  | 'topOne'
  | 'topTwo'
  | 'topMany'
  | 'lowOne'
  | 'lowTwo'
  | 'lowMany'
  | 'zeroOne'
  | 'zeroTwo'
  | 'zeroMany'
  | 'othersEqual'
  | 'othersZero'
  | 'allEqual'
  | 'allZero'
  | 'tail.mixed'
  | 'tail.low'
  | 'tail.high'
  | 'tail.equal'
  | 'tail.zero';

/**
 * One sentence. `params` carries raw values, never text: `a` and `b` are area
 * ids (the screen turns them into `dimensions.<id>.label`), `score` is a
 * rating to print with `fmtScore`, `n` is a count of areas.
 */
export interface MirrorLine {
  key: MirrorKey;
  params?: Record<string, string | number>;
}

type TailKey = Extract<MirrorKey, `tail.${string}`>;

function tail(max: number, min: number): TailKey {
  if (max <= 2) return 'tail.low';
  if (min >= 4) return 'tail.high';
  return 'tail.mixed';
}

/**
 * Two or three sentences for six ratings, in the order they are shown. Inside
 * a sentence areas keep AREA_ORDER, and an area is never named as both highest
 * and lowest. Returns nothing while a rating is missing.
 */
export function mirrorLines(ratings: Partial<Record<AreaId, number>>): MirrorLine[] {
  const values: number[] = [];
  for (const a of AREA_ORDER) {
    const v = ratings[a];
    if (typeof v !== 'number') return [];
    values.push(v);
  }
  const at = (v: number): AreaId[] => AREA_ORDER.filter((_, i) => values[i] === v);

  const distinct = [...new Set(values)].sort((x, y) => y - x);
  const max = distinct[0] as number;
  const min = distinct[distinct.length - 1] as number;
  const top = at(max);
  const low = at(min);

  // M1, M2: the six are equal.
  if (distinct.length === 1) {
    if (max === 0) return [{ key: 'allZero' }, { key: 'tail.zero' }];
    return [{ key: 'allEqual', params: { score: max } }, { key: 'tail.equal' }];
  }

  const one = (key: MirrorKey, area: AreaId | undefined): MirrorLine => ({ key, params: { a: area ?? 'health' } });
  const two = (key: MirrorKey, areas: readonly AreaId[], score?: number): MirrorLine => {
    const [a, b] = AREA_ORDER.filter((x) => areas.includes(x));
    const params: Record<string, string | number> = { a: a ?? 'health', b: b ?? 'health' };
    if (score !== undefined) params.score = score;
    return { key, params };
  };
  const end: MirrorLine = { key: tail(max, min) };

  if (distinct.length === 2) {
    // M3: one area above five equal ones.
    if (top.length === 1) {
      const others: MirrorLine = min === 0 ? { key: 'othersZero' } : { key: 'othersEqual', params: { score: min } };
      return [one('topOne', top[0]), others, end];
    }
    // M4: one area below five equal ones.
    if (low.length === 1) {
      return [one(min === 0 ? 'zeroOne' : 'lowOne', low[0]), { key: 'othersEqual', params: { score: max } }, end];
    }
  }

  // M5: TOP + LOW + TAIL.
  let topLine: MirrorLine;
  if (top.length === 2) {
    topLine = two('topTwo', top);
  } else if (top.length === 1) {
    const second = at(distinct[1] as number);
    topLine = second.length === 1 ? two('topTwo', [...top, ...second]) : one('topOne', top[0]);
  } else {
    topLine = { key: 'topMany', params: { n: top.length, score: max } };
  }

  let lowLine: MirrorLine;
  if (low.length === 1) {
    lowLine = one(min === 0 ? 'zeroOne' : 'lowOne', low[0]);
  } else if (low.length === 2) {
    lowLine = min === 0 ? two('zeroTwo', low) : two('lowTwo', low, min);
  } else {
    lowLine =
      min === 0
        ? { key: 'zeroMany', params: { n: low.length } }
        : { key: 'lowMany', params: { n: low.length, score: min } };
  }

  return [topLine, lowLine, end];
}
