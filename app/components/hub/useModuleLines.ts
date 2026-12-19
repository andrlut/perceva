import { formatMinutes } from '@/components/connect/format';
import { useLifeVision } from '@/lib/api/lifeVision';
import { useQuests } from '@/lib/api/quests';
import { useSkillStates } from '@/lib/api/skills';
import { useWeekSheet, weekStartKey } from '@/lib/api/week';
import {
  CONNECT_PLATFORM,
  useConnectRefresh,
  useHealthDay,
  useHealthSource,
  useScreenTimeDay,
  useScreenTimeSource,
  useTodayKey,
} from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { useMealsModule } from '@/lib/meals/module';
import { dayStatus } from '@/lib/meals/rules';
import { dayKeyOf, useMeals } from '@/lib/meals/store';
import { moduleTextKey, type ModuleKey } from '@/lib/modules';
import { isMissionQuest } from '@/lib/quests/days';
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
 *   conectividades  today's screen time (Android), else last night's sleep
 *   refeicoes  today's meals noted, of how many (read on this phone)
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

  // Conectividades reads on the device, through the same queries as its
  // screen; each one waits for its source to be connected with access.
  const connectOn = modules.conectividades;
  const today = useTodayKey();
  const health = useHealthSource(connectOn);
  const screen = useScreenTimeSource(connectOn);
  const healthDay = useHealthDay(today, connectOn && health.canRead);
  const screenDay = useScreenTimeDay(today, connectOn && screen.canRead);
  const refreshConnect = useConnectRefresh();

  // Comer bem: the module's practice and today's notes, both on this phone.
  const mealsMod = useMealsModule();
  const mealsState = useMeals().state;
  let refeicoes: string | null = null;
  if (modules.refeicoes && mealsMod.known) {
    if (!mealsMod.task || !mealsMod.config) {
      refeicoes = t('hub.modules.refeicoes.empty');
    } else {
      const day = dayStatus(mealsMod.config, mealsState.diary[dayKeyOf(mealsMod.task.id, today)]);
      refeicoes = t('hub.modules.refeicoes.live', { noted: day.noted, total: day.total });
    }
  }

  // Same split as the Home strip (QuestChipsStrip): a quest with a
  // sub-stars or a days requirement is a Missão, every other one is a Meta.
  let missoes = 0;
  let metas = 0;
  for (const q of quests.data ?? []) {
    if (q.quest.status !== 'active') continue;
    if (isMissionQuest(q)) missoes += 1;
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

  let conectividades: string | null = null;
  if (connectOn) {
    const sleep = healthDay.data?.sleep;
    if (CONNECT_PLATFORM === 'android' && screen.canRead && screenDay.data?.known === true) {
      conectividades = t('hub.modules.conectividades.screen', {
        time: formatMinutes(screenDay.data.totalMinutes, locale),
      });
    } else if (health.canRead && sleep) {
      conectividades = t('hub.modules.conectividades.sleep', {
        time: formatMinutes(sleep.asleepMinutes, locale),
      });
    } else if (
      health.loaded &&
      screen.loaded &&
      // a connected source still answering: wait (the card shows what the
      // module does meanwhile) instead of flashing "connected"
      !(
        health.connected &&
        !health.accessFailed &&
        (health.access === undefined || (health.canRead && healthDay.isPending))
      ) &&
      !(
        CONNECT_PLATFORM === 'android' &&
        screen.connected &&
        !screen.accessFailed &&
        (screen.access === undefined || (screen.canRead && screenDay.isPending))
      )
    ) {
      conectividades =
        health.connected || screen.connected
          ? t('hub.modules.conectividades.connected')
          : t(moduleTextKey('conectividades', 'hub.modules.conectividades.empty'));
    }
  }

  const lines: Record<ModuleKey, string | null> = {
    missoes: modules.missoes && quests.data ? counted('missoes', missoes) : null,
    metas: modules.metas && quests.data ? counted('metas', metas) : null,
    semana,
    skills: modules.skills && skills.data ? counted('skills', recorded) : null,
    vida,
    conectividades,
    refeicoes,
  };

  const refetch = () =>
    Promise.all([
      questsOn ? quests.refetch() : null,
      modules.semana ? sheet.refetch() : null,
      modules.skills ? skills.refetch() : null,
      modules.vida ? vision.refetch() : null,
      // invalidate inside: respects each source's own gate
      connectOn ? refreshConnect() : null,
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
