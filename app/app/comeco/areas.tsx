import { Ionicons } from '@expo/vector-icons';
import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { NorteStepper } from '@/components/onboarding/NorteStepper';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbHex } from '@/components/onboarding/OnbHex';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import { lowestAreas, ratingsComplete } from '@/lib/onboarding/core/draft';
import { AREA_ORDER, type AreaId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { areaLabel, fmtScore } from '@/lib/onboarding/format';
import { ONB_RESOLVER_HREF, onbHref, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

const MAX_AREAS = 2;
const MAX_RATING = 5;
const LIMIT_MS = 4000;
const BADGE = 32;
const BOX = 26;

/**
 * /comeco/areas — screen 6: the one or two areas the person wants to work
 * on, and for each the Norte (where they want it to be). Nothing is marked
 * for them: the lowest areas only carry a tag. A third tap marks nothing and
 * says why for a few seconds.
 */
export default function OnbAreasScreen() {
  const { t } = useT();
  const nav = useOnbNav('areas');
  const draft = useOnbDraft((s) => s.draft);
  const [limitAt, setLimitAt] = useState<AreaId | null>(null);
  const limitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const usable = draft !== null && ratingsComplete(draft);

  useEffect(() => {
    if (usable) onbStep('areas');
  }, [usable]);

  useEffect(
    () => () => {
      if (limitTimer.current) clearTimeout(limitTimer.current);
    },
    [],
  );

  if (!draft) return <Redirect href={ONB_RESOLVER_HREF} />;
  if (!usable) {
    // The resolver would send a draft that stopped here straight back: go to the missing answer.
    return <Redirect href={draft.screen === 'areas' ? onbHref('ratings') : ONB_RESOLVER_HREF} />;
  }

  const ratings = draft.ratings;
  const chosen = draft.norte.areas;
  const targets = draft.norte.targets;
  const full = chosen.length >= MAX_AREAS;
  // The hint says the Norte starts one point above today's rating, so it goes under the first chosen
  // area where that is true (rated 4 or less: at 4.5 it starts half a point above, at 5 there is no stepper).
  const hintAt = AREA_ORDER.find((a) => chosen.includes(a) && (ratings[a] ?? 0) <= MAX_RATING - 1) ?? null;
  // A suggestion only while it singles something out: three or more tied areas say nothing.
  const lowest = lowestAreas(ratings);
  const tagged = lowest.length <= MAX_AREAS ? lowest : [];
  const [lowA, lowB] = tagged;

  const clearLimit = () => {
    if (limitTimer.current) clearTimeout(limitTimer.current);
    limitTimer.current = null;
    setLimitAt(null);
  };

  const write = (next: AreaId[]) => {
    // A newly chosen area gets its Norte (today + 1, at most 5) from the draft's own rules.
    void useOnbDraft
      .getState()
      .patch((d) => ({ ...d, norte: { ...d.norte, areas: AREA_ORDER.filter((a) => next.includes(a)) } }));
  };

  const toggle = (area: AreaId) => {
    // From the store, not from this render: two quick taps must not both see room for one more.
    const now = useOnbDraft.getState().draft?.norte.areas ?? chosen;
    if (now.includes(area)) {
      clearLimit();
      write(now.filter((a) => a !== area));
      return;
    }
    if (now.length >= MAX_AREAS) {
      setLimitAt(area);
      // Spoken by hand on phones; on web the message itself is an alert.
      if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(t('onboarding.areas.limit'));
      if (limitTimer.current) clearTimeout(limitTimer.current);
      limitTimer.current = setTimeout(() => {
        limitTimer.current = null;
        setLimitAt(null);
      }, LIMIT_MS);
      return;
    }
    clearLimit();
    write([...now, area]);
  };

  const setTarget = (area: AreaId, value: number) => {
    void useOnbDraft
      .getState()
      .patch((d) => ({ ...d, norte: { ...d.norte, targets: { ...d.norte.targets, [area]: value } } }));
  };

  return (
    <OnbScreen
      screen="areas"
      title={t('onboarding.areas.title')}
      lead={t('onboarding.areas.lead')}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter
          primary={{
            label: t('onboarding.shared.continue'),
            onPress: nav.next,
            disabled: chosen.length === 0,
          }}
          noteAbove={
            chosen.length === 0
              ? t('onboarding.areas.empty')
              : t('onboarding.areas.selected', { count: chosen.length })
          }
        />
      }
    >
      <OnbHex
        ratings={ratings}
        // The gold line appears with the first chosen area.
        targets={chosen.length > 0 ? targets : undefined}
        highlight={chosen}
        labels
        size={220}
        idSuffix="onb-areas"
      />

      {lowA ? (
        <Text style={styles.suggest}>
          {lowB
            ? t('onboarding.areas.suggestTwo', { a: areaLabel(t, lowA), b: areaLabel(t, lowB) })
            : t('onboarding.areas.suggestOne', { a: areaLabel(t, lowA) })}
        </Text>
      ) : null}

      <View style={styles.list}>
        {AREA_ORDER.map((area) => {
          const checked = chosen.includes(area);
          const atLimit = !checked && full;
          const isLowest = tagged.includes(area);
          const today = ratings[area] ?? 0;
          const name = areaLabel(t, area);
          const score = fmtScore(today);
          const meta = DIMENSION_META[area];
          return (
            <View key={area} style={[styles.card, checked && styles.cardOn]}>
              <Pressable
                onPress={() => toggle(area)}
                accessibilityRole="checkbox"
                // react-native-web ignores accessibilityState; a web checkbox needs aria-checked.
                // On web the row stays operable at the limit, so the message can be reached.
                {...(Platform.OS === 'web'
                  ? { 'aria-checked': checked }
                  : { accessibilityState: { checked, disabled: atLimit } })}
                accessibilityLabel={t(isLowest ? 'onboarding.a11y.areaLowest' : 'onboarding.a11y.area', {
                  area: name,
                  score,
                })}
                accessibilityHint={atLimit ? t('onboarding.a11y.areaLimitHint') : undefined}
                style={({ pressed }) => [styles.row, pressed && styles.pressed, atLimit && styles.rowAtLimit]}
              >
                <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: `${meta.color}66` }]}>
                  <Ionicons name={meta.iconName as never} size={15} color={meta.color} />
                </View>
                <View style={styles.texts}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>{name}</Text>
                    {isLowest ? (
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>{t('onboarding.areas.lowestTag')}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.note}>{t('onboarding.areas.today', { score })}</Text>
                </View>
                <View style={[styles.box, checked && styles.boxOn]}>
                  {checked ? <Ionicons name="checkmark" size={18} color="#FFFFFF" /> : null}
                </View>
              </Pressable>

              {checked ? (
                <View style={styles.norte}>
                  <NorteStepper
                    area={area}
                    today={today}
                    value={targets[area] ?? today}
                    onChange={(value) => setTarget(area, value)}
                  />
                  {area === hintAt ? (
                    <Text style={styles.hint}>{t('onboarding.areas.norteHint')}</Text>
                  ) : null}
                </View>
              ) : null}

              {limitAt === area ? (
                <Text style={styles.limit} {...(Platform.OS === 'web' ? { role: 'alert' as const } : null)}>
                  {t('onboarding.areas.limit')}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="areas" {...props} />;
}

const styles = StyleSheet.create({
  suggest: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.base,
    textAlign: 'center',
  },
  list: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  card: {
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    paddingHorizontal: tokens.space[4],
  },
  cardOn: {
    borderColor: tokens.brand.violet,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[3],
  },
  rowAtLimit: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.85,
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
  labelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: tokens.space[2],
    rowGap: 4,
  },
  label: {
    flexShrink: 1,
    fontFamily: 'Manrope_800ExtraBold',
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
  note: {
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
  norte: {
    gap: tokens.space[3],
    paddingTop: tokens.space[1],
    paddingBottom: tokens.space[4],
  },
  hint: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  limit: {
    paddingBottom: tokens.space[3],
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.hi,
  },
});
