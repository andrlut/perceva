import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SheetKeyboardView } from '@/components/SheetKeyboardView';
import { useSheetBottomInset } from '@/components/useSheetBottomInset';
import { parseClock } from '@/lib/api/aboutMe';
import { todayKey } from '@/lib/connect/dates';
import { useT } from '@/lib/i18n';
import {
  type DayEntries,
  type Dish,
  DISH_NAME_MAX,
  DISHES_MAX,
  kcalOf,
  MACRO_KEYS,
  MACRO_MAX,
  type MacroKey,
  type Macros,
  macrosFromText,
  type MealConfig,
  type MealEntry,
  MEAL_RATINGS,
  type MealRating,
  type MealSlotKey,
  type MealStatus,
  mealsByTime,
  sumMacros,
} from '@/lib/meals/rules';
import { formatClock, formatDateKey } from '@/lib/time';
import { useKeyboardOverlap } from '@/lib/use-keyboard-height';
import { tokens } from '@/theme';

export const MEAL_RATING_EMOJI: Record<MealRating, string> = { good: '🙂', ok: '😐', bad: '🙁' };

/** The status colors, shared by the sheet and the card's meal row. */
export function mealStatusColor(status: MealStatus | null): string {
  switch (status) {
    case 'good':
      return tokens.semantic.xp;
    case 'ok':
      return tokens.semantic.coin;
    case 'bad':
      return tokens.semantic.danger;
    case 'skipped':
      return tokens.text.dim;
    default:
      return tokens.border.strong;
  }
}

const EMPTY_TEXT: Record<MacroKey, string> = { protein: '', carbs: '', fat: '' };

function macroText(m: Macros | null | undefined): Record<MacroKey, string> {
  return m
    ? { protein: String(m.protein), carbs: String(m.carbs), fat: String(m.fat) }
    : EMPTY_TEXT;
}

interface Props {
  /** null = closed. */
  open: { title: string; dateKey: string; slot: MealSlotKey } | null;
  config: MealConfig | null;
  entries: DayEntries | undefined;
  dishes: readonly Dish[];
  busy: boolean;
  /** Write the note; the owner closes the sheet when it is through. */
  onNote: (slot: MealSlotKey, entry: MealEntry) => void;
  onSaveDish: (dish: Omit<Dish, 'id'>) => void;
  onRemoveDish: (dishId: string) => void;
  onClose: () => void;
}

/**
 * Note one meal in a few seconds: Bem · Mais ou menos · Mal, or Pular
 * (a skipped meal counts as noted). Optional: a "prato de sempre", and, in
 * numbers mode, the meal's protein, carbs and fat with the day so far
 * against the goal. Everything here stays on this phone (lib/meals/store).
 */
export function MealLogSheet({
  open,
  config,
  entries,
  dishes,
  busy,
  onNote,
  onSaveDish,
  onRemoveDish,
  onClose,
}: Props) {
  const { t, locale } = useT();
  const bottomInset = useSheetBottomInset();
  const keyboardUp = useKeyboardOverlap() > 0;
  const [slot, setSlot] = useState<MealSlotKey | null>(null);
  const [rating, setRating] = useState<MealRating | null>(null);
  const [dishId, setDishId] = useState<string | null>(null);
  const [text, setText] = useState<Record<MacroKey, string>>(EMPTY_TEXT);
  const [newDish, setNewDish] = useState<string | null>(null);

  // Every opening starts on the meal it was opened for, with what that meal
  // already has (a note can be changed).
  const openKey = open ? `${open.dateKey}|${open.slot}` : null;
  useEffect(() => {
    if (!open) return;
    setSlot(open.slot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);
  const current = slot ? entries?.[slot] : undefined;
  useEffect(() => {
    setRating(current && current.status !== 'skipped' ? current.status : null);
    setDishId(current?.dishId ?? null);
    setText(macroText(current?.macros));
    setNewDish(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot, openKey]);

  if (!open || !config || !slot) return null;
  const slotDef = config.slots.find((s) => s.key === slot);
  if (!slotDef) return null;

  const nameOf = (key: MealSlotKey) =>
    config.slots.find((s) => s.key === key)?.name?.trim() || t(`meals.slot.${key}`);
  const clock = parseClock(slotDef.time);
  const macros = config.numbers ? macrosFromText(text) : null;
  const macrosOk = macros !== false;
  const isPast = open.dateKey !== todayKey();

  // The day so far (the other meals) plus what is typed for this one.
  const others = config.slots
    .filter((s) => s.key !== slot)
    .map((s) => entries?.[s.key]?.macros ?? null);
  const day = sumMacros([...others, macros || null]);

  const entry = (status: MealStatus): MealEntry => ({
    status,
    dishId: status === 'skipped' ? null : dishId,
    macros: status === 'skipped' || !macros ? null : macros,
    at: Date.now(),
    filled: false,
  });

  const pickDish = (d: Dish) => {
    if (dishId === d.id) {
      setDishId(null);
      return;
    }
    setDishId(d.id);
    if (config.numbers && d.macros) setText(macroText(d.macros));
  };

  const askRemove = (d: Dish) =>
    Alert.alert(t('meals.sheet.removeDishTitle'), d.name, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('meals.sheet.removeDish'),
        style: 'destructive',
        onPress: () => {
          if (dishId === d.id) setDishId(null);
          onRemoveDish(d.id);
        },
      },
    ]);

  const saveNewDish = () => {
    const name = newDish?.trim().slice(0, DISH_NAME_MAX) ?? '';
    if (!name) {
      setNewDish(null);
      return;
    }
    onSaveDish({ name, macros: config.numbers && macros ? macros : null });
    setNewDish(null);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <SheetKeyboardView style={styles.wrap}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: keyboardUp ? tokens.space[4] : bottomInset }]}>
          <View style={styles.handle} />
          <Text style={styles.eyebrow} numberOfLines={1}>
            {isPast
              ? `${open.title} · ${formatDateKey(open.dateKey, locale)}`
              : open.title}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {nameOf(slot)}
            {clock ? ` · ${formatClock(clock.h, clock.m, locale)}` : ''}
          </Text>

          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: tokens.space[3] }}
            keyboardShouldPersistTaps="handled"
          >
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.row}>
                {mealsByTime(config.slots).map((s) => {
                  const on = s.key === slot;
                  const status = entries?.[s.key]?.status ?? null;
                  return (
                    <Pressable
                      key={s.key}
                      onPress={() => setSlot(s.key)}
                      style={[styles.chip, on && styles.chipOn]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                    >
                      <View style={[styles.dot, { backgroundColor: mealStatusColor(status) }]} />
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{nameOf(s.key)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.ratings}>
              {MEAL_RATINGS.map((r) => {
                const on = rating === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setRating(r)}
                    style={[
                      styles.rating,
                      on && { borderColor: mealStatusColor(r), backgroundColor: 'rgba(255,255,255,0.06)' },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={t(`meals.rating.${r}`)}
                  >
                    <Text style={styles.ratingEmoji}>{MEAL_RATING_EMOJI[r]}</Text>
                    <Text style={[styles.ratingText, on && { color: tokens.text.hi }]}>
                      {t(`meals.rating.${r}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.subLabel}>{t('meals.sheet.dishes')}</Text>
            <View style={styles.wrapRow}>
              {dishes.map((d) => {
                const on = dishId === d.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => pickDish(d)}
                    onLongPress={() => askRemove(d)}
                    style={[styles.chip, on && styles.chipOn]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityHint={t('meals.sheet.dishHoldA11y')}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{d.name}</Text>
                  </Pressable>
                );
              })}
              {newDish == null && dishes.length < DISHES_MAX && (
                <Pressable
                  onPress={() => setNewDish('')}
                  style={[styles.chip, styles.chipDashed]}
                  accessibilityRole="button"
                >
                  <Ionicons name="add" size={14} color={tokens.text.mid} />
                  <Text style={styles.chipText}>{t('meals.sheet.addDish')}</Text>
                </Pressable>
              )}
            </View>
            {newDish != null && (
              <View style={styles.newDish}>
                <TextInput
                  value={newDish}
                  onChangeText={setNewDish}
                  placeholder={t('meals.sheet.dishPlaceholder')}
                  placeholderTextColor={tokens.text.faint}
                  maxLength={DISH_NAME_MAX}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={saveNewDish}
                  style={[styles.input, { flex: 1 }]}
                  accessibilityLabel={t('meals.sheet.dishPlaceholder')}
                />
                <Pressable
                  onPress={saveNewDish}
                  style={({ pressed }) => [styles.smallBtn, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.smallBtnText}>{t('meals.sheet.saveDish')}</Text>
                </Pressable>
              </View>
            )}
            {newDish != null && config.numbers && (
              <Text style={styles.note}>{t('meals.sheet.dishMacrosNote')}</Text>
            )}

            {config.numbers && (
              <>
                <Text style={styles.subLabel}>{t('meals.sheet.numbers')}</Text>
                <View style={styles.macros}>
                  {MACRO_KEYS.map((k) => (
                    <View key={k} style={styles.macro}>
                      <Text style={styles.macroLabel}>{t(`meals.macro.${k}`)}</Text>
                      <View style={styles.macroInputRow}>
                        <TextInput
                          value={text[k]}
                          onChangeText={(v) => setText({ ...text, [k]: v })}
                          keyboardType="number-pad"
                          inputMode="numeric"
                          placeholder="—"
                          placeholderTextColor={tokens.text.faint}
                          maxLength={String(MACRO_MAX[k]).length}
                          style={styles.macroInput}
                          accessibilityLabel={t(`meals.macro.${k}`)}
                        />
                        <Text style={styles.note}>g</Text>
                      </View>
                    </View>
                  ))}
                </View>
                <Text style={styles.note}>
                  {!macrosOk
                    ? t('meals.form.goalInvalid')
                    : config.goal
                      ? t('meals.sheet.dayVsGoal', {
                          protein: day.protein,
                          proteinGoal: config.goal.protein,
                          kcal: kcalOf(day),
                          kcalGoal: kcalOf(config.goal),
                        })
                      : t('meals.sheet.dayTotal', { protein: day.protein, kcal: kcalOf(day) })}
                </Text>
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={() => !busy && onNote(slot, entry('skipped'))}
              disabled={busy}
              style={({ pressed }) => [styles.ghostBtn, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Text style={styles.ghostText}>{t('meals.sheet.skip')}</Text>
            </Pressable>
            <Pressable
              onPress={() => rating && macrosOk && !busy && onNote(slot, entry(rating))}
              disabled={!rating || !macrosOk || busy}
              style={({ pressed }) => [
                styles.primaryBtn,
                (!rating || !macrosOk || busy) && { opacity: 0.5 },
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !rating || !macrosOk || busy }}
            >
              {busy ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.primaryText}>{t('meals.sheet.submit')}</Text>
              )}
            </Pressable>
          </View>
          <Text style={[styles.note, { textAlign: 'center' }]}>{t('meals.sheet.skipNote')}</Text>
        </View>
      </SheetKeyboardView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: tokens.bg.surface,
    borderTopLeftRadius: tokens.radius.lg,
    borderTopRightRadius: tokens.radius.lg,
    padding: tokens.space[5],
    gap: tokens.space[3],
    maxHeight: '90%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.border.strong,
    alignSelf: 'center',
    marginBottom: tokens.space[2],
  },
  eyebrow: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    letterSpacing: 1.4,
    color: tokens.brand.violet2,
    textTransform: 'uppercase',
  },
  title: { fontFamily: 'Manrope_800ExtraBold', fontSize: 18, color: tokens.text.hi },
  row: { flexDirection: 'row', gap: tokens.space[2] },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface2,
  },
  chipDashed: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  chipOn: { borderColor: tokens.brand.violet2, backgroundColor: 'rgba(123, 92, 255, 0.16)' },
  chipText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.text.mid },
  chipTextOn: { color: tokens.text.hi },
  dot: { width: 8, height: 8, borderRadius: 4 },
  ratings: { flexDirection: 'row', gap: tokens.space[2] },
  rating: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface2,
  },
  ratingEmoji: { fontSize: 30 },
  ratingText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.text.mid },
  subLabel: {
    ...tokens.type.caption,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  newDish: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  input: {
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    color: tokens.text.hi,
  },
  smallBtn: {
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.brand.violet2,
  },
  smallBtnText: { fontFamily: 'Manrope_700Bold', fontSize: 13, color: tokens.brand.violet2 },
  macros: { flexDirection: 'row', gap: tokens.space[2] },
  macro: { flex: 1, gap: 4 },
  macroLabel: { ...tokens.type.caption, color: tokens.text.mid },
  macroInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: tokens.bg.surface2,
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
  note: { ...tokens.type.caption, color: tokens.text.mid },
  footer: { flexDirection: 'row', gap: tokens.space[3], marginTop: tokens.space[1] },
  ghostBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  ghostText: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.mid },
  primaryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.brand.violet,
  },
  primaryText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 14, color: '#fff' },
});
