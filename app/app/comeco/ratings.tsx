import { Ionicons } from '@expo/vector-icons';
import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { HalfStepRating, halfStepTrackInset } from '@/components/onboarding/HalfStepRating';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbHex } from '@/components/onboarding/OnbHex';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import { AREA_ORDER, type AreaId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { SITE_QUIZ_LIVE } from '@/lib/onboarding/flags';
import { areaLabel, fmtScore } from '@/lib/onboarding/format';
import { ONB_RESOLVER_HREF, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

const NO_RATINGS: Partial<Record<AreaId, number>> = {};

const BADGE = 32;

/**
 * /comeco/ratings — screen 3: six ratings from 0 to 5 in half points, and
 * the hexagon they draw as they are given.
 *
 * No control has a starting value: a pre-set middle anchors the answer, and
 * a zero must be a deliberate one. The hexagon scrolls away with the rows
 * (fixed, it would leave no room for them on a small phone or with large
 * text). Each change is written to the draft at once.
 */
export default function OnbRatingsScreen() {
  const { t } = useT();
  const nav = useOnbNav('ratings');
  const hasDraft = useOnbDraft((s) => s.draft !== null);
  const ratings = useOnbDraft((s) => s.draft?.ratings) ?? NO_RATINGS;
  const fromSite = useOnbDraft((s) => s.draft?.fromSite ?? false);
  const windowWidth = useWindowDimensions().width;
  const [listWidth, setListWidth] = useState<number | null>(null);

  useEffect(() => {
    if (hasDraft) onbStep('ratings');
  }, [hasDraft]);

  if (!hasDraft) return <Redirect href={ONB_RESOLVER_HREF} />;

  const pending = AREA_ORDER.filter((a) => ratings[a] === undefined).length;
  // The legend's two words sit over the two ends of the tracks under it.
  const legendInset = halfStepTrackInset(listWidth ?? windowWidth - 2 * tokens.space[5]);

  const setRating = (area: AreaId, v: number) => {
    void useOnbDraft.getState().patch((d) => ({ ...d, ratings: { ...d.ratings, [area]: v } }));
  };

  return (
    <OnbScreen
      screen="ratings"
      title={t('onboarding.ratings.title')}
      lead={t('onboarding.ratings.lead')}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter
          primary={{ label: t('onboarding.ratings.next'), onPress: nav.next, disabled: pending > 0 }}
          note={pending > 0 ? t('onboarding.ratings.pending', { count: pending }) : undefined}
        />
      }
    >
      <OnbHex ratings={ratings} size={168} idSuffix="onb-ratings" />

      <View style={styles.list} onLayout={(e) => setListWidth(e.nativeEvent.layout.width)}>
        <View style={[styles.legend, { paddingHorizontal: legendInset }]}>
          <Text style={styles.anchor}>{t('onboarding.ratings.anchorLow')}</Text>
          <Text style={[styles.anchor, styles.anchorHigh]}>{t('onboarding.ratings.anchorHigh')}</Text>
        </View>

        {AREA_ORDER.map((area) => {
          const meta = DIMENSION_META[area];
          const label = areaLabel(t, area);
          const v = ratings[area];
          return (
            <View key={area} style={styles.row}>
              <View
                style={styles.head}
                // On the phones the control under it says all of this as one element.
                {...(Platform.OS === 'web'
                  ? null
                  : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}
              >
                <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: `${meta.color}66` }]}>
                  <Ionicons name={meta.iconName as never} size={15} color={meta.color} />
                </View>
                <View style={styles.names}>
                  <Text style={styles.area}>{label}</Text>
                  <Text style={styles.hint}>{t(`onboarding.ratings.hint.${area}`)}</Text>
                </View>
                <Text
                  style={v === undefined ? styles.unset : styles.value}
                  // On web the control is two buttons: the new value is announced from here.
                  {...(Platform.OS === 'web' ? { 'aria-live': 'polite' as const } : null)}
                >
                  {v === undefined ? t('onboarding.ratings.unset') : fmtScore(v)}
                </Text>
              </View>
              <HalfStepRating
                area={area}
                value={v ?? null}
                onChange={(next) => setRating(area, next)}
                label={label}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.notes}>
        <Text style={styles.note}>{t('onboarding.ratings.note')}</Text>
        {/* Speaks of the site's questionnaire: only once it exists, or to someone whose ratings came from it. */}
        {SITE_QUIZ_LIVE || fromSite ? <Text style={styles.note}>{t('onboarding.ratings.site')}</Text> : null}
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="ratings" {...props} />;
}

const styles = StyleSheet.create({
  list: {
    alignSelf: 'stretch',
    gap: tokens.space[4],
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: tokens.space[3],
    // Directly above the first row.
    marginBottom: -tokens.space[2],
  },
  anchor: {
    flexShrink: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    lineHeight: 16,
    color: tokens.text.mid,
  },
  anchorHigh: {
    textAlign: 'right',
  },
  row: {
    gap: tokens.space[1],
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  names: {
    flex: 1,
  },
  area: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    lineHeight: 21,
    color: tokens.text.hi,
  },
  hint: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  value: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    lineHeight: 24,
    color: tokens.text.hi,
  },
  unset: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  notes: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  note: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
