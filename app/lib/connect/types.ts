/**
 * Conectividades — the contract every source implements.
 *
 * Two sources, each read ON THE DEVICE in v1 (nothing here reaches our
 * server; the only server write of the module is the LGPD consent receipt,
 * lib/api/connectConsent.ts):
 *
 *   health      sleep, exercise and steps
 *                 Android → Health Connect (Samsung Health writes there)
 *                 iOS     → HealthKit (Apple Saúde)
 *   screenTime  total screen time of the day + the apps the person picks
 *                 Android → UsageStatsManager (local module modules/perceva-connect)
 *                 iOS     → Screen Time API (local module modules/perceva-screen-time),
 *                           numbers never leave Apple's report extension, so iOS
 *                           has no ScreenTimeDay — only a native view
 *
 * Every native module is reached through requireOptionalNativeModule: Expo
 * Go, the web build and any binary older than the one that added the module
 * get `availability() === 'notInBuild'` instead of a crash at import time
 * (same guard as lib/speech.ts).
 *
 * Dates are LOCAL calendar days, 'YYYY-MM-DD', in the device's time zone.
 */

/** Whether a source can be used on this device / binary right now. */
export type SourceAvailability =
  /** Native module present and the OS service is there. */
  | 'ready'
  /** Android 13 and older without the Health Connect app (or it needs an update). */
  | 'needsInstall'
  /** The device or OS can't (Android < 9 for Health Connect, iPad without Health, …). */
  | 'unsupported'
  /** This binary lacks the native module (Expo Go, web, a build before 1.5.0, iOS flag off). */
  | 'notInBuild'
  /** Kill-switch off (lib/connect/flags.ts), shipped by OTA. */
  | 'disabled';

/** Result of asking the OS for read access. iOS never says (HealthKit hides denials). */
export type AccessResult = 'granted' | 'partial' | 'denied' | 'unknown';

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

/** Minutes per sleep stage. null on the whole object when the source has no stages. */
export interface SleepStages {
  deep: number;
  light: number;
  rem: number;
  awake: number;
}

/** The main sleep of a night. */
export interface HealthSleep {
  /** ISO timestamps of the session. */
  start: string;
  end: string;
  /** Time actually asleep (excludes in-bed/awake). */
  asleepMinutes: number;
  stages: SleepStages | null;
  /** Human name of the app that recorded it (e.g. "Samsung Health"), when known. */
  sourceName?: string;
}

/** Normalized exercise kinds the UI has an icon and a label for. */
export type ExerciseKind =
  | 'walking'
  | 'running'
  | 'cycling'
  | 'strength'
  | 'swimming'
  | 'yoga'
  | 'hiit'
  | 'sports'
  | 'other';

export interface HealthExercise {
  start: string;
  end: string;
  minutes: number;
  kind: ExerciseKind;
  /** Title the source gave the session, when it has one. */
  title?: string;
  sourceName?: string;
}

/**
 * One local day of health data.
 * `sleep` = the main sleep of the night that ENDED on `date` (between 00:00
 * and 18:00 local), i.e. "last night" when `date` is today.
 */
export interface HealthDay {
  date: string;
  sleep: HealthSleep | null;
  exercises: HealthExercise[];
  /** null = no step data (not 0: on iOS a denied read looks empty). */
  steps: number | null;
}

export interface HealthProvider {
  /** Human name of the store of data on this platform ("Health Connect", "Apple Saúde"). */
  readonly platformName: string;
  availability(): Promise<SourceAvailability>;
  /** Android 13-: open the Play Store page that installs/updates Health Connect. */
  openInstall(): Promise<void>;
  /** Shows the OS permission sheet for sleep + exercise + steps (read only). */
  requestAccess(): Promise<AccessResult>;
  /**
   * Android: true when at least one of the three types may be read (a
   * partial grant reads what it can). iOS: false before the sheet was ever
   * shown, then null, since HealthKit hides read denials. May throw when the
   * service itself fails (the UI shows an error, not a spinner).
   */
  hasAccess(): Promise<boolean | null>;
  readDay(date: string): Promise<HealthDay>;
  /** Asleep minutes per night for every date in [from, to] (inclusive); null = no sleep that night. */
  readSleepRange(from: string, to: string): Promise<{ date: string; asleepMinutes: number | null }[]>;
  /** Revoke what can be revoked (Android); no-op on iOS. Callers stop reading at once regardless. */
  disconnect(): Promise<void>;
  /** Open where the person manages this access (Health Connect settings / the Health app). */
  openSettings(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Screen time — Android
// ---------------------------------------------------------------------------

export interface AppInfo {
  packageName: string;
  label: string;
  /** Small PNG as a data URI (data:image/png;base64,…), when the OS gave one. */
  iconUri?: string;
}

export interface AppUsage extends AppInfo {
  minutes: number;
}

export interface ScreenTimeDay {
  date: string;
  /**
   * false = the system kept nothing for this day (too old, or the phone was
   * off / locked since boot): totalMinutes is 0 and apps is empty, and the
   * UI shows "no data", never a zero.
   */
  known: boolean;
  /** Foreground time of every app, launcher and System UI excluded. */
  totalMinutes: number;
  /** Every app used that day, most used first. */
  apps: AppUsage[];
}

export interface ScreenTimeAndroidProvider {
  availability(): Promise<SourceAvailability>;
  /** The "Acesso ao uso" special access is granted. */
  hasAccess(): Promise<boolean>;
  /** Opens Settings › Acesso ao uso (straight to Perceva where the OS allows). */
  openAccessSettings(): Promise<void>;
  readDay(date: string): Promise<ScreenTimeDay>;
  /** Total minutes per date in [from, to] (inclusive); null = no data kept for that day. */
  readRange(from: string, to: string): Promise<{ date: string; totalMinutes: number | null }[]>;
  /** Apps with a launcher icon, for the picker (name + icon). */
  listLaunchableApps(): Promise<AppInfo[]>;
}

// ---------------------------------------------------------------------------
// Screen time — iOS (Screen Time API; numbers stay inside Apple's extension)
// ---------------------------------------------------------------------------

export interface ScreenTimeIOSProvider {
  availability(): Promise<SourceAvailability>;
  /** FamilyControls `.individual` authorization (system sheet with Face ID). */
  requestAccess(): Promise<AccessResult>;
  hasAccess(): Promise<boolean>;
  /** Presents Apple's FamilyActivityPicker; resolves with how many apps/categories are picked. */
  pickApps(): Promise<number>;
  /** How many apps/categories are currently picked. */
  pickedCount(): Promise<number>;
}
