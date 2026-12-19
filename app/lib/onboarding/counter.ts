import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

import type { OnbCounterStep } from './core/types';
import { useOnbDevice } from './device';

/**
 * The anonymous funnel counter: +1 on a per-day total for one step, with no
 * identifier, no time and no content (three closed-list values). It is the
 * only thing the app sends before an account exists.
 *
 * Once per step per install, at most once: the step is marked before the
 * call, so a lost request is never repeated. Fire and forget; a failure is
 * silent. Never on web and never in a dev build. An install with no variant
 * (the flag was never on for it) counts nothing.
 */
export function countOnb(step: OnbCounterStep): void {
  if (__DEV__) return;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const d = useOnbDevice.getState().device;
  if (!d || !d.variant) return;
  const key = `c:${step}`;
  if (d.seen.includes(key)) return;
  void useOnbDevice.getState().markSeen(key);
  void supabase
    .rpc('onboarding_count', { p_step: step, p_platform: Platform.OS, p_variant: d.variant })
    .then(
      () => {},
      () => {},
    );
}
