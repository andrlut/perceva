import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomNavClearance } from '@/components/BottomNavBar';
import { CategoryHeader } from '@/components/CategoryHeader';
import { QuestCard } from '@/components/QuestCard';
import { LimitCounterBadge } from '@/components/premium/LimitCounterBadge';
import {
  DayPracticeSheet,
  type DayPracticeCreate,
} from '@/components/quests/DayPracticeSheet';
import { DayQuestCard } from '@/components/quests/DayQuestCard';
import {
  HealthMissionCard,
  type HealthMissionHint,
} from '@/components/quests/HealthMissionCard';
import {
  useCompleteQuest,
  useDayQuestTemplates,
  useQuestTemplates,
  useQuests,
  useStartQuestFromTemplate,
} from '@/lib/api/quests';
import { useActiveTasks } from '@/lib/api/tasks';
import { useAutoFill } from '@/lib/autofill/store';
import { useOpenConectividades } from '@/lib/connect/useOpenConectividades';
import { useTodayKey } from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { useRequireModule } from '@/lib/modules';
import { freeLimitEntity, useLimitModalStore, useQuestLimit } from '@/lib/premium';
import type { QuestTemplate, QuestWithProgress } from '@/lib/db/types';
import { DAY_KIND, daySpec, isDayQuest, isMissionQuest } from '@/lib/quests/days';
import type { PracticeKind } from '@/lib/quests/practiceKinds';
import { useBeginDayQuest } from '@/lib/quests/useBeginDayQuest';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { confirmAction, showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';
import { QUEST_CATEGORY_ORDER, getQuestCategoryMeta } from '@/theme/quests';

/**
 * Missões — the day missions (Missões de saúde: "N de M dias" over one
 * practice, ⚡ when it marks itself) and the star missions
 * (`accumulate_sub_stars`). /goals handles every other quest kind.
 *
 * Layout, top to bottom:
 *   - the Dedicação card (chat `presenca`) — slot marked below;
 *   - "Em andamento": day missions (dots per day) then star missions;
 *   - "Missões de saúde": one card per day mission not started — the
 *     invitation; with nothing running it heads the screen;
 *   - the star-mission catalog by area, then "Nova missão personalizada".
 */
export default function QuestBoardScreen() {
  const router = useRouter();
  const { t, locale } = useT();
  // Module gate — bounces home when `missoes` is off (covers deep links)
  // and keeps the queries idle until the profile confirms it's on.
  const gate = useRequireModule('missoes');
  const quests = useQuests({ enabled: gate });
  const templates = useQuestTemplates({ enabled: gate });
  const dayTemplates = useDayQuestTemplates({ enabled: gate });
  const tasks = useActiveTasks();
  const autoFill = useAutoFill();
  const begin = useBeginDayQuest();
  const openConectividades = useOpenConectividades();
  const today = useTodayKey();
  const startTemplate = useStartQuestFromTemplate();
  const completeQuest = useCompleteQuest();
  const bottomClearance = useBottomNavClearance();
  const [busyId, setBusyId] = useState<string | null>(null);
  /** The day mission whose practice the person is choosing (sheet open). */
  const [pickingFor, setPickingFor] = useState<QuestTemplate | null>(null);

  // ── Missões = star missions + day missions ────────────────────────────
  const active = useMemo(
    () => (quests.data ?? []).filter((q) => q.quest.status === 'active' && isMissionQuest(q)),
    [quests.data],
  );

  /** template_id → active quest using that template (for dimming). */
  const activeByTemplateId = useMemo(() => {
    const map = new Map<string, QuestWithProgress>();
    for (const q of active) {
      if (q.quest.template_id) map.set(q.quest.template_id, q);
    }
    return map;
  }, [active]);

  /** Day-mission catalog rows by id (title, icon and unit of a running one). */
  const dayTemplateById = useMemo(() => {
    const map = new Map<string, QuestTemplate>();
    for (const tmpl of dayTemplates.data ?? []) map.set(tmpl.id, tmpl);
    return map;
  }, [dayTemplates.data]);

  /** Day missions not running — the invitations (a mission whose practice
   *  kind is switched off, like Refeições behind its kill-switch, is not). */
  const offered = begin.offered;
  const healthInvites = useMemo(
    () =>
      (dayTemplates.data ?? []).filter(
        (tmpl) => !activeByTemplateId.has(tmpl.id) && offered(tmpl),
      ),
    [dayTemplates.data, activeByTemplateId, offered],
  );
  /** Some invitation could use the ⚡, but it can't mark on this phone yet. */
  const autoBlocked =
    (begin.auto === 'connect' || begin.auto === 'consent') &&
    healthInvites.some((tmpl) => !!daySpec(tmpl)?.auto);

  /** The practice a running day mission counts (null = left the list). */
  const practiceOf = (q: QuestWithProgress) => {
    const taskId = q.requirements.find((r) => r.requirement.kind === DAY_KIND)?.requirement
      .task_id;
    const task = taskId ? (tasks.data ?? []).find((tk) => tk.id === taskId) : undefined;
    if (!task) return null;
    return {
      title: task.title,
      // ⚡ only when it really marks: a binding with the source off is plain.
      auto: begin.autoAvailable && autoFill.state.rules[task.id] != null,
    };
  };

  /** The title of the practice a day mission would create. */
  const practiceTitle = (tmpl: QuestTemplate): string => {
    const spec = daySpec(tmpl);
    return (
      (locale === 'en' ? spec?.practice_en : spec?.practice_pt) ??
      spec?.practice_pt ??
      ''
    );
  };

  /** What tapping an invitation will do, said on the card before the tap. */
  const hintFor = (tmpl: QuestTemplate): HealthMissionHint => {
    const pick = begin.pick(tmpl);
    if (pick.best) {
      return { kind: 'use', title: pick.best.title, auto: pick.best.match === 'auto' };
    }
    if (pick.all.length > 0) return { kind: 'ask' };
    const autoNow = begin.autoFor(daySpec(tmpl));
    const own = begin.ownPractice(tmpl);
    if (own) return { kind: 'use', title: own.title, auto: autoNow };
    return { kind: 'create', title: practiceTitle(tmpl), auto: autoNow };
  };

  /** The sheet's last row: turn the mission's own practice into ⚡, or make
   *  it. Never a second copy of a practice the person already has: found by
   *  catalog template or title whatever group it landed in, or (Refeições)
   *  any practice of the kind. */
  const createFor = (tmpl: QuestTemplate): DayPracticeCreate | null => {
    const spec = daySpec(tmpl);
    if (!spec) return null;
    const wantsAuto = begin.autoFor(spec);
    const own = begin.ownPractice(tmpl);
    if (own) {
      return wantsAuto && !own.bound
        ? { kind: 'bindAuto', taskId: own.taskId, title: own.title }
        : null;
    }
    if (begin.pick(tmpl).all.some((c) => c.match === 'kind')) return null;
    return { kind: 'create', title: practiceTitle(tmpl), auto: wantsAuto };
  };

  /** Templates the user hasn't started — sub_stars only. */
  const inactiveTemplates = useMemo(
    () =>
      (templates.data ?? []).filter(
        (tmpl) =>
          !activeByTemplateId.has(tmpl.id) &&
          tmpl.requirements.some((r) => r.kind === 'accumulate_sub_stars'),
      ),
    [templates.data, activeByTemplateId],
  );

  // ── Sections ───────────────────────────────────────────────────────────
  // Day missions first (they move every day), each group soonest-ending first.
  const activeSorted = useMemo(
    () =>
      [...active].sort((a, b) => {
        const dayA = isDayQuest(a) ? 0 : 1;
        const dayB = isDayQuest(b) ? 0 : 1;
        if (dayA !== dayB) return dayA - dayB;
        const da = new Date(a.quest.deadline).getTime();
        const db = new Date(b.quest.deadline).getTime();
        return da - db;
      }),
    [active],
  );

  const inactiveSections = useMemo(() => {
    const map = new Map<string, QuestTemplate[]>();
    for (const tmpl of inactiveTemplates) {
      const slot = map.get(tmpl.category) ?? [];
      slot.push(tmpl);
      map.set(tmpl.category, slot);
    }
    const knownOrder = QUEST_CATEGORY_ORDER.filter((c) => map.has(c));
    const unknown = [...map.keys()]
      .filter((c) => !QUEST_CATEGORY_ORDER.includes(c))
      .sort();
    return [...knownOrder, ...unknown].map((cat) => ({
      cat,
      templates: map.get(cat)!,
    }));
  }, [inactiveTemplates]);

  const totalActiveCount = activeSorted.length;

  // ── Handlers ───────────────────────────────────────────────────────────
  const handleStart = async (templateId: string) => {
    setBusyId(templateId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await startTemplate.mutateAsync(templateId);
    } catch (e) {
      if (freeLimitEntity(e)) return; // limit modal handled globally
      const err = e as {
        message?: string;
        code?: string;
        details?: string;
        hint?: string;
      };
      console.error('[start_quest_from_template] failed', err);
      const msg =
        [err.message, err.code, err.details, err.hint].filter(Boolean).join('\n') ||
        'Unknown error';
      showInfo(t('quests.errStart'), msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleClaim = async (questId: string) => {
    setBusyId(questId);
    try {
      const result = await completeQuest.mutateAsync(questId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
      showInfo(
        t('quests.completeTitle'),
        t('quests.completeBody', {
          xp: result.reward_xp,
          coins: result.reward_coins,
        }),
      );
    } catch (e) {
      const err = e as {
        message?: string;
        code?: string;
        details?: string;
        hint?: string;
      };
      if (err.hint === 'quest_not_met') {
        showInfo(t('quests.errClaim'), t('quests.days.err.notMet'));
        return;
      }
      console.error('[complete_quest] failed', err);
      const msg =
        [err.message, err.code, err.details, err.hint].filter(Boolean).join('\n') ||
        'Unknown error';
      showInfo(t('quests.errClaim'), msg);
    } finally {
      setBusyId(null);
    }
  };

  // ── Day missions: start ──────────────────────────────────────────────
  const runDayStart = async (tmpl: QuestTemplate, work: () => Promise<unknown>) => {
    setBusyId(tmpl.id);
    try {
      await work();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      if (freeLimitEntity(e)) return; // limit modal handled globally
      const err = e as { message?: string; code?: string; details?: string; hint?: string };
      if (err.hint === 'quest_already_active') {
        showInfo(t('quests.errStart'), t('quests.days.err.alreadyActive'));
        return;
      }
      if (err.hint === 'task_not_found') {
        showInfo(t('quests.errStart'), t('quests.days.err.taskGone'));
        return;
      }
      console.error('[start_day_quest] failed', err);
      const msg =
        [err.message, err.code, err.details, err.hint].filter(Boolean).join('\n') ||
        'Unknown error';
      showInfo(t('quests.errStart'), msg);
    } finally {
      setBusyId(null);
    }
  };

  // A practice made in the form (Refeições): open the form, remember which
  // ones existed, and start the mission with the new one. The meals store is
  // live, so the new practice shows up as soon as the form saves; coming back
  // without one says so instead of dropping the tap in silence.
  const pendingForm = useRef<{ tmpl: QuestTemplate; before: ReadonlySet<string> } | null>(null);
  const mealTaskIds = begin.kinds.mealTaskIds;
  const latestMealIds = useRef(mealTaskIds);
  latestMealIds.current = mealTaskIds;

  const openPracticeForm = (tmpl: QuestTemplate, kind: PracticeKind) => {
    pendingForm.current = { tmpl, before: new Set(mealTaskIds) };
    router.push({ pathname: '/task-form', params: { type: kind } });
  };

  /** Starts the pending mission with a new Refeições practice, if one exists. */
  const settlePendingForm = (cameBack: boolean) => {
    const pending = pendingForm.current;
    if (!pending) return;
    const fresh = [...latestMealIds.current].find((id) => !pending.before.has(id));
    if (fresh) {
      pendingForm.current = null;
      void runDayStart(pending.tmpl, () => begin.start(pending.tmpl, fresh));
    } else if (cameBack) {
      pendingForm.current = null;
      showInfo(t('quests.errStart'), t('quests.days.err.formNoPractice'));
    }
  };
  const settleRef = useRef(settlePendingForm);
  settleRef.current = settlePendingForm;

  useEffect(() => {
    settleRef.current(false);
  }, [mealTaskIds]);

  useFocusEffect(
    useCallback(() => {
      settleRef.current(true);
    }, []),
  );

  const createOrOpenForm = (tmpl: QuestTemplate) => {
    const kind = begin.formKind(tmpl);
    if (kind) openPracticeForm(tmpl, kind);
    else void runDayStart(tmpl, () => begin.create(tmpl));
  };

  /** One tap: the obvious practice starts it; none at all creates one;
   *  several open the picker. */
  const handleInvite = (tmpl: QuestTemplate) => {
    if (busyId || !begin.ready) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const pick = begin.pick(tmpl);
    if (pick.best) {
      const taskId = pick.best.taskId;
      void runDayStart(tmpl, () => begin.start(tmpl, taskId));
    } else if (pick.all.length === 0) {
      createOrOpenForm(tmpl);
    } else {
      setPickingFor(tmpl);
    }
  };

  const handlePickPractice = (taskId: string) => {
    const tmpl = pickingFor;
    setPickingFor(null);
    if (tmpl) void runDayStart(tmpl, () => begin.start(tmpl, taskId));
  };

  const handlePickCreate = () => {
    const tmpl = pickingFor;
    setPickingFor(null);
    if (!tmpl) return;
    const create = createFor(tmpl);
    if (create?.kind === 'bindAuto') {
      void runDayStart(tmpl, () => begin.bindAuto(tmpl, create.taskId));
    } else {
      createOrOpenForm(tmpl);
    }
  };

  const handleInactiveLongPress = (templateId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    router.push({
      pathname: '/quest-detail/[id]',
      params: { id: templateId, kind: 'template' },
    });
  };

  const handleActiveLongPress = (q: QuestWithProgress) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    router.push({
      pathname: '/quest-detail/[id]',
      params: { id: q.quest.id, kind: 'quest' },
    });
  };

  const questLimit = useQuestLimit(gate);
  const openLimit = useLimitModalStore((s) => s.open);
  // O CTA já foi gateado por `metas`, porque quest-create só emitia quests
  // não-sub_stars e uma criada daqui não renderizaria em superfície nenhuma.
  // O formulário agora é compartilhado e emite o kind do módulo ligado, então
  // o board de Missões volta a ter botão próprio.
  const handleCreateCustom = () => {
    if (questLimit.atLimit) {
      openLimit('quest');
      return;
    }
    router.push('/quest-create');
  };

  // ── Render ─────────────────────────────────────────────────────────────
  const isLoading = quests.isLoading || templates.isLoading || dayTemplates.isLoading;
  // Pull indicator is local state — isRefetching also flips on background
  // refetches. refetch() bypasses `enabled`, so keep the module gate.
  const { refreshing, onRefresh } = usePullToRefresh(() =>
    gate
      ? Promise.all([quests.refetch(), templates.refetch(), dayTemplates.refetch()])
      : undefined,
  );

  /** The ⚡ can't mark yet: send to Conectividades, or ask the ⚡ consent
   *  (the same text and switch as the practice form). */
  const handleAutoBlocked = async () => {
    if (begin.auto === 'connect') {
      await openConectividades();
      return;
    }
    const ok = await confirmAction(
      t('autofill.form.consentTitle'),
      `${t('autofill.form.consentBody')}\n\n${t('autofill.form.consentPrivacy')}`,
      { okText: t('autofill.form.consentAccept'), cancelText: t('common.cancel') },
    );
    if (ok) await begin.consentAuto();
  };

  const healthSection =
    healthInvites.length > 0 ? (
      <View style={styles.section}>
        {activeSorted.length > 0 && <View style={styles.sectionDivider} />}
        <Text style={styles.sectionHeading}>
          {activeSorted.length > 0 ? t('quests.days.sectionTitle') : t('quests.days.heroTitle')}
        </Text>
        <Text style={styles.sectionSub}>
          {activeSorted.length > 0 ? t('quests.days.sectionSub') : t('quests.days.heroSub')}
        </Text>
        {autoBlocked && (
          <Pressable
            onPress={handleAutoBlocked}
            style={({ pressed }) => [styles.autoRow, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
          >
            <Ionicons name="flash" size={16} color={tokens.semantic.coin} />
            <Text style={styles.autoRowText}>
              {begin.auto === 'consent' ? t('quests.days.autoConsent') : t('quests.days.autoConnect')}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={tokens.text.dim} />
          </Pressable>
        )}
        <View style={styles.cardsList}>
          {healthInvites.map((tmpl) => (
            <HealthMissionCard
              key={`health-${tmpl.id}`}
              template={tmpl}
              hint={hintFor(tmpl)}
              onPress={() => handleInvite(tmpl)}
              busy={busyId === tmpl.id}
            />
          ))}
        </View>
      </View>
    ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <Ionicons name="close" size={16} color={tokens.text.mid} />
        </Pressable>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{t('quests.board.title')}</Text>
          <Text style={styles.headerSubtitle}>{t('quests.board.subtitleDays')}</Text>
        </View>
        <View style={styles.activeChip}>
          <Text style={styles.activeChipText}>
            {t('quests.board.activeChip', { count: totalActiveCount })}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: bottomClearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={tokens.brand.violet2}
          />
        }
      >
        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={tokens.brand.violet2} />
          </View>
        ) : (
          <>
            {/* presence:DedicationCard — o cartão Dedicação (chat `presenca`, PR #639)
                entra aqui, no topo, acima de "Em andamento". Na integração, troque
                este comentário por `<DedicationCard compact />` e importe
                `{ DedicationCard }` de '@/components/presence/DedicationCard'.
                Ele mesmo devolve null fora do Perceva Dev ou sem acesso. */}

            {/* ── Active section ────────────────────────────────────── */}
            {activeSorted.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionHeading}>
                  {t('quests.board.activeSection')}
                </Text>
                <View style={styles.cardsList}>
                  {activeSorted.map((q) =>
                    isDayQuest(q) ? (
                      <DayQuestCard
                        key={`active-${q.quest.id}`}
                        data={q}
                        template={
                          q.quest.template_id
                            ? (dayTemplateById.get(q.quest.template_id) ?? null)
                            : null
                        }
                        practice={practiceOf(q)}
                        today={today}
                        onLongPress={() => handleActiveLongPress(q)}
                        onClaim={() => handleClaim(q.quest.id)}
                        isClaiming={busyId === q.quest.id}
                      />
                    ) : (
                      <QuestCard
                        key={`active-${q.quest.id}`}
                        variant="active"
                        data={q}
                        onLongPress={() => handleActiveLongPress(q)}
                        onClaim={() => handleClaim(q.quest.id)}
                        isClaiming={busyId === q.quest.id}
                      />
                    ),
                  )}
                </View>
              </View>
            ) : healthInvites.length === 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionHeading}>
                  {t('quests.board.activeSection')}
                </Text>
                <View style={styles.emptyActive}>
                  <Ionicons name="flag-outline" size={28} color={tokens.text.dim} />
                  <Text style={styles.emptyText}>{t('quests.empty')}</Text>
                </View>
              </View>
            ) : null}

            {/* ── Health invitations ────────────────────────────────── */}
            {healthSection}

            {/* ── Inactive section ──────────────────────────────────── */}
            {inactiveSections.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionDivider} />
                <Text style={styles.sectionHeading}>
                  {t('quests.board.inactiveSection')}
                </Text>
                {inactiveSections.map(({ cat, templates: catTemplates }) => {
                  const meta = getQuestCategoryMeta(cat);
                  return (
                    <View key={cat} style={styles.categoryGroup}>
                      <CategoryHeader
                        label={meta.label}
                        color={meta.color}
                        count={catTemplates.length}
                      />
                      <View style={styles.cardsList}>
                        {catTemplates.map((tmpl) => (
                          <QuestCard
                            key={`tmpl-${tmpl.id}`}
                            variant="inactive"
                            template={tmpl}
                            onStart={() => handleStart(tmpl.id)}
                            onLongPress={() => handleInactiveLongPress(tmpl.id)}
                            isStarting={busyId === tmpl.id}
                          />
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}

        {/* Create custom quest CTA. */}
        {!isLoading && (
          <Pressable
            onPress={handleCreateCustom}
            style={({ pressed }) => [
              styles.createBtn,
              pressed && { opacity: 0.7 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('quests.board.createCta')}
          >
            <View style={styles.createIcon}>
              <Ionicons name="add" size={14} color={tokens.brand.violet} />
            </View>
            <Text style={styles.createText}>{t('quests.board.createCta')}</Text>
            <LimitCounterBadge limit={questLimit} />
          </Pressable>
        )}
      </ScrollView>

      <DayPracticeSheet
        template={pickingFor}
        choices={pickingFor ? begin.pick(pickingFor).all : []}
        create={pickingFor ? createFor(pickingFor) : null}
        onPick={handlePickPractice}
        onCreate={handlePickCreate}
        onClose={() => setPickingFor(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    borderBottomWidth: 1,
    borderBottomColor: tokens.border.base,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    color: tokens.text.hi,
  },
  headerSubtitle: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 9,
    color: tokens.text.faint,
    marginTop: 1,
  },
  activeChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(123,92,255,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(123,92,255,0.3)',
  },
  activeChipText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    color: tokens.brand.violet2,
  },
  scroll: {
    paddingHorizontal: tokens.space[2],
    paddingTop: tokens.space[2],
  },
  loading: {
    paddingVertical: tokens.space[10],
    alignItems: 'center',
  },
  emptyActive: {
    paddingVertical: tokens.space[6],
    alignItems: 'center',
    gap: tokens.space[2],
  },
  emptyText: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    color: tokens.text.dim,
    textAlign: 'center',
    paddingHorizontal: tokens.space[5],
  },
  section: {
    marginBottom: tokens.space[6],
  },
  /**
   * Tiny divider between the two sections so the visual break reads
   * even when active+inactive sit close together (small phones / few
   * cards). Matches the existing border tokens.
   */
  sectionDivider: {
    height: 1,
    backgroundColor: tokens.border.base,
    marginHorizontal: tokens.space[2],
    marginBottom: tokens.space[4],
  },
  sectionHeading: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    color: tokens.text.hi,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    paddingHorizontal: tokens.space[2],
    marginBottom: tokens.space[3],
  },
  sectionSub: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 11,
    color: tokens.text.dim,
    paddingHorizontal: tokens.space[2],
    marginTop: -tokens.space[2],
    marginBottom: tokens.space[3],
  },
  autoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    padding: tokens.space[3],
    marginBottom: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(164, 140, 255, 0.45)',
    backgroundColor: 'rgba(123, 92, 255, 0.10)',
  },
  autoRowText: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  categoryGroup: {
    marginBottom: tokens.space[1],
  },
  cardsList: {
    gap: 5,
  },
  createBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: tokens.space[3],
    paddingVertical: tokens.space[3] + 1,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: tokens.border.strong,
    borderRadius: tokens.radius.md,
  },
  createIcon: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: 'rgba(123, 92, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    color: tokens.text.dim,
  },
});
