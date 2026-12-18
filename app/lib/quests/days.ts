import type {
  QuestDayWindow,
  QuestTemplate,
  QuestTemplateRequirement,
  QuestWithProgress,
} from '@/lib/db/types';

/**
 * Missões por dias ("durma bem em 5 de 7 noites") — the PURE half. No React,
 * no network: what the board, the card and the start flow decide.
 *
 * The server owns the count (quest_days / complete_quest read the same
 * `quest_requirement_days`): a day counts when the chosen practice has a
 * completion whose `completed_local_date` falls in the quest's window. The
 * app only lays those days out and decides which practice to point at.
 */

export const DAY_KIND = 'complete_task_n_days' as const;

/**
 * The catalog revision this build understands (quest_catalog(p_client)).
 * Templates with `min_client` above it never reach this build; the store
 * apps, which read the table directly, see only `min_client = 0`.
 */
export const QUEST_CATALOG_CLIENT = 1;

export function isDayQuest(q: QuestWithProgress): boolean {
  return q.requirements.some((r) => r.requirement.kind === DAY_KIND);
}

export function isDayTemplate(t: QuestTemplate): boolean {
  return t.requirements.length > 0 && t.requirements.every((r) => r.kind === DAY_KIND);
}

/**
 * Which board a quest lives on. Missões = the star missions AND the day
 * missions; Metas = everything else. Every surface that splits the shared
 * quest table (board, Home chips, Eu preview, Metas) reads this.
 */
export function isMissionQuest(q: QuestWithProgress): boolean {
  return q.requirements.some(
    (r) => r.requirement.kind === 'accumulate_sub_stars' || r.requirement.kind === DAY_KIND,
  );
}

export function isMissionTemplate(t: QuestTemplate): boolean {
  return t.requirements.some((r) => r.kind === 'accumulate_sub_stars' || r.kind === DAY_KIND);
}

/** The template's single day requirement (the spec the server copies). */
export function daySpec(t: QuestTemplate): QuestTemplateRequirement | null {
  return t.requirements.find((r) => r.kind === DAY_KIND) ?? null;
}

// ── Day keys ('YYYY-MM-DD') ───────────────────────────────────────────────

/** `key` shifted by `n` days. Pure calendar math (UTC fields), no time zone. */
export function shiftKey(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  const mm = String(t.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(t.getUTCDate()).padStart(2, '0');
  return `${t.getUTCFullYear()}-${mm}-${dd}`;
}

/** Every key from `first` to `last`, inclusive. */
export function windowKeys(first: string, last: string): string[] {
  const out: string[] = [];
  for (let k = first; k <= last; k = shiftKey(k, 1)) {
    out.push(k);
    if (out.length > 120) break; // a malformed window never loops forever
  }
  return out;
}

// ── The window, day by day ────────────────────────────────────────────────

export type DayCellState = 'done' | 'missed' | 'today' | 'future';

export interface DayCell {
  key: string;
  state: DayCellState;
}

/** One cell per day of the window, for the dots row. */
export function dayCells(win: QuestDayWindow, today: string): DayCell[] {
  const done = new Set(win.doneDays);
  return windowKeys(win.firstDay, win.lastDay).map((key) => ({
    key,
    state: done.has(key)
      ? 'done'
      : key < today
        ? 'missed'
        : key === today
          ? 'today'
          : 'future',
  }));
}

export type DayStatus =
  /** The target is reached: the reward can be claimed. */
  | 'met'
  /** More open days than days still needed. */
  | 'onTrack'
  /** Every open day is needed from now on. */
  | 'tight'
  /** Not enough days left in the window. */
  | 'out'
  /** The window is over and the target was not reached. */
  | 'over';

export interface DayProgress {
  done: number;
  target: number;
  /** Days still needed to reach the target. */
  needed: number;
  /** Days of the window still open to be done, today included. */
  open: number;
  status: DayStatus;
}

export function dayProgress(win: QuestDayWindow, target: number, today: string): DayProgress {
  const cells = dayCells(win, today);
  const done = cells.filter((c) => c.state === 'done').length;
  const open = cells.filter((c) => c.state === 'today' || c.state === 'future').length;
  const goal = Math.max(1, Math.round(target));
  const needed = Math.max(0, goal - done);
  let status: DayStatus;
  if (needed === 0) status = 'met';
  else if (today > win.lastDay) status = 'over';
  else if (open < needed) status = 'out';
  else if (open === needed) status = 'tight';
  else status = 'onTrack';
  return { done, target: goal, needed, open, status };
}

// ── Which practice counts ─────────────────────────────────────────────────

/** What the start flow needs of a practice. */
export interface PracticeLike {
  id: string;
  title: string;
  template_id: string | null;
  subs: readonly { sub_id: string }[];
}

export type PracticeMatch =
  /** Bound on this phone to the mission's ⚡ source. */
  | 'auto'
  /** A practice of the app kind the mission names (e.g. meals). */
  | 'kind'
  /** Adopted from the catalog practice the mission names. */
  | 'catalog'
  /** Same area as the mission. */
  | 'area';

export interface PracticeChoice {
  taskId: string;
  title: string;
  match: PracticeMatch;
}

export interface PracticePick {
  /** The obvious one, when there is exactly one: start without asking. */
  best: PracticeChoice | null;
  /** Every candidate, best matches first. */
  all: PracticeChoice[];
}

/**
 * The practices a day mission may point at, and whether one is obvious.
 *
 *   - exactly one ⚡ practice of the mission's source → it;
 *   - none ⚡, exactly one of the app kind (meals) → it;
 *   - with the ⚡ Automática unavailable here, exactly one adopted from the
 *     mission's catalog practice → it;
 *   - anything else asks (the picker also offers to create one).
 */
export function pickPractice(
  spec: QuestTemplateRequirement,
  tasks: readonly PracticeLike[],
  opts: {
    /** taskId → the ⚡ source it is bound to on this phone. */
    autoMetricOf: (taskId: string) => string | undefined;
    /** Whether a practice is of the app kind `kind` (spec.practice). */
    isKind?: (task: PracticeLike, kind: string) => boolean;
    /** The ⚡ Automática runs on this phone. */
    autoAvailable: boolean;
  },
): PracticePick {
  const groups: Record<PracticeMatch, PracticeChoice[]> = {
    auto: [],
    kind: [],
    catalog: [],
    area: [],
  };
  for (const task of tasks) {
    const choice = (match: PracticeMatch): PracticeChoice => ({
      taskId: task.id,
      title: task.title,
      match,
    });
    if (spec.auto && opts.autoAvailable && opts.autoMetricOf(task.id) === spec.auto) {
      groups.auto.push(choice('auto'));
    } else if (spec.practice && opts.isKind?.(task, spec.practice)) {
      groups.kind.push(choice('kind'));
    } else if (spec.task_template_id && task.template_id === spec.task_template_id) {
      groups.catalog.push(choice('catalog'));
    } else if (spec.sub_id && task.subs.some((s) => s.sub_id === spec.sub_id)) {
      groups.area.push(choice('area'));
    }
  }
  const all = [...groups.auto, ...groups.kind, ...groups.catalog, ...groups.area];
  let best: PracticeChoice | null = null;
  if (groups.auto.length === 1) best = groups.auto[0];
  else if (groups.auto.length === 0 && groups.kind.length === 1) best = groups.kind[0];
  else if (
    groups.auto.length === 0 &&
    groups.kind.length === 0 &&
    !(spec.auto && opts.autoAvailable) &&
    groups.catalog.length === 1
  ) {
    best = groups.catalog[0];
  }
  return { best, all };
}
