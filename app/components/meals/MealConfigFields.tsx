import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { TimePickerSheet } from '@/components/TimePickerSheet';
import { clockToSql, parseClock } from '@/lib/api/aboutMe';
import { useT } from '@/lib/i18n';
import {
  isMealCount,
  kcalOf,
  MACRO_KEYS,
  MACRO_MAX,
  type MacroKey,
  type Macros,
  macrosFromText,
  MEAL_COUNTS,
  MEAL_NAME_MAX,
  MEAL_REMIND_AFTER_DEFAULT,
  MEAL_REMIND_AFTER_OPTIONS,
  type MealConfig,
  type MealCount,
  type MealSlot,
  slotsForCount,
} from '@/lib/meals/rules';
import { formatClock } from '@/lib/time';
import { tokens } from '@/theme';

/** What the practice form holds while the type is "Refeições". */
export interface MealDraft {
  slots: MealSlot[];
  remindAfter: number;
  numbers: boolean;
  goalText: Record<MacroKey, string>;
  /** Kept from the saved config: the day it became Refeições. */
  since: string;
}

export function mealDraftFrom(config: MealConfig | undefined, todayKey: string): MealDraft {
  const goal = config?.goal;
  return {
    slots: config?.slots ?? slotsForCount(4),
    remindAfter: config?.remindAfter ?? MEAL_REMIND_AFTER_DEFAULT,
    numbers: config?.numbers ?? false,
    goalText: {
      protein: goal ? String(goal.protein) : '',
      carbs: goal ? String(goal.carbs) : '',
      fat: goal ? String(goal.fat) : '',
    },
    since: config?.since ?? todayKey,
  };
}

/** The day goal: all three macros or none (a blank one would read as a goal
 *  of 0 g). `false` while it is not that. */
function goalFromText(text: Record<MacroKey, string>): Macros | null | false {
  const filled = MACRO_KEYS.filter((k) => text[k].trim() !== '').length;
  if (filled > 0 && filled < MACRO_KEYS.length) return false;
  return macrosFromText(text);
}

/** The draft as a config, or null while the goal is not valid. */
export function configFromDraft(d: MealDraft): MealConfig | null {
  const goal = d.numbers ? goalFromText(d.goalText) : null;
  if (goal === false) return null;
  return {
    slots: d.slots.map((s) => {
      const name = s.name?.trim().slice(0, MEAL_NAME_MAX) ?? '';
      return { ...s, name: name.length > 0 ? name : null };
    }),
    remindAfter: d.remindAfter,
    numbers: d.numbers,
    goal,
    since: d.since,
  };
}

interface Props {
  draft: MealDraft;
  onChange: (d: MealDraft) => void;
  /** A reminder was switched on: the moment the OS prompt makes sense. */
  onReminderOn: () => void;
  /** Shown under the meals when a reminder is on but cannot ring. */
  reminderNote: string | null;
  /** Why no meal reminder can ring at all (a schedule with no days): the
   *  switches are off and disabled, with this said under them. */
  remindersBlocked: string | null;
  /** "Testar aviso (10 s)", only for a saved Refeições practice. */
  onTest?: () => void;
}

/**
 * The "Refeições" type of the practice form (Comer bem, Perceva Dev only):
 * how many meals, each one's name, time and reminder, how long after the
 * meal the reminder rings, and the optional numbers mode with a day goal.
 * Kept on this phone (lib/meals/store); the practice itself is saved as a
 * plain one.
 *
 * Every meal row has the same anatomy: name, time, reminder switch.
 */
export function MealConfigFields({
  draft,
  onChange,
  onReminderOn,
  reminderNote,
  remindersBlocked,
  onTest,
}: Props) {
  const { t, locale } = useT();
  const [timeFor, setTimeFor] = useState<number | null>(null);
  const count = draft.slots.length;
  const editing = timeFor != null ? draft.slots[timeFor] : undefined;
  const editingClock = parseClock(editing?.time);
  const slotName = (s: MealSlot) => s.name?.trim() || t(`meals.slot.${s.key}`);

  const setSlot = (i: number, patch: Partial<MealSlot>) =>
    onChange({ ...draft, slots: draft.slots.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  const setCount = (n: MealCount) => onChange({ ...draft, slots: slotsForCount(n, draft.slots) });

  const toggleNumbers = (on: boolean) => {
    if (!on) {
      onChange({ ...draft, numbers: false });
      return;
    }
    // Guardrail from the design: the numbers mode is for adults only.
    Alert.alert(t('meals.form.adultTitle'), t('meals.form.adultBody'), [
      { text: t('meals.form.adultNo'), style: 'cancel' },
      { text: t('meals.form.adultYes'), onPress: () => onChange({ ...draft, numbers: true }) },
    ]);
  };

  const goal = draft.numbers ? goalFromText(draft.goalText) : null;
  const anyReminder = remindersBlocked == null && draft.slots.some((s) => s.remind);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{t('meals.form.count')}</Text>
      <View style={styles.chips}>
        {MEAL_COUNTS.map((n) => {
          const on = count === n;
          return (
            <Pressable
              key={n}
              onPress={() => isMealCount(n) && setCount(n)}
              style={[styles.chip, styles.chipGrow, on && styles.chipOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>{t('meals.form.meals')}</Text>
      <View style={styles.list}>
        {draft.slots.map((s, i) => {
          const clock = parseClock(s.time);
          return (
            <View key={s.key} style={styles.row}>
              <TextInput
                value={s.name ?? ''}
                onChangeText={(text) => setSlot(i, { name: text })}
                placeholder={t(`meals.slot.${s.key}`)}
                placeholderTextColor={tokens.text.mid}
                maxLength={MEAL_NAME_MAX}
                style={styles.name}
                accessibilityLabel={t('meals.form.nameA11y', { name: slotName(s) })}
              />
              <Pressable
                onPress={() => setTimeFor(i)}
                style={({ pressed }) => [styles.time, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel={t('meals.form.timeA11y', { name: slotName(s) })}
              >
                <Text style={styles.timeText}>
                  {clock ? formatClock(clock.h, clock.m, locale) : s.time}
                </Text>
              </Pressable>
              <Switch
                value={s.remind && remindersBlocked == null}
                disabled={remindersBlocked != null}
                onValueChange={(on) => {
                  setSlot(i, { remind: on });
                  if (on) onReminderOn();
                }}
                trackColor={{ false: tokens.bg.surface2, true: tokens.brand.violet }}
                thumbColor={tokens.text.hi}
                accessibilityLabel={t('meals.form.remindA11y', { name: slotName(s) })}
              />
            </View>
          );
        })}
      </View>
      <Text style={styles.hint}>{remindersBlocked ?? t('meals.form.rowHint')}</Text>

      {anyReminder && (
        <>
          <Text style={styles.label}>{t('meals.form.remindAfter')}</Text>
          <View style={styles.chips}>
            {MEAL_REMIND_AFTER_OPTIONS.map((min) => {
              const on = draft.remindAfter === min;
              return (
                <Pressable
                  key={min}
                  onPress={() => onChange({ ...draft, remindAfter: min })}
                  style={[styles.chip, styles.chipGrow, on && styles.chipOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>
                    {min === 0 ? t('meals.form.afterNow') : t('meals.form.afterMin', { n: min })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {reminderNote && <Text style={styles.hint}>{reminderNote}</Text>}
          {onTest && (
            <Pressable
              onPress={onTest}
              style={({ pressed }) => [styles.test, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Ionicons name="notifications-outline" size={16} color={tokens.brand.violet2} />
              <Text style={styles.testText}>{t('meals.form.test')}</Text>
            </Pressable>
          )}
        </>
      )}

      <View style={styles.switchRow}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.label}>{t('meals.form.numbers')}</Text>
          <Text style={styles.hint}>{t('meals.form.numbersHint')}</Text>
        </View>
        <Switch
          value={draft.numbers}
          onValueChange={toggleNumbers}
          trackColor={{ false: tokens.bg.surface2, true: tokens.brand.violet }}
          thumbColor={tokens.text.hi}
          accessibilityLabel={t('meals.form.numbers')}
        />
      </View>

      {draft.numbers && (
        <>
          <Text style={styles.label}>{t('meals.form.goal')}</Text>
          <View style={styles.macros}>
            {MACRO_KEYS.map((k) => (
              <View key={k} style={styles.macro}>
                <Text style={styles.macroLabel}>{t(`meals.macro.${k}`)}</Text>
                <View style={styles.macroInputRow}>
                  <TextInput
                    value={draft.goalText[k]}
                    onChangeText={(text) =>
                      onChange({ ...draft, goalText: { ...draft.goalText, [k]: text } })
                    }
                    keyboardType="number-pad"
                    inputMode="numeric"
                    placeholder="—"
                    placeholderTextColor={tokens.text.dim}
                    maxLength={String(MACRO_MAX[k]).length}
                    style={styles.macroInput}
                    accessibilityLabel={t(`meals.macro.${k}`)}
                  />
                  <Text style={styles.macroUnit}>g</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.hint}>
            {goal === false
              ? t('meals.form.goalInvalid', { ...MACRO_MAX })
              : goal
                ? t('meals.form.kcal', { kcal: kcalOf(goal) })
                : t('meals.form.goalHint')}
          </Text>
        </>
      )}

      <View style={styles.privacy}>
        <Ionicons name="lock-closed-outline" size={16} color={tokens.text.mid} />
        <Text style={[styles.hint, { flex: 1 }]}>{t('meals.form.privacy')}</Text>
      </View>

      <TimePickerSheet
        visible={editing != null}
        eyebrow={t('meals.form.typeMeals')}
        title={editing ? t('meals.form.timeTitle', { name: slotName(editing) }) : ''}
        hour={editingClock?.h ?? 12}
        minute={editingClock?.m ?? 0}
        minHour={5}
        maxHour={23}
        onCancel={() => setTimeFor(null)}
        onConfirm={(h, m) => {
          if (timeFor != null) setSlot(timeFor, { time: clockToSql({ h, m }) ?? '12:00' });
          setTimeFor(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: tokens.space[2], marginTop: tokens.space[2] },
  label: { ...tokens.type.body, color: tokens.text.hi },
  hint: { ...tokens.type.caption, color: tokens.text.mid },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  chip: {
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
    alignItems: 'center',
  },
  chipGrow: { flexGrow: 1 },
  chipOn: { borderColor: tokens.brand.violet2, backgroundColor: 'rgba(123, 92, 255, 0.16)' },
  chipText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.text.mid },
  chipTextOn: { color: tokens.text.hi },
  list: { gap: tokens.space[2] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingVertical: tokens.space[1],
    paddingLeft: tokens.space[3],
    paddingRight: tokens.space[2],
  },
  name: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    color: tokens.text.hi,
    paddingVertical: tokens.space[2],
  },
  time: {
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[1],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.brand.violet2,
  },
  timeText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 13, color: tokens.text.hi },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    marginTop: tokens.space[2],
  },
  macros: { flexDirection: 'row', gap: tokens.space[2] },
  macro: { flex: 1, gap: 4 },
  macroLabel: { ...tokens.type.caption, color: tokens.text.mid },
  macroInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space[3],
  },
  macroInput: {
    flex: 1,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.text.hi,
    paddingVertical: tokens.space[2],
  },
  macroUnit: { ...tokens.type.caption, color: tokens.text.dim },
  test: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    alignSelf: 'flex-start',
    paddingVertical: tokens.space[1],
  },
  testText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.brand.violet2 },
  privacy: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[2],
    marginTop: tokens.space[2],
    padding: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: tokens.border.strong,
  },
});
