import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useT } from '@/lib/i18n';
import type { OnbPractice } from '@/lib/onboarding/core/catalog';
import { areaLabel } from '@/lib/onboarding/format';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

const BADGE = 32;
const BOX = 36;
const FILL_MS = 250;

interface Props {
  practice: OnbPractice;
  /** `open`: can be marked. `done`: the first vote. `notToday`: fixed weekdays, and today is not one of them. */
  state: 'open' | 'done' | 'notToday';
  /** Carries the "smallest on the list" tag. */
  smallest: boolean;
  /** The first vote is given: the row stays on the list but takes no press. */
  inert?: boolean;
  onPress: () => void;
}

/**
 * One practice on the first-vote screen. The whole row is the control: an
 * EMPTY box that fills when pressed, the same language as the practice cards
 * of the Today page (a filled box is what "done" looks like, so an open
 * practice never shows one).
 */
export function OnbVoteRow({ practice, state, smallest, inert = false, onPress }: Props) {
  const { t } = useT();
  const reduceMotion = useReducedMotion();
  const done = state === 'done';
  const disabled = state !== 'open' || inert;
  // What cannot be marked is dimmed; the sentence that says why never is.
  const dim = state === 'notToday' || (inert && !done);

  // A row that mounts already done is drawn filled; the fill only animates under the finger.
  const fill = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    const target = done ? 1 : 0;
    fill.value = reduceMotion ? target : withTiming(target, { duration: FILL_MS });
  }, [done, reduceMotion, fill]);
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));

  const meta = DIMENSION_META[practice.area];
  const title = t(`onboarding.practices.${practice.id}.title`);
  const area = areaLabel(t, practice.area);
  const cadence = t(`onboarding.result.cadence.${practice.cadenceKey}`);
  const tag = smallest ? t('onboarding.vote.smallest') : null;
  const reason =
    state === 'notToday' && practice.daysKey
      ? t('onboarding.vote.notToday', { days: t(`onboarding.vote.days.${practice.daysKey}`) })
      : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      // react-native-web ignores accessibilityState; a web checkbox needs aria-checked.
      {...(Platform.OS === 'web'
        ? { 'aria-checked': done }
        : { accessibilityState: { checked: done, disabled } })}
      // One element for the reader, so everything the row shows is in its name.
      accessibilityLabel={[t('onboarding.a11y.voteBox', { title }), tag, area, cadence, reason]
        .filter(Boolean)
        .join(t('format.listSeparator'))}
      style={({ pressed }) => [styles.row, done && styles.rowDone, pressed && styles.pressed]}
    >
      {/* The practice's area. Decorative: the name is in the line under the title. */}
      <View
        style={[
          styles.badge,
          { backgroundColor: meta.bg, borderColor: `${meta.color}66` },
          dim && styles.dim,
        ]}
        aria-hidden
      >
        <Ionicons name={meta.iconName as never} size={15} color={meta.color} />
      </View>

      <View style={styles.texts}>
        <View style={[styles.titleRow, dim && styles.dim]}>
          <Text style={styles.title}>{title}</Text>
          {tag ? (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{tag}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.meta, dim && styles.dim]}>{`${area} · ${cadence}`}</Text>
        {reason ? <Text style={styles.reason}>{reason}</Text> : null}
      </View>

      <View style={[styles.box, dim && styles.dim]}>
        <Animated.View style={[styles.boxFill, fillStyle]}>
          <LinearGradient
            colors={tokens.gradient.taskCheckBtn}
            locations={tokens.gradient.taskCheckBtnLocations}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="checkmark" size={20} color="#FFFFFF" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignSelf: 'stretch',
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  rowDone: {
    borderColor: tokens.brand.violet,
    backgroundColor: `${tokens.brand.violet}1F`,
  },
  pressed: {
    opacity: 0.85,
  },
  dim: {
    opacity: 0.5,
  },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: tokens.space[2],
    rowGap: 4,
  },
  title: {
    flexShrink: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
    lineHeight: 21,
    color: tokens.text.hi,
  },
  tag: {
    paddingHorizontal: tokens.space[2],
    paddingVertical: 2,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  tagText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 16,
    color: tokens.text.base,
  },
  meta: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  reason: {
    marginTop: 2,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 19,
    color: tokens.text.base,
  },
  // An empty box: a violet rim and a faint wash, no glyph and no glow.
  box: {
    width: BOX,
    height: BOX,
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: tokens.brand.violet2,
    backgroundColor: `${tokens.brand.violet}1A`,
  },
  boxFill: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
