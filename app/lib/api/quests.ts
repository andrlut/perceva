import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  Quest,
  QuestDayWindow,
  QuestRequirement,
  QuestRequirementWithProgress,
  QuestTemplate,
  QuestWithProgress,
  SubId,
} from '@/lib/db/types';
import { DAY_KIND, QUEST_CATALOG_CLIENT, isDayTemplate } from '@/lib/quests/days';
import { supabase } from '@/lib/supabase';

import { characterKeys, type CharacterWithProfile } from './character';

export const questKeys = {
  all: ['quests'] as const,
  active: () => [...questKeys.all, 'active'] as const,
  templates: () => [...questKeys.all, 'templates'] as const,
  /** The day-mission catalog (quest_catalog), apart from the legacy one. */
  dayTemplates: () => [...questKeys.all, 'dayTemplates'] as const,
  /** Standalone progress for accumulate_sub_stars quests. */
  subStarsProgress: (questId: string, subId: SubId) =>
    [...questKeys.all, 'progress', questId, 'sub_stars', subId] as const,
};

/**
 * Active + completed-recently quests with computed progress per requirement.
 * Also expires overdue active quests on read (calls expire_overdue_quests RPC
 * once per fetch — server-side; idempotent and cheap).
 */
export function useQuests(opts?: { enabled?: boolean }) {
  return useQuery({
    enabled: opts?.enabled ?? true,
    queryKey: questKeys.active(),
    queryFn: async (): Promise<QuestWithProgress[]> => {
      // 0. Expire overdue ones first (cheap, server-side). Errors are
      //    non-fatal — progress still renders correctly.
      try {
        await supabase.rpc('expire_overdue_quests');
      } catch {
        // ignore
      }

      // 1. Pull all of this user's quests + their requirements in one shot.
      const { data: questRows, error: qErr } = await supabase
        .from('quest')
        .select('*, quest_requirement(*)')
        .order('created_at', { ascending: false });
      if (qErr) throw qErr;

      type QuestRow = Quest & { quest_requirement: QuestRequirement[] };
      const quests = (questRows ?? []) as unknown as QuestRow[];

      // Short-circuit when nothing to count.
      if (quests.length === 0) return [];

      // 2. Compute progress for every requirement. Group by kind so we batch
      //    the DB calls, but keep mapping simple per-quest at the end.
      const progressByReqId = new Map<string, number>();

      // Group requirements by quest so we know each quest's window.
      const allReqs = quests.flatMap((q) =>
        q.quest_requirement.map((r) => ({ quest: q, requirement: r })),
      );

      // 2a. complete_task_n_times — count task_completion rows per (task_id, started_at..deadline)
      const taskReqs = allReqs.filter(
        ({ requirement }) =>
          requirement.kind === 'complete_task_n_times' && requirement.task_id,
      );
      for (const { quest, requirement } of taskReqs) {
        const { count, error } = await supabase
          .from('task_completion')
          .select('id', { count: 'exact', head: true })
          .eq('task_id', requirement.task_id!)
          .gte('completed_at', quest.started_at)
          .lte('completed_at', quest.deadline);
        if (!error) progressByReqId.set(requirement.id, count ?? 0);
      }

      // 2b. complete_any_in_dim — count completions on tasks under any sub
      // belonging to the given dim. Resolved via task → dimension_sub.
      const dimReqs = allReqs.filter(
        ({ requirement }) =>
          requirement.kind === 'complete_any_in_dim' && requirement.dimension_id,
      );
      for (const { quest, requirement } of dimReqs) {
        // Tasks whose sub belongs to this dim.
        const { data: linkedTasks, error: ltErr } = await supabase
          .from('task')
          .select('id, dimension_sub!inner(dimension_id)')
          .eq('dimension_sub.dimension_id', requirement.dimension_id!);
        if (ltErr) continue;
        const taskIds = (linkedTasks ?? []).map((r) => (r as { id: string }).id);
        if (taskIds.length === 0) {
          progressByReqId.set(requirement.id, 0);
          continue;
        }
        const { count, error: cErr } = await supabase
          .from('task_completion')
          .select('id', { count: 'exact', head: true })
          .in('task_id', taskIds)
          .gte('completed_at', quest.started_at)
          .lte('completed_at', quest.deadline);
        if (!cErr) progressByReqId.set(requirement.id, count ?? 0);
      }

      // 2c. reach_skill_value — max skill_log.value within window
      const skillReqs = allReqs.filter(
        ({ requirement }) =>
          requirement.kind === 'reach_skill_value' && requirement.skill_id,
      );
      for (const { quest, requirement } of skillReqs) {
        const { data: logs, error: lErr } = await supabase
          .from('skill_log')
          .select('value')
          .eq('skill_id', requirement.skill_id!)
          .gte('logged_at', quest.started_at)
          .lte('logged_at', quest.deadline)
          .order('value', { ascending: false })
          .limit(1);
        if (!lErr) {
          const max = logs && logs.length > 0 ? Number(logs[0]!.value) : 0;
          progressByReqId.set(requirement.id, max);
        }
      }

      // 2c2. accumulate_sub_stars — sum task_completion_sub.stars via RPC.
      // The RPC scopes by quest.character_id and window for us.
      const subStarsReqs = allReqs.filter(
        ({ requirement }) =>
          requirement.kind === 'accumulate_sub_stars' && requirement.sub_id,
      );
      for (const { quest, requirement } of subStarsReqs) {
        const { data: stars, error: sErr } = await supabase.rpc(
          'sub_stars_progress',
          { p_quest_id: quest.id, p_sub_id: requirement.sub_id! },
        );
        if (!sErr) {
          progressByReqId.set(requirement.id, Number(stars ?? 0));
        }
      }

      // 2d. challenge quests — read max(value) per quest from quest_challenge_log.
      const challengeIds = quests
        .filter((q) => q.quest_type === 'challenge' && q.status === 'active')
        .map((q) => q.id);
      const maxByChallengeId = new Map<string, number>();
      if (challengeIds.length > 0) {
        const { data: logs } = await supabase
          .from('quest_challenge_log')
          .select('quest_id, value')
          .in('quest_id', challengeIds);
        for (const log of (logs ?? []) as { quest_id: string; value: number }[]) {
          const cur = maxByChallengeId.get(log.quest_id) ?? 0;
          const v = Number(log.value);
          if (v > cur) maxByChallengeId.set(log.quest_id, v);
        }
      }

      // 2e. complete_task_n_days — the server counts the days (the same rule
      //     complete_quest checks), one batched call for every day quest.
      const dayWindowByReqId = new Map<string, QuestDayWindow>();
      const dayQuestIds = [
        ...new Set(
          allReqs
            .filter(({ requirement }) => requirement.kind === DAY_KIND)
            .map(({ quest }) => quest.id),
        ),
      ];
      if (dayQuestIds.length > 0) {
        const { data: dayRows, error: dErr } = await supabase.rpc('quest_days', {
          p_quest_ids: dayQuestIds,
        });
        if (!dErr) {
          for (const row of (dayRows ?? []) as {
            requirement_id: string;
            first_day: string;
            last_day: string;
            done_days: string[] | null;
          }[]) {
            const doneDays = row.done_days ?? [];
            dayWindowByReqId.set(row.requirement_id, {
              firstDay: row.first_day,
              lastDay: row.last_day,
              doneDays,
            });
            progressByReqId.set(row.requirement_id, doneDays.length);
          }
        }
      }

      // 3. Stitch into QuestWithProgress.
      return quests.map<QuestWithProgress>((q) => {
        const requirements: QuestRequirementWithProgress[] = q.quest_requirement
          .slice()
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((r) => {
            const count = progressByReqId.get(r.id) ?? 0;
            const target =
              r.kind === 'reach_skill_value'
                ? Number(r.min_value ?? 0)
                : Number(r.target_count ?? 0);
            const isMet = count >= target;
            const dayWindow = dayWindowByReqId.get(r.id);
            return {
              requirement: r,
              currentCount: count,
              isMet,
              ...(dayWindow ? { dayWindow } : {}),
            };
          });
        const currentChallengeValue = maxByChallengeId.get(q.id) ?? 0;
        const challengeMet =
          q.quest_type === 'challenge' &&
          q.challenge_target_value != null &&
          currentChallengeValue >= Number(q.challenge_target_value);
        const isComplete =
          q.status === 'active' &&
          (challengeMet ||
            (requirements.length > 0 && requirements.every((rr) => rr.isMet)));
        return {
          quest: q,
          requirements,
          currentChallengeValue,
          isComplete,
        };
      });
    },
  });
}

/**
 * Append a row to `quest_challenge_log` for a challenge-type quest via
 * the `log_quest_challenge_progress` RPC. The RPC also auto-completes
 * the quest when the logged value reaches `challenge_target_value`,
 * so on success we invalidate the active quests + character (for the
 * XP/coin credit) caches.
 */
export function useLogChallengeProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: { questId: string; value: number }) => {
      const { error } = await supabase.rpc('log_quest_challenge_progress', {
        p_quest_id: params.questId,
        p_value: params.value,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
      queryClient.invalidateQueries({ queryKey: characterKeys.me() });
    },
  });
}

export function useQuestTemplates(opts?: { enabled?: boolean }) {
  return useQuery({
    enabled: opts?.enabled ?? true,
    queryKey: questKeys.templates(),
    queryFn: async (): Promise<QuestTemplate[]> => {
      const { data, error } = await supabase
        .from('quest_template')
        .select('*')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (data ?? []) as QuestTemplate[];
    },
  });
}

/**
 * The day missions (Missões de saúde). They live in the same quest_template
 * table but with `min_client` 1, so only quest_catalog hands them out: the
 * store apps read the table directly and never see a mission they cannot
 * start.
 */
export function useDayQuestTemplates(opts?: { enabled?: boolean }) {
  return useQuery({
    enabled: opts?.enabled ?? true,
    queryKey: questKeys.dayTemplates(),
    queryFn: async (): Promise<QuestTemplate[]> => {
      const { data, error } = await supabase.rpc('quest_catalog', {
        p_client: QUEST_CATALOG_CLIENT,
      });
      if (error) throw error;
      return ((data ?? []) as QuestTemplate[]).filter(isDayTemplate);
    },
    staleTime: 5 * 60_000,
  });
}

/**
 * Start a day mission pointing at the practice that counts. `today` is the
 * device's local day: the window is today + the template's span.
 */
export function useStartDayQuest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      templateId: string;
      taskId: string;
      today: string;
    }): Promise<string> => {
      const { data, error } = await supabase.rpc('start_day_quest', {
        p_template_id: params.templateId,
        p_task_id: params.taskId,
        p_today: params.today,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
    },
  });
}

export function useStartQuestFromTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (templateId: string): Promise<string> => {
      const { data, error } = await supabase.rpc('start_quest_from_template', {
        p_template_id: templateId,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
    },
  });
}

export interface CustomQuestPayload {
  title: string;
  description?: string | null;
  deadline: string; // ISO
  reward_xp: number;
  reward_coins: number;
  allow_partial: boolean;
  requirements: {
    kind:
      | 'complete_task_n_times'
      | 'complete_any_in_dim'
      | 'reach_skill_value'
      | 'accumulate_sub_stars';
    task_id?: string | null;
    dimension_id?: string | null;
    skill_id?: string | null;
    /** Requerido por `accumulate_sub_stars` (CHECK quest_requirement_kind_payload). */
    sub_id?: SubId | null;
    target_count?: number;
    min_value?: number;
    /**
     * Uma missão multi-sub tem N requisitos do MESMO kind; o cliente os
     * ordena por esta coluna. Só passou a ser escrito pela RPC em
     * 20260904000002 — junto com `sub_id`, que ela também nunca preencheu.
     */
    sort_order?: number;
  }[];
}

export function useStartCustomQuest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CustomQuestPayload): Promise<string> => {
      const { data, error } = await supabase.rpc('start_custom_quest', {
        p_payload: payload,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
    },
  });
}

export interface CompleteQuestResult {
  reward_xp: number;
  reward_coins: number;
}

export function useCompleteQuest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (questId: string): Promise<CompleteQuestResult> => {
      const { data, error } = await supabase.rpc('complete_quest', {
        p_quest_id: questId,
      });
      if (error) throw error;
      return data as CompleteQuestResult;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
      queryClient.invalidateQueries({ queryKey: characterKeys.me() });

      // Optimistic char bump so the reward feels instant.
      const prev = queryClient.getQueryData<CharacterWithProfile>(characterKeys.me());
      if (prev) {
        queryClient.setQueryData<CharacterWithProfile>(characterKeys.me(), {
          ...prev,
          character: {
            ...prev.character,
            total_xp: prev.character.total_xp + result.reward_xp,
            coins: prev.character.coins + result.reward_coins,
          },
        });
      }
    },
  });
}

export function useAbandonQuest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (questId: string): Promise<void> => {
      const { error } = await supabase
        .from('quest')
        .update({ status: 'abandoned' })
        .eq('id', questId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: questKeys.active() });
    },
  });
}

/**
 * Standalone progress hook for `accumulate_sub_stars` quests. Callers that
 * only need the running star total (without the full QuestWithProgress
 * graph) can use this — e.g. a compact QuestCard variant.
 *
 * The underlying RPC is also called inside `useQuests`, so unless you need
 * a cache key independent of the main quest list, prefer reading from there.
 */
export function useSubStarsProgress(
  questId: string | null | undefined,
  subId: SubId | null | undefined,
) {
  return useQuery({
    queryKey:
      questId && subId
        ? questKeys.subStarsProgress(questId, subId)
        : ['quests', 'progress', 'noop'],
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc('sub_stars_progress', {
        p_quest_id: questId,
        p_sub_id: subId,
      });
      if (error) throw error;
      return Number(data ?? 0);
    },
    enabled: !!questId && !!subId,
    staleTime: 30_000,
  });
}
