import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type AccessibilityActionEvent,
} from 'react-native';

import { useT } from '@/lib/i18n';
import type { AreaId } from '@/lib/onboarding/core/types';
import { fmtScore } from '@/lib/onboarding/format';
import { onbHaptic } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

/** Side of every touch target of the control. */
const TARGET = 44;
/** Between minus, the five pairs and plus. */
const GAP = 2;
/** Inside a pair, on each side of its two bars: pairs read apart, targets stay edge to edge. */
const PAIR_PAD = 2;
const BAR_H = 12;
const PAIRS = [1, 2, 3, 4, 5] as const;

/** Narrowest control that holds minus, the five pairs and plus on one line. */
export const HALF_STEP_INLINE_MIN = 7 * TARGET + 6 * GAP;

/** Under HALF_STEP_INLINE_MIN the minus and plus buttons go to a second line, under the track. */
export function halfStepStacked(width: number): boolean {
  // Half a point of slack: a measured width can come back a hair under the round number.
  return width < HALF_STEP_INLINE_MIN - 0.5;
}

/** From each end of a control this wide to the ends of its bars: where a legend aligned with the track sits. */
export function halfStepTrackInset(width: number): number {
  return (halfStepStacked(width) ? 0 : TARGET + GAP) + PAIR_PAD;
}

/** Minus: half a point down, never under 0; from "not rated" it is a deliberate 0. */
export function halfStepDown(value: number | null): number {
  return value === null ? 0 : Math.max(0, value - 0.5);
}

/** Plus: half a point up, never over 5; from "not rated" it is 0.5. */
export function halfStepUp(value: number | null): number {
  return value === null ? 0.5 : Math.min(5, value + 0.5);
}

/** A tap on pair `k` (1..5) sets `k`; a second tap on the pair that is exactly the value takes half a point off. */
export function halfStepTap(value: number | null, k: number): number {
  return value === k ? k - 0.5 : k;
}

export interface HalfStepRatingProps {
  area: AreaId;
  /** null = not rated yet, which is not 0. */
  value: number | null;
  onChange(v: number): void;
  /** The area's name (`dimensions.<area>.label`). */
  label: string;
}

/**
 * The rating control of the ratings screen: minus, ten cells in five pairs,
 * plus. 0 to 5 in half points, with no starting value and no drag (a
 * horizontal drag inside a vertical scroll loses gestures on small phones).
 *
 * To assistive technology on the phones it is ONE adjustable element. On web
 * that role would be a slider nobody can move with the keyboard, so there it
 * is a named group whose minus and plus are ordinary buttons.
 */
export function HalfStepRating({ area, value, onChange, label }: HalfStepRatingProps) {
  const { t } = useT();
  const windowWidth = useWindowDimensions().width;
  const [measured, setMeasured] = useState<number | null>(null);
  // Before the first layout: the width a full-width row has on a flow screen.
  const stacked = halfStepStacked(measured ?? windowWidth - 2 * tokens.space[5]);

  const color = DIMENSION_META[area].color;
  const web = Platform.OS === 'web';

  const change = (next: number) => {
    if (next === value) return;
    onbHaptic();
    onChange(next);
  };

  const name = t('onboarding.a11y.rating', { area: label, hint: t(`onboarding.ratings.hint.${area}`) });
  const valueText =
    value === null ? t('onboarding.ratings.unset') : t('onboarding.a11y.ratingValue', { score: fmtScore(value) });

  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'increment') change(halfStepUp(value));
    else if (e.nativeEvent.actionName === 'decrement') change(halfStepDown(value));
  };

  const stepButton = (direction: 'down' | 'up') => {
    const next = direction === 'down' ? halfStepDown(value) : halfStepUp(value);
    return (
      <Pressable
        onPress={() => change(next)}
        style={({ pressed }) => [styles.step, pressed && styles.pressed]}
        {...(web
          ? {
              accessibilityRole: 'button' as const,
              accessibilityLabel: t(
                direction === 'down' ? 'onboarding.a11y.ratingDown' : 'onboarding.a11y.ratingUp',
                { area: label },
              ),
            }
          : { accessible: false, importantForAccessibility: 'no' as const })}
      >
        {/* At the end of the scale the button stays pressable (it keeps the keyboard focus) and only dims. */}
        <View style={[styles.stepFace, next === value && styles.stepFaceAtEnd]}>
          <Ionicons name={direction === 'down' ? 'remove' : 'add'} size={20} color={tokens.text.hi} />
        </View>
      </Pressable>
    );
  };

  const track = (
    <View
      style={[styles.track, !stacked && styles.trackInline]}
      {...(web
        ? { 'aria-hidden': true }
        : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}
    >
      {PAIRS.map((k) => (
        <Pressable
          key={k}
          onPress={() => change(halfStepTap(value, k))}
          style={({ pressed }) => [styles.pair, pressed && styles.pressed]}
          // The pairs are a pointer shortcut: minus and plus reach every value.
          {...(web ? { tabIndex: -1 as const } : { accessible: false, importantForAccessibility: 'no' as const })}
        >
          {[2 * k - 1, 2 * k].map((cell) => (
            <View
              key={cell}
              style={[styles.bar, { backgroundColor: value !== null && cell <= value * 2 ? color : `${color}33` }]}
            />
          ))}
        </Pressable>
      ))}
    </View>
  );

  return (
    <View
      style={styles.root}
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
      {...(web
        ? { role: 'group' as const, 'aria-label': `${name} ${valueText}` }
        : {
            accessible: true,
            accessibilityRole: 'adjustable' as const,
            accessibilityLabel: name,
            accessibilityValue:
              value === null ? { min: 0, max: 10, text: valueText } : { min: 0, max: 10, now: value * 2, text: valueText },
            accessibilityHint: t('onboarding.a11y.ratingHint'),
            accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
            onAccessibilityAction: onAction,
          })}
    >
      {stacked ? (
        <>
          {track}
          <View style={styles.stepsRow}>
            {stepButton('down')}
            {stepButton('up')}
          </View>
        </>
      ) : (
        <View style={styles.inline}>
          {stepButton('down')}
          {track}
          {stepButton('up')}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'stretch',
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
  },
  stepsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  track: {
    flexDirection: 'row',
    gap: GAP,
  },
  trackInline: {
    flex: 1,
  },
  pair: {
    flex: 1,
    minWidth: TARGET,
    height: TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: PAIR_PAD,
  },
  bar: {
    flex: 1,
    height: BAR_H,
    borderRadius: 3,
  },
  step: {
    width: TARGET,
    height: TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepFace: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepFaceAtEnd: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.6,
  },
});
