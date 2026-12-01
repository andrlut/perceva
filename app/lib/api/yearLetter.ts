import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useAuthUserId } from '@/lib/auth';
import type { DimensionId, YearLetter } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';

/**
 * "Carta pra 2027" — data layer over `year_letter` (campaign rules live in
 * lib/letter.ts).
 *
 * Versioned, like `life_vision`: every save INSERTS a row and the newest one
 * of a year is the letter. There is no update (no grant, no policy), so
 * rewriting never loses what was written before. "Apagar" deletes every
 * version of that year (LGPD art. 18). Validation lives in the table
 * (lengths, an area per wish, the first step must be the person's own
 * practice).
 *
 * The wish text is private: nothing here is embedded into another query and
 * no function reads the table. What may be shown to someone else is only the
 * catalog practice a wish points at (`templateId`).
 */

export const YEAR_WISHES_MAX = 3;
export const YEAR_WISH_LEN = 140;

/** The owner is part of the key: a letter is only ever read back under the
 *  account that wrote it, whatever else the cache still holds. */
export const yearLetterKeys = {
  all: ['year_letter'] as const,
  year: (userId: string | null, year: number) =>
    [...yearLetterKeys.all, userId ?? 'signed-out', year] as const,
};

export interface YearWish {
  text: string;
  dim: DimensionId;
  /** The catalog practice chosen as this wish's first step, or null. */
  templateId: string | null;
  /** The person's own adopted copy of it (null when none, or deleted). */
  taskId: string | null;
}

export interface YearLetterView {
  id: string;
  year: number;
  /** When this version was kept. */
  createdAt: string;
  /** The filled wishes, in order (1 to 3). */
  wishes: YearWish[];
}

export function wishesOf(row: YearLetter): YearWish[] {
  const out: YearWish[] = [
    {
      text: row.wish_1,
      dim: row.wish_1_dim,
      templateId: row.wish_1_template,
      taskId: row.wish_1_task_id,
    },
  ];
  if (row.wish_2 && row.wish_2_dim) {
    out.push({
      text: row.wish_2,
      dim: row.wish_2_dim,
      templateId: row.wish_2_template,
      taskId: row.wish_2_task_id,
    });
  }
  if (row.wish_3 && row.wish_3_dim) {
    out.push({
      text: row.wish_3,
      dim: row.wish_3_dim,
      templateId: row.wish_3_template,
      taskId: row.wish_3_task_id,
    });
  }
  return out;
}

async function fetchLetter(year: number): Promise<YearLetterView | null> {
  const { data, error } = await supabase
    .from('year_letter')
    .select('*')
    .eq('year', year)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const row = data as YearLetter | null;
  if (!row) return null;
  return { id: row.id, year: row.year, createdAt: row.created_at, wishes: wishesOf(row) };
}

/**
 * The person's letter for `year` (null = never written).
 *
 * `client` is for the one caller that sits ABOVE the QueryClientProvider
 * (the notification setup in the root layout): without it useQuery throws
 * there, at boot. Everything else reads the provider's client.
 */
export function useYearLetter(year: number, enabled = true, client?: QueryClient) {
  const userId = useAuthUserId();
  return useQuery(
    {
      queryKey: yearLetterKeys.year(userId, year),
      queryFn: () => fetchLetter(year),
      // Nothing is read, and nothing cached is served, without a known owner.
      enabled: enabled && userId != null,
      // It only changes when this person saves or deletes, and both invalidate.
      staleTime: 5 * 60_000,
    },
    client,
  );
}

/** What the writer holds for one wish. Empty rows are dropped on save. */
export interface YearWishDraft {
  text: string;
  dim: DimensionId | null;
}

/** The wishes a draft would keep: trimmed, empty ones dropped, so a filled
 *  third under an empty second moves up. */
export function draftWishes(draft: readonly YearWishDraft[]): YearWishDraft[] {
  return draft
    .map((w) => ({ text: w.text.trim(), dim: w.dim }))
    .filter((w) => w.text.length > 0)
    .slice(0, YEAR_WISHES_MAX);
}

/** Why a draft can't move on yet, or null when it can. */
export function draftProblem(draft: readonly YearWishDraft[]): 'needFirst' | 'needArea' | null {
  const wishes = draftWishes(draft);
  if (wishes.length === 0) return 'needFirst';
  if (wishes.some((w) => w.dim == null)) return 'needArea';
  return null;
}

export function useSaveYearLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { year: number; wishes: YearWish[] }) => {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      if (sessionErr) throw sessionErr;
      const userId = sessionData.session?.user.id;
      if (!userId) throw new Error('Not authenticated');

      const wishes = input.wishes.slice(0, YEAR_WISHES_MAX);
      const first = wishes[0];
      if (!first) throw new Error('Empty letter');
      const at = (i: number) => wishes[i] ?? null;

      const { error } = await supabase.from('year_letter').insert({
        character_id: userId,
        year: input.year,
        wish_1: first.text,
        wish_1_dim: first.dim,
        wish_1_template: first.templateId,
        wish_1_task_id: first.taskId,
        wish_2: at(1)?.text ?? null,
        wish_2_dim: at(1)?.dim ?? null,
        wish_2_template: at(1)?.templateId ?? null,
        wish_2_task_id: at(1)?.taskId ?? null,
        wish_3: at(2)?.text ?? null,
        wish_3_dim: at(2)?.dim ?? null,
        wish_3_template: at(2)?.templateId ?? null,
        wish_3_task_id: at(2)?.taskId ?? null,
      });
      if (error) throw error;
    },
    // Returned, so the save only resolves once the letter was read back:
    // the sealed screen opens on what was actually kept.
    onSettled: () => qc.invalidateQueries({ queryKey: yearLetterKeys.all }),
  });
}

/** Deletes every version of that year's letter. The practices stay. */
export function useDeleteYearLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (year: number) => {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      if (sessionErr) throw sessionErr;
      const userId = sessionData.session?.user.id;
      if (!userId) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('year_letter')
        .delete()
        .eq('character_id', userId)
        .eq('year', year);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: yearLetterKeys.all }),
  });
}
