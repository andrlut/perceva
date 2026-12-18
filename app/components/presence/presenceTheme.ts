import { tokens } from '@/theme';

/**
 * Cores da presença. O dourado é das Moedas (que pagam recompensas) e nunca
 * aparece aqui: a moeda de presença é violeta, a Chama é âmbar.
 */
export const P = {
  flame: '#FFB02E',
  flameCore: '#FFE7A8',
  flameGlow: 'rgba(255, 176, 46, 0.32)',
  flameBg: 'rgba(255, 176, 46, 0.13)',
  flameRim: 'rgba(255, 176, 46, 0.42)',
  presence: tokens.brand.violet2,
  presenceBg: 'rgba(155, 130, 255, 0.14)',
  presenceRim: 'rgba(155, 130, 255, 0.38)',
  folga: '#7FD3FF',
  folgaBg: 'rgba(127, 211, 255, 0.12)',
  chipBg: 'rgba(255, 255, 255, 0.05)',
} as const;

/** 'AAAA-MM-DD' + n dias, sem passar por fuso. */
export function addDaysKey(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** 'AAAA-MM-DD' → "24 de dez" / "Dec 24". */
export function shortDate(key: string, language: string): string {
  const [y, m, d] = key.split('-').map(Number);
  try {
    return new Date(y, m - 1, d).toLocaleDateString(language.startsWith('en') ? 'en-US' : 'pt-BR', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return `${d}/${m}`;
  }
}
