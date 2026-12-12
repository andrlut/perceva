import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';

import type { PurchasesPackage } from 'react-native-purchases';

import type { PlanId } from '@/lib/premium';

import { getCurrentOffering, introEligibleProductIds, purchasesAvailable } from './purchases';
import { trialForPackage, type PlanTrial } from './trial';

export interface OfferingPlans {
  annual: PurchasesPackage | null;
  monthly: PurchasesPackage | null;
}

/**
 * The live "default" offering mapped to the app's PlanId model. Uses RC's
 * standard package slots ($rc_annual / $rc_monthly → .annual / .monthly).
 * Disabled entirely when purchases are unavailable, so the paywall falls
 * back to the hardcoded i18n prices without firing a doomed query.
 */
export function useOffering() {
  return useQuery<OfferingPlans>({
    queryKey: ['rc', 'offering'],
    enabled: purchasesAvailable(),
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const offering = await getCurrentOffering();
      return {
        annual: offering?.annual ?? null,
        monthly: offering?.monthly ?? null,
      };
    },
  });
}

export function packageForPlan(
  plans: OfferingPlans | undefined,
  plan: PlanId,
): PurchasesPackage | null {
  if (!plans) return null;
  return plan === 'annual' ? plans.annual : plans.monthly;
}

/**
 * The free trial each plan's purchase would start, or null (see trial.ts).
 * On iOS that needs Apple's eligibility answer, asked in a sibling query
 * AFTER the offering: the paywall renders with prices first and the trial
 * shows up once the answer is in. Only products that carry a free
 * introductory offer are asked about, so nothing extra is called until the
 * App Store has one; Android needs no call (Google already filtered).
 */
export function usePlanTrials(plans: OfferingPlans | undefined): Record<PlanId, PlanTrial | null> {
  const withTrial = (pkg: PurchasesPackage | null | undefined): pkg is PurchasesPackage =>
    trialForPackage(pkg, true) != null;
  const askIds =
    Platform.OS === 'ios'
      ? [plans?.annual, plans?.monthly]
          .filter(withTrial)
          .map((pkg) => pkg.product.identifier)
          .sort()
      : [];
  const eligibility = useQuery<string[]>({
    queryKey: ['rc', 'introEligibility', askIds],
    enabled: purchasesAvailable() && askIds.length > 0,
    staleTime: 10 * 60 * 1000,
    queryFn: () => introEligibleProductIds(askIds),
  });
  const eligible = eligibility.data ?? [];
  const trial = (pkg: PurchasesPackage | null | undefined) =>
    pkg ? trialForPackage(pkg, eligible.includes(pkg.product.identifier)) : null;
  return { annual: trial(plans?.annual), monthly: trial(plans?.monthly) };
}
