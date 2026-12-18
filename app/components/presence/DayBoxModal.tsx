import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { track } from '@/lib/analytics';
import {
  boxOf,
  boxPrize,
  oddsPercent,
  PresenceError,
  type PresenceOdd,
  type PresencePrize,
  type PresenceStatus,
  useOpenBox,
} from '@/lib/api/presence';
import { nomeDaGanha } from '@/lib/boneco/ganhas.gen';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { P } from './presenceTheme';

type Phase = 'closed' | 'opening' | 'recovering' | 'revealed' | 'error';

/** O sorteio é instantâneo no servidor; a caixa treme pelo menos isto. */
const MIN_SHAKE_MS = 1100;
/** Depois disto abrindo, a folha deixa fechar (a rede pode ter travado). */
const SLOW_MS = 4000;

/**
 * A caixa do dia. Uma por dia, sempre grátis; quem sorteia é o servidor
 * (`presence_open_box`). As chances ficam à vista antes e depois de abrir.
 *
 * `ready` = o dia foi fechado e houve registro hoje. Trancada, a folha mostra
 * as chances e o que falta pra abrir: é o lembrete de fechar o dia.
 */
export function DayBoxModal({
  visible,
  status,
  ready,
  onClose,
  onLatePrize,
}: {
  visible: boolean;
  status: PresenceStatus | null;
  ready: boolean;
  onClose: () => void;
  /** A folha fechou antes da resposta e o prêmio chegou depois: reabra. */
  onLatePrize?: () => void;
}) {
  const { t, locale } = useT();
  const reduceMotion = useReducedMotion();
  const openBox = useOpenBox();
  const [phase, setPhase] = useState<Phase>('closed');
  const [prize, setPrize] = useState<PresencePrize | null>(null);
  const [odds, setOdds] = useState<PresenceOdd[]>([]);
  const [errorKey, setErrorKey] = useState<string>('network');
  // Passou do tempo de espera: a folha volta a fechar mesmo abrindo.
  const [slow, setSlow] = useState(false);
  // Cada toque é uma tentativa; fechar a folha invalida a que estava no ar.
  const attempt = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // O dia da caixa que ficou abrindo quando a folha fechou.
  const late = useRef<string | null>(null);

  const tilt = useSharedValue(0);
  const lift = useSharedValue(0);
  const boxScale = useSharedValue(1);
  const boxOpacity = useSharedValue(1);
  const ring = useSharedValue(0);
  const prizeScale = useSharedValue(0.3);
  const prizeOpacity = useSharedValue(0);

  const stopShaking = () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    if (slowTimer.current) clearTimeout(slowTimer.current);
    slowTimer.current = null;
  };

  // Toda vez que a folha abre, começa do zero (e as chances do momento).
  // Ao fechar, para tudo: a vibração e a animação que respira.
  useEffect(() => {
    if (!visible) return;
    attempt.current += 1;
    setPhase('closed');
    setPrize(null);
    setSlow(false);
    setOdds(status?.odds ?? []);
    tilt.value = 0;
    lift.value = 0;
    boxScale.value = 1;
    boxOpacity.value = 1;
    ring.value = 0;
    prizeScale.value = 0.3;
    prizeOpacity.value = 0;
    const opened = status ? boxOf(status, status.today) : null;
    if (status && opened && !opened.revoked) {
      // A caixa de hoje já foi aberta (a resposta chegou com a folha fechada):
      // mostra o prêmio.
      late.current = null;
      setOdds(status.odds);
      reveal(boxPrize(opened));
    } else if (openBox.isPending) {
      // A abertura de antes ainda está no ar: espera ela, com o indicador.
      setPhase('recovering');
      setSlow(true);
    } else if (!reduceMotion) {
      // Respira enquanto espera o toque.
      lift.value = withRepeat(
        withSequence(withTiming(-6, { duration: 900 }), withTiming(0, { duration: 900 })),
        -1,
        false,
      );
    }
    return () => {
      attempt.current += 1;
      stopShaking();
      cancelAnimation(lift);
      cancelAnimation(tilt);
    };
    // Só quando a folha abre: as chances seguem as do momento em que abriu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const boxStyle = useAnimatedStyle(() => ({
    opacity: boxOpacity.value,
    transform: [
      { translateY: lift.value },
      { rotate: `${tilt.value}deg` },
      { scale: boxScale.value },
    ],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: (1 - ring.value) * 0.9,
    transform: [{ scale: 0.4 + ring.value * 1.8 }],
  }));
  const prizeStyle = useAnimatedStyle(() => ({
    opacity: prizeOpacity.value,
    transform: [{ scale: prizeScale.value }],
  }));

  const reveal = (p: PresencePrize) => {
    stopShaking();
    setPrize(p);
    setPhase('revealed');
    cancelAnimation(tilt);
    cancelAnimation(lift);
    tilt.value = withTiming(0, { duration: 80 });
    lift.value = withTiming(0, { duration: 80 });
    if (reduceMotion) {
      boxOpacity.value = 0;
      prizeOpacity.value = 1;
      prizeScale.value = 1;
    } else {
      boxScale.value = withTiming(1.35, { duration: 180, easing: Easing.out(Easing.quad) });
      boxOpacity.value = withTiming(0, { duration: 220 });
      ring.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
      prizeOpacity.value = withDelay(120, withTiming(1, { duration: 200 }));
      prizeScale.value = withDelay(120, withSpring(1, { damping: 9, stiffness: 160 }));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  // A caixa já tinha sido aberta (a resposta da primeira vez se perdeu na
  // rede, ou a folha reabriu com a abertura ainda no ar): assim que a leitura
  // nova chegar, mostra o prêmio guardado.
  const pendingError = openBox.isError ? openBox.error : null;
  useEffect(() => {
    if (phase !== 'recovering') return;
    const b = status ? boxOf(status, status.today) : null;
    if (status && b && !b.revoked) {
      setOdds(status.odds);
      reveal(boxPrize(b));
      return;
    }
    if (openBox.isPending) return;
    if (pendingError && !(pendingError instanceof PresenceError && pendingError.reason === 'box_opened')) {
      setErrorKey('network');
      setPhase('error');
      return;
    }
    // a leitura não trouxe a caixa: diz que já foi aberta e deixa fechar
    const give = setTimeout(() => {
      setErrorKey('box_opened');
      setPhase('error');
    }, 5000);
    return () => clearTimeout(give);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, status, openBox.isPending, pendingError]);

  // Fechou abrindo: quando a leitura trouxer a caixa de hoje, pede pra
  // reabrir e mostrar o prêmio. Virou o dia, esquece.
  useEffect(() => {
    if (visible || !late.current || !status) return;
    if (late.current !== status.today) {
      late.current = null;
      return;
    }
    const b = boxOf(status, status.today);
    if (b && !b.revoked) {
      late.current = null;
      onLatePrize?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, status]);

  const onTapBox = () => {
    if (!status || !ready || phase !== 'closed' || openBox.isPending) return;
    const mine = ++attempt.current;
    setPhase('opening');
    setSlow(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    cancelAnimation(lift);
    lift.value = withTiming(0, { duration: 120 });
    if (!reduceMotion) {
      tilt.value = withRepeat(
        withSequence(withTiming(-9, { duration: 70 }), withTiming(9, { duration: 140 }), withTiming(0, { duration: 70 })),
        -1,
        false,
      );
    }
    const started = Date.now();
    // Vibra leve enquanto treme, só até o tempo mínimo da animação.
    tick.current = setInterval(() => {
      if (Date.now() - started > MIN_SHAKE_MS) {
        if (tick.current) clearInterval(tick.current);
        tick.current = null;
        return;
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }, 280);
    slowTimer.current = setTimeout(() => setSlow(true), SLOW_MS);
    openBox.mutate(status.today, {
      onSuccess: (r) => {
        track('presence_box_opened', {
          prize: r.prize.kind,
          amount: r.prize.kind === 'coins' ? r.prize.coins : 1,
        });
        const wait = Math.max(0, MIN_SHAKE_MS - (Date.now() - started));
        setTimeout(() => {
          if (attempt.current !== mine) return;
          setOdds(r.odds);
          reveal(r.prize);
        }, wait);
      },
      onError: (e) => {
        if (attempt.current !== mine) return;
        stopShaking();
        cancelAnimation(tilt);
        tilt.value = withTiming(0, { duration: 100 });
        const reason = e instanceof PresenceError ? e.reason : 'network';
        if (reason === 'box_opened') {
          // a leitura nova (o onError do hook já pediu) traz o prêmio
          setPhase('recovering');
          return;
        }
        setErrorKey(reason === 'box_locked' ? reason : 'network');
        setPhase('error');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      },
    });
  };

  const busy = phase === 'opening' || phase === 'recovering';

  const close = () => {
    if (busy && !slow) return;
    // fechou abrindo: o prêmio que chegar depois reabre a folha
    late.current = busy && status ? status.today : null;
    onClose();
  };

  const lockedLine = !status?.today_live
    ? t('presence.box.locked')
    : t('presence.box.closeTheDay');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={t('presence.box.close')} />
        <View style={styles.card}>
          <Text style={styles.eyebrow}>{t('presence.box.free')}</Text>
          <Text style={styles.title} accessibilityRole="header">
            {t('presence.box.title')}
          </Text>

          <View style={styles.stage}>
            <Animated.View style={[styles.ring, ringStyle]} pointerEvents="none" />
            {phase !== 'revealed' ? (
              <Pressable
                onPress={onTapBox}
                disabled={!ready || phase !== 'closed'}
                accessibilityRole="button"
                accessibilityLabel={t('presence.box.tapToOpen')}
              >
                <Animated.View style={[styles.box, !ready && styles.boxLocked, boxStyle]}>
                  <Ionicons name="gift" size={64} color={ready ? P.flameCore : tokens.text.dim} />
                  {!ready ? (
                    <View style={styles.lockBadge}>
                      <Ionicons name="lock-closed" size={13} color={tokens.text.hi} />
                    </View>
                  ) : null}
                </Animated.View>
              </Pressable>
            ) : null}
            {phase === 'revealed' && prize ? (
              <Animated.View style={[styles.prize, prizeStyle]}>
                <PrizeIcon prize={prize} />
              </Animated.View>
            ) : null}
          </View>

          <View style={styles.message}>
            {phase === 'closed' ? (
              <Text style={styles.hint}>{ready ? t('presence.box.tapToOpen') : lockedLine}</Text>
            ) : busy ? (
              <ActivityIndicator color={P.flameCore} />
            ) : phase === 'revealed' && prize ? (
              <>
                <Text style={styles.prizeText}>{prizeLabel(prize, t, locale)}</Text>
                {prize.kind === 'item' ? <Text style={styles.hint}>{t('presence.box.prizeItemHint')}</Text> : null}
              </>
            ) : phase === 'error' ? (
              <Text style={styles.hint}>{t(`presence.box.errors.${errorKey}`)}</Text>
            ) : null}
          </View>

          <View style={styles.odds}>
            <Text style={styles.oddsTitle}>{t('presence.box.odds')}</Text>
            {oddsPercent(odds).map((o, i) => (
              <View
                key={`${o.kind}-${o.amount}-${i}`}
                style={[
                  styles.oddRow,
                  phase === 'revealed' && prize && sameOdd(o, prize) && styles.oddRowHit,
                ]}
              >
                <OddIcon kind={o.kind} />
                <Text style={styles.oddLabel} numberOfLines={1}>
                  {o.kind === 'coins'
                    ? t('presence.box.oddCoins', { amount: o.amount })
                    : o.kind === 'folga'
                      ? t('presence.box.oddFolga')
                      : t('presence.box.oddItem')}
                </Text>
                <Text style={styles.oddPct}>{o.pct}%</Text>
              </View>
            ))}
          </View>

          {!busy || slow ? (
            <Pressable
              onPress={phase === 'error' && errorKey === 'network' ? () => setPhase('closed') : close}
              style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>
                {phase === 'error' && errorKey === 'network' ? t('presence.box.retry') : t('presence.box.close')}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.buttonSpacer} />
          )}
        </View>
      </View>
    </Modal>
  );
}

function sameOdd(o: PresenceOdd, p: PresencePrize): boolean {
  if (p.kind === 'coins') return o.kind === 'coins' && o.amount === p.coins;
  return o.kind === p.kind;
}

function prizeLabel(p: PresencePrize, t: ReturnType<typeof useT>['t'], locale: string): string {
  if (p.kind === 'coins') return t('presence.box.prizeCoins', { count: p.coins });
  if (p.kind === 'folga') return t('presence.box.prizeFolga');
  const name = nomeDaGanha(p.part, p.field, p.value, locale);
  return name ? t('presence.box.prizeItemNamed', { name }) : t('presence.box.prizeItem');
}

function PrizeIcon({ prize }: { prize: PresencePrize }) {
  if (prize.kind === 'coins') {
    return (
      <View style={[styles.prizeBadge, { backgroundColor: P.presenceBg, borderColor: P.presence }]}>
        <Text style={styles.prizeCoins}>+{prize.coins}</Text>
      </View>
    );
  }
  if (prize.kind === 'folga') {
    return (
      <View style={[styles.prizeBadge, { backgroundColor: P.folgaBg, borderColor: P.folga }]}>
        <Ionicons name="diamond" size={44} color={P.folga} />
      </View>
    );
  }
  return (
    <View style={[styles.prizeBadge, { backgroundColor: P.flameBg, borderColor: P.flame }]}>
      <Ionicons name="shirt" size={44} color={P.flameCore} />
    </View>
  );
}

function OddIcon({ kind }: { kind: PresenceOdd['kind'] }) {
  if (kind === 'coins') return <View style={styles.oddDot} />;
  if (kind === 'folga') return <Ionicons name="diamond" size={12} color={P.folga} />;
  return <Ionicons name="shirt" size={13} color={P.flameCore} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 22, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.space[5],
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: tokens.radius.xl,
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    paddingHorizontal: tokens.space[5],
    paddingTop: tokens.space[5],
    paddingBottom: tokens.space[4],
    alignItems: 'center',
  },
  eyebrow: {
    ...tokens.type.eyebrow,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 22,
    color: tokens.text.hi,
    marginTop: 4,
  },
  stage: {
    height: 150,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: tokens.space[2],
  },
  ring: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: P.flame,
  },
  box: {
    width: 108,
    height: 108,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 176, 46, 0.16)',
    borderWidth: 1.5,
    borderColor: P.flame,
  },
  boxLocked: {
    backgroundColor: tokens.bg.surface2,
    borderColor: tokens.border.strong,
  },
  lockBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: tokens.bg.surface3,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prize: { alignItems: 'center', justifyContent: 'center' },
  prizeBadge: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prizeCoins: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 34,
    color: tokens.text.hi,
  },
  message: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: tokens.space[1],
  },
  hint: {
    ...tokens.type.body,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  prizeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  odds: {
    width: '100%',
    marginTop: tokens.space[3],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.base,
    paddingHorizontal: tokens.space[3],
    paddingVertical: tokens.space[2],
    gap: 2,
  },
  oddsTitle: {
    ...tokens.type.eyebrow,
    color: tokens.text.dim,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  oddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderRadius: tokens.radius.xs,
  },
  oddRowHit: { backgroundColor: 'rgba(255, 176, 46, 0.14)' },
  oddDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: P.presence },
  oddLabel: { ...tokens.type.body, color: tokens.text.base, flex: 1 },
  oddPct: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.hi },
  button: {
    marginTop: tokens.space[4],
    alignSelf: 'stretch',
    height: 48,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.brand.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Manrope_700Bold', fontSize: 15, color: '#FFFFFF' },
  buttonSpacer: { height: 48 + tokens.space[4] },
});
