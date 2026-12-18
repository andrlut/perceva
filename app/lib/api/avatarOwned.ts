import { useQuery } from '@tanstack/react-query';

import { useAuthUserId } from '@/lib/auth';
import { bonecoLiberado } from '@/lib/boneco/flags';
import { supabase } from '@/lib/supabase';

/**
 * O inventário do boneco: as peças GANHAS pela conta (caixa do dia, evento,
 * parceria). Tabela `avatar_owned` (migration 20261218000001_presence), uma
 * linha por peça, chave = a mesma do catálogo do servidor
 * (`avatar_catalog_option`: part, field, value). O app só LÊ a própria linha
 * (RLS); quem escreve são as funções do servidor (a caixa, hoje).
 *
 * O editor do boneco lê isto pra destravar a peça ganha. O `set_avatar` só
 * passa a conferir este inventário no servidor na v4 do boneco.
 */

export const avatarOwnedKeys = {
  all: ['avatar-owned'] as const,
  list: (uid: string | null) => [...avatarOwnedKeys.all, uid ?? 'signed-out'] as const,
};

export interface AvatarOwnedItem {
  part: string;
  field: string;
  value: string;
  source: 'caixa' | 'marco' | 'evento' | 'parceria';
  earned_at: string;
}

export function useAvatarOwned() {
  const uid = useAuthUserId();
  return useQuery({
    queryKey: avatarOwnedKeys.list(uid),
    enabled: uid != null && bonecoLiberado(),
    staleTime: 60_000,
    queryFn: async (): Promise<AvatarOwnedItem[]> => {
      const { data, error } = await supabase
        .from('avatar_owned')
        .select('part, field, value, source, earned_at')
        .order('earned_at', { ascending: true });
      if (error) throw error;
      return (data ?? []) as AvatarOwnedItem[];
    },
  });
}
