import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useCharacter } from '@/lib/api/character';
import { useT } from '@/lib/i18n';
import { NAV_V2_ENABLED, rememberNavOrigin, trackNav } from '@/lib/nav';
import { usePendingPartnerCoupons } from '@/lib/partnerPending';
import { useIsLocked } from '@/lib/unlock';
import { tokens } from '@/theme';

/**
 * The gold pill on the right of Práticas' stat row — menu v2's one-tap door
 * to Recompensas, which left the bottom bar (lib/nav.ts). It also puts the
 * coin BALANCE on the home screen for the first time (until now it only
 * showed inside Recompensas).
 *
 *   🎁 142 +20 ›        the balance, plus what the selected day earned
 *   🎁 142 • ›          a gold dot while a coupon of the live partner
 *                       campaign is waiting; the tap lands on Parcerias
 *   🎁 Recompensas ›    the word instead of the number while the balance
 *                       is zero — a new account, which is who arrives from
 *                       the partner's printed flyer ("pegar em Recompensas")
 *   🔒 Recompensas ›    while the progressive lock holds — the locked
 *                       screen itself says what opens it
 *
 * The gift is the glyph the Recompensas tab had in the bar. The word does
 * NOT take over for the whole length of a campaign: that would hide every
 * coin figure from the header for weeks from whoever never takes the coupon.
 *
 * Renders nothing while menu v2 is off or the balance is still loading.
 */
export function RewardsPill({ coinsOfDay }: { coinsOfDay: number | null }) {
  const router = useRouter();
  const { t } = useT();
  const character = useCharacter();
  const locked = useIsLocked('rewards');
  const pending = usePendingPartnerCoupons();

  if (!NAV_V2_ENABLED) return null;
  const coins = character.data?.character.coins;
  if (coins == null) return null;

  const couponWaiting = (pending.count ?? 0) > 0;
  const named = locked || coins === 0;

  const onPress = () => {
    Haptics.selectionAsync().catch(() => {});
    // The pill only exists on Práticas: Recompensas' "back" returns there.
    rememberNavOrigin('rewards', 'index');
    trackNav('rewards', 'pill');
    if (couponWaiting && !locked) {
      router.navigate({
        pathname: '/(tabs)/rewards',
        params: { tab: 'parcerias', at: String(Date.now()) },
      });
    } else {
      router.navigate('/(tabs)/rewards');
    }
  };

  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
      style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={
        locked
          ? t('nav.pill.lockedA11y')
          : couponWaiting
            ? `${t('nav.pill.a11y', { count: coins })}. ${t('nav.pill.couponA11y')}`
            : t('nav.pill.a11y', { count: coins })
      }
    >
      <Ionicons
        name={locked ? 'lock-closed' : 'gift'}
        size={15}
        color={tokens.semantic.coinLight}
      />
      {named ? (
        <Text style={styles.label} numberOfLines={1}>
          {t('tabs.rewards')}
        </Text>
      ) : (
        <>
          <Text style={styles.num} numberOfLines={1}>
            {coins.toLocaleString()}
          </Text>
          {coinsOfDay != null && coinsOfDay > 0 ? (
            <Text style={styles.gain} numberOfLines={1}>
              +{coinsOfDay}
            </Text>
          ) : null}
          {couponWaiting ? <View style={styles.dot} /> : null}
        </>
      )}
      <Ionicons name="chevron-forward" size={13} color={tokens.semantic.coinLight} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingLeft: 10,
    paddingRight: 7,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    backgroundColor: 'rgba(255, 200, 61, 0.10)',
    flexShrink: 1,
  },
  label: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    lineHeight: 17,
    color: tokens.semantic.coinLight,
    includeFontPadding: false,
    flexShrink: 1,
  },
  num: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    lineHeight: 19,
    letterSpacing: -0.2,
    color: tokens.semantic.coinLight,
    includeFontPadding: false,
  },
  gain: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 16,
    // coinLight, not coin2: coin2 is a FILL colour and washes out as ink on
    // the light theme.
    color: tokens.semantic.coinLight,
    opacity: 0.8,
    includeFontPadding: false,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: tokens.semantic.coinLight,
  },
});
