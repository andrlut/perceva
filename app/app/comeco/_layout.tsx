import { Redirect, Stack } from 'expo-router';

import { ONBOARDING_V2_ENABLED } from '@/lib/onboarding/flags';

/**
 * /comeco — the new first-run flow. Every move inside it is a
 * `router.replace`, so this stack always holds exactly one screen; a fade
 * reads the same forwards and backwards, on web, and with reduced motion.
 * No swipe-back: there is nothing to pop. No providers, no effects.
 *
 * With the flow switched off no screen of it is ever mounted in a store
 * build, whatever link opened the address: before this work the address did
 * not exist, and a screen's first effect (the funnel) would run before the
 * gate's redirect. Dev builds keep the routes for the dev panel.
 */
export default function ComecoLayout() {
  if (!ONBOARDING_V2_ENABLED && !__DEV__) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />;
}
