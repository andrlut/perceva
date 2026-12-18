import { soNoPercevaDev } from '@/lib/devGate';

/**
 * Comer bem (prática Refeições, lib/meals) — kill-switch by OTA, plus the
 * gate of who sees it while the owner tries it: only the Perceva Dev (and
 * dev builds). The store app shows nothing new: no form option, no card
 * line, no reminder, no "marcar por cima".
 */
export const MEALS_ENABLED: boolean = true;

export function mealsLiberado(): boolean {
  return MEALS_ENABLED && soNoPercevaDev();
}
