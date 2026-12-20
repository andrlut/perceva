import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OnbChoiceList, type OnbChoiceOption } from '@/components/onboarding/OnbChoiceList';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import type { CountId, RhythmId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import { ONB_RESOLVER_HREF, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

const RHYTHMS: readonly RhythmId[] = ['early', 'lunch', 'lateAfternoon', 'night', 'varies'];

type CountKey = 'c1' | 'c3' | 'c5';
const COUNTS: readonly { key: CountKey; value: CountId }[] = [
  { key: 'c1', value: 1 },
  { key: 'c3', value: 3 },
  { key: 'c5', value: 5 },
];

/**
 * /comeco/rhythm — screen 9: the part of the day that usually has some room,
 * and how many practices to start with. Nothing is chosen for the person;
 * only "3" carries the "suggested" tag. This screen asks for no permission
 * and switches nothing on.
 */
export default function OnbRhythmScreen() {
  const { t } = useT();
  const nav = useOnbNav('rhythm');
  const hasDraft = useOnbDraft((s) => s.draft !== null);
  const rhythm = useOnbDraft((s) => s.draft?.rhythm ?? null);
  const count = useOnbDraft((s) => s.draft?.count ?? null);

  useEffect(() => {
    if (hasDraft) onbStep('rhythm');
  }, [hasDraft]);

  if (!hasDraft) return <Redirect href={ONB_RESOLVER_HREF} />;

  const title = t('onboarding.rhythm.title');
  const countTitle = t('onboarding.rhythm.countTitle');

  const rhythmOptions: OnbChoiceOption<RhythmId>[] = RHYTHMS.map((id) => ({
    id,
    label: t(`onboarding.rhythm.options.${id}.label`),
    note: t(`onboarding.rhythm.options.${id}.desc`),
  }));
  const countOptions: OnbChoiceOption<CountKey>[] = COUNTS.map(({ key }) => ({
    id: key,
    label: t(`onboarding.rhythm.counts.${key}.label`),
    note: t(`onboarding.rhythm.counts.${key}.desc`),
    tag: key === 'c3' ? t('onboarding.rhythm.suggested') : undefined,
  }));

  return (
    <OnbScreen
      screen="rhythm"
      title={title}
      onBack={nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter
          primary={{
            label: t('onboarding.rhythm.next'),
            onPress: nav.next,
            disabled: rhythm === null || count === null,
          }}
        />
      }
    >
      <View style={styles.block}>
        <OnbChoiceList
          options={rhythmOptions}
          value={rhythm}
          onChange={(id) => {
            void useOnbDraft.getState().patch((d) => ({ ...d, rhythm: id }));
          }}
          a11yLabel={title}
        />
        <Text style={styles.note}>{t('onboarding.rhythm.note')}</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.subtitle} accessibilityRole="header">
          {countTitle}
        </Text>
        <OnbChoiceList
          options={countOptions}
          value={COUNTS.find((c) => c.value === count)?.key ?? null}
          onChange={(key) => {
            const picked = COUNTS.find((c) => c.key === key);
            if (!picked) return;
            void useOnbDraft.getState().patch((d) => ({ ...d, count: picked.value }));
          }}
          a11yLabel={countTitle}
        />
        <Text style={styles.note}>{t('onboarding.rhythm.countNote')}</Text>
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="rhythm" {...props} />;
}

const styles = StyleSheet.create({
  block: {
    alignSelf: 'stretch',
    gap: tokens.space[3],
  },
  subtitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    lineHeight: 26,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  note: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
