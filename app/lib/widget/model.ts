/**
 * Widget "Hoje" — the shapes every other file in lib/widget shares. No
 * imports on purpose: this is read by the headless task before the theme is
 * chosen (see the theme gate in index.js).
 */

/** The widget's pages, in the order of the tab bar. Práticas and Recompensas
 *  sit side by side: they are the two the person acts on. */
export const WIDGET_TABS = ['practices', 'rewards', 'profile', 'learn'] as const;
export type WidgetTab = (typeof WIDGET_TABS)[number];

export function isWidgetTab(v: unknown): v is WidgetTab {
  return typeof v === 'string' && (WIDGET_TABS as readonly string[]).includes(v);
}

export const DIMENSION_IDS = ['health', 'body', 'mind', 'wealth', 'bonds', 'craft'] as const;
export type WidgetDimension = (typeof DIMENSION_IDS)[number];

/** theme/dimensions.ts has the app's copy (SUB_META); it cannot be imported
 *  here because it pulls the theme in. The ids are database values. */
export const SUB_DIMENSION: Record<string, WidgetDimension> = {
  sleep: 'health',
  nutrition: 'health',
  strength: 'body',
  dexterity: 'body',
  learn: 'mind',
  contemplate: 'mind',
  money: 'wealth',
  career: 'wealth',
  circle: 'bonds',
  romance: 'bonds',
  play: 'craft',
  build: 'craft',
};

/** The twelve subs in the order the app's 12-point hexagon draws them (the
 *  first on top, clockwise): each dimension's two, side by side. */
export const SUB_IDS = [
  'sleep',
  'nutrition',
  'strength',
  'dexterity',
  'learn',
  'contemplate',
  'money',
  'career',
  'circle',
  'romance',
  'play',
  'build',
] as const;

/** The hexagon's grain, as in the app: the 6 dimensions or the 12 subs. */
export type WidgetGrain = 'dims' | 'subs';

/** A page that could not be drawn, and why. */
export type PageProblem =
  /** No session on this phone. */
  | 'signedOut'
  /** Could not load and there is nothing saved from today to show. */
  | 'unavailable'
  /** The tab is still locked in the app (progressive unlock). */
  | 'locked'
  /** Nothing saved for this page yet: the read is on its way. */
  | 'loading';

export type PageState<T> =
  | { kind: PageProblem }
  /** `stale`: the last copy that loaded, shown because the read failed. */
  | { kind: 'ready'; data: T; stale: boolean };

// ---------------------------------------------------------------- Práticas

export interface PracticeRow {
  id: string;
  title: string;
  /** Colour of the row: the practice's main dimension, or coins-only. */
  accent: WidgetDimension | 'coin' | null;
  done: boolean;
  /** Open: what completing pays. Done: what today's completions paid. */
  xp: number;
  coins: number;
  /** What one completion pays, kept on a done row too: what the row goes
   *  back to showing when its last completion is undone from here. */
  pays?: { xp: number; coins: number };
  /** Done: today's completions, oldest first. A tap on the row undoes the
   *  last one. Missing on a copy saved by an older version. */
  doneIds?: string[];
  /** Prática medida: the day's sum against the goal; `step` is what one tap
   *  adds. Null for a yes/no practice. */
  measure: { total: number; target: number; unit: string; step: number } | null;
}

export interface PracticesData {
  /** Open first, in the person's order; then the ones done today. */
  rows: PracticeRow[];
}

// ------------------------------------------------------------- Recompensas

export interface RewardRow {
  id: string;
  title: string;
  cost: number;
  /** Bought once and then owned: it leaves the list when redeemed. */
  oneShot: boolean;
}

export interface RewardsData {
  coins: number;
  /** The person's own order; the view sorts by what the balance reaches. */
  rows: RewardRow[];
}

// ------------------------------------------------------------------ Perfil

export interface ProfileData {
  level: number;
  /** XP practised in the last 30 days, and in the 30 before those. */
  xp30: number;
  xpPrev30: number;
  /** One per dimension, in DIMENSION_IDS order: 0..1 against the same ruler
   *  the app's "Praticada" hexagon uses. */
  ratios: number[];
  /** One per sub, in SUB_IDS order, against the same ruler: the 12-point
   *  version. Missing on a copy saved by an older version of the widget. */
  subRatios?: number[];
}

// ---------------------------------------------------------------- Aprender

export interface LearnRow {
  slug: string;
  title: string;
  dimension: WidgetDimension | null;
  /** Length of the audio in minutes, when the catalogue knows it. */
  minutes: number | null;
  /** The audio only exists in the other language ("EN" / "PT"). */
  otherLanguage: string | null;
  sponsor: string | null;
  read: boolean;
  /** The audio file, as a path inside the app's public media bucket. Missing
   *  on a copy saved by an older version: that row opens the app instead. */
  audioPath?: string;
}

export interface LearnData {
  rows: LearnRow[];
  /** There are more materials with audio than the rows listed. */
  more?: boolean;
}

/** What the widget's own player is doing (lib/widget/audio). Not saved: it
 *  lives and dies with the process that plays. */
export interface WidgetAudio {
  slug: string;
  title: string;
  path: string;
  /** `loading`: asked to play, no sound yet. */
  phase: 'loading' | 'playing' | 'paused';
}

export interface PageData {
  practices: PracticesData;
  rewards: RewardsData;
  profile: ProfileData;
  learn: LearnData;
}

// ------------------------------------------------------------ Widget state

/** What one widget on the home screen remembers between taps. */
export interface WidgetUi {
  tab: WidgetTab;
  /** Recompensas: the reward waiting for the confirming second tap, and
   *  when it was armed (a confirm that comes too soon is a double tap). */
  armed?: string;
  armedAt?: number;
  /** Recompensas: the redemption just made, while it can be undone here.
   *  `redemptionId` is null until the server answers. Carries what its row
   *  needs to be drawn: a one-shot reward leaves the list once it is owned. */
  redeemed?: WidgetRedeemed;
  /** One line under the header after something failed. */
  notice?: WidgetNotice;
  /** Perfil: 6 or 12 points, when the person flipped it on this widget
   *  (unset = what the app is set to open on). Kept across everything that
   *  forgets the rest: a home-screen widget has no "visit" to end. */
  grain?: WidgetGrain;
}

/** What is left of a widget's state when the pending things are forgotten. */
export function baseUi(ui: WidgetUi): WidgetUi {
  return ui.grain ? { tab: ui.tab, grain: ui.grain } : { tab: ui.tab };
}

export interface WidgetRedeemed {
  rewardId: string;
  redemptionId: string | null;
  title: string;
  cost: number;
  oneShot: boolean;
  at: number;
}

export type WidgetNotice =
  | 'completeFailed'
  | 'redeemFailed'
  | 'redeemShort'
  | 'redeemUnknown'
  | 'undoFailed'
  /** A practice could not be unchecked. */
  | 'uncompleteFailed'
  /** The phone did not let the audio start from the home screen. */
  | 'listenBlocked'
  /** The same, when the tap was on the bar of the audio from another page:
   *  there is no row to tap again there. */
  | 'listenBlockedAway'
  /** The audio could not be loaded. */
  | 'listenFailed';

/** Click actions handled by ./runtime. OPEN_APP and OPEN_URI are the
 *  library's own and never reach the JS. */
export const WIDGET_ACTION = {
  tab: 'TAB',
  complete: 'COMPLETE',
  /** Práticas: undo the last completion of a practice done today. */
  uncomplete: 'UNCOMPLETE',
  measure: 'MEASURE',
  rewardArm: 'REWARD_ARM',
  rewardConfirm: 'REWARD_CONFIRM',
  rewardUndo: 'REWARD_UNDO',
  refresh: 'REFRESH',
  /** Aprender: play this material here (or pause / resume it). */
  listen: 'LISTEN',
  /** Stop the widget's player. */
  listenStop: 'LISTEN_STOP',
  /** Perfil: flip between 6 and 12 points. */
  grain: 'GRAIN',
} as const;

/** Where the pages open in the app (expo-router paths on the app scheme). */
export const WIDGET_LINK = {
  rewards: 'rpgtasks://rewards',
  profile: 'rpgtasks://character',
  learn: 'rpgtasks://learning',
  material: (slug: string, listen: boolean) =>
    `rpgtasks://material/${encodeURIComponent(slug)}${listen ? '?listen=1' : ''}`,
} as const;
