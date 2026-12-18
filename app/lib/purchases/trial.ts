import { Platform } from 'react-native';

import type { PurchasesPackage } from 'react-native-purchases';

/**
 * The store's free trial on a Premium plan (2026-12-08: 7 days on both
 * plans, one per person, card required). The stores enforce "one per
 * person" themselves; this only READS what the store would apply, so the
 * paywall never promises a trial the purchase won't give.
 *
 *   Android → `product.defaultOption` is the option `purchasePackage` buys
 *             (RevenueCat picks the eligible offer with the longest free
 *             phase, skipping offers tagged `rc-ignore-offer`, like the
 *             Paker discount), and Google only returns offers this person
 *             is eligible for. Its `freePhase` IS the trial.
 *   iOS     → `product.introPrice` at price 0 is the introductory free
 *             trial, but StoreKit lists it to everyone: it only counts when
 *             the eligibility check said ELIGIBLE (`iosEligible`).
 *
 * No offer in the console → null on both, and the paywall looks as before.
 */
export interface PlanTrial {
  /** Trial length in days (a month counts as 30). */
  days: number;
}

const UNIT_DAYS: Readonly<Record<string, number>> = {
  DAY: 1,
  WEEK: 7,
  MONTH: 30,
  YEAR: 365,
};

/** `count` units of `unit`, repeated `cycles` times, in days; null when the
 *  store sent a unit we can't read (never show a made-up number). */
function periodDays(unit: string, count: number, cycles: number | null): number | null {
  const perUnit = UNIT_DAYS[unit];
  if (!perUnit || !(count > 0)) return null;
  const days = perUnit * count * Math.max(1, cycles ?? 1);
  return Number.isFinite(days) && days > 0 ? days : null;
}

export function trialForPackage(
  pkg: PurchasesPackage | null | undefined,
  iosEligible: boolean,
): PlanTrial | null {
  if (!pkg) return null;
  const product = pkg.product;
  if (Platform.OS === 'android') {
    const free = product.defaultOption?.freePhase ?? null;
    if (!free || free.price.amountMicros !== 0) return null;
    const days = periodDays(free.billingPeriod.unit, free.billingPeriod.value, free.billingCycleCount);
    return days ? { days } : null;
  }
  if (Platform.OS === 'ios') {
    const intro = product.introPrice;
    if (!iosEligible || !intro || intro.price !== 0) return null;
    const days = periodDays(intro.periodUnit, intro.periodNumberOfUnits, intro.cycles);
    return days ? { days } : null;
  }
  return null;
}
