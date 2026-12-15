import { formatCount, formatMinutes } from '@/components/connect/format';
import { autoFillLiberado } from '@/lib/autofill/flags';
import {
  type AutoMetric,
  type AutoRule,
  type DayValue,
  directionOf,
  healthValue,
  screenValue,
  sourceOf,
} from '@/lib/autofill/rules';
import { useAutoFill } from '@/lib/autofill/store';
import {
  useHealthDay,
  useHealthSource,
  useScreenTimeDay,
  useScreenTimeSource,
  useTodayKey,
} from '@/lib/connect/hooks';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import type { LanguageCode } from '@/lib/settings';
import { useModuleEnabled } from '@/lib/modules';

/** What an automatic practice hands its TaskCard (the card's `auto` prop). */
export interface CardAuto {
  text: string;
  /** 0..1 of the goal, or null when nothing was read. */
  progress: number | null;
  /** A ceiling (screen time) already passed. */
  over: boolean;
}

/** A value in the metric's unit, as shown: "7h12", "8.240", "25 min". */
export function formatAutoValue(metric: AutoMetric, value: number, locale: LanguageCode): string {
  if (metric === 'steps') return formatCount(value, locale);
  if (metric === 'sleep') return formatMinutes(value * 60, locale);
  return formatMinutes(value, locale);
}

/**
 * The line an automatic practice shows on the day's list: the value the
 * phone read for `dateKey` against the goal ("⚡ 5.230 de 8.000 passos").
 * Read on the phone, shown on the phone — the same reads the Conectividades
 * screen makes (shared cache), never sent anywhere.
 *
 * `cardAuto(task)` is undefined for a practice that is not automatic (and
 * for everyone outside the Perceva Dev).
 */
export function useAutoCards(dateKey: string): (task: TaskWithSubs) => CardAuto | undefined {
  const { t, locale } = useT();
  const today = useTodayKey();
  const moduleOn = useModuleEnabled('conectividades');
  const { state } = useAutoFill();
  const on = autoFillLiberado() && moduleOn && state.consented;
  const metrics = Object.values(state.rules).map((r) => r.metric);
  const needHealth = on && metrics.some((m) => sourceOf(m) === 'health');
  const needScreen = on && metrics.includes('screen');

  const health = useHealthSource(needHealth);
  const screen = useScreenTimeSource(needScreen);
  const hDay = useHealthDay(dateKey, needHealth && health.canRead);
  const sDay = useScreenTimeDay(dateKey, needScreen && screen.canRead);

  const valueOf = (rule: AutoRule): DayValue | undefined => {
    if (rule.metric === 'screen') return sDay.data ? screenValue(rule.apps, sDay.data) : undefined;
    return hDay.data ? healthValue(rule.metric, hDay.data) : undefined;
  };

  return (task) => {
    const rule = on ? state.rules[task.id] : undefined;
    if (!rule) return undefined;
    const source = t(`autofill.metric.${rule.metric}`);
    const value = valueOf(rule);
    if (value === undefined) {
      return { text: t('autofill.card.waiting', { source }), progress: null, over: false };
    }
    if (value === null) {
      return { text: t(`autofill.card.noData.${rule.metric}`), progress: null, over: false };
    }
    const ceiling = directionOf(rule.metric) === 'atMost';
    const vars = {
      value: formatAutoValue(rule.metric, value, locale),
      target: formatAutoValue(rule.metric, rule.target, locale),
    };
    const key = ceiling && dateKey === today ? 'screenToday' : rule.metric;
    return {
      text: t(`autofill.card.${key}`, vars),
      progress: Math.max(0, Math.min(1, value / rule.target)),
      over: ceiling && value > rule.target,
    };
  };
}
