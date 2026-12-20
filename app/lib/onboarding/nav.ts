import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

import { isAppleSignInAvailable, isGoogleSignInAvailable, useAuthUser } from '@/lib/auth';

import { emptyDraft } from './core/draft';
import { nextScreen, prevScreen, progress, type FlowCtx, type OnbProgress } from './core/machine';
import type { ScreenId } from './core/types';
import { useDevOverride } from './devOverrides';
import { useOnbDraft } from './draft';

/**
 * Moving inside the flow. Every move is a `router.replace`, so the `comeco`
 * stack always holds exactly one screen and the draft's saved `screen` is the
 * whole navigation state: resuming and navigating are the same thing. The
 * only pushes are to `/login`, so that back returns to the flow.
 */

/**
 * The route of a screen. Cast on purpose: the typed-routes file is generated
 * by the dev server, and typecheck must not depend on it having run.
 */
export function onbHref(s: ScreenId): Href {
  return `/comeco/${s}` as Href;
}

/** The resolver: picks the screen to show from the draft and the device record. */
export const ONB_RESOLVER_HREF = '/comeco' as Href;

/** Same value as the tour: the primary button ignores presses in the first 650 ms after focus. */
export const ARRIVAL_GUARD_MS = 650;

/** The flow's only haptic (a selection tick). Never on web, never throws. */
export function onbHaptic(): void {
  if (Platform.OS === 'web') return;
  try {
    Haptics.selectionAsync().catch(() => {});
  } catch {
    // no haptics on this device
  }
}

/**
 * What the flow machine needs to know about the phone and the session. In a
 * dev build the dev panel can force the platform (it only changes the sign-in
 * buttons of the account screen).
 */
export function useOnbFlowCtx(): FlowCtx {
  const { userId } = useAuthUser();
  const forced = useDevOverride('account');
  const hasSession = userId !== null;
  // One object per answer, so the callbacks built on it keep their identity.
  return useMemo<FlowCtx>(() => {
    if (forced) {
      return {
        platform: forced === 'android' ? 'android' : forced === 'web' ? 'web' : 'ios',
        hasSession,
        appleEnabled: forced === 'iosApple',
        googleEnabled: forced === 'android',
      };
    }
    return {
      platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
      hasSession,
      appleEnabled: isAppleSignInAvailable,
      googleEnabled: isGoogleSignInAvailable,
    };
  }, [forced, hasSession]);
}

/** Stands in for the draft where the flow machine does not read it (after the save). Never stored. */
const NO_DRAFT = emptyDraft('1970-01-01T00:00:00.000Z');

export interface OnbNav {
  /** Goes to the next screen that applies to this person. Ignored in the first 650 ms after focus. */
  next: () => void;
  /** What the top-bar arrow does. The Android hardware back does the same. */
  back: () => void;
  /** False where the arrow is not shown (welcome, save, mood). */
  canGoBack: boolean;
  /** Act and position for the progress bar; null on the welcome screen. */
  progress: OnbProgress | null;
}

export interface OnbNavOptions {
  /**
   * Asked first on every back (arrow and hardware button). Return true when
   * the screen handled the press itself (the previous page inside `want`) or
   * wants it swallowed (the first vote's celebration, left only by "undo").
   */
  onBack?: () => boolean;
}

/**
 * Navigation of one flow screen. `next` and `back` ask the flow machine with
 * the draft as it is at that moment, write the target into the draft, then
 * replace the route.
 */
export function useOnbNav(screen: ScreenId, options?: OnbNavOptions): OnbNav {
  const router = useRouter();
  const draft = useOnbDraft((s) => s.draft);
  const ctx = useOnbFlowCtx();
  const focusedAt = useRef(0);
  const onBack = options?.onBack;

  const go = useCallback(
    (target: ScreenId) => {
      // Memory is written at once; the storage write follows.
      void useOnbDraft.getState().setScreen(target);
      router.replace(onbHref(target));
    },
    [router],
  );

  const next = useCallback(() => {
    if (Date.now() - focusedAt.current < ARRIVAL_GUARD_MS) return;
    const current = useOnbDraft.getState().draft;
    if (!current && screen !== 'save' && screen !== 'mood' && screen !== 'closing') {
      // No draft before the save: nothing to move on with. The resolver decides.
      router.replace(ONB_RESOLVER_HREF);
      return;
    }
    // After the save the draft is gone, and those moves do not read it.
    const target = nextScreen(screen, current ?? NO_DRAFT, ctx);
    // After the closing screen the gate leaves the flow, not this hook.
    if (target) go(target);
  }, [screen, ctx, go, router]);

  const back = useCallback(() => {
    if (onBack && onBack()) return;
    const current = useOnbDraft.getState().draft;
    const target = prevScreen(screen, current ?? NO_DRAFT, ctx);
    if (target) go(target);
  }, [screen, ctx, go, onBack]);

  useFocusEffect(
    useCallback(() => {
      focusedAt.current = Date.now();
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      // The hardware button exists on Android only (on web the call just logs an error).
      if (Platform.OS !== 'android') return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        // Welcome: the default (leave the app). Everywhere else the press is
        // handled or swallowed (save and mood have no way back).
        if (screen === 'welcome') return false;
        back();
        return true;
      });
      return () => sub.remove();
    }, [screen, back]),
  );

  return {
    next,
    back,
    canGoBack: prevScreen(screen, draft ?? NO_DRAFT, ctx) !== null,
    progress: progress(screen, draft, ctx),
  };
}
