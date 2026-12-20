import { useCharacter } from '@/lib/api/character';

import { WEEKLY_CHALLENGE_ENABLED, WEEKLY_CHALLENGE_FLAG } from './rules';

/**
 * Desafio da semana — um desafio por semana, RECEBIDO (do catálogo do app
 * hoje; do Claude pelo conector na etapa seguinte), grátis, com um bônus
 * fixo em moedas que o servidor decide (app_config.weekly_challenge).
 *
 * O que separa o desafio das "grandes da semana": a pessoa não escreve, ela
 * recebe e aceita (ou pede outro). Dois tipos:
 *   free      uma ação da semana em texto; a própria pessoa marca feito
 *   practice  uma prática em N dias distintos da semana; conta sozinho
 *
 * Só aparece pra quem ligar (owner, 2026-12-16: o app não mostra função
 * nova pra quem está começando). O interruptor é `profile.modules.desafio`:
 * mora junto das chaves de módulo pra sincronizar entre aparelhos e pro
 * servidor poder ligar (aceitar um desafio liga), mas NÃO é um módulo: é
 * grátis, então fica fora de MODULE_REGISTRY e do corte Premium de
 * useModules. Regras e funções: migration 20261219000001_weekly_challenge.
 */

export * from './rules';

/**
 * Ligado nesta conta? `null` enquanto o perfil carrega: quem desenha espera,
 * em vez de piscar o cartão.
 */
export function useWeeklyChallengeOn(): boolean | null {
  const { data } = useCharacter();
  if (!WEEKLY_CHALLENGE_ENABLED) return false;
  if (!data) return null;
  return data.profile.modules?.[WEEKLY_CHALLENGE_FLAG] === true;
}

