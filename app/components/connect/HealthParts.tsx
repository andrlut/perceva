import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import type { ExerciseKind, HealthExercise, HealthSleep, SleepStages } from '@/lib/connect/types';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { BigStat, CONNECT_TONE, ConnectLine } from './ConnectParts';
import { formatIsoClock, formatMinutes } from './format';

/**
 * What the health card shows once connected — drawn from plain data, so the
 * screen and its guide's replicas (on sample data) are the same pieces.
 */

const STAGE_ORDER: readonly (keyof SleepStages)[] = ['deep', 'light', 'rem', 'awake'];

/** Fixed stage colours: night tones for sleep, warm for awake. */
export const STAGE_COLOR: Record<keyof SleepStages, string> = {
  deep: tokens.brand.violetDeep,
  light: tokens.brand.violet2,
  rem: tokens.dimension.bonds,
  awake: tokens.semantic.warn,
};

/** Glyphs per exercise kind (MaterialCommunityIcons through AppIcon). */
export const EXERCISE_ICON: Record<ExerciseKind, string> = {
  walking: 'mdi:walk',
  running: 'mdi:run',
  cycling: 'mdi:bike',
  strength: 'mdi:dumbbell',
  swimming: 'mdi:swim',
  yoga: 'mdi:yoga',
  hiit: 'mdi:lightning-bolt',
  sports: 'mdi:soccer',
  other: 'mdi:heart-pulse',
};

/** Last night: the big number, the stages when the source has them, the
 *  time range and the app that recorded it. */
export function SleepNight({ sleep }: { sleep: HealthSleep }) {
  const { t, locale } = useT();
  const range = t('conectividades.health.range', {
    start: formatIsoClock(sleep.start, locale),
    end: formatIsoClock(sleep.end, locale),
  });
  return (
    <View style={styles.col}>
      <BigStat value={formatMinutes(sleep.asleepMinutes, locale)} unit={t('conectividades.health.asleep')} />
      {sleep.stages ? <SleepStagesBar stages={sleep.stages} /> : null}
      <ConnectLine dim>
        {sleep.sourceName
          ? `${range} · ${t('conectividades.health.via', { source: sleep.sourceName })}`
          : range}
      </ConnectLine>
    </View>
  );
}

/** One stacked bar of the night's stages + the legend with minutes. */
export function SleepStagesBar({ stages }: { stages: SleepStages }) {
  const { t, locale } = useT();
  const total = STAGE_ORDER.reduce((sum, k) => sum + Math.max(0, stages[k]), 0);
  if (total <= 0) return null;
  const parts = STAGE_ORDER.filter((k) => stages[k] > 0);
  const a11y = parts
    .map((k) => `${t(`conectividades.health.stages.${k}`)} ${formatMinutes(stages[k], locale)}`)
    .join(', ');
  return (
    <View style={styles.col} accessible accessibilityLabel={a11y}>
      <View style={styles.stageBar}>
        {parts.map((k) => (
          <View key={k} style={{ flex: stages[k], backgroundColor: STAGE_COLOR[k] }} />
        ))}
      </View>
      <View style={styles.legend}>
        {parts.map((k) => (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: STAGE_COLOR[k] }]} />
            <Text style={styles.legendText}>
              {t(`conectividades.health.stages.${k}`)} {formatMinutes(stages[k], locale)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Today's exercise: the total, then one row per session. */
export function ExerciseList({ exercises }: { exercises: HealthExercise[] }) {
  const { t, locale } = useT();
  const total = exercises.reduce((sum, e) => sum + Math.max(0, e.minutes), 0);
  const ink = CONNECT_TONE.health.ink;
  return (
    <View style={styles.col}>
      <BigStat value={formatMinutes(total, locale)} unit={t('conectividades.health.exerciseUnit')} />
      <View style={styles.rows}>
        {exercises.map((e, i) => (
          <View key={`${e.start}-${i}`} style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: CONNECT_TONE.health.bg }]}>
              <AppIcon name={EXERCISE_ICON[e.kind]} size={16} color={ink} />
            </View>
            <Text style={styles.rowLabel} numberOfLines={1}>
              {e.title?.trim() || t(`conectividades.health.kinds.${e.kind}`)}
            </Text>
            <Text style={styles.rowValue}>{formatMinutes(e.minutes, locale)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: tokens.space[2] },
  stageBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: tokens.space[3], rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, color: tokens.text.mid },
  rows: { gap: tokens.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[3] },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13.5,
    color: tokens.text.base,
  },
  rowValue: { fontFamily: 'Manrope_700Bold', fontSize: 13.5, color: tokens.text.hi },
});
