import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useT } from '@/lib/i18n';
import { useModuleEnabled, useSetModule } from '@/lib/modules';
import { showInfo } from '@/lib/util/confirm';

/**
 * Opens Conectividades from a "conecte primeiro" link. The route is gated by
 * its module (off by default), and a gated route bounces home without a
 * word — so a link that leads there switches the module on first. The
 * module is free on every plan, so this never meets the paywall.
 */
export function useOpenConectividades(): () => Promise<void> {
  const router = useRouter();
  const { t } = useT();
  const on = useModuleEnabled('conectividades');
  const setModule = useSetModule();
  return useCallback(async () => {
    if (!on) {
      try {
        await setModule.mutateAsync({ key: 'conectividades', value: true });
      } catch {
        await showInfo(t('common.unknownError'));
        return;
      }
    }
    router.push('/conectividades');
  }, [on, setModule, router, t]);
}
