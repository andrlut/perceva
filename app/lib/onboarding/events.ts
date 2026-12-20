import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { OnboardingEventName } from '@/lib/analytics/onboardingEvents';
import { track } from '@/lib/analytics/track';
import { BINARY_VERSION } from '@/lib/api/appConfig';
import { supabase } from '@/lib/supabase';

import type { OnbCounterStep, OnbStepId, ScreenId } from './core/types';
import { STEP_ID } from './core/types';
import { countOnb } from './counter';
import { ONB_EVENTS_KEY, useOnbDevice } from './device';

/**
 * The funnel of the new onboarding. Every function here does four things:
 * dedupe once per install, add to the anonymous counter (when the step has a
 * counter id), build the props, and send the event or queue it.
 *
 * Before an account exists nothing can be sent as an event, so events wait in
 * a queue on the phone and go out in ONE insert after the save. Props never
 * carry the content of an answer: no rating, area, sentence, practice, mood
 * or time of day, and nothing from screen 2.
 */

type Props = Record<string, string | number | boolean | null>;
interface QueuedEvent {
  name: OnboardingEventName;
  props: Props;
}

/** The flow produces about 30 events; an append beyond the cap is dropped (oldest kept). */
const QUEUE_CAP = 60;

// ── Session knowledge without a hook ─────────────────────────────────────────

let hasSession = false;
let sessionKnown: Promise<void> | null = null;

/** Starts with the first event, never at import time (the root layout imports this file). */
function watchSession(): Promise<void> {
  if (!sessionKnown) {
    sessionKnown = supabase.auth.getSession().then(
      ({ data }) => {
        hasSession = !!data.session;
      },
      () => {},
    );
    supabase.auth.onAuthStateChange((_event, session) => {
      hasSession = !!session;
    });
  }
  return sessionKnown;
}

// ── The queue ────────────────────────────────────────────────────────────────

/** Appends and the flush run one at a time, so two quick events cannot lose one another. */
let chain: Promise<void> = Promise.resolve();

async function readQueue(): Promise<QueuedEvent[]> {
  const raw = await AsyncStorage.getItem(ONB_EVENTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { v?: unknown; items?: unknown };
    return parsed.v === 1 && Array.isArray(parsed.items) ? (parsed.items as QueuedEvent[]) : [];
  } catch {
    return [];
  }
}

function enqueue(item: QueuedEvent): void {
  chain = chain.then(async () => {
    try {
      const items = await readQueue();
      if (items.length >= QUEUE_CAP) return;
      items.push(item);
      await AsyncStorage.setItem(ONB_EVENTS_KEY, JSON.stringify({ v: 1, items }));
    } catch {
      // best effort: the anonymous counter already counted the step
    }
  });
}

/**
 * Sends the queued events in one insert, so the flush lands whole or not at
 * all; the queue is deleted only after success. Called after the first save
 * and after the existing-account choice, and at each launch while something
 * is left. Never for another account than the one that saved.
 *
 * It inserts directly because `track()` reports nothing back; the envelope is
 * the same two keys, last. The original time travels in `props.t`.
 */
export function flushOnbQueue(): Promise<boolean> {
  const run = chain.then(async (): Promise<boolean> => {
    try {
      const items = await readQueue();
      if (items.length === 0) return true;
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id ?? null;
      const saved = useOnbDevice.getState().device?.saved ?? null;
      if (!uid || !saved || saved.uid !== uid) return false;
      const rows = items.map((e) => ({
        name: e.name,
        props: { ...e.props, app_version: BINARY_VERSION, os: Platform.OS },
      }));
      const { error } = await supabase.from('app_event').insert(rows);
      if (error) return false;
      await AsyncStorage.removeItem(ONB_EVENTS_KEY);
      return true;
    } catch {
      return false;
    }
  });
  chain = run.then(
    () => {},
    () => {},
  );
  return run;
}

// ── One event ────────────────────────────────────────────────────────────────

function emit(
  key: string,
  counter: OnbCounterStep | null,
  name: OnboardingEventName,
  step: OnbStepId,
  own: Props,
  t: number = Date.now(),
): void {
  const store = useOnbDevice.getState();
  const device = store.device;
  if (!device) {
    // The record is read at launch; an event that beats it waits for it.
    void store.load().then(() => {
      if (useOnbDevice.getState().device) emit(key, counter, name, step, own, t);
    });
    return;
  }
  // Only an install that was given the new flow reports it (every event says
  // `variant: 'new'`). A flow address opened by link on any other device counts nothing.
  if (device.variant !== 'new' && !__DEV__) return;
  if (device.seen.includes(key)) return;
  void store.markSeen(key);
  if (counter) countOnb(counter);
  void watchSession().then(() => {
    // `pre`: it happened before the account existed (and was queued).
    const props: Props = { step, t, pre: !hasSession, variant: 'new', ...own };
    if (hasSession) track(name, props);
    else enqueue({ name, props });
  });
}

// ── The funnel API ───────────────────────────────────────────────────────────

/**
 * A screen was shown. Does nothing for `closer` and `want` (those two are
 * never counted as seen, or the short path would reveal the screen-2 answer)
 * and for `save` (no step id).
 */
export function onbStep(screen: ScreenId): void {
  if (screen === 'closer' || screen === 'want') return;
  const step = STEP_ID[screen];
  if (!step) return;
  // Every "seen" step id is also a counter id.
  emit(`s:${step}`, step as OnbCounterStep, 'onb_step', step, {});
}

/**
 * An optional answer was given, or the screen was left without one. Screens 5
 * and 7 only ever report "answered": the overloads make a "skipped" there a
 * compile error. For `vote` and `mood` the first outcome wins.
 */
export function onbAnswer(screen: 'closer' | 'want', outcome: 'answered'): void;
export function onbAnswer(screen: 'vote' | 'mood', outcome: 'answered' | 'skipped'): void;
export function onbAnswer(screen: 'closer' | 'want' | 'vote' | 'mood', outcome: 'answered' | 'skipped'): void {
  const step = STEP_ID[screen];
  if (!step) return;
  if (screen === 'closer' || screen === 'want') {
    if (outcome !== 'answered') return;
    emit(`a:${step}:answered`, screen === 'closer' ? 'closer_done' : 'phrase_done', 'onb_answer', step, {
      outcome,
    });
    return;
  }
  const counter: OnbCounterStep | null =
    screen === 'vote' ? (outcome === 'answered' ? 'vote_done' : 'vote_later') : outcome === 'answered' ? 'mood_done' : null;
  emit(`a:${step}`, counter, 'onb_answer', step, { outcome });
}

/** The install came from the website with valid ratings. No referrer content is sent. */
export function onbFromWeb(): void {
  emit('w', 'from_web', 'onb_from_web', 'welcome', {});
}

/**
 * An account was created or signed in. `method` comes from the session
 * (`user.app_metadata.provider`), never from the last button pressed.
 */
export function onbAccount(method: 'apple' | 'google' | 'email', existing: boolean): void {
  emit('acc', null, 'onb_account', 'account', { method, existing });
}

/** `apply_onboarding` answered. */
export function onbSave(status: 'applied' | 'already_applied' | 'existing_account', mode: 'new' | 'update'): void {
  const counter: OnbCounterStep | null =
    status === 'existing_account' ? (mode === 'new' ? 'saved_existing' : null) : 'saved';
  emit(`sv:${status}:${mode}`, counter, 'onb_save', 'account', { status, mode });
}

/** The reminder question, asked on the first-vote screen. */
export function onbNotif(stage: 'ask' | 'yes' | 'no' | 'granted' | 'denied'): void {
  const counter: OnbCounterStep | null =
    stage === 'ask' ? 'notif_ask' : stage === 'yes' ? 'notif_yes' : stage === 'granted' ? 'notif_granted' : null;
  emit(`n:${stage}`, counter, 'onb_notif', 'vote', { stage });
}

/** The final button. `kept`: null = new account, true = kept the account's data, false = updated it. */
export function onbDone(kept: boolean | null): void {
  emit('d', 'done', 'onb_done', 'close', { kept });
}
