import { Stack } from 'expo-router';

/**
 * /comeco — the new first-run flow. Every move inside it is a
 * `router.replace`, so this stack always holds exactly one screen; a fade
 * reads the same forwards and backwards, on web, and with reduced motion.
 * No swipe-back: there is nothing to pop. No providers, no effects.
 */
export default function ComecoLayout() {
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />;
}
