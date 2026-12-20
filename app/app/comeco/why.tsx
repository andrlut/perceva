import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { OnbSubtitle, OnbTitle } from '@/components/tour/OnboardingKit';
import { useT } from '@/lib/i18n';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { ONB_RESOLVER_HREF, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

/**
 * /comeco/why — screen 8: why nothing resets here. One line that answers
 * what the person said on screen 2 (left out when there is no answer), the
 * study with its caveat, and what the app does because of it. Asks nothing
 * and writes nothing.
 */
export default function OnbWhyScreen() {
  const { t } = useT();
  const nav = useOnbNav('why');
  const hasDraft = useOnbDraft((s) => s.draft !== null);
  const motive = useOnbDraft((s) => s.draft?.motive ?? null);

  useEffect(() => {
    if (hasDraft) onbStep('why');
  }, [hasDraft]);

  if (!hasDraft) return <Redirect href={ONB_RESOLVER_HREF} />;

  return (
    <OnbScreen
      screen="why"
      onBack={nav.canGoBack ? nav.back : null}
      footer={<OnbFooter primary={{ label: t('onboarding.shared.continue'), onPress: nav.next }} />}
    >
      {/* The line about the person comes before the title, so the header is drawn here. */}
      <View style={styles.header}>
        {motive ? <OnbSubtitle>{t(`onboarding.why.lead.${motive}`)}</OnbSubtitle> : null}
        <OnbTitle>{t('onboarding.why.title')}</OnbTitle>
      </View>
      <View style={styles.card}>
        <Text style={styles.study}>{t('onboarding.why.study')}</Text>
      </View>
      <Text style={styles.product}>{t('onboarding.why.product')}</Text>
      <Text style={styles.sources}>{t('onboarding.why.sources')}</Text>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="why" {...props} />;
}

const styles = StyleSheet.create({
  header: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  card: {
    alignSelf: 'stretch',
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[4],
  },
  study: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 24,
    color: tokens.text.base,
  },
  product: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 17,
    lineHeight: 24,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  sources: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
