import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { characterKeys, type CharacterWithProfile } from '@/lib/api/character';
import type { SubId } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';
import { WEEKLY_CHALLENGE_FLAG } from '@/lib/weeklyChallenge';

/**
 * Desafio da semana — camada de dados. Tudo passa por três funções do banco
 * (migration 20261219000001): ler, aceitar ou trocar, cumprir. O valor do
 * bônus e as regras (uma semana, um desafio; dias contados; uma paga só)
 * moram no servidor; daqui só vai o que a pessoa escolheu.
 *
 * Doutrina da semana (a de lib/api/week.ts): a semana é do aparelho. O app
 * manda `week_start` ao aceitar; a leitura pede só "hoje" e recebe o desafio
 * cuja janela contém o dia, então mudar o início da semana nos Ajustes não
 * esconde um desafio já aceito.
 */
export type WeeklyChallengeKind = 'free' | 'practice';

export interface WeeklyChallenge {
  id: string;
  week_start: string;
  week_end: string;
  kind: WeeklyChallengeKind;
  /** O texto gravado ao aceitar (no tipo practice, o título da prática). */
  title: string;
  /** Chave do catálogo do app, quando veio dele. */
  template_id: string | null;
  sub_id: SubId | null;
  task_id: string | null;
  /** O título ATUAL da prática (null se ela não existe mais). */
  task_title: string | null;
  target_days: number | null;
  /** Dias locais (YYYY-MM-DD) com a prática concluída, dentro da semana. */
  done_days: string[];
  /** Pode pegar o bônus? Livre: sempre. Prática: bateu os dias. */
  met: boolean;
  reward_coins: number;
  source: 'app' | 'mcp';
  completed_at: string | null;
}

export interface WeeklyChallengeState {
  /** O interruptor do servidor (app_config). Desligado, nada aparece. */
  enabled: boolean;
  /** O bônus em vigor pra um desafio aceito agora. */
  bonus_coins: number;
  challenge: WeeklyChallenge | null;
}

export const weeklyChallengeKeys = {
  all: ['weeklyChallenge'] as const,
  day: (todayKey: string) => [...weeklyChallengeKeys.all, todayKey] as const,
};

export function useWeeklyChallenge(todayKey: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: weeklyChallengeKeys.day(todayKey),
    queryFn: async (): Promise<WeeklyChallengeState> => {
      const { data, error } = await supabase.rpc('get_weekly_challenge', {
        p_today: todayKey,
      });
      if (error) throw error;
      return data as WeeklyChallengeState;
    },
  });
}

export type SetWeeklyChallengeInput = {
  weekStartKey: string;
  todayKey: string;
} & (
  | { kind: 'free'; title: string; templateId: string | null; subId: SubId | null }
  | { kind: 'practice'; taskId: string; targetDays: number }
);

export type SetWeeklyChallengeResult =
  | { status: 'set'; challenge: WeeklyChallenge }
  /** A semana já tem um desafio cumprido: não troca. */
  | { status: 'already_completed'; challenge: WeeklyChallenge }
  /** A semana pedida pisa nos dias de um desafio anterior. */
  | { status: 'week_overlap'; next_start: string };

/** Aceita o desafio da semana, ou troca o que ainda não foi cumprido. */
export function useSetWeeklyChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SetWeeklyChallengeInput): Promise<SetWeeklyChallengeResult> => {
      const { data, error } = await supabase.rpc('set_weekly_challenge', {
        p_week_start: input.weekStartKey,
        p_today: input.todayKey,
        p_kind: input.kind,
        ...(input.kind === 'free'
          ? {
              p_title: input.title,
              p_template_id: input.templateId,
              p_sub_id: input.subId,
            }
          : { p_task_id: input.taskId, p_target_days: input.targetDays }),
      });
      if (error) throw error;
      return data as SetWeeklyChallengeResult;
    },
    onSuccess: (result, input) => {
      if (result.status !== 'week_overlap') {
        queryClient.setQueryData<WeeklyChallengeState>(
          weeklyChallengeKeys.day(input.todayKey),
          (prev) => (prev ? { ...prev, challenge: result.challenge } : prev),
        );
      }
      // Aceitar liga o desafio no perfil (o servidor grava; aqui só espelha).
      queryClient.setQueryData<CharacterWithProfile>(characterKeys.me(), (prev) =>
        prev && result.status === 'set'
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                modules: { ...prev.profile.modules, [WEEKLY_CHALLENGE_FLAG]: true },
              },
            }
          : prev,
      );
      queryClient.invalidateQueries({ queryKey: weeklyChallengeKeys.all });
    },
  });
}

export type CompleteWeeklyChallengeResult =
  | { status: 'completed'; reward_coins: number; coins: number }
  | { status: 'already_completed' }
  /** A semana do desafio já passou: não paga. */
  | { status: 'expired' }
  /** Desafio de prática sem os dias: `done` de `target`. */
  | { status: 'not_met'; done: number; target: number };

/** Marca cumprido e recebe o bônus. O servidor confere e paga uma vez só. */
export function useCompleteWeeklyChallenge() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (challengeId: string): Promise<CompleteWeeklyChallengeResult> => {
      const { data, error } = await supabase.rpc('complete_weekly_challenge', {
        p_id: challengeId,
      });
      if (error) throw error;
      return data as CompleteWeeklyChallengeResult;
    },
    onSuccess: (result) => {
      if (result.status === 'completed') {
        // O saldo que o servidor devolveu, na hora (o refetch confirma).
        queryClient.setQueryData<CharacterWithProfile>(characterKeys.me(), (prev) =>
          prev ? { ...prev, character: { ...prev.character, coins: result.coins } } : prev,
        );
        queryClient.invalidateQueries({ queryKey: characterKeys.me() });
      }
      // Qualquer resposta muda o que o cartão deve mostrar.
      queryClient.invalidateQueries({ queryKey: weeklyChallengeKeys.all });
    },
  });
}
