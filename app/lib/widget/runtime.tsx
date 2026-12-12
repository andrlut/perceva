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

import {
  currentAudio,
  listenStarted,
  listenTap,
  reviewAudio,
  setAudioListener,
  stopAudio,
  type ListenOutcome,
} from './audio';
import { TODAY_WIDGET } from './gate';
import { DARK, LIGHT, type WidgetPalette } from './look';
import {
  WIDGET_ACTION,
  WIDGET_TABS,
  baseUi,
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
  agePage,
  dropAllPages,
  dropPagesOfOthers,
  dropUi,
  isSuspect,
  isUnlocked,
  listenBlocked,
  markSuspect,
  noteListenBlocked,
  noteListenWorked,
  pageAge,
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
 * Every drawing is expensive on the phone's side (the whole widget becomes
 * pictures again, row by row, and a list goes back to its top), and until it
 * is done the next tap's drawing waits behind it. So nothing is drawn or read
 * that does not have to be: a tab that was read moments ago is shown as it
 * is (FRESH_MS), the pages not on screen are read ahead of time (prefetch),
 * and a drawing identical to the last one is skipped everywhere.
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
const ARM_GUARD_MS = 400;
/** Same idea between redeeming and undoing. */
const UNDO_GUARD_MS = 1_200;
/** A tab tapped while its saved copy is this young shows that copy and
 *  reads nothing. Short for the two pages a tap can change; the app's own
 *  refresh ages every page it did not just read (see refreshTodayWidget). */
const FRESH_MS: Record<WidgetTab, number> = {
  practices: 60_000,
  rewards: 60_000,
  profile: 10 * 60_000,
  learn: 10 * 60_000,
};
/** The pages not on screen are read again, quietly, once they are this old. */
const PREFETCH_AFTER_MS = 20 * 60_000;
/** What reading ahead may take of an event. */
const PREFETCH_BUDGET_MS = 8_000;
/** How long a "listen" tap waits for the sound before it settles for
 *  "loading" (the player's own events say the rest). */
const LISTEN_WAIT_MS = 8_000;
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

/** The page each widget last drew: what a drawing with no event behind it
 *  (the audio changing on its own) falls back to when the widget's page is
 *  one that is never saved (signed out, locked, unavailable). */
const lastPage = new Map<number, WidgetPage>();

/** How many of our widgets are out there, when known (null: ask). With one,
 *  there are no "others" to redraw after a tap. */
let widgetCount: number | null = null;

/** Everything a drawing is made of, as one string. Moments in time are left
 *  out: a second tap that only re-stamps one must not count as a change. */
function signatureOf(page: WidgetPage, ui: WidgetUi, prefs: WidgetPrefs, info: WidgetInfo, store: Store, now: Date): string {
  const { armedAt: _armedAt, redeemed, ...rest } = ui;
  return JSON.stringify([
    page,
    rest,
    redeemed ? { ...redeemed, at: 0 } : null,
    prefs,
    info.width,
    info.height,
    info.screenInfo?.fontScale,
    widgetDateKey(now),
    currentAudio(),
    listenBlocked(store, now.getTime()),
  ]);
}

/** Thrown inside the library's render callback to draw nothing. */
const NOTHING_NEW = new Error('widget: nothing new to draw');

/** Milliseconds since this JS started running, when the runtime says (a
 *  small number on the first event = the process was started for it). */
function jsAge(): number | null {
  const g = globalThis as { performance?: { now?: () => number }; __BUNDLE_START_TIME__?: number };
  const start = g.__BUNDLE_START_TIME__;
  const at = g.performance?.now?.();
  if (typeof start !== 'number' || typeof at !== 'number') return null;
  const age = Math.round(at - start);
  return age >= 0 && age < 30 * 24 * 60 * 60_000 ? age : null;
}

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
    // Nothing of the account stays on the home screen, its audio included.
    void stopAudio();
    return { kind: 'signedOut' };
  }
  const dateKey = widgetDateKey(now);
  const saved = (stale: boolean): PageState<PageData[WidgetTab]> => {
    const data = readPage(store, tab, who, dateKey);
    return data ? { kind: 'ready', data, stale: stale || isSuspect(store, tab) } : { kind: 'unavailable' };
  };
  if (who.kind === 'unknown') return saved(true);
  if (dropPagesOfOthers(store, who.userId)) void stopAudio();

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
      const crossed = writes !== before || inFlight > 0;
      if (!guarded || !crossed) {
        writePage(store, tab, who.userId, dateKey, data);
        // Perfil read while a practice was being completed: good to show,
        // but it may be from before the change, so it is not "just read".
        if (crossed) agePage(store, tab);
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

function represent(page: WidgetPage, ui: WidgetUi, prefs: WidgetPrefs, info: WidgetInfo, store: Store, now: Date) {
  const audio = currentAudio();
  const listenHere = !listenBlocked(store, now.getTime());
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
      audio={audio}
      listenHere={listenHere}
      grain={ui.grain ?? prefs.hexGrain}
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
  /** Who is signed in, once this event has asked. */
  who?: Promise<Who>;
  /** For the timing sent with a tap: drawings made, and when the first was. */
  draws: number;
  firstDrawMs?: number;
}

/** Who is signed in — asked once per event, and never for longer than the
 *  event has. */
function whoOf(s: Session): Promise<Who> {
  const unknown: Who = { kind: 'unknown' };
  s.who ??=
    timeLeft(s) > READ_FLOOR_MS
      ? withTimeout(whoAmI(), timeLeft(s) - 1_000).catch(() => unknown)
      : Promise.resolve(unknown);
  return s.who;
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
  const signature = signatureOf(page, current, s.prefs, s.info, s.store, s.now);
  if (lastDrawn.get(s.info.widgetId) === signature) return;
  try {
    s.render(represent(page, current, s.prefs, s.info, s.store, s.now));
    lastDrawn.set(s.info.widgetId, signature);
    lastPage.set(s.info.widgetId, page);
    s.draws += 1;
    s.firstDrawMs ??= Date.now() - s.startedAt;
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
 *  must show that it was. Out of time, it settles for what is saved.
 *
 *  `soft` (a tab tap): when the saved copy was read moments ago, it is the
 *  answer — nothing is read, and nothing is drawn a second time. */
async function show(s: Session, soft: boolean = false): Promise<void> {
  const tab = ui(s).tab;
  const drew = drawSaved(s);
  if (!drew) draw(s, loadingPage(tab));
  if (soft && drew && inFlight === 0 && !isSuspect(s.store, tab) && pageAge(s.store, tab) < FRESH_MS[tab]) return;
  const left = () => timeLeft(s);
  const who = await whoOf(s);
  const page = await freshPage(s.store, tab, who, s.prefs, s.now, left);
  // Another tap may have changed the tab meanwhile: that one draws itself.
  if (ui(s).tab === tab) draw(s, page);
}

/**
 * Read the pages that are NOT on screen, when they are missing or old, so
 * that the tab bar opens them at once from the saved copy. Draws nothing.
 * Only ever called inside a widget event: the reads wait on timers, which
 * stand still once the event is over.
 */
async function prefetch(s: Session): Promise<void> {
  const started = Date.now();
  const left = () => Math.min(timeLeft(s), PREFETCH_BUDGET_MS - (Date.now() - started));
  const stale = (tab: WidgetTab) =>
    tab !== ui(s).tab && (savedData(s.store, tab, s.now) == null || pageAge(s.store, tab) > PREFETCH_AFTER_MS);
  if (!WIDGET_TABS.some(stale) || left() <= READ_FLOOR_MS) return;
  const who = await whoOf(s);
  if (who.kind !== 'user') return;
  // Asked again: the tab may have changed while the account was looked up.
  await Promise.all(
    WIDGET_TABS.filter(stale).map((tab) => freshState(s.store, tab, who, s.prefs, s.now, left).catch(() => null)),
  );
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
  if (widgetCount === 1) return;
  await redrawSaved(s.store, s.prefs, s.now, s.info.widgetId);
}

/**
 * Draw our widgets again from what is saved — no reading, and no timer
 * anywhere on the way: this also runs with no widget event behind it (the
 * audio pausing or ending on its own), when timers stand still. A widget
 * whose picture would come out the same is left alone.
 */
async function redrawSaved(store: Store, prefs: WidgetPrefs, now: Date, except?: number): Promise<void> {
  try {
    const widgets = await getWidgetInfo(TODAY_WIDGET);
    widgetCount = widgets.length;
    await Promise.all(
      widgets
        .filter((w) => w.widgetId !== except)
        .map(({ widgetId }) =>
          requestWidgetUpdateById({
            widgetName: TODAY_WIDGET,
            widgetId,
            renderWidget: async (info) => {
              const current = readUi(store, info.widgetId);
              // A page that is never saved (signed out, locked) is drawn
              // again as it last was: the bar of the audio is on it too.
              // Not a list whose saved copy stopped applying (yesterday's
              // practices): that waits for its own next event.
              const drawn = lastPage.get(info.widgetId);
              const page =
                savedPage(store, current.tab, now) ??
                (drawn && drawn.tab === current.tab && drawn.state.kind !== 'ready' ? drawn : null);
              // Nothing to draw its page from: its next event reads it.
              if (!page) throw NOTHING_NEW;
              const signature = signatureOf(page, current, prefs, info, store, now);
              if (lastDrawn.get(info.widgetId) === signature) throw NOTHING_NEW;
              lastDrawn.set(info.widgetId, signature);
              lastPage.set(info.widgetId, page);
              return represent(page, current, prefs, info, store, now);
            },
          }).catch(() => {}),
        ),
    );
  } catch {
    // The widgets catch up on their own next event.
  }
}

// The widget's player changed on its own (paused from the notification, the
// track ended, the app took the sound): the bar on every widget follows.
setAudioListener(() => {
  void (async () => {
    const [store, prefs] = await Promise.all([widgetStore(), widgetPrefs(true)]);
    await redrawSaved(store, prefs, new Date());
  })().catch(() => {});
});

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
  // Whatever the answer (with none, it may have counted too): Perfil's
  // saved XP is from before this.
  agePage(s.store, 'profile');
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
    agePage(s.store, 'profile');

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
    // The second half of a double tap (it landed on the picture from before
    // the question was drawn): the question stands as asked.
    if (ui(s).armed === rewardId) return;
  }
  // The redemption that was on offer to undo leaves the screen now.
  settleRedeemed(s.store, s.info.widgetId, s.now);
  const base = { ...baseUi(ui(s)), tab: 'rewards' as const };
  setUi(s, rewardId ? { ...base, armed: rewardId, armedAt: Date.now() } : base);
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
    setUi(s, { ...baseUi(current), tab: 'rewards' });
    return show(s);
  }

  const { cost, title, oneShot } = row;
  const at = new Date();
  const pending = { rewardId, redemptionId: null, title, cost, oneShot, at: at.getTime() };
  beginWrite(s.store);
  setUi(s, { ...baseUi(current), tab: 'rewards', redeemed: pending });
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

/**
 * Aprender: play a material from the widget, pause it, or go on.
 * `outcome`: what the tap already did to the player — the gate does that
 * part before this file is even loaded (the phone only lets the media
 * service start within seconds of the touch).
 */
async function onListen(s: Session, data: Record<string, unknown>, outcome: ListenOutcome = listenTap(data)): Promise<void> {
  switch (outcome) {
    case 'ignored':
      return;
    case 'blocked':
      // The phone said no. From now on (for a while) the rows open the app,
      // as they did before the widget could play.
      noteListenBlocked(s.store, Date.now());
      // On Aprender the row is right there to tap again (it opens the app
      // now); from the bar on another page there is nothing left to tap.
      setUi(s, { ...ui(s), notice: ui(s).tab === 'learn' ? 'listenBlocked' : 'listenBlockedAway' });
      track('widget_listen', { outcome });
      return redraw(s);
    case 'failed':
      setUi(s, { ...ui(s), notice: 'listenFailed' });
      return redraw(s);
    case 'paused':
      setUi(s, { ...ui(s), notice: undefined });
      return redraw(s);
    case 'resumed':
      noteListenWorked(s.store);
      setUi(s, { ...ui(s), notice: undefined });
      return redraw(s);
    default: {
      // 'starting': the bar says "loading" at once; the sound follows.
      noteListenWorked(s.store);
      setUi(s, { ...ui(s), notice: undefined });
      // Asked for before the drawing, not after: a page with nothing saved
      // reads the server first, and the sound must not wait for that.
      const starting = listenStarted(Math.min(LISTEN_WAIT_MS, timeLeft(s) - READ_FLOOR_MS));
      await redraw(s);
      const started = await starting;
      // (Not when another track took over meanwhile: that one is fine.)
      if (started === 'failed' && !currentAudio()) setUi(s, { ...ui(s), notice: 'listenFailed' });
      track('widget_listen', { outcome: started });
      return redraw(s);
    }
  }
}

function onClick(
  s: Session,
  action: string | undefined,
  data: Record<string, unknown>,
  listened?: ListenOutcome,
): Promise<void> | void {
  const id = (key: string) => (typeof data[key] === 'string' ? (data[key] as string) : null);

  switch (action) {
    case WIDGET_ACTION.tab: {
      const tab = data.tab;
      if (!isWidgetTab(tab)) return show(s);
      // Leaving a page forgets what was pending on it.
      const moved = ui(s).tab !== tab;
      if (moved) {
        settleRedeemed(s.store, s.info.widgetId, s.now);
        setUi(s, { ...baseUi(ui(s)), tab });
      }
      // The picture first (show draws before it waits for anything); the
      // count after it, since counting loads code of its own.
      const shown = show(s, true);
      if (moved) track('widget_tab', { tab });
      return shown;
    }
    case WIDGET_ACTION.listen:
      return onListen(s, data, listened);
    case WIDGET_ACTION.listenStop:
      return stopAudio().then(() => redraw(s));
    case WIDGET_ACTION.grain: {
      // Perfil: 6 points <-> 12, on this widget, from the saved copy.
      const current = ui(s);
      const grain = (current.grain ?? s.prefs.hexGrain) === 'dims' ? 'subs' : 'dims';
      setUi(s, { ...current, grain });
      const saved = savedData(s.store, 'profile', s.now);
      // A copy saved before the widget knew the 12 does not carry them.
      const shown = saved && Array.isArray(saved.subRatios) ? redraw(s) : show(s);
      track('widget_grain', { grain });
      return shown;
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

/** The taps that change what every widget of ours shows: what is saved, and
 *  the audio. */
const SHARED = new Set<string>([
  WIDGET_ACTION.complete,
  WIDGET_ACTION.measure,
  WIDGET_ACTION.rewardConfirm,
  WIDGET_ACTION.rewardUndo,
  WIDGET_ACTION.listen,
  WIDGET_ACTION.listenStop,
]);

const KNOWN_ACTIONS = new Set<string>(Object.values(WIDGET_ACTION));

/** The taps after which the other pages are read ahead: the ones that only
 *  look around. (A tap that writes keeps its event short.) */
const BROWSING = new Set<string | undefined>([WIDGET_ACTION.tab, WIDGET_ACTION.refresh]);

/**
 * Every widget event the system sends, with no screen behind it: added,
 * the periodic update (about every 30 min, which is also what moves the
 * widget past midnight), resized, removed, and taps on our own actions.
 * Never throws: a rejected task would keep the system waiting until its
 * 30-second limit.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps, listened?: ListenOutcome): Promise<void> {
  if (props.widgetInfo.widgetName !== TODAY_WIDGET) return;
  const info = props.widgetInfo;
  const startedAt = Date.now();
  const age = jsAge();
  const tap = props.widgetAction === 'WIDGET_CLICK';
  try {
    // Together: nothing can be drawn before both are in. A tap takes the
    // settings as last read (see widgetPrefs).
    const [store, prefs] = await Promise.all([widgetStore(), widgetPrefs(tap)]);
    if (props.widgetAction === 'WIDGET_DELETED') {
      dropUi(store, info.widgetId);
      lastDrawn.delete(info.widgetId);
      lastPage.delete(info.widgetId);
      widgetCount = null;
      // The last widget takes its audio with it: with none left, nothing
      // could ever pause or stop it.
      try {
        const rest = (await getWidgetInfo(TODAY_WIDGET)).filter((w) => w.widgetId !== info.widgetId);
        if (rest.length === 0) await stopAudio();
      } catch {
        // Unknown: the player's own end, or the app, lets it go.
      }
      return;
    }

    const s: Session = { store, info, prefs, now: new Date(), startedAt, render: props.renderWidget, draws: 0 };
    // What the widget's player is really doing, before anything is drawn
    // (a "listen" tap has already looked, and must not lose a track that
    // sat paused for long: it is being asked for).
    const audioBefore = JSON.stringify(currentAudio());
    if (!(tap && props.clickAction === WIDGET_ACTION.listen)) reviewAudio(startedAt);
    // The review changed what the bar says (a track that ended, or was let
    // go): the other widgets of ours show that bar too.
    const audioMoved = JSON.stringify(currentAudio()) !== audioBefore;
    // A system event always gets a drawing (the launcher may have lost the
    // last one); only a tap's own steps skip identical ones.
    if (!tap) lastDrawn.delete(info.widgetId);
    switch (props.widgetAction) {
      case 'WIDGET_CLICK': {
        const action = props.clickAction;
        await onClick(s, action, props.clickActionData ?? {}, listened);
        if (audioMoved || (action && SHARED.has(action))) await redrawOthers(s);
        // How the tap went, for tuning: which kind, how long after the JS
        // came up it arrived, how long until its first picture and its end.
        track('widget_tap', {
          // Only the names this file knows: never text from outside.
          action: action && KNOWN_ACTIONS.has(action) ? action.toLowerCase() : 'other',
          js_age_ms: age,
          first_draw_ms: s.firstDrawMs ?? null,
          total_ms: Date.now() - startedAt,
          draws: s.draws,
        });
        if (BROWSING.has(action)) await prefetch(s);
        break;
      }
      case 'WIDGET_ADDED':
        widgetCount = null;
        track('widget_installed');
        await show(s);
        if (audioMoved) await redrawOthers(s);
        await prefetch(s);
        break;
      case 'WIDGET_UPDATE':
        // The half-hourly update is the widget's "some time has passed":
        // a reward left armed, an undo left on offer and an old failure
        // line all go away.
        forgetPending(store, info.widgetId, s.now);
        await show(s);
        if (audioMoved) await redrawOthers(s);
        await prefetch(s);
        break;
      default:
        // WIDGET_RESIZED. Also sent when the launcher corrects the size the
        // widget was drawn at, right after a tap it swallowed — so what is
        // pending stays, and the saved copy comes back first.
        await show(s);
        if (audioMoved) await redrawOthers(s);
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
  // The audio of the widget's own player goes with them.
  if (who.kind === 'signedOut') {
    dropAllPages(store);
    void stopAudio();
  } else if (who.kind === 'user' && dropPagesOfOthers(store, who.userId)) {
    void stopAudio();
  }

  const now = new Date();
  const started = Date.now();
  const left = () => APP_REFRESH_MS - (Date.now() - started);
  // One by one through the library's per-widget call: the all-at-once one
  // returns before anything is drawn.
  const widgets = await getWidgetInfo(TODAY_WIDGET);
  widgetCount = widgets.length;
  // The app changed something: every saved page counts as old from here, so
  // the tab bar reads it instead of trusting it (see FRESH_MS). The page
  // each widget is on is read again below, and a read that lands stamps it
  // anew; one that does not (no network, the app paused meanwhile) leaves
  // it old, as it is.
  for (const tab of WIDGET_TABS) agePage(store, tab);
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
          // The same picture as the one already there: left alone (drawing
          // it again would only send a list the person may be reading back
          // to its top).
          const signature = signatureOf(page, current, prefs, info, store, now);
          if (lastDrawn.get(info.widgetId) === signature) throw NOTHING_NEW;
          lastDrawn.set(info.widgetId, signature);
          lastPage.set(info.widgetId, page);
          return represent(page, current, prefs, info, store, now);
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
