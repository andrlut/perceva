import { dateKeyFromLocal } from '@/lib/api/history';
import { soNoPercevaDev } from '@/lib/devGate';

import type { NotificationLocale, NotificationMessage } from './constants';

/**
 * "Aviso na tela" — the PURE half (no expo-notifications in here).
 *
 * In place of blocking apps, the owner asked for a notice that shows up ON
 * TOP of whatever app is open: "entre no Perceva hoje e marque suas coisas".
 * On Android that is a heads-up notification, which needs a channel of HIGH
 * importance (the app had none of its own; scheduler.ts creates it). On
 * iPhone a normal banner already shows over other apps.
 *
 * The rule: one DATED notification per day at the person's time, for the
 * next AVISO_DAYS_AHEAD days. Today's exists only while NOTHING was marked
 * today (a completion or a skip, by hand or by the automatic practices);
 * the following days are armed regardless, so whoever stays away still gets
 * the invitation. Every open re-plans (lib/notifications/index.ts).
 *
 * Only in the Perceva Dev for now (avisoLiberado).
 */

export const AVISO_ENABLED: boolean = true;

export function avisoLiberado(): boolean {
  return AVISO_ENABLED && soNoPercevaDev();
}

/** Android channel of HIGH importance: what makes it drop over other apps. */
export const AVISO_CHANNEL_ID = 'perceva-aviso';

/** `perceva-aviso-<YYYY-MM-DD>` in `content.data.id`. */
export const AVISO_PREFIX = 'perceva-aviso-';

/** The "Testar agora" one, never touched by the planner. */
export const AVISO_TEST_ID = 'perceva-aviso-teste';

/** Seconds until the test notice: time to switch to another app. */
export const AVISO_TEST_SECONDS = 10;

export const AVISO_DAYS_AHEAD = 7;

export const AVISO_ROUTE = '/(tabs)';

export const AVISO_DEFAULT_HOUR = 20;

export const AVISO_MESSAGES: Record<NotificationLocale, readonly NotificationMessage[]> = {
  'pt-BR': [
    { title: 'Seu dia ainda está em branco', body: 'Entre no Perceva e marque o que você fez hoje.' },
    { title: 'Perceva', body: 'Que tal marcar suas práticas de hoje? Leva um minuto.' },
    { title: 'Antes de o dia acabar', body: 'Entre no Perceva e marque suas coisas de hoje.' },
  ],
  'en-US': [
    { title: 'Your day is still blank', body: 'Open Perceva and mark what you did today.' },
    { title: 'Perceva', body: "How about marking today's practices? It takes a minute." },
    { title: 'Before the day ends', body: 'Open Perceva and mark your things for today.' },
  ],
};

/** The same day always gets the same message: re-planning never re-arms a
 *  notice only because a random pick changed. */
export function avisoMessage(locale: NotificationLocale, day: Date): NotificationMessage {
  const list = AVISO_MESSAGES[locale];
  return list[day.getDate() % list.length]!;
}

export function avisoId(day: Date): string {
  return `${AVISO_PREFIX}${dateKeyFromLocal(day)}`;
}

export function isAvisoData(data: unknown): boolean {
  const id = (data as { id?: unknown } | null | undefined)?.id;
  return typeof id === 'string' && id.startsWith(AVISO_PREFIX);
}

/**
 * What the notices should be. `known: false` = the day's list has not come
 * from the server: nothing is touched (the ones armed on the last good open
 * keep ringing). Off is a known answer: every notice goes.
 */
export type AvisoInput =
  | { known: false }
  | {
      known: true;
      on: boolean;
      hour: number;
      minute: number;
      /** The local day `markedToday` was read for. */
      dayKey: string;
      /** Something was completed or skipped on that day. */
      markedToday: boolean;
    };

export interface PlannedAviso {
  id: string;
  fireAt: Date;
}

export function planAvisos(input: AvisoInput & { known: true }, now: Date): PlannedAviso[] {
  if (!input.on) return [];
  const out: PlannedAviso[] = [];
  const todayMarked = input.markedToday && input.dayKey === dateKeyFromLocal(now);
  for (let offset = 0; offset < AVISO_DAYS_AHEAD; offset += 1) {
    const fireAt = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      input.hour,
      input.minute,
      0,
      0,
    );
    if (fireAt.getTime() <= now.getTime()) continue;
    if (offset === 0 && todayMarked) continue;
    out.push({ id: avisoId(fireAt), fireAt });
  }
  return out;
}
