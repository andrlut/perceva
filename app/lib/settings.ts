import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import {
  CLAUDE_BUTTONS,
  type ClaudeButtonKey,
  type ClaudeLinkSettings,
} from '@/lib/claudeBridge';
import { detectDeviceLanguage } from '@/lib/i18n/detect';

const KEY = 'rpgtasks.settings.v1';
/** Exported for the theme entry gate (index.js), which must read the
 *  persisted theme pref BEFORE this module graph loads. Keep in sync. */
export const SETTINGS_STORAGE_KEY = KEY;

export type ThemeMode = 'light' | 'dark' | 'system';
export type LanguageCode = 'en' | 'pt';
export type WeekStart = 'sunday' | 'monday';
/** What a pillar hex plots: the 6 dimensions or the 12 subs. */
export type HexGrain = 'dims' | 'subs';
/**
 * The Práticas tab's shape. 'tabs' = Hoje | Todas pages with one "+"
 * (Onboarding simples, 2026-11); 'classic' = the layout before it: no
 * pages, the header swipe steps days, and the floating calendar + "Todas
 * as práticas" buttons. Offered in Ajustes for whoever preferred the old one.
 */
export type PracticesLayout = 'tabs' | 'classic';

export interface AppSettings extends ClaudeLinkSettings {
  theme: ThemeMode;
  language: LanguageCode;
  weekStart: WeekStart;
  /** Which grain the three Eu hexes open on. The pill beside each hex still
   *  flips it for the visit; this is only where it starts. */
  hexGrain: HexGrain;
  practicesLayout: PracticesLayout;
  /** Show a confirm dialog before completing a 4★ or 5★ task. */
  confirmHighDifficultyComplete: boolean;
  /** Master notification switch — gates every scheduled notification. */
  notificationsEnabled: boolean;
  /** Daily reminder: the 08:00 Daily Brief + the 12:30 "come back" checkpoint. */
  dailyReminder: boolean;
  /** @deprecated No notification is wired to this yet — kept for settings
   *  back-compat; not surfaced in the UI. */
  questReminder: boolean;
  /** Mood check-in: the nightly notification + the in-app Today Hub prompt. */
  moodCheckinPrompt: boolean;
  /** Week in review: Monday 08:00, opens /week on the week that closed. */
  weeklySummary: boolean;
  /** Daily Brief time. The 12:30 checkpoint is NOT derived from it — it means
   *  "we haven't seen you at midday", which isn't tied to wake time. */
  briefHour: number;
  briefMinute: number;
  /**
   * End-of-day check-in time. ONE value drives BOTH the nightly push and the
   * earliest hour the in-app mood prompt may appear: they are the same felt
   * event ("o app me pergunta como foi meu dia") and already share one
   * toggle. Two hour fields for one event is how you get "I set it to 22 and
   * it still popped at 17".
   */
  dayEndHour: number;
  dayEndMinute: number;
  /**
   * "Aviso na tela" (lib/notifications/aviso.ts, Perceva Dev only for now):
   * a notice that drops over the app in use at this time, on a day nothing
   * was marked yet. Off by default.
   */
  avisoTela: boolean;
  avisoHour: number;
  avisoMinute: number;
  /**
   * The AI buttons on the screens — the Perceva → Claude bridge
   * (lib/claudeBridge). Device-local on purpose: it only makes sense on a
   * phone that has the Claude app and the connector set up, so it lives
   * here and not in `profile.modules`. The destinations (`claudeTarget`,
   * `claudePromptInLink`, `claudeButtonTargets`) come from ClaudeLinkSettings.
   */
  claudeShortcut: boolean;
}

/** Keeps only string values under known button keys — a corrupt or older
 *  blob must not smuggle arbitrary shapes into a `Record`. */
function sanitizeButtonTargets(
  v: unknown,
): Partial<Record<ClaudeButtonKey, string>> {
  const out: Partial<Record<ClaudeButtonKey, string>> = {};
  if (v && typeof v === 'object') {
    for (const key of CLAUDE_BUTTONS) {
      const val = (v as Record<string, unknown>)[key];
      if (typeof val === 'string' && val.trim()) out[key] = val;
    }
  }
  return out;
}

/** Guards a persisted value that a corrupt blob could otherwise turn into a
 *  notification scheduled at NaN o'clock (i.e. never). */
function clampInt(
  v: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
    ? Math.trunc(v)
    : fallback;
}

const DEFAULTS: AppSettings = {
  // 'system' since the theme row went live (2026-09) — fresh installs
  // follow the device. Users who saved settings under the old placeholder
  // default carry theme:'dark' forward, which keeps them exactly where
  // they were until they choose.
  theme: 'system',
  language: 'en',
  weekStart: 'sunday',
  hexGrain: 'dims',
  practicesLayout: 'tabs',
  confirmHighDifficultyComplete: true,
  notificationsEnabled: false,
  dailyReminder: true,
  questReminder: false,
  moodCheckinPrompt: true,
  weeklySummary: true,
  // Literals, deliberately not imported from lib/notifications/constants:
  // useNotificationsSetup already imports this module, so the reverse import
  // would be a cycle. These reproduce the previous hardcoded behaviour.
  briefHour: 8,
  briefMinute: 0,
  dayEndHour: 21,
  dayEndMinute: 0,
  avisoTela: false,
  avisoHour: 20,
  avisoMinute: 0,
  claudeShortcut: false,
  claudeTarget: '',
  claudePromptInLink: false,
  claudeButtonTargets: {},
};

type Status = 'unknown' | 'ready';

interface Store {
  status: Status;
  settings: AppSettings;
  load: () => Promise<void>;
  set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  /**
   * Commit several keys as ONE store update and ONE persist.
   *
   * Required for values that are read together. Two sequential `set` calls
   * are two renders, and anything watching both (the notifications effect
   * watches all four time fields) runs once with a HALF-updated pair —
   * scheduling a reminder at the new hour with the old minute, which then
   * survives because the second run's cancel snapshot was taken before it
   * existed. One write, one run.
   */
  setMany: (partial: Partial<AppSettings>) => Promise<void>;
}

export const useSettingsStore = create<Store>((set, get) => ({
  status: 'unknown',
  settings: DEFAULTS,
  load: async () => {
    if (get().status !== 'unknown') return;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      // Historical keys that may still sit in stored JSON (streakReminder,
      // momentumReminder) are simply ignored by the spread below.
      const parsed = raw ? (JSON.parse(raw) as Partial<AppSettings>) : {};
      // Auto-detect language from device on first launch (no stored value).
      // Once the user has saved a preference, never override it.
      const language = parsed.language ?? detectDeviceLanguage();
      set({
        status: 'ready',
        settings: {
          ...DEFAULTS,
          ...parsed,
          language,
          hexGrain: parsed.hexGrain === 'subs' ? 'subs' : 'dims',
          practicesLayout: parsed.practicesLayout === 'classic' ? 'classic' : 'tabs',
          weeklySummary: parsed.weeklySummary !== false,
          briefHour: clampInt(parsed.briefHour, 0, 23, DEFAULTS.briefHour),
          briefMinute: clampInt(parsed.briefMinute, 0, 59, DEFAULTS.briefMinute),
          dayEndHour: clampInt(parsed.dayEndHour, 0, 23, DEFAULTS.dayEndHour),
          dayEndMinute: clampInt(parsed.dayEndMinute, 0, 59, DEFAULTS.dayEndMinute),
          avisoTela: parsed.avisoTela === true,
          avisoHour: clampInt(parsed.avisoHour, 0, 23, DEFAULTS.avisoHour),
          avisoMinute: clampInt(parsed.avisoMinute, 0, 59, DEFAULTS.avisoMinute),
          claudeShortcut: parsed.claudeShortcut === true,
          claudeTarget:
            typeof parsed.claudeTarget === 'string' ? parsed.claudeTarget : '',
          claudePromptInLink: parsed.claudePromptInLink === true,
          claudeButtonTargets: sanitizeButtonTargets(parsed.claudeButtonTargets),
        },
      });
    } catch {
      set({
        status: 'ready',
        settings: { ...DEFAULTS, language: detectDeviceLanguage() },
      });
    }
  },
  set: async (key, value) => {
    const next = { ...get().settings, [key]: value };
    set({ settings: next });
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // best-effort; in-memory still updated
    }
  },
  setMany: async (partial) => {
    // ONE spread off a single read, ONE set, ONE persist — splitting any of
    // those reintroduces the half-updated render this exists to prevent.
    const next = { ...get().settings, ...partial };
    set({ settings: next });
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // best-effort; in-memory still updated
    }
  },
}));

/** Hook that triggers a one-time load and returns the current settings. */
export function useLoadedSettings(): AppSettings {
  const status = useSettingsStore((s) => s.status);
  const settings = useSettingsStore((s) => s.settings);
  const load = useSettingsStore((s) => s.load);
  useEffect(() => {
    if (status === 'unknown') load();
  }, [status, load]);
  return settings;
}
