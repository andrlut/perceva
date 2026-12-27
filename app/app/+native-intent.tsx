/**
 * Where an https://perceva.app link lands inside the app (build 1.5.0).
 *
 * The 1.5.0 binary claims two narrow paths of the site, and only those:
 * Android `intentFilters` with autoVerify (app.json) and iOS
 * `applinks:perceva.app` (the paths themselves live in the site's
 * apple-app-site-association). The rest of the site, Paker included, keeps
 * opening in the browser.
 *
 *   /2027   → /carta   (the Carta pra 2027; the witness link is this page)
 *   /c/<x>  → /        (the Social invite; its route ships later by OTA,
 *                       and this line changes with it)
 *
 * Everything else passes through untouched — `rpgtasks://` links, the
 * dev client's `exp+rpgtasks://`, notifications. Parsing is by regex on
 * purpose: this runs before the app's root layout, so the URL polyfill
 * may not be loaded yet.
 */
const SITE_LINK = /^https?:\/\/(?:www\.)?perceva\.app(\/[^?#]*)?/i;

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const match = SITE_LINK.exec(path);
    if (!match) return path;
    const pathname = (match[1] ?? '/').replace(/\/+$/, '') || '/';
    if (pathname === '/2027') return '/carta';
    return '/';
  } catch {
    return '/';
  }
}
