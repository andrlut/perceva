import type { WeeklyChallenge } from '@/lib/api/weeklyChallenge';
import type { TranslateOptions } from '@/lib/i18n';

import { catalogChallenge, catalogTextKey } from './catalog';
import type { ChallengeProposal } from './propose';

type T = (key: string, options?: TranslateOptions) => string;

/** «Meditar» em 4 dias. */
function practiceTitle(t: T, practice: string, days: number): string {
  return t('weeklyChallenge.practiceTitle', { practice, days });
}

/** O texto de uma proposta, na língua do app. */
export function proposalTitle(t: T, proposal: ChallengeProposal): string {
  return proposal.kind === 'practice'
    ? practiceTitle(t, proposal.taskTitle, proposal.targetDays)
    : t(catalogTextKey(proposal.templateId));
}

/**
 * O texto de um desafio aceito. Do catálogo: traduzido pela chave (segue a
 * língua do app). De fora do catálogo (o Claude, ou uma chave que saiu): o
 * texto gravado no aceite.
 */
export function challengeTitle(t: T, challenge: WeeklyChallenge): string {
  if (challenge.kind === 'practice') {
    return practiceTitle(
      t,
      challenge.task_title ?? challenge.title,
      challenge.target_days ?? 0,
    );
  }
  const known = catalogChallenge(challenge.template_id);
  return known ? t(catalogTextKey(known.id)) : challenge.title;
}
