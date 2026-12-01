import { useLifeVision } from '@/lib/api/lifeVision';
import { useQuests } from '@/lib/api/quests';
import { useSkillStates } from '@/lib/api/skills';
import { useWeekSheet, weekStartKey } from '@/lib/api/week';
import { useT } from '@/lib/i18n';
import type { ModuleKey } from '@/lib/modules';
import { useLoadedSettings } from '@/lib/settings';

/** The three "grandes" of Minha Semana (week_item.slot 1..3). */
const WEEK_BIGS = 3;

/**
 * The LIVE line of each switched-on module card on the Módulos tab — the
 * number that keeps the tab from being a drawer of names:
 *
 *   missoes  active Missões            metas   active Metas
 *   semana   the week's bigs done of 3 skills  skills with a record logged
 *   vida     the day the vision was last drawn
 *
 * Every read is the query its module's own surface already runs (the Home
 * strips, the Eu tab), on the same key, so opening the tab costs nothing new
 * once those are warm. Each query takes its module as `enabled`: a module
 * that is off never fetches (on a free account `modules` is all off, so
 * nothing here fires).
 *
 * A line is `null` while its number is unknown — module off, still loading,
 * or the request failed. The card then shows what the module does instead,
 * so there is never a blank or a spinner.
 *
 * `refetch` is for pull-to-refresh. `query.refetch()` ignores `enabled`, so
 * each one is guarded by its own gate here.
 */
export function useModuleLines(modules: Record<ModuleKey, boolean>): {
  lines: Record<ModuleKey, string | null>;
  refetch: () => Promise<unknown>;
} {
  const { t, locale } = useT();
  const settings = useLoadedSettings();

  // Missões and Metas are two lenses over one quest list (one fetch).
  const questsOn = modules.missoes || modules.metas;
  const quests = useQuests({ enabled: questsOn });
  const sheet = useWeekSheet(weekStartKey(new Date(), settings.weekStart), modules.semana);
  const skills = useSkillStates({ enabled: modules.skills });
  const vision = useLifeVision(modules.vida);

  // Same split as the Home strip (QuestChipsStrip): a quest with a
  // sub-stars requirement is a Missão, every other one is a Meta.
  let missoes = 0;
  let metas = 0;
  for (const q of quests.data ?? []) {
    if (q.quest.status !== 'active') continue;
    if (q.requirements.some((r) => r.requirement.kind === 'accumulate_sub_stars')) missoes += 1;
    else metas += 1;
  }

  const counted = (key: 'missoes' | 'metas' | 'skills', count: number) =>
    count > 0 ? t(`hub.modules.${key}.live`, { count }) : t(`hub.modules.${key}.empty`);

  let semana: string | null = null;
  if (modules.semana && sheet.data) {
    const bigs = [...sheet.data.bigs.values()];
    semana =
      bigs.length > 0
        ? t('hub.modules.semana.live', {
            done: bigs.filter((b) => b.item.done_at != null).length,
            total: WEEK_BIGS,
          })
        : t('hub.modules.semana.empty');
  }

  let vida: string | null = null;
  if (modules.vida && vision.data !== undefined) {
    vida = vision.data
      ? t('hub.modules.vida.live', {
          date: shortDate(vision.data.vision.created_at, locale === 'pt'),
        })
      : t('hub.modules.vida.empty');
  }

  const recorded = (skills.data ?? []).filter((s) => s.lastLoggedAt != null).length;

  const lines: Record<ModuleKey, string | null> = {
    missoes: modules.missoes && quests.data ? counted('missoes', missoes) : null,
    metas: modules.metas && quests.data ? counted('metas', metas) : null,
    semana,
    skills: modules.skills && skills.data ? counted('skills', recorded) : null,
    vida,
  };

  const refetch = () =>
    Promise.all([
      questsOn ? quests.refetch() : null,
      modules.semana ? sheet.refetch() : null,
      modules.skills ? skills.refetch() : null,
      modules.vida ? vision.refetch() : null,
    ]);

  return { lines, refetch };
}

/** "07/12" in pt-BR, "12/07" in en-US — day and month only, local time. */
function shortDate(iso: string, dayFirst: boolean): string {
  const d = new Date(iso);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return dayFirst ? `${day}/${month}` : `${month}/${day}`;
}
