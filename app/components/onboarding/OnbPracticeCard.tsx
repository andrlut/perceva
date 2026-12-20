import { Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import type { OnbPractice } from '@/lib/onboarding/core/catalog';
import type { Suggested } from '@/lib/onboarding/core/suggest';
import { areaLabel } from '@/lib/onboarding/format';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

const BADGE = 32;
const RING = 2;
const BOX = 26;

interface Props {
  practice: OnbPractice;
  /** Key under `onboarding.result.reason`. */
  reason: Suggested['reason'];
  /** Variables of the reason line: `area`, plus `sub` for `closerSub`. */
  reasonParams: Record<string, string>;
  ticked: boolean;
  onToggle: () => void;
  /** The practice's area is one of the chosen Norte areas: its badge gets the gold ring. */
  chosen?: boolean;
  /** Accessible name of the swap button. */
  swapLabel?: string;
  /** Given only when the other practice of the area is not on the list. */
  onSwap?: () => void;
}

/**
 * One suggested practice on the result screen: what it is, how often, what it
 * is worth, why it was suggested and where it will live. The header is the
 * tick box; an unticked card stays on the list, dimmed and labelled.
 */
export function OnbPracticeCard({
  practice,
  reason,
  reasonParams,
  ticked,
  onToggle,
  chosen = false,
  swapLabel,
  onSwap,
}: Props) {
  const { t } = useT();
  const meta = DIMENSION_META[practice.area];
  const title = t(`onboarding.practices.${practice.id}.title`);
  const area = areaLabel(t, practice.area);
  const cadence = t(`onboarding.result.cadence.${practice.cadenceKey}`);
  const pay = t('onboarding.result.pay', { xp: practice.xp });

  return (
    <View style={[styles.card, ticked && styles.cardOn]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        // react-native-web ignores accessibilityState; a web checkbox needs aria-checked.
        {...(Platform.OS === 'web'
          ? { 'aria-checked': ticked }
          : { accessibilityState: { checked: ticked } })}
        accessibilityLabel={t('onboarding.a11y.practiceTick', { title, area, cadence })}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        {/* The vertex this practice stands next to on the hexagon above. Decorative. */}
        <View style={[styles.ring, chosen && styles.ringOn, !ticked && styles.dim]} aria-hidden>
          <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: `${meta.color}66` }]}>
            <Ionicons name={meta.iconName as never} size={15} color={meta.color} />
          </View>
        </View>
        <View style={[styles.headTexts, !ticked && styles.dim]}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>{`${area} · ${cadence} · ${pay}`}</Text>
        </View>
        <View style={[styles.box, ticked && styles.boxOn]}>
          {ticked ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
        </View>
      </Pressable>

      <View style={[styles.body, !ticked && styles.dim]}>
        <Text style={styles.desc}>{t(`onboarding.practices.${practice.id}.desc`)}</Text>
        <Text style={styles.reason}>{t(`onboarding.result.reason.${reason}`, reasonParams)}</Text>
        {practice.whereKey ? (
          <Text style={styles.where}>{t(`onboarding.result.where.${practice.whereKey}`)}</Text>
        ) : null}
      </View>

      {onSwap || !ticked ? (
        <View style={styles.foot}>
          {onSwap ? (
            <Pressable
              onPress={onSwap}
              accessibilityRole="button"
              accessibilityLabel={swapLabel ?? t('onboarding.result.swap')}
              style={({ pressed }) => [styles.swap, pressed && styles.pressed]}
            >
              <Ionicons name="swap-horizontal" size={16} color={tokens.brand.violet2} />
              <Text style={styles.swapText}>{t('onboarding.result.swap')}</Text>
            </Pressable>
          ) : null}
          {!ticked ? <Text style={styles.removed}>{t('onboarding.result.removed')}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
  },
  cardOn: {
    borderColor: tokens.brand.violet,
  },
  head: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[2],
  },
  pressed: {
    opacity: 0.6,
  },
  dim: {
    opacity: 0.55,
  },
  ring: {
    width: BADGE + RING * 2,
    height: BADGE + RING * 2,
    borderRadius: tokens.radius.pill,
    borderWidth: RING,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOn: {
    borderColor: tokens.semantic.coin,
  },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTexts: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 17,
    lineHeight: 22,
    color: tokens.text.hi,
  },
  meta: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  box: {
    width: BOX,
    height: BOX,
    borderRadius: tokens.radius.xs,
    borderWidth: 2,
    borderColor: tokens.text.dim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: {
    borderColor: tokens.brand.violet,
    backgroundColor: tokens.brand.violet,
  },
  body: {
    gap: tokens.space[1],
    paddingBottom: tokens.space[2],
  },
  desc: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 15,
    lineHeight: 21,
    color: tokens.text.base,
  },
  reason: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.mid,
  },
  where: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  foot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.space[3],
  },
  swap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[1],
    paddingRight: tokens.space[3],
  },
  swapText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.brand.violet2,
  },
  removed: {
    paddingVertical: 13,
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.base,
  },
});
