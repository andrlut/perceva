import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { GuideStep } from '@/components/guide/GuideStep';
import { ScreenInfoButton } from '@/components/guide/ScreenInfoButton';
import { InfoSheet } from '@/components/InfoSheet';
import { LetterSeal } from '@/components/letter/LetterSeal';
import { useLetterPublic } from '@/components/letter/useLetterPublic';
import { ScreenBackground } from '@/components/ScreenBackground';
import { track } from '@/lib/analytics';
import { useActiveTasks, useStartTaskFromTemplate, useTaskTemplates } from '@/lib/api/tasks';
import {
  YEAR_WISH_LEN,
  YEAR_WISHES_MAX,
  draftProblem,
  draftWishes,
  useDeleteYearLetter,
  useSaveYearLetter,
  useYearLetter,
  type YearWish,
  type YearWishDraft,
} from '@/lib/api/yearLetter';
import type { DimensionId, TaskTemplateWithSubs } from '@/lib/db/types';
import { screenGuidePrompt } from '@/lib/guide';
import { useT } from '@/lib/i18n';
import { useMetaLookup } from '@/lib/i18n/meta';
import { LETTER_YEAR, letterWritable, stepOptions, suggestedStep } from '@/lib/letter';
import { describeRecurrence } from '@/lib/recurrence';
import { useLoadedSettings, useSettingsStore } from '@/lib/settings';
import { imageShareAvailable } from '@/lib/shareImage';
import { useDictation } from '@/lib/speech';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { confirmAction, showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';
import { DIMENSION_META, DIMENSION_ORDER } from '@/theme/dimensions';

/**
 * Carta pra 2027 — the year-end campaign's one screen (rules and calendar in
 * lib/letter.ts). Three steps, the dots in the header count them:
 *
 *   1 · wishes   up to three wishes, one per area, typed or dictated (the
 *                phone's own recognizer: free, and the audio never comes to
 *                Perceva — the phone's voice service may still send it to
 *                its own servers, which is what the guide says)
 *   2 · steps    each wish gets its first step: a catalog practice, adopted
 *                for real when the letter is kept (or "not now")
 *   3 · sealed   the seal, the dates the app comes back, the witness and the
 *                card — and, for the person only, the letter itself
 *
 * Someone who already kept a letter lands on step 3. Keeping always inserts
 * a new version (the table has no update), so rewriting loses nothing.
 *
 * One control kind per step: text + area chips on 1, radio rows on 2, plain
 * buttons on 3.
 */

type Mode = 'wishes' | 'steps' | 'sealed';

const HELP = 'letter.help';

/** The screen's guide: ONE ordered list feeds the sheet AND the AI prompt
 *  (docs/informativo-de-tela.md). Every option of the screen is here.
 *  `card` and `cardImage` are the same card, one per binary: the second
 *  where the card screen can share it as an image (lib/shareImage). */
const LETTER_GUIDE_ITEMS = [
  'wishes',
  'areas',
  'mic',
  'step',
  'seal',
  'returns',
  'witness',
  'card',
  'cardImage',
  'read',
  'rewrite',
  'delete',
] as const;
type GuideKey = (typeof LETTER_GUIDE_ITEMS)[number];

const GUIDE_ICONS: Record<GuideKey, keyof typeof Ionicons.glyphMap> = {
  wishes: 'create-outline',
  areas: 'apps-outline',
  mic: 'mic-outline',
  step: 'footsteps-outline',
  seal: 'lock-closed-outline',
  returns: 'notifications-outline',
  witness: 'person-add-outline',
  card: 'image-outline',
  cardImage: 'image-outline',
  read: 'eye-outline',
  rewrite: 'refresh-outline',
  delete: 'trash-outline',
};

/** Practices of an area shown before "Ver todas". */
const STEPS_PREVIEW = 3;

const EMPTY: YearWishDraft[] = Array.from({ length: YEAR_WISHES_MAX }, () => ({
  text: '',
  dim: null,
}));

/** The returns the sealed screen names, as chips. */
const RETURN_CHIPS = ['feb', 'jul', 'dec'] as const;

export default function LetterScreen() {
  const router = useRouter();
  const { t, locale } = useT();
  const meta = useMetaLookup();
  const params = useLocalSearchParams<{ source?: string }>();
  const keyboardHeight = useKeyboardHeight();

  const letter = useYearLetter(LETTER_YEAR);
  const templates = useTaskTemplates();
  const tasks = useActiveTasks();
  const save = useSaveYearLetter();
  const remove = useDeleteYearLetter();
  const adopt = useStartTaskFromTemplate();
  const shared = useLetterPublic(letter.data);
  const writable = letterWritable();

  const settings = useLoadedSettings();
  const setSetting = useSettingsStore((s) => s.set);

  // null until the letter query answers: which step to open on depends on it.
  const [mode, setMode] = useState<Mode | null>(null);
  const [draft, setDraft] = useState<YearWishDraft[]>(EMPTY);
  // The step chosen per wish, keyed by the wish's AREA (one wish per area,
  // so the choice follows the wish when rows are edited or reordered): a
  // template id, or null for "not now". Missing = the suggestion stands.
  const [picks, setPicks] = useState<Partial<Record<DimensionId, string | null>>>({});
  const [expanded, setExpanded] = useState<Partial<Record<DimensionId, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // Practices adopted by a save that then failed: a retry reuses them.
  const adoptedNow = useRef<Record<string, string>>({});

  useEffect(() => {
    track('letter_opened', { year: LETTER_YEAR, source: params.source ?? 'direct' });
    // Once per mount: the source is where the person came from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Open on the right step once the letter is known.
  useEffect(() => {
    if (mode != null || letter.data === undefined) return;
    setMode(letter.data ? 'sealed' : 'wishes');
  }, [mode, letter.data]);

  // ── Step 1: the wishes ──────────────────────────────────────────────────
  const setWish = (i: number, patch: Partial<YearWishDraft>) =>
    setDraft((d) => d.map((w, j) => (j === i ? { ...w, ...patch } : w)));

  const micIndex = useRef<number | null>(null);
  const [micOn, setMicOn] = useState<number | null>(null);
  const dictation = useDictation({
    lang: locale === 'en' ? 'en-US' : 'pt-BR',
    onText: (next) => {
      const i = micIndex.current;
      if (i != null) setWish(i, { text: next.slice(0, YEAR_WISH_LEN) });
    },
  });
  const listening = dictation.listening ? micOn : null;

  const toggleMic = (i: number) => {
    Haptics.selectionAsync().catch(() => {});
    if (dictation.listening) {
      dictation.stop();
      return;
    }
    micIndex.current = i;
    setMicOn(i);
    void dictation.start(draft[i]?.text ?? '');
  };

  const problem = draftProblem(draft);
  const wishes = useMemo(() => draftWishes(draft), [draft]);

  const goSteps = () => {
    setTried(true);
    if (problem) return;
    if (dictation.listening) dictation.stop();
    setMode('steps');
  };

  // ── Step 2: the first step of each wish ─────────────────────────────────
  const adoptedIds = useMemo(
    () => new Set((tasks.data ?? []).map((x) => x.template_id).filter((x): x is string => !!x)),
    [tasks.data],
  );

  /** Per kept wish: its area's practices and the one that is chosen. */
  const steps = useMemo(
    () =>
      wishes.map((w) => {
        const options = w.dim ? stepOptions(templates.data ?? [], w.dim) : [];
        const pick = w.dim ? picks[w.dim] : undefined;
        const chosen =
          pick === null
            ? null
            : pick !== undefined && options.some((o) => o.id === pick)
              ? pick
              : suggestedStep(options, adoptedIds);
        return { options, chosen };
      }),
    [wishes, templates.data, picks, adoptedIds],
  );

  // The practices the person already has must be known before adopting, or a
  // step they already practice would be cloned a second time.
  const stepsReady = !templates.isLoading && !tasks.isLoading;

  const keep = async () => {
    if (busy || !stepsReady) return;
    setBusy(true);
    setSaveError(false);
    const rewrite = letter.data != null;
    try {
      const out: YearWish[] = [];
      for (let i = 0; i < wishes.length; i++) {
        const w = wishes[i]!;
        const templateId = steps[i]?.chosen ?? null;
        let taskId: string | null = null;
        if (templateId) {
          taskId =
            tasks.data?.find((x) => x.template_id === templateId)?.id ??
            adoptedNow.current[templateId] ??
            null;
          if (!taskId) {
            taskId = await adopt.mutateAsync(templateId);
            adoptedNow.current[templateId] = taskId;
          }
        }
        out.push({ text: w.text, dim: w.dim as DimensionId, templateId, taskId });
      }
      await save.mutateAsync({ year: LETTER_YEAR, wishes: out });
      track('letter_sealed', {
        year: LETTER_YEAR,
        wishes: out.length,
        steps: out.filter((w) => w.templateId).length,
        rewrite,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRevealed(false);
      setMode('sealed');
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  };

  // ── Step 3: sealed ──────────────────────────────────────────────────────
  const callWitness = async () => {
    if (!shared?.ready) return;
    Haptics.selectionAsync().catch(() => {});
    try {
      const result = await Share.share({ message: shared.message });
      if (result.action !== Share.dismissedAction) {
        track('letter_shared', { year: LETTER_YEAR, step: shared.step != null });
      }
    } catch {
      // the share sheet could not open: nothing to undo
    }
  };

  const openCard = () => {
    Haptics.selectionAsync().catch(() => {});
    router.push('/carta-cartao');
  };

  const rewrite = () => {
    const current = letter.data;
    if (!current) return;
    const next: YearWishDraft[] = current.wishes.map((w) => ({ text: w.text, dim: w.dim }));
    while (next.length < YEAR_WISHES_MAX) next.push({ text: '', dim: null });
    setDraft(next);
    setPicks(Object.fromEntries(current.wishes.map((w) => [w.dim, w.templateId])));
    setExpanded({});
    setTried(false);
    setSaveError(false);
    setMode('wishes');
  };

  const erase = async () => {
    const ok = await confirmAction(t('letter.erase.title'), t('letter.erase.body'), {
      okText: t('letter.erase.ok'),
      cancelText: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(LETTER_YEAR, {
      onSuccess: () => {
        track('letter_deleted', { year: LETTER_YEAR });
        leave();
      },
      onError: () => showInfo(t('letter.erase.title'), t('letter.erase.fail')),
    });
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  // The header's back: a step back inside the writer, out otherwise. Backing
  // out of a rewrite returns to the kept letter, never out of the screen.
  const goBack = () => {
    if (busy) return;
    if (dictation.listening) dictation.stop();
    if (mode === 'steps') setMode('wishes');
    else if (mode === 'wishes' && letter.data) setMode('sealed');
    else leave();
  };

  // Android's back button follows the header's: inside the writer it steps
  // back instead of dropping the whole letter.
  const stepsBack = mode === 'steps' || (mode === 'wishes' && letter.data != null);
  useFocusEffect(
    useCallback(() => {
      if (!stepsBack) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (busy) return true;
        setMode((m) => (m === 'steps' ? 'wishes' : 'sealed'));
        return true;
      });
      return () => sub.remove();
    }, [stepsBack, busy]),
  );

  // The guide lists what THIS person has on screen.
  const guideKeys = useMemo(
    () =>
      LETTER_GUIDE_ITEMS.filter(
        (k) =>
          (k !== 'mic' || dictation.available) &&
          (k !== 'rewrite' || writable) &&
          (k !== 'card' || !imageShareAvailable) &&
          (k !== 'cardImage' || imageShareAvailable),
      ),
    [dictation.available, writable],
  );
  const guidePrompt = useMemo(() => screenGuidePrompt(t, HELP, guideKeys), [t, guideKeys]);

  const stepNumber = mode === 'steps' ? 2 : mode === 'sealed' ? 3 : 1;
  const closedNoLetter = mode === 'wishes' && !writable && !letter.data;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        <View style={styles.header}>
          <Pressable
            onPress={goBack}
            hitSlop={10}
            style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <Ionicons name="chevron-back" size={24} color={tokens.text.hi} />
            <Text style={styles.title} numberOfLines={1}>
              {t('letter.title')}
            </Text>
          </Pressable>
          {mode != null && !closedNoLetter ? (
            <View
              style={styles.dots}
              accessible
              accessibilityLabel={t('letter.stepA11y', { n: stepNumber, total: 3 })}
            >
              {[1, 2, 3].map((n) => (
                <View key={n} style={[styles.dot, n <= stepNumber && styles.dotOn]} />
              ))}
            </View>
          ) : null}
          <ScreenInfoButton onPress={() => setHelpOpen(true)} a11yLabel={t(`${HELP}.a11y`)} />
        </View>

        <View style={[styles.flex, { paddingBottom: keyboardHeight }]}>
          {mode == null ? (
            letter.isError ? (
              <View style={styles.center}>
                <Ionicons name="cloud-offline-outline" size={28} color={tokens.text.mid} />
                <Text style={styles.centerText}>{t('letter.loadError')}</Text>
                <Pressable onPress={() => letter.refetch()} style={styles.linkBtn} accessibilityRole="button">
                  <Text style={styles.linkText}>{t('letter.retry')}</Text>
                </Pressable>
              </View>
            ) : (
              <ActivityIndicator color={tokens.semantic.coin} style={styles.loading} />
            )
          ) : closedNoLetter ? (
            <View style={styles.center}>
              <LetterSeal size={88} />
              <Text style={styles.centerTitle}>{t('letter.closed.title')}</Text>
              <Text style={styles.centerText}>{t('letter.closed.body')}</Text>
            </View>
          ) : mode === 'wishes' ? (
            <>
              <ScrollView
                style={styles.flex}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.intro}>
                  <Text style={styles.question}>{t('letter.wishes.question')}</Text>
                  <Text style={styles.hint}>{t('letter.wishes.hint')}</Text>
                </View>

                {draft.map((w, i) => {
                  const filled = w.text.trim().length > 0;
                  const missingArea = tried && filled && w.dim == null;
                  const takenByOthers = new Set(
                    draft.filter((_, j) => j !== i).map((x) => x.dim).filter(Boolean),
                  );
                  const hearing = listening === i;
                  return (
                    <View key={i} style={[styles.card, hearing && styles.cardHearing]}>
                      <View style={styles.wishRow}>
                        <Text style={styles.wishNum}>{i + 1}</Text>
                        <TextInput
                          value={w.text}
                          onChangeText={(text) => setWish(i, { text })}
                          placeholder={t(`letter.wishes.placeholder${i + 1}`)}
                          placeholderTextColor={tokens.text.dim}
                          maxLength={YEAR_WISH_LEN}
                          multiline
                          style={styles.wishInput}
                          accessibilityLabel={t('letter.wishes.inputA11y', { n: i + 1 })}
                        />
                        {dictation.available ? (
                          <Pressable
                            onPress={() => toggleMic(i)}
                            disabled={dictation.listening && !hearing}
                            hitSlop={6}
                            style={({ pressed }) => [
                              styles.mic,
                              hearing && styles.micOn,
                              dictation.listening && !hearing && { opacity: 0.35 },
                              pressed && { opacity: 0.7 },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: hearing }}
                            accessibilityLabel={t(
                              hearing ? 'letter.mic.stopA11y' : 'letter.mic.startA11y',
                              { n: i + 1 },
                            )}
                          >
                            <Ionicons
                              name={hearing ? 'stop' : 'mic'}
                              size={18}
                              color={hearing ? tokens.text.hi : tokens.brand.violet2}
                            />
                          </Pressable>
                        ) : null}
                      </View>
                      {hearing ? <Text style={styles.hearing}>{t('letter.mic.listening')}</Text> : null}
                      <View style={styles.dimRow}>
                        {DIMENSION_ORDER.map((dim) => {
                          const active = w.dim === dim;
                          const taken = takenByOthers.has(dim);
                          return (
                            <Pressable
                              key={dim}
                              onPress={() => setWish(i, { dim: active ? null : dim })}
                              disabled={taken}
                              style={[
                                styles.dimPick,
                                active && {
                                  backgroundColor: DIMENSION_META[dim].bg,
                                  borderColor: DIMENSION_META[dim].color,
                                },
                                taken && styles.dimTaken,
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active, disabled: taken }}
                            >
                              <View style={[styles.dimDot, { backgroundColor: DIMENSION_META[dim].color }]} />
                              <Text style={[styles.dimPickText, active && styles.dimPickTextOn]}>
                                {meta.dim(dim).label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      {missingArea ? <Text style={styles.error}>{t('letter.wishes.needArea')}</Text> : null}
                    </View>
                  );
                })}

                {dictation.error ? (
                  <Text style={styles.error}>{t(`letter.mic.${dictation.error}`)}</Text>
                ) : null}
                {tried && problem === 'needFirst' ? (
                  <Text style={styles.error}>{t('letter.wishes.needFirst')}</Text>
                ) : null}

                <View style={styles.privacy}>
                  <Ionicons name="lock-closed" size={14} color={tokens.text.mid} />
                  <Text style={styles.privacyText}>{t('letter.wishes.privacy')}</Text>
                </View>
              </ScrollView>

              <View style={styles.bottomBar}>
                <PrimaryButton
                  label={t('letter.wishes.cta')}
                  onPress={goSteps}
                  dimmed={problem != null}
                />
              </View>
            </>
          ) : mode === 'steps' ? (
            <>
              <ScrollView
                style={styles.flex}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.intro}>
                  <Text style={styles.question}>{t('letter.steps.question')}</Text>
                  <Text style={styles.hint}>{t('letter.steps.hint')}</Text>
                </View>

                {!stepsReady ? (
                  <ActivityIndicator color={tokens.semantic.coin} style={styles.loading} />
                ) : (
                  wishes.map((w, i) => {
                    const dim = w.dim as DimensionId;
                    const { options, chosen } = steps[i] ?? { options: [], chosen: null };
                    const chosenAt = options.findIndex((o) => o.id === chosen);
                    const all = expanded[dim] || chosenAt >= STEPS_PREVIEW;
                    const visible = all ? options : options.slice(0, STEPS_PREVIEW);
                    return (
                      <View key={i} style={styles.card}>
                        <View style={styles.stepHead}>
                          <View style={[styles.dimDot, { backgroundColor: DIMENSION_META[dim].color }]} />
                          <Text style={styles.stepWish} numberOfLines={2}>
                            {w.text}
                          </Text>
                        </View>
                        <View accessibilityRole="radiogroup" style={styles.options}>
                          {visible.map((tpl) => (
                            <StepOption
                              key={tpl.id}
                              template={tpl}
                              selected={chosen === tpl.id}
                              note={
                                adoptedIds.has(tpl.id)
                                  ? t('letter.steps.already')
                                  : describeRecurrence(tpl.recurrence, tpl.target_count, t)
                              }
                              onPress={() => setPicks((p) => ({ ...p, [dim]: tpl.id }))}
                            />
                          ))}
                          {visible.length < options.length ? (
                            <Pressable
                              onPress={() => setExpanded((e) => ({ ...e, [dim]: true }))}
                              style={styles.linkBtn}
                              accessibilityRole="button"
                            >
                              <Text style={styles.linkText}>
                                {t('letter.steps.showAll', { count: options.length })}
                              </Text>
                            </Pressable>
                          ) : null}
                          <StepOption
                            selected={chosen == null}
                            label={t('letter.steps.none')}
                            onPress={() => setPicks((p) => ({ ...p, [dim]: null }))}
                          />
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>

              <View style={styles.bottomBar}>
                {saveError ? <Text style={[styles.error, styles.errorBar]}>{t('letter.steps.saveError')}</Text> : null}
                <PrimaryButton
                  label={t('letter.steps.cta')}
                  onPress={keep}
                  busy={busy}
                  dimmed={!stepsReady}
                />
              </View>
            </>
          ) : (
            <ScrollView
              style={styles.flex}
              contentContainerStyle={[styles.content, styles.sealedContent]}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.sealBlock}>
                <LetterSeal size={112} />
                <Text style={styles.sealTitle}>{t('letter.sealed.title')}</Text>
                <Text style={styles.sealSub}>{t('letter.sealed.sub')}</Text>
                <View style={styles.chips}>
                  {RETURN_CHIPS.map((id, i) => (
                    <View key={id} style={[styles.chip, i < 2 && styles.chipViolet]}>
                      <Text style={styles.chipText}>{t(`letter.sealed.returns.${id}`)}</Text>
                    </View>
                  ))}
                </View>
                {!settings.notificationsEnabled ? (
                  <Pressable
                    onPress={() => void setSetting('notificationsEnabled', true)}
                    style={({ pressed }) => [styles.notify, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                  >
                    <Ionicons name="notifications-outline" size={15} color={tokens.brand.violet2} />
                    <Text style={styles.linkText}>{t('letter.sealed.notify')}</Text>
                  </Pressable>
                ) : null}
              </View>

              <PrimaryButton
                label={t('letter.sealed.witness')}
                icon="person-add-outline"
                onPress={callWitness}
                dimmed={!shared?.ready}
              />
              <Pressable
                onPress={openCard}
                style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
              >
                <Ionicons name="image-outline" size={18} color={tokens.text.hi} />
                <Text style={styles.secondaryText}>{t('letter.sealed.card')}</Text>
              </Pressable>

              <View style={styles.card}>
                <Pressable
                  onPress={() => setRevealed((r) => !r)}
                  style={({ pressed }) => [styles.readRow, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: revealed }}
                >
                  <Ionicons
                    name={revealed ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={tokens.text.hi}
                  />
                  <Text style={styles.readText}>
                    {t(revealed ? 'letter.sealed.hide' : 'letter.sealed.read')}
                  </Text>
                  <Ionicons
                    name={revealed ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={tokens.text.dim}
                  />
                </Pressable>
                {revealed
                  ? (letter.data?.wishes ?? []).map((w, i) => {
                      const tpl = w.templateId
                        ? templates.data?.find((x) => x.id === w.templateId)
                        : undefined;
                      return (
                        <View key={i} style={styles.wishRead}>
                          <View style={styles.wishReadHead}>
                            <View style={[styles.dimDot, { backgroundColor: DIMENSION_META[w.dim].color }]} />
                            <Text style={styles.wishReadArea}>{meta.dim(w.dim).label}</Text>
                          </View>
                          <Text style={styles.wishReadText}>{w.text}</Text>
                          {tpl ? (
                            <Text style={styles.wishReadStep}>
                              {t('letter.sealed.stepLine', {
                                step: tpl.title,
                                cadence: describeRecurrence(tpl.recurrence, tpl.target_count, t),
                              })}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })
                  : null}
              </View>

              <View style={styles.footLinks}>
                {writable ? (
                  <Pressable onPress={rewrite} style={styles.linkBtn} accessibilityRole="button">
                    <Text style={styles.linkText}>{t('letter.sealed.rewrite')}</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={erase}
                  disabled={remove.isPending}
                  style={styles.linkBtn}
                  accessibilityRole="button"
                >
                  <Text style={[styles.linkText, styles.linkDanger]}>{t('letter.sealed.erase')}</Text>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </ScreenBackground>

      <InfoSheet
        visible={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t(`${HELP}.title`)}
        aiPrompt={guidePrompt}
      >
        {guideKeys.map((k) => (
          <GuideStep
            key={k}
            icon={GUIDE_ICONS[k]}
            title={t(`${HELP}.items.${k}.title`)}
            body={t(`${HELP}.items.${k}.body`)}
          />
        ))}
      </InfoSheet>
    </SafeAreaView>
  );
}

/** The gold primary action of each step. `dimmed` reads as "not yet" but
 *  stays tappable, so the tap can say what is missing. */
function PrimaryButton({
  label,
  icon,
  onPress,
  busy = false,
  dimmed = false,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  busy?: boolean;
  dimmed?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.primaryBtn, dimmed && styles.primaryDim, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityState={{ disabled: dimmed, busy }}
    >
      {busy ? (
        <ActivityIndicator color={tokens.semantic.coinInk} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={tokens.semantic.coinInk} /> : null}
          <Text style={styles.primaryText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

/** One radio row of step 2: a catalog practice, or the "not now" row. */
function StepOption({
  template,
  label,
  note,
  selected,
  onPress,
}: {
  template?: TaskTemplateWithSubs;
  label?: string;
  note?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.optionOn, pressed && { opacity: 0.8 }]}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
    >
      <AppIcon
        name={template ? template.icon || 'checkmark-circle-outline' : 'remove-circle-outline'}
        size={18}
        color={tokens.text.hi}
      />
      <View style={styles.optionCol}>
        <Text style={styles.optionText} numberOfLines={2}>
          {template ? template.title : label}
        </Text>
        {note ? (
          <Text style={styles.optionNote} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
      </View>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={18}
        color={selected ? tokens.semantic.coin : tokens.text.dim}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  flex: { flex: 1 },
  // Same corner as Sua IA: chevron + the screen's name on the left (one
  // target), the (i) on the right; the step dots sit between them.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingLeft: tokens.space[2],
    paddingRight: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[1],
  },
  back: { flex: 1, height: 40, flexDirection: 'row', alignItems: 'center', gap: 2 },
  title: { flexShrink: 1, fontFamily: 'Manrope_800ExtraBold', fontSize: 17, color: tokens.text.hi },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 18, height: 4, borderRadius: 2, backgroundColor: tokens.border.strong },
  dotOn: { backgroundColor: tokens.semantic.coin },
  loading: { marginTop: tokens.space[8] },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[3],
    paddingHorizontal: tokens.space[6],
  },
  centerTitle: { ...tokens.type.h2, color: tokens.text.hi, textAlign: 'center' },
  centerText: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  content: { padding: tokens.space[4], gap: tokens.space[3], paddingBottom: tokens.space[6] },
  intro: { gap: tokens.space[1], paddingHorizontal: tokens.space[1] },
  question: { fontFamily: 'Manrope_800ExtraBold', fontSize: 22, lineHeight: 28, color: tokens.text.hi },
  hint: { fontFamily: 'Manrope_500Medium', fontSize: 13.5, lineHeight: 19, color: tokens.text.mid },
  card: {
    gap: tokens.space[2],
    padding: tokens.space[3],
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  cardHearing: { borderColor: tokens.brand.violet2 },
  wishRow: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space[2] },
  wishNum: {
    width: 24,
    height: 24,
    marginTop: 10,
    borderRadius: 12,
    textAlign: 'center',
    lineHeight: 24,
    overflow: 'hidden',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    color: tokens.semantic.coinInk,
    backgroundColor: tokens.semantic.coin,
  },
  wishInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.surface2,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 15,
    lineHeight: 20,
    color: tokens.text.hi,
    textAlignVertical: 'top',
  },
  mic: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  micOn: { backgroundColor: tokens.brand.violet, borderColor: tokens.brand.violet2 },
  hearing: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12.5,
    color: tokens.brand.violet2,
    paddingLeft: 32,
  },
  dimRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 32 },
  dimPick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  dimTaken: { opacity: 0.3 },
  dimPickText: { fontFamily: 'Manrope_700Bold', fontSize: 12, color: tokens.text.mid },
  dimPickTextOn: { color: tokens.text.hi },
  dimDot: { width: 8, height: 8, borderRadius: 4 },
  privacy: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: tokens.space[1],
  },
  privacyText: {
    flex: 1,
    fontFamily: 'Manrope_500Medium',
    fontSize: 12.5,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  error: { fontFamily: 'Manrope_700Bold', fontSize: 12.5, color: tokens.semantic.danger, paddingLeft: 32 },
  errorBar: { paddingLeft: 0, textAlign: 'center' },
  bottomBar: {
    gap: tokens.space[2],
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[3],
    borderTopWidth: 1,
    borderTopColor: tokens.border.divider,
  },
  primaryBtn: {
    height: 50,
    borderRadius: tokens.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: tokens.semantic.coin,
  },
  primaryDim: { opacity: 0.45 },
  primaryText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.semantic.coinInk },
  secondaryBtn: {
    height: 50,
    borderRadius: tokens.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.surface,
  },
  secondaryText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.text.hi },
  // Step 2
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepWish: { flex: 1, fontFamily: 'Manrope_700Bold', fontSize: 13.5, lineHeight: 18, color: tokens.text.mid },
  options: { gap: tokens.space[2] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionOn: { borderColor: tokens.semantic.coinRim },
  optionCol: { flex: 1, minWidth: 0 },
  optionText: { fontFamily: 'Manrope_700Bold', fontSize: 14, lineHeight: 19, color: tokens.text.hi },
  optionNote: { fontFamily: 'Manrope_500Medium', fontSize: 12, lineHeight: 16, color: tokens.text.mid },
  linkBtn: { paddingVertical: 8, alignSelf: 'flex-start' },
  linkText: { fontFamily: 'Manrope_700Bold', fontSize: 13.5, color: tokens.brand.violet2 },
  linkDanger: { color: tokens.semantic.danger },
  // Step 3
  sealedContent: { paddingTop: tokens.space[5] },
  sealBlock: { alignItems: 'center', gap: tokens.space[2], paddingBottom: tokens.space[3] },
  sealTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 22,
    lineHeight: 28,
    color: tokens.text.hi,
    textAlign: 'center',
    marginTop: tokens.space[3],
  },
  sealSub: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13.5,
    lineHeight: 19,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 2 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    backgroundColor: 'rgba(255, 200, 61, 0.12)',
  },
  chipViolet: {
    borderColor: 'rgba(155, 130, 255, 0.45)',
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
  },
  chipText: { fontFamily: 'Manrope_800ExtraBold', fontSize: 12.5, color: tokens.text.hi },
  notify: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[3], minHeight: 40 },
  readText: { flex: 1, fontFamily: 'Manrope_800ExtraBold', fontSize: 14.5, color: tokens.text.hi },
  wishRead: {
    gap: 4,
    paddingTop: tokens.space[3],
    borderTopWidth: 1,
    borderTopColor: tokens.border.divider,
  },
  wishReadHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wishReadArea: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: tokens.text.mid,
  },
  wishReadText: { fontFamily: 'Manrope_700Bold', fontSize: 15, lineHeight: 21, color: tokens.text.hi },
  wishReadStep: { fontFamily: 'Manrope_500Medium', fontSize: 12.5, lineHeight: 18, color: tokens.text.mid },
  footLinks: { flexDirection: 'row', justifyContent: 'center', gap: tokens.space[6] },
});
