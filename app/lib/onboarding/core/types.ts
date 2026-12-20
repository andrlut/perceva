/**
 * Types and constant tables of the new onboarding ("começo").
 *
 * `core/` is pure TypeScript: no React, no React Native, no `@/` imports, no
 * storage and no clock (time is always passed in). It imports only from other
 * `core/` files by relative path, so it compiles and is checked on its own
 * (see `../checks/run.ts`).
 *
 * Three vocabularies name the same screens. Code, files and routes use
 * `ScreenId`; the i18n blocks use the same words; the events and the
 * anonymous counter use the server's step ids (`OnbStepId`, `OnbCounterStep`).
 * `STEP_ID` is the only bridge between them.
 */

export type AreaId = 'health' | 'body' | 'mind' | 'wealth' | 'bonds' | 'craft';

/** Same order as DIMENSION_ORDER in `@/theme/dimensions`. Every tie is broken by it. */
export const AREA_ORDER: readonly AreaId[] = ['health', 'body', 'mind', 'wealth', 'bonds', 'craft'];

export type SubId =
  | 'sleep'
  | 'nutrition'
  | 'strength'
  | 'dexterity'
  | 'learn'
  | 'contemplate'
  | 'money'
  | 'career'
  | 'circle'
  | 'romance'
  | 'play'
  | 'build';

/** Same pairs and order as SUBS_BY_DIM in `@/theme/dimensions`. */
export const SUBS_BY_AREA: Record<AreaId, readonly [SubId, SubId]> = {
  health: ['sleep', 'nutrition'],
  body: ['strength', 'dexterity'],
  mind: ['learn', 'contemplate'],
  wealth: ['money', 'career'],
  bonds: ['circle', 'romance'],
  craft: ['play', 'build'],
};

export type ScreenId =
  | 'welcome'
  | 'motive'
  | 'ratings'
  | 'mirror'
  | 'closer'
  | 'areas'
  | 'want'
  | 'why'
  | 'rhythm'
  | 'result'
  | 'vote'
  | 'account'
  | 'save'
  | 'mood'
  | 'closing';

/** The 15 screens in the order a person meets them (the first vote comes before the account). */
export const FLOW: readonly ScreenId[] = [
  'welcome',
  'motive',
  'ratings',
  'mirror',
  'closer',
  'areas',
  'want',
  'why',
  'rhythm',
  'result',
  'vote',
  'account',
  'save',
  'mood',
  'closing',
];

export type ActId = 'see' | 'choose' | 'practice';

/** Screen 2. Never leaves the device. */
export type MotiveId = 'plan' | 'quitApps' | 'understand' | 'behind' | 'looking';

/** Screen 9, time of day. */
export type RhythmId = 'early' | 'lunch' | 'lateAfternoon' | 'night' | 'varies';

/** Screen 9, how many practices to start with. */
export type CountId = 1 | 3 | 5;

export interface OnbDraft {
  v: 1;
  /** ISO, set once. */
  createdAt: string;
  /** ISO, every write. */
  updatedAt: string;
  /** Screen to resume at. Written on every move. */
  screen: ScreenId;
  /** Ratings arrived through the install referrer. */
  fromSite: boolean;
  /** A rating that came from the site was changed in the app. Set by the draft's own rules, never unset; absent until then. */
  siteEdited?: boolean;
  /** Screen 2. Never leaves the device: not in the payload, not in any event. */
  motive: MotiveId | null;
  /** Screen 3. A missing key means "not rated yet". 0..5 in steps of 0.5. */
  ratings: Partial<Record<AreaId, number>>;
  /** Screen 5. null = not answered or skipped. `area` is the lowest area when it was answered. */
  closer: { area: AreaId; choice: SubId | 'both' } | null;
  /** Screens 6 and 7. */
  norte: {
    /** 0..2 while editing, 1..2 to continue. */
    areas: AreaId[];
    /** One per chosen area. */
    targets: Partial<Record<AreaId, number>>;
    /** Sentence endings, trimmed, <= 140. */
    want: Partial<Record<AreaId, string>>;
  };
  /** Screen 9. */
  rhythm: RhythmId | null;
  count: CountId | null;
  /** Screen 10. Display order. null until the result was computed. */
  plan: { offered: string[]; ticked: string[] } | null;
  /** First vote. `completedAt` is written once and never rebuilt (the server fingerprints the payload). */
  vote:
    | { outcome: 'done'; templateId: string; completedAt: string; localDate: string }
    | { outcome: 'none' }
    | null;
  /** Notification question. */
  notify: { answer: 'yes' | 'no' | null; granted: boolean | null; hour: number; minute: number } | null;
  account: {
    /** The account screen was shown. */
    reached: boolean;
    /** Last button pressed. */
    method: 'apple' | 'google' | 'email' | null;
    /** Sign-up sent, code not typed yet. */
    pendingEmail: string | null;
    /** The account this draft belongs to. Set once (gate adopt, save step, "later"), never changed by the app on its own. */
    uid: string | null;
  };
  save: { failures: number; deferred: boolean; existing: boolean };
}

export interface OnbDevice {
  v: 1;
  /** Flow of this install. null until the flag is on and the install is eligible. Assigned once. */
  variant: 'new' | 'old' | null;
  /** ISO. */
  assignedAt: string | null;
  /** True once any account was ever seen on this device. Never goes back to false. */
  hadSession: boolean;
  /**
   * Accounts the gate already let through to the normal app on this device,
   * flag on or off. None of them is ever adopted into the flow afterwards.
   */
  passed: string[];
  /** Dedupe keys of funnel steps already counted or queued. */
  seen: string[];
  /** Install-referrer check, done at most once. */
  referrer: { checkedAt: string; outcome: 'used' | 'none' | 'invalid' | 'error' } | null;
  /** Written when the server acknowledges the save (or the person keeps the account's data). */
  saved: {
    uid: string;
    outcome: 'applied' | 'updated' | 'kept' | 'deferred';
    /** A first vote was credited by the server in the flow. */
    voted: boolean;
    tourStamped: boolean;
    at: string;
  } | null;
  /** The two screens after the save need this; the draft is gone by then. */
  post: {
    uid: string;
    screen: 'mood' | 'closing';
    /** Stays on the device. */
    motive: MotiveId | null;
    voted: boolean;
    /** null = the account was new (no choice shown); true = kept the account's data; false = updated it. */
    kept: boolean | null;
    /** First chosen Norte area in AREA_ORDER, for `closing.list.next.behind`. null when kept === true. */
    area: AreaId | null;
    /** True when at least one saved practice is open tomorrow. Chooses the "tomorrow" wording on the closing screen. */
    opensTomorrow: boolean;
    /** True when a first vote older than the server window was dropped before the save. */
    voteDropped: boolean;
  } | null;
  finishedAt: string | null;
}

/** `profile_context.best_time` values the server accepts. `'night'` is never sent (it means "Madrugada" there). */
export type OnbBestTime = 'morning' | 'afternoon' | 'evening';

/**
 * Payload v1 of `apply_onboarding` (the ten top-level keys the server requires).
 * Ratings and targets are JSON numbers on the 0.5 grid, never strings. The same
 * draft must give the same payload on every retry except `mode` and `local_date`.
 */
export interface OnbPayloadV1 {
  v: 1;
  local_date: string;
  ratings: Record<AreaId, number>;
  lower_sub: SubId | null;
  norte: {
    areas: AreaId[];
    targets: Partial<Record<AreaId, number>>;
    want: Partial<Record<AreaId, string>>;
  };
  best_time: OnbBestTime | null;
  practices: string[];
  first_vote: { template_id: string; completed_at: string; local_date: string } | null;
  /** The contract accepts a mood; the client always sends null and logs the mood of screen 13 through `log_mood`. */
  mood: { value: number; local_date: string } | null;
  mode: 'new' | 'update';
}

/** Result of `apply_onboarding`. `first_vote` and `mood` are the server's two additive keys. */
export interface ApplyResult {
  status: 'applied' | 'already_applied' | 'existing_account';
  /** Every payload practice, in payload order. */
  tasks: { template_id: string; task_id: string }[];
  completion: { xp_granted: number; coins_granted: number } | null;
  first_vote?: 'credited' | 'already_done' | 'too_old' | 'future' | 'measured' | null;
  mood?: 'written' | 'kept_existing' | 'out_of_window' | null;
}

/** `props.step` of the `onb_*` events (the server's stable step ids). */
export type OnbStepId =
  | 'welcome'
  | 'why'
  | 'scores'
  | 'mirror'
  | 'closer'
  | 'areas'
  | 'phrase'
  | 'nozero'
  | 'rhythm'
  | 'result'
  | 'vote'
  | 'account'
  | 'mood'
  | 'close';

/** The 26 closed ids `onboarding_count` accepts as `p_step`. */
export type OnbCounterStep =
  | 'start'
  | 'from_web'
  | 'welcome'
  | 'why'
  | 'scores'
  | 'mirror'
  | 'closer_done'
  | 'areas'
  | 'phrase_done'
  | 'nozero'
  | 'rhythm'
  | 'result'
  | 'vote'
  | 'vote_done'
  | 'vote_later'
  | 'account'
  | 'account_done'
  | 'saved'
  | 'saved_existing'
  | 'mood'
  | 'mood_done'
  | 'notif_ask'
  | 'notif_yes'
  | 'notif_granted'
  | 'close'
  | 'done';

/**
 * Screen id to step id. `why` means screen 2 as a step id and screen 8 as a
 * screen id: always go through this table. `closer` and `want` have a step id
 * for their "answered" event only (they are never counted as seen); `save`
 * has none.
 */
export const STEP_ID: Record<ScreenId, OnbStepId | null> = {
  welcome: 'welcome',
  motive: 'why',
  ratings: 'scores',
  mirror: 'mirror',
  closer: 'closer',
  areas: 'areas',
  want: 'phrase',
  why: 'nozero',
  rhythm: 'rhythm',
  result: 'result',
  vote: 'vote',
  account: 'account',
  save: null,
  mood: 'mood',
  closing: 'close',
};
