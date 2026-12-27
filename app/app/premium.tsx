import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenBackground } from '@/components/ScreenBackground';
import { track } from '@/lib/analytics';
import { aiKeys } from '@/lib/api/ai';
import { characterKeys } from '@/lib/api/character';
import { partnerKeys } from '@/lib/api/partners';
import { useT } from '@/lib/i18n';
import {
  normalizePremiumSource,
  PREMIUM_PLANS,
  PURCHASES_ENABLED,
  useIsPremium,
  type PlanId,
} from '@/lib/premium';
import {
  hasEverHadPremium,
  lookupStoreCode,
  offerPriceForPackage,
  packageForPlan,
  presentOfferCodeSheet,
  purchasePremium,
  purchasePremiumWithOffer,
  purchasesAvailable,
  restorePremium,
  useOffering,
  usePlanTrials,
  type PlanTrial,
} from '@/lib/purchases';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';

/**
 * Effective sell switch: the P2 kill switch AND this binary actually being
 * able to sell (native module + platform API key). Expo Go, pre-1.3.0
 * binaries and iOS-before-Apple-products all fall back to "Em breve".
 */
const CAN_SELL = PURCHASES_ENABLED && purchasesAvailable();

/**
 * Perceva Premium paywall — the P1 conversion surface. Reachable from the
 * limit modal (P1.1), the ≥80% badge (P1.1), locked instrument teasers,
 * Settings and (later) Learn cards, via `?source=…`.
 *
 * P1 has no payment gateway: while `PURCHASES_ENABLED` is false the CTA is a
 * disabled "Em breve" button and "Restaurar compras" is hidden — the funnel
 * is fully navigable in preview so the flow can be validated visually before
 * RevenueCat lands (P2). If the user is already premium the screen flips to a
 * "you're Premium" thank-you with no pitch — subscribers never see a sell.
 */
export default function PremiumScreen() {
  const router = useRouter();
  const { t } = useT();
  const isPremium = useIsPremium();
  const params = useLocalSearchParams<{ source?: string; code?: string }>();
  // A partner surface (Recompensas › Parcerias, the 17% invite) opens the
  // paywall with its code typed in the field; only a code the table knows.
  const presetCode = params.code ? (lookupStoreCode(params.code)?.code ?? null) : null;
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('annual');
  const [busy, setBusy] = useState<'purchase' | 'restore' | 'code' | null>(null);
  // A store code accepted by the field below (Android only — on iOS the
  // field opens Apple's sheet and the app never holds the code).
  const [applied, setApplied] = useState<AppliedCode | null>(null);
  const offering = useOffering();
  const storeTrials = usePlanTrials(offering.data);
  // The store's free trial (2026-12-08), per plan. Shown only where this
  // binary sells, and never on a plan bought through a store code: the Paker
  // offer is bought as its own option, which carries no trial.
  const trialFor = (plan: PlanId): PlanTrial | null =>
    CAN_SELL && applied?.plan !== plan ? storeTrials[plan] : null;
  const trials: Record<PlanId, PlanTrial | null> = {
    annual: trialFor('annual'),
    monthly: trialFor('monthly'),
  };
  const selectedTrial = trials[selectedPlan];
  const selectedPrice = packageForPlan(offering.data, selectedPlan)?.product.priceString ?? null;
  const queryClient = useQueryClient();
  // The code field sits near the bottom: reserve the keyboard's height in
  // the scroll content and bring the field up when it takes focus. The
  // SafeAreaView includes the bottom edge, so useKeyboardHeight is the
  // right ruler (see lib/use-keyboard-height).
  const keyboard = useKeyboardHeight();
  const scrollRef = useRef<ScrollView>(null);
  const scrollToCodeField = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
  };

  // Origin of the visit — the paywall's own funnel entry.
  useEffect(() => {
    const source = normalizePremiumSource(params.source);
    if (source) track('premium_opened', { source });
  }, [params.source]);

  // The store confirmed the purchase but our DB flag flips asynchronously
  // (RevenueCat webhook → subscription_tier). Poll the character query for
  // up to ~15s so the screen transitions to the thank-you state on its own;
  // if the webhook is slower than that, the flag still lands on the next
  // refetch — nothing is lost.
  const syncTierAfterPurchase = async () => {
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      await queryClient.invalidateQueries({ queryKey: characterKeys.me() });
      const data = queryClient.getQueryData<{
        profile: { subscription_tier: string };
      }>(characterKeys.me());
      if (data?.profile.subscription_tier === 'premium') break;
    }
    // The partner coupons read Premium from the campaign status: refresh it
    // so the 17% opens right after the purchase, not on the next visit.
    await queryClient.invalidateQueries({ queryKey: partnerKeys.statuses() });
    // The AI access was cached as a free account's (`enabled: false`, fresh
    // for 5 min): without this, Sua IA and the Módulos card keep saying the
    // AI is not there right after the person paid for it.
    await queryClient.invalidateQueries({ queryKey: aiKeys.access() });
  };

  const handlePurchase = async () => {
    if (busy) return;
    const pkg = packageForPlan(offering.data, selectedPlan);
    if (!pkg) {
      showInfo(t('premium.purchase.failTitle'), t('premium.purchase.noOffering'));
      return;
    }
    setBusy('purchase');
    try {
      const viaOffer = applied != null && applied.plan === selectedPlan;
      const outcome = viaOffer
        ? await purchasePremiumWithOffer(pkg, applied.offerId)
        : await purchasePremium(pkg);
      if (outcome === 'offer_unavailable') {
        // The store stopped offering it between apply and buy (eligibility
        // is Google's call). Drop the code rather than charge full price
        // under a "discount applied" label.
        setApplied(null);
        showInfo(t('premium.code.unavailableTitle'), t('premium.code.unavailable'));
      } else if (outcome === 'premium') {
        if (viaOffer) track('premium_code_purchased', { code: applied.code, plan: applied.plan });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        await syncTierAfterPurchase();
      } else if (outcome === 'pending') {
        showInfo(t('premium.purchase.pendingTitle'), t('premium.purchase.pendingBody'));
      }
      // 'cancelled' → silent; the user changed their mind, no dialog needed.
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('common.unknownError');
      showInfo(t('premium.purchase.failTitle'), msg);
    } finally {
      setBusy(null);
    }
  };

  /** Android: check the code and price the offer; iOS: Apple's sheet. */
  const handleCode = async (raw: string): Promise<string | null> => {
    if (Platform.OS === 'ios') {
      if (busy) return null;
      setBusy('code');
      try {
        await presentOfferCodeSheet();
        // Apple applies the code itself; if it did, the webhook flips the
        // flag and the screen turns into the thank-you state.
        await syncTierAfterPurchase();
      } catch (e) {
        const msg = e instanceof Error ? e.message : t('common.unknownError');
        showInfo(t('premium.purchase.failTitle'), msg);
      } finally {
        setBusy(null);
      }
      return null;
    }
    const found = lookupStoreCode(raw);
    if (!found) {
      track('premium_code_rejected', { reason: 'unknown' });
      return t('premium.code.invalid');
    }
    // First-time subscribers only, like Apple's offer codes. Google leaves
    // developer-determined offers wide open, so the app checks the store
    // account's history (any earlier Premium, active or expired).
    try {
      if (await hasEverHadPremium()) {
        track('premium_code_rejected', { reason: 'already_subscribed', code: found.code });
        return t('premium.code.alreadySubscribed');
      }
    } catch {
      // Store unreachable: fall through — the purchase itself will fail
      // loudly if the store is really down.
    }
    const pkg = packageForPlan(offering.data, found.entry.plan);
    const price = pkg ? offerPriceForPackage(pkg, found.entry.googleOfferId) : null;
    if (!pkg || !price) {
      track('premium_code_rejected', { reason: 'unavailable', code: found.code });
      return t('premium.code.unavailable');
    }
    track('premium_code_applied', { code: found.code, plan: found.entry.plan });
    setApplied({ code: found.code, plan: found.entry.plan, offerId: found.entry.googleOfferId, price });
    setSelectedPlan(found.entry.plan);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    return null;
  };

  // The code a partner surface sent (`?code=`): on Android it is applied on
  // arrival, once the store's packages are in (the offer is priced from
  // them), so the plan card already shows the discounted price — a typed but
  // unapplied code would let "Assinar" charge full price. On iOS Apple's
  // sheet takes it; the field shows the code to type there.
  const autoApplied = useRef(false);
  const [presetError, setPresetError] = useState<string | null>(null);
  // the latest handleCode (it closes over the offering), without re-running
  const handleCodeRef = useRef(handleCode);
  useEffect(() => {
    handleCodeRef.current = handleCode;
  });
  useEffect(() => {
    if (Platform.OS === 'ios' || !CAN_SELL || isPremium || !presetCode) return;
    if (autoApplied.current || !offering.data) return;
    autoApplied.current = true;
    void handleCodeRef.current(presetCode).then(setPresetError);
  }, [presetCode, offering.data, isPremium]);

  const handleRestore = async () => {
    if (busy) return;
    setBusy('restore');
    try {
      const restored = await restorePremium();
      if (restored) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        await syncTierAfterPurchase();
        showInfo(t('premium.purchase.restoreOkTitle'), t('premium.purchase.restoreOkBody'));
      } else {
        showInfo(t('premium.purchase.restoreNoneTitle'), t('premium.purchase.restoreNoneBody'));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('common.unknownError');
      showInfo(t('premium.purchase.failTitle'), msg);
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenBackground>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Ionicons name="close" size={24} color={tokens.text.hi} />
          </Pressable>
          <Text style={styles.topTitle}>{t('premium.screenTitle')}</Text>
          <View style={{ width: 44 }} />
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.content,
            keyboard > 0 && { paddingBottom: keyboard + tokens.space[6] },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Hero />
          {isPremium ? (
            <ActiveState />
          ) : (
            <>
              <Benefits />
              <Comparison />
              <PlanPicker
                selected={selectedPlan}
                onSelect={setSelectedPlan}
                livePackages={{
                  annual: offering.data?.annual ?? null,
                  monthly: offering.data?.monthly ?? null,
                }}
                applied={applied}
                trials={trials}
              />
              {CAN_SELL && (
                <CodeField
                  initialCode={presetCode}
                  initialError={presetError}
                  applied={applied}
                  onSubmit={handleCode}
                  onRemove={() => setApplied(null)}
                  onFocus={scrollToCodeField}
                  busy={busy === 'code'}
                />
              )}
              <View style={styles.ctaBlock}>
                <Cta onPress={handlePurchase} busy={busy === 'purchase'} trial={selectedTrial} />
                {selectedTrial && selectedPrice ? (
                  <TrialTerms trial={selectedTrial} plan={selectedPlan} price={selectedPrice} />
                ) : CAN_SELL ? (
                  // No trial terms under the button: the renewal still has
                  // to be said there (App Review 3.1.2).
                  <Text style={styles.trialTerms}>{t('premium.autoRenew')}</Text>
                ) : null}
              </View>
              <Footer onRestore={handleRestore} restoring={busy === 'restore'} />
            </>
          )}
        </ScrollView>
      </ScreenBackground>
    </SafeAreaView>
  );
}

/* ─────────────────────────── Hero ─────────────────────────── */

function Hero() {
  const { t } = useT();
  return (
    <View style={styles.hero}>
      <LinearGradient
        colors={[tokens.brand.violet2, tokens.brand.violet, tokens.brand.violetDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroIcon}
      >
        <Ionicons name="sparkles" size={30} color={tokens.text.hi} />
      </LinearGradient>
      <Text style={styles.heroTitle}>{t('premium.hero.title')}</Text>
      <Text style={styles.heroSubtitle}>{t('premium.hero.subtitle')}</Text>
    </View>
  );
}

/* ───────────────────────── Benefits ───────────────────────── */

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; titleKey: string; descKey: string }[] = [
  { icon: 'cube-outline', titleKey: 'premium.benefit.instrumentsTitle', descKey: 'premium.benefit.instrumentsDesc' },
  { icon: 'infinite-outline', titleKey: 'premium.benefit.unlimitedTitle', descKey: 'premium.benefit.unlimitedDesc' },
  { icon: 'book-outline', titleKey: 'premium.benefit.learnTitle', descKey: 'premium.benefit.learnDesc' },
  { icon: 'heart-outline', titleKey: 'premium.benefit.supportTitle', descKey: 'premium.benefit.supportDesc' },
];

function Benefits() {
  const { t } = useT();
  return (
    <View style={styles.benefits}>
      {BENEFITS.map((b) => (
        <View key={b.titleKey} style={styles.benefitRow}>
          <View style={styles.benefitIcon}>
            <Ionicons name={b.icon} size={20} color={tokens.brand.violet2} />
          </View>
          <View style={styles.benefitText}>
            <Text style={styles.benefitTitle}>{t(b.titleKey)}</Text>
            <Text style={styles.benefitDesc}>{t(b.descKey)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/* ──────────────────────── Comparison ──────────────────────── */

function Comparison() {
  const { t } = useT();
  const unlimited = t('premium.compare.unlimited');
  const rows: { label: string; free: string; premium: string }[] = [
    { label: t('premium.compare.tasksLabel'), free: t('premium.compare.tasksFree'), premium: unlimited },
    { label: t('premium.compare.rewardsLabel'), free: t('premium.compare.rewardsFree'), premium: unlimited },
    { label: t('premium.compare.skillsLabel'), free: t('premium.compare.skillsFree'), premium: unlimited },
    { label: t('premium.compare.questsLabel'), free: t('premium.compare.questsFree'), premium: unlimited },
    { label: t('premium.compare.instrumentsLabel'), free: t('premium.compare.instrumentsFree'), premium: t('premium.compare.instrumentsPremium') },
    { label: t('premium.compare.articlesLabel'), free: t('premium.compare.articlesFree'), premium: t('premium.compare.articlesPremium') },
  ];

  return (
    <View style={styles.compareCard}>
      <View style={styles.compareHeadRow}>
        <Text style={[styles.compareCell, styles.compareLabelCell, styles.compareHeadText]}>
          {t('premium.compare.title')}
        </Text>
        <Text style={[styles.compareCell, styles.compareHeadText, styles.compareValueCell]}>
          {t('premium.compare.freeHeader')}
        </Text>
        <Text style={[styles.compareCell, styles.compareHeadText, styles.compareValueCell, styles.comparePremiumHead]}>
          {t('premium.compare.premiumHeader')}
        </Text>
      </View>
      {rows.map((r, i) => (
        <View
          key={r.label}
          style={[styles.compareRow, i < rows.length - 1 && styles.compareRowBorder]}
        >
          <Text style={[styles.compareCell, styles.compareLabelCell, styles.compareLabelText]}>
            {r.label}
          </Text>
          <Text style={[styles.compareCell, styles.compareValueCell, styles.compareFreeText]}>
            {r.free}
          </Text>
          <Text style={[styles.compareCell, styles.compareValueCell, styles.comparePremiumText]}>
            {r.premium}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ─────────────────────── Plan picker ──────────────────────── */

/** Formata um valor na moeda da loja; cai pra "CUR 9.99" se Intl faltar. */
function formatStorePrice(value: number, currencyCode: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode,
    }).format(value);
  } catch {
    return `${currencyCode} ${value.toFixed(2)}`;
  }
}

function PlanPicker({
  selected,
  onSelect,
  livePackages,
  applied,
  trials,
}: {
  selected: PlanId;
  onSelect: (id: PlanId) => void;
  /** A store code the field accepted: its plan shows the offer price. */
  applied: AppliedCode | null;
  /** The store's free trial per plan (null = none, or not for this person). */
  trials: Record<PlanId, PlanTrial | null>;
  /** Live offering packages; null → i18n fallback. The store is the source
   *  of truth once purchases are live — hardcoded strings drift the moment
   *  a price changes in the console, so badge ("N meses grátis") and the
   *  per-month equivalence are COMPUTED from these when both exist. */
  livePackages: Record<PlanId, import('react-native-purchases').PurchasesPackage | null>;
}) {
  const { t } = useT();
  const annualNum = livePackages.annual?.product.price ?? null;
  const monthlyNum = livePackages.monthly?.product.price ?? null;
  const currency = livePackages.annual?.product.currencyCode ?? null;
  const monthsFree =
    annualNum != null && monthlyNum != null && monthlyNum > 0
      ? Math.min(11, Math.max(0, Math.round(12 - annualNum / monthlyNum)))
      : null;
  const savePct =
    annualNum != null && monthlyNum != null && monthlyNum > 0
      ? Math.round((1 - annualNum / (monthlyNum * 12)) * 100)
      : null;
  const badge = trials.annual
    ? // The card already says "Teste grátis de N dias": "N meses grátis"
      // beside it would read as a second free period. Same store prices,
      // told as a saving; no prices → no badge.
      savePct != null && savePct > 0
      ? t('premium.plan.annualBadgeSave', { pct: savePct })
      : null
    : monthsFree != null
      ? monthsFree > 0
        ? t('premium.plan.annualBadgeLive', { months: monthsFree })
        : null // anual não economiza nada → selo some em vez de mentir
      : t('premium.plan.annualBadge');
  const equiv =
    annualNum != null && currency
      ? t('premium.plan.annualEquivLive', {
          price: formatStorePrice(annualNum / 12, currency),
        })
      : t('premium.plan.annualEquiv');
  return (
    <View style={styles.plans}>
      <Text style={styles.planPickerLabel}>{t('premium.plan.selectLabel')}</Text>
      {PREMIUM_PLANS.map((plan) => {
        const active = plan.id === selected;
        const name = t(`premium.plan.${plan.id}Name`);
        const live = livePackages[plan.id]?.product.priceString ?? null;
        const price = live
          ? t(`premium.plan.${plan.id}PriceLive`, { price: live })
          : t(`premium.plan.${plan.id}Price`);
        const offer = applied?.plan === plan.id ? applied : null;
        const trial = trials[plan.id];
        return (
          <Pressable
            key={plan.id}
            onPress={() => onSelect(plan.id)}
            style={[styles.planCard, active && styles.planCardActive]}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
          >
            <View style={styles.planRadio}>
              <View style={[styles.planRadioOuter, active && styles.planRadioOuterActive]}>
                {active && <View style={styles.planRadioDot} />}
              </View>
            </View>
            <View style={styles.planBody}>
              <View style={styles.planNameRow}>
                <Text style={styles.planName}>{name}</Text>
                {plan.highlighted && badge != null && (
                  <View style={styles.planBadge}>
                    <Text style={styles.planBadgeText}>{badge}</Text>
                  </View>
                )}
              </View>
              {offer ? (
                <>
                  <Text style={styles.planPrice}>
                    {t('premium.code.offerPrice', { price: offer.price })}
                  </Text>
                  <Text style={styles.planEquiv}>
                    {t('premium.code.offerThen', { price: live ?? '', code: offer.code })}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.planPrice}>{price}</Text>
                  {plan.id === 'annual' && (
                    <Text style={styles.planEquiv}>{equiv}</Text>
                  )}
                </>
              )}
              {trial && (
                <Text style={styles.planTrial}>
                  {t('premium.trial.card', { days: trial.days })}
                </Text>
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ─────────────────────── Store code ───────────────────────── */

interface AppliedCode {
  code: string;
  plan: PlanId;
  offerId: string;
  /** The offer's first-phase price as the store formats it. */
  price: string;
}

/**
 * "Tenho um código de desconto" (2026-11-18). Partners hand out store
 * codes (PAKERANUAL); the two stores redeem them differently, so:
 *
 *   iOS     → the link opens Apple's redemption sheet straight away; the
 *             app never sees the code.
 *   Android → the link reveals a field; the app checks the code
 *             (lib/purchases/storeCodes) and the plan card shows the
 *             offer price until the purchase. Google Play has no code
 *             field of its own for discounts.
 */
function CodeField({
  initialCode,
  initialError,
  applied,
  onSubmit,
  onRemove,
  onFocus,
  busy,
}: {
  /** A code to start with (the partner's): the field opens with it typed
   *  in (Android), or shows it to type in Apple's sheet (iOS). */
  initialCode?: string | null;
  /** Why the screen's own attempt to apply `initialCode` failed. */
  initialError?: string | null;
  applied: AppliedCode | null;
  /** Resolves with an error line to show, or null when accepted / handled. */
  onSubmit: (raw: string) => Promise<string | null>;
  onRemove: () => void;
  /** The field took focus: the screen scrolls it above the keyboard. */
  onFocus: () => void;
  busy: boolean;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(initialCode != null);
  const [value, setValue] = useState(initialCode ?? '');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);
  const ios = Platform.OS === 'ios';

  const submit = async () => {
    if (busy) return;
    const err = await onSubmit(value);
    setError(err);
    if (!err) setValue('');
  };

  if (applied) {
    return (
      <View style={styles.codeApplied}>
        <Ionicons name="pricetag" size={14} color={tokens.semantic.xp2} />
        <Text style={styles.codeAppliedText} numberOfLines={2}>
          {t('premium.code.applied', { code: applied.code })}
        </Text>
        <Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button">
          <Text style={styles.codeRemove}>{t('premium.code.remove')}</Text>
        </Pressable>
      </View>
    );
  }

  if (!open || ios) {
    return (
      <Pressable
        onPress={() => {
          if (ios) {
            void submit();
          } else {
            setOpen(true);
            onFocus();
          }
        }}
        disabled={busy}
        hitSlop={8}
        style={({ pressed }) => [styles.codeLink, (pressed || busy) && { opacity: 0.6 }]}
        accessibilityRole="button"
      >
        <Ionicons name="pricetag-outline" size={14} color={tokens.brand.violet2} />
        <Text style={styles.codeLinkText}>
          {ios && initialCode ? t('premium.code.linkWithCode', { code: initialCode }) : t('premium.code.link')}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.codeBox}>
      <View style={styles.codeRow}>
        <TextInput
          value={value}
          onChangeText={(v) => {
            setValue(v);
            if (error) setError(null);
          }}
          onSubmitEditing={submit}
          onFocus={onFocus}
          placeholder={t('premium.code.placeholder')}
          placeholderTextColor={tokens.text.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          // the person opened it: type now; a preset code needs no keyboard
          autoFocus={initialCode == null}
          returnKeyType="done"
          editable={!busy}
          style={styles.codeInput}
          accessibilityLabel={t('premium.code.placeholder')}
        />
        <Pressable
          onPress={submit}
          disabled={busy || value.trim().length === 0}
          style={({ pressed }) => [
            styles.codeApply,
            (pressed || busy || value.trim().length === 0) && { opacity: 0.6 },
          ]}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color={tokens.text.hi} size="small" />
          ) : (
            <Text style={styles.codeApplyText}>{t('premium.code.apply')}</Text>
          )}
        </Pressable>
      </View>
      {error && <Text style={styles.codeError}>{error}</Text>}
    </View>
  );
}

/* ─────────────────────────── CTA ──────────────────────────── */

function Cta({
  onPress,
  busy,
  trial,
}: {
  onPress: () => void;
  busy: boolean;
  /** The selected plan's free trial: the button starts it. */
  trial: PlanTrial | null;
}) {
  const { t } = useT();
  // "Em breve" whenever this binary can't sell (kill switch off, Expo Go,
  // old binary, or platform without an API key yet) — the funnel stays
  // navigable without a dead purchase path.
  if (!CAN_SELL) {
    return (
      <View style={[styles.cta, styles.ctaDisabled]} accessibilityRole="button">
        <Ionicons name="time-outline" size={18} color={tokens.text.mid} />
        <Text style={styles.ctaDisabledText}>{t('premium.cta.soon')}</Text>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
    >
      <LinearGradient
        colors={tokens.gradient.completeBtn}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {busy ? (
        <ActivityIndicator color={tokens.text.hi} />
      ) : (
        <Text style={styles.ctaText}>
          {trial ? t('premium.trial.cta', { days: trial.days }) : t('premium.cta.subscribe')}
        </Text>
      )}
    </Pressable>
  );
}

/**
 * The trial's terms, right under the button that starts it (App Review
 * 3.1.2: what is free, for how long, what is charged after, how to avoid
 * it). The price is the store's, for the plan the trial turns into. Without
 * a trial (or its price) the same spot says the plan renews by itself
 * (`premium.autoRenew`), so the button never goes without one of the two.
 */
function TrialTerms({
  trial,
  plan,
  price,
}: {
  trial: PlanTrial;
  plan: PlanId;
  price: string | null;
}) {
  const { t } = useT();
  if (!price) return null;
  return (
    <Text style={styles.trialTerms}>
      {t(`premium.trial.terms.${plan}`, { days: trial.days, price })}
    </Text>
  );
}

/* ────────────────────────── Footer ────────────────────────── */

function Footer({
  onRestore,
  restoring,
}: {
  onRestore: () => void;
  restoring: boolean;
}) {
  const { t } = useT();
  return (
    <View style={styles.footer}>
      <Text style={styles.footerCancel}>{t('premium.footer.cancel')}</Text>
      {/* Functional legal links — App Review guideline 3.1.2 requires
          working ToS/privacy links on subscription paywalls. */}
      <View style={styles.footerLinks}>
        <Pressable
          onPress={() => Linking.openURL('https://perceva.app/terms')}
          hitSlop={8}
        >
          <Text style={styles.footerLink}>{t('premium.footer.terms')}</Text>
        </Pressable>
        <Text style={styles.footerSep}>{t('premium.footer.separator')}</Text>
        <Pressable
          onPress={() => Linking.openURL('https://perceva.app/privacy')}
          hitSlop={8}
        >
          <Text style={styles.footerLink}>{t('premium.footer.privacy')}</Text>
        </Pressable>
      </View>
      {/* "Restaurar compras" only where this binary can actually sell. */}
      {CAN_SELL && (
        <Pressable onPress={onRestore} disabled={restoring} hitSlop={8}>
          <Text style={[styles.footerRestore, restoring && { opacity: 0.5 }]}>
            {t('premium.footer.restore')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/* ───────────────────── Premium-active state ───────────────── */

function ActiveState() {
  const { t } = useT();
  return (
    <View style={styles.activeWrap}>
      <View style={styles.activeBadge}>
        <Ionicons name="checkmark-circle" size={22} color={tokens.semantic.xp} />
        <Text style={styles.activeTitle}>{t('premium.active.title')}</Text>
      </View>
      <Text style={styles.activeDesc}>{t('premium.active.desc')}</Text>
      <Text style={styles.activeBenefitsTitle}>{t('premium.active.benefitsTitle')}</Text>
      <View style={styles.benefits}>
        {BENEFITS.map((b) => (
          <View key={b.titleKey} style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <Ionicons name={b.icon} size={20} color={tokens.brand.violet2} />
            </View>
            <Text style={[styles.benefitTitle, { flex: 1 }]}>{t(b.titleKey)}</Text>
            <Ionicons name="checkmark" size={18} color={tokens.semantic.xp} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[3],
    gap: tokens.space[3],
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    ...tokens.type.h3,
    color: tokens.text.hi,
    textAlign: 'center',
    marginRight: 44,
  },
  content: {
    paddingHorizontal: tokens.space[5],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[8],
    gap: tokens.space[5],
  },

  hero: {
    alignItems: 'center',
    gap: tokens.space[2],
    paddingVertical: tokens.space[3],
  },
  heroIcon: {
    width: 68,
    height: 68,
    borderRadius: tokens.radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: tokens.space[2],
    ...tokens.shadow.violetGlow,
  },
  heroTitle: {
    ...tokens.type.h1,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  heroSubtitle: {
    ...tokens.type.bodyLg,
    color: tokens.text.mid,
    textAlign: 'center',
    fontStyle: 'italic',
  },

  benefits: { gap: tokens.space[3] },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(155, 130, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(155, 130, 255, 0.24)',
  },
  benefitText: { flex: 1, gap: 2 },
  benefitTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    color: tokens.text.hi,
  },
  benefitDesc: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.mid,
  },

  compareCard: {
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
    overflow: 'hidden',
  },
  compareHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[3],
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[3],
  },
  compareRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: tokens.border.divider,
  },
  compareCell: { fontSize: 12 },
  compareLabelCell: { flex: 1.4 },
  compareValueCell: { flex: 1, textAlign: 'center' },
  compareHeadText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: tokens.text.dim,
  },
  comparePremiumHead: { color: tokens.brand.violet2 },
  compareLabelText: {
    fontFamily: 'Manrope_700Bold',
    color: tokens.text.base,
  },
  compareFreeText: {
    fontFamily: 'Manrope_500Medium',
    color: tokens.text.mid,
  },
  comparePremiumText: {
    fontFamily: 'Manrope_700Bold',
    color: tokens.text.hi,
  },

  plans: { gap: tokens.space[3] },
  planPickerLabel: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    padding: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
  },
  planCardActive: {
    borderColor: tokens.brand.violet2,
    backgroundColor: 'rgba(155, 130, 255, 0.06)',
  },
  planRadio: { width: 22, alignItems: 'center' },
  planRadioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: tokens.text.dim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planRadioOuterActive: { borderColor: tokens.brand.violet2 },
  planRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: tokens.brand.violet2,
  },
  planBody: { flex: 1, gap: 2 },
  planNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  planName: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.text.hi,
  },
  planBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: tokens.radius.pill,
    backgroundColor: 'rgba(61, 214, 140, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(61, 214, 140, 0.4)',
  },
  planBadgeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    letterSpacing: 0.3,
    color: tokens.semantic.xp2,
  },
  planPrice: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    color: tokens.text.base,
  },
  planEquiv: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    color: tokens.text.mid,
  },
  planTrial: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.semantic.xp2,
  },

  codeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: tokens.space[1],
  },
  codeLinkText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.brand.violet2,
  },
  codeBox: { gap: tokens.space[2] },
  codeRow: { flexDirection: 'row', gap: tokens.space[2] },
  codeInput: {
    flex: 1,
    height: 46,
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    letterSpacing: 1,
    color: tokens.text.hi,
  },
  codeApply: {
    minWidth: 92,
    height: 46,
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.brand.violet,
  },
  codeApplyText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    color: tokens.text.hi,
  },
  codeError: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    lineHeight: 16,
    color: tokens.semantic.danger,
  },
  codeApplied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(61, 214, 140, 0.4)',
    backgroundColor: 'rgba(61, 214, 140, 0.10)',
  },
  codeAppliedText: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 16,
    color: tokens.semantic.xp2,
  },
  codeRemove: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.text.mid,
  },

  ctaBlock: { gap: tokens.space[2] },
  trialTerms: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  cta: {
    height: 54,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: tokens.space[2],
    overflow: 'hidden',
  },
  ctaText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    color: tokens.text.hi,
    letterSpacing: 0.3,
  },
  ctaDisabled: {
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.strong,
  },
  ctaDisabledText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.text.mid,
    letterSpacing: 0.3,
  },

  footer: { alignItems: 'center', gap: tokens.space[2], paddingTop: tokens.space[1] },
  footerCancel: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    color: tokens.text.mid,
  },
  footerLinks: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  footerLink: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    color: tokens.text.dim,
  },
  footerSep: { color: tokens.text.faint, fontSize: 12 },
  footerRestore: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.brand.violet2,
    marginTop: tokens.space[1],
  },

  activeWrap: { gap: tokens.space[4], alignItems: 'stretch' },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[2],
  },
  activeTitle: {
    ...tokens.type.h2,
    color: tokens.text.hi,
  },
  activeDesc: {
    ...tokens.type.body,
    color: tokens.text.mid,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  activeBenefitsTitle: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: tokens.space[2],
  },
});
