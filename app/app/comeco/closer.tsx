import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { OnbChoiceList, type OnbChoiceOption } from '@/components/onboarding/OnbChoiceList';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import { closerArea } from '@/lib/onboarding/core/draft';
import { isApplicable } from '@/lib/onboarding/core/machine';
import { SUBS_BY_AREA, type SubId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbAnswer } from '@/lib/onboarding/events';
import { areaLabel, subLabel } from '@/lib/onboarding/format';
import { ONB_RESOLVER_HREF, useOnbFlowCtx, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

type Choice = SubId | 'both';

/**
 * /comeco/closer — screen 5, optional: which half of the lowest area weighs
 * more. Not shown on the short path nor when the six ratings are equal
 * (there is no lowest area then).
 *
 * The choice is written only on "continue"; "skip" writes that there is no
 * answer. This screen is never counted as seen and a skip is never reported:
 * either would give away the answer of screen 2.
 */
export default function OnbCloserScreen() {
  const { t } = useT();
  const nav = useOnbNav('closer');
  const ctx = useOnbFlowCtx();
  const draft = useOnbDraft((s) => s.draft);
  // A stored answer always belongs to the current lowest area (the draft's own rules drop it otherwise).
  const [choice, setChoice] = useState<Choice | null>(
    () => useOnbDraft.getState().draft?.closer?.choice ?? null,
  );

  // The resolver moves on to the next screen that applies.
  if (!draft || !isApplicable('closer', draft, ctx)) return <Redirect href={ONB_RESOLVER_HREF} />;

  const area = closerArea(draft.ratings);
  const areaName = areaLabel(t, area);
  const title = t('onboarding.closer.title', { area: areaName });

  const options: OnbChoiceOption<Choice>[] = [
    ...SUBS_BY_AREA[area].map((sub) => ({
      id: sub,
      label: subLabel(t, sub),
      note: t(`subs.${sub}.summary`),
    })),
    { id: 'both', label: t('onboarding.closer.both') },
  ];

  const onContinue = () => {
    if (choice === null) return;
    void useOnbDraft.getState().patch((d) => ({ ...d, closer: { area, choice } }));
    onbAnswer('closer', 'answered');
    nav.next();
  };

  const onSkip = () => {
    void useOnbDraft.getState().patch((d) => ({ ...d, closer: null }));
    nav.next();
  };

  return (
    <OnbScreen
      screen="closer"
      title={title}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter
          primary={{ label: t('onboarding.shared.continue'), onPress: onContinue, disabled: choice === null }}
          link={{ label: t('onboarding.shared.skip'), onPress: onSkip }}
        />
      }
    >
      <OnbChoiceList options={options} value={choice} onChange={setChoice} a11yLabel={title} />
      <Text style={styles.note}>
        {draft.ratings[area] === 0
          ? t('onboarding.closer.noteZero', { area: areaName })
          : t('onboarding.closer.note')}
      </Text>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="closer" {...props} />;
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
