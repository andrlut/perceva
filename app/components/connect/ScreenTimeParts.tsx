import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, Text, View, type DimensionValue } from 'react-native';

import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { BigStat, CONNECT_TONE, ConnectLine } from './ConnectParts';
import { formatMinutes } from './format';

/**
 * What the screen-time card shows on Android once connected — plain data
 * in, so the screen and its guide's replicas are the same pieces.
 */

/** Below this gap from the mean, today reads as "the same as usual". */
const SAME_AS_AVERAGE_MIN = 5;

/** Today's total + how it compares with the 7 days before. */
export function ScreenTotal({
  minutes,
  previousAverage,
}: {
  minutes: number;
  /** null = no day before with data: no comparison at all. */
  previousAverage: number | null;
}) {
  const { t, locale } = useT();
  let compare: string | null = null;
  if (previousAverage != null) {
    const diff = minutes - previousAverage;
    compare =
      Math.abs(diff) < SAME_AS_AVERAGE_MIN
        ? t('conectividades.screen.vsAvgSame')
        : t(diff < 0 ? 'conectividades.screen.vsAvgLess' : 'conectividades.screen.vsAvgMore', {
            diff: formatMinutes(Math.abs(diff), locale),
          });
  }
  return (
    <View style={styles.col}>
      <BigStat value={formatMinutes(minutes, locale)} unit={t('conectividades.screen.ofScreen')} />
      {compare ? <ConnectLine dim>{compare}</ConnectLine> : null}
    </View>
  );
}

export interface AppUsageRowData {
  packageName: string;
  label: string;
  iconUri?: string;
  minutes: number;
}

/** One row per picked app: icon, name, time and a bar against the most used. */
export function AppUsageList({ rows }: { rows: AppUsageRowData[] }) {
  const { locale } = useT();
  const max = Math.max(1, ...rows.map((r) => r.minutes));
  const ink = CONNECT_TONE.screen.ink;
  return (
    <View style={styles.rows}>
      {rows.map((r) => (
        <View
          key={r.packageName}
          style={styles.row}
          accessible
          accessibilityLabel={`${r.label}, ${formatMinutes(r.minutes, locale)}`}
        >
          <AppIconImage uri={r.iconUri} />
          <View style={styles.rowCol}>
            <View style={styles.rowTop}>
              <Text style={styles.rowLabel} numberOfLines={1}>
                {r.label}
              </Text>
              <Text style={styles.rowValue}>{formatMinutes(r.minutes, locale)}</Text>
            </View>
            <View style={styles.track}>
              {r.minutes > 0 ? (
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(3, (r.minutes / max) * 100)}%` as DimensionValue,
                      backgroundColor: ink,
                    },
                  ]}
                />
              ) : null}
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The app's launcher icon (a data URI from the OS), or a neutral tile. */
export function AppIconImage({ uri, size = 30 }: { uri?: string; size?: number }) {
  const box = { width: size, height: size, borderRadius: size * 0.24 };
  if (uri) {
    return <Image source={{ uri }} style={box} accessibilityIgnoresInvertColors />;
  }
  return (
    <View style={[box, styles.iconFallback]}>
      <Ionicons name="apps-outline" size={size * 0.55} color={tokens.text.mid} />
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: tokens.space[1] },
  rows: { gap: tokens.space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[3] },
  rowCol: { flex: 1, minWidth: 0, gap: 5 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  rowLabel: {
    flex: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13.5,
    color: tokens.text.base,
  },
  rowValue: { fontFamily: 'Manrope_700Bold', fontSize: 13.5, color: tokens.text.hi },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: tokens.border.base,
    overflow: 'hidden',
  },
  fill: { height: 6, borderRadius: 3 },
  iconFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.bg.surface2,
  },
});
