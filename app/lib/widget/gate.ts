import { Platform, TurboModuleRegistry } from 'react-native';

import { holdPlainFetch } from '@/lib/supabase/plainFetch';

import { WIDGET_ACTION } from './model';
import { wait } from './native';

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
type Audio = typeof import('./audio');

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
  if (!widgetAvailable()) {
    runtime = null;
    return runtime;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    runtime = require('./runtime') as Runtime;
    return runtime;
  } catch {
    // Not remembered: a failure while the bundle was still settling must
    // not turn the widget off until the process dies.
    return null;
  }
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
      // From here on the event's requests must not wait on JS timers.
      const release = holdPlainFetch();
      try {
        // A tap that asks for audio: the phone only lets the media service
        // start within a few seconds of the touch, and on a cold start most
        // of those are already gone. So the player is asked first, before
        // the rest of the widget's code is even loaded (see ./audio).
        let listened: ReturnType<Audio['listenTap']> | undefined;
        if (props.widgetAction === 'WIDGET_CLICK' && props.clickAction === WIDGET_ACTION.listen) {
          try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            listened = (require('./audio') as Audio).listenTap(props.clickActionData);
          } catch {
            listened = 'failed';
          }
        }
        await loadRuntime()?.widgetTaskHandler(props, listened);
      } catch {
        // The task must always end: a rejection would leave the system
        // waiting for its 30-second limit with the widget frozen.
      } finally {
        // A little later: what the event sent last (its telemetry) may not
        // have left yet.
        void wait(5_000).then(release);
      }
    });
  } catch {
    // A widget that cannot register must never take the app down with it.
  }
}

/**
 * Redraw the widget from the app: something one of its pages shows changed
 * (practices, coins and level, rewards, materials read; the account, the
 * language or the theme), or the app went to the background. A no-op without
 * the module or with no widget on the home screen.
 */
export function refreshTodayWidget(): void {
  void refreshTodayWidgetNow();
}

/**
 * The same, as a promise that resolves once every widget is drawn (and never
 * rejects). `keepUi` leaves what is pending on the widget alone (a reward
 * armed, an undo on offer): for a refresh that may run while the person is
 * on the home screen, not in the app.
 */
export async function refreshTodayWidgetNow(opts?: { keepUi?: boolean }): Promise<void> {
  if (!widgetAvailable()) return;
  // Often called as the person leaves the app, when JS timers stop.
  const release = holdPlainFetch();
  try {
    await loadRuntime()?.refreshTodayWidget(opts);
  } catch {
    // The next change, or leaving the app, draws again.
  } finally {
    release();
  }
}

/**
 * How many of our widgets are on the home screen right now (0 without the
 * module, and 0 when the launcher cannot be asked).
 */
export async function todayWidgetCount(): Promise<number> {
  try {
    return (await loadRuntime()?.countTodayWidgets()) ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Ask the launcher to add the widget (Android 8+, launchers that support
 * pinning). `true` means the launcher took the request and is showing its
 * own confirmation — NOT that the person accepted; `false` means it cannot
 * be asked here, and the manual steps are the way.
 */
export async function requestPinTodayWidget(): Promise<boolean> {
  try {
    return (await loadRuntime()?.requestPinToday()) ?? false;
  } catch {
    return false;
  }
}
