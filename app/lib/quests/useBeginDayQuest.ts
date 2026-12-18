import { useCallback } from 'react';

import { useCreateTask, useActiveTasks, useStartTaskFromTemplate } from '@/lib/api/tasks';
import { useStartDayQuest } from '@/lib/api/quests';
import { requestAutoFill } from '@/lib/autofill/AutoFillSync';
import { autoFillLiberado } from '@/lib/autofill/flags';
import { AUTO_TARGET_BOUNDS, isValidTarget } from '@/lib/autofill/rules';
import { setRule, useAutoFill } from '@/lib/autofill/store';
import { todayKey } from '@/lib/connect/dates';
import type { QuestTemplate, QuestTemplateRequirement, SubId } from '@/lib/db/types';
import { useT } from '@/lib/i18n';

import { daySpec, pickPractice, type PracticeLike, type PracticePick } from './days';
import { usePracticeKinds } from './practiceKinds';

/**
 * Starting a day mission (Missões de saúde): find the practice that counts,
 * or make one, then start_day_quest.
 *
 *   - `pick(template)`: the candidates and the obvious one (days.ts).
 *   - `start(template, taskId)`: start pointing at an existing practice.
 *   - `create(template)`: make the practice the mission names — adopt the
 *     catalog one when there is one (free on every plan), else a plain
 *     practice in the mission's area — and, in the Perceva Dev, bind it to
 *     the mission's ⚡ source on this phone. Then start.
 *   - `bindAuto(template, taskId)`: turn an existing practice into the ⚡ one
 *     (only the local binding: nothing leaves the phone), then start.
 *   - `formKind(template)`: a practice kind that is made in the practice
 *     form (Refeições: meals and reminders are set up there), so the board
 *     opens the form instead of `create`, and starts on the way back.
 */
export function useBeginDayQuest() {
  const { locale } = useT();
  const tasks = useActiveTasks();
  const autoFill = useAutoFill();
  const startDay = useStartDayQuest();
  const adopt = useStartTaskFromTemplate();
  const createTask = useCreateTask();
  const kinds = usePracticeKinds();
  const autoAvailable = autoFillLiberado() && autoFill.ready;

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
        autoMetricOf: (id) => autoFill.state.rules[id]?.metric,
        isKind: (task, kind) => kinds.isOfKind(task.id, kind),
        autoAvailable,
      });
    },
    [tasks.data, autoFill.state.rules, autoAvailable, kinds],
  );

  const formKind = useCallback(
    (template: QuestTemplate): 'meals' | null =>
      daySpec(template)?.practice === 'meals' ? 'meals' : null,
    [],
  );

  const start = useCallback(
    (template: QuestTemplate, taskId: string) =>
      startDay.mutateAsync({ templateId: template.id, taskId, today: todayKey() }),
    [startDay],
  );

  const bindRule = useCallback(
    async (spec: QuestTemplateRequirement, taskId: string) => {
      if (!spec.auto || !autoAvailable) return;
      const target =
        spec.auto_target != null && isValidTarget(spec.auto, spec.auto_target)
          ? spec.auto_target
          : AUTO_TARGET_BOUNDS[spec.auto].fallback;
      await setRule(autoFill.update, taskId, { metric: spec.auto, target, apps: [] });
      requestAutoFill();
    },
    [autoAvailable, autoFill.update],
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
      let taskId: string;
      if (spec.task_template_id) {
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
    [adopt, createTask, locale, bindRule, start],
  );

  return {
    ready: tasks.data != null && kinds.ready,
    autoAvailable,
    kinds,
    pick,
    start,
    create,
    bindAuto,
    formKind,
    busy: startDay.isPending || adopt.isPending || createTask.isPending,
  };
}
