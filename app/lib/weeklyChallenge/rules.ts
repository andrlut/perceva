/**
 * As constantes do desafio da semana, sem nada de React: é o que a lógica
 * pura (propose.ts) e os testes importam. A doutrina está em ./index.ts.
 */

/** Kill-switch por OTA: false tira o cartão de Hoje e o de Módulos. */
export const WEEKLY_CHALLENGE_ENABLED: boolean = true;

/** A chave em `profile.modules`. */
export const WEEKLY_CHALLENGE_FLAG = 'desafio';

/** Menor e maior alvo de dias de um desafio de prática (o servidor confere). */
export const CHALLENGE_MIN_DAYS = 3;
export const CHALLENGE_MAX_DAYS = 7;
