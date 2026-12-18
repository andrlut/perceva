import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthUserId } from '@/lib/auth';
import type { BonecoLook } from '@/lib/boneco/protocolo';
import { instante } from '@/lib/boneco/sincroniza';
import { supabase } from '@/lib/supabase';

/**
 * O boneco na conta (migration 20261215000001_avatar_look).
 *
 * - `avatar_access()` diz se esta conta guarda o boneco no servidor: a linha `avatar` do app_config
 *   (só o servidor lê) liga pra uma lista de contas antes de abrir pra todos.
 * - `avatar_look` tem uma linha por conta (o look, nunca a foto nem as escolhas de inclusão, que ficam no
 *   aparelho). O app só LÊ a própria linha (RLS).
 * - `set_avatar(p_look, p_em)` é a única escrita. O servidor confere o look contra o catálogo dele e a regra
 *   do Premium (quem não assina só mantém a peça Premium que já vestia NAQUELE campo) e devolve o look
 *   normalizado com o `updated_at` (relógio do servidor) e o `saved_at` (a hora do Salvar que o aparelho
 *   mandou em `p_em`). Recusas: 'avatar_off' (sem acesso), 'avatar_invalid' (look que o catálogo do
 *   servidor não conhece), 'premium_required' e, desde a v4 (18/12), 'item_required' (uma peça ganha
 *   — fantasia, evento, parceria — que não está no inventário `avatar_owned` da conta).
 *
 * Quem decide o que fazer com cada resposta é lib/boneco/store.ts; aqui só se fala com o servidor. Nada
 * daqui roda pra quem não vê o boneco (lib/boneco/flags.ts): os hooks recebem esse portão no `enabled`.
 */

/** O dono está na chave: o boneco de uma conta nunca é lido debaixo de outra. */
export const avatarKeys = {
  all: ['avatar'] as const,
  access: (uid: string | null) => [...avatarKeys.all, 'access', uid ?? 'signed-out'] as const,
  look: (uid: string | null) => [...avatarKeys.all, 'look', uid ?? 'signed-out'] as const,
};

export interface AvatarAccess {
  enabled: boolean;
}

/** a linha da conta */
export interface AvatarServerLook {
  look: BonecoLook;
  /** ISO, do relógio do servidor: quando a conta recebeu */
  updatedAt: string;
  /** ISO: quando a pessoa salvou (relógio do aparelho que mandou, nunca no futuro do servidor) */
  savedAt: string;
}

/** `network` = qualquer coisa que não seja uma recusa do servidor (sem internet, erro, resposta estranha) */
export type AvatarSaveFailure = 'avatar_off' | 'avatar_invalid' | 'premium_required' | 'item_required' | 'network';

export type AvatarSaveResult =
  | ({ ok: true } & AvatarServerLook)
  | { ok: false; reason: AvatarSaveFailure };

/**
 * Grava na conta `uid` (o dono vem junto pra resposta cair na chave certa do cache) o `look` salvo em `em`
 * (a hora do Salvar, ISO).
 */
export type AvatarGravador = (uid: string, look: BonecoLook, em: string) => Promise<AvatarSaveResult>;

/**
 * Prazo de cada chamada, e de uma gravação inteira (a sessão + a RPC). O fetch do React Native não desiste
 * sozinho: uma chamada pendurada travaria a fila de gravações (lib/boneco/store.ts) e, num celular sem
 * boneco, a espera do Perfil pela conta. Estourou = 'network' (se a gravação chegou mesmo assim, a próxima
 * conferência vê o look igual e só anota).
 */
const PRAZO_MS = 15_000;

async function comPrazo<T>(faz: (signal: AbortSignal) => PromiseLike<T>): Promise<T> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), PRAZO_MS);
  try {
    return await faz(ctrl.signal);
  } finally {
    clearTimeout(id);
  }
}

/**
 * Tenta de novo uma vez só o que pode ser passageiro (sem internet: o supabase-js devolve `code` vazio).
 * Não repete:
 *  - o que estourou o prazo (a mensagem começa com 'AbortError'): repetir dobraria a espera do Perfil;
 *  - um erro com código (do Postgres ou do PostgREST, ex.: a função ainda não existe no banco), que daria
 *    o mesmo na segunda vez.
 */
function tentaDeNovo(falhas: number, err: unknown): boolean {
  const e = err as { code?: unknown; message?: unknown } | null;
  if (typeof e?.message === 'string' && e.message.startsWith('AbortError')) return false;
  return falhas < 1 && !(typeof e?.code === 'string' && e.code.length > 0);
}

function asLook(raw: unknown): BonecoLook | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return typeof (raw as { v?: unknown }).v === 'number' ? (raw as BonecoLook) : null;
}

/** As recusas do set_avatar (raise com a mensagem exata, hint 'avatar'); o resto é rede. */
export function avatarFailure(err: unknown): AvatarSaveFailure {
  const raw = (err as { message?: unknown } | null)?.message;
  const msg = typeof raw === 'string' ? raw : '';
  if (msg.includes('premium_required')) return 'premium_required';
  if (msg.includes('item_required')) return 'item_required';
  if (msg.includes('avatar_invalid')) return 'avatar_invalid';
  if (msg.includes('avatar_off')) return 'avatar_off';
  return 'network';
}

export async function fetchAvatarAccess(): Promise<AvatarAccess> {
  const { data, error } = await comPrazo((signal) =>
    supabase.rpc('avatar_access').abortSignal(signal),
  );
  if (error) throw error;
  return { enabled: (data as { enabled?: unknown } | null)?.enabled === true };
}

/** A linha da conta, ou null quando ela não tem boneco (ou o que veio não é um look). */
export async function fetchAvatarLook(uid: string): Promise<AvatarServerLook | null> {
  const { data, error } = await comPrazo((signal) =>
    supabase
      .from('avatar_look')
      .select('look, updated_at, saved_at')
      .eq('user_id', uid)
      .abortSignal(signal)
      .maybeSingle(),
  );
  if (error) throw error;
  const row = data as { look?: unknown; updated_at?: unknown; saved_at?: unknown } | null;
  const look = asLook(row?.look);
  if (!look || typeof row?.updated_at !== 'string' || typeof row?.saved_at !== 'string') return null;
  return { look, updatedAt: row.updated_at, savedAt: row.saved_at };
}

/**
 * Grava o look na conta. Nunca lança: toda saída vira um AvatarSaveResult, e nunca demora mais que
 * PRAZO_MS (a leitura da sessão, que pode renovar o token pela rede, conta junto). Só grava se a sessão
 * ainda é de `uid` (trocou de conta no meio do caminho = não grava o boneco de uma na outra; volta como
 * 'network' e o aparelho tenta de novo quando essa conta voltar).
 */
export async function saveAvatarLook(uid: string, look: BonecoLook, em: string): Promise<AvatarSaveResult> {
  let desistiu = false;
  const corpo = async (): Promise<AvatarSaveResult> => {
    try {
      const { data: auth } = await supabase.auth.getSession();
      // estourou o prazo enquanto a sessão era lida: não sai gravação atrasada depois da resposta
      if (desistiu || auth.session?.user.id !== uid) return { ok: false, reason: 'network' };
      // uma hora que não dá pra ler vira "agora" no servidor (nunca um erro que travaria o look)
      const ms = instante(em);
      const { data, error } = await comPrazo((signal) =>
        supabase
          .rpc('set_avatar', { p_look: look, p_em: ms > 0 ? new Date(ms).toISOString() : null })
          .abortSignal(signal),
      );
      if (error) return { ok: false, reason: avatarFailure(error) };
      const res = data as { look?: unknown; updated_at?: unknown; saved_at?: unknown } | null;
      const saved = asLook(res?.look);
      if (!saved || typeof res?.updated_at !== 'string' || typeof res?.saved_at !== 'string') {
        return { ok: false, reason: 'network' };
      }
      return { ok: true, look: saved, updatedAt: res.updated_at, savedAt: res.saved_at };
    } catch (err) {
      return { ok: false, reason: avatarFailure(err) };
    }
  };
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<AvatarSaveResult>((resolve) => {
    relogio = setTimeout(() => {
      desistiu = true;
      resolve({ ok: false, reason: 'network' });
    }, PRAZO_MS);
  });
  try {
    return await Promise.race([corpo(), prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

/** Esta conta guarda o boneco no servidor? (erro ou sem resposta = não, e nada muda no app) */
export function useAvatarAccess(enabled: boolean) {
  const uid = useAuthUserId();
  return useQuery({
    queryKey: avatarKeys.access(uid),
    queryFn: fetchAvatarAccess,
    enabled: enabled && uid != null,
    staleTime: 5 * 60_000,
    // sem internet, o Perfil não espera três tentativas pra seguir com o que está no aparelho
    retry: tentaDeNovo,
    // várias telas montam este hook (a barra, o topo, o Perfil, o editor): um erro (ex.: a função ainda
    // não existe neste banco) não vira uma leitura nova a cada montagem; foco e volta da rede ainda tentam
    retryOnMount: false,
  });
}

/** A linha da própria conta (null = a conta não tem boneco). */
export function useAvatarLook(enabled: boolean) {
  const uid = useAuthUserId();
  return useQuery({
    queryKey: avatarKeys.look(uid),
    queryFn: () => fetchAvatarLook(uid as string),
    enabled: enabled && uid != null,
    staleTime: 5 * 60_000,
    retry: tentaDeNovo,
  });
}

/**
 * A escrita (set_avatar). Os efeitos no cache ficam no próprio useMutation, então valem mesmo quando a
 * tela que salvou já fechou (o editor sai logo depois do Salvar).
 */
export function useSaveAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uid, look, em }: { uid: string; look: BonecoLook; em: string }) =>
      saveAvatarLook(uid, look, em),
    onSuccess: (res, { uid }) => {
      if (res.ok) {
        qc.setQueryData<AvatarServerLook | null>(avatarKeys.look(uid), {
          look: res.look,
          updatedAt: res.updatedAt,
          savedAt: res.savedAt,
        });
      } else if (res.reason === 'avatar_off') {
        // a conta deixou de guardar: o app volta a só usar o aparelho, sem aviso
        void qc.invalidateQueries({ queryKey: avatarKeys.access(uid) });
      } else if (res.reason === 'premium_required' || res.reason === 'item_required') {
        // o aparelho volta pro look que a conta aceitou (lib/boneco/store.ts): a leitura nova é que leva
        void qc.invalidateQueries({ queryKey: avatarKeys.look(uid) });
        // e a peça que saiu (a caixa daquele dia foi desfeita) deixa de aparecer como dela. A chave é a
        // `avatarOwnedKeys.all` do inventário (lib/api/avatarOwned.ts, que chega com a presença); antes da
        // junção nada a usa e isto não faz nada.
        if (res.reason === 'item_required') void qc.invalidateQueries({ queryKey: ['avatar-owned'] });
      }
    },
  });
}
