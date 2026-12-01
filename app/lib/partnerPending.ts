import { useActivePartnerCampaign, usePartnerCampaignStatus } from '@/lib/api/partners';
import { campaignTiers, tierClaimed } from '@/lib/partnerCampaign';
import { useIsPremium } from '@/lib/premium';

/**
 * Coupons of the live partner campaign the person can still take right now
 * — the same count the Parcerias page of Recompensas shows on its tab (the
 * Premium tier only counts for a subscriber). Menu v2's shortcuts to
 * Recompensas read it: with a coupon waiting, the gold pill on Práticas
 * writes the word "Recompensas" (the partner's printed flyer says "pegar em
 * Recompensas") and opens straight on Parcerias.
 *
 * `count` is null until both queries answered, and when there is no
 * campaign; 0 when every tier within reach is already claimed.
 */
export function usePendingPartnerCoupons(): {
  count: number | null;
  partnerName: string | null;
} {
  const campaign = useActivePartnerCampaign();
  const status = usePartnerCampaignStatus(campaign.data?.id, {
    enabled: campaign.data != null,
  });
  const isPremium = useIsPremium();

  const c = campaign.data;
  const st = status.data;
  if (!c || !st) return { count: null, partnerName: c?.partner_name ?? null };
  const count = campaignTiers(c).filter(
    (tier) => !tierClaimed(st, tier) && (tier === 'free' || st.is_premium || isPremium),
  ).length;
  return { count, partnerName: c.partner_name };
}
