'use no memo';

import {
  getWidgetInfo,
  requestPinWidget,
  requestWidgetUpdateById,
  type WidgetInfo,
  type WidgetTaskHandlerProps,
} from 'react-native-android-widget';

import type { AppEventName, AppEventProps } from '@/lib/analytics/track';
import type { UnlockFeature } from '@/lib/unlock/constants';

import { TODAY_WIDGET } from './gate';
import { DARK, LIGHT, type WidgetPalette } from './look';
import {
  WIDGET_ACTION,
  isWidgetTab,
  type PageData,
  type PageState,
  type PracticeRow,
  type WidgetTab,
  type WidgetUi,
} from './model';
import {
  completePractice,
  loadLearn,
  loadPractices,
  loadProfile,
  loadRewards,
  logMeasureStep,
  redeemReward,
  undoRedemption,
} from './pages';
import {
  dropAllPages,
  dropPagesOfOthers,
  dropUi,
  isSuspect,
  isUnlocked,
  markSuspect,
  readPage,
  readUi,
  resetUi,
  saveWidgetStore,
  setPending,
  whoAmI,
  widgetDateKey,
  widgetPrefs,
  widgetStore,
  widgetStoreSaved,
  withTimeout,
  writePage,
  writeUi,
  type Who,
  type WidgetPrefs,
} from './store';
import { WidgetView, type WidgetPage } from './WidgetView';

/**
 * Widget "Hoje" — the half that touches the widget library. Loaded only
 * through ./gate (never imported at the top of a file: see there).
 *
 * How a tap feels is decided here. The system hands each tap to the JS with
 * no screen, often on a cold process, so nothing is instant; what this file
 * guarantees is the order:
 *   1. the change is drawn at once, from what is already saved
 *      (the practice shows as done before the server is asked);
 *   2. the server is asked;
 *   3. the truth is drawn — the same picture when it worked; when it did
 *      not, a line saying so and the page read again.
 * System events (added, resized, the half-hourly update) draw the saved copy
 * first for the same reason, then the fresh read.
 *
 * What a failed write gives back by hand depends on what is KNOWN:
 *   - the server said no → the change is taken back here (it did not count);
 *   - no answer (timeout, connection lost) → nothing is taken back, since it
 *     may have gone through; the saved page is marked suspect instead: still
 *     shown (as out of date), but no tap writes from it until a read
 *     replaces it.
 * The saved page is never thrown away for a failure: with no connection it
 * is all there is to show.
 *
 * The system ends each event's task after 30 s, and stops the JS timers with
 * it: every wait here is counted against that (see timeLeft).
 */

type Store = Awaited<ReturnType<typeof widgetStore>>;
type Render = WidgetTaskHandlerProps['renderWidget'];

/** The app tabs that must be open before a page shows (lib/unlock). Perfil
 *  draws "Praticada", which has a door of its own behind the tab's. */
const GATES: Partial<Record<WidgetTab, UnlockFeature[]>> = {
  rewards: ['rewards'],
  profile: ['me', 'me_practiced'],
  learn: ['learning'],
};

/** A confirm this soon after arming is the second half of a double tap, not
 *  an answer to the question that was just drawn. */
const ARM_GUARD_MS = 900;
/** Same idea between redeeming and undoing. */
const UNDO_GUARD_MS = 2_500;
/** How long a read waits for a write that is on its way, and how young the
 *  event must be for a second read. */
const RETRY_WITHIN_MS = 6_000;
/** What an event may use of the 30 s the system gives its task. */
const TASK_BUDGET_MS = 25_000;
/** With less than this left, nothing new is asked of the server. */
const READ_FLOOR_MS = 3_000;
/** The app's own refresh has no task behind it; this only keeps it finite. */
const APP_REFRESH_MS = 20_000;
/** A write is only sent with at least this much of the event left: its own
 *  limit (9 s) and room to draw the answer. */
const WRITE_FLOOR_MS = 11_000;

/** Practices with a yes/no completion on its way to the server. */
const busy = new Set<string>();

/** Measured practices: the steps tapped but not yet answered, sent one after
 *  the other (a second "+" must not be lost, nor race the first). `lost`:
 *  one of them got no answer, so the ones behind it are not sent. */
const measureQueue = new Map<string, { tail: Promise<void>; waiting: number; lost: boolean }>();

/** Rewards with an undo on its way: not to be redeemed again before it lands
 *  (the two requests travel apart, and the second could arrive first). */
const undoing = new Set<string>();

/**
 * Writes to the server: how many are on their way, and a counter that moves
 * when one starts or ends. A read that overlapped a write may have seen the
 * server from before it OR after it, and the widget has already drawn the
 * change itself — so such a read is thrown away.
 */
let inFlight = 0;
let writes = 0;

function beginWrite(store: Store): void {
  inFlight += 1;
  writes += 1;
  setPending(store, true);
}

function endWrite(store: Store): void {
  inFlight -= 1;
  writes += 1;
  if (inFlight === 0) setPending(store, false);
}

/** What each widget last drew, to skip identical drawings (a redraw sends a
 *  scrolled list back to the top). */
const lastDrawn = new Map<number, string>();

function track(name: AppEventName, props?: AppEventProps): void {
  try {
    // Lazy: analytics pulls React Query and expo-updates in, and none of
    // that is needed to draw.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/lib/analytics/track') as typeof import('@/lib/analytics/track')).track(name, props);
  } catch {
    // Measurement never gets in the way of the widget.
  }
}

// ------------------------------------------------------------------- pages

async function load<K extends WidgetTab>(tab: K, prefs: WidgetPrefs, now: Date): Promise<PageData[K]> {
  switch (tab) {
    case 'practices':
      return (await loadPractices(now)) as PageData[K];
    case 'rewards':
      return (await loadRewards(prefs.language)) as PageData[K];
    case 'profile':
      return (await loadProfile(now)) as PageData[K];
    default:
      return (await loadLearn(prefs.language, now)) as PageData[K];
  }
}

function loadingPage(tab: WidgetTab): WidgetPage {
  return { tab, state: { kind: 'loading' } } as WidgetPage;
}

/** Today's saved data of a page, whoever is signed in (the pages of anyone
 *  else are dropped as soon as the account is known), if any. */
function savedData<K extends WidgetTab>(store: Store, tab: K, now: Date): PageData[K] | null {
  return readPage(store, tab, { kind: 'unknown' }, widgetDateKey(now));
}

/** The page from the last time it loaded today, if any. */
function savedPage(store: Store, tab: WidgetTab, now: Date): WidgetPage | null {
  const data = savedData(store, tab, now);
  return data ? ({ tab, state: { kind: 'ready', data, stale: isSuspect(store, tab) } } as WidgetPage) : null;
}

/**
 * The page read from the server now. Never throws: without a connection it
 * answers with the saved copy (marked out of date) or "unavailable".
 * `left` says how much time the caller still has, in ms.
 */
async function freshPage(
  store: Store,
  tab: WidgetTab,
  who: Who,
  prefs: WidgetPrefs,
  now: Date,
  left: () => number,
): Promise<WidgetPage> {
  const state = await freshState(store, tab, who, prefs, now, left);
  return { tab, state } as WidgetPage;
}

async function freshState(
  store: Store,
  tab: WidgetTab,
  who: Who,
  prefs: WidgetPrefs,
  now: Date,
  left: () => number,
): Promise<PageState<PageData[WidgetTab]>> {
  if (who.kind === 'signedOut') {
    dropAllPages(store);
    return { kind: 'signedOut' };
  }
  const dateKey = widgetDateKey(now);
  const saved = (stale: boolean): PageState<PageData[WidgetTab]> => {
    const data = readPage(store, tab, who, dateKey);
    return data ? { kind: 'ready', data, stale: stale || isSuspect(store, tab) } : { kind: 'unavailable' };
  };
  if (who.kind === 'unknown') return saved(true);
  dropPagesOfOthers(store, who.userId);

  const gate = GATES[tab];
  if (gate && !(await isUnlocked(who.userId, gate))) return { kind: 'locked' };

  // Only the pages a tap can change need the guard against overlapping
  // writes (see `writes`).
  const guarded = tab === 'practices' || tab === 'rewards';
  const started = Date.now();
  const young = () => Date.now() - started < RETRY_WITHIN_MS && left() > READ_FLOOR_MS;
  let unsaved: PageData[WidgetTab] | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // A write is on its way: let it land first, for a while.
    while (guarded && inFlight > 0 && young()) await new Promise((r) => setTimeout(r, 200));
    // Still on its way: a read now could only be thrown away, and the
    // write's own answer draws the truth. What is saved carries the change.
    if (guarded && inFlight > 0 && readPage(store, tab, who, dateKey)) return saved(false);
    if (left() <= READ_FLOOR_MS) return saved(true);
    const before = writes;
    try {
      const data = await withTimeout(load(tab, prefs, now), left() - 1_000);
      // Back after the time was up: only a read that sat frozen with a
      // paused app does that (see refreshTodayWidget). Too old to keep.
      if (left() <= 0) return saved(true);
      if (!guarded || (writes === before && inFlight === 0)) {
        writePage(store, tab, who.userId, dateKey, data);
        return { kind: 'ready', data, stale: false };
      }
      unsaved = data;
    } catch {
      return saved(true);
    }
    if (!young()) break;
  }
  // Every read overlapped a write. What is saved carries the widget's own
  // change; with nothing saved, the read is shown but not kept.
  const data = readPage(store, tab, who, dateKey) ?? unsaved;
  return data ? { kind: 'ready', data, stale: isSuspect(store, tab) } : { kind: 'unavailable' };
}

// ----------------------------------------------------------------- drawing

function represent(page: WidgetPage, ui: WidgetUi, prefs: WidgetPrefs, info: WidgetInfo, now: Date) {
  const view = (palette: WidgetPalette) => (
    <WidgetView
      page={page}
      ui={ui}
      language={prefs.language}
      palette={palette}
      width={info.width}
      height={info.height}
      fontScale={info.screenInfo?.fontScale ?? 1}
      now={now}
    />
  );
  // The app's own choice when it has one; otherwise both, and the phone
  // shows the one that matches its light/dark.
  if (prefs.theme === 'light') return view(LIGHT);
  if (prefs.theme === 'dark') return view(DARK);
  return { light: view(LIGHT), dark: view(DARK) };
}

interface Session {
  store: Store;
  info: WidgetInfo;
  prefs: WidgetPrefs;
  now: Date;
  /** When the system handed the event over (its 30 s count from about here). */
  startedAt: number;
  render: Render;
}

/** What is left of the event's time, in ms. */
function timeLeft(s: Session): number {
  return TASK_BUDGET_MS - (Date.now() - s.startedAt);
}

function ui(s: Session): WidgetUi {
  return readUi(s.store, s.info.widgetId);
}

function setUi(s: Session, next: WidgetUi): void {
  writeUi(s.store, s.info.widgetId, next);
}

function draw(s: Session, page: WidgetPage): void {
  const current = ui(s);
  const signature = JSON.stringify([
    page,
    current,
    s.prefs,
    s.info.width,
    s.info.height,
    s.info.screenInfo?.fontScale,
    widgetDateKey(s.now),
  ]);
  if (lastDrawn.get(s.info.widgetId) === signature) return;
  try {
    s.render(represent(page, current, s.prefs, s.info, s.now));
    lastDrawn.set(s.info.widgetId, signature);
  } catch {
    // A picture that could not be built must not stop what comes after it
    // (the read, the answer from the server): the next one may well draw.
    lastDrawn.delete(s.info.widgetId);
  }
}

/** Draw the widget's current tab from what is saved; false when nothing is. */
function drawSaved(s: Session): boolean {
  const page = savedPage(s.store, ui(s).tab, s.now);
  if (page) draw(s, page);
  return page != null;
}

/** Saved copy first (so something answers at once), then the fresh read.
 *  With nothing saved, the page says it is loading — a tab that was tapped
 *  must show that it was. Out of time, it settles for what is saved. */
async function show(s: Session): Promise<void> {
  const tab = ui(s).tab;
  if (!drawSaved(s)) draw(s, loadingPage(tab));
  const left = () => timeLeft(s);
  const unknown: Who = { kind: 'unknown' };
  const who = left() > READ_FLOOR_MS ? await withTimeout(whoAmI(), left() - 1_000).catch(() => unknown) : unknown;
  const page = await freshPage(s.store, tab, who, s.prefs, s.now, left);
  // Another tap may have changed the tab meanwhile: that one draws itself.
  if (ui(s).tab === tab) draw(s, page);
}

/** After a change to what is saved: draw it; with nothing saved (another
 *  path let go of the page meanwhile), read it. */
function redraw(s: Session): Promise<void> | void {
  if (!drawSaved(s)) return show(s);
}

// -------------------------------------------------------------------- taps

/** The saved page a tap may WRITE from: none while it is suspect (the tap
 *  then reads the page again instead, and the person taps the true one). */
function trusted<K extends 'practices' | 'rewards'>(s: Session, tab: K): PageData[K] | null {
  return isSuspect(s.store, tab) ? null : savedData(s.store, tab, s.now);
}

/** Change today's saved practice in place (looked up again each time: a
 *  refresh may have replaced the list since the tap). */
function patchPractice(s: Session, taskId: string, change: (row: PracticeRow) => void): void {
  const row = savedData(s.store, 'practices', s.now)?.rows.find((r) => r.id === taskId);
  if (row) {
    change(row);
    saveWidgetStore();
  }
}

function addCoins(s: Session, coins: number): void {
  const rewards = savedData(s.store, 'rewards', s.now);
  if (rewards && coins !== 0) {
    rewards.coins += coins;
    saveWidgetStore();
  }
}

/**
 * Call BEFORE a widget's `redeemed` leaves its state for any reason but an
 * undo (another tab, another reward armed, time passed, the app refreshed).
 * A one-shot reward is owned from then on: it leaves the saved list too, as
 * it will leave the server's on the next read.
 */
function settleRedeemed(store: Store, widgetId: number, now: Date): void {
  const redeemed = readUi(store, widgetId).redeemed;
  // Without its id the redemption has not been answered yet: whether the
  // reward is owned is for that answer to say (onRewardConfirm).
  if (redeemed?.oneShot && redeemed.redemptionId) pruneReward(store, redeemed.rewardId, now);
}

/** Take a reward out of the saved list (a one-shot that is now owned). */
function pruneReward(store: Store, rewardId: string, now: Date): void {
  const rewards = savedData(store, 'rewards', now);
  if (!rewards || !rewards.rows.some((r) => r.id === rewardId)) return;
  rewards.rows = rewards.rows.filter((r) => r.id !== rewardId);
  saveWidgetStore();
}

/**
 * The other widgets of ours on the home screen show the same saved pages:
 * after a tap changed them, draw those again too — from what is saved, with
 * no reading, each on its own page and with its own pending state.
 */
async function redrawOthers(s: Session): Promise<void> {
  try {
    const others = (await getWidgetInfo(TODAY_WIDGET)).filter((w) => w.widgetId !== s.info.widgetId);
    await Promise.all(
      others.map(({ widgetId }) =>
        requestWidgetUpdateById({
          widgetName: TODAY_WIDGET,
          widgetId,
          renderWidget: async (info) => {
            const current = readUi(s.store, info.widgetId);
            const page = savedPage(s.store, current.tab, s.now);
            // Nothing saved for its page: its next event reads it.
            if (!page) throw new Error('widget: nothing saved');
            lastDrawn.delete(info.widgetId);
            return represent(page, current, s.prefs, info, s.now);
          },
        }).catch(() => {}),
      ),
    );
  } catch {
    // The other widgets catch up on their own next event.
  }
}

/** "Some time has passed" / "the app changed things": what was pending on
 *  the widget (a reward armed, an undo on offer, a failure line) goes. */
function forgetPending(store: Store, widgetId: number, now: Date): void {
  settleRedeemed(store, widgetId, now);
  resetUi(store, widgetId);
}

async function onComplete(s: Session, taskId: string): Promise<void> {
  const row = trusted(s, 'practices')?.rows.find((r) => r.id === taskId);
  // Nothing to trust, or the list moved on: read it again rather than guess.
  if (!row) return show(s);
  if (busy.has(taskId)) return;
  // Already done (another widget, an earlier tap): this picture was behind.
  if (row.done) return redraw(s);

  busy.add(taskId);
  beginWrite(s.store);
  patchPractice(s, taskId, (r) => {
    r.done = true;
  });
  setUi(s, { ...ui(s), notice: undefined });
  drawSaved(s);

  const result = await completePractice(taskId, s.now);
  endWrite(s.store);
  busy.delete(taskId);

  if (result.ok) {
    patchPractice(s, taskId, (r) => {
      r.done = true;
      r.xp = result.xp;
      r.coins = result.coins;
    });
    addCoins(s, result.coins);
    track('widget_complete');
    return redraw(s);
  }
  if (result.already) return show(s);
  // Not done, as far as is known, so the row opens again: tapping it once
  // more is always safe (the day is checked on the server before every
  // completion). With a connection, the read that follows shows the truth —
  // including a completion whose answer was lost; without one, the saved
  // list stays, marked out of date.
  patchPractice(s, taskId, (r) => {
    r.done = false;
  });
  setUi(s, { ...ui(s), notice: 'completeFailed' });
  return show(s);
}

function onMeasure(s: Session, taskId: string, step: number): Promise<void> | void {
  const row = trusted(s, 'practices')?.rows.find((r) => r.id === taskId);
  if (!row || !row.measure) return show(s);
  if (!(step > 0)) return;
  // The goal is reached (as far as this picture knows): nothing more to add
  // from here.
  if (row.done) return redraw(s);

  const queue = measureQueue.get(taskId) ?? { tail: Promise.resolve(), waiting: 0, lost: false };
  measureQueue.set(taskId, queue);
  queue.waiting += 1;
  beginWrite(s.store);
  patchPractice(s, taskId, (r) => {
    if (!r.measure) return;
    r.measure.total += step;
    if (r.measure.total >= r.measure.target) r.done = true;
  });
  setUi(s, { ...ui(s), notice: undefined });
  drawSaved(s);

  const turn = queue.tail.then(async () => {
    // A step ahead of this one got no answer, or this one waited in line for
    // most of its event's 30 s: it is not sent (and neither are the ones
    // behind it). Sent now, its answer could come after the system has
    // stopped listening.
    if (timeLeft(s) < WRITE_FLOOR_MS) queue.lost = true;
    const result = queue.lost ? null : await logMeasureStep(taskId, step, s.now);
    queue.waiting -= 1;
    const last = queue.waiting === 0;
    if (last) measureQueue.delete(taskId);
    endWrite(s.store);

    if (result?.ok) {
      patchPractice(s, taskId, (r) => {
        if (!r.measure) return;
        // The server's sum, plus the steps of this practice still waiting.
        r.measure.total = result.total + queue.waiting * step;
        r.done = result.completed || r.measure.total >= r.measure.target;
        if (result.completed) {
          r.xp = result.xp;
          r.coins = result.coins;
        }
      });
      if (result.completed) addCoins(s, result.coins);
      track('widget_measure', { completed: result.completed });
      return redraw(s);
    }
    setUi(s, { ...ui(s), notice: 'completeFailed' });
    if (result?.unknown) {
      // It may have counted: the step stays on screen and only a read can
      // say. Until one succeeds, nothing more is written from this list.
      queue.lost = true;
      markSuspect(s.store, 'practices');
    } else {
      // The server said no, or it was never sent: this step did not count.
      patchPractice(s, taskId, (r) => {
        if (!r.measure) return;
        r.measure.total = Math.max(0, r.measure.total - step);
        if (r.measure.total < r.measure.target) r.done = false;
      });
    }
    // The last one out reads the day again: only the server knows the sum.
    return last ? show(s) : redraw(s);
  });
  // Whatever happens to this step, the next one of the same practice runs.
  queue.tail = turn.catch(() => {});
  return turn;
}

/** First tap on a reward (or the ✕, with an empty id): nothing is spent. */
function onRewardArm(s: Session, rewardId: string): Promise<void> | void {
  if (rewardId) {
    // A list that may be behind the server is read again before anything on
    // it can be spent.
    if (isSuspect(s.store, 'rewards')) return show(s);
    // Its undo is still on its way: not yet.
    if (undoing.has(rewardId)) return redraw(s);
  }
  // The redemption that was on offer to undo leaves the screen now.
  settleRedeemed(s.store, s.info.widgetId, s.now);
  setUi(s, rewardId ? { tab: 'rewards', armed: rewardId, armedAt: Date.now() } : { tab: 'rewards' });
  return redraw(s);
}

async function onRewardConfirm(s: Session, rewardId: string): Promise<void> {
  // Only the reward that is armed RIGHT NOW is spent, and arming is cleared
  // before anything is awaited: two taps on "confirm" redeem once.
  const current = ui(s);
  if (current.armed !== rewardId) return redraw(s);
  if (Date.now() - (current.armedAt ?? 0) < ARM_GUARD_MS) return;
  const row = undoing.has(rewardId) ? undefined : trusted(s, 'rewards')?.rows.find((r) => r.id === rewardId);
  if (!row) {
    setUi(s, { tab: 'rewards' });
    return show(s);
  }

  const { cost, title, oneShot } = row;
  const at = new Date();
  const pending = { rewardId, redemptionId: null, title, cost, oneShot, at: at.getTime() };
  beginWrite(s.store);
  setUi(s, { tab: 'rewards', redeemed: pending });
  addCoins(s, -cost);
  drawSaved(s);

  const result = await redeemReward(rewardId, at);
  endWrite(s.store);
  const stillShown = ui(s).redeemed?.at === pending.at;

  if (result.ok) {
    track('widget_redeem');
    if (result.redemptionId && stillShown) {
      // Still the redemption on screen: it gains its way back.
      setUi(s, { ...ui(s), redeemed: { ...pending, redemptionId: result.redemptionId, at: Date.now() } });
      return redraw(s);
    }
    // No undo will be offered for it (the person moved on, or there is no id
    // to undo with): a one-shot reward is owned and leaves the list.
    if (oneShot) pruneReward(s.store, rewardId, s.now);
    if (stillShown) setUi(s, { ...ui(s), redeemed: undefined });
    return result.redemptionId ? redraw(s) : show(s);
  }

  if (result.unknown) {
    // It may have been spent: the coins stay off the saved balance and only
    // a read can say. Until one succeeds, nothing is redeemed from this list.
    markSuspect(s.store, 'rewards');
  } else {
    // The server said no: nothing was spent.
    addCoins(s, cost);
  }
  setUi(s, {
    ...ui(s),
    ...(stillShown ? { redeemed: undefined } : {}),
    notice: result.unknown ? 'redeemUnknown' : result.short ? 'redeemShort' : 'redeemFailed',
  });
  return show(s);
}

async function onRewardUndo(s: Session, rewardId: string): Promise<void> {
  const redeemed = ui(s).redeemed;
  if (!redeemed || redeemed.rewardId !== rewardId || !redeemed.redemptionId) return redraw(s);
  if (Date.now() - redeemed.at < UNDO_GUARD_MS) return;

  undoing.add(rewardId);
  beginWrite(s.store);
  setUi(s, { ...ui(s), redeemed: undefined, notice: undefined });
  addCoins(s, redeemed.cost);
  const drawn = drawSaved(s);

  const result = await undoRedemption(redeemed.redemptionId);
  endWrite(s.store);
  undoing.delete(rewardId);
  if (result.ok) {
    track('widget_undo_redeem');
    // A one-shot reward is back on offer, and the list may have dropped it.
    if (!drawn || redeemed.oneShot) return show(s);
    return;
  }
  if (result.unknown) {
    // The coins may be back or not: only a read can say.
    markSuspect(s.store, 'rewards');
  } else {
    // The server said no: the coins did not come back.
    addCoins(s, -redeemed.cost);
  }
  setUi(s, { ...ui(s), notice: 'undoFailed' });
  return show(s);
}

function onClick(s: Session, action: string | undefined, data: Record<string, unknown>): Promise<void> | void {
  const id = (key: string) => (typeof data[key] === 'string' ? (data[key] as string) : null);

  switch (action) {
    case WIDGET_ACTION.tab: {
      const tab = data.tab;
      if (!isWidgetTab(tab)) return show(s);
      // Leaving a page forgets what was pending on it.
      if (ui(s).tab !== tab) {
        settleRedeemed(s.store, s.info.widgetId, s.now);
        setUi(s, { tab });
        track('widget_tab', { tab });
      }
      return show(s);
    }
    case WIDGET_ACTION.complete: {
      const taskId = id('taskId');
      return taskId ? onComplete(s, taskId) : show(s);
    }
    case WIDGET_ACTION.measure: {
      const taskId = id('taskId');
      return taskId ? onMeasure(s, taskId, Number(data.step)) : show(s);
    }
    case WIDGET_ACTION.rewardArm:
      return onRewardArm(s, id('rewardId') ?? '');
    case WIDGET_ACTION.rewardConfirm: {
      const rewardId = id('rewardId');
      return rewardId ? onRewardConfirm(s, rewardId) : show(s);
    }
    case WIDGET_ACTION.rewardUndo: {
      const rewardId = id('rewardId');
      return rewardId ? onRewardUndo(s, rewardId) : show(s);
    }
    default:
      // REFRESH, and anything this version does not know.
      setUi(s, { ...ui(s), notice: undefined });
      return show(s);
  }
}

// ------------------------------------------------------------------ events

/** The taps that change what is saved (and so what other widgets show). */
const WRITES = new Set<string>([
  WIDGET_ACTION.complete,
  WIDGET_ACTION.measure,
  WIDGET_ACTION.rewardConfirm,
  WIDGET_ACTION.rewardUndo,
]);

/**
 * Every widget event the system sends, with no screen behind it: added,
 * the periodic update (about every 30 min, which is also what moves the
 * widget past midnight), resized, removed, and taps on our own actions.
 * Never throws: a rejected task would keep the system waiting until its
 * 30-second limit.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== TODAY_WIDGET) return;
  const info = props.widgetInfo;
  const startedAt = Date.now();
  try {
    // Together: nothing can be drawn before both are in.
    const [store, prefs] = await Promise.all([widgetStore(), widgetPrefs()]);
    if (props.widgetAction === 'WIDGET_DELETED') {
      dropUi(store, info.widgetId);
      lastDrawn.delete(info.widgetId);
      return;
    }

    const s: Session = { store, info, prefs, now: new Date(), startedAt, render: props.renderWidget };
    // A system event always gets a drawing (the launcher may have lost the
    // last one); only a tap's own steps skip identical ones.
    if (props.widgetAction !== 'WIDGET_CLICK') lastDrawn.delete(info.widgetId);
    switch (props.widgetAction) {
      case 'WIDGET_CLICK':
        await onClick(s, props.clickAction, props.clickActionData ?? {});
        if (props.clickAction && WRITES.has(props.clickAction)) await redrawOthers(s);
        break;
      case 'WIDGET_ADDED':
        track('widget_installed');
        await show(s);
        break;
      case 'WIDGET_UPDATE':
        // The half-hourly update is the widget's "some time has passed":
        // a reward left armed, an undo left on offer and an old failure
        // line all go away.
        forgetPending(store, info.widgetId, s.now);
        await show(s);
        break;
      default:
        // WIDGET_RESIZED. Also sent when the launcher corrects the size the
        // widget was drawn at, right after a tap it swallowed — so what is
        // pending stays, and the saved copy comes back first.
        await show(s);
        break;
    }
  } catch {
    // Nothing to do here that would not risk a second failure: the next
    // event draws again.
  } finally {
    await widgetStoreSaved().catch(() => {});
  }
}

/**
 * Redraw every widget on the home screen with a fresh read of its own page
 * (none → nothing is read). Called by the app when something the widget
 * shows has changed, and when the person leaves the app. Resolves when every
 * widget has been drawn.
 *
 * Android stops the JS timers of a paused app, and a network answer needs
 * one to be delivered: a refresh started as the person leaves may sit frozen
 * until something wakes the JS again — a widget tap, or the app coming back.
 * By then it is old news (and whatever woke it reads for itself), so a
 * refresh that finds its time long gone draws nothing.
 *
 * `keepUi`: leave what is pending on the widget alone — for a refresh that
 * may run while the person is using the widget, not the app.
 */
export async function refreshTodayWidget(opts?: { keepUi?: boolean }): Promise<void> {
  const [store, prefs, who] = await Promise.all([widgetStore(), widgetPrefs(), whoAmI()]);
  // Before asking the library, which does nothing when no widget is out
  // there: the saved pages must never outlive the account they belong to.
  if (who.kind === 'signedOut') dropAllPages(store);
  else if (who.kind === 'user') dropPagesOfOthers(store, who.userId);

  const now = new Date();
  const started = Date.now();
  const left = () => APP_REFRESH_MS - (Date.now() - started);
  // One by one through the library's per-widget call: the all-at-once one
  // returns before anything is drawn.
  const widgets = await getWidgetInfo(TODAY_WIDGET);
  await Promise.all(
    widgets.map(({ widgetId }) =>
      requestWidgetUpdateById({
        widgetName: TODAY_WIDGET,
        widgetId,
        renderWidget: async (info) => {
          // The app just changed something, or the person is leaving it: a
          // reward left armed and an undo left on offer no longer match.
          if (!opts?.keepUi) forgetPending(store, info.widgetId, now);
          const tab = readUi(store, info.widgetId).tab;
          let page = await freshPage(store, tab, who, prefs, now, left);
          if (left() <= 0) throw new Error('widget: refresh came back too late');
          // A tap may have moved the widget to another page during the read:
          // draw the page it is on (that tap brings its own fresh copy).
          const current = readUi(store, info.widgetId);
          if (current.tab !== tab) page = savedPage(store, current.tab, now) ?? loadingPage(current.tab);
          lastDrawn.delete(info.widgetId);
          return represent(page, current, prefs, info, now);
        },
      }).catch(() => {}),
    ),
  );
  await widgetStoreSaved();
}

/** Widgets of ours on the home screen right now. */
export async function countTodayWidgets(): Promise<number> {
  return (await getWidgetInfo(TODAY_WIDGET)).length;
}

/** Ask the launcher to add the widget (see gate.requestPinTodayWidget). */
export async function requestPinToday(): Promise<boolean> {
  return requestPinWidget({ widgetName: TODAY_WIDGET });
}
