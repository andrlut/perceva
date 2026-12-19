import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { OnbChoiceList, type OnbChoiceOption } from '@/components/onboarding/OnbChoiceList';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import { isOnOrBefore, localDateKey } from '@/lib/onboarding/core/dates';
import type { MotiveId } from '@/lib/onboarding/core/types';
import { useDevOverride } from '@/lib/onboarding/devOverrides';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { ONB_SEASON_UNTIL } from '@/lib/onboarding/flags';
import { ONB_RESOLVER_HREF, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

const MOTIVES: readonly MotiveId[] = ['plan', 'quitApps', 'understand', 'behind', 'looking'];

/**
 * /comeco/motive — screen 2: what brought the person here. One answer is
 * required and there is no skip. The answer only changes the wording of a
 * few later screens (and "just looking" skips the two optional ones); it is
 * never sent anywhere, not even inside an event.
 */
export default function OnbMotiveScreen() {
  const { t } = useT();
  const nav = useOnbNav('motive');
  const hasDraft = useOnbDraft((s) => s.draft !== null);
  const motive = useOnbDraft((s) => s.draft?.motive ?? null);
  const forcedToday = useDevOverride('today');
  const [today] = useState(() => localDateKey(new Date()));
  // "Start the year with a plan" is only true around the new year.
  const inSeason = isOnOrBefore(forcedToday ?? today, ONB_SEASON_UNTIL);

  useEffect(() => {
    if (hasDraft) onbStep('motive');
  }, [hasDraft]);

  if (!hasDraft) return <Redirect href={ONB_RESOLVER_HREF} />;

  const options: OnbChoiceOption<MotiveId>[] = MOTIVES.map((id) => ({
    id,
    label: t(`onboarding.motive.options.${id === 'plan' && !inSeason ? 'planOffSeason' : id}`),
  }));
  const title = t('onboarding.motive.title');

  return (
    <OnbScreen
      screen="motive"
      title={title}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter
          primary={{ label: t('onboarding.shared.continue'), onPress: nav.next, disabled: motive === null }}
        />
      }
    >
      <OnbChoiceList
        options={options}
        value={motive}
        onChange={(id) => {
          void useOnbDraft.getState().patch((d) => ({ ...d, motive: id }));
        }}
        a11yLabel={title}
      />
      <Text style={styles.note}>{t('onboarding.motive.note')}</Text>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="motive" {...props} />;
}

const styles = StyleSheet.create({
  note: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
