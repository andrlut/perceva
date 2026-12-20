import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbHex } from '@/components/onboarding/OnbHex';
import { OnbPracticeCard } from '@/components/onboarding/OnbPracticeCard';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import { practiceById } from '@/lib/onboarding/core/catalog';
import { firstIncomplete } from '@/lib/onboarding/core/draft';
import { reasonFor, suggest, swapTarget } from '@/lib/onboarding/core/suggest';
import { AREA_ORDER, type AreaId, type OnbDraft } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { areaLabel, fmtScore, subLabel } from '@/lib/onboarding/format';
import { ONB_RESOLVER_HREF, onbHref, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

/** The six ratings as the suggestion reads them. Only called on a draft whose ratings are complete. */
function allRatings(d: OnbDraft): Record<AreaId, number> {
  const r = d.ratings;
  return {
    health: r.health ?? 0,
    body: r.body ?? 0,
    mind: r.mind ?? 0,
    wealth: r.wealth ?? 0,
    bonds: r.bonds ?? 0,
    craft: r.craft ?? 0,
  };
}

/** The first answer this screen cannot do without, or null when it can be shown. */
function missingAnswer(d: OnbDraft): 'ratings' | 'areas' | 'rhythm' | null {
  const missing = firstIncomplete(d);
  return missing === 'result' ? null : missing;
}

/**
 * /comeco/result — screen 10: the start built from the answers. The hexagon
 * with the Norte, then the suggested practices, each with the reason it is
 * there. The person can untick any of them and swap one for the other
 * practice of its area; the list is never changed for them.
 */
export default function OnbResultScreen() {
  const { t } = useT();
  const nav = useOnbNav('result');
  const draft = useOnbDraft((s) => s.draft);

  const usable = draft !== null && missingAnswer(draft) === null;
  const hasPlan = draft?.plan != null;

  useEffect(() => {
    if (usable) onbStep('result');
  }, [usable]);

  // First visit, or an answer the list was built from changed since: build
  // the list, everything ticked.
  useEffect(() => {
    if (!usable || hasPlan) return;
    const d = useOnbDraft.getState().draft;
    if (!d || d.plan !== null || d.count === null || missingAnswer(d) !== null) return;
    const ids = suggest({
      ratings: allRatings(d),
      closer: d.closer,
      norteAreas: d.norte.areas,
      count: d.count,
    }).map((s) => s.id);
    void useOnbDraft.getState().patch((x) => ({ ...x, plan: { offered: ids, ticked: [...ids] } }));
  }, [usable, hasPlan]);

  if (!draft) return <Redirect href={ONB_RESOLVER_HREF} />;
  const missing = missingAnswer(draft);
  if (missing !== null) {
    // The resolver would send a draft that stopped here straight back: go to the missing answer.
    return <Redirect href={draft.screen === 'result' ? onbHref(missing) : ONB_RESOLVER_HREF} />;
  }

  const ratings = allRatings(draft);
  const targets = draft.norte.targets;
  const chosen = AREA_ORDER.filter((a) => draft.norte.areas.includes(a));
  const offered = draft.plan?.offered ?? [];
  const ticked = draft.plan?.ticked ?? [];
  const reasonInput = { ratings, closer: draft.closer, norteAreas: draft.norte.areas };

  const today = (a: AreaId) => fmtScore(ratings[a]);
  const target = (a: AreaId) => fmtScore(targets[a] ?? ratings[a]);
  const [first, second] = chosen;
  const summary =
    first && second
      ? t('onboarding.result.summaryTwo', {
          a: areaLabel(t, first),
          b: areaLabel(t, second),
          todayA: today(first),
          todayB: today(second),
          targetA: target(first),
          targetB: target(second),
        })
      : first
        ? t('onboarding.result.summaryOne', {
            area: areaLabel(t, first),
            today: today(first),
            target: target(first),
          })
        : null;

  const toggle = (id: string) => {
    void useOnbDraft.getState().patch((d) => {
      if (!d.plan) return d;
      const on = d.plan.ticked.includes(id);
      // The draft's rules keep the ticked ids in the list's order.
      const next = on ? d.plan.ticked.filter((x) => x !== id) : [...d.plan.ticked, id];
      return { ...d, plan: { offered: d.plan.offered, ticked: next } };
    });
  };

  const swap = (id: string, other: string) => {
    void useOnbDraft.getState().patch((d) => {
      if (!d.plan || !d.plan.offered.includes(id) || d.plan.offered.includes(other)) return d;
      // In place; a ticked card stays ticked.
      const replace = (x: string) => (x === id ? other : x);
      return { ...d, plan: { offered: d.plan.offered.map(replace), ticked: d.plan.ticked.map(replace) } };
    });
  };

  // "Adjust later" continues with the list exactly as shown: the same move as the primary button.
  const onContinue = () => {
    if (useOnbDraft.getState().draft?.plan) nav.next();
  };

  return (
    <OnbScreen
      screen="result"
      title={t('onboarding.result.title')}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <View style={styles.footer}>
          <OnbFooter
            primary={{
              label:
                ticked.length > 0
                  ? t('onboarding.result.start', { count: ticked.length })
                  : t('onboarding.result.startEmpty'),
              onPress: onContinue,
              disabled: !hasPlan,
            }}
            noteAbove={hasPlan && ticked.length === 0 ? t('onboarding.result.noneTicked') : undefined}
            link={{ label: t('onboarding.result.later'), onPress: onContinue }}
          />
          <Text style={styles.small}>{t('onboarding.result.laterNote')}</Text>
        </View>
      }
    >
      <OnbHex
        ratings={ratings}
        targets={targets}
        highlight={chosen}
        labels
        size={220}
        idSuffix="onb-result"
      />

      {summary ? <Text style={styles.summary}>{summary}</Text> : null}

      {hasPlan ? (
        <View style={styles.list}>
          <View style={styles.listHead}>
            <Text style={styles.listTitle} accessibilityRole="header">
              {t('onboarding.result.listTitle', { count: ticked.length })}
            </Text>
            {ticked.length >= 2 ? (
              <Text style={styles.small}>{t('onboarding.result.oneIsEnough')}</Text>
            ) : null}
          </View>

          {offered.map((id) => {
            const practice = practiceById(id);
            if (!practice) return null;
            const other = swapTarget(id, offered);
            const area = areaLabel(t, practice.area);
            return (
              <OnbPracticeCard
                key={id}
                practice={practice}
                // Computed here, so a practice swapped in by hand gets its own reason.
                reason={reasonFor(id, reasonInput)}
                reasonParams={{ area, sub: subLabel(t, practice.sub) }}
                ticked={ticked.includes(id)}
                onToggle={() => toggle(id)}
                chosen={chosen.includes(practice.area)}
                swapLabel={t('onboarding.a11y.swap', {
                  title: t(`onboarding.practices.${id}.title`),
                  area,
                })}
                onSwap={other ? () => swap(id, other) : undefined}
              />
            );
          })}
        </View>
      ) : null}
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="result" {...props} />;
}

const styles = StyleSheet.create({
  footer: {
    alignSelf: 'stretch',
    gap: tokens.space[1],
  },
  summary: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 23,
    color: tokens.text.base,
    textAlign: 'center',
  },
  list: {
    alignSelf: 'stretch',
    gap: tokens.space[3],
  },
  listHead: {
    alignItems: 'center',
    gap: tokens.space[1],
  },
  listTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    lineHeight: 26,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  small: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
