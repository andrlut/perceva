import { useRouter, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { PercevaGlyph } from '@/components/PercevaGlyph';
import { OnbSubtitle, OnbTitle } from '@/components/tour/OnboardingKit';
import { useT } from '@/lib/i18n';
import { isOnOrBefore, localDateKey } from '@/lib/onboarding/core/dates';
import { useDevOverride } from '@/lib/onboarding/devOverrides';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbFromWeb, onbStep } from '@/lib/onboarding/events';
import { ONB_SEASON_UNTIL } from '@/lib/onboarding/flags';
import { useOnbFlowCtx, useOnbNav } from '@/lib/onboarding/nav';
import { supabase } from '@/lib/supabase';
import { tokens } from '@/theme';

/**
 * /comeco/welcome — screen 1. No progress bar and no way back: the only
 * moves are "start" and "I already have an account".
 *
 * There is usually no draft yet; "start" creates it. Two cases arrive with
 * one already made by the gate: ratings that came with the install from the
 * website (other body and button), and an account created from the login
 * screen while the flow continues (the link then signs out instead).
 */
export default function OnbWelcomeScreen() {
  const { t } = useT();
  const router = useRouter();
  const nav = useOnbNav('welcome');
  const { hasSession } = useOnbFlowCtx();
  const fromSite = useOnbDraft((s) => s.draft?.fromSite ?? false);
  const forcedToday = useDevOverride('today');
  const [today] = useState(() => localDateKey(new Date()));
  const inSeason = isOnOrBefore(forcedToday ?? today, ONB_SEASON_UNTIL);
  const [starting, setStarting] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    onbStep('welcome');
  }, []);

  useEffect(() => {
    if (fromSite) onbFromWeb();
  }, [fromSite]);

  const { next } = nav;
  const onStart = () => {
    if (starting) return;
    setStarting(true);
    // `start` does nothing when a draft exists; `next` reads the draft it left.
    void useOnbDraft
      .getState()
      .start()
      .then(next, () => {})
      .finally(() => setStarting(false));
  };

  const onHaveAccount = () => {
    // A push, so that the login screen's back returns here.
    router.push({ pathname: '/login', params: { onb: 'login' } });
  };

  // The way out for an account made by accident under "I already have an
  // account". The draft stays bound to it; the gate shows the login screen.
  const onOtherAccount = () => {
    if (leaving) return;
    setLeaving(true);
    void supabase.auth
      .signOut()
      .then(
        () => {},
        () => {},
      )
      .finally(() => setLeaving(false));
  };

  return (
    <OnbScreen
      screen="welcome"
      halo
      onBack={null}
      footer={
        <OnbFooter
          primary={{
            label: t(fromSite ? 'onboarding.welcome.fromSite.start' : 'onboarding.welcome.start'),
            onPress: onStart,
            busy: starting,
          }}
          link={
            hasSession
              ? { label: t('onboarding.welcome.otherAccount'), onPress: onOtherAccount }
              : { label: t('onboarding.welcome.haveAccount'), onPress: onHaveAccount }
          }
        />
      }
    >
      <View style={styles.body}>
        <PercevaGlyph size={96} bare={false} palette="gilded" idSuffix="onb-welcome" />
        <View style={styles.texts}>
          {inSeason ? <Text style={styles.season}>{t('onboarding.welcome.season')}</Text> : null}
          <OnbTitle>{t('onboarding.welcome.title')}</OnbTitle>
          <OnbSubtitle>
            {t(fromSite ? 'onboarding.welcome.fromSite.body' : 'onboarding.welcome.body')}
          </OnbSubtitle>
        </View>
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="welcome" {...props} />;
}

const styles = StyleSheet.create({
  body: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[6],
  },
  texts: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  season: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
    color: tokens.brand.violet2,
  },
});
