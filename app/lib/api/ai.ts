import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { noonOfDateKey } from '@/lib/time';

import { endOfLocalDay } from './history';
import { todayDateKey } from './mood';

/**
 * The app's native AI (Edge Function `perceva-ai`). First feature: "Conte seu
 * dia" — the person dictates the day (today, or a past one they forgot), the
 * AI returns a DRAFT (mood, tags, note, practices done/skipped on that day)
 * and the app writes only after the tap
 * on Registrar, with the hooks it already has. Nothing here writes data.
 *
 * Gate: `ai_access()` says whether this account has the AI at all (the
 * `ai` row of app_config, server-only: kill-switch + Premium once
 * `premium_open` is on, the allowlist before that), whether the person
 * accepted the consent, and the AI CREDITS: 40 a month for Premium, renewed
 * on the 1st (America/Sao_Paulo) without rolling over, plus — later — the
 * balance of bought packs. Each feature has a price (`credit_cost`: Conte
 * seu dia = 1, Resumo da semana = 0). Only a request that produced a draft
 * spends: a failure or "didn't understand" gives the credit back.
 * Migration 20261125000001.
 *
 * Since 20261207000001 a bought credit opens the AI for ANY account (`plan`):
 * 'monthly' = the 40 of the month, then the packs (Premium, allowlist);
 * 'credits' = packs only (a free account that bought, or one that left
 * Premium): no month, and a feature that costs 0 (the week) stays Premium.
 * `packs` says whether the packs are on sale (app_config `packs_open`).
 */

export const aiKeys = {
  all: ['ai'] as const,
  access: () => [...aiKeys.all, 'access'] as const,
};

/**
 * The consent text version this build shows (components/dayVoice/AiConsent).
 * Bump it with every material change of that text. The server's
 * `consent_version` (app_config `ai`) is the version it REQUIRES; raising it
 * is a later, separate step (order below). From then on, whoever accepted an
 * older text has no valid consent: the Conte seu dia door (DayVoiceEntry)
 * disappears, with no explanation, until they switch the AI back on in
 * Ajustes › Sua IA, where they read and accept the new text.
 */
// 2 (18/11/2026): the text now covers the "Resumo da semana" — the week's
// numbers, mood notes and redeemed rewards go to the model, and the AI's
// observations are kept for the person (migration 20261118000005).
// 3 (30/11/2026): "Conte seu dia" reads any day the person tells, not only
// today, and the text now names that day's note. The server still REQUIRES 2
// on purpose: the only acceptance of 2 on file was the owner's, who asked for
// this.
// 4 (01/12/2026): the text now lists what each feature really sends (the
// practice names and mood tags of the week were missing), says the phone's
// voice service may send the audio to its own servers, and says what is kept
// at Perceva and at Anthropic (up to 30 days).
//
// PUBLISHING ORDER for any bump: 1) promote the app with the new text to
// production; 2) wait until the builds in use have it; 3) only then raise
// `consent_version` in app_config `ai`. The other way round,
// ai_consent_grant refuses the old text (`outdated`) and nobody on the
// current app can accept. Each acceptance records the version that was read.
export const AI_CONSENT_VERSION = 4;

export interface AiAccess {
  enabled: boolean;
  /** Where this account's AI comes from (servers before 20261207000001 send
   *  nothing: read it as 'monthly'). */
  plan?: 'monthly' | 'credits';
  /** The credit packs are on sale. Sent with or without the AI, so a free
   *  account knows it can buy. */
  packs?: boolean;
  /** A current consent (LGPD) is on file. Without it the server refuses. */
  consent?: boolean;
  consent_version?: number;
  used_today?: number;
  per_day?: number;
  /** This month's credits spent / granted (America/Sao_Paulo). The builds
   *  before the credits read only these two, so they stay. */
  used_month?: number;
  per_month?: number;
  /** Everything the person can spend now: what is left of the month plus
   *  the paid balance (packs, none sold yet). */
  credits_left?: number;
  /** The month's credits (the grant), e.g. 40. */
  credits_month?: number;
  credits_month_left?: number;
  credits_paid?: number;
  /** Credits per request, by feature (`day_voice`, `week`). */
  credit_cost?: Record<string, number>;
  /** The day the month's credits renew (YYYY-MM-DD). */
  renews_on?: string;
  max_chars?: number;
}

export function useAiAccess() {
  return useQuery({
    queryKey: aiKeys.access(),
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<AiAccess> => {
      const { data, error } = await supabase.rpc('ai_access');
      if (error) throw error;
      return (data ?? { enabled: false }) as AiAccess;
    },
  });
}

export interface DayVoicePractice {
  task_id: string;
  title: string;
  icon: string | null;
}

export interface DayVoiceDraft {
  date: string;
  mood: { value: number | null; tags: string[] } | null;
  note: string | null;
  complete: DayVoicePractice[];
  skip: DayVoicePractice[];
}

export type DayVoiceFailure =
  | 'disabled'
  | 'not_allowed'
  | 'no_consent'
  | 'rate_minute'
  | 'rate_day'
  | 'rate_month'
  | 'budget'
  | 'too_long'
  | 'empty_text'
  | 'bad_date'
  /** Local only: the server ignored the past day (an older deploy). */
  | 'past_unavailable'
  | 'not_understood'
  | 'ai_failed'
  | 'not_configured'
  | 'network';

export type DayVoiceResult =
  | {
      ok: true;
      request_id: string;
      draft: DayVoiceDraft;
      remark: string | null;
      lines: number;
      used_today?: number;
      per_day?: number;
      used_month?: number;
      per_month?: number;
      credits_left?: number;
      credits_month?: number;
    }
  | {
      ok: false;
      /** `rate_month` = no AI credits left (the month's and the paid). */
      reason: DayVoiceFailure;
      remark?: string | null;
      used_today?: number;
      per_day?: number;
      used_month?: number;
      per_month?: number;
      credits_left?: number;
      credits_month?: number;
      max_chars?: number;
    };

/** Sends the transcript; resolves with the draft or a typed failure (never
 *  throws for a business outcome, so the screen maps every reason to copy). */
export function useDayVoiceDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      text: string;
      locale: string;
      /** The local day being told (YYYY-MM-DD): today or a past one. */
      date: string;
    }): Promise<DayVoiceResult> => {
      const today = todayDateKey();
      const isPast = params.date < today;
      const { data, error } = await supabase.functions.invoke('perceva-ai', {
        body: {
          action: 'day_voice',
          text: params.text,
          today,
          ...(isPast
            ? {
                date: params.date,
                // The Home's cut for "this practice already existed that day"
                // (useDayDetail), in this phone's timezone.
                day_end: endOfLocalDay(noonOfDateKey(params.date)).toISOString(),
              }
            : {}),
          locale: params.locale === 'en' ? 'en' : 'pt',
        },
      });
      if (error || !data) return { ok: false, reason: 'network' };
      const res = data as DayVoiceResult;
      // A server that doesn't know `date` (an older deploy) would draft TODAY:
      // refuse it rather than log a past day's account on the wrong day.
      if (res.ok && isPast && res.draft.date !== params.date) {
        return { ok: false, reason: 'past_unavailable' };
      }
      return res;
    },
    // The quota moved (or came back): refresh the counter under the box.
    onSettled: () => qc.invalidateQueries({ queryKey: aiKeys.access() }),
  });
}

/**
 * The card's assertiveness metrics — numbers only, never text: how many
 * lines the AI proposed, how many the person unchecked, how many they
 * changed, and whether they confirmed without touching anything. Once per
 * request, own requests only (the RPC checks both). Fire and forget.
 */
export function recordAiOutcome(params: {
  requestId: string;
  proposed: number;
  unchecked: number;
  edited: number;
}): void {
  supabase
    .rpc('ai_record_outcome', {
      p_ref: params.requestId,
      p_proposed: params.proposed,
      p_unchecked: params.unchecked,
      p_edited: params.edited,
      p_untouched: params.unchecked === 0 && params.edited === 0,
    })
    .then(({ error }) => {
      if (error && __DEV__) console.warn('ai_record_outcome', error.message);
    });
}

/**
 * The LGPD consent. What the person tells about the day (sleep, mood,
 * smoking…) is health data, so nothing reaches the model before an explicit
 * yes on the consent screen — the server checks it on every request
 * (ai_begin → `no_consent`). Granting records the text version the person
 * read; revoking (Ajustes) keeps the record as proof and switches the AI off.
 */
export function useGrantAiConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<{ ok: boolean; reason?: string }> => {
      const { data, error } = await supabase.rpc('ai_consent_grant', { p_version: AI_CONSENT_VERSION });
      if (error) throw error;
      return (data ?? { ok: false }) as { ok: boolean; reason?: string };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: aiKeys.access() }),
  });
}

export function useRevokeAiConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const { error } = await supabase.rpc('ai_consent_revoke');
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: aiKeys.access() }),
  });
}

/** The closed list of reasons ai_report_create accepts. */
export const AI_REPORT_REASONS = ['offensive', 'wrong', 'harmful', 'other'] as const;
export type AiReportReason = (typeof AI_REPORT_REASONS)[number];

/** What is reported: a "Conte seu dia" draft by its request, or a week's
 *  observations by the week (the server finds the request). */
export type AiReportTarget = { requestId: string } | { weekStart: string };

/**
 * Reports AI content (the "Denunciar" sheet). Sends the reason and what
 * identifies the request, NEVER text: not the account of the day, the notes
 * or what the AI wrote. The server adds the feature, the date and the
 * account, only for the person's own requests, and deletes the report after
 * 180 days. Resolves false when there is nothing to report anymore (the
 * week's observations were deleted); throws on a failed call.
 */
export function useReportAi() {
  return useMutation({
    mutationFn: async (params: { reason: AiReportReason; target: AiReportTarget }): Promise<boolean> => {
      const { target } = params;
      const { data, error } = await supabase.rpc('ai_report_create', {
        p_reason: params.reason,
        ...('requestId' in target ? { p_ref: target.requestId } : { p_week: target.weekStart }),
      });
      if (error) throw error;
      return (data as { ok?: boolean } | null)?.ok === true;
    },
  });
}

/**
 * AI credits the person can spend now (`left`) out of the month's grant
 * (`total`), or null before the access loads. `left` includes the paid
 * balance once packs exist, so it can exceed `total` then.
 */
export function monthLeft(access: AiAccess | undefined): { left: number; total: number } | null {
  if (!access?.enabled) return null;
  if (access.credits_left != null && access.credits_month != null) {
    return { left: Math.max(access.credits_left, 0), total: access.credits_month };
  }
  // A server before the credits (20261125000001): the month's quota.
  if (access.per_month == null) return null;
  return {
    left: Math.max(access.per_month - (access.used_month ?? 0), 0),
    total: access.per_month,
  };
}

/** The account spends only bought credits (no month of its own). */
export function onPacksOnly(access: AiAccess | undefined): boolean {
  return access?.enabled === true && access.plan === 'credits';
}

/** What one request of `feature` costs, in credits: null before the access
 *  loads (or from a server without prices), 1 for a feature the table does
 *  not list — the server's own default. */
export function creditCost(access: AiAccess | undefined, feature: 'day_voice' | 'week'): number | null {
  if (!access?.enabled || !access.credit_cost) return null;
  const c = access.credit_cost[feature];
  return typeof c === 'number' && c >= 0 ? c : 1;
}
