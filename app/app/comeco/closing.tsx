import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OnbChecklist, type OnbChecklistRow } from '@/components/onboarding/OnbChecklist';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useAuthUser } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { LETTER_ENABLED, LETTER_OPENS_ON, LETTER_WRITE_UNTIL } from '@/lib/letter';
import { localDateKey } from '@/lib/onboarding/core/dates';
import type { OnbDevice } from '@/lib/onboarding/core/types';
import { useDevOverride } from '@/lib/onboarding/devOverrides';
import { useOnbDevice } from '@/lib/onboarding/device';
import { onbDone, onbStep } from '@/lib/onboarding/events';
import { areaLabel } from '@/lib/onboarding/format';
import { ONB_RESOLVER_HREF, useOnbNav } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

type Post = NonNullable<OnbDevice['post']>;

/**
 * Which "next step" row to show. The two rows that say "tomorrow" (`plan`,
 * `none`) are only used when a saved practice is really open tomorrow;
 * otherwise `later` stands in. `behind` names an area, and there is none when
 * the account's own data was kept.
 */
function nextStepKey(post: Post): 'plan' | 'quitApps' | 'understand' | 'behind' | 'looking' | 'none' | 'later' {
  let key: NonNullable<Post['motive']> | 'none' = post.motive ?? 'none';
  if (key === 'behind' && post.area === null) key = 'none';
  if ((key === 'plan' || key === 'none') && !post.opensTomorrow) return 'later';
  return key;
}

/**
 * /comeco/closing: the last screen. A list of what is done and what comes
 * next (information only, nothing to tap), where to redo the ratings, one
 * plain Premium line, and the only button. The button ends the flow on the
 * device record; leaving is the gate's job (it stamps the old tour first,
 * then opens the app).
 */
export default function ClosingScreen() {
  const { t } = useT();
  const { userId, ready: authReady } = useAuthUser();
  const deviceStatus = useOnbDevice((s) => s.status);
  const device = useOnbDevice((s) => s.device);
  const forcedPost = useDevOverride('post');
  const forcedToday = useDevOverride('today');

  const [deviceToday] = useState(() => localDateKey(new Date()));
  const [busy, setBusy] = useState(false);
  /** The record as it was when the button was pressed: ending the flow clears it. */
  const [held, setHeld] = useState<Post | null>(null);

  // Once the flow is ending there is no screen to go back to.
  const swallowBack = useCallback(() => busy, [busy]);
  const nav = useOnbNav('closing', { onBack: swallowBack });

  const stored = device?.post && device.post.uid === userId ? device.post : null;
  const post = forcedPost ?? stored ?? held;
  const real = post !== null && forcedPost === null;

  useEffect(() => {
    if (real) onbStep('closing');
  }, [real]);

  const enter = async () => {
    // The dev panel's forced record has nothing to end.
    if (busy || !stored || forcedPost) return;
    setBusy(true);
    setHeld(stored);
    onbDone(stored.kept);
    await useOnbDevice.getState().finish();
  };

  if (!forcedPost && (!authReady || deviceStatus !== 'ready')) return <View style={styles.blank} />;
  if (!post) return busy ? <View style={styles.blank} /> : <Redirect href={ONB_RESOLVER_HREF} />;

  const today = forcedToday ?? deviceToday;
  const letterOpen = LETTER_ENABLED && today >= LETTER_OPENS_ON && today <= LETTER_WRITE_UNTIL;
  const next = nextStepKey(post);
  const motive = post.motive ?? 'none';

  const rows: OnbChecklistRow[] = [
    // Done also when the account's own data was kept: the person did rate the areas.
    { label: t('onboarding.closing.list.ratings'), done: true },
    post.voted
      ? { label: t('onboarding.closing.list.voteDone'), done: true }
      : { label: t('onboarding.closing.list.voteTodo'), done: false },
    {
      label:
        next === 'behind' && post.area !== null
          ? t('onboarding.closing.list.next.behind', { area: areaLabel(t, post.area) })
          : t(`onboarding.closing.list.next.${next}`),
      done: false,
    },
    ...(letterOpen ? [{ label: t('onboarding.closing.list.letter'), done: false }] : []),
    { label: t('onboarding.closing.list.connector'), done: false },
  ];

  return (
    <OnbScreen
      screen="closing"
      title={t('onboarding.closing.title')}
      onBack={!busy && nav.canGoBack ? nav.back : null}
      footer={
        <OnbFooter primary={{ label: t('onboarding.closing.enter'), onPress: () => void enter(), busy }} />
      }
    >
      <View style={styles.intro}>
        {/* "Tomorrow, tick again": only when a saved practice is open tomorrow and the first one was really marked. */}
        {post.opensTomorrow && post.voted ? (
          <Text style={styles.tomorrow}>{t('onboarding.closing.tomorrow')}</Text>
        ) : null}
        <Text style={styles.body}>{t('onboarding.closing.body')}</Text>
      </View>
      {post.voteDropped ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{t('onboarding.closing.voteDropped')}</Text>
        </View>
      ) : null}
      <OnbChecklist rows={rows} />
      <View style={styles.small}>
        <Text style={styles.smallText}>{t('onboarding.closing.redo')}</Text>
        <Text style={styles.smallText}>{t(`onboarding.closing.premium.${motive}`)}</Text>
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="closing" {...props} />;
}

const styles = StyleSheet.create({
  blank: {
    flex: 1,
    backgroundColor: tokens.bg.base,
  },
  intro: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  tomorrow: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    lineHeight: 24,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  body: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    color: tokens.text.base,
    textAlign: 'center',
  },
  notice: {
    alignSelf: 'stretch',
    padding: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  noticeText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.hi,
  },
  small: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  smallText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
});
