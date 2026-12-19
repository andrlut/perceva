import { create } from 'zustand';

import type { OnbDevice } from './core/types';

/**
 * Dev-only, in-memory switches of the onboarding's dev panel (/comeco/dev),
 * used to photograph states that need a phone, a session or a server answer.
 * Nothing here is stored, and outside `__DEV__` every read answers null (or
 * false) and every write does nothing, so the shipped app cannot be forced.
 */

/** Button layout of the account screen. */
export type DevAccountVariant = 'iosApple' | 'ios' | 'android' | 'web';

/**
 * A state of the save screen, shown without a session and without a request.
 * `pay` applies to `done` and `updated`; `later` adds the second button to
 * `offline` and `error` (as from the second failure on).
 */
export interface DevSaveState {
  state: 'progress' | 'done' | 'offline' | 'error' | 'existing' | 'keepConfirm' | 'updated';
  pay?: 'credited' | 'notCredited' | 'none';
  later?: boolean;
}

/** The notification question (`ask`) or one of its outcome lines, rendered even on web. */
export type DevNotifyOutcome = 'ask' | 'on' | 'declined' | 'refusedIos' | 'refusedAndroid';

export interface OnbDevOverrides {
  /** Forced platform variant for the account screen. */
  account: DevAccountVariant | null;
  /** Forced state for `save`. */
  save: DevSaveState | null;
  /** Forced notify outcome. */
  notify: DevNotifyOutcome | null;
  /** Forced `post` for `mood` and `closing`. */
  post: NonNullable<OnbDevice['post']> | null;
  /** Forced local date (`YYYY-MM-DD`) for the seasonal texts and the Letter row. */
  today: string | null;
}

const NONE: OnbDevOverrides = { account: null, save: null, notify: null, post: null, today: null };

const useStore = create<OnbDevOverrides>(() => NONE);

/**
 * `force` keeps the gate inside the flow for the rest of the JS session. It is
 * a plain field, not store state: the gate reads and sets it while rendering,
 * where a store update would re-render other components mid-render.
 */
let force = false;

export const devOverrides = {
  get force(): boolean {
    return __DEV__ && force;
  },
  set force(value: boolean) {
    if (__DEV__) force = value;
  },
};

/** The current value of one override; always null outside `__DEV__`. */
export function useDevOverride<K extends keyof OnbDevOverrides>(name: K): OnbDevOverrides[K] | null {
  const value = useStore((s) => s[name]);
  return __DEV__ ? value : null;
}

/** For code that is not a component. Always null outside `__DEV__`. */
export function getDevOverride<K extends keyof OnbDevOverrides>(name: K): OnbDevOverrides[K] | null {
  return __DEV__ ? useStore.getState()[name] : null;
}

export function setDevOverride<K extends keyof OnbDevOverrides>(name: K, value: OnbDevOverrides[K]): void {
  if (!__DEV__) return;
  useStore.setState({ [name]: value } as Pick<OnbDevOverrides, K>);
}

/** Clears every override except `force`. */
export function clearDevOverrides(): void {
  if (!__DEV__) return;
  useStore.setState(NONE);
}
