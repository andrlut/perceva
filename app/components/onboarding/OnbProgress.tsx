import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useT } from '@/lib/i18n';
import { progress, type OnbProgress as OnbProgressInfo } from '@/lib/onboarding/core/machine';
import { FLOW, type ScreenId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { useOnbFlowCtx } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

const ACTS = [1, 2, 3] as const;
const FILL_MS = 200;

/**
 * Where the last bar on screen stood. Every move in the flow replaces the
 * screen, so each bar is a new mount: it starts from here and grows (or
 * shrinks, going back) to its own position. `at` is the screen's place in
 * the flow (null for a bar drawn without a screen).
 */
let lastShown: { actNumber: number; fraction: number; at: number | null } | null = null;

/**
 * The least a new bar may show. On the same screen, or a later one of the
 * same act, a bar never shows less than the last one did; on an earlier
 * screen (the back arrow) it may.
 */
function floorAtMount(actNumber: number, at: number | null, raw: number): number {
  if (!lastShown || at === null || lastShown.at === null) return raw;
  if (lastShown.actNumber !== actNumber || at < lastShown.at) return raw;
  return Math.max(raw, lastShown.fraction);
}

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
  // One bar per screen: what a bar remembers having shown belongs to that screen alone.
  return <OnbProgressBar key={screen} {...info} screen={screen} />;
}

/**
 * The drawing alone, for a position that is already known. `screen` is given
 * by the flow's own bar, so that it never moves backwards on the way forward.
 */
export function OnbProgressBar({ act, actNumber, step, steps, screen }: OnbProgressInfo & { screen?: ScreenId }) {
  const { t } = useT();
  const reduceMotion = useReducedMotion();
  const at = screen ? FLOW.indexOf(screen) : null;
  const raw = steps > 0 ? Math.min(1, Math.max(0, step / steps)) : 0;
  // An answer can make the act longer while the person stands still (rating
  // the areas differently brings the closer look in: 2 of 3 becomes 2 of 4).
  // The bar must not walk backwards for it, so it keeps the most it has shown.
  const [held, setHeld] = useState(() => floorAtMount(actNumber, at, raw));
  if (raw > held) setHeld(raw);
  const target = Math.max(raw, held);
  const fill = useSharedValue(reduceMotion ? target : startFraction(actNumber, target));

  useEffect(() => {
    fill.value = reduceMotion ? target : withTiming(target, { duration: FILL_MS });
    lastShown = { actNumber, fraction: target, at };
  }, [fill, reduceMotion, target, actNumber, at]);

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
