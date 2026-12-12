'use no memo';

import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';

import { track } from '@/lib/analytics/track';

import { completeFromWidget, loadTodayWidgetState, widgetLanguage } from './data';
import { TODAY_WIDGET } from './gate';
import { TodayWidget, WIDGET_ACTION } from './TodayWidget';

/**
 * Widget "Hoje" — the half that touches the widget library. Loaded only
 * through ./gate (never imported at the top of a file: see there).
 */

async function draw(height: number) {
  const [state, language] = await Promise.all([loadTodayWidgetState(), widgetLanguage()]);
  return <TodayWidget state={state} language={language} height={height} />;
}

/**
 * Every widget event the system sends, with no screen behind it: added,
 * the periodic update (about every 30 min, which is also what moves the
 * widget past midnight), resized, and taps on our own click actions.
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  if (props.widgetInfo.widgetName !== TODAY_WIDGET) return;

  switch (props.widgetAction) {
    case 'WIDGET_DELETED':
      return;
    case 'WIDGET_ADDED':
      track('widget_installed');
      break;
    case 'WIDGET_CLICK': {
      const taskId = props.clickActionData?.taskId;
      if (props.clickAction === WIDGET_ACTION.complete && typeof taskId === 'string') {
        // Nothing is shown as done before the server answers: the redraw
        // below reads the day again, and the row is gone only if it worked.
        if (await completeFromWidget(taskId)) track('widget_complete');
      }
      break;
    }
    default:
      break;
  }

  props.renderWidget(await draw(props.widgetInfo.height));
}

/** Redraw every "Hoje" widget on the home screen (none → nothing is read). */
export async function refreshTodayWidget(): Promise<void> {
  await requestWidgetUpdate({
    widgetName: TODAY_WIDGET,
    renderWidget: (info) => draw(info.height),
  });
}
