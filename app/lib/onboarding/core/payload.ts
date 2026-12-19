/**
 * From the draft to the one server call, and from the time-of-day answer to
 * what the phone and the account each keep.
 *
 * Rules the server imposes: the same draft gives the same payload on every
 * retry except `mode` and the top-level `local_date`; ratings and targets are
 * JSON numbers; `mood` is always null here (screen 13 uses `log_mood`).
 */
import type { AreaId, OnbBestTime, OnbDraft, OnbPayloadV1, RhythmId } from './types';
import { AREA_ORDER } from './types';

export { isSaveable } from './draft';

/** Call only for a draft that `isSaveable`; apply `freshenVote` first. */
export function buildPayload(d: OnbDraft, mode: 'new' | 'update', localDate: string): OnbPayloadV1 {
  const targets: Partial<Record<AreaId, number>> = {};
  const want: Partial<Record<AreaId, string>> = {};
  for (const a of AREA_ORDER) {
    if (!d.norte.areas.includes(a)) continue;
    targets[a] = d.norte.targets[a] as number;
    const w = (d.norte.want[a] ?? '').trim();
    if (w.length > 0) want[a] = w.slice(0, 140);
  }
  return {
    v: 1,
    local_date: localDate,
    ratings: {
      health: d.ratings.health as number,
      body: d.ratings.body as number,
      mind: d.ratings.mind as number,
      wealth: d.ratings.wealth as number,
      bonds: d.ratings.bonds as number,
      craft: d.ratings.craft as number,
    },
    // "Both" and a skipped screen 5 are the same for the server.
    lower_sub: d.closer && d.closer.choice !== 'both' ? d.closer.choice : null,
    norte: { areas: AREA_ORDER.filter((a) => d.norte.areas.includes(a)), targets, want },
    best_time: rhythmToBestTime(d.rhythm),
    practices: d.plan ? [...d.plan.ticked] : [],
    first_vote:
      d.vote && d.vote.outcome === 'done'
        ? { template_id: d.vote.templateId, completed_at: d.vote.completedAt, local_date: d.vote.localDate }
        : null,
    mood: null,
    mode,
  };
}

/**
 * `profile_context.best_time`. Lunch and late afternoon are both "afternoon";
 * the finer answer survives only in the reminder hour on the phone.
 */
export function rhythmToBestTime(r: RhythmId | null): OnbBestTime | null {
  switch (r) {
    case 'early':
      return 'morning';
    case 'lunch':
    case 'lateAfternoon':
      return 'afternoon';
    case 'night':
      return 'evening';
    default:
      return null;
  }
}

/**
 * Default reminder time. The only reminder the 1.5.0 binary has is the
 * morning brief (it greets with "Bom dia" and Ajustes only accepts 04:00 to
 * 13:45), so the afternoon and evening answers get the morning default too.
 */
export function rhythmToReminder(r: RhythmId | null): { hour: number; minute: number } {
  switch (r) {
    case 'early':
      return { hour: 7, minute: 0 };
    case 'lunch':
      return { hour: 12, minute: 0 };
    default:
      return { hour: 8, minute: 0 };
  }
}
