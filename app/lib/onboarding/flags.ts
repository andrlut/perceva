/**
 * Switches and limits of the new onboarding. Module-level constants changed by
 * OTA (same pattern as lib/connect/flags.ts): there is no remote config a
 * signed-out app can read.
 */

/** Master switch of the new onboarding. false = the app behaves exactly as before this work. */
export const ONBOARDING_V2_ENABLED: boolean = false;

/** The site has the same six-ratings question. Turn on when the site page is published. */
export const SITE_QUIZ_LIVE: boolean = false;

/** Share of eligible first installs that get the new flow, 0..1. Each install is assigned once. */
export const ONBOARDING_V2_SHARE: number = 1;

export const ONB_DRAFT_MAX_AGE_DAYS = 14;
export const ONB_FRESH_ACCOUNT_MS = 10 * 60 * 1000;
export const ONB_REFERRER_TIMEOUT_MS = 1500;
export const ONB_REFERRER_MAX_AGE_DAYS = 7;
export const ONB_SAVE_TIMEOUT_MS = 20_000;
export const ONB_RESUME_CARD_AFTER_MS = 30 * 60 * 1000;
/** "Ano novo, nova jornada" and the seasonal option of screen 2, by device date. */
export const ONB_SEASON_UNTIL = '2027-01-31';
