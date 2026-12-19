import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomNavClearance } from '@/components/BottomNavBar';
import { TourModule } from '@/components/tour/TourModule';
import { TourTarget } from '@/components/tour/TourTarget';
import { creditCost, monthLeft, useAiAccess, useRevokeAiConsent } from '@/lib/api/ai';
import { useCharacter } from '@/lib/api/character';
import { useSession } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { NAV_V2_ENABLED, navBackHref } from '@/lib/nav';
import { moduleTextKey, shownModules, useModules, useSetModule } from '@/lib/modules';
import { mealsLiberado } from '@/lib/meals/flags';
import { MealsOffPartialError, useSwitchOffMeals } from '@/lib/meals/module';
import {
  useLoadedSettings,
  useSettingsStore,
  type HexGrain,
  type PracticesLayout,
  type LanguageCode,
  type ThemeMode,
  type WeekStart,
} from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { emitTourEvent } from '@/lib/tour/eventBus';
import { takeAfterOnboarding } from '@/lib/tour/navigation';
import { buildSettingsSteps, SETTINGS_EVENTS } from '@/lib/tour/settingsSteps';
import { useIsCurrentTourModule, useTourStore } from '@/lib/tour/store';
import { remeasureActiveTourTarget } from '@/lib/tour/targets';
import { confirmAction, showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';
import { ACTIVE_THEME, resolveThemePref } from '@/theme/activeTheme';
import { reloadForTheme } from '@/theme/useThemeSystemSync';

import { PremiumBadge } from '@/components/PremiumBadge';
import { TimePickerSheet } from '@/components/TimePickerSheet';
import { useActiveTasks } from '@/lib/api/tasks';
import { UsernameEditModal } from '@/components/UsernameEditModal';
import { formatClock } from '@/lib/time';
import { requestNotificationPermissions, scheduleAvisoTest } from '@/lib/notifications';
import { avisoLiberado } from '@/lib/notifications/aviso';

export default function SettingsScreen() {
  const router = useRouter();
  const character = useCharacter();
  const session = useSession();
  const settings = useLoadedSettings();
  const setSetting = useSettingsStore((s) => s.set);
  const setSettings = useSettingsStore((s) => s.setMany);
  const modules = useModules();
  const setModule = useSetModule();
  const switchOffMeals = useSwitchOffMeals();
  const aiAccess = useAiAccess();
  const revokeAi = useRevokeAiConsent();
  const { t, locale } = useT();

  const profile = character.data?.profile;
  const isPremium = profile?.subscription_tier === 'premium';
  const email = session.user?.email ?? '—';
  const [usernameOpen, setUsernameOpen] = useState(false);
  const [timeSheet, setTimeSheet] = useState<'brief' | 'dayEnd' | 'aviso' | null>(null);
  // "Aviso na tela" (Perceva Dev only, lib/notifications/aviso).
  const avisoOn = avisoLiberado() && Platform.OS !== 'web';
  const testAviso = async () => {
    const granted = await requestNotificationPermissions().catch(() => false);
    if (!granted) {
      showInfo(t('aviso.settings.testDeniedTitle'), t('aviso.settings.testDeniedBody'));
      return;
    }
    await scheduleAvisoTest(locale === 'en' ? 'en-US' : 'pt-BR');
    showInfo(t('aviso.settings.testSentTitle'), t('aviso.settings.testSentBody'));
  };
  // Lembrete por prática: read-only here, each practice owns its reminder.
  const activeTasks = useActiveTasks();
  const practiceReminders = (activeTasks.data ?? []).filter(
    (task) => task.reminder_time != null,
  ).length;
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const bottomClearance = useBottomNavClearance();

  // ── Help module (tour) plumbing ─────────────────────────────────────
  // Step 1 lives on Home (the Ajustes tab spotlight) and waits for the user
  // to reach this tab; steps 2–3 spotlight the Tutorial and IA cards here.
  const isSettingsCurrent = useIsCurrentTourModule('settings');
  const settingsStep = useTourStore((s) => s.stepIndices.settings ?? 0);
  useFocusEffect(
    useCallback(() => {
      const state = useTourStore.getState();
      const status = state.modules.settings?.status ?? 'pending';
      const idx = state.stepIndices.settings ?? 0;
      if (isSettingsCurrent && idx === 0 && status !== 'completed' && status !== 'skipped') {
        emitTourEvent(SETTINGS_EVENTS.SETTINGS_NAVIGATED);
      }
    }, [isSettingsCurrent]),
  );
  // While the cards are spotlighted, scroll Premium out of view: the cards
  // move up clear of the bottom tooltip on short phones, and the first
  // thing the tour shows never reads as a paywall.
  const scrollRef = useRef<ScrollView>(null);
  const tutorialY = useRef(0);
  const onSettingsCards = isSettingsCurrent && settingsStep >= 1;
  // Deferred: on the first visit the tab mounts in the same tick, before
  // the Tutorial block has reported its offset.
  useEffect(() => {
    if (!onSettingsCards) return;
    const scroll = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: tutorialY.current, animated: true });
    }, 150);
    const measure = setTimeout(remeasureActiveTourTarget, 550);
    return () => {
      clearTimeout(scroll);
      clearTimeout(measure);
    };
  }, [onSettingsCards]);
  // Last step → Home, where the guided tour (if chosen) picks up at M1; the
  // intro's "start with the self-assessment" hop waited for this moment.
  const finishSettings = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    router.navigate('/(tabs)');
    const next = takeAfterOnboarding();
    if (next) router.push(next);
  };

  // A DAILY trigger whose time already passed today silently waits until
  // tomorrow. Computed at render — which is exactly when it matters, right
  // after a save re-renders this screen.
  //
  // Both flags require the master switch: the note is about the PUSH. The
  // in-app mood prompt is NOT gated by that switch and fires the same day as
  // soon as the hour passes, so "starts tomorrow" would be wrong about it.
  // Each note renders under its own row — one shared note under the last row
  // would attribute a mood-triggered warning to the Daily Brief.
  const nowMinutes = (() => {
    const n = new Date();
    return n.getHours() * 60 + n.getMinutes();
  })();
  const dayEndPassedToday =
    settings.notificationsEnabled &&
    settings.moodCheckinPrompt &&
    settings.dayEndHour * 60 + settings.dayEndMinute < nowMinutes;
  const briefPassedToday =
    settings.notificationsEnabled &&
    settings.dailyReminder &&
    settings.briefHour * 60 + settings.briefMinute < nowMinutes;

  const handleSignOut = async () => {
    const ok = await confirmAction(
      t('profile.actions.confirmSignOut'),
      t('profile.actions.confirmSignOutBody'),
      {
        okText: t('profile.actions.signOut'),
        cancelText: t('common.cancel'),
        destructive: true,
      },
    );
    if (!ok) return;
    await supabase.auth.signOut();
  };

  const handleDeleteAccount = async () => {
    const ok = await confirmAction(
      t('profile.actions.confirmDelete'),
      t('profile.actions.confirmDeleteBody'),
      {
        okText: t('common.delete'),
        cancelText: t('common.cancel'),
        destructive: true,
      },
    );
    if (!ok) return;
    try {
      // Permanently deletes the auth user + cascades all personal data,
      // server-side (supabase/functions/delete-account). Then sign out so the
      // AuthGate drops the user back to login.
      const { error } = await supabase.functions.invoke('delete-account', {
        method: 'POST',
      });
      if (error) throw error;
      // The account is gone; the session is already invalid server-side, so
      // local signOut is best-effort (the AuthGate redirects to login either way).
      await supabase.auth.signOut().catch(() => {});
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('common.unknownError');
      showInfo(t('profile.actions.deleteFailTitle'), msg);
    }
  };

  // "Conte seu dia" — the LGPD consent lives on the server (ai_consent).
  // Switching ON never grants here: it opens /day-voice, where the consent
  // screen says what goes to the model before the yes. Switching OFF revokes
  // (the server refuses every request from then on). The row shows to whoever
  // has the AI, or still has a consent on file (so it can always be revoked).
  const aiConsent = aiAccess.data?.consent === true;
  const showAiRow = aiAccess.data?.enabled === true || aiConsent;
  // The AI credits (Premium: 40 a month, renewed on the 1st). Shown to whoever
  // has the AI, consent or not — it is the account's balance, and where the
  // packs will be bought later.
  const aiMonth = monthLeft(aiAccess.data);
  const aiDayCost = creditCost(aiAccess.data, 'day_voice') ?? 1;
  const handleDayVoiceToggle = async (on: boolean) => {
    if (on) {
      router.push('/day-voice');
      return;
    }
    const ok = await confirmAction(
      t('profile.dayVoiceAiOffConfirm'),
      t('profile.dayVoiceAiOffConfirmBody'),
      { okText: t('profile.dayVoiceAiOffOk'), cancelText: t('common.cancel'), destructive: true },
    );
    if (!ok) return;
    revokeAi.mutate(undefined, {
      onError: () => showInfo(t('profile.dayVoiceAiOffConfirm'), t('profile.dayVoiceAiOffFail')),
    });
  };

  const handleReplayOnboarding = () => {
    // Opens /tour-replay: "Refazer onboarding completo" on top, then each
    // part (intro, pack, guided modules) on its own. The reset + navigation
    // happen there, so nothing is wiped by just opening the screen.
    router.push('/tour-replay');
  };

  const handleCheckForUpdate = async () => {
    if (isCheckingUpdate) return;
    if (__DEV__) {
      showInfo(t('profile.update.devMode'), t('profile.update.devModeBody'));
      return;
    }
    setIsCheckingUpdate(true);
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        await Updates.fetchUpdateAsync();
        const ok = await confirmAction(
          t('profile.update.ready'),
          t('profile.update.readyBody'),
          {
            okText: t('profile.update.restart'),
            cancelText: t('profile.update.later'),
          },
        );
        if (ok) await Updates.reloadAsync();
      } else {
        showInfo(t('profile.update.upToDate'), t('profile.update.upToDateBody'));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : t('profile.update.unknownError');
      showInfo(t('profile.update.couldNotCheck'), msg);
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleRow}>
          {/* Menu v2: Ajustes opens from the gear on any main screen, so it
              offers the way back to that screen. */}
          {NAV_V2_ENABLED && (
            <Pressable
              onPress={() => router.navigate(navBackHref('profile'))}
              hitSlop={10}
              style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
            >
              <Ionicons name="chevron-back" size={26} color={tokens.text.hi} />
            </Pressable>
          )}
          <Text style={styles.screenTitle}>{t('profile.title')}</Text>
          {isPremium && <PremiumBadge size="sm" />}
        </View>

        {/* ───── PERCEVA PREMIUM ───── */}
        <SectionHeader icon="sparkles-outline" label={t('premium.settingsRow')} />
        <Card>
          <ButtonRow
            icon="star-outline"
            label={t('premium.settingsRowSub')}
            onPress={() => router.push('/premium?source=settings')}
            chevron
          />
        </Card>

        {/* ───── TUTORIAL ─────
            Right under Premium and in its exact shape, on purpose: the
            first step of the tour points here (a first user who is lost
            must find the redo in one look — inside Conta it was hidden).
            Resets tour state only, never data. */}
        <View onLayout={(e) => { tutorialY.current = e.nativeEvent.layout.y; }}>
          <SectionHeader icon="school-outline" label={t('profile.sections.tutorial')} />
          <TourTarget id="settings.replay" radius={tokens.radius.lg}>
            <Card>
              {/* One way in (owner, 2026-11-08): the redo AND the screen
                  videos live in /tour-replay. */}
              <ButtonRow
                icon="refresh-circle-outline"
                label={t('profile.actions.replayOnboarding')}
                onPress={handleReplayOnboarding}
                chevron
              />
            </Card>
          </TourTarget>
        </View>

        {/* ───── SUA IA ─────
            The Claude connector: an external integration, not an app
            surface — so no MODULE_REGISTRY key and no premium gate (a key
            would promise something to switch on in here; what exists is a
            setup guide for claude.ai). Third card, same shape, spotlighted
            by the tour's last help step. */}
        <SectionHeader icon="chatbubbles-outline" label={t('profile.sections.ai')} />
        <TourTarget id="settings.ai" radius={tokens.radius.lg}>
          <Card>
            <ButtonRow
              icon="link-outline"
              label={t('profile.aiRow')}
              onPress={() => router.push('/conector')}
              chevron
            />
            {showAiRow ? (
              <>
                <Divider />
                <ToggleRow
                  label={t('profile.dayVoiceAi')}
                  description={aiConsent ? t('profile.dayVoiceAiOnPlain') : t('profile.dayVoiceAiOff')}
                  value={aiConsent && !revokeAi.isPending}
                  onChange={handleDayVoiceToggle}
                  disabled={revokeAi.isPending}
                />
              </>
            ) : null}
            {aiMonth ? (
              <>
                <Divider />
                <InfoRow
                  label={t('profile.aiCredits')}
                  description={t('profile.aiCreditsHint', { cost: aiDayCost })}
                  value={t('profile.aiCreditsValue', { left: aiMonth.left, total: aiMonth.total })}
                />
              </>
            ) : null}
          </Card>
        </TourTarget>

        {/* ───── ACCOUNT ───── */}
        <SectionHeader icon="person-outline" label={t('profile.sections.account')} />
        <Card>
          <InfoRow label={t('profile.fields.email')} value={email} />
          <Divider />
          <ButtonRow
            icon="at-outline"
            label={t('profile.fields.username')}
            value={profile?.display_name ?? '—'}
            onPress={() => setUsernameOpen(true)}
            chevron
          />
          <Divider />
          <ButtonRow
            icon="log-out-outline"
            label={t('profile.actions.signOut')}
            onPress={handleSignOut}
            danger
          />
        </Card>

        {/* ───── PREFERENCES ───── */}
        <SectionHeader icon="options-outline" label={t('profile.sections.preferences')} />
        <Card>
          <SegmentedRow<ThemeMode>
            label={t('profile.fields.theme')}
            value={settings.theme}
            options={[
              { value: 'light', label: t('profile.theme.light') },
              { value: 'dark', label: t('profile.theme.dark') },
              { value: 'system', label: t('profile.theme.system') },
            ]}
            onChange={(v) => setSetting('theme', v)}
            note={t('profile.theme.note')}
          />
          {/* Qual paleta está DE FATO pintada agora — com pref "Sistema" a
              resposta não é óbvia, e sem isso escolher o tema igual ao do
              sistema parecia "não ter feito nada". Alinha com a nota do
              seletor (mesmo recuo de linha) e diz quando é o sistema
              mandando. */}
          <Text style={styles.activeThemeText}>
            {t(
              settings.theme === 'system'
                ? 'profile.theme.activeNowSystem'
                : 'profile.theme.activeNow',
              {
                theme: t(
                  ACTIVE_THEME === 'light' ? 'profile.theme.light' : 'profile.theme.dark',
                ),
              },
            )}
          </Text>
          {/* Apply appears only when the SAVED pref resolves to a palette
              other than the running one — switching themes is a JS reload
              (boot-time token capture), so it stays an explicit action. */}
          {resolveThemePref(settings.theme) !== ACTIVE_THEME && (
            <Pressable
              onPress={reloadForTheme}
              style={({ pressed }) => [
                styles.applyThemeBtn,
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
            >
              <Ionicons name="color-palette" size={15} color={tokens.brand.violet2} />
              <Text style={styles.applyThemeText}>
                {t('profile.theme.apply')}
              </Text>
            </Pressable>
          )}
          <Divider />
          <SegmentedRow<LanguageCode>
            label={t('profile.fields.language')}
            value={settings.language}
            options={[
              { value: 'en', label: t('profile.language.english') },
              { value: 'pt', label: t('profile.language.portuguese') },
            ]}
            onChange={(v) => setSetting('language', v)}
          />
          <Divider />
          <SegmentedRow<WeekStart>
            label={t('profile.fields.weekStart')}
            value={settings.weekStart}
            options={[
              { value: 'sunday', label: t('profile.weekStart.sunday') },
              { value: 'monday', label: t('profile.weekStart.monday') },
            ]}
            onChange={(v) => setSetting('weekStart', v)}
          />
          <Divider />
          <SegmentedRow<HexGrain>
            label={t('profile.fields.hexGrain')}
            value={settings.hexGrain}
            options={[
              { value: 'dims', label: t('profile.hexGrain.dims') },
              { value: 'subs', label: t('profile.hexGrain.subs') },
            ]}
            onChange={(v) => setSetting('hexGrain', v)}
            note={t('profile.hexGrain.note')}
          />
          <Divider />
          <SegmentedRow<PracticesLayout>
            label={t('profile.fields.practicesLayout')}
            value={settings.practicesLayout}
            options={[
              { value: 'tabs', label: t('profile.practicesLayout.tabs') },
              { value: 'classic', label: t('profile.practicesLayout.classic') },
            ]}
            onChange={(v) => setSetting('practicesLayout', v)}
            note={t('profile.practicesLayout.note')}
          />
        </Card>

        {/* ───── MODULES ─────
            Per-user opt-in surfaces (profile.modules), mapped straight off
            MODULE_REGISTRY — declaring a module there is what puts its
            switch here. Off = invisibility, never deletion (the footnote
            promises exactly that). Premium since 2026-10-13: on a free
            profile every Premium switch reads off and a flip opens the
            paywall; a free module (`premium: false`, Conectividades) flips
            on every plan. Comer bem is switched on by its own screen, where
            the meals are set up (the practice under it is made or restored
            there); switching it off archives that practice, history kept
            (lib/meals/module.ts). */}
        <SectionHeader icon="apps-outline" label={t('profile.sections.modules')} />
        <Card>
          {shownModules().map((def, i) => (
            <Fragment key={def.key}>
              {i > 0 && <Divider />}
              <ToggleRow
                label={t(`profile.modules.${def.key}`)}
                description={t(moduleTextKey(def.key, `profile.modules.${def.key}Desc`))}
                value={modules[def.key]}
                onChange={(v) =>
                  !isPremium && def.premium
                    ? router.push('/premium?source=modules')
                    : def.key === 'refeicoes'
                      ? v
                        ? router.push('/refeicoes?ligar=1' as Href)
                        : void switchOffMeals().catch((e: unknown) =>
                            Alert.alert(
                              t('meals.module.offFailedTitle'),
                              t(
                                e instanceof MealsOffPartialError
                                  ? 'meals.module.offPartialBody'
                                  : 'meals.module.offFailedBody',
                              ),
                            ),
                          )
                      : setModule.mutate({ key: def.key, value: v })
                }
              />
            </Fragment>
          ))}
          <NoteText>
            {isPremium
              ? t('profile.modules.footnote')
              : t(mealsLiberado() ? 'profile.modules.premiumNoteMeals' : 'profile.modules.premiumNote')}
          </NoteText>
        </Card>

        {/* ───── NOTIFICATIONS ───── */}
        <SectionHeader icon="notifications-outline" label={t('profile.sections.notifications')} />
        <Card>
          <ToggleRow
            label={t('profile.notifications.master')}
            description={t('profile.notifications.masterDescription')}
            value={settings.notificationsEnabled}
            onChange={(v) => setSetting('notificationsEnabled', v)}
          />
          <Divider />
          <ToggleRow
            label={t('profile.notifications.mood')}
            description={t('profile.notifications.moodDescription')}
            value={settings.moodCheckinPrompt}
            onChange={(v) => setSetting('moodCheckinPrompt', v)}
          />
          {/* Deliberately NOT gated by the master push switch: this value also
              drives the in-app prompt, which works with push off. Hiding it
              behind the master switch would hide the control the user asked
              for. */}
          <ButtonRow
            icon="moon-outline"
            label={t('profile.notifications.time')}
            value={formatClock(settings.dayEndHour, settings.dayEndMinute, locale)}
            onPress={() => setTimeSheet('dayEnd')}
            chevron
            disabled={!settings.moodCheckinPrompt}
          />
          {dayEndPassedToday && (
            <NoteText>{t('profile.notifications.startsTomorrow')}</NoteText>
          )}
          <Divider />
          <ToggleRow
            label={t('profile.notifications.daily')}
            description={t('profile.notifications.dailyDescription')}
            value={settings.dailyReminder}
            onChange={(v) => setSetting('dailyReminder', v)}
            disabled={!settings.notificationsEnabled}
          />
          <ButtonRow
            icon="sunny-outline"
            label={t('profile.notifications.time')}
            value={formatClock(settings.briefHour, settings.briefMinute, locale)}
            onPress={() => setTimeSheet('brief')}
            chevron
            disabled={!settings.notificationsEnabled || !settings.dailyReminder}
          />
          {briefPassedToday && (
            <NoteText>{t('profile.notifications.startsTomorrow')}</NoteText>
          )}
          <Divider />
          <ToggleRow
            label={t('profile.notifications.weekly')}
            description={t('profile.notifications.weeklyDescription')}
            value={settings.weeklySummary}
            onChange={(v) => setSetting('weeklySummary', v)}
            disabled={!settings.notificationsEnabled}
          />
          {avisoOn && (
            <>
              <Divider />
              <ToggleRow
                label={t('aviso.settings.toggle')}
                description={t('aviso.settings.toggleDescription')}
                value={settings.avisoTela}
                onChange={(v) => setSetting('avisoTela', v)}
                disabled={!settings.notificationsEnabled}
              />
              <ButtonRow
                icon="phone-portrait-outline"
                label={t('profile.notifications.time')}
                value={formatClock(settings.avisoHour, settings.avisoMinute, locale)}
                onPress={() => setTimeSheet('aviso')}
                chevron
                disabled={!settings.notificationsEnabled || !settings.avisoTela}
              />
              <ButtonRow
                icon="flash-outline"
                label={t('aviso.settings.test')}
                onPress={() => void testAviso()}
                disabled={!settings.notificationsEnabled}
              />
              <NoteText>{t('aviso.settings.note')}</NoteText>
            </>
          )}
          <Divider />
          <ButtonRow
            icon="alarm-outline"
            label={t('profile.notifications.practices')}
            value={
              activeTasks.data
                ? t('profile.notifications.practicesCount', { count: practiceReminders })
                : undefined
            }
            onPress={() => router.push('/tasks')}
            chevron
          />
          <NoteText>{t('profile.notifications.practicesHelp')}</NoteText>
          {/* About Android's battery saver: the iPhone never sees it. */}
          {Platform.OS === 'android' && (
            <NoteText>{t('profile.notifications.footnote')}</NoteText>
          )}
        </Card>

        {/* ───── ABOUT ───── */}
        <SectionHeader icon="information-circle-outline" label={t('profile.sections.about')} />
        <Card>
          <ButtonRow
            icon={isCheckingUpdate ? 'sync' : 'cloud-download-outline'}
            label={
              isCheckingUpdate ? t('profile.actions.checking') : t('profile.actions.checkForUpdates')
            }
            onPress={handleCheckForUpdate}
            disabled={isCheckingUpdate}
            spinning={isCheckingUpdate}
          />
        </Card>

        <Text style={styles.footer}>
          {t('profile.footer', { version: Constants.expoConfig?.version ?? '0' })}
          {Updates.updateId
            ? `\n${t('profile.footerUpdate', { id: Updates.updateId.slice(0, 8) })}`
            : ''}
        </Text>

        {/* Excluir conta — a quiet grey link at the very bottom, past the
            version line (user feedback, 2026-10-13: as a red row beside
            "Sair" it was too easy to hit). Still reachable in-app, as the
            stores require; the confirm dialog stays the second gate. */}
        <Pressable
          onPress={handleDeleteAccount}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => [styles.deleteLink, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.deleteLinkText}>{t('profile.actions.deleteAccount')}</Text>
        </Pressable>
      </ScrollView>

      <TimePickerSheet
        visible={timeSheet !== null}
        eyebrow={t('profile.sections.notifications')}
        title={
          timeSheet === 'brief'
            ? t('profile.notifications.daily')
            : timeSheet === 'aviso'
              ? t('aviso.settings.toggle')
              : t('profile.notifications.mood')
        }
        description={
          timeSheet === 'brief'
            ? t('profile.notifications.dailyTimeHelp')
            : timeSheet === 'aviso'
              ? t('aviso.settings.timeHelp')
              : t('profile.notifications.moodTimeHelp')
        }
        hour={
          timeSheet === 'brief'
            ? settings.briefHour
            : timeSheet === 'aviso'
              ? settings.avisoHour
              : settings.dayEndHour
        }
        minute={
          timeSheet === 'brief'
            ? settings.briefMinute
            : timeSheet === 'aviso'
              ? settings.avisoMinute
              : settings.dayEndMinute
        }
        minHour={timeSheet === 'brief' ? 4 : 12}
        maxHour={timeSheet === 'brief' ? 13 : 23}
        onCancel={() => setTimeSheet(null)}
        // ONE write, deliberately: two sequential setSetting calls are two
        // renders, and the notifications effect would run once on the
        // half-updated pair — scheduling a reminder at the new hour with the
        // old minute, which then survives alongside the intended one.
        onConfirm={async (h, m) => {
          await setSettings(
            timeSheet === 'brief'
              ? { briefHour: h, briefMinute: m }
              : timeSheet === 'aviso'
                ? { avisoHour: h, avisoMinute: m }
                : { dayEndHour: h, dayEndMinute: m },
          );
          setTimeSheet(null);
        }}
      />

      <UsernameEditModal
        visible={usernameOpen}
        currentValue={profile?.display_name ?? ''}
        onClose={() => setUsernameOpen(false)}
      />

      {/* Help module steps 2–3 (Tutorial, then IA). Step 1 is on Home.
         Required: no skip links. Tab screen, so no `flatNav`. */}
      <TourModule
        module="settings"
        screen="settings"
        steps={buildSettingsSteps(t)}
        enabled={isSettingsCurrent}
        required
        onComplete={finishSettings}
      />
    </SafeAreaView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Building blocks (kept local — they're styled specifically for this screen).
// ────────────────────────────────────────────────────────────────────────────

function SectionHeader({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Ionicons name={icon} size={14} color={tokens.text.mid} />
      <Text style={styles.sectionLabel}>{label}</Text>
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Divider() {
  return <View style={styles.divider} />;
}

function InfoRow({
  label,
  value,
  muted,
  description,
}: {
  label: string;
  value: string;
  muted?: boolean;
  /** A second line under the label — same anatomy as ToggleRow's. */
  description?: string;
}) {
  return (
    <View style={styles.row}>
      {description ? (
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{label}</Text>
          <Text style={styles.rowDescription}>{description}</Text>
        </View>
      ) : (
        <Text style={styles.rowLabel}>{label}</Text>
      )}
      <Text style={[styles.rowValue, muted && { color: tokens.text.dim }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function ButtonRow({
  icon,
  label,
  value,
  onPress,
  chevron,
  danger,
  disabled,
  spinning,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress: () => void;
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
  spinning?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && !disabled && { opacity: 0.6 }]}
    >
      <View style={styles.buttonLeft}>
        {spinning ? (
          <ActivityIndicator size="small" color={tokens.brand.violet2} style={{ width: 22 }} />
        ) : (
          <Ionicons
            name={icon}
            size={20}
            color={
              // A disabled Pressable never reports `pressed`, so without a
              // dimmed state the row is pixel-identical to a live one and
              // reads as broken rather than unavailable.
              disabled
                ? tokens.text.dim
                : danger
                  ? tokens.semantic.danger
                  : tokens.brand.violet2
            }
          />
        )}
        <Text
          style={[
            styles.rowLabel,
            danger && { color: tokens.semantic.danger },
            disabled && { color: tokens.text.dim },
          ]}
        >
          {label}
        </Text>
      </View>
      {value ? (
        <Text
          style={[styles.rowValue, disabled && { color: tokens.text.dim }]}
          numberOfLines={1}
        >
          {value}
        </Text>
      ) : null}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={tokens.text.dim} /> : null}
    </Pressable>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.row, { alignItems: 'center' }]}>
      <View style={{ flex: 1, marginRight: tokens.space[3] }}>
        <Text style={[styles.rowLabel, disabled && { color: tokens.text.dim }]}>
          {label}
        </Text>
        {description ? <Text style={styles.rowDescription}>{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: tokens.bg.surface2, true: tokens.brand.violet }}
        thumbColor={tokens.text.hi}
      />
    </View>
  );
}

interface SegmentedRowProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  note?: string;
}

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onChange,
  note,
}: SegmentedRowProps<T>) {
  return (
    <View style={[styles.row, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.segmented}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(opt.value)}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  { color: active ? tokens.text.hi : tokens.text.mid },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {note ? <Text style={styles.rowDescription}>{note}</Text> : null}
    </View>
  );
}

function NoteText({ children }: { children: React.ReactNode }) {
  return <Text style={[styles.rowDescription, { padding: tokens.space[3] }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.base },
  content: {
    padding: tokens.space[4],
  },
  // Mesmo recuo e tipografia da nota do seletor — a linha lê como
  // continuação dela.
  activeThemeText: {
    ...tokens.type.caption,
    color: tokens.text.dim,
    lineHeight: 16,
    paddingHorizontal: tokens.space[4],
    marginTop: -tokens.space[2],
    marginBottom: tokens.space[2],
  },
  applyThemeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: tokens.space[2],
    marginBottom: tokens.space[2],
    paddingVertical: tokens.space[2] + 2,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(123, 92, 255, 0.35)',
    backgroundColor: 'rgba(123, 92, 255, 0.10)',
  },
  applyThemeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    letterSpacing: 0.3,
    color: tokens.brand.violet2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    flexWrap: 'wrap',
    marginTop: tokens.space[2],
    marginBottom: tokens.space[5],
  },
  screenTitle: {
    ...tokens.type.h1,
    color: tokens.text.hi,
  },
  // Menu v2: the chevron's stroke starts ~7px inside its box; the pull
  // lines it up with the content edge, and the row's gap is taken back so
  // the title sits right after it.
  backBtn: {
    width: 30,
    height: 40,
    marginLeft: -8,
    marginRight: -tokens.space[2],
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: tokens.space[5],
    marginBottom: tokens.space[2],
    paddingLeft: tokens.space[1],
  },
  sectionLabel: {
    ...tokens.type.eyebrow,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  card: {
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.border.base,
    overflow: 'hidden',
  },
  divider: {
    height: 1,
    backgroundColor: tokens.border.base,
    marginHorizontal: tokens.space[4],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[4],
  },
  buttonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    flex: 1,
  },
  rowLabel: {
    ...tokens.type.body,
    color: tokens.text.hi,
    fontFamily: 'Manrope_700Bold',
  },
  rowValue: {
    ...tokens.type.body,
    color: tokens.text.mid,
    flexShrink: 1,
    textAlign: 'right',
  },
  rowDescription: {
    ...tokens.type.caption,
    color: tokens.text.dim,
    marginTop: 4,
    lineHeight: 16,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: tokens.bg.surface2,
    borderRadius: tokens.radius.md,
    padding: 3,
  },
  segment: {
    flex: 1,
    paddingVertical: tokens.space[2],
    alignItems: 'center',
    borderRadius: tokens.radius.sm,
  },
  segmentActive: {
    backgroundColor: tokens.brand.violet,
  },
  segmentLabel: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_700Bold',
  },
  footer: {
    ...tokens.type.caption,
    color: tokens.text.faint,
    textAlign: 'center',
    marginTop: tokens.space[7],
  },
  deleteLink: {
    alignSelf: 'center',
    marginTop: tokens.space[6],
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[3],
  },
  deleteLinkText: {
    ...tokens.type.caption,
    color: tokens.text.faint,
    textDecorationLine: 'underline',
  },
});
