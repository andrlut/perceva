import { Platform, TurboModuleRegistry } from 'react-native';

/**
 * Widget "Hoje" (Android) — the GATE. Everything else in lib/widget is only
 * ever `require`d from here.
 *
 * GUARDED on purpose, like lib/speech.ts: the package's JS reaches for its
 * native module at import time, which THROWS where the module isn't compiled
 * in — iOS aside, that is every store build older than the one that added
 * the plugin. Those still receive this bundle by OTA (runtimeVersion =
 * appVersion), so nothing here may `import` the package or ./runtime at the
 * top of a file: on a binary without the module the widget simply does not
 * exist, and the app runs exactly as before.
 */

/** The widget's name in app.json (plugin `react-native-android-widget`). */
export const TODAY_WIDGET = 'Today';

type Runtime = typeof import('./runtime');

let available: boolean | undefined;
let runtime: Runtime | null | undefined;

/** True when this binary carries the widget's native module. */
export function widgetAvailable(): boolean {
  if (available === undefined) {
    try {
      available = Platform.OS === 'android' && TurboModuleRegistry.get('AndroidWidget') != null;
    } catch {
      available = false;
    }
  }
  return available;
}

function loadRuntime(): Runtime | null {
  if (runtime !== undefined) return runtime;
  try {
    runtime = widgetAvailable()
      ? // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('./runtime') as Runtime)
      : null;
  } catch {
    runtime = null;
  }
  return runtime;
}

/**
 * Called once from the app entry (index.js), before anything renders: the
 * system wakes the JS with no screen at all to draw the widget or to handle
 * a tap on it, and the handler has to be registered by then.
 *
 * The handler's own code (session, queries, layout) is loaded on the first
 * widget event, not at app start.
 */
export function registerTodayWidget(): void {
  if (!widgetAvailable()) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const lib = require('react-native-android-widget') as typeof import('react-native-android-widget');
    lib.registerWidgetTaskHandler(async (props) => {
      await loadRuntime()?.widgetTaskHandler(props);
    });
  } catch {
    // A widget that cannot register must never take the app down with it.
  }
}

/**
 * Redraw the widget from the app (a practice was completed, skipped, created
 * or edited; the app came back to the foreground). A no-op without the
 * module or with no widget on the home screen.
 */
export function refreshTodayWidget(): void {
  void loadRuntime()
    ?.refreshTodayWidget()
    .catch(() => {});
}
