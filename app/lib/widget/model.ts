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

/** A page that could not be drawn, and why. */
export type PageProblem =
  /** No session on this phone. */
  | 'signedOut'
  /** Could not load and there is nothing saved from today to show. */
  | 'unavailable'
  /** The tab is still locked in the app (progressive unlock). */
  | 'locked'
  /** First time on this page today: nothing saved yet, the read is on its way. */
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
}

export interface LearnData {
  rows: LearnRow[];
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
}

export interface WidgetRedeemed {
  rewardId: string;
  redemptionId: string | null;
  title: string;
  cost: number;
  oneShot: boolean;
  at: number;
}

export type WidgetNotice = 'completeFailed' | 'redeemFailed' | 'redeemShort' | 'redeemUnknown' | 'undoFailed';

/** Click actions handled by ./runtime. OPEN_APP and OPEN_URI are the
 *  library's own and never reach the JS. */
export const WIDGET_ACTION = {
  tab: 'TAB',
  complete: 'COMPLETE',
  measure: 'MEASURE',
  rewardArm: 'REWARD_ARM',
  rewardConfirm: 'REWARD_CONFIRM',
  rewardUndo: 'REWARD_UNDO',
  refresh: 'REFRESH',
} as const;

/** Where the pages open in the app (expo-router paths on the app scheme). */
export const WIDGET_LINK = {
  rewards: 'rpgtasks://rewards',
  profile: 'rpgtasks://character',
  learn: 'rpgtasks://learning',
  material: (slug: string, listen: boolean) =>
    `rpgtasks://material/${encodeURIComponent(slug)}${listen ? '?listen=1' : ''}`,
} as const;
