export { AUTH_REDIRECT_URL } from './deep-link';
export { isUnconfirmedEmail, localizeAuthError } from './errors';
export { isGoogleSignInAvailable, signInWithGoogle } from './google';
export {
  APPLE_SIGN_IN_ENABLED,
  isAppleSignInAvailable,
  loadAppleAuthentication,
  signInWithApple,
} from './apple';
export type {
  AppleSignInOptions,
  AppleSignInResult,
  AppleSignInSuccessInfo,
} from './apple';
export {
  CODE_MAX_LENGTH,
  CODE_MIN_LENGTH,
  RESEND_COOLDOWN_SECONDS,
  sanitizeCode,
} from './otp';
export { useRecoveryStore, useRegisterRecoveryListener } from './recovery';
export { useAuthUser, useAuthUserId } from './user-id';
export { useSession } from './use-session';
