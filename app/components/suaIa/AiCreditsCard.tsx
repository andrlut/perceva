import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProgressBar } from '@/components/ProgressBar';
import { monthLeft, type AiAccess } from '@/lib/api/ai';
import { useT } from '@/lib/i18n';
import type { LanguageCode } from '@/lib/settings';
import { bcp47, noonOfDateKey } from '@/lib/time';
import { tokens } from '@/theme';

/**
 * What the account's AI looks like from the app:
 *
 *   loading  the access (or the plan) is still on its way
 *   on       the server has the AI for this account (ai_access.enabled)
 *   free     no AI and no Premium: the AI is a Premium benefit
 *   down     Premium, and the server says no: the kill-switch (or the AI not
 *            opened to Premium yet). `enabled: false` alone cannot tell this
 *            from `free`, so the plan decides.
 */
export type AiStatus = 'loading' | 'on' | 'free' | 'down';

/**
 * The month's credits apart from the bought ones. `monthLeft().left` is
 * everything the person can spend (month + packs), which is right for "can I
 * send?" and wrong for a bar drawn against the month's grant: with a pack it
 * would read "52 de 40".
 */
export function readAiCredits(
  access: AiAccess | undefined,
): { left: number; month: number; paid: number } | null {
  const all = monthLeft(access);
  if (!all) return null;
  const paid = Math.max(access?.credits_paid ?? 0, 0);
  const left =
    access?.credits_month_left != null
      ? Math.max(access.credits_month_left, 0)
      : Math.max(all.left - paid, 0);
  return { left, month: all.total, paid };
}

/** "1º de janeiro" / "January 1" for the server's YYYY-MM-DD, or null. */
function renewDay(renewsOn: string | undefined, locale: LanguageCode): string | null {
  if (!renewsOn || !/^\d{4}-\d{2}-\d{2}$/.test(renewsOn)) return null;
  const text = noonOfDateKey(renewsOn).toLocaleDateString(bcp47(locale), {
    day: 'numeric',
    month: 'long',
  });
  // pt-BR writes the first of the month as an ordinal.
  return locale === 'pt' ? text.replace(/^1 de /, '1º de ') : text;
}

/**
 * The credits card on top of Sua IA (app/sua-ia.tsx). One chassis, four
 * faces: the balance in violet (how many of the month's credits are left, a
 * bar, the renewal day and, apart, any bought credits), a skeleton while the
 * access loads (never a "0 de 40" that flips a moment later), and two
 * neutral ones: the Premium invitation for a free account and "indisponível
 * agora" when the server has the AI off.
 */
export function AiCreditsCard({
  status,
  access,
  onPremium,
  onBuy,
}: {
  status: AiStatus;
  access: AiAccess | undefined;
  /** The gold button of the free face. */
  onPremium: () => void;
  /** The credit packs' door — passed only while the sale is open and this
   *  binary can buy (app/ai-credits.tsx). */
  onBuy?: () => void;
}) {
  const { t, locale } = useT();

  const buyLink = onBuy ? (
    <Pressable
      onPress={onBuy}
      hitSlop={8}
      style={({ pressed }) => [styles.buyLink, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    >
      <Text style={styles.buyLinkText}>{t('suaIa.credits.buy')}</Text>
      <Ionicons name="chevron-forward" size={14} color={tokens.brand.violet2} />
    </Pressable>
  ) : null;

  if (status === 'free') {
    return (
      <View style={[styles.card, styles.neutral]}>
        <Text style={styles.value}>{t(onBuy ? 'suaIa.free.bodyPacks' : 'suaIa.free.body')}</Text>
        <Pressable
          onPress={onPremium}
          style={({ pressed }) => [styles.goldBtn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={t('suaIa.free.cta')}
        >
          <Text style={styles.goldBtnText}>{t('suaIa.free.cta')}</Text>
        </Pressable>
        {buyLink}
      </View>
    );
  }

  // Bought credits only (a free account that bought, or one that left
  // Premium): no month, no bar, no renewal — the balance and that it lasts.
  if (status === 'on' && access?.plan === 'credits') {
    const left = Math.max(access.credits_left ?? 0, 0);
    return (
      <LinearGradient
        colors={tokens.gradient.heroCard}
        locations={tokens.gradient.heroCardLocations}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.card, styles.violet]}
        accessible
      >
        <Text style={styles.value}>{t('suaIa.credits.packsValue', { count: left })}</Text>
        <Text style={styles.sub}>{t('suaIa.credits.packsSub')}</Text>
        {buyLink}
      </LinearGradient>
    );
  }

  if (status === 'down') {
    return (
      <View style={[styles.card, styles.neutral]} accessible>
        <Text style={styles.value}>{t('profile.aiCredits')}</Text>
        <Text style={styles.sub}>{t('suaIa.unavailable')}</Text>
      </View>
    );
  }

  const credits = status === 'on' ? readAiCredits(access) : null;
  const day = renewDay(access?.renews_on, locale);

  return (
    <LinearGradient
      colors={tokens.gradient.heroCard}
      locations={tokens.gradient.heroCardLocations}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[styles.card, styles.violet]}
      accessible
      accessibilityLabel={status === 'loading' ? t('common.loading') : undefined}
    >
      {status === 'loading' ? (
        <>
          <View style={[styles.bone, styles.boneValue]} />
          <View style={[styles.bone, styles.boneSub]} />
          <View style={[styles.bone, styles.boneBar]} />
        </>
      ) : (
        <>
          <Text style={styles.value}>
            {credits
              ? t('suaIa.credits.value', { left: credits.left, month: credits.month })
              : t('profile.aiCredits')}
          </Text>
          <Text style={styles.sub}>
            {day ? t('suaIa.credits.renews', { date: day }) : t('suaIa.credits.renewsFirst')}
          </Text>
          {credits ? (
            <ProgressBar
              value={credits.left}
              max={credits.month}
              color={tokens.brand.violet2}
              height={8}
              trackColor={tokens.border.strong}
            />
          ) : null}
          {credits && credits.paid > 0 ? (
            <Text style={styles.sub}>{t('suaIa.credits.paid', { count: credits.paid })}</Text>
          ) : null}
          {buyLink}
        </>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  // The four faces share the box, so the rows under it never jump.
  card: {
    minHeight: 96,
    justifyContent: 'center',
    gap: tokens.space[2],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  violet: { borderColor: tokens.brand.violetGlow },
  neutral: {
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
  },
  value: {
    ...tokens.type.h3,
    fontFamily: 'Manrope_800ExtraBold',
    color: tokens.text.hi,
  },
  sub: {
    ...tokens.type.caption,
    color: tokens.text.mid,
    marginTop: -tokens.space[1],
  },
  goldBtn: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginTop: tokens.space[1],
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.semantic.coin,
  },
  goldBtnText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: tokens.semantic.coinInk,
  },
  buyLink: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 32,
  },
  buyLinkText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.brand.violet2,
  },
  // Skeleton: the three lines of the balance face, as blocks.
  bone: {
    borderRadius: tokens.radius.xs,
    backgroundColor: tokens.border.strong,
  },
  boneValue: { width: '56%', height: 18 },
  boneSub: { width: '40%', height: 12 },
  boneBar: { width: '100%', height: 8, borderRadius: tokens.radius.pill },
});
