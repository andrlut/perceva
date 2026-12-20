import { Redirect, useRouter, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbHex } from '@/components/onboarding/OnbHex';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT, type TranslateOptions } from '@/lib/i18n';
import { allEqual, lowestAreas, ratingsComplete } from '@/lib/onboarding/core/draft';
import { mirrorLines, type MirrorLine } from '@/lib/onboarding/core/mirror';
import type { AreaId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { areaLabel, fmtScore } from '@/lib/onboarding/format';
import { ONB_RESOLVER_HREF, onbHref, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

const NO_RATINGS: Partial<Record<AreaId, number>> = {};

/**
 * /comeco/mirror — screen 4: the hexagon of the six ratings and two or
 * three sentences about it. The rules that pick the sentences live in
 * `core/mirror.ts`; this screen only turns ids into names and numbers into
 * text. It writes nothing.
 */
export default function OnbMirrorScreen() {
  const { t } = useT();
  const router = useRouter();
  const nav = useOnbNav('mirror');
  const hasDraft = useOnbDraft((s) => s.draft !== null);
  const ratings = useOnbDraft((s) => s.draft?.ratings) ?? NO_RATINGS;
  const fromSite = useOnbDraft((s) => s.draft?.fromSite ?? false);
  // Once a rating was changed in the app they are no longer "the ratings you gave on the site".
  const siteEdited = useOnbDraft((s) => s.draft?.siteEdited ?? false);
  const complete = ratingsComplete({ ratings });

  useEffect(() => {
    if (complete) onbStep('mirror');
  }, [complete]);

  if (!hasDraft) return <Redirect href={ONB_RESOLVER_HREF} />;
  // Straight to the screen that asks for them: the resolver would send a
  // draft saved at `mirror` right back here.
  if (!complete) return <Redirect href={onbHref('ratings')} />;

  const sentence = (line: MirrorLine): string => {
    const params: TranslateOptions = {};
    for (const [name, raw] of Object.entries(line.params ?? {})) {
      // `a` and `b` are area ids, `score` a rating, `n` a count of areas.
      if (name === 'a' || name === 'b') params[name] = areaLabel(t, raw as AreaId);
      else if (name === 'score' && typeof raw === 'number') params[name] = fmtScore(raw);
      else params[name] = raw;
    }
    return t(`onboarding.mirror.${line.key}`, params);
  };

  return (
    <OnbScreen
      screen="mirror"
      title={t('onboarding.mirror.title')}
      lead={fromSite && !siteEdited ? t('onboarding.mirror.fromSite') : undefined}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter
          primary={{ label: t('onboarding.shared.continue'), onPress: nav.next }}
          link={
            fromSite
              ? {
                  label: t('onboarding.mirror.edit'),
                  // Not a move of the flow: from the ratings, "continue" comes back here.
                  onPress: () => router.replace(onbHref('ratings')),
                }
              : undefined
          }
        />
      }
    >
      <OnbHex
        ratings={ratings}
        highlight={allEqual(ratings) ? undefined : lowestAreas(ratings)}
        labels
        size={260}
        idSuffix="onb-mirror"
      />
      <View style={styles.lines}>
        {mirrorLines(ratings).map((line) => (
          <Text key={line.key} style={styles.line}>
            {sentence(line)}
          </Text>
        ))}
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="mirror" {...props} />;
}

const styles = StyleSheet.create({
  lines: {
    alignSelf: 'stretch',
    gap: tokens.space[3],
  },
  line: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 23,
    color: tokens.text.base,
    textAlign: 'center',
  },
});
