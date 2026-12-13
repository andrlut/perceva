import AsyncStorage from '@react-native-async-storage/async-storage';

import { detectDeviceLanguage } from '@/lib/i18n/detect';
import { SETTINGS_STORAGE_KEY, type LanguageCode, type ThemeMode } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import {
  UNLOCK_GATES_ENABLED,
  UNLOCK_STORAGE_PREFIX,
  type UnlockFeature,
} from '@/lib/unlock/constants';

import { baseUi, type PageData, type WidgetGrain, type WidgetTab, type WidgetUi } from './model';
import { wait } from './native';

/**
 * Widget "Hoje" — what the widget keeps between two events, and who is asking.
 *
 * Every tap and every system update wakes the JS with no screen. Often the
 * process is cold, sometimes two events overlap. So the state lives in ONE
 * in-memory object that handlers change synchronously (JS runs one thing at a
 * time: no two taps can read the same "armed" reward and both spend it), and
 * a copy goes to AsyncStorage so a cold start draws the last thing shown
 * before any network answers.
 *
 * Import surface kept to style-free leaves on purpose (theme gate, index.js).
 */

// ------------------------------------------------------------------- time

/** The local day as YYYY-MM-DD (lib/api/history has the app's copy; it is
 *  not imported here because of what it would drag in). */
export function widgetDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The headless task is killed at 30 s (the library's limit): no single call
 *  may hold it that long, or the widget is left showing a guess. */
const WIDGET_CALL_TIMEOUT_MS = 9_000;

export function withTimeout<T>(work: PromiseLike<T>, ms: number = WIDGET_CALL_TIMEOUT_MS): Promise<T> {
  return abortable(() => work, ms);
}

/**
 * The same limit for a call that CHANGES something on the server: when the
 * time is up the request is also cancelled, so one still waiting to leave
 * (behind the renewal of an expired token, typically) never does. One already
 * sent may still have been done by the server: a timeout here means "not
 * known", never "did not happen".
 */
export function abortable<T>(
  run: (signal: AbortSignal) => PromiseLike<T>,
  ms: number = WIDGET_CALL_TIMEOUT_MS,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    // Not setTimeout: the limit must hold where JS timers stand still (see
    // ./native).
    let settled = false;
    void wait(ms).then(() => {
      if (settled) return;
      settled = true;
      controller.abort();
      reject(new Error('widget: timed out'));
    });
    Promise.resolve(run(controller.signal)).then(
      (v) => {
        if (settled) return;
        settled = true;
        resolve(v);
      },
      (e) => {
        if (settled) return;
        settled = true;
        reject(e);
      },
    );
  });
}

// ------------------------------------------------------------ preferences

export interface WidgetPrefs {
  language: LanguageCode;
  /** The app's own theme choice; 'system' follows the phone. */
  theme: ThemeMode;
  /** What the app's hexagons open on (Ajustes): 6 dimensions or 12 subs. */
  hexGrain: WidgetGrain;
}

let lastPrefs: WidgetPrefs | null = null;

/**
 * Language, theme and hexagon grain from the stored settings; the device's
 * language and the phone's theme on first run.
 *
 * `reuse`: answer with what the last read in this process found. For taps:
 * the settings only change inside the app, whose own refresh reads them
 * again (and so does every system event), and a tap should not wait in line
 * for the storage behind a drawing that is still being made.
 */
export async function widgetPrefs(reuse: boolean = false): Promise<WidgetPrefs> {
  if (reuse && lastPrefs) return lastPrefs;
  let language: LanguageCode | null = null;
  let theme: ThemeMode = 'system';
  let hexGrain: WidgetGrain = 'dims';
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    const stored = raw
      ? (JSON.parse(raw) as { language?: unknown; theme?: unknown; hexGrain?: unknown })
      : null;
    if (stored?.language === 'pt' || stored?.language === 'en') language = stored.language;
    if (stored?.theme === 'light' || stored?.theme === 'dark') theme = stored.theme;
    if (stored?.hexGrain === 'subs') hexGrain = 'subs';
  } catch {
    // Unreadable settings → the device's language, the phone's theme.
  }
  lastPrefs = { language: language ?? detectDeviceLanguage(), theme, hexGrain };
  return lastPrefs;
}

// ---------------------------------------------------------------- session

export type Who =
  | { kind: 'user'; userId: string }
  | { kind: 'signedOut' }
  /** The session could not be read (offline while the token was being
   *  renewed): NOT the same as signed out — the saved copy still applies. */
  | { kind: 'unknown' };

export async function whoAmI(): Promise<Who> {
  try {
    const { data, error } = await withTimeout(supabase.auth.getSession());
    const userId = data.session?.user.id;
    if (userId) return { kind: 'user', userId };
    return error ? { kind: 'unknown' } : { kind: 'signedOut' };
  } catch {
    return { kind: 'unknown' };
  }
}

/**
 * Whether the app has opened these tabs for this account (progressive
 * unlock, lib/unlock). Read straight from the app's own saved state: a tab
 * still behind its door in the app must not be reachable from the widget.
 * Unreadable state counts as locked.
 */
export async function isUnlocked(userId: string, features: UnlockFeature[]): Promise<boolean> {
  if (!UNLOCK_GATES_ENABLED) return true;
  try {
    const raw = await AsyncStorage.getItem(`${UNLOCK_STORAGE_PREFIX}${userId}`);
    const unlocked = raw
      ? (JSON.parse(raw) as { unlocked?: Record<string, unknown> }).unlocked
      : null;
    return features.every((f) => unlocked?.[f] != null);
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ store

interface CacheEntry<T> {
  userId: string;
  dateKey: string;
  /** When this copy was read from the server (ms). Missing on a copy saved
   *  by an older version: treated as old. */
  savedAt?: number;
  data: T;
  /** A write from here got no answer: this copy may be behind the server.
   *  Still good to LOOK at (drawn as stale); no tap may write from it until
   *  a read replaces it. */
  suspect?: boolean;
}

interface Persisted {
  /** By widget id (a string: JSON keys). */
  ui: Record<string, WidgetUi>;
  pages: { [K in WidgetTab]?: CacheEntry<PageData[K]> };
  /** A change was drawn here before the server answered, and the answer is
   *  still owed. Found set when the process starts = the last one died in
   *  the middle: what is saved may be a guess (see hydrate). */
  pending?: boolean;
  /** The phone refused to start the audio from the home screen: how many
   *  times in a row, and until when the rows open the app instead. */
  listenBlocked?: { count: number; until: number };
}

const STORE_KEY = 'perceva.widget.v2';
/** The first version's cache (one page, another shape). */
const LEGACY_KEY = 'perceva.widget.today.v1';

let mem: Persisted | null = null;
let hydrating: Promise<Persisted> | null = null;
let writing: Promise<void> = Promise.resolve();

async function hydrate(): Promise<Persisted> {
  let loaded: Persisted = { ui: {}, pages: {} };
  try {
    const raw = await AsyncStorage.getItem(STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<Persisted>) : null;
    if (parsed && typeof parsed === 'object') {
      loaded = { ui: parsed.ui ?? {}, pages: parsed.pages ?? {} };
      if (parsed.listenBlocked) loaded.listenBlocked = parsed.listenBlocked;
      if (parsed.pending) {
        // The previous process died between drawing a change and hearing
        // back: a practice saved as done, a balance already debited, a
        // redemption "on its way" may never have happened. Forget the pages
        // a tap can change, so the first event reads the truth.
        delete loaded.pages.practices;
        delete loaded.pages.rewards;
        for (const id of Object.keys(loaded.ui)) loaded.ui[id] = baseUi(loaded.ui[id]);
        loaded.pending = false;
      }
    }
  } catch {
    // Unreadable → start clean; the next event rebuilds everything.
  }
  void AsyncStorage.removeItem(LEGACY_KEY).catch(() => {});
  return loaded;
}

/** The in-memory state, read from disk once per process. */
export async function widgetStore(): Promise<Persisted> {
  if (mem) return mem;
  hydrating ??= hydrate();
  mem = await hydrating;
  return mem;
}

let dirty = false;

/** Save the state. One write per burst of changes: the state is taken when
 *  the write runs, so everything changed in the same breath goes together,
 *  and the last one on disk is always the newest. */
export function saveWidgetStore(): void {
  if (!mem || dirty) return;
  dirty = true;
  writing = writing.then(() => {
    dirty = false;
    let snapshot: string;
    try {
      snapshot = JSON.stringify(mem);
    } catch {
      return;
    }
    return AsyncStorage.setItem(STORE_KEY, snapshot).catch(() => {});
  });
}

/** Resolves when everything asked of saveWidgetStore is on disk: awaited at
 *  the end of an event, before the system is told the task is over. */
export function widgetStoreSaved(): Promise<void> {
  return writing;
}

/** Mark (or clear) "an answer from the server is still owed". */
export function setPending(store: Persisted, pending: boolean): void {
  if ((store.pending ?? false) === pending) return;
  store.pending = pending;
  saveWidgetStore();
}

export function readUi(store: Persisted, widgetId: number): WidgetUi {
  return store.ui[String(widgetId)] ?? { tab: 'practices' };
}

export function writeUi(store: Persisted, widgetId: number, ui: WidgetUi): void {
  store.ui[String(widgetId)] = ui;
  saveWidgetStore();
}

/** Keep the page the widget is on (and its hexagon's grain); forget what
 *  was pending on it. */
export function resetUi(store: Persisted, widgetId: number): void {
  writeUi(store, widgetId, baseUi(readUi(store, widgetId)));
}

export function dropUi(store: Persisted, widgetId: number): void {
  delete store.ui[String(widgetId)];
  // The last widget left the home screen: nothing is kept for nobody.
  if (Object.keys(store.ui).length === 0) store.pages = {};
  saveWidgetStore();
}

/**
 * The saved copy of a page, when it still applies: the same account whenever
 * the account is known and, for Práticas, the same day (yesterday's list is
 * simply wrong today; yesterday's rewards, hexagon and materials are only
 * old, and are shown while the read that replaces them is on its way).
 */
export function readPage<K extends WidgetTab>(
  store: Persisted,
  tab: K,
  who: Who,
  dateKey: string,
): PageData[K] | null {
  const entry = store.pages[tab] as CacheEntry<PageData[K]> | undefined;
  if (!entry || (tab === 'practices' && entry.dateKey !== dateKey)) return null;
  if (who.kind === 'signedOut') return null;
  if (who.kind === 'user' && entry.userId !== who.userId) return null;
  return entry.data;
}

export function writePage<K extends WidgetTab>(
  store: Persisted,
  tab: K,
  userId: string,
  dateKey: string,
  data: PageData[K],
): void {
  (store.pages as Record<string, CacheEntry<unknown>>)[tab] = { userId, dateKey, savedAt: Date.now(), data };
  saveWidgetStore();
}

/** How long ago the saved copy of a page was read from the server, in ms
 *  (Infinity with nothing saved, or a copy that does not say). */
export function pageAge(store: Persisted, tab: WidgetTab): number {
  const savedAt = store.pages[tab]?.savedAt;
  if (typeof savedAt !== 'number') return Infinity;
  const age = Date.now() - savedAt;
  // Stamped "in the future" (the phone's clock was set back): old.
  return age >= 0 ? age : Infinity;
}

/** The saved copy of a page stays (it is still the best thing to show at
 *  once), but counts as old: the next look at it reads it again. */
export function agePage(store: Persisted, tab: WidgetTab): void {
  const entry = store.pages[tab];
  if (!entry || entry.savedAt == null) return;
  delete entry.savedAt;
  saveWidgetStore();
}

/** See CacheEntry.suspect. Cleared by the next writePage. */
export function markSuspect(store: Persisted, tab: WidgetTab): void {
  const entry = store.pages[tab];
  if (!entry || entry.suspect) return;
  entry.suspect = true;
  saveWidgetStore();
}

export function isSuspect(store: Persisted, tab: WidgetTab): boolean {
  return store.pages[tab]?.suspect === true;
}

/** Another account is signed in now: its widget must not open on the
 *  previous account's pages, not even for the length of one read. */
/** Returns whether there was anything of another account to drop. */
export function dropPagesOfOthers(store: Persisted, userId: string): boolean {
  const foreign = Object.values(store.pages).some((entry) => entry && entry.userId !== userId);
  if (foreign) dropAllPages(store);
  return foreign;
}

/** Signed out: nothing of the previous account may stay on the home screen. */
export function dropAllPages(store: Persisted): void {
  store.pages = {};
  for (const id of Object.keys(store.ui)) {
    store.ui[id] = baseUi(store.ui[id]);
  }
  saveWidgetStore();
}

// ---------------------------------------------------------------- listening

/** After the phone refuses the audio, the rows open the app for a while;
 *  longer each time it refuses again with no success in between. */
const LISTEN_BLOCK_MS = [60 * 60_000, 24 * 60 * 60_000, 7 * 24 * 60 * 60_000];

/** Whether Aprender's rows should open the app instead of playing here. */
export function listenBlocked(store: Persisted, now: number): boolean {
  const blocked = store.listenBlocked;
  // A clock set back must not keep the block for ever.
  return blocked != null && now < blocked.until && blocked.until - now <= LISTEN_BLOCK_MS[2];
}

export function noteListenBlocked(store: Persisted, now: number): void {
  const count = (store.listenBlocked?.count ?? 0) + 1;
  store.listenBlocked = { count, until: now + LISTEN_BLOCK_MS[Math.min(count, LISTEN_BLOCK_MS.length) - 1] };
  saveWidgetStore();
}

export function noteListenWorked(store: Persisted): void {
  if (!store.listenBlocked) return;
  delete store.listenBlocked;
  saveWidgetStore();
}
