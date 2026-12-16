import type { LanguageCode } from '@/lib/settings';

/**
 * Prática medida (docs/lembrete-widget-medida-spec.md §3) — the pure half:
 * units, steps, and how an amount is read and written. No React, no network.
 *
 * A measured practice has a DAILY TARGET in a quantity ("2 L"). The person
 * logs amounts through the day; the server completes the practice when the
 * day's sum reaches the target (log_task_measure). Nothing here pays or
 * completes anything.
 */

/** Units the app translates. Anything else in `task.measure_unit` is the
 *  person's own text, shown as typed. */
export const MEASURE_UNIT_KEYS = [
  'min',
  'h',
  'pages',
  'cups',
  'l',
  'ml',
  'km',
  'steps',
  'times',
  'brl',
] as const;
type MeasureUnitKey = (typeof MEASURE_UNIT_KEYS)[number];

/** Same cap as the column's check constraint. */
export const MEASURE_UNIT_MAX = 12;
/** Same cap as log_task_measure. */
const MEASURE_AMOUNT_MAX = 1_000_000;

export function isMeasureUnitKey(unit: string): unit is MeasureUnitKey {
  return (MEASURE_UNIT_KEYS as readonly string[]).includes(unit);
}

/** The three columns, as the app holds them. All null = a yes/no practice. */
export interface MeasureFields {
  measure_target: number | null;
  measure_unit: string | null;
  measure_step: number | null;
}

/** A practice that IS measured: target and unit are there. */
export type Measured<T extends MeasureFields> = T & {
  measure_target: number;
  measure_unit: string;
};

export function isMeasured<T extends MeasureFields>(task: T): task is Measured<T> {
  return task.measure_target != null && task.measure_unit != null;
}

/**
 * What one tap on the card's "+" adds when the person did not choose a step:
 * 1 in the unit, except where 1 is no step at all (a quarter litre, a glass
 * worth of ml, a thousand steps).
 */
export function defaultMeasureStep(unit: string): number {
  if (unit === 'l') return 0.25;
  if (unit === 'ml') return 250;
  if (unit === 'steps') return 1000;
  return 1;
}

export function measureStepOf(task: Measured<MeasureFields>): number {
  return task.measure_step ?? defaultMeasureStep(task.measure_unit);
}

/** 3 decimals: what the columns hold (numeric(12, 3)). */
export function roundAmount(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** A numeric column (number, or text on some drivers) → a positive amount. */
export function asAmount(v: number | string | null | undefined): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** What the person typed ("1,5" or "1.5") → a positive amount within the
 *  server's bounds, at most 3 decimals; anything else → null. */
export function parseAmount(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(cleaned)) return null;
  const n = roundAmount(Number(cleaned));
  return n > 0 && n <= MEASURE_AMOUNT_MAX ? n : null;
}

/**
 * "1,25" (pt) · "1.25" (en): up to 3 decimals, no trailing zeros. Built by
 * hand — Hermes' Intl differs between builds (see components/connect/format).
 */
export function formatAmount(value: number, locale: LanguageCode): string {
  const s = String(roundAmount(value));
  return locale === 'en' ? s : s.replace('.', ',');
}

type Translator = (key: string) => string;

/** The unit as shown: translated for a known key, as typed otherwise. */
export function measureUnitLabel(unit: string, t: Translator): string {
  return isMeasureUnitKey(unit) ? t(`measure.units.${unit}`) : unit;
}

/** "1,2 / 2 L" */
export function formatMeasureProgress(
  total: number,
  task: Measured<MeasureFields>,
  t: Translator,
  locale: LanguageCode,
): string {
  return `${formatAmount(total, locale)} / ${formatAmount(task.measure_target, locale)} ${measureUnitLabel(task.measure_unit, t)}`;
}

/** "+0,25 L" — the card's quick button and the sheet's chips. */
export function formatMeasureStep(
  amount: number,
  unit: string,
  t: Translator,
  locale: LanguageCode,
): string {
  return `+${formatAmount(amount, locale)} ${measureUnitLabel(unit, t)}`;
}
