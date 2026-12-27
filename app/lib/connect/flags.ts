/**
 * Kill-switches of the Conectividades sources, shipped by OTA (same pattern
 * as NAV_V2_ENABLED / UNLOCK_GATES_ENABLED). Turning one off makes its
 * provider answer `availability() === 'disabled'`, so the card explains and
 * nothing is read — the way to hide a source fast if a store complains,
 * without a new build.
 */
export const CONNECT_HEALTH_ENABLED = true;
export const CONNECT_SCREEN_TIME_ENABLED = true;
