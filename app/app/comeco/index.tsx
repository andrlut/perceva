import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenBackground } from '@/components/ScreenBackground';
import {
  ONB_BTN_GAP,
  OnbPrimaryButton,
  OnbSecondaryButton,
  OnbSubtitle,
  OnbTitle,
} from '@/components/tour/OnboardingKit';
import { useAuthUser } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { resumeScreen } from '@/lib/onboarding/core/machine';
import { useOnbDevice } from '@/lib/onboarding/device';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { ONB_RESUME_CARD_AFTER_MS } from '@/lib/onboarding/flags';
import { onbHref, useOnbFlowCtx } from '@/lib/onboarding/nav';
import { checkReferrerOnce } from '@/lib/onboarding/referrer';
import { tokens } from '@/theme';

/**
 * /comeco — the resolver. It shows no screen of its own: it reads the draft
 * and the device record and sends the person to the screen where they
 * stopped (or to the first one). The gate opens it; nothing else links here.
 *
 * Two things can hold it for a moment. On a fresh Android install it waits
 * (at most ONB_REFERRER_TIMEOUT_MS, on a blank the colour of the splash) for
 * the ratings the website may have sent with the install, so the welcome
 * screen opens already knowing them. And a person who comes back to an
 * unfinished draft after more than 30 minutes is asked whether to continue
 * or start over; a reload caused by an update or a theme change is under
 * that and asks nothing.
 */
export default function ComecoResolver() {
  const { t } = useT();
  const { userId, ready: authReady } = useAuthUser();
  const ctx = useOnbFlowCtx();
  const deviceStatus = useOnbDevice((s) => s.status);
  const device = useOnbDevice((s) => s.device);
  const draftStatus = useOnbDraft((s) => s.status);
  const draft = useOnbDraft((s) => s.draft);
  /** null until the stores are read and the referrer was looked at. */
  const [entry, setEntry] = useState<{ askResume: boolean } | null>(null);
  const [answered, setAnswered] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const loaded = authReady && deviceStatus === 'ready' && draftStatus === 'ready';
  const entered = entry !== null;

  // The gate already started both loads; this covers a route opened by hand in a dev build.
  useEffect(() => {
    void useOnbDevice.getState().load();
    void useOnbDraft.getState().load();
  }, []);

  useEffect(() => {
    if (!loaded || entered) return;
    let alive = true;
    void (async () => {
      const d = useOnbDevice.getState().device;
      const signedIn = userId !== null;
      // The site's ratings, read at most once per install, before any draft exists.
      if (
        Platform.OS === 'android' &&
        d?.variant === 'new' &&
        d.referrer === null &&
        !signedIn &&
        !useOnbDraft.getState().draft
      ) {
        const ratings = await checkReferrerOnce();
        if (ratings) await useOnbDraft.getState().start(ratings);
      }
      const stored = useOnbDraft.getState().draft;
      const askResume =
        !signedIn &&
        !!stored &&
        stored.screen !== 'welcome' &&
        Date.now() - Date.parse(stored.updatedAt) > ONB_RESUME_CARD_AFTER_MS;
      if (alive) setEntry({ askResume });
    })();
    return () => {
      alive = false;
    };
  }, [loaded, entered, userId]);

  if (!loaded || !entry) return <View style={styles.blank} />;

  const post = device?.post && device.post.uid === userId ? device.post.screen : null;
  // A draft bound to another account is treated as absent: never shown, never sent, never deleted.
  const mine = draft && (draft.account.uid === null || draft.account.uid === userId) ? draft : null;
  // Signed in with someone else's draft and nothing of this account pending: the gate takes the person home.
  if (userId !== null && draft && !mine && !post) return <View style={styles.blank} />;

  if (entry.askResume && !answered && mine && userId === null) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenBackground>
          <View style={styles.body}>
            <OnbTitle>{t('onboarding.shared.resume.title')}</OnbTitle>
            <OnbSubtitle>{t('onboarding.shared.resume.body')}</OnbSubtitle>
          </View>
          <View style={styles.footer}>
            <OnbPrimaryButton
              label={t('onboarding.shared.resume.continue')}
              onPress={() => setAnswered(true)}
              disabled={restarting}
            />
            <OnbSecondaryButton
              label={t('onboarding.shared.resume.restart')}
              busy={restarting}
              disabled={restarting}
              onPress={() => {
                setRestarting(true);
                void useOnbDraft
                  .getState()
                  .reset()
                  .then(() => setAnswered(true));
              }}
            />
          </View>
        </ScreenBackground>
      </SafeAreaView>
    );
  }

  return <Redirect href={onbHref(resumeScreen(mine, ctx, post))} />;
}

/**
 * A render error here must not lock the flow: the same generic text as the
 * old tour's boundary, and one button that tries again. It never touches the
 * draft and never leaves the flow.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useT();

  useEffect(() => {
    console.warn('[onboarding] resolver failed:', error);
  }, [error]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.body}>
        <Text style={styles.errorTitle} accessibilityRole="header">
          {t('tour.errors.screenTitle')}
        </Text>
      </View>
      <View style={styles.footer}>
        <OnbPrimaryButton label={t('common.retry')} icon="refresh" onPress={() => void retry()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: tokens.bg.base },
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[6],
  },
  footer: {
    gap: ONB_BTN_GAP,
    paddingHorizontal: tokens.space[5],
    paddingBottom: tokens.space[4],
  },
  errorTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    lineHeight: 26,
    color: tokens.text.hi,
    textAlign: 'center',
  },
});
