import { useCallback } from 'react';

import { useCreateTask, useActiveTasks, useStartTaskFromTemplate } from '@/lib/api/tasks';
import { useStartDayQuest } from '@/lib/api/quests';
import { requestAutoFill } from '@/lib/autofill/AutoFillSync';
import { autoFillLiberado } from '@/lib/autofill/flags';
import { AUTO_TARGET_BOUNDS, isValidTarget, sourceOf } from '@/lib/autofill/rules';
import { setRule, useAutoFill } from '@/lib/autofill/store';
import { useHealthSource } from '@/lib/connect/hooks';
import { todayKey } from '@/lib/connect/dates';
import type { QuestTemplate, QuestTemplateRequirement, SubId } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useModuleEnabled } from '@/lib/modules';

import { daySpec, pickPractice, type PracticeLike, type PracticePick } from './days';
import { usePracticeKinds, type PracticeKind } from './practiceKinds';

/**
 * Whether the ⚡ Automática can really mark a practice on this phone — the
 * same rule AutoFillSync runs by: the Perceva Dev, the ⚡ consent given, the
 * Conectividades module on and the health source readable. Anything less
 * and a binding saved now would never mark anything.
 *
 *   ready    all of it holds
 *   off      not offered here (store app, kill-switch)
 *   connect  the module is off or health can't be read → /conectividades
 *   consent  everything is connected, but the ⚡ consent was never given
 */
export type DayAutoState = 'ready' | 'off' | 'connect' | 'consent';

/**
 * Starting a day mission (Missões de saúde): find the practice that counts,
 * or make one, then start_day_quest.
 *
 *   - `pick(template)`: the candidates and the obvious one (days.ts).
 *   - `start(template, taskId)`: start pointing at an existing practice.
 *   - `create(template)`: use the practice the mission names when the person
 *     already has it (never a second copy); else adopt the catalog one (free
 *     on every plan) or make a plain practice in the mission's area. Bind it
 *     to the mission's ⚡ source when `auto` is 'ready'. Then start.
 *   - `bindAuto(template, taskId)`: turn an existing practice into the ⚡ one
 *     (only the local binding: nothing leaves the phone), then start.
 *   - `ownPractice(template)`: the practice the mission names, if the person
 *     has it — by its kind (Refeições), else by catalog template, else by
 *     the title the mission gives it.
 *   - `formKind(template)`: a practice kind that is made in the practice
 *     form (Refeições: meals and reminders are set up there), so the board
 *     opens the form instead of `create`, and starts on the way back.
 *   - `offered(template)`: false for a mission whose practice kind is
 *     switched off (Refeições behind its kill-switch).
 */
export function useBeginDayQuest() {
  const { locale } = useT();
  const tasks = useActiveTasks();
  const autoFill = useAutoFill();
  const startDay = useStartDayQuest();
  const adopt = useStartTaskFromTemplate();
  const createTask = useCreateTask();
  const kinds = usePracticeKinds();

  const autoOn = autoFillLiberado();
  const moduleOn = useModuleEnabled('conectividades');
  const health = useHealthSource(autoOn && moduleOn);
  const healthSettled =
    !moduleOn ||
    health.availabilityFailed ||
    (health.loaded && (!health.connected || health.access !== undefined || health.accessFailed));
  const auto: DayAutoState = !autoOn
    ? 'off'
    : !moduleOn || !health.canRead
      ? 'connect'
      : !autoFill.state.consented
        ? 'consent'
        : 'ready';
  const autoAvailable = auto === 'ready' && autoFill.ready;
  const autoSettled = !autoOn || (autoFill.ready && healthSettled);

  /** ⚡ only for health metrics: the missions never name screen time. */
  const autoFor = useCallback(
    (spec: QuestTemplateRequirement | null) =>
      !!spec?.auto && sourceOf(spec.auto) === 'health' && autoAvailable,
    [autoAvailable],
  );

  const pick = useCallback(
    (template: QuestTemplate): PracticePick => {
      const spec = daySpec(template);
      if (!spec) return { best: null, all: [] };
      const list: PracticeLike[] = (tasks.data ?? []).map((task) => ({
        id: task.id,
        title: task.title,
        template_id: task.template_id,
        subs: task.subs,
      }));
      return pickPractice(spec, list, {
        autoMetricOf: (id) => (autoAvailable ? autoFill.state.rules[id]?.metric : undefined),
        isKind: (task, kind) => kinds.isOfKind(task.id, kind),
        autoAvailable: autoFor(spec),
      });
    },
    [tasks.data, autoFill.state.rules, autoAvailable, autoFor, kinds],
  );

  const ownPractice = useCallback(
    (template: QuestTemplate): { taskId: string; title: string; bound: boolean } | null => {
      const spec = daySpec(template);
      if (!spec) return null;
      const list = tasks.data ?? [];
      const kind = spec.practice;
      // A practice kind (Refeições) is recognized by the kind only: a plain
      // practice that happens to be called "Refeições" is not it.
      const titles = [spec.practice_pt, spec.practice_en]
        .filter((x): x is string => !!x)
        .map(norm);
      const found = kind
        ? list.find((t) => kinds.isOfKind(t.id, kind))
        : ((spec.task_template_id
            ? list.find((t) => t.template_id === spec.task_template_id)
            : undefined) ?? list.find((t) => titles.includes(norm(t.title))));
      if (!found) return null;
      return {
        taskId: found.id,
        title: found.title,
        bound: spec.auto != null && autoFill.state.rules[found.id]?.metric === spec.auto,
      };
    },
    [tasks.data, autoFill.state.rules, kinds],
  );

  const formKind = useCallback(
    (template: QuestTemplate): PracticeKind | null => {
      const kind = daySpec(template)?.practice;
      return kind && kinds.available(kind) ? kind : null;
    },
    [kinds],
  );

  const offered = useCallback(
    (template: QuestTemplate): boolean => {
      const kind = daySpec(template)?.practice;
      return !kind || kinds.available(kind);
    },
    [kinds],
  );

  const start = useCallback(
    (template: QuestTemplate, taskId: string) =>
      startDay.mutateAsync({ templateId: template.id, taskId, today: todayKey() }),
    [startDay],
  );

  const bindRule = useCallback(
    async (spec: QuestTemplateRequirement, taskId: string) => {
      if (!spec.auto || !autoFor(spec)) return;
      if (autoFill.state.rules[taskId]?.metric === spec.auto) return;
      const target =
        spec.auto_target != null && isValidTarget(spec.auto, spec.auto_target)
          ? spec.auto_target
          : AUTO_TARGET_BOUNDS[spec.auto].fallback;
      await setRule(autoFill.update, taskId, { metric: spec.auto, target, apps: [] });
      requestAutoFill();
    },
    [autoFor, autoFill.update, autoFill.state.rules],
  );

  const bindAuto = useCallback(
    async (template: QuestTemplate, taskId: string) => {
      const spec = daySpec(template);
      if (spec) await bindRule(spec, taskId);
      return start(template, taskId);
    },
    [bindRule, start],
  );

  const create = useCallback(
    async (template: QuestTemplate) => {
      const spec = daySpec(template);
      if (!spec) throw new Error('not_a_day_quest');
      // The practice the mission names already exists: a second copy helps
      // no one (and two ⚡ copies would mark the same night twice).
      const own = ownPractice(template);
      let taskId: string;
      if (own) {
        taskId = own.taskId;
      } else if (spec.task_template_id) {
        taskId = await adopt.mutateAsync(spec.task_template_id);
      } else {
        const title =
          (locale === 'en' ? spec.practice_en : spec.practice_pt) ??
          spec.practice_pt ??
          template.title_pt ??
          template.title ??
          '';
        taskId = await createTask.mutateAsync({
          title,
          description: null,
          task_type: 'daily',
          recurrence: { type: 'daily' },
          target_count: 1,
          subs: spec.sub_id ? [{ sub_id: spec.sub_id as SubId, stars: 2 }] : [],
          icon: null,
          coin_multiplier: 1,
          coin_stars: spec.sub_id ? null : 2,
          reminder_time: null,
          measure: null,
        });
      }
      await bindRule(spec, taskId);
      return start(template, taskId);
    },
    [adopt, createTask, locale, bindRule, start, ownPractice],
  );

  return {
    ready: tasks.data != null && kinds.ready && autoSettled,
    auto,
    autoAvailable,
    autoFor,
    /** Gives the ⚡ consent — the same switch the practice form flips. */
    consentAuto: () => autoFill.update((s) => ({ ...s, consented: true })),
    kinds,
    pick,
    ownPractice,
    start,
    create,
    bindAuto,
    formKind,
    offered,
    busy: startDay.isPending || adopt.isPending || createTask.isPending,
  };
}

const norm = (s: string) => s.trim().toLocaleLowerCase();
