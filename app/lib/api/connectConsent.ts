import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSession } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/**
 * The LGPD consent of the Conectividades module (migration
 * 20261206000001_connect_consent). Sleep, exercise and steps are health data
 * (sensitive, LGPD art. 5º II) and the time spent in each app can reveal
 * sensitive things (art. 11 §1), so each source has its own specific,
 * prominent consent, recorded on the server BEFORE the OS permission sheet.
 * The data itself stays on the phone in v1; only this receipt is stored.
 *
 * Scopes: 'health' (Health Connect / Apple Saúde) and 'screen_time'.
 * Revoking keeps the row as proof (revoked_at) and switches the source off.
 */
export type ConnectScope = 'health' | 'screen_time';

/**
 * The consent text version this build shows, per scope
 * (components/connect/ConnectConsent). Changing a text materially = bump it
 * here: whoever accepted an older text sees the screen again.
 */
export const CONNECT_CONSENT_VERSION: Record<ConnectScope, number> = {
  health: 1,
  screen_time: 1,
};

export const connectConsentKeys = {
  all: ['connect-consent'] as const,
  mine: (uid: string | undefined) => [...connectConsentKeys.all, uid ?? 'anon'] as const,
};

/** Active consent version per scope (null = none on file). */
export type ConnectConsents = Record<ConnectScope, number | null>;

export function useConnectConsents(enabled = true) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: connectConsentKeys.mine(uid),
    enabled: enabled && uid != null,
    queryFn: async (): Promise<ConnectConsents> => {
      const { data, error } = await supabase
        .from('connect_consent')
        .select('scope, version')
        .is('revoked_at', null);
      if (error) throw error;
      const out: ConnectConsents = { health: null, screen_time: null };
      for (const row of (data ?? []) as { scope: ConnectScope; version: number }[]) {
        if (row.scope === 'health' || row.scope === 'screen_time') out[row.scope] = row.version;
      }
      return out;
    },
  });
}

/** True when the person accepted the text this build shows (or a newer one). */
export function hasCurrentConsent(consents: ConnectConsents | undefined, scope: ConnectScope): boolean {
  const v = consents?.[scope];
  return v != null && v >= CONNECT_CONSENT_VERSION[scope];
}

export function useGrantConnectConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (scope: ConnectScope): Promise<{ ok: boolean; reason?: string }> => {
      const { data, error } = await supabase.rpc('connect_consent_grant', {
        p_scope: scope,
        p_version: CONNECT_CONSENT_VERSION[scope],
      });
      if (error) throw error;
      return (data ?? { ok: false }) as { ok: boolean; reason?: string };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: connectConsentKeys.all }),
  });
}

export function useRevokeConnectConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (scope: ConnectScope): Promise<void> => {
      const { error } = await supabase.rpc('connect_consent_revoke', { p_scope: scope });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: connectConsentKeys.all }),
  });
}
