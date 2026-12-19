import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useT } from '@/lib/i18n';
import { progress, type OnbProgress as OnbProgressInfo } from '@/lib/onboarding/core/machine';
import type { ScreenId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { useOnbFlowCtx } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

const ACTS = [1, 2, 3] as const;
const FILL_MS = 200;

/**
 * Where the last bar on screen stood. Every move in the flow replaces the
 * screen, so each bar is a new mount: it starts from here and grows (or
 * shrinks, going back) to its own position.
 */
let lastShown: { actNumber: number; fraction: number } | null = null;

function startFraction(actNumber: number, target: number): number {
  if (!lastShown) return target;
  if (lastShown.actNumber === actNumber) return lastShown.fraction;
  return lastShown.actNumber < actNumber ? 0 : 1;
}

/**
 * The flow's progress: the name of the current act, its hint and three
 * segments. Only one act name is ever shown (never the three in a row).
 * Renders nothing on the welcome screen.
 */
export function OnbProgress({ screen }: { screen: ScreenId }) {
  const draft = useOnbDraft((s) => s.draft);
  // The same context the screen's own navigation reads, so the bar and the
  // moves always agree on which screens apply.
  const ctx = useOnbFlowCtx();
  const info = progress(screen, draft, ctx);
  if (!info) return null;
  return <OnbProgressBar {...info} />;
}

/** The drawing alone, for a position that is already known. */
export function OnbProgressBar({ act, actNumber, step, steps }: OnbProgressInfo) {
  const { t } = useT();
  const reduceMotion = useReducedMotion();
  const target = steps > 0 ? Math.min(1, Math.max(0, step / steps)) : 0;
  const fill = useSharedValue(reduceMotion ? target : startFraction(actNumber, target));

  useEffect(() => {
    fill.value = reduceMotion ? target : withTiming(target, { duration: FILL_MS });
    lastShown = { actNumber, fraction: target };
  }, [fill, reduceMotion, target, actNumber]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const actName = t(`onboarding.shared.acts.${act}`);
  const hint = t(`onboarding.shared.actHints.${act}`);

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('onboarding.shared.progressA11y', {
        step: actNumber,
        total: ACTS.length,
        act: actName,
        hint,
      })}
    >
      <View style={styles.labelRow}>
        <Text style={styles.act}>{actName}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <View style={styles.track}>
        {ACTS.map((n) => (
          <View key={n} style={styles.segment}>
            {n < actNumber ? <View style={styles.full} /> : null}
            {n === actNumber ? <Animated.View style={[styles.fill, fillStyle]} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'stretch',
    gap: 6,
    paddingVertical: tokens.space[2],
  },
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'center',
    columnGap: 6,
  },
  act: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    lineHeight: 17,
    color: tokens.text.hi,
  },
  hint: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  track: {
    flexDirection: 'row',
    gap: 4,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.border.strong,
    overflow: 'hidden',
  },
  full: {
    flex: 1,
    backgroundColor: tokens.brand.violet,
  },
  fill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.brand.violet,
  },
});
