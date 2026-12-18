import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { avatarOwnedKeys } from '@/lib/api/avatarOwned';
import { useAuthUserId } from '@/lib/auth';
import { presencaLiberada } from '@/lib/presence/flags';
import { supabase } from '@/lib/supabase';

/**
 * A presença (migration 20261218000001_presence): a Chama, as folgas, a moeda
 * de presença, a caixa do dia e a Dedicação. Tudo é decidido no SERVIDOR:
 *
 * - `presence_sync(p_tz, p_source)` é a leitura. Grava o fuso do aparelho,
 *   paga a fonte do dia (`open` ao abrir o app, `recanto` ao abrir uma ideia
 *   ou treinar; repetir no mesmo dia não paga de novo), gasta as folgas dos
 *   dias vazios e devolve o retrato. As outras duas fontes (registro e humor)
 *   o banco paga sozinho, por gatilho, quando a conclusão ou o humor chegam.
 * - `presence_open_box(p_day)`: o servidor sorteia a caixa do dia.
 * - `presence_buy_folga()` e `dedication_start(p_stake)`: gastam presença.
 *
 * A moeda de presença NUNCA se mistura com as Moedas (que pagam recompensas):
 * nada daqui toca `character.coins`.
 */

export const presenceKeys = {
  all: ['presence'] as const,
  status: (uid: string | null) => [...presenceKeys.all, 'status', uid ?? 'signed-out'] as const,
};

export type PresenceSource = 'open' | 'record' | 'mood' | 'recanto';

export interface PresenceBox {
  day: string;
  prize: 'coins' | 'folga' | 'item';
  coins: number | null;
  part: string | null;
  field: string | null;
  value: string | null;
  opened_at: string;
}

export interface PresenceOdd {
  kind: 'coins' | 'folga' | 'item';
  amount: number;
  weight: number;
}

export interface PresenceDedication {
  id: number;
  stake: number;
  payout: number;
  start_day: string;
  status: 'active' | 'won' | 'lost';
  ended_on: string | null;
  days_live: number;
  live_days: string[];
}

export interface PresenceStatus {
  enabled: true;
  /** o dia de presença (vira às 04h no fuso da pessoa) */
  today: string;
  /** o dia do calendário (o "hoje" do app) */
  today_calendar: string;
  tz: string;
  /** saldo de moeda de presença */
  balance: number;
  folgas: number;
  folgas_max: number;
  flame: number;
  flame_start: string | null;
  /** hoje já está aceso (registro feito ou preenchido) */
  today_lit: boolean;
  /** hoje tem registro feito NO DIA (abre a caixa) */
  today_live: boolean;
  best_flame: number;
  month_days: number;
  best_month_days: number;
  total_days: number;
  /** a chama que apagou e ainda dá pra reacender: faltam `need` dias até `by` */
  relight: { flame: number; need: number; by: string } | null;
  /** dias dos últimos 7 que uma folga segurou */
  folga_days: string[];
  earned_today: PresenceSource[];
  boxes: PresenceBox[];
  odds: PresenceOdd[];
  price_folga: number;
  stakes: number[];
  dedication: PresenceDedication | null;
}

export type PresenceRead = PresenceStatus | { enabled: false };

export type PresencePrize =
  | { kind: 'coins'; coins: number }
  | { kind: 'folga' }
  | { kind: 'item'; part: string; field: string; value: string };

export interface BoxResult {
  prize: PresencePrize;
  odds: PresenceOdd[];
  status: PresenceStatus;
}

/** As recusas do servidor que o app traduz; o resto vira `network`. */
export type PresenceFailure =
  | 'box_day'
  | 'box_opened'
  | 'box_locked'
  | 'presence_off'
  | 'presence_low'
  | 'folga_full'
  | 'dedication_active'
  | 'dedication_stake'
  | 'network';

const KNOWN: PresenceFailure[] = [
  'box_day',
  'box_opened',
  'box_locked',
  'presence_off',
  'presence_low',
  'folga_full',
  'dedication_active',
  'dedication_stake',
];

export class PresenceError extends Error {
  reason: PresenceFailure;
  constructor(reason: PresenceFailure) {
    super(reason);
    this.reason = reason;
  }
}

function toFailure(err: { message?: string } | null): PresenceError {
  const msg = err?.message ?? '';
  const hit = KNOWN.find((k) => msg.includes(k));
  return new PresenceError(hit ?? 'network');
}

/** O fuso do aparelho (IANA). O servidor confere contra a lista dele. */
export function deviceTimeZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === 'string' && tz.length > 0 && tz.length <= 64 ? tz : null;
  } catch {
    return null;
  }
}

async function sync(source: 'open' | 'recanto' | null): Promise<PresenceRead> {
  const { data, error } = await supabase.rpc('presence_sync', {
    p_tz: deviceTimeZone(),
    p_source: source,
  });
  if (error) throw toFailure(error);
  return data as PresenceRead;
}

/**
 * O retrato da presença. Ler É abrir o app: cada leitura paga a fonte `open`
 * do dia (o banco aceita uma por dia, então ler de novo não paga de novo).
 * Fora do Perceva Dev nem chama o servidor.
 */
export function usePresence() {
  const uid = useAuthUserId();
  const on = presencaLiberada() && uid != null;
  return useQuery({
    queryKey: presenceKeys.status(uid),
    queryFn: () => sync('open'),
    enabled: on,
    staleTime: 30_000,
    retry: 1,
  });
}

/** Só o retrato ligado, ou null (desligado, sem acesso, carregando, erro). */
export function usePresenceStatus(): PresenceStatus | null {
  const q = usePresence();
  const d = q.data;
  return d && d.enabled ? d : null;
}

/**
 * Paga a fonte `recanto` do dia ao abrir uma ideia ou o treino. Uma chamada
 * por tela montada; o banco ignora a repetição no mesmo dia.
 */
export function usePresenceRecanto(active: boolean = true) {
  const uid = useAuthUserId();
  const qc = useQueryClient();
  const sent = useRef(false);
  useEffect(() => {
    if (!active || sent.current || uid == null || !presencaLiberada()) return;
    sent.current = true;
    sync('recanto')
      .then((r) => qc.setQueryData(presenceKeys.status(uid), r))
      .catch(() => {});
  }, [active, uid, qc]);
}

export function useOpenBox() {
  const uid = useAuthUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (days: string[]): Promise<BoxResult> => {
      // Tenta cada dia aceito: só passa pro próximo quando o servidor diz
      // que aquele dia não tem registro (o caso de meia-noite às 04h).
      let data: unknown = null;
      let failure: PresenceError | null = null;
      for (const day of days) {
        const r = await supabase.rpc('presence_open_box', { p_day: day });
        if (!r.error) {
          data = r.data;
          failure = null;
          break;
        }
        failure = toFailure(r.error);
        if (failure.reason !== 'box_locked') break;
      }
      if (failure || data == null) throw failure ?? new PresenceError('network');
      const raw = data as {
        prize: { kind: 'coins' | 'folga' | 'item'; coins: number | null; part: string | null; field: string | null; value: string | null };
        odds: PresenceOdd[];
        status: PresenceStatus;
      };
      const p = raw.prize;
      const prize: PresencePrize =
        p.kind === 'item' && p.part && p.field && p.value
          ? { kind: 'item', part: p.part, field: p.field, value: p.value }
          : p.kind === 'folga'
            ? { kind: 'folga' }
            : { kind: 'coins', coins: p.coins ?? 0 };
      return { prize, odds: raw.odds, status: raw.status };
    },
    onSuccess: (r) => {
      qc.setQueryData(presenceKeys.status(uid), r.status);
      // Peça nova: o editor do boneco relê o inventário.
      if (r.prize.kind === 'item') qc.invalidateQueries({ queryKey: avatarOwnedKeys.all });
    },
    onError: () => {
      qc.invalidateQueries({ queryKey: presenceKeys.all });
    },
  });
}

export function useBuyFolga() {
  const uid = useAuthUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<PresenceStatus> => {
      const { data, error } = await supabase.rpc('presence_buy_folga');
      if (error) throw toFailure(error);
      return data as PresenceStatus;
    },
    onSuccess: (s) => qc.setQueryData(presenceKeys.status(uid), s),
    onError: () => qc.invalidateQueries({ queryKey: presenceKeys.all }),
  });
}

export function useStartDedication() {
  const uid = useAuthUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (stake: number): Promise<PresenceStatus> => {
      const { data, error } = await supabase.rpc('dedication_start', { p_stake: stake });
      if (error) throw toFailure(error);
      return data as PresenceStatus;
    },
    onSuccess: (s) => qc.setQueryData(presenceKeys.status(uid), s),
    onError: () => qc.invalidateQueries({ queryKey: presenceKeys.all }),
  });
}

/** A caixa do dia `day`, se já foi aberta. */
export function boxOf(s: PresenceStatus, day: string): PresenceBox | null {
  return s.boxes.find((b) => b.day === day) ?? null;
}

/**
 * A caixa de hoje está esperando: houve registro feito hoje e ela não foi
 * aberta. O "hoje" da caixa é o dia do calendário (o mesmo do app); entre
 * meia-noite e 04h o servidor também aceita a da noite que acabou
 * (`boxDays`).
 */
export function boxWaiting(s: PresenceStatus): boolean {
  return s.today_live && boxOf(s, s.today_calendar) == null;
}

/** Os dias que o servidor aceita pra caixa, na ordem de tentar. */
export function boxDays(s: PresenceStatus): string[] {
  return s.today === s.today_calendar ? [s.today_calendar] : [s.today_calendar, s.today];
}

/** Os marcos que ganham comemoração. */
export const FLAME_MILESTONES = [1, 3, 7, 30, 100, 365] as const;

/** O % de cada prêmio, a partir dos pesos que o servidor mandou. */
export function oddsPercent(odds: PresenceOdd[]): (PresenceOdd & { pct: number })[] {
  const total = odds.reduce((s, o) => s + o.weight, 0) || 1;
  return odds.map((o) => ({ ...o, pct: Math.round((o.weight / total) * 100) }));
}
