import { Ionicons } from '@expo/vector-icons';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import type { AreaId } from '@/lib/onboarding/core/types';
import { areaLabel, fmtScore } from '@/lib/onboarding/format';
import { tokens } from '@/theme';

const STEP = 0.5;
const MAX = 5;
const BTN = 44;

interface Props {
  area: AreaId;
  /** Today's rating: the Norte never goes under it. */
  today: number;
  value: number;
  onChange: (value: number) => void;
}

/**
 * The Norte of one chosen area: where the person wants the area to be, from
 * today's rating up to 5 in half points. With today's rating already at 5
 * there is nothing to step, and a sentence says so instead.
 */
export function NorteStepper({ area, today, value, onChange }: Props) {
  const { t } = useT();
  const name = areaLabel(t, area);

  if (today >= MAX) {
    return <Text style={styles.atMax}>{t('onboarding.areas.norteAtMax', { area: name })}</Text>;
  }

  const current = Math.min(MAX, Math.max(today, value));
  const canDown = current > today;
  const canUp = current < MAX;

  const spoken = (v: number): string => {
    const text = t('onboarding.a11y.norteValue', { area: name, target: fmtScore(v) });
    return v === today ? `${text}${t('format.listSeparator')}${t('onboarding.areas.norteKeep')}` : text;
  };

  const step = (by: number) => {
    const next = Math.min(MAX, Math.max(today, current + by));
    if (next === current) return;
    onChange(next);
    // The live region below speaks on Android and web; iOS has none.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(spoken(next));
  };

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => step(-STEP)}
        disabled={!canDown}
        accessibilityRole="button"
        accessibilityLabel={t('onboarding.a11y.norteDown', { area: name })}
        accessibilityState={{ disabled: !canDown }}
        style={({ pressed }) => [styles.btn, pressed && styles.pressed, !canDown && styles.off]}
      >
        <Ionicons name="remove" size={22} color={tokens.text.hi} />
      </Pressable>

      <View
        style={styles.value}
        // One spoken value on phones. On web the two visible lines are read as they are
        // (a plain element cannot carry a name there).
        {...(Platform.OS === 'web'
          ? null
          : { accessible: true, accessibilityRole: 'text' as const, accessibilityLabel: spoken(current) })}
        aria-live="polite"
      >
        <View style={styles.valueLine}>
          <Text style={styles.norte}>{t('onboarding.areas.norte', { target: fmtScore(current) })}</Text>
          {current === today ? <Text style={styles.keep}>{t('onboarding.areas.norteKeep')}</Text> : null}
        </View>
        <Text style={styles.today}>{t('onboarding.areas.today', { score: fmtScore(today) })}</Text>
      </View>

      <Pressable
        onPress={() => step(STEP)}
        disabled={!canUp}
        accessibilityRole="button"
        accessibilityLabel={t('onboarding.a11y.norteUp', { area: name })}
        accessibilityState={{ disabled: !canUp }}
        style={({ pressed }) => [styles.btn, pressed && styles.pressed, !canUp && styles.off]}
      >
        <Ionicons name="add" size={22} color={tokens.text.hi} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  btn: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  off: {
    opacity: 0.3,
  },
  value: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  valueLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'center',
    columnGap: tokens.space[2],
  },
  norte: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    lineHeight: 24,
    // Deep gold on the light palette, pale gold on the dark one: the colour of the Norte line.
    color: tokens.semantic.coinLight,
  },
  keep: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.base,
  },
  today: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  atMax: {
    alignSelf: 'stretch',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.base,
  },
});
