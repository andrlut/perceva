import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { CoinIcon } from '@/components/CoinIcon';
import { XPCoinFloat } from '@/components/XPCoinFloat';
import { track } from '@/lib/analytics';
import { dateKeyFromLocal } from '@/lib/api/history';
import { addDaysToKey, weekStartKey } from '@/lib/api/week';
import {
  useCompleteWeeklyChallenge,
  useSetWeeklyChallenge,
  useWeeklyChallenge,
  type PracticeChallenge,
  type SetWeeklyChallengeInput,
  type WeeklyChallenge,
} from '@/lib/api/weeklyChallenge';
import { useAuthUserId } from '@/lib/auth/user-id';
import type { TaskWithSubs } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useSetModule } from '@/lib/modules';
import { useLoadedSettings } from '@/lib/settings';
import { bcp47, formatDateKey, noonOfDateKey, weekdayShortByIndex } from '@/lib/time';
import { confirmAction } from '@/lib/util/confirm';
import { WEEKLY_CHALLENGE_FLAG, useWeeklyChallengeOn } from '@/lib/weeklyChallenge';
import { buildProposals, type ChallengeProposal } from '@/lib/weeklyChallenge/propose';
import { challengeTitle, proposalTitle } from '@/lib/weeklyChallenge/text';
import { tokens } from '@/theme';

/**
 * O desafio da semana no topo de Hoje. Só pra quem ligou (Módulos › Sempre
 * com você); desligado, ou com o interruptor do servidor fechado, não
 * desenha nada nem busca nada.
 *
 * Três estados, um cartão:
 *   proposta   a semana ainda não tem desafio: o app propõe, a pessoa aceita
 *              ou pede outro (também é o modo de TROCAR um já aceito)
 *   andamento  livre: "Feito" paga na hora; de prática: os dias da semana
 *              marcados e o botão que só acende quando os dias fecham
 *   cumprido   fica até a semana virar
 *
 * `enabled` false tira o cartão enquanto um tour é dono da tela. `tasks`
 * são as práticas ativas que Hoje já carregou (undefined enquanto carrega):
 * a proposta sai delas, sem buscar de novo.
 */
export function WeeklyChallengeCard({
  enabled = true,
  tasks,
}: {
  enabled?: boolean;
  tasks: readonly TaskWithSubs[] | undefined;
}) {
  const { t, locale } = useT();
  const on = useWeeklyChallengeOn();
  const active = enabled && on === true;
  const todayKey = dateKeyFromLocal(new Date());
  const state = useWeeklyChallenge(todayKey, active);
  const complete = useCompleteWeeklyChallenge();
  const setModule = useSetModule();

  const [swapping, setSwapping] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [float, setFloat] = useState<number | null>(null);
  const clearFloat = useCallback(() => setFloat(null), []);

  if (!active || !state.data?.enabled) return null;

  const { challenge, bonus_coins: bonus } = state.data;
  const done = challenge?.completed_at != null;
  // Sem desafio na semana, o valor é o que um aceito agora leva.
  const coins = challenge?.reward_coins ?? bonus;

  const claim = async (c: WeeklyChallenge) => {
    setNotice(null);
    try {
      const result = await complete.mutateAsync(c.id);
      if (result.status === 'completed') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setFloat(result.reward_coins);
        track('weekly_challenge_completed', { kind: c.kind, coins: result.reward_coins });
      } else if (result.status === 'not_met') {
        setNotice(t('weeklyChallenge.notMet', { done: result.done, target: result.target }));
      } else if (result.status === 'expired') {
        setNotice(t('weeklyChallenge.expired'));
      }
    } catch {
      setNotice(t('weeklyChallenge.errors.generic'));
    }
  };

  const turnOff = async () => {
    setMenuOpen(false);
    const ok = await confirmAction(
      t('weeklyChallenge.off.title'),
      t('weeklyChallenge.off.body'),
      { okText: t('weeklyChallenge.off.ok'), cancelText: t('common.cancel') },
    );
    if (!ok) return;
    track('weekly_challenge_off', { source: 'card' });
    setModule.mutate({ key: WEEKLY_CHALLENGE_FLAG, value: false });
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.eyebrow} numberOfLines={1}>
          {t('weeklyChallenge.eyebrow')}
        </Text>
        <View
          style={styles.coins}
          accessible
          accessibilityLabel={t('weeklyChallenge.coins', { count: coins })}
        >
          <CoinIcon size={13} />
          <Text style={styles.coinsText}>+{coins}</Text>
        </View>
        <Pressable
          onPress={() => setMenuOpen((v) => !v)}
          hitSlop={10}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('weeklyChallenge.menu.a11y')}
          accessibilityState={{ expanded: menuOpen }}
        >
          <Ionicons name="ellipsis-horizontal" size={16} color={tokens.text.mid} />
        </Pressable>
      </View>

      {menuOpen ? (
        <View style={styles.menu}>
          {challenge && !done && !swapping ? (
            <TextAction
              label={t('weeklyChallenge.menu.swap')}
              onPress={() => {
                setMenuOpen(false);
                setNotice(null);
                setSwapping(true);
              }}
            />
          ) : null}
          <TextAction label={t('weeklyChallenge.menu.off')} onPress={turnOff} />
        </View>
      ) : null}

      {!challenge || (swapping && !done) ? (
        <ProposalBody
          tasks={tasks}
          todayKey={todayKey}
          current={challenge}
          onAccepted={() => {
            setSwapping(false);
            setNotice(null);
          }}
          onCancel={challenge ? () => setSwapping(false) : undefined}
          onNotice={setNotice}
        />
      ) : done ? (
        <View style={styles.doneRow}>
          <Ionicons name="checkmark-circle" size={22} color={tokens.semantic.xp} />
          <View style={styles.col}>
            <Text style={styles.title}>{challengeTitle(t, challenge)}</Text>
            <Text style={styles.line}>{t('weeklyChallenge.done.line')}</Text>
          </View>
        </View>
      ) : (
        <View>
          <Text style={styles.title}>{challengeTitle(t, challenge)}</Text>
          {challenge.kind === 'practice' ? (
            <WeekDots challenge={challenge} todayKey={todayKey} />
          ) : (
            <Text style={styles.line}>
              {t('weeklyChallenge.until', {
                day: noonOfDateKey(challenge.week_end).toLocaleDateString(bcp47(locale), {
                  weekday: 'long',
                }),
              })}
            </Text>
          )}
          <View style={styles.actions}>
            <PrimaryButton
              label={
                challenge.kind === 'practice'
                  ? t('weeklyChallenge.claim', { coins: challenge.reward_coins })
                  : t('weeklyChallenge.doneAndClaim', { coins: challenge.reward_coins })
              }
              disabled={!challenge.met}
              busy={complete.isPending}
              onPress={() => claim(challenge)}
            />
          </View>
        </View>
      )}

      {notice ? (
        <Text style={styles.notice} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}

      {float != null ? <XPCoinFloat xp={0} coins={float} onDone={clearFloat} /> : null}
    </View>
  );
}

/** A proposta da semana (ou a troca de um desafio já aceito). */
function ProposalBody({
  tasks,
  todayKey,
  current,
  onAccepted,
  onCancel,
  onNotice,
}: {
  tasks: readonly TaskWithSubs[] | undefined;
  todayKey: string;
  /** O desafio aceito, quando é uma troca (a janela dele é a que vale). */
  current: WeeklyChallenge | null;
  onAccepted: () => void;
  onCancel?: () => void;
  onNotice: (text: string | null) => void;
}) {
  const { t, locale } = useT();
  const settings = useLoadedSettings();
  const userId = useAuthUserId();
  const setChallenge = useSetWeeklyChallenge();
  const [index, setIndex] = useState(0);

  // A semana sai do mesmo "hoje" que vai pro servidor: na virada da meia-noite
  // os dois não podem discordar.
  const weekStart =
    current?.week_start ?? weekStartKey(noonOfDateKey(todayKey), settings.weekStart);
  const weekEnd = current?.week_end ?? addDaysToKey(weekStart, 6);

  const proposals = useMemo(() => {
    if (!tasks) return [];
    const all = buildProposals({
      tasks,
      todayKey,
      weekEndKey: weekEnd,
      seed: `${userId ?? ''}:${weekStart}`,
    });
    // Numa troca, o que já está aceito não volta como proposta.
    if (!current) return all;
    return all.filter((p) =>
      p.kind === 'practice'
        ? !(current.kind === 'practice' && current.task_id === p.taskId)
        : current.template_id !== p.templateId,
    );
  }, [tasks, todayKey, weekEnd, weekStart, userId, current]);

  if (proposals.length === 0) {
    return <View style={styles.placeholder} />;
  }

  const proposal: ChallengeProposal = proposals[index % proposals.length];
  const title = proposalTitle(t, proposal);

  const another = () => {
    Haptics.selectionAsync().catch(() => {});
    onNotice(null);
    setIndex((i) => i + 1);
  };

  const accept = async () => {
    onNotice(null);
    const base = { weekStartKey: weekStart, todayKey };
    const input: SetWeeklyChallengeInput =
      proposal.kind === 'practice'
        ? { ...base, kind: 'practice', taskId: proposal.taskId, targetDays: proposal.targetDays }
        : {
            ...base,
            kind: 'free',
            title,
            templateId: proposal.templateId,
            subId: proposal.subId,
          };
    try {
      const result = await setChallenge.mutateAsync(input);
      if (result.status === 'week_overlap') {
        onNotice(t('weeklyChallenge.overlap', { date: formatDateKey(result.next_start, locale) }));
        return;
      }
      if (result.status === 'set') {
        Haptics.selectionAsync().catch(() => {});
        track('weekly_challenge_accepted', {
          kind: proposal.kind,
          swap: current != null,
          skipped: index,
        });
      }
      onAccepted();
    } catch {
      onNotice(t('weeklyChallenge.errors.generic'));
    }
  };

  return (
    <View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.line}>
        {proposal.kind === 'practice'
          ? t('weeklyChallenge.proposal.practiceLine')
          : t('weeklyChallenge.proposal.freeLine', {
              area: t(`subs.${proposal.subId}.label`),
            })}
      </Text>
      <View style={styles.actions}>
        <PrimaryButton
          label={t('weeklyChallenge.proposal.accept')}
          busy={setChallenge.isPending}
          onPress={accept}
        />
        <GhostButton
          label={t('weeklyChallenge.proposal.another')}
          disabled={setChallenge.isPending}
          onPress={another}
        />
        {onCancel ? (
          <GhostButton
            label={t('common.cancel')}
            disabled={setChallenge.isPending}
            onPress={onCancel}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Os dias que contam (do aceite ao fim da semana): feito, hoje, e o "2 de 4". */
function WeekDots({ challenge, todayKey }: { challenge: PracticeChallenge; todayKey: string }) {
  const { t, locale } = useT();
  const doneSet = new Set(challenge.done_days);
  const days: string[] = [];
  for (let key = challenge.counts_from; key <= challenge.week_end; key = addDaysToKey(key, 1)) {
    days.push(key);
  }
  const doneCount = Math.min(challenge.done_days.length, challenge.target_days);

  return (
    <View
      style={styles.dotsRow}
      accessible
      accessibilityLabel={t('weeklyChallenge.progressA11y', {
        done: challenge.done_days.length,
        target: challenge.target_days,
      })}
    >
      {days.map((key) => {
        const isDone = doneSet.has(key);
        const isToday = key === todayKey;
        return (
          <View key={key} style={styles.dotCol}>
            <View style={[styles.dot, isDone && styles.dotDone, isToday && !isDone && styles.dotToday]}>
              {isDone ? <Ionicons name="checkmark" size={12} color={tokens.bg.deep} /> : null}
            </View>
            <Text style={[styles.dotLabel, isToday && styles.dotLabelToday]}>
              {weekdayShortByIndex(noonOfDateKey(key).getDay(), locale).slice(0, 1)}
            </Text>
          </View>
        );
      })}
      <Text style={styles.count}>
        {t('weeklyChallenge.progress', { done: doneCount, target: challenge.target_days })}
      </Text>
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.primary,
        disabled && styles.primaryOff,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={tokens.semantic.coinInk} />
      ) : (
        <Text style={[styles.primaryText, disabled && styles.primaryTextOff]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function GhostButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={styles.ghostText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <Text style={styles.menuText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Mesma pegada dos outros cartões do topo de Hoje (LetterHomeCard).
  card: {
    marginHorizontal: tokens.space[4],
    marginTop: tokens.space[3],
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: tokens.semantic.coinRim,
    backgroundColor: tokens.bg.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  eyebrow: {
    ...tokens.type.eyebrow,
    flex: 1,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.semantic.coinLight,
  },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  coinsText: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_800ExtraBold',
    color: tokens.semantic.coin,
  },
  // 28px + hitSlop 10 = alvo de toque de 48px.
  more: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  menu: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: tokens.space[4],
    paddingTop: tokens.space[1],
  },
  menuItem: { paddingVertical: 6 },
  menuText: { ...tokens.type.caption, color: tokens.text.mid, textDecorationLine: 'underline' },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    lineHeight: 22,
    color: tokens.text.hi,
    marginTop: tokens.space[1],
  },
  line: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_500Medium',
    color: tokens.text.mid,
    marginTop: 2,
  },
  col: { flex: 1, minWidth: 0 },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    marginTop: tokens.space[1],
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.space[2],
    marginTop: tokens.space[3],
  },
  primary: {
    minHeight: 40,
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.semantic.coin,
  },
  // Apagado, não escondido: o botão diz o que vem quando os dias fecharem.
  primaryOff: { backgroundColor: tokens.bg.surface3 },
  primaryText: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: tokens.semantic.coinInk,
  },
  primaryTextOff: { color: tokens.text.mid },
  ghost: {
    minHeight: 40,
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: {
    ...tokens.type.caption,
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.base,
  },
  pressed: { opacity: 0.7 },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: tokens.space[2],
  },
  dotCol: { alignItems: 'center', gap: 2 },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: tokens.semantic.xp, borderColor: tokens.semantic.xp },
  dotToday: { borderColor: tokens.semantic.coin },
  dotLabel: { ...tokens.type.eyebrow, fontSize: 10, color: tokens.text.dim },
  dotLabelToday: { color: tokens.text.hi },
  count: {
    ...tokens.type.caption,
    flex: 1,
    textAlign: 'right',
    color: tokens.text.base,
  },
  notice: { ...tokens.type.caption, color: tokens.text.base, marginTop: tokens.space[2] },
  // Guarda a altura enquanto as práticas chegam: o cartão não pula.
  placeholder: { height: 96 },
});
