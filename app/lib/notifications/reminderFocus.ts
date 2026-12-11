import { create } from 'zustand';

/**
 * The practice a tapped reminder asked for. The tap handler lives above the
 * navigator (useNotificationsSetup); Práticas › Hoje reads this, scrolls to
 * the practice, highlights it, and clears it.
 *
 * A store and not a route param: the tap can arrive while Hoje is already
 * on screen (nothing navigates, so no param would change), and the same
 * practice can be asked for twice in a row — `nonce` makes each tap count.
 */
interface ReminderFocusState {
  taskId: string | null;
  nonce: number;
  focus: (taskId: string) => void;
  clear: () => void;
}

export const useReminderFocusStore = create<ReminderFocusState>((set) => ({
  taskId: null,
  nonce: 0,
  focus: (taskId) => set((s) => ({ taskId, nonce: s.nonce + 1 })),
  clear: () => set({ taskId: null }),
}));
