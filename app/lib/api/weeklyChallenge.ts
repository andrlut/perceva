import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { characterKeys, type CharacterWithProfile } from '@/lib/api/character';
import type { SubId } from '@/lib/db/types';
import { supabase } from '@/lib/supabase';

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
 *
 * Frescor: a leitura vale por alguns minutos (não relê a cada volta pra
 * Hoje). O que muda o desafio avisa: aceitar e cumprir gravam a resposta do
 * servidor no cache; concluir, desfazer ou apagar uma prática invalida
 * (lib/api/tasks.ts), porque é o que anda os dias de um desafio de prática.
 */
interface WeeklyChallengeBase {
  id: string;
  week_start: string;
  week_end: string;
  /** Livre: o texto gravado ao aceitar. Prática: o nome ATUAL da prática. */
  title: string;
  sub_id: SubId | null;
  /** O dia do aceite (ou da troca): um desafio de prática conta daqui. */
  counts_from: string;
  /** Dias locais (YYYY-MM-DD) com a prática concluída, do aceite ao fim. */
  done_days: string[];
  /** Pode pegar o bônus? Livre: sempre. Prática: bateu os dias. */
  met: boolean;
  reward_coins: number;
  source: 'app' | 'mcp';
  completed_at: string | null;
}

/** Uma ação da semana em texto; a pessoa marca quando fez. */
export type FreeChallenge = WeeklyChallengeBase & {
  kind: 'free';
  /** Chave do catálogo do app, quando veio dele. */
  template_id: string | null;
  task_id: null;
  target_days: null;
};

/** Uma prática dela em N dias da semana; o servidor conta os dias. */
export type PracticeChallenge = WeeklyChallengeBase & {
  kind: 'practice';
  template_id: null;
  /** null só num desafio já cumprido cuja prática foi apagada depois. */
  task_id: string | null;
  target_days: number;
};

export type WeeklyChallenge = FreeChallenge | PracticeChallenge;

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

const STALE_MS = 5 * 60 * 1000;

/** Pra quem puxa a tela pra atualizar: relê o desafio que estiver à vista. */
export function useRefreshWeeklyChallenge() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: weeklyChallengeKeys.all });
}

export function useWeeklyChallenge(todayKey: string, enabled = true) {
  return useQuery({
    enabled,
    staleTime: STALE_MS,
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
      // `week_overlap` não mudou nada. Nos outros dois a resposta já é o
      // desafio da semana como o servidor o vê: vai direto pro cache.
      if (result.status === 'week_overlap') return;
      queryClient.setQueryData<WeeklyChallengeState>(
        weeklyChallengeKeys.day(input.todayKey),
        (prev) => (prev ? { ...prev, challenge: result.challenge } : prev),
      );
    },
    // Recusou (a prática saiu, o servidor desligou): o cartão estava atrás.
    onError: () => queryClient.invalidateQueries({ queryKey: weeklyChallengeKeys.all }),
  });
}

export type CompleteWeeklyChallengeResult =
  /** `coins` é o saldo novo; `challenge` é o desafio já cumprido. */
  | { status: 'completed'; reward_coins: number; coins: number; challenge: WeeklyChallenge }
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
      if (result.status !== 'completed') {
        // O cartão estava atrás do servidor (cumprido em outro aparelho,
        // semana virou, dia desfeito): relê.
        queryClient.invalidateQueries({ queryKey: weeklyChallengeKeys.all });
        return;
      }
      // A resposta traz tudo o que mudou: o saldo e o desafio cumprido.
      queryClient.setQueryData<CharacterWithProfile>(characterKeys.me(), (prev) =>
        prev ? { ...prev, character: { ...prev.character, coins: result.coins } } : prev,
      );
      queryClient.setQueriesData<WeeklyChallengeState>(
        { queryKey: weeklyChallengeKeys.all },
        (prev) =>
          prev?.challenge?.id === result.challenge.id
            ? { ...prev, challenge: result.challenge }
            : prev,
      );
    },
    onError: () => queryClient.invalidateQueries({ queryKey: weeklyChallengeKeys.all }),
  });
}
