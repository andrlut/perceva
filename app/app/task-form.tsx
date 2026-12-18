import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import {
  AutoRuleFields,
  autoDraftFrom,
  ruleFromDraft,
  type AutoDraft,
} from '@/components/autofill/AutoRuleFields';
import { CoinIcon } from '@/components/CoinIcon';
import { InfoSheet } from '@/components/InfoSheet';
import { IconPickerModal } from '@/components/IconPickerModal';
import { RecurrencePicker } from '@/components/RecurrencePicker';
import { SectionLabel } from '@/components/SectionLabel';
import { STAR_SCALE_LINES, SubPicker } from '@/components/SubPicker';
import { TimePickerSheet } from '@/components/TimePickerSheet';
import { track } from '@/lib/analytics/track';
import { requestAutoFill } from '@/lib/autofill/AutoFillSync';
import { autoFillLiberado } from '@/lib/autofill/flags';
import { setRule, useAutoFill } from '@/lib/autofill/store';
import { todayKey } from '@/lib/connect/dates';
import { mealsLiberado } from '@/lib/meals/flags';
import { MACRO_MAX } from '@/lib/meals/rules';
import { setMealConfig, useMeals } from '@/lib/meals/store';
import { useT } from '@/lib/i18n';
import { clockToSql, parseClock } from '@/lib/api/aboutMe';
import {
  canHaveReminder,
  requestNotificationPermissions,
  scheduleMealTest,
} from '@/lib/notifications';
import { freeLimitEntity, useLimitModalStore } from '@/lib/premium';
import { SUB_META } from '@/theme/dimensions';
import {
  useArchiveTask,
  useCreateTask,
  useTask,
  useTaskTemplates,
  useUpdateTask,
  type TaskFormInput,
} from '@/lib/api/tasks';
import { CoinMultiplierPicker } from '@/components/CoinMultiplierPicker';
import {
  configFromDraft,
  MealConfigFields,
  type MealDraft,
  mealDraftFrom,
} from '@/components/meals/MealConfigFields';
import type { CoinMultiplier, Recurrence, TaskSub } from '@/lib/db/types';
import {
  defaultMeasureStep,
  formatAmount,
  isMeasured,
  isMeasureUnitKey,
  MEASURE_UNIT_KEYS,
  MEASURE_UNIT_MAX,
  measureUnitLabel,
  parseAmount,
} from '@/lib/measure';
import { legacyTaskTypeFor } from '@/lib/recurrence';
import { useLoadedSettings } from '@/lib/settings';
import { formatClock } from '@/lib/time';
import { useKeyboardOverlap } from '@/lib/use-keyboard-height';
import { confirmAction } from '@/lib/util/confirm';
import { rewardForTaskSubs } from '@/lib/xp';
import { tokens } from '@/theme';

/** The reminder picker shows the whole day, starting where days start: a
 *  night-shift 02:00 is reachable, it just is not the first thing offered. */
const REMINDER_HOURS = [...Array(24).keys()].map((i) => (i + 5) % 24);
const REMINDER_DEFAULT_HOUR = 8;

export default function TaskFormScreen() {
  const router = useRouter();
  const { t, locale } = useT();
  // `type=meals`: a new practice that opens already on the Refeições type
  // (Comer bem). The Missões "Comer bem" mission links here by this exact
  // name: renaming it breaks that door.
  const params = useLocalSearchParams<{ id?: string; from_template?: string; type?: string }>();

  const isEdit = !!params.id;
  const fromTemplateId = params.from_template;

  // The X, Salvar and a refused save all leave the form the same way.
  const leaveForm = () => {
    router.back();
  };

  const existing = useTask(params.id);
  const templates = useTaskTemplates();
  /** When the user picks "Customize" on the AdoptPeriodicitySheet, this
   *  screen opens with `from_template=X` so we pre-fill the form fields
   *  with the template's content. The resulting save goes through the
   *  regular createTask path — so the new task is `template_id IS NULL`
   *  (truly custom). That also means it counts as a custom slot under
   *  any future free-tier limit, which is the right thing. */
  const templateSource = useMemo(
    () =>
      fromTemplateId
        ? (templates.data ?? []).find((t) => t.id === fromTemplateId) ?? null
        : null,
    [fromTemplateId, templates.data],
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  // The (i) beside a section title: the explanations that used to sit as
  // helper paragraphs under each label (first-user feedback: too much text).
  const [info, setInfo] = useState<{ title: string; body: string; accent?: string } | null>(
    null,
  );
  const [recurrence, setRecurrence] = useState<Recurrence>({ type: 'daily' });
  const [targetCount, setTargetCount] = useState<number>(1);
  const [subs, setSubs] = useState<TaskSub[]>([]);
  // null = auto (use the primary sub's icon at render time). User-picked
  // value sticks even if subs change later — predictable contract.
  const [icon, setIcon] = useState<string | null>(null);
  // Coins relative to XP. A new practice starts at "Igual" (the old rule).
  const [coinMultiplier, setCoinMultiplier] = useState<CoinMultiplier>(1);
  // Coins-only practice: its stars, chosen in the picker's "Sem área" group
  // instead of any sub. null = the practice has subs (the usual case).
  const [coinStars, setCoinStars] = useState<TaskSub['stars'] | null>(null);
  // Lembrete por prática: local "HH:MM", or null for none. Kept even while
  // the recurrence cannot have one (no day picked), so marking the days back
  // brings the chosen time back with them; only `reminderForSave` is saved.
  const [reminderTime, setReminderTime] = useState<string | null>(null);
  const [reminderSheet, setReminderSheet] = useState(false);
  // Prática medida: "Marcar feito" (yes/no) or "Medir quantidade". The three
  // fields are kept as typed while the type is yes/no, so switching back
  // brings them back; only `measureForSave` is saved.
  const [measured, setMeasured] = useState(false);
  const [targetText, setTargetText] = useState('');
  const [unit, setUnit] = useState<string>('min');
  /** "Outra": the unit is the person's own text, not one of the chips. */
  const [customUnit, setCustomUnit] = useState(false);
  const [stepText, setStepText] = useState('');
  // Prática automática (Perceva Dev only, lib/autofill): a Conectividades
  // source completes the practice. The third type of the segment below;
  // the binding is kept on this phone, never in the task row.
  const autoAvailable = autoFillLiberado();
  const autoFill = useAutoFill();
  const [autoOn, setAutoOn] = useState(false);
  const [autoDraft, setAutoDraft] = useState<AutoDraft | null>(null);
  const savedRule = params.id ? autoFill.state.rules[params.id] : undefined;
  useEffect(() => {
    if (!autoAvailable || !autoFill.ready || autoDraft) return;
    setAutoDraft(autoDraftFrom(savedRule, (n) => formatAmount(n, locale)));
    if (savedRule) setAutoOn(true);
  }, [autoAvailable, autoFill.ready, autoDraft, savedRule, locale]);
  // Refeições (Comer bem, Perceva Dev only, lib/meals): the fourth type.
  // Its meals, reminders and macro goal are kept on this phone; the practice
  // itself is saved as a plain one, without the generic reminder.
  const mealsAvailable = mealsLiberado();
  const meals = useMeals();
  const [mealsOn, setMealsOn] = useState(false);
  const [mealDraft, setMealDraft] = useState<MealDraft | null>(null);
  const savedMeals = params.id ? meals.state.configs[params.id] : undefined;
  useEffect(() => {
    if (!mealsAvailable || !meals.ready || mealDraft) return;
    setMealDraft(mealDraftFrom(savedMeals, todayKey()));
    if (savedMeals || (!isEdit && params.type === 'meals')) setMealsOn(true);
  }, [mealsAvailable, meals.ready, mealDraft, savedMeals, isEdit, params.type]);
  // null = not asked in this visit. Asked when a reminder is switched on.
  const [osPermission, setOsPermission] = useState<boolean | null>(null);
  const settings = useLoadedSettings();
  const [iconPickerVisible, setIconPickerVisible] = useState(false);
  const [prefillApplied, setPrefillApplied] = useState(false);
  // Has the user typed in the description field? See `catalogBlurb`.
  const [descriptionTouched, setDescriptionTouched] = useState(false);
  // Keep scroll content reachable while the keyboard is up. `endCoordinates`
  // doesn't always include the keyboard's tool/suggestion bar, so we add a
  // generous buffer below.
  const keyboardHeight = useKeyboardOverlap();

  // Hydrate from server when editing
  useEffect(() => {
    if (existing.data) {
      setTitle(existing.data.title);
      setDescription(existing.data.description ?? '');
      setRecurrence(existing.data.recurrence);
      setTargetCount(existing.data.target_count ?? 1);
      setSubs(existing.data.subs);
      setIcon(existing.data.icon ?? null);
      setCoinMultiplier(existing.data.coin_multiplier);
      setReminderTime(existing.data.reminder_time);
      const saved = existing.data;
      setMeasured(isMeasured(saved));
      if (isMeasured(saved)) {
        setTargetText(formatAmount(saved.measure_target, locale));
        setUnit(saved.measure_unit);
        setCustomUnit(!isMeasureUnitKey(saved.measure_unit));
        setStepText(
          saved.measure_step != null ? formatAmount(saved.measure_step, locale) : '',
        );
      }
      setCoinStars(
        existing.data.subs.length === 0 ? existing.data.coin_stars ?? 1 : null,
      );
    }
    // `locale` only shapes how the saved numbers are first shown; a language
    // switch must not re-hydrate the form over the person's edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing.data]);

  // Prefill from template when entering via "Customize" on the adopt sheet.
  // One-shot: we apply once, then stop reacting so user edits don't get
  // clobbered if templates query refetches.
  useEffect(() => {
    if (isEdit) return;
    if (prefillApplied) return;
    if (!templateSource) return;
    setTitle(templateSource.title);
    setDescription(templateSource.description ?? '');
    setRecurrence(templateSource.recurrence);
    setTargetCount(templateSource.target_count ?? 1);
    setSubs(templateSource.subs);
    setIcon(templateSource.icon ?? null);
    setPrefillApplied(true);
  }, [isEdit, prefillApplied, templateSource]);

  // Catalog blurb (first-user feedback: "the generic descriptions feel
  // strange"). Adopting a template copies its one-line catalog blurb into
  // the practice's description, and this form then showed it inside the
  // user's own "Descrição" field, as if they had written it. When the
  // stored text IS a catalog blurb it is shown as a quiet "why it matters"
  // note above the field, and the field starts empty for the user's own
  // words. Nothing changes in the data: an empty field saves the blurb back
  // unchanged (so the template link and its warning stay put); the user's
  // own text replaces it, exactly as editing the old field did — which is
  // why the note steps aside while that text is non-empty.
  const catalogBlurb = useMemo(() => {
    const original = (isEdit ? existing.data?.description : templateSource?.description)?.trim();
    if (!original) return null;
    // A from_template prefill is the catalog text by definition; an edit is
    // matched against the catalog, which also catches practices that were
    // customised from a template and kept its blurb.
    if (!isEdit) return original;
    return (templates.data ?? []).some((tp) => (tp.description ?? '').trim() === original)
      ? original
      : null;
  }, [isEdit, existing.data?.description, templateSource?.description, templates.data]);
  // With a blurb, the field holds only the user's own words (empty until
  // they type — `description` still carries the hydrated blurb till then).
  const ownDescription =
    catalogBlurb != null && !descriptionTouched ? '' : description;
  // Catalog blurbs are pt-only until task_template gains *_en columns — an
  // en user would read a Portuguese note, so it only shows in pt.
  const showBlurbNote =
    locale === 'pt' && catalogBlurb != null && ownDescription.trim() === '';
  const descriptionForSave =
    ownDescription.trim() !== '' ? ownDescription.trim() : catalogBlurb;

  const createTask = useCreateTask();
  const updateTask = useUpdateTask(params.id ?? '');
  const archiveTask = useArchiveTask();

  const isSubmitting =
    createTask.isPending || updateTask.isPending || archiveTask.isPending;

  const totalStars = subs.reduce((s, x) => s + x.stars, 0);
  const reward = useMemo(
    () => rewardForTaskSubs(subs, coinMultiplier, coinStars),
    [subs, coinMultiplier, coinStars],
  );
  const coinsOnly = subs.length === 0 && coinStars != null;

  // What the three fields say, or null while they do not make a measure: a
  // target and a unit are needed; the step is optional (blank = the unit's
  // default, which the placeholder shows) but must be a number when typed.
  const unitForSave = unit.trim();
  const measureDraft = useMemo(() => {
    const target = parseAmount(targetText);
    const step = stepText.trim() === '' ? null : parseAmount(stepText);
    const stepOk = stepText.trim() === '' || step != null;
    return target != null && unitForSave.length > 0 && stepOk
      ? { target, unit: unitForSave, step }
      : null;
  }, [targetText, stepText, unitForSave]);
  const practiceType: 'check' | 'measure' | 'auto' | 'meals' =
    mealsAvailable && mealsOn
      ? 'meals'
      : autoAvailable && autoOn
        ? 'auto'
        : measured
          ? 'measure'
          : 'check';
  const mealConfig =
    practiceType === 'meals' && mealDraft ? configFromDraft(mealDraft) : null;
  const autoRule = practiceType === 'auto' && autoDraft ? ruleFromDraft(autoDraft) : null;
  // As it would be saved: null for a yes/no (or automatic) practice.
  const measureForSave = practiceType === 'measure' ? measureDraft : null;
  const measureChanged =
    (measureForSave?.target ?? null) !== (existing.data?.measure_target ?? null) ||
    (measureForSave?.unit ?? null) !== (existing.data?.measure_unit ?? null) ||
    (measureForSave?.step ?? null) !== (existing.data?.measure_step ?? null);

  const reminderAllowed = canHaveReminder(recurrence);
  // A Refeições practice is reminded meal by meal, never by the generic one.
  const reminderForSave = reminderAllowed && practiceType !== 'meals' ? reminderTime : null;
  const reminderClock = parseClock(reminderForSave);
  const reminderChanged =
    reminderForSave !== (isEdit ? existing.data?.reminder_time ?? null : null);

  const confirmReminder = (hour: number, minute: number) => {
    setReminderTime(clockToSql({ h: hour, m: minute }));
    setReminderSheet(false);
    // The moment the person asks to be reminded is the moment the system
    // prompt makes sense. A refusal is shown as a note, never as a blocker:
    // the reminder is still saved.
    if (Platform.OS !== 'web' && settings.notificationsEnabled) {
      void requestNotificationPermissions()
        .then(setOsPermission)
        .catch(() => {});
    }
  };

  const practiceTypes = [
    'check',
    'measure',
    ...(autoAvailable ? (['auto'] as const) : []),
    ...(mealsAvailable ? (['meals'] as const) : []),
  ] as const;

  const askMealPermission = () => {
    if (Platform.OS !== 'web' && settings.notificationsEnabled) {
      void requestNotificationPermissions()
        .then(setOsPermission)
        .catch(() => {});
    }
  };

  /** "Testar aviso (10 s)": the saved practice's first reminded meal, today,
   *  buttons included, so the person sees it without waiting. */
  const testMealReminder = async (taskId: string) => {
    const config = meals.state.configs[taskId];
    const slot = config?.slots.find((s) => s.remind) ?? config?.slots[0];
    if (!slot) return;
    const granted = await requestNotificationPermissions().catch(() => false);
    setOsPermission(granted);
    if (!granted) return;
    await scheduleMealTest(locale === 'en' ? 'en-US' : 'pt-BR', {
      slot: slot.key,
      name: slot.name,
    }).catch(() => {});
    Alert.alert(t('meals.form.testSentTitle'), t('meals.form.testSentBody'));
  };

  const formInput = useMemo<TaskFormInput | null>(() => {
    if (!coinsOnly && (subs.length === 0 || totalStars === 0)) return null;
    return {
      title: title.trim(),
      description: descriptionForSave,
      task_type: legacyTaskTypeFor(recurrence),
      recurrence,
      target_count: targetCount,
      subs,
      icon,
      coin_multiplier: coinMultiplier,
      coin_stars: coinsOnly ? coinStars : null,
      reminder_time: reminderForSave,
      measure: measureForSave,
    };
  }, [
    title,
    descriptionForSave,
    recurrence,
    targetCount,
    subs,
    totalStars,
    icon,
    coinMultiplier,
    coinsOnly,
    coinStars,
    reminderForSave,
    measureForSave,
  ]);

  /** True when editing a template-adopted task AND the user has changed
   *  any field that triggers the template-link drop (title, description,
   *  or subs). Periodicity changes alone DON'T trigger this — the user
   *  is allowed to retune cadence without losing the link.
   *
   *  Used to render the inline warning and to set `dropTemplateLink` on
   *  the update payload at save time. */
  const breaksTemplateLink = useMemo(() => {
    if (!isEdit) return false;
    const orig = existing.data;
    if (!orig || !orig.template_id) return false;
    if (title.trim() !== orig.title) return true;
    const origDesc = (orig.description ?? '').trim();
    const curDesc = descriptionForSave ?? '';
    if (origDesc !== curDesc) return true;
    // Subs: compare order-independently by (sub_id, stars).
    if (orig.subs.length !== subs.length) return true;
    const sortKey = (s: { sub_id: string; stars: number }) =>
      `${s.sub_id}:${s.stars}`;
    const origKey = orig.subs.map(sortKey).sort().join('|');
    const curKey = subs.map(sortKey).sort().join('|');
    return origKey !== curKey;
  }, [isEdit, existing.data, title, descriptionForSave, subs]);

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert(t('taskForm.titleRequired'), t('taskForm.titleRequiredBody'));
      return;
    }
    if (!formInput) {
      Alert.alert(t('taskForm.subRequired'), t('taskForm.subRequiredBody'));
      return;
    }
    if (practiceType === 'auto' && !autoRule) {
      Alert.alert(t('autofill.form.invalidTitle'), t('autofill.form.invalidBody'));
      return;
    }
    if (practiceType === 'measure' && !measureDraft) {
      Alert.alert(t('measure.form.invalidTitle'), t('measure.form.invalidBody'));
      return;
    }
    if (practiceType === 'meals' && !mealConfig) {
      Alert.alert(t('meals.form.invalidTitle'), t('meals.form.invalidBody', { ...MACRO_MAX }));
      return;
    }
    try {
      let savedId: string | undefined = params.id;
      if (isEdit && params.id) {
        await updateTask.mutateAsync({
          ...formInput,
          // If the user edited title/description/subs on a template-adopted
          // task, drop the template link so the task is treated as custom
          // going forward.
          dropTemplateLink: breaksTemplateLink,
          reminderChanged,
          measureChanged,
        });
      } else {
        savedId = await createTask.mutateAsync(formInput);
      }
      // The automatic binding, on this phone. Saved after the practice, so a
      // refused save never leaves a rule behind; a practice turned back into
      // a plain one loses its rule here.
      if (autoAvailable && autoFill.ready && savedId) {
        const before = savedRule ?? null;
        if (JSON.stringify(before) !== JSON.stringify(autoRule)) {
          await setRule(autoFill.update, savedId, autoRule);
          if (autoRule) requestAutoFill();
        }
      }
      // The meals, on this phone, saved after the practice for the same
      // reason. A practice turned into another type loses them here.
      if (mealsAvailable && meals.ready && savedId) {
        const before = savedMeals ?? null;
        if (JSON.stringify(before) !== JSON.stringify(mealConfig)) {
          await setMealConfig(meals.update, savedId, mealConfig);
          // Counts only: how many meals and reminders, whether numbers are on.
          if (mealConfig) {
            track('meal_setup', {
              meals: mealConfig.slots.length,
              // A schedule with no days rings none of them.
              reminders: reminderAllowed ? mealConfig.slots.filter((s) => s.remind).length : 0,
              numbers: mealConfig.numbers,
            });
          }
        }
      }
      // Counts only: whether a reminder was switched on or off, never which
      // practice or at what time.
      if (reminderChanged) {
        track('task_reminder_set', { on: reminderForSave != null });
      }
      leaveForm();
    } catch (e) {
      const limited = freeLimitEntity(e);
      if (limited) {
        // An edit that unlinks a catalog practice at the free cap is refused
        // server-side (migration 20260925000001). Keep the form open so the
        // user's edits survive; only a refused CREATE leaves.
        if (!isEdit) leaveForm();
        useLimitModalStore.getState().open(limited);
        return;
      }
      const msg = e instanceof Error ? e.message : t('common.unknownError');
      Alert.alert(t('taskForm.saveFailed'), msg);
    }
  };

  const handleArchive = async () => {
    if (!params.id) return;
    const ok = await confirmAction(
      t('taskForm.archiveConfirmTitle'),
      t('taskForm.archiveConfirmBody'),
      { okText: t('common.archive'), cancelText: t('common.cancel'), destructive: true },
    );
    if (!ok) return;
    try {
      await archiveTask.mutateAsync(params.id);
      router.back();
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('common.unknownError');
      Alert.alert(t('taskForm.archiveFailed'), msg);
    }
  };

  // Edit mode also waits for the catalog when the practice has a
  // description: until it lands, a catalog blurb can't be told apart from
  // the user's own text and would flash inside the field first.
  if (
    isEdit &&
    (existing.isLoading || (templates.isLoading && !!existing.data?.description))
  ) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingBox}>
          <ActivityIndicator color={tokens.brand.violet2} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />

      <View style={styles.header}>
        <Pressable
          onPress={leaveForm}
          style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <Ionicons name="close" size={24} color={tokens.text.hi} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isEdit ? t('taskForm.editTitle') : t('taskForm.newTitle')}
        </Text>
        <Pressable
          onPress={handleSave}
          disabled={isSubmitting}
          style={({ pressed }) => [
            styles.saveButton,
            (pressed || isSubmitting) && { opacity: 0.6 },
          ]}
          hitSlop={8}
        >
          {isSubmitting ? (
            <ActivityIndicator color={tokens.text.hi} size="small" />
          ) : (
            <Text style={styles.saveText}>{t('common.save')}</Text>
          )}
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            keyboardHeight > 0 && { paddingBottom: keyboardHeight + tokens.space[10] },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {breaksTemplateLink && (
            <View style={styles.breakWarning}>
              <Ionicons name="information-circle" size={18} color={tokens.semantic.warn} />
              <Text style={styles.breakWarningText}>
                {t('taskForm.breakWarning')}
              </Text>
            </View>
          )}

          <View style={styles.field}>
            <SectionLabel
              icon="create-outline"
              label={t('taskForm.titleLabel')}
              onInfo={() =>
                setInfo({ title: t('taskForm.titleLabel'), body: t('taskForm.info.title') })
              }
            />
            <TextInput
              value={title}
              onChangeText={setTitle}
              style={styles.input}
              placeholder={t('taskForm.titlePlaceholder')}
              placeholderTextColor={tokens.text.faint}
              autoFocus={!isEdit}
              returnKeyType="next"
            />
          </View>

          <View style={styles.field}>
            <SectionLabel
              icon="document-text-outline"
              label={t('taskForm.descLabel')}
              onInfo={() =>
                setInfo({ title: t('taskForm.descLabel'), body: t('taskForm.info.description') })
              }
            />
            {showBlurbNote && (
              <View style={styles.blurbNote}>
                <Ionicons
                  name="bulb-outline"
                  size={16}
                  color={tokens.text.mid}
                  style={styles.blurbIcon}
                />
                <View style={styles.blurbBody}>
                  <Text style={styles.blurbLabel}>{t('taskForm.whyItMatters')}</Text>
                  <Text style={styles.blurbText}>{catalogBlurb}</Text>
                </View>
              </View>
            )}
            <TextInput
              value={ownDescription}
              onChangeText={(text) => {
                setDescriptionTouched(true);
                setDescription(text);
              }}
              style={[styles.input, styles.inputMultiline]}
              placeholder={
                showBlurbNote
                  ? t('taskForm.descPlaceholderOwn')
                  : t('taskForm.descPlaceholder')
              }
              placeholderTextColor={tokens.text.faint}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.field}>
            <SectionLabel
              icon="shapes-outline"
              label={t('taskForm.iconLabel')}
              onInfo={() =>
                setInfo({ title: t('taskForm.iconLabel'), body: t('taskForm.iconHint') })
              }
            />
            {/* Compact row that opens the picker sheet — the old inline
                43-cell grid buried the required subs/recurrence sections
                ~500px down the form. */}
            <Pressable
              onPress={() => {
                // Title autofocuses in create mode; drop the keyboard so
                // it can't float over/behind the transparent modal.
                Keyboard.dismiss();
                setIconPickerVisible(true);
              }}
              style={({ pressed }) => [styles.iconRow, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              // Self-contained label — the override suppresses the inner
              // text for screen readers, so bare 'Trocar' wouldn't say
              // WHAT gets changed.
              accessibilityLabel={t('common.changeIconA11y')}
            >
              <View style={styles.iconRowTile}>
                {(() => {
                  const primarySubId = subs[0]?.sub_id;
                  const autoIcon = primarySubId
                    ? SUB_META[primarySubId]?.iconName ?? 'ellipse-outline'
                    : 'ellipse-outline';
                  return (
                    <AppIcon
                      name={icon === null ? autoIcon : icon}
                      size={22}
                      color={tokens.brand.violet2}
                    />
                  );
                })()}
              </View>
              <View style={styles.iconRowSpacer} />
              <Text style={styles.iconRowChange}>{t('common.changeIcon')}</Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={tokens.brand.violet2}
              />
            </Pressable>
          </View>

          <View style={styles.field}>
            <SectionLabel
              icon="star-outline"
              label={t('taskForm.subsLabel')}
              onInfo={() =>
                setInfo({
                  title: t('taskForm.subsLabel'),
                  body: [
                    t('taskForm.subsHint'),
                    '',
                    t('tasks.subPicker.starsHelp'),
                    '',
                    t('tasks.subPicker.starsScale'),
                    STAR_SCALE_LINES,
                    '',
                    t('tasks.subPicker.coinsOnlyHelp'),
                  ].join('\n'),
                })
              }
            />
            <SubPicker
              value={subs}
              onChange={(next) => {
                setSubs(next);
                if (next.length > 0) setCoinStars(null);
              }}
              coinStars={coinStars}
              onCoinStarsChange={(next) => {
                setCoinStars(next);
                if (next != null) setSubs([]);
              }}
            />
            {(subs.length > 0 || coinsOnly) && (
              <View style={styles.rewardPreview}>
                {!coinsOnly && (
                  <Text style={[styles.rewardText, { color: tokens.semantic.xp }]}>
                    +{reward.total.xp} XP
                  </Text>
                )}
                <View style={styles.rewardCoins}>
                  <CoinIcon size={16} />
                  <Text style={[styles.rewardText, { color: tokens.semantic.coinLight }]}>
                    +{reward.total.coins}
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Order = the questions the user answers:
              what it trains → how often → what it's worth in coins. */}
          <View style={styles.field}>
            <SectionLabel
              icon="repeat"
              label={t('taskForm.recurrenceLabel')}
              onInfo={() =>
                setInfo({ title: t('taskForm.recurrenceLabel'), body: t('taskForm.info.recurrence') })
              }
            />
            <RecurrencePicker
              recurrence={recurrence}
              onChange={setRecurrence}
              targetCount={targetCount}
              onChangeTargetCount={setTargetCount}
            />
          </View>

          <View style={styles.field}>
            <SectionLabel
              icon="speedometer-outline"
              label={t('measure.form.label')}
              onInfo={() =>
                setInfo({
                  title: t('measure.form.label'),
                  body: [
                    t('measure.form.info'),
                    ...(autoAvailable ? [t('autofill.form.info')] : []),
                    ...(mealsAvailable ? [t('meals.form.info')] : []),
                  ].join('\n\n'),
                })
              }
            />
            <View style={[styles.measureTypes, practiceTypes.length > 3 && styles.measureTypesWrap]}>
              {practiceTypes.map((value) => (
                <Pressable
                  key={value}
                  onPress={() => {
                    setMeasured(value === 'measure');
                    setAutoOn(value === 'auto');
                    setMealsOn(value === 'meals');
                  }}
                  style={[
                    styles.measureChip,
                    practiceTypes.length > 3 ? styles.measureTypeHalf : styles.measureType,
                    practiceType === value && styles.measureChipOn,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: practiceType === value }}
                >
                  <Text
                    style={[styles.measureChipText, practiceType === value && styles.measureChipTextOn]}
                  >
                    {value === 'auto'
                      ? `⚡ ${t('autofill.form.typeAuto')}`
                      : value === 'meals'
                        ? `🍽 ${t('meals.form.typeMeals')}`
                        : t(value === 'measure' ? 'measure.form.typeMeasure' : 'measure.form.typeCheck')}
                  </Text>
                </Pressable>
              ))}
            </View>
            {practiceType === 'auto' && autoDraft && (
              <AutoRuleFields
                draft={autoDraft}
                onChange={setAutoDraft}
                schedulable={canHaveReminder(recurrence)}
                formatNumber={(n) => formatAmount(n, locale)}
              />
            )}
            {practiceType === 'meals' && mealDraft && (
              <MealConfigFields
                draft={mealDraft}
                onChange={setMealDraft}
                onReminderOn={askMealPermission}
                reminderNote={
                  !settings.notificationsEnabled
                    ? t('taskForm.reminder.masterOff')
                    : osPermission === false
                      ? t('taskForm.reminder.blocked')
                      : null
                }
                remindersBlocked={
                  reminderAllowed
                    ? null
                    : t(
                        recurrence.type === 'monthly'
                          ? 'taskForm.reminder.needsDay'
                          : 'taskForm.reminder.needsDays',
                      )
                }
                onTest={
                  isEdit && params.id && savedMeals && Platform.OS !== 'web'
                    ? () => void testMealReminder(params.id!)
                    : undefined
                }
              />
            )}
            {practiceType === 'measure' && (
              <>
                <Text style={styles.reminderLabel}>{t('measure.form.target')}</Text>
                <TextInput
                  value={targetText}
                  onChangeText={setTargetText}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  placeholder="2"
                  placeholderTextColor={tokens.text.faint}
                  style={styles.input}
                  maxLength={10}
                  accessibilityLabel={t('measure.form.target')}
                />
                <Text style={styles.reminderLabel}>{t('measure.form.unit')}</Text>
                <View style={styles.measureUnits}>
                  {MEASURE_UNIT_KEYS.map((key) => {
                    const on = !customUnit && unit === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          setCustomUnit(false);
                          setUnit(key);
                        }}
                        style={[styles.measureChip, on && styles.measureChipOn]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                      >
                        <Text style={[styles.measureChipText, on && styles.measureChipTextOn]}>
                          {measureUnitLabel(key, t)}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => {
                      if (!customUnit) setUnit('');
                      setCustomUnit(true);
                    }}
                    style={[styles.measureChip, customUnit && styles.measureChipOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: customUnit }}
                  >
                    <Text style={[styles.measureChipText, customUnit && styles.measureChipTextOn]}>
                      {t('measure.form.unitOther')}
                    </Text>
                  </Pressable>
                </View>
                {customUnit && (
                  <TextInput
                    value={unit}
                    onChangeText={setUnit}
                    placeholder={t('measure.form.unitOtherPlaceholder')}
                    placeholderTextColor={tokens.text.faint}
                    style={styles.input}
                    maxLength={MEASURE_UNIT_MAX}
                    autoCapitalize="none"
                    accessibilityLabel={t('measure.form.unitOther')}
                  />
                )}
                <Text style={styles.reminderLabel}>{t('measure.form.step')}</Text>
                <TextInput
                  value={stepText}
                  onChangeText={setStepText}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  placeholder={formatAmount(defaultMeasureStep(unitForSave), locale)}
                  placeholderTextColor={tokens.text.faint}
                  style={styles.input}
                  maxLength={10}
                  accessibilityLabel={t('measure.form.step')}
                />
                <Text style={styles.reminderHint}>{t('measure.form.stepHint')}</Text>
              </>
            )}
          </View>

          {practiceType !== 'meals' && (
          <View style={styles.field}>
            <SectionLabel
              icon="notifications-outline"
              label={t('taskForm.reminder.label')}
              onInfo={() =>
                setInfo({ title: t('taskForm.reminder.label'), body: t('taskForm.info.reminder') })
              }
            />
            <View style={styles.reminderRow}>
              <View style={styles.reminderText}>
                <Text
                  style={[styles.reminderLabel, !reminderAllowed && { color: tokens.text.dim }]}
                >
                  {t('taskForm.reminder.toggle')}
                </Text>
                <Text style={styles.reminderHint}>
                  {reminderAllowed
                    ? t('taskForm.reminder.toggleHint')
                    : t(
                        recurrence.type === 'monthly'
                          ? 'taskForm.reminder.needsDay'
                          : 'taskForm.reminder.needsDays',
                      )}
                </Text>
              </View>
              <Switch
                value={reminderForSave != null}
                // On → the time is asked first; the switch only turns once a
                // time was confirmed, so there is never a reminder at an hour
                // nobody chose.
                onValueChange={(on) => (on ? setReminderSheet(true) : setReminderTime(null))}
                disabled={!reminderAllowed}
                trackColor={{ false: tokens.bg.surface2, true: tokens.brand.violet }}
                thumbColor={tokens.text.hi}
                accessibilityLabel={t('taskForm.reminder.toggle')}
              />
            </View>
            {reminderClock && (
              <Pressable
                onPress={() => setReminderSheet(true)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.iconRow, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="time-outline" size={18} color={tokens.brand.violet2} />
                <Text style={[styles.reminderLabel, { flex: 1 }]}>
                  {t('taskForm.reminder.time')}
                </Text>
                <Text style={styles.reminderValue}>
                  {formatClock(reminderClock.h, reminderClock.m, locale)}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={tokens.text.dim} />
              </Pressable>
            )}
            {reminderClock && !settings.notificationsEnabled && (
              <Text style={styles.reminderHint}>{t('taskForm.reminder.masterOff')}</Text>
            )}
            {reminderClock && settings.notificationsEnabled && osPermission === false && (
              <Text style={styles.reminderHint}>{t('taskForm.reminder.blocked')}</Text>
            )}
          </View>
          )}

          <View style={styles.field}>
            <SectionLabel
              coin
              label={t('tasks.coinMultiplier.label')}
              onInfo={() =>
                setInfo({
                  title: t('tasks.coinMultiplier.label'),
                  accent: tokens.semantic.coinLight,
                  body: [
                    t('tasks.coinMultiplier.hint'),
                    '',
                    ...(['none', 'half', 'same', 'double'] as const).map(
                      (k) =>
                        `${t(`tasks.coinMultiplier.${k}`)}: ${t(`tasks.coinMultiplier.explain.${k}`)}`,
                    ),
                  ].join('\n'),
                })
              }
            />
            <CoinMultiplierPicker value={coinMultiplier} onChange={setCoinMultiplier} />
          </View>

          {isEdit && (
            <Pressable
              onPress={handleArchive}
              disabled={isSubmitting}
              style={({ pressed }) => [
                styles.archiveButton,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Ionicons
                name="archive-outline"
                size={18}
                color={tokens.semantic.danger}
              />
              <Text style={styles.archiveText}>{t('taskForm.archiveBtn')}</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <InfoSheet
        visible={info != null}
        onClose={() => setInfo(null)}
        title={info?.title ?? ''}
        body={info?.body ?? ''}
        accent={info?.accent}
      />

      <TimePickerSheet
        visible={reminderSheet}
        eyebrow={t('taskForm.reminder.label')}
        title={t('taskForm.reminder.sheetTitle')}
        description={t('taskForm.reminder.sheetHelp')}
        hour={reminderClock?.h ?? REMINDER_DEFAULT_HOUR}
        minute={reminderClock?.m ?? 0}
        minHour={0}
        maxHour={23}
        hours={REMINDER_HOURS}
        // Switching on opens it with a suggestion: Save must work untouched.
        allowUnchanged={reminderClock == null}
        onCancel={() => setReminderSheet(false)}
        onConfirm={confirmReminder}
      />

      <IconPickerModal
        visible={iconPickerVisible}
        title={t('taskForm.iconLabel')}
        value={icon}
        onSelect={setIcon}
        onClose={() => setIconPickerVisible(false)}
        accentColor={tokens.brand.violet2}
        accentBg="rgba(155, 130, 255, 0.16)"
        autoIcon={(() => {
          const primarySubId = subs[0]?.sub_id;
          return primarySubId
            ? SUB_META[primarySubId]?.iconName ?? 'ellipse-outline'
            : 'ellipse-outline';
        })()}
        autoA11yLabel={t('taskForm.iconAutoA11y')}
      />
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.base },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    borderBottomWidth: 1,
    borderBottomColor: tokens.border.base,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.bg.surface,
  },
  headerTitle: {
    ...tokens.type.h3,
    color: tokens.text.hi,
  },
  saveButton: {
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
    backgroundColor: tokens.brand.violet,
    borderRadius: tokens.radius.md,
    minWidth: 72,
    alignItems: 'center',
  },
  saveText: {
    ...tokens.type.body,
    fontFamily: 'Manrope_700Bold',
    color: tokens.text.hi,
  },
  content: {
    padding: tokens.space[4],
    gap: tokens.space[5],
    paddingBottom: tokens.space[10],
  },
  breakWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 159, 67, 0.4)',
    backgroundColor: 'rgba(255, 159, 67, 0.10)',
    marginBottom: tokens.space[3],
  },
  breakWarningText: {
    flex: 1,
    fontFamily: 'Manrope_500Medium',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.base,
  },
  // Each section is its own card, so where "what it trains" ends and "how
  // often" begins is a border, not a guess (feedback 2026-09-27). bg.deep is
  // a recessed well on both palettes; the controls inside are bg.surface.
  field: {
    gap: tokens.space[3],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.deep,
  },
  input: {
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    color: tokens.text.hi,
    ...tokens.type.bodyLg,
  },
  inputMultiline: {
    minHeight: 80,
    paddingTop: tokens.space[3],
  },
  rewardPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginTop: tokens.space[2],
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  rewardText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
  },
  rewardCoins: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: tokens.space[2],
  },
  // Catalog blurb, shown as context rather than as the user's own text:
  // no input chrome, a label saying where it comes from, readable size.
  blurbNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[2],
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: tokens.border.strong,
  },
  blurbIcon: {
    marginTop: 1,
  },
  blurbBody: {
    flex: 1,
    gap: 2,
  },
  blurbLabel: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  blurbText: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.base,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[3],
  },
  iconRowTile: {
    width: 44,
    height: 44,
    borderRadius: tokens.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    // Violet accent matches the home check button — picks the prática
    // domain palette (gold goes to rewards).
    borderColor: tokens.brand.violet2,
    backgroundColor: 'rgba(155, 130, 255, 0.16)',
  },
  iconRowSpacer: {
    flex: 1,
  },
  iconRowChange: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.brand.violet2,
  },
  measureTypes: {
    flexDirection: 'row',
    gap: tokens.space[2],
  },
  measureType: { flex: 1, alignItems: 'center' },
  measureTypesWrap: { flexWrap: 'wrap' },
  measureTypeHalf: { flexBasis: '45%', flexGrow: 1, alignItems: 'center' },
  measureUnits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[2],
  },
  measureChip: {
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    backgroundColor: tokens.bg.surface,
  },
  measureChipOn: {
    borderColor: tokens.brand.violet2,
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
  },
  measureChipText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.mid,
  },
  measureChipTextOn: { color: tokens.text.hi },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  reminderText: { flex: 1, gap: 2 },
  reminderLabel: {
    ...tokens.type.body,
    color: tokens.text.hi,
  },
  reminderHint: {
    ...tokens.type.caption,
    color: tokens.text.mid,
  },
  reminderValue: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    color: tokens.text.hi,
  },
  archiveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: tokens.space[4],
    borderWidth: 1,
    borderColor: 'rgba(255, 92, 122, 0.3)',
    borderRadius: tokens.radius.md,
    backgroundColor: 'rgba(255, 92, 122, 0.08)',
    marginTop: tokens.space[3],
  },
  archiveText: {
    ...tokens.type.body,
    color: tokens.semantic.danger,
    fontFamily: 'Manrope_700Bold',
  },
});
