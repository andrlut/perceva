import type { SubId, TaskWithSubs } from '@/lib/db/types';
import { isScheduledOn } from '@/lib/recurrence';

import { CHALLENGE_CATALOG } from './catalog';
import { CHALLENGE_MAX_DAYS, CHALLENGE_MIN_DAYS } from './rules';

/**
 * As propostas de desafio de uma semana, em ordem. O cartão mostra a
 * primeira; "Outro" anda pra próxima e dá a volta no fim.
 *
 * Sem o Claude, a escolha é do app, com o que ele sabe sem buscar nada a
 * mais: as práticas da pessoa. Entram
 *   - desafios LIVRES do catálogo, primeiro os das áreas em que ela já tem
 *     prática (é onde ela escolheu pôr atenção), depois os das outras;
 *   - desafios DE PRÁTICA, sobre as práticas dela que ainda cabem na semana.
 *
 * A ordem é sorteada com semente (conta + semana): muda de uma semana pra
 * outra e fica igual dentro da semana, então reabrir o app não troca a
 * proposta que a pessoa estava lendo.
 */
export type ChallengeProposal =
  | { kind: 'free'; key: string; templateId: string; subId: SubId }
  | {
      kind: 'practice';
      key: string;
      taskId: string;
      taskTitle: string;
      /** null numa prática só-moedas (sem área). */
      subId: SubId | null;
      targetDays: number;
    };

/** Quantos desafios de prática entram na lista. */
const MAX_PRACTICE_PROPOSALS = 3;
/** Uma prática diária pede 5 dias, não 7: sobra folga pra semana real. */
const DAILY_TARGET = 5;
/** Posições (a partir de 0) em que um desafio de prática entra na fila. */
const PRACTICE_SLOTS = [1, 4, 7];

/** Local YYYY-MM-DD → Date ao meio-dia (longe das bordas de horário de verão). */
function noon(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}

function hash(text: string): number {
  // FNV-1a, 32 bits.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: gerador pequeno e determinístico. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * O alvo de dias que ainda cabe: os dias agendados de hoje ao fim da semana,
 * com teto no jeito da prática (diária pede 5; semanal pede os dias dela).
 * `null` quando não dá um desafio (menos de 3 dias possíveis, ou prática
 * mensal ou semanal sem dia marcado).
 */
export function practiceTargetDays(
  task: Pick<TaskWithSubs, 'recurrence'>,
  todayKey: string,
  weekEndKey: string,
): number | null {
  const rec = task.recurrence;
  if (rec.type === 'monthly') return null;
  if (rec.type === 'weekly' && !(Array.isArray(rec.days) && rec.days.length > 0)) return null;

  let left = 0;
  const day = noon(todayKey);
  const end = noon(weekEndKey);
  while (day.getTime() <= end.getTime()) {
    if (isScheduledOn(rec, day)) left++;
    day.setDate(day.getDate() + 1);
  }
  const ceiling = rec.type === 'daily' ? DAILY_TARGET : CHALLENGE_MAX_DAYS;
  const target = Math.min(left, ceiling);
  return target >= CHALLENGE_MIN_DAYS ? target : null;
}

export function buildProposals(input: {
  tasks: readonly TaskWithSubs[];
  todayKey: string;
  weekEndKey: string;
  /** Conta + semana: a mesma semente dá a mesma ordem. */
  seed: string;
}): ChallengeProposal[] {
  const next = rng(hash(input.seed));

  const ownSubs = new Set<SubId>();
  for (const task of input.tasks) for (const s of task.subs) ownSubs.add(s.sub_id);

  const order = shuffled(CHALLENGE_CATALOG, next);
  const free: ChallengeProposal[] = [
    ...order.filter((c) => ownSubs.has(c.subId)),
    ...order.filter((c) => !ownSubs.has(c.subId)),
  ].map((c) => ({ kind: 'free', key: `free:${c.id}`, templateId: c.id, subId: c.subId }));

  const practice: ChallengeProposal[] = [];
  for (const task of shuffled(input.tasks, next)) {
    if (practice.length >= MAX_PRACTICE_PROPOSALS) break;
    const targetDays = practiceTargetDays(task, input.todayKey, input.weekEndKey);
    if (targetDays == null) continue;
    practice.push({
      kind: 'practice',
      key: `practice:${task.id}`,
      taskId: task.id,
      taskTitle: task.title,
      subId: task.subs.length > 0 ? task.primary_sub_id : null,
      targetDays,
    });
  }

  // Um desafio de prática entra em cada posição reservada; o resto é livre.
  const out = [...free];
  practice.forEach((p, i) => {
    out.splice(Math.min(PRACTICE_SLOTS[i] ?? out.length, out.length), 0, p);
  });
  return out;
}
