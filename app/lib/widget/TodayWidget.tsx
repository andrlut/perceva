'use no memo';
// ^ The React Compiler (app.json experiments.reactCompiler) must leave this
//   file alone: the widget library calls these components as plain functions
//   to build its tree, with no React renderer behind them. No hooks here.

import { FlexWidget, TextWidget } from 'react-native-android-widget';

import { translate } from '@/lib/i18n';
import { formatAmount, measureUnitLabel } from '@/lib/measure';
import type { LanguageCode } from '@/lib/settings';
import { formatCompactDate } from '@/lib/time';

import type { TodayWidgetState, WidgetRow } from './data';

/**
 * Widget "Hoje": the practices still open today, each with a circle that
 * completes it. Drawn by the system from this tree (the library turns it
 * into an image plus tap areas), so only the library's own primitives work.
 *
 * Colors are the app's dark palette written out (theme/tokens.ts): the widget
 * lives on the home screen and does not follow the app's theme, and the theme
 * module must not be captured here before the app picks one (index.js).
 */
const BG = '#0E1230';
const SURFACE = '#1A1F44';
const HI = '#F2F3FF';
const MID = '#9AA0D4';
const VIOLET = '#9B82FF';

/** Tap targets are 48dp, the Android minimum. */
const ROW = 48;
const PADDING = 12;
const HEADER = 28;

/** Click actions handled by ./runtime (OPEN_APP is the library's own). */
export const WIDGET_ACTION = {
  complete: 'COMPLETE',
  refresh: 'REFRESH',
} as const;

interface Props {
  state: TodayWidgetState;
  language: LanguageCode;
  /** The widget's height in dp: decides how many rows fit. */
  height: number;
  now?: Date;
}

export function TodayWidget({ state, language, height, now = new Date() }: Props) {
  const t = (key: string, options?: Record<string, string | number>) =>
    translate(`widget.today.${key}`, { ...options, locale: language });

  if (state.kind !== 'ready') {
    return (
      <Shell clickAction={state.kind === 'unavailable' ? WIDGET_ACTION.refresh : 'OPEN_APP'}>
        <Message text={t(state.kind)} />
      </Shell>
    );
  }

  const fits = Math.max(1, Math.floor((height - HEADER - PADDING * 2) / ROW));
  const rows = state.rows.slice(0, fits);
  const more = state.more + (state.rows.length - rows.length);
  const unit = (key: string) => translate(key, { locale: language });

  return (
    <Shell clickAction="OPEN_APP">
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
          height: HEADER,
          paddingHorizontal: 4,
        }}
        clickAction={state.stale ? WIDGET_ACTION.refresh : 'OPEN_APP'}
      >
        <TextWidget
          text={formatCompactDate(now, language)}
          style={{ fontSize: 12, fontWeight: '700', color: MID }}
        />
        <TextWidget
          text={
            state.stale
              ? t('stale')
              : more > 0
                ? t('progressMore', { done: state.done, total: state.total, more })
                : t('progress', { done: state.done, total: state.total })
          }
          style={{ fontSize: 12, fontWeight: '700', color: state.stale ? VIOLET : MID }}
        />
      </FlexWidget>

      {rows.length === 0 ? (
        <Message text={t(state.total > 0 ? 'allDone' : 'nothing')} />
      ) : (
        rows.map((row) => (
          <Row
            key={row.id}
            row={row}
            measure={
              row.measure
                ? `${formatAmount(row.measure.total, language)} / ${formatAmount(row.measure.target, language)} ${measureUnitLabel(row.measure.unit, unit)}`
                : null
            }
          />
        ))
      )}
    </Shell>
  );
}

function Shell({
  children,
  clickAction,
}: {
  children: React.ReactNode;
  clickAction: string;
}) {
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        flexDirection: 'column',
        backgroundColor: BG,
        borderRadius: 20,
        padding: PADDING,
      }}
      clickAction={clickAction}
    >
      {children}
    </FlexWidget>
  );
}

function Message({ text }: { text: string }) {
  return (
    <FlexWidget
      style={{
        flex: 1,
        width: 'match_parent',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
      }}
    >
      <TextWidget text={text} maxLines={3} style={{ fontSize: 14, color: HI }} />
    </FlexWidget>
  );
}

function Row({ row, measure }: { row: WidgetRow; measure: string | null }) {
  return (
    <FlexWidget
      style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', height: ROW }}
    >
      {/* The circle. A measured practice has no one-tap completion: its "+"
          opens the app, where the amount is logged. */}
      <FlexWidget
        style={{ width: ROW, height: ROW, alignItems: 'center', justifyContent: 'center' }}
        clickAction={measure ? 'OPEN_APP' : WIDGET_ACTION.complete}
        clickActionData={measure ? undefined : { taskId: row.id }}
      >
        <FlexWidget
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            borderWidth: 2,
            borderColor: VIOLET,
            backgroundColor: SURFACE,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {measure ? (
            <TextWidget text="+" style={{ fontSize: 16, fontWeight: '700', color: VIOLET }} />
          ) : null}
        </FlexWidget>
      </FlexWidget>
      <FlexWidget
        style={{ flex: 1, height: ROW, flexDirection: 'column', justifyContent: 'center' }}
        clickAction="OPEN_APP"
      >
        <TextWidget
          text={row.title}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 14, fontWeight: '600', color: HI }}
        />
        {measure ? (
          <TextWidget text={measure} maxLines={1} style={{ fontSize: 12, color: MID }} />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
