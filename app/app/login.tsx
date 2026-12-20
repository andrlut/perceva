import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { AppleSignInButton } from '@/components/auth/AppleSignInButton';
import { PercevaGlyph } from '@/components/PercevaGlyph';
import {
  type AppleSignInSuccessInfo,
  AUTH_REDIRECT_URL,
  CODE_MAX_LENGTH,
  CODE_MIN_LENGTH,
  isAppleSignInAvailable,
  isGoogleSignInAvailable,
  isUnconfirmedEmail,
  localizeAuthError,
  RESEND_COOLDOWN_SECONDS,
  sanitizeCode,
  signInWithGoogle,
} from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { isSaveable } from '@/lib/onboarding/core/draft';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { ONBOARDING_V2_ENABLED } from '@/lib/onboarding/flags';
import { supabase } from '@/lib/supabase';
import { useKeyboardOverlap } from '@/lib/use-keyboard-height';
import { tokens } from '@/theme';

type Mode = 'login' | 'signup';

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useT();
  // Opened from the new onboarding ("Continuar com e-mail" / "Já tenho conta").
  // Without the param nothing below changes; with the flow switched off the
  // param is ignored (only a hand-made link could carry it then).
  const { onb } = useLocalSearchParams<{ onb?: string }>();
  const onbOrigin: 'signup' | 'login' | null =
    (ONBOARDING_V2_ENABLED || __DEV__) && (onb === 'signup' || onb === 'login') ? onb : null;
  const onbDraft = useOnbDraft((s) => s.draft);
  const [mode, setMode] = useState<Mode>(onbOrigin === 'signup' ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isAppleSubmitting, setIsAppleSubmitting] = useState(false);
  // Either provider button running blocks the rest of the form.
  const isSocialSubmitting = isGoogleSubmitting || isAppleSubmitting;
  const scrollRef = useRef<ScrollView>(null);
  const keyboardHeight = useKeyboardOverlap();

  // Signup confirmation runs as a typed code, not an emailed link — same
  // reason as password recovery: GoTrue's 303 into `rpgtasks://` dies in
  // Chrome on Android. `awaitingCode` holds the address we signed up with.
  const [awaitingCode, setAwaitingCode] = useState<string | null>(null);
  // The code screen is reached two ways and the copy has to differ. From
  // signup we must stay vague ("if this address is new…") to avoid handing out
  // an account-enumeration oracle; from a failed login GoTrue already told us
  // the account exists, so being direct costs nothing.
  const [codeReason, setCodeReason] = useState<'signup' | 'unconfirmed'>('signup');
  const [code, setCode] = useState('');
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    cooldownRef.current = setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [cooldown > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // Under edge-to-edge Android never resizes the window for the keyboard, so
  // the container below reserves the keyboard height instead (same pattern as
  // mood-checkin). Scroll to the end AFTER that reflow so the primary button
  // and toggles land just above the keyboard.
  useEffect(() => {
    if (keyboardHeight <= 0) return;
    const id = setTimeout(
      () => scrollRef.current?.scrollToEnd({ animated: true }),
      60,
    );
    return () => clearTimeout(id);
  }, [keyboardHeight]);

  /** Park on the code screen for `address`, arming the resend cooldown. */
  const openCodeScreen = (address: string, reason: 'signup' | 'unconfirmed') => {
    setAwaitingCode(address);
    setCodeReason(reason);
    setCode('');
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  // The app was closed between the sign-up and the typed code: the onboarding
  // remembers the address and reopens this step. Nothing is sent again.
  useEffect(() => {
    if (onbOrigin !== 'signup') return;
    const pending = useOnbDraft.getState().draft?.account.pendingEmail;
    if (pending) openCodeScreen(pending, 'signup');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      Alert.alert(t('auth.errors.missingInfo'), t('auth.errors.missingInfoBody'));
      return;
    }
    if (password.length < 6) {
      Alert.alert(t('auth.errors.weakPassword'), t('auth.errors.weakPasswordBody'));
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      Alert.alert(
        t('auth.errors.passwordMismatch'),
        t('auth.errors.passwordMismatchBody'),
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (!error) return;

        // An account that was created but never confirmed is otherwise
        // unreachable: sign-in keeps failing, and signing up again returns
        // GoTrue's obfuscated already-registered response, which drops the
        // user right back here. Send them to the same code screen signup
        // uses. This is the state every Play Store account is in today.
        if (isUnconfirmedEmail(error)) {
          const address = email.trim();
          // Park first, send second. The project is capped at 2 emails an
          // hour, so a throttled resend must not also cost the user the one
          // screen where they could type a code an earlier email delivered.
          openCodeScreen(address, 'unconfirmed');
          const { error: resendError } = await supabase.auth.resend({
            type: 'signup',
            email: address,
            options: { emailRedirectTo: AUTH_REDIRECT_URL },
          });
          if (resendError) {
            Alert.alert(t('auth.forgot.couldNotSend'), localizeAuthError(resendError, t));
          }
          return;
        }

        Alert.alert(t('auth.login.failed'), localizeAuthError(error, t));
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: AUTH_REDIRECT_URL },
      });
      if (error) {
        Alert.alert(t('auth.signup.failed'), localizeAuthError(error, t));
        return;
      }
      // A session here means the project has autoconfirm on — nothing to
      // confirm, AuthGate takes over. Otherwise collect the emailed code.
      if (data.session) return;

      // GoTrue obfuscates already-registered addresses rather than erroring,
      // so a duplicate signup returns 200 with no session and sends no email.
      // An empty `identities` array is the documented tell. Without this the
      // user is parked on a code screen waiting for a code nobody sent.
      // Copy stays neutral either way — saying "that email is taken" would
      // hand an attacker an account-enumeration oracle.
      if (data.user?.identities?.length === 0) {
        Alert.alert(t('auth.signup.maybeExists'), t('auth.signup.maybeExistsBody'));
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        return;
      }

      openCodeScreen(email.trim(), 'signup');
      if (onbOrigin) void useOnbDraft.getState().setPendingEmail(email.trim());
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleSubmitting(true);
    try {
      const result = await signInWithGoogle();
      switch (result.type) {
        case 'success':
        case 'cancelled':
        case 'in_progress':
          // Success: AuthGate reacts to SIGNED_IN and routes away from
          // here. Cancel and double-tap are non-events — stay silent.
          return;
        case 'play_services_unavailable':
          Alert.alert(t('auth.google.failed'), t('auth.google.playServices'));
          return;
        case 'supabase_error':
          Alert.alert(t('auth.google.failed'), localizeAuthError(result.error, t));
          return;
        case 'developer_error':
          Alert.alert(t('auth.google.failed'), t('auth.google.developerError'));
          return;
        default:
          Alert.alert(
            t('auth.google.failed'),
            t('auth.google.failedBody') +
              (result.detail ? `\n\n(${result.detail})` : ''),
          );
      }
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  // "Já tenho conta" + Apple with the e-mail hidden lands in a NEW account:
  // the relay address matches no existing one. Say it once, with the way back.
  const handleAppleSuccess = ({ newAccount, hiddenEmail }: AppleSignInSuccessInfo) => {
    if (mode === 'login' && newAccount && hiddenEmail) {
      Alert.alert(t('auth.apple.newAccountTitle'), t('auth.apple.newAccountBody'));
    }
  };

  const handleVerify = async () => {
    if (!awaitingCode) return;
    const trimmedCode = code.trim();
    if (trimmedCode.length < CODE_MIN_LENGTH) {
      Alert.alert(t('auth.forgot.codeNeeded'), t('auth.forgot.codeNeededBody'));
      return;
    }

    setIsSubmitting(true);
    try {
      // type 'signup' both confirms the address and returns a session, so
      // AuthGate routes onward with no extra sign-in step.
      const { error } = await supabase.auth.verifyOtp({
        email: awaitingCode,
        token: trimmedCode,
        type: 'signup',
      });
      if (error) {
        Alert.alert(t('auth.forgot.couldNotVerify'), localizeAuthError(error, t));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendSignup = async () => {
    if (!awaitingCode) return;
    setIsResending(true);
    try {
      // `resend` accepts 'signup' | 'email_change' | 'sms' | 'phone_change'
      // — notably NOT 'recovery', which is why the reset screen re-calls
      // resetPasswordForEmail instead of this.
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: awaitingCode,
        options: { emailRedirectTo: AUTH_REDIRECT_URL },
      });
      if (error) {
        Alert.alert(t('auth.forgot.couldNotSend'), localizeAuthError(error, t));
        return;
      }
      setCode('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      Alert.alert(t('auth.forgot.resent'), t('auth.forgot.resentBody', { email: awaitingCode }));
    } finally {
      setIsResending(false);
    }
  };

  /** Abandon the pending confirmation and go back to the credentials form. */
  const handleAbandonCode = () => {
    setAwaitingCode(null);
    setCode('');
    setCooldown(0);
    setMode('login');
    setConfirmPassword('');
    if (onbOrigin) void useOnbDraft.getState().setPendingEmail(null);
  };

  // What the sign-in does to the answers kept on this phone, said before it:
  // a draft the onboarding can save is offered to the account; an incomplete
  // one is discarded when the account already exists.
  const onbSubtitle = !onbOrigin
    ? null
    : mode === 'signup'
      ? t('onboarding.login.signupSubtitle')
      : !onbDraft
        ? null
        : onbDraft.account.reached || isSaveable(onbDraft)
          ? t('onboarding.login.loginSubtitle')
          : Object.keys(onbDraft.ratings).length > 0
            ? t('onboarding.login.loginPartial')
            : null;

  return (
    <View style={styles.container}>
      {/* Reserve the real keyboard height on the flex container: under
          edge-to-edge (SDK 54) Android does NOT resize the window for the
          keyboard, and a KeyboardAvoidingView with behavior=undefined does
          nothing there. `useKeyboardOverlap` fires on both platforms, so this
          replaces the KAV on iOS too. It is the *overlap* hook and not the raw
          height because this container has no bottom inset — its edge is the
          bottom of the screen, so the navigation-bar band Android leaves out
          has to be added back or the last control sits under the keyboard. */}
      <View style={[styles.flex, { paddingBottom: keyboardHeight }]}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
        <View style={styles.brand}>
          {/* Perceva mark above the wordmark — gilded glyph tile so the
              identity reads as "the app's logo" before the user even
              reads the name. */}
          <View style={styles.brandGlyph}>
            <PercevaGlyph size={96} bare={false} palette="gilded" idSuffix="login" />
          </View>
          <Text style={styles.brandTitle}>{t('auth.brand.title')}</Text>
          {onbOrigin && !awaitingCode ? (
            <>
              <Text style={[styles.confirmTitle, { marginTop: tokens.space[4] }]}>
                {mode === 'signup' ? t('onboarding.login.signupTitle') : t('auth.login.title')}
              </Text>
              {onbSubtitle ? <Text style={styles.confirmSub}>{onbSubtitle}</Text> : null}
            </>
          ) : onbOrigin ? null : (
            <Text style={styles.brandTagline}>{t('auth.brand.tagline')}</Text>
          )}
        </View>

        {awaitingCode ? (
          <View style={styles.form}>
            <Text style={styles.confirmTitle}>
              {codeReason === 'unconfirmed'
                ? t('auth.signup.unconfirmedTitle')
                : t('auth.signup.confirmTitle')}
            </Text>
            <Text style={styles.confirmSub}>
              {codeReason === 'unconfirmed'
                ? t('auth.signup.unconfirmedBody', { email: awaitingCode })
                : t('auth.signup.confirmBody', { email: awaitingCode })}
            </Text>

            <Text style={[styles.label, { marginTop: tokens.space[6] }]}>
              {t('auth.forgot.codeLabel')}
            </Text>
            <TextInput
              style={[styles.input, styles.codeInput]}
              value={code}
              onChangeText={(v) => setCode(sanitizeCode(v))}
              keyboardType="number-pad"
              maxLength={CODE_MAX_LENGTH}
              placeholder={t('auth.forgot.codePlaceholder')}
              placeholderTextColor={tokens.text.faint}
              editable={!isSubmitting}
              autoFocus
            />

            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                (pressed || isSubmitting) && styles.primaryButtonPressed,
              ]}
              onPress={handleVerify}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color={tokens.text.hi} />
              ) : (
                <Text style={styles.primaryButtonText}>{t('auth.signup.confirmSubmit')}</Text>
              )}
            </Pressable>

            <Pressable
              onPress={handleResendSignup}
              disabled={isResending || cooldown > 0}
              style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.6 }]}
            >
              {isResending ? (
                <ActivityIndicator color={tokens.text.mid} />
              ) : (
                <Text style={[styles.toggleText, cooldown > 0 && styles.toggleTextMuted]}>
                  {cooldown > 0
                    ? t('auth.forgot.resendIn', { seconds: cooldown })
                    : t('auth.forgot.resend')}
                </Text>
              )}
            </Pressable>

            <Pressable
              onPress={handleAbandonCode}
              disabled={isSubmitting || isResending}
              style={({ pressed }) => [styles.toggleTight, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.toggleText}>{t('auth.signup.confirmLater')}</Text>
            </Pressable>
          </View>
        ) : (
        <View style={styles.form}>
          <Text style={styles.label}>{t('auth.fields.email')}</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder={t('auth.fields.emailPlaceholder')}
            placeholderTextColor={tokens.text.faint}
            editable={!isSubmitting}
          />

          <Text style={[styles.label, { marginTop: tokens.space[4] }]}>
            {t('auth.fields.password')}
          </Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={t('auth.fields.passwordPlaceholder')}
            placeholderTextColor={tokens.text.faint}
            editable={!isSubmitting}
          />

          {mode === 'signup' && (
            <>
              <Text style={[styles.label, { marginTop: tokens.space[4] }]}>
                {t('auth.fields.confirmPassword')}
              </Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                autoComplete="new-password"
                placeholder={t('auth.fields.confirmPasswordPlaceholder')}
                placeholderTextColor={tokens.text.faint}
                editable={!isSubmitting}
              />
            </>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              (pressed || isSubmitting) && styles.primaryButtonPressed,
            ]}
            onPress={handleSubmit}
            disabled={isSubmitting || isSocialSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color={tokens.text.hi} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {mode === 'login' ? t('auth.login.submit') : t('auth.signup.submit')}
              </Text>
            )}
          </Pressable>

          {mode === 'login' && (
            <Pressable
              onPress={() => router.push('/forgot-password')}
              disabled={isSubmitting || isSocialSubmitting}
              style={styles.forgotLink}
              hitSlop={8}
            >
              <Text style={styles.forgotText}>{t('auth.login.forgot')}</Text>
            </Pressable>
          )}

          {(isGoogleSignInAvailable || isAppleSignInAvailable) && (
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{t('auth.divider')}</Text>
              <View style={styles.dividerLine} />
            </View>
          )}

          {/* iPhone only, and only with the kill-switch on (lib/auth/apple.ts):
              everywhere else this renders nothing. Apple's own button. */}
          <AppleSignInButton
            style={styles.appleButton}
            disabled={isSubmitting || isGoogleSubmitting}
            onBusyChange={setIsAppleSubmitting}
            onSuccess={handleAppleSuccess}
          />
          {isAppleSignInAvailable && mode === 'login' && (
            <Text style={styles.appleHint}>{t('auth.apple.relayHint')}</Text>
          )}

          {isGoogleSignInAvailable && (
            <Pressable
              style={({ pressed }) => [
                styles.googleButton,
                (pressed || isGoogleSubmitting) && styles.primaryButtonPressed,
              ]}
              onPress={handleGoogleSignIn}
              disabled={isSubmitting || isSocialSubmitting}
            >
              {isGoogleSubmitting ? (
                <ActivityIndicator color={tokens.text.hi} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color={tokens.text.hi} />
                  <Text style={styles.googleButtonText}>{t('auth.google.continue')}</Text>
                </>
              )}
            </Pressable>
          )}

          {/* "Já tenho conta" is sign-in only: no way to switch to sign-up there. */}
          {onbOrigin === 'login' ? null : (
          <Pressable
            onPress={() => {
              setMode((m) => (m === 'login' ? 'signup' : 'login'));
              // The confirmation only exists in signup — never carry it across.
              setConfirmPassword('');
            }}
            disabled={isSubmitting || isSocialSubmitting}
            style={styles.toggle}
          >
            <Text style={styles.toggleText}>
              {mode === 'login' ? t('auth.login.noAccount') : t('auth.signup.hasAccount')}
              <Text style={styles.toggleAction}>
                {mode === 'login' ? t('auth.login.signUpLink') : t('auth.signup.signInLink')}
              </Text>
            </Text>
          </Pressable>
          )}
          {onbOrigin ? (
            <Pressable
              onPress={() => router.back()}
              disabled={isSubmitting || isSocialSubmitting}
              accessibilityRole="button"
              style={styles.toggle}
            >
              <Text style={[styles.toggleText, styles.toggleAction]}>
                {t('onboarding.shared.back')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: tokens.bg.base,
  },
  flex: {
    flex: 1,
  },
  // flexGrow + center keeps the closed-keyboard layout visually identical to
  // the old centered View; once the keyboard shrinks the viewport the content
  // becomes scrollable instead of hiding behind it.
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: tokens.space[6],
    paddingVertical: tokens.space[8],
    justifyContent: 'center',
  },
  brand: {
    alignItems: 'center',
    marginBottom: tokens.space[9],
  },
  brandGlyph: {
    marginBottom: tokens.space[4],
  },
  brandTitle: {
    ...tokens.type.display,
    color: tokens.text.hi,
  },
  brandTagline: {
    ...tokens.type.body,
    color: tokens.text.mid,
    marginTop: tokens.space[2],
  },
  form: {
    gap: 0,
  },
  label: {
    ...tokens.type.eyebrow,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: tokens.space[2],
  },
  input: {
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[4],
    color: tokens.text.hi,
    ...tokens.type.bodyLg,
  },
  primaryButton: {
    backgroundColor: tokens.brand.violet,
    borderRadius: tokens.radius.md,
    paddingVertical: tokens.space[4],
    alignItems: 'center',
    marginTop: tokens.space[7],
  },
  primaryButtonPressed: {
    opacity: 0.8,
  },
  primaryButtonText: {
    ...tokens.type.h3,
    color: tokens.text.hi,
  },
  toggle: {
    marginTop: tokens.space[5],
    alignItems: 'center',
  },
  toggleText: {
    ...tokens.type.body,
    color: tokens.text.mid,
  },
  toggleAction: {
    color: tokens.brand.violet2,
    fontFamily: 'Manrope_700Bold',
  },
  toggleTight: {
    marginTop: tokens.space[3],
    alignItems: 'center',
  },
  toggleTextMuted: {
    color: tokens.text.faint,
  },
  confirmTitle: {
    ...tokens.type.h2,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  confirmSub: {
    ...tokens.type.body,
    color: tokens.text.mid,
    textAlign: 'center',
    marginTop: tokens.space[2],
    paddingHorizontal: tokens.space[2],
  },
  codeInput: {
    textAlign: 'center',
    letterSpacing: 6,
    ...tokens.type.h2,
    color: tokens.text.hi,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    marginTop: tokens.space[6],
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: tokens.border.base,
  },
  dividerText: {
    ...tokens.type.caption,
    color: tokens.text.faint,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  googleButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: tokens.space[3],
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingVertical: tokens.space[4],
    marginTop: tokens.space[6],
  },
  googleButtonText: {
    ...tokens.type.h3,
    color: tokens.text.hi,
  },
  appleButton: {
    marginTop: tokens.space[6],
  },
  appleHint: {
    ...tokens.type.caption,
    color: tokens.text.mid,
    textAlign: 'center',
    marginTop: tokens.space[2],
  },
  forgotLink: {
    marginTop: tokens.space[4],
    alignItems: 'center',
  },
  forgotText: {
    ...tokens.type.caption,
    color: tokens.brand.violet2,
    fontFamily: 'Manrope_700Bold',
  },
});
