import { soNoPercevaDev } from '@/lib/devGate';

/**
 * Prática automática (lib/autofill) — kill-switch by OTA, plus the gate of
 * who sees it while the owner tries it: only the Perceva Dev (and dev
 * builds). The store app shows nothing new: no form option, no card line,
 * no sync.
 *
 * Before it widens past the Perceva Dev it needs (see the PR): a server
 * consent scope for it, the privacy policy sentence, and the store forms
 * (Data Safety, App Privacy, Health Connect declaration).
 */
export const AUTOFILL_ENABLED: boolean = true;

export function autoFillLiberado(): boolean {
  return AUTOFILL_ENABLED && soNoPercevaDev();
}
