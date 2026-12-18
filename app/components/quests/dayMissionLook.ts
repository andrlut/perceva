import type { QuestTemplate, QuestTemplateRequirement } from '@/lib/db/types';
import { daySpec } from '@/lib/quests/days';
import { getQuestCategoryMeta } from '@/theme/quests';

export type DayUnit = 'nights' | 'days';

export interface DayMissionLook {
  icon: string;
  color: string;
  bg: string;
  /** Sleep counts nights; everything else counts days. */
  unit: DayUnit;
}

const ICON_BY_SOURCE: Record<string, string> = {
  sleep: 'moon',
  steps: 'walk',
  exercise: 'barbell',
  meals: 'restaurant',
};

/** How a day mission looks: its source's icon, its area's color. */
export function dayMissionLook(template: QuestTemplate | null): DayMissionLook {
  const spec: QuestTemplateRequirement | null = template ? daySpec(template) : null;
  const cat = getQuestCategoryMeta(template?.category ?? '');
  const source = spec?.auto ?? spec?.practice ?? '';
  return {
    icon: ICON_BY_SOURCE[source] ?? cat.icon,
    color: cat.color,
    bg: cat.bg,
    unit: spec?.auto === 'sleep' ? 'nights' : 'days',
  };
}
