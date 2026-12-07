import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useYearLetter } from '@/lib/api/yearLetter';
import { useAuthUser } from '@/lib/auth';
import { LETTER_YEAR, letterReturnsWindow } from '@/lib/letter';

/**
 * "Carta pra 2027": should this account's four returns be armed — and is
 * that known yet?
 *
 * The notification setup wipes every scheduled notification before it
 * re-arms the ones that apply, on every app open. So "I do not know yet
 * whether there is a letter" must never be read as "there is none": an open
 * without network would silently drop the returns of 1/1 and 1/2. Three
 * sources, in this order:
 *
 *   1. the server's answer, when the read went through — and it is written
 *      down on the device, per account: only THAT a letter exists, never a
 *      word of it;
 *   2. otherwise that note, if it is this account's (it is keyed by the
 *      user id, so another account never inherits it);
 *   3. otherwise "not known yet" — and the setup waits (`resolved: false`).
 *
 * Deleting the letter, signing out or switching account all end in a known
 * "no", so the next setup run drops the returns. Outside the campaign's
 * window nothing is read at all.
 */
const keptKey = (userId: string) => `@perceva/letter_kept:${LETTER_YEAR}:${userId}`;

export function useLetterReturns(queryClient: QueryClient): {
  /** False while it is not known whether there is a letter. */
  resolved: boolean;
  /** Arm the returns. */
  armed: boolean;
} {
  const { userId, ready } = useAuthUser();
  const inWindow = letterReturnsWindow();
  const letter = useYearLetter(LETTER_YEAR, inWindow, queryClient);
  // `data` survives a failed refetch; undefined = no answer has ever come.
  const known = letter.data === undefined ? null : letter.data != null;
  const [note, setNote] = useState<{ userId: string; kept: boolean } | null>(null);

  // Read this account's note.
  useEffect(() => {
    if (!inWindow || !userId) return;
    let alive = true;
    AsyncStorage.getItem(keptKey(userId))
      .then((v) => {
        if (alive) setNote({ userId, kept: v === '1' });
      })
      .catch(() => {
        if (alive) setNote({ userId, kept: false });
      });
    return () => {
      alive = false;
    };
  }, [inWindow, userId]);

  // The server's answer is written down for the next open.
  useEffect(() => {
    if (!userId || known == null) return;
    const write = known
      ? AsyncStorage.setItem(keptKey(userId), '1')
      : AsyncStorage.removeItem(keptKey(userId));
    write.catch(() => {
      // best effort: worst case the next offline open does not arm them
    });
  }, [userId, known]);

  if (!inWindow) return { resolved: true, armed: false };
  if (!ready) return { resolved: false, armed: false };
  if (!userId) return { resolved: true, armed: false };
  if (known != null) return { resolved: true, armed: known };
  if (note?.userId === userId) return { resolved: true, armed: note.kept };
  return { resolved: false, armed: false };
}
