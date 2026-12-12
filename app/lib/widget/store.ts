import AsyncStorage from '@react-native-async-storage/async-storage';

import { detectDeviceLanguage } from '@/lib/i18n/detect';
import { SETTINGS_STORAGE_KEY, type LanguageCode, type ThemeMode } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import {
  UNLOCK_GATES_ENABLED,
  UNLOCK_STORAGE_PREFIX,
  type UnlockFeature,
} from '@/lib/unlock/constants';

import type { PageData, WidgetTab, WidgetUi } from './model';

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
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error('widget: timed out'));
    }, ms);
    Promise.resolve(run(controller.signal)).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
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
}

/** Language and theme from the stored settings; the device's language and
 *  the phone's theme on first run. */
export async function widgetPrefs(): Promise<WidgetPrefs> {
  let language: LanguageCode | null = null;
  let theme: ThemeMode = 'system';
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    const stored = raw ? (JSON.parse(raw) as { language?: unknown; theme?: unknown }) : null;
    if (stored?.language === 'pt' || stored?.language === 'en') language = stored.language;
    if (stored?.theme === 'light' || stored?.theme === 'dark') theme = stored.theme;
  } catch {
    // Unreadable settings → the device's language, the phone's theme.
  }
  return { language: language ?? detectDeviceLanguage(), theme };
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
      if (parsed.pending) {
        // The previous process died between drawing a change and hearing
        // back: a practice saved as done, a balance already debited, a
        // redemption "on its way" may never have happened. Forget the pages
        // a tap can change, so the first event reads the truth.
        delete loaded.pages.practices;
        delete loaded.pages.rewards;
        for (const id of Object.keys(loaded.ui)) loaded.ui[id] = { tab: loaded.ui[id].tab };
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

/** Keep the page the widget is on; forget what was pending on it. */
export function resetUi(store: Persisted, widgetId: number): void {
  writeUi(store, widgetId, { tab: readUi(store, widgetId).tab });
}

export function dropUi(store: Persisted, widgetId: number): void {
  delete store.ui[String(widgetId)];
  // The last widget left the home screen: nothing is kept for nobody.
  if (Object.keys(store.ui).length === 0) store.pages = {};
  saveWidgetStore();
}

/**
 * The saved copy of a page, when it still applies: same day, and the same
 * account whenever the account is known.
 */
export function readPage<K extends WidgetTab>(
  store: Persisted,
  tab: K,
  who: Who,
  dateKey: string,
): PageData[K] | null {
  const entry = store.pages[tab] as CacheEntry<PageData[K]> | undefined;
  if (!entry || entry.dateKey !== dateKey) return null;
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
  (store.pages as Record<string, CacheEntry<unknown>>)[tab] = { userId, dateKey, data };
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
export function dropPagesOfOthers(store: Persisted, userId: string): void {
  const foreign = Object.values(store.pages).some((entry) => entry && entry.userId !== userId);
  if (foreign) dropAllPages(store);
}

/** Signed out: nothing of the previous account may stay on the home screen. */
export function dropAllPages(store: Persisted): void {
  store.pages = {};
  for (const id of Object.keys(store.ui)) {
    const { tab } = store.ui[id];
    store.ui[id] = { tab };
  }
  saveWidgetStore();
}
