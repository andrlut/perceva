import { useIsFocused } from '@react-navigation/native';
import { Redirect, useFocusEffect, useRouter, type ErrorBoundaryProps } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AppleSignInButton } from '@/components/auth/AppleSignInButton';
import { OnbConsentLine } from '@/components/onboarding/OnbConsentLine';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbHex } from '@/components/onboarding/OnbHex';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import {
  ONB_BTN_GAP,
  OnbPrimaryButton,
  OnbSecondaryButton,
  OnbTextButton,
} from '@/components/tour/OnboardingKit';
import { localizeAuthError, signInWithGoogle } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { accountButtons } from '@/lib/onboarding/core/machine';
import type { OnbDraft } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbStep } from '@/lib/onboarding/events';
import {
  ARRIVAL_GUARD_MS,
  ONB_RESOLVER_HREF,
  onbHref,
  useOnbFlowCtx,
  useOnbNav,
} from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

/**
 * Screen 11, shown after the first vote: create the account that keeps what
 * the person built. Nothing is sent from here. The sign-in itself is the
 * Apple button's, Google's, or the login screen's (pushed on top, so back
 * returns here); once a session exists the save step takes over.
 */

/**
 * Under this height (in points at the default text size) the buttons leave
 * the fixed footer and scroll with the page, right under the hexagon: on a
 * small phone, or with large text, a footer holding up to three buttons and
 * the consent sentence would leave no room for the page itself.
 */
const FIXED_FOOTER_MIN_HEIGHT = 640;

const NO_RATINGS: OnbDraft['ratings'] = {};

/** A failed Google sign-in that was the connection, not Google or the account. */
function isNetworkFailure(text: string | undefined): boolean {
  if (!text) return false;
  // '7' is Play Services' NETWORK_ERROR status, which arrives as the bare code.
  return text === '7' || /network|failed to fetch|AuthRetryableFetchError/i.test(text);
}

/** The last sign-in button pressed. The save step reads the real method from the session. */
function rememberMethod(method: NonNullable<OnbDraft['account']['method']>): void {
  void useOnbDraft.getState().patch((d) => ({ ...d, account: { ...d.account, method } }));
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="account" {...props} />;
}

export default function AccountScreen() {
  const status = useOnbDraft((s) => s.status);
  const hasDraft = useOnbDraft((s) => s.draft !== null);
  // The stored draft is still being read (a reload on this URL): decide nothing yet.
  if (status !== 'ready') return null;
  // Nothing to keep: the resolver decides where this person goes.
  if (!hasDraft) return <Redirect href={ONB_RESOLVER_HREF} />;
  return <Account />;
}

function Account() {
  const router = useRouter();
  const { t } = useT();
  const nav = useOnbNav('account');
  const ctx = useOnbFlowCtx();
  const focused = useIsFocused();
  const { height, fontScale } = useWindowDimensions();

  const ratings = useOnbDraft((s) => s.draft?.ratings ?? NO_RATINGS);
  const voted = useOnbDraft((s) => s.draft?.vote?.outcome === 'done');
  const ticked = useOnbDraft((s) => s.draft?.plan?.ticked.length ?? 0);
  const rhythm = useOnbDraft((s) => s.draft?.rhythm ?? null);
  const hasSentence = useOnbDraft((s) => {
    const norte = s.draft?.norte;
    return !!norte && norte.areas.some((a) => (norte.want[a] ?? '').trim().length > 0);
  });

  const [appleBusy, setAppleBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const busy = appleBusy || googleBusy;
  const [offline, setOffline] = useState(false);

  // Presses in the first moments after the screen takes focus are dropped: the
  // second tap of a double tap on the previous screen (or on the login
  // screen's back link) would otherwise land on a button here. Done with
  // pointer events because Apple's button takes no press handler from outside.
  const [armed, setArmed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => setArmed(true), ARRIVAL_GUARD_MS);
      return () => {
        clearTimeout(timer);
        setArmed(false);
      };
    }, []),
  );

  useEffect(() => {
    onbStep('account');
    const store = useOnbDraft.getState();
    const pending = store.draft?.account.pendingEmail ?? null;
    void store.patch((d) => (d.account.reached ? d : { ...d, account: { ...d.account, reached: true } }));
    // A sign-up waits for its code (the app was closed in between): straight
    // back to the code step, once.
    if (pending) router.push({ pathname: '/login', params: { onb: 'signup' } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A session exists, or appeared while this screen is in front (Apple, Google):
  // on to the save step. Under the login screen this does nothing: the gate
  // dismisses login and opens the resolver, which ends at the same step.
  const hasSession = ctx.hasSession;
  useEffect(() => {
    if (hasSession && focused) router.replace(onbHref('save'));
  }, [hasSession, focused, router]);

  // Apple's button runs its own sign-in and shows its own failures; closing
  // the sheet shows nothing. All this screen learns is that it started.
  const handleAppleBusy = useCallback((value: boolean) => {
    setAppleBusy(value);
    if (!value) return;
    setOffline(false);
    rememberMethod('apple');
  }, []);

  const handleGoogle = async () => {
    if (busy) return;
    setOffline(false);
    rememberMethod('google');
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      switch (result.type) {
        case 'success':
        case 'cancelled':
        case 'in_progress':
          // Success: the session effect above moves on. Cancel and a double
          // tap are non-events.
          return;
        case 'play_services_unavailable':
          Alert.alert(t('auth.google.failed'), t('auth.google.playServices'));
          return;
        case 'supabase_error':
          if (isNetworkFailure(result.error.name) || isNetworkFailure(result.error.message)) {
            setOffline(true);
            return;
          }
          Alert.alert(t('auth.google.failed'), localizeAuthError(result.error, t));
          return;
        case 'developer_error':
          Alert.alert(t('auth.google.failed'), t('auth.google.developerError'));
          return;
        default:
          if (isNetworkFailure(result.detail)) {
            setOffline(true);
            return;
          }
          Alert.alert(
            t('auth.google.failed'),
            t('auth.google.failedBody') + (result.detail ? `\n\n(${result.detail})` : ''),
          );
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleEmail = () => {
    setOffline(false);
    rememberMethod('email');
    router.push({ pathname: '/login', params: { onb: 'signup' } });
  };

  const handleHaveAccount = () => {
    setOffline(false);
    router.push({ pathname: '/login', params: { onb: 'login' } });
  };

  const buttons = accountButtons(ctx);
  const emailLabel = t('onboarding.account.email');

  const actions = (
    <View style={[styles.actions, !armed && styles.inert]}>
      {offline ? (
        <Text style={styles.offline} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {t('onboarding.account.offline')}
        </Text>
      ) : null}
      {buttons.includes('apple') ? (
        // On web the real button never draws; the look-alike is for the dev
        // panel's forced iPhone layout only. A connection that dropped during
        // the sign-in shows the line above instead of the button's alert.
        <AppleSignInButton
          disabled={googleBusy}
          onBusyChange={handleAppleBusy}
          onNetworkError={() => setOffline(true)}
          previewOnWeb
        />
      ) : null}
      {buttons.includes('google') ? (
        <OnbPrimaryButton
          label={t('auth.google.continue')}
          icon="logo-google"
          onPress={() => {
            void handleGoogle();
          }}
          busy={googleBusy}
          disabled={busy}
        />
      ) : null}
      {buttons[0] === 'email' ? (
        <OnbPrimaryButton label={emailLabel} onPress={handleEmail} disabled={busy} />
      ) : (
        <OnbSecondaryButton label={emailLabel} onPress={handleEmail} disabled={busy} />
      )}
      <OnbTextButton
        label={t('onboarding.account.haveAccount')}
        onPress={handleHaveAccount}
        disabled={busy}
      />
      <OnbConsentLine />
    </View>
  );

  const inline = height / Math.max(1, fontScale) < FIXED_FOOTER_MIN_HEIGHT;

  const saved = [
    t('onboarding.account.saved.ratings'),
    t(hasSentence ? 'onboarding.account.saved.norte' : 'onboarding.account.saved.norteNoWant'),
    rhythm !== null && rhythm !== 'varies' ? t('onboarding.account.saved.rhythm') : null,
    ticked > 0 ? t('onboarding.account.saved.practices', { count: ticked }) : null,
    voted ? t('onboarding.account.saved.vote') : null,
    t('onboarding.account.saved.steps'),
  ].filter((row): row is string => row !== null);

  return (
    <OnbScreen
      screen="account"
      title={t('onboarding.account.title')}
      lead={t(
        voted
          ? 'onboarding.account.body.full'
          : ticked > 0
            ? 'onboarding.account.body.noVote'
            : 'onboarding.account.body.hexOnly',
      )}
      onBack={nav.canGoBack ? nav.back : null}
      footer={inline ? null : actions}
    >
      <OnbHex ratings={ratings} labels size={180} idSuffix="onb-account" />
      {inline ? actions : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle} accessibilityRole="header">
          {t('onboarding.account.savedTitle')}
        </Text>
        {saved.map((row) => (
          <View key={row} style={styles.row}>
            <View style={styles.dot} />
            <Text style={styles.rowText}>{row}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <Text style={styles.notSaved}>{t('onboarding.account.notSaved')}</Text>
      </View>

      <Text style={styles.local}>{t('onboarding.account.local')}</Text>
    </OnbScreen>
  );
}

const styles = StyleSheet.create({
  actions: {
    alignSelf: 'stretch',
    gap: ONB_BTN_GAP,
  },
  inert: {
    pointerEvents: 'none',
  },
  offline: {
    ...tokens.type.body,
    fontFamily: 'Manrope_600SemiBold',
    color: tokens.text.hi,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: `${tokens.semantic.warn}80`,
    backgroundColor: `${tokens.semantic.warn}1F`,
    borderRadius: tokens.radius.sm,
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
  },
  card: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.glass,
    padding: tokens.space[4],
  },
  cardTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.text.hi,
    marginBottom: tokens.space[1],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[2],
  },
  // Centred on the first line of the row's text (line height 20).
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 7,
    backgroundColor: tokens.brand.violet2,
  },
  rowText: {
    ...tokens.type.body,
    flex: 1,
    color: tokens.text.base,
  },
  divider: {
    height: 1,
    marginVertical: tokens.space[1],
    backgroundColor: tokens.border.divider,
  },
  notSaved: {
    ...tokens.type.body,
    color: tokens.text.mid,
  },
  local: {
    ...tokens.type.body,
    color: tokens.text.mid,
    textAlign: 'center',
  },
});
