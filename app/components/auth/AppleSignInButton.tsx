import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { characterKeys } from '@/lib/api/character';
import {
  isAppleSignInAvailable,
  loadAppleAuthentication,
  localizeAuthError,
  signInWithApple,
  type AppleSignInSuccessInfo,
} from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { ACTIVE_THEME, tokens } from '@/theme';

/**
 * "Continue with Apple", drawn by iOS itself (ASAuthorizationAppleIDButton
 * through expo-apple-authentication), plus the whole sign-in behind it.
 * Used by the login screen and by the onboarding account screen.
 *
 * Renders NOTHING where Sign in with Apple is not available (Android, web,
 * a binary without the module, kill-switch off), so callers mount it
 * unconditionally and use `isAppleSignInAvailable` only for layout around it
 * (the "or" divider).
 *
 * Apple's button rules, as applied here:
 * - Apple's own artwork and title. The title is "Continue with Apple" in the
 *   PHONE's language ("Continuar com a Apple" in Portuguese), not the in-app
 *   language: iOS localizes it and the text cannot be changed.
 * - White on the dark theme, black on the light theme (never black on dark).
 * - Same height and corner radius as the other buttons of the form, never
 *   smaller; no background, border or radius through `style`.
 *
 * On success the AuthGate routes by itself (SIGNED_IN), exactly as with
 * Google: `onSuccess` is only for the caller's own bookkeeping.
 */
export interface AppleSignInButtonProps {
  /** Blocks taps while the host screen is busy with another auth action. */
  disabled?: boolean;
  /** Tells the host a sign-in is running, so it can block its other buttons. */
  onBusyChange?: (busy: boolean) => void;
  /** Called once the session exists, with what is known about the account. */
  onSuccess?: (info: AppleSignInSuccessInfo) => void;
  /**
   * Called INSTEAD of the alert when Apple's sheet succeeded but the request
   * that creates the session never got an answer (no connection). For a
   * screen that has its own inline "no internet" line. Without it the button
   * shows its usual alert.
   */
  onNetworkError?: () => void;
  /**
   * Web only, development only: draws a look-alike that does nothing, so the
   * iPhone variant of a screen can be captured with Expo web. Never rendered
   * on a phone.
   */
  previewOnWeb?: boolean;
  /** Height in points. Default: the login form's primary button (53). Pass
   *  the height of the screen's other buttons; never less than 44. */
  height?: number;
  /** Default: tokens.radius.md, the radius of the login form's buttons. */
  cornerRadius?: number;
  /** Outer spacing only (margins). Size and colors are not set here. */
  style?: StyleProp<ViewStyle>;
}

/** The login form's primary button: 16 + 21 + 16. */
export const APPLE_BUTTON_HEIGHT = 53;

export function AppleSignInButton({
  disabled = false,
  onBusyChange,
  onSuccess,
  onNetworkError,
  previewOnWeb = false,
  height = APPLE_BUTTON_HEIGHT,
  cornerRadius = tokens.radius.md,
  style,
}: AppleSignInButtonProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const light = ACTIVE_THEME === 'light';
  const buttonHeight = Math.max(44, height);

  const apple = isAppleSignInAvailable ? loadAppleAuthentication() : null;

  if (!apple) {
    if (previewOnWeb && __DEV__ && Platform.OS === 'web') {
      const fg = light ? '#FFFFFF' : '#000000';
      return (
        <View
          accessibilityRole="button"
          accessibilityLabel={t('auth.apple.continue')}
          style={[
            styles.preview,
            {
              height: buttonHeight,
              borderRadius: cornerRadius,
              backgroundColor: light ? '#000000' : '#FFFFFF',
            },
            style,
          ]}
        >
          <Ionicons name="logo-apple" size={19} color={fg} />
          <Text style={[styles.previewText, { color: fg }]}>{t('auth.apple.continue')}</Text>
        </View>
      );
    }
    return null;
  }

  const setBusyBoth = (value: boolean) => {
    setBusy(value);
    onBusyChange?.(value);
  };

  const handlePress = async () => {
    if (busy || disabled) return;
    setBusyBoth(true);
    try {
      const result = await signInWithApple({
        fallbackName: t('auth.apple.defaultName'),
        // The name write gave up and landed later: refresh the header then.
        onNameApplied: () => void queryClient.invalidateQueries({ queryKey: characterKeys.me() }),
      });
      switch (result.type) {
        case 'success':
          // The name landed after the first profile read: refresh the header.
          if (result.nameUpdated) {
            void queryClient.invalidateQueries({ queryKey: characterKeys.me() });
          }
          onSuccess?.({
            nameUpdated: result.nameUpdated,
            newAccount: result.newAccount,
            hiddenEmail: result.hiddenEmail,
          });
          return;
        case 'cancelled':
        case 'in_progress':
          // Closing Apple's sheet and a double tap are non-events.
          return;
        case 'unavailable':
          // Cannot happen from this button (it is not drawn then); kept so the
          // switch stays complete if the availability rule ever changes.
          Alert.alert(t('auth.apple.failed'), t('auth.apple.unavailable'));
          return;
        case 'supabase_error': {
          const code = (result.error as { code?: string }).code;
          // auth-js reports a request with no usable answer as
          // AuthRetryableFetchError: no `code`, and a raw English message
          // ("Network request failed", or the gateway's 502/503/504 body)
          // that localizeAuthError would show as it is. Status 0 means the
          // request itself failed: the connection, not the server.
          const noAnswer = result.error.name === 'AuthRetryableFetchError';
          if (noAnswer && result.error.status === 0 && onNetworkError) {
            onNetworkError();
            return;
          }
          Alert.alert(
            t('auth.apple.failed'),
            code === 'provider_disabled'
              ? t('auth.apple.notReady')
              : noAnswer
                ? t('auth.apple.failedBody')
                : localizeAuthError(result.error, t),
          );
          return;
        }
        default:
          Alert.alert(
            t('auth.apple.failed'),
            t('auth.apple.failedBody') + (result.detail ? `\n\n(${result.detail})` : ''),
          );
      }
    } finally {
      setBusyBoth(false);
    }
  };

  const blocked = busy || disabled;
  return (
    <View style={[blocked && styles.blocked, style]} pointerEvents={blocked ? 'none' : 'auto'}>
      <apple.AppleAuthenticationButton
        buttonType={apple.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={
          light
            ? apple.AppleAuthenticationButtonStyle.BLACK
            : apple.AppleAuthenticationButtonStyle.WHITE
        }
        cornerRadius={cornerRadius}
        // Width and height are mandatory: without them iOS draws nothing.
        style={[styles.button, { height: buttonHeight }]}
        onPress={handlePress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '100%',
  },
  blocked: {
    opacity: 0.6,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[2],
  },
  previewText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 20,
  },
});
