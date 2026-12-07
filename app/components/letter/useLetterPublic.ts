import { useMemo } from 'react';

import { useTaskTemplates } from '@/lib/api/tasks';
import type { YearLetterView } from '@/lib/api/yearLetter';
import type { DimensionId } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useMetaLookup } from '@/lib/i18n/meta';
import { LETTER_URL, publicStep } from '@/lib/letter';
import { describeRecurrence } from '@/lib/recurrence';

/**
 * What a letter shows to someone else — the card and the invitation read
 * the SAME object, so they can never disagree, and neither can ever carry a
 * wish's text: this hook is the only place that turns a letter into
 * something public, and it only reads the wishes' areas and the first step
 * as the catalog practice's own title (lib/letter.ts, rule 1).
 */
export interface LetterPublic {
  /** How many wishes were kept. */
  count: number;
  /** One per wish: its area. */
  areas: { dim: DimensionId; label: string }[];
  /** The first step, or null when no wish has one. */
  step: { title: string; cadence: string } | null;
  /** The message to the witness: text and the campaign's link. */
  message: string;
  /** False while the catalog is still loading (the step is not known yet). */
  ready: boolean;
}

export function useLetterPublic(letter: YearLetterView | null | undefined): LetterPublic | null {
  const { t } = useT();
  const meta = useMetaLookup();
  const templates = useTaskTemplates();

  return useMemo(() => {
    if (!letter) return null;
    const count = letter.wishes.length;
    const areas = letter.wishes.map((w) => ({ dim: w.dim, label: meta.dim(w.dim).label }));
    const tpl = publicStep(letter.wishes, templates.data);
    const step = tpl
      ? { title: tpl.title, cadence: describeRecurrence(tpl.recurrence, tpl.target_count, t) }
      : null;
    const message = step
      ? t('letter.share.withStep', {
          count,
          step: step.title,
          cadence: step.cadence.toLowerCase(),
          url: LETTER_URL,
        })
      : t('letter.share.noStep', { count, url: LETTER_URL });
    return { count, areas, step, message, ready: !templates.isLoading };
  }, [letter, meta, templates.data, templates.isLoading, t]);
}
