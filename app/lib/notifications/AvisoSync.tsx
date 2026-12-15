import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { dateKeyFromLocal } from '@/lib/api/history';
import { homeBucketsQueryOptions } from '@/lib/api/tasks';
import { useAuthUser } from '@/lib/auth/user-id';
import { useT } from '@/lib/i18n';
import { useLoadedSettings, useSettingsStore } from '@/lib/settings';

import { avisoLiberado, type AvisoInput } from './aviso';
import { setAvisos } from './index';

const UNKNOWN: AvisoInput = { known: false };

/**
 * Keeps the "Aviso na tela" notices in line (lib/notifications/aviso.ts):
 * armed for the next days at the person's time, today's dropped as soon as
 * something is marked. Same shape as TaskRemindersSync, and it reads the SAME
 * cache entry as Práticas › Hoje, so a completion silences today's notice in
 * the same frame. Mounted once inside the QueryClientProvider.
 */
export function AvisoSync() {
  if (!avisoLiberado() || Platform.OS === 'web') return null;
  return <AvisoSyncInner />;
}

function AvisoSyncInner() {
  const { locale } = useT();
  const settings = useLoadedSettings();
  const settingsReady = useSettingsStore((s) => s.status) === 'ready';
  const { userId, ready, since } = useAuthUser();

  // The day moves on when the app comes back after midnight.
  const [dayKey, setDayKey] = useState(() => dateKeyFromLocal(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setDayKey(dateKeyFromLocal(new Date()));
    });
    return () => sub.remove();
  }, []);

  const on = settings.notificationsEnabled && settings.avisoTela;
  const query = useQuery({
    ...homeBucketsQueryOptions(settings.weekStart, dayKey),
    enabled: settingsReady && on && userId != null,
  });
  // Right after an account switch the cache may still hold the previous
  // person's day: only what was written after this person signed in counts.
  const data = query.data && query.dataUpdatedAt >= since ? query.data : undefined;
  const activity = data?.todayActivity;
  const markedToday = activity ? activity.completed.length + activity.skipped.length > 0 : null;

  const input = useMemo<AvisoInput>(() => {
    if (!settingsReady || !ready) return UNKNOWN;
    const base = { known: true as const, hour: settings.avisoHour, minute: settings.avisoMinute, dayKey };
    if (!on || userId == null) return { ...base, on: false, markedToday: false };
    if (markedToday == null) return UNKNOWN;
    return { ...base, on: true, markedToday };
  }, [settingsReady, ready, on, userId, markedToday, settings.avisoHour, settings.avisoMinute, dayKey]);

  const osLocale = locale === 'en' ? 'en-US' : 'pt-BR';
  useEffect(() => {
    void setAvisos(input, osLocale).catch(() => {});
  }, [input, osLocale]);

  return null;
}
