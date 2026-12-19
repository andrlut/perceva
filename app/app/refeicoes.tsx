import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import {
  configFromDraft,
  MealConfigFields,
  type MealDraft,
  mealDraftFrom,
} from '@/components/meals/MealConfigFields';
import { ScreenBackground } from '@/components/ScreenBackground';
import { track } from '@/lib/analytics/track';
import { useCharacter } from '@/lib/api/character';
import {
  type TaskFormInput,
  useCreateTask,
  useRestoreTask,
  useTaskLookup,
} from '@/lib/api/tasks';
import { todayKey } from '@/lib/connect/dates';
import type { TaskSub, TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useMealsModule } from '@/lib/meals/module';
import { MACRO_MAX } from '@/lib/meals/rules';
import { setMealConfig, setMealModuleTask, useMeals } from '@/lib/meals/store';
import { useSetModule } from '@/lib/modules';
import { requestNotificationPermissions, scheduleMealTest } from '@/lib/notifications';
import { freeLimitEntity, useLimitModalStore } from '@/lib/premium';
import { useLoadedSettings } from '@/lib/settings';
import { useKeyboardOverlap } from '@/lib/use-keyboard-height';
import { rewardForTaskSubs } from '@/lib/xp';
import { tokens } from '@/theme';

/** The practice the module makes when the person has none: one, daily, in
 *  Nutrição. Closing the day pays like any check of it.
 *
 *  Open decision (not solved here): the module is free, but this practice is
 *  a custom one, so it counts toward the free plan's 10 (FREE_LIMITS, held
 *  by the server's trigger). A free account at its cap gets the limit modal
 *  on save. */
const NEW_PRACTICE_SUBS: TaskSub[] = [{ sub_id: 'nutrition', stars: 3 }];
const NEW_PRACTICE_COINS = 1;

/**
 * Comer bem — the module's screen (`refeicoes`, lib/meals/module.ts): how
 * many meals, their names, times and reminders, and the optional numbers
 * mode. The same fields the practice form had; the practice under them is
 * made here (or adopted, when the person already has one).
 *
 * Doors: the module's card in Módulos and its switch in Ajustes open it with
 * `ligar=1` while the module is off, and the module is switched on only when
 * the person saves (backing out changes nothing). Switching off archived the
 * practice (useSwitchOffMeals): saving here restores that same one. The Missões "Comer bem"
 * invite reaches it the same way, through `/task-form?type=meals`. With the
 * module on, the gear on the Hoje card opens it.
 */
export default function RefeicoesScreen() {
  const router = useRouter();
  const { t, locale } = useT();
  const params = useLocalSearchParams<{ ligar?: string }>();
  const ligar = params.ligar === '1';
  const character = useCharacter();
  const mod = useMealsModule();
  const meals = useMeals();
  const createTask = useCreateTask();
  const restoreTask = useRestoreTask();
  // The pinned practice when it is not in the active list: archived (the
  // module was switched off), and switching on brings that same one back
  // with its history. Read fresh by id, never from a cached list that may
  // predate the archiving (or a second practice would be made); a practice
  // that no longer exists (deleted) gets a new one.
  const lookupId = mod.taskId && !mod.task ? mod.taskId : null;
  const lookup = useTaskLookup(lookupId);
  // The first fresh answer is kept for the whole visit: a later read (the
  // restore's invalidate while saving) must not swap the form for the
  // spinner and lose an open time picker.
  const [pinned, setPinned] = useState<{ id: string; task: TaskWithSubs | null } | null>(null);
  const lookupSettled = lookup.isFetchedAfterMount && !lookup.isFetching && !lookup.isError;
  useEffect(() => {
    if (lookupId && lookupSettled && pinned?.id !== lookupId) {
      setPinned({ id: lookupId, task: lookup.data ?? null });
    }
  }, [lookupId, lookupSettled, lookup.data, pinned?.id]);
  const lookupFresh = lookupId != null && pinned?.id === lookupId;
  // The read failed (no connection): say so, with a retry, rather than an
  // endless spinner.
  const lookupFailed = lookupId != null && !lookupFresh && lookup.isError && !lookup.isFetching;
  const parked = mod.task ? null : lookupFresh ? pinned?.task ?? null : null;
  const ownKnown = !mod.taskId || mod.task != null || lookupFresh;
  const own = mod.task ?? parked;
  const setModule = useSetModule();
  const settings = useLoadedSettings();
  const bottomClearance = useBottomSafeClearance();
  const keyboard = useKeyboardOverlap();
  const [draft, setDraft] = useState<MealDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [osPermission, setOsPermission] = useState<boolean | null>(null);

  // The gate: a build without the module goes home; so does the module off,
  // unless this visit came to switch it on.
  const profileReady = character.data != null;
  useEffect(() => {
    if (!mod.available) router.replace('/');
    else if (profileReady && !mod.on && !ligar && !saving) router.replace('/');
  }, [mod.available, profileReady, mod.on, ligar, saving, router]);

  // The draft starts once, from the module's practice (or the defaults).
  useEffect(() => {
    if (!mod.known || draft) return;
    setDraft(mealDraftFrom(mod.config ?? undefined, todayKey()));
  }, [mod.known, mod.config, draft]);

  const subs = own ? own.subs : NEW_PRACTICE_SUBS;
  const reward = own
    ? rewardForTaskSubs(own.subs, own.coin_multiplier, own.coin_stars)
    : rewardForTaskSubs(NEW_PRACTICE_SUBS, NEW_PRACTICE_COINS);
  const area = subs[0] ? t(`subs.${subs[0].sub_id}.label`) : null;

  const askPermission = () => {
    if (Platform.OS !== 'web' && settings.notificationsEnabled) {
      void requestNotificationPermissions()
        .then(setOsPermission)
        .catch(() => {});
    }
  };

  /** "Testar aviso (10 s)": the first reminded meal, buttons included. */
  const testReminder = async () => {
    const config = mod.config;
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

  const save = async () => {
    if (!draft || saving || !mod.known || !ownKnown || !meals.ready) return;
    const config = configFromDraft(draft);
    if (!config) {
      Alert.alert(t('meals.form.invalidTitle'), t('meals.form.invalidBody', { ...MACRO_MAX }));
      return;
    }
    setSaving(true);
    try {
      let taskId = mod.task?.id;
      if (!taskId && parked) {
        if (parked.is_archived) await restoreTask.mutateAsync(parked.id);
        taskId = parked.id;
      }
      if (!taskId) {
        const input: TaskFormInput = {
          title: t('meals.module.practiceTitle'),
          description: null,
          task_type: 'daily',
          recurrence: { type: 'daily' },
          target_count: 1,
          subs: NEW_PRACTICE_SUBS,
          icon: 'restaurant',
          coin_multiplier: NEW_PRACTICE_COINS,
          coin_stars: null,
          reminder_time: null,
          measure: null,
        };
        taskId = await createTask.mutateAsync(input);
      }
      await setMealModuleTask(meals.update, taskId);
      // The meals, on this phone, saved after the practice: a refused create
      // never leaves a config behind. A new practice (the old one was
      // deleted) gets the meals too.
      if (taskId !== mod.taskId || JSON.stringify(mod.config) !== JSON.stringify(config)) {
        await setMealConfig(meals.update, taskId, config);
        // Counts only: how many meals and reminders, whether numbers are on.
        track('meal_setup', {
          meals: config.slots.length,
          reminders: config.slots.filter((s) => s.remind).length,
          numbers: config.numbers,
        });
      }
      if (!mod.on) {
        try {
          await setModule.mutateAsync({ key: 'refeicoes', value: true });
        } catch {
          // The practice and the meals are saved; only the switch failed.
          Alert.alert(t('meals.module.onFailedTitle'), t('meals.module.onFailedBody'));
          return;
        }
      }
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      const limited = freeLimitEntity(e);
      if (limited) {
        useLimitModalStore.getState().open(limited);
        return;
      }
      Alert.alert(
        t('meals.module.saveFailed'),
        e instanceof Error ? e.message : t('common.unknownError'),
      );
    } finally {
      setSaving(false);
    }
  };

  const ready = draft != null && mod.known && ownKnown && (mod.on || ligar);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerEyebrow}>{t('meals.module.screenEyebrow')}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {t('meals.module.title')}
            </Text>
          </View>
          <View style={styles.iconBtn} />
        </View>

        {lookupFailed ? (
          <View style={styles.failed}>
            <Text style={styles.failedText}>{t('meals.module.loadFailed')}</Text>
            <Pressable
              onPress={() => void lookup.refetch()}
              style={({ pressed }) => [styles.retry, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Ionicons name="refresh" size={16} color={tokens.brand.violet2} />
              <Text style={styles.retryText}>{t('common.retry')}</Text>
            </Pressable>
          </View>
        ) : !ready ? (
          <ActivityIndicator color={tokens.brand.violet2} style={styles.loading} />
        ) : (
          <ScrollView
            contentContainerStyle={[
              styles.content,
              { paddingBottom: bottomClearance + keyboard + tokens.space[6] },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.lead}>{t('meals.module.lead')}</Text>

            <View style={styles.reward}>
              <Ionicons name="star" size={16} color={tokens.semantic.xp} />
              <Text style={styles.rewardText}>
                {own
                  ? t('meals.module.rewardOwn', {
                      title: own.title,
                      stars: reward.totalStars,
                      area: area ?? '',
                      xp: reward.total.xp,
                    })
                  : t('meals.module.rewardNew', {
                      stars: reward.totalStars,
                      area: area ?? '',
                      xp: reward.total.xp,
                    })}
              </Text>
            </View>

            {draft && (
              <MealConfigFields
                draft={draft}
                onChange={setDraft}
                onReminderOn={askPermission}
                reminderNote={
                  !settings.notificationsEnabled
                    ? t('taskForm.reminder.masterOff')
                    : osPermission === false
                      ? t('taskForm.reminder.blocked')
                      : null
                }
                remindersBlocked={null}
                onTest={
                  mod.config && Platform.OS !== 'web' ? () => void testReminder() : undefined
                }
              />
            )}

            <Pressable
              onPress={() => void save()}
              disabled={saving}
              style={({ pressed }) => [styles.primary, (pressed || saving) && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              {saving ? (
                <ActivityIndicator color={tokens.bg.deep} />
              ) : (
                <Text style={styles.primaryText}>
                  {mod.on ? t('meals.module.save') : t('meals.module.turnOn')}
                </Text>
              )}
            </Pressable>
            {mod.on && <Text style={styles.foot}>{t('meals.module.offHint')}</Text>}
          </ScrollView>
        )}
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[2],
    gap: tokens.space[3],
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerEyebrow: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
  },
  headerTitle: { ...tokens.type.h3, color: tokens.text.hi },
  loading: { marginTop: tokens.space[8] },
  failed: {
    marginTop: tokens.space[8],
    paddingHorizontal: tokens.space[6],
    alignItems: 'center',
    gap: tokens.space[3],
  },
  failedText: { ...tokens.type.body, color: tokens.text.mid, textAlign: 'center' },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.brand.violet2,
  },
  retryText: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.brand.violet2 },
  content: { paddingHorizontal: tokens.space[4], paddingTop: tokens.space[2], gap: tokens.space[3] },
  lead: { ...tokens.type.body, color: tokens.text.mid },
  reward: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.space[2],
    padding: tokens.space[3],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  rewardText: { ...tokens.type.caption, color: tokens.text.hi, flex: 1 },
  primary: {
    marginTop: tokens.space[2],
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: tokens.space[3],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.semantic.coin,
  },
  primaryText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.bg.deep },
  foot: { ...tokens.type.caption, color: tokens.text.dim, textAlign: 'center' },
});
