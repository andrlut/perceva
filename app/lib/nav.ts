import type { Href } from 'expo-router';

import { track, trackOnce } from '@/lib/analytics';

/**
 * Menu v2 (2026-12): the bar shows the three pillars plus Módulos.
 *
 *   v1: Práticas · Recompensas · Perfil · Aprender · Ajustes
 *   v2: Práticas · Perfil · Aprender · Módulos     (+ a gear beside each (i))
 *
 * Recompensas and Ajustes stay ROUTES inside `(tabs)` — same paths, same
 * deep links (`/(tabs)/rewards?tab=parcerias`, `rpgtasks://profile`), same
 * bottom clearance — they are only left out of the bar's drawing. The gold
 * pill on Práticas and the Recompensas card on Módulos open the first; the
 * gear opens the second.
 *
 * OTA kill-switch: false brings the five tabs back (and hides Módulos, the
 * gear and the pill) without touching anything else. The tab's LABEL
 * "Perfil" (formerly "Eu") is not part of the switch: it holds in both menus.
 */
export const NAV_V2_ENABLED: boolean = true;

const NAV_V1_TABS = ['index', 'rewards', 'character', 'learning', 'profile'] as const;
const NAV_V2_TABS = ['index', 'character', 'learning', 'modules'] as const;

/** Route names the bar draws, in drawing order. */
export const NAV_VISIBLE_TABS: readonly string[] = NAV_V2_ENABLED ? NAV_V2_TABS : NAV_V1_TABS;

/** The two routes menu v2 leaves out of the bar. */
export type NavHiddenRoute = 'rewards' | 'profile';

/**
 * v2: while one of the routes left out of the bar is focused, the bar lights
 * this item instead (null = nothing lit). Recompensas lives under Módulos;
 * Ajustes opens from any screen's gear, so it belongs to no tab.
 */
const NAV_V2_PARENT: Record<string, string | null> = {
  rewards: 'modules',
  profile: null,
};

/** The bar item to light for the focused route, or null when none applies. */
export function navActiveTab(focusedRoute: string): string | null {
  if (NAV_VISIBLE_TABS.includes(focusedRoute)) return focusedRoute;
  return NAV_V2_ENABLED ? (NAV_V2_PARENT[focusedRoute] ?? null) : null;
}

/**
 * Where the on-screen "back" of a hidden route returns to: the bar tab the
 * person was on when they tapped the shortcut. Kept here, in memory, instead
 * of switching the tabs to `backBehavior="history"`: that would change the
 * Android back button on every tab (from Práticas it would walk back through
 * each visited tab, Ajustes included, instead of leaving the app), and a
 * route reached by a deep link or from a stack screen has no tab history to
 * read anyway.
 *
 * The defaults are what a cold arrival gets: Recompensas goes back to
 * Módulos (where it lives), Ajustes to Práticas.
 */
const navOrigin: Record<NavHiddenRoute, string> = { rewards: 'modules', profile: 'index' };

/** Remember the bar tab a shortcut to a hidden route was tapped on. */
export function rememberNavOrigin(dest: NavHiddenRoute, originTab: string): void {
  // Only a tab the bar draws is somewhere to go back to.
  if (NAV_VISIBLE_TABS.includes(originTab)) navOrigin[dest] = originTab;
}

/** The href the hidden route's "back" navigates to. */
export function navBackHref(dest: NavHiddenRoute): Href {
  const tab = navOrigin[dest];
  return (tab === 'index' ? '/(tabs)' : `/(tabs)/${tab}`) as Href;
}

/**
 * The "Juntos · Em breve" card on Módulos (owner's request, 2026-12-01).
 * It has its own switch because a "coming soon" card can read as
 * placeholder content in a store review: if that is the call before a
 * submission, turn it off here — for everyone, never per account. The card
 * opens nothing and collects nothing. Off since 1.5.0 (owner, 2026-12-08):
 * it comes back when the Social opens.
 */
export const HUB_TOGETHER_CARD_ENABLED: boolean = false;

/** Where a v2 shortcut was tapped — the baseline the old bar never measured. */
export type NavSource = 'pill' | 'gear' | 'hub' | 'hub_spotlight';

/**
 * One event per shortcut tap (`dest` = route or card, `from` = the door).
 * The two hidden routes also keep feeding `tab_first_open` — the bar used to
 * emit it on their tabs; same once-per-account key, so nothing counts twice.
 */
export function trackNav(dest: string, from: NavSource): void {
  track('nav_open', { dest, from });
  if (dest === 'rewards' || dest === 'profile') {
    void trackOnce(`tab.${dest}`, 'tab_first_open', { tab: dest });
  }
}
