import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

import { track } from '@/lib/analytics/track';
import { dateKeyFromLocal } from '@/lib/api/history';

import { TASK_REMINDER_ROUTE } from './constants';
import type { TaskReminderData } from './taskReminders';

/**
 * The practice a tapped reminder asked for. The tap handler lives above the
 * navigator (useNotificationsSetup); Práticas › Hoje reads this, scrolls to
 * the practice, highlights it, and clears it.
 *
 * A store and not a route param: the tap can arrive while Hoje is already
 * on screen, where nothing navigates and so no param would change.
 */
interface ReminderFocusState {
  taskId: string | null;
  focus: (taskId: string) => void;
  clear: () => void;
}

const useReminderFocusStore = create<ReminderFocusState>((set) => ({
  taskId: null,
  focus: (taskId) => set({ taskId }),
  clear: () => set({ taskId: null }),
}));

/** How long the practice stays ringed after the tap. */
const HIGHLIGHT_MS = 8000;

/**
 * A practice reminder was tapped: go to Práticas › Hoje and point at the
 * practice. Hoje may already be on screen or sit under other screens, so it
 * is not a plain push of `data.route`.
 */
export function openTaskReminder(data: TaskReminderData): void {
  // Only the fact of the tap is counted: no title, no practice id.
  track('task_reminder_open');
  // Only TODAY's reminder points at a practice: one tapped the morning after
  // (or a launch response replayed by the OS) just opens Hoje.
  const firedToday =
    dateKeyFromLocal(new Date(Number(data.at))) === dateKeyFromLocal(new Date());
  if (typeof data.taskId === 'string' && firedToday) {
    useReminderFocusStore.getState().focus(data.taskId);
  }
  // Small delay so the initial AuthGate redirect settles first.
  setTimeout(() => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate(TASK_REMINDER_ROUTE);
  }, 300);
}

/**
 * For Práticas › Hoje: the id of the practice to ring, or null.
 *
 * `active` = the screen is the one in front. When a tapped reminder arrives,
 * `onArrive` runs once (the screen goes back to today's open list) and the
 * id is handed out for a few seconds. A practice no longer in the list (done
 * on another device, or while the notification sat in the tray) simply has
 * nothing to ring, and the id expires.
 */
export function useReminderHighlight(active: boolean, onArrive: () => void): string | null {
  const pending = useReminderFocusStore((s) => s.taskId);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const arrive = useRef(onArrive);
  useEffect(() => {
    arrive.current = onArrive;
  });

  useEffect(() => {
    if (!pending || !active) return;
    arrive.current();
    setHighlightId(pending);
    useReminderFocusStore.getState().clear();
  }, [pending, active]);

  useEffect(() => {
    if (!highlightId) return;
    const expire = setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
    return () => clearTimeout(expire);
  }, [highlightId]);

  return highlightId;
}
