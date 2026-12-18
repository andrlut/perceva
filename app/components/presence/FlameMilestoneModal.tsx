import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { BonecoFoto } from '@/components/boneco/BonecoFoto';
import { track } from '@/lib/analytics';
import { FLAME_MILESTONES, type PresenceStatus } from '@/lib/api/presence';
import { bonecoLiberado } from '@/lib/boneco/flags';
import { useBonecoFoto } from '@/lib/boneco/store';
import { useT } from '@/lib/i18n';
import { imageShareAvailable, shareViewAsImage } from '@/lib/shareImage';
import { tokens } from '@/theme';

import { P } from './presenceTheme';

const SEEN_KEY = '@perceva/flame_milestone';

/**
 * O marco da Chama que ainda não foi comemorado, ou null. Um carimbo por
 * conta, por chama (o dia em que ela começou) e por marco: a mesma chama não
 * comemora o 7 duas vezes, e uma chama nova comemora de novo.
 */
export function usePendingMilestone(status: PresenceStatus | null, uid: string | null) {
  const [pending, setPending] = useState<number | null>(null);
  const flame = status?.flame ?? 0;
  const start = status?.flame_start ?? null;
  const reached = FLAME_MILESTONES.includes(flame as (typeof FLAME_MILESTONES)[number]) ? flame : null;

  useEffect(() => {
    let alive = true;
    if (reached == null || uid == null || start == null) {
      setPending(null);
      return;
    }
    const slot = `${SEEN_KEY}:${uid}:${start}:${reached}`;
    AsyncStorage.getItem(slot)
      .then((v) => {
        if (alive) setPending(v ? null : reached);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [reached, uid, start]);

  // Carimba o marco que foi mostrado (a leitura pode ter mudado no meio).
  const markSeen = (shown: number | null = pending) => {
    setPending(null);
    if (shown == null || uid == null || start == null) return;
    const slot = `${SEEN_KEY}:${uid}:${start}:${shown}`;
    AsyncStorage.setItem(slot, '1').catch(() => {});
  };

  return { milestone: pending, markSeen };
}

/**
 * A comemoração de um marco da Chama (1, 3, 7, 30, 100, 365) com o boneco.
 * O cartão é a própria imagem que se compartilha (view-shot): só a Chama e o
 * boneco, nada do que foi registrado.
 */
export function FlameMilestoneModal({
  milestone,
  onClose,
}: {
  milestone: number | null;
  onClose: () => void;
}) {
  const { t } = useT();
  const reduceMotion = useReducedMotion();
  const foto = useBonecoFoto();
  const showBoneco = bonecoLiberado() && foto != null;
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);

  const pop = useSharedValue(0.6);
  const glow = useSharedValue(0);
  const visible = milestone != null;
  // O evento e a vibração saem uma vez por marco, mesmo se a folha sair e
  // voltar (outra comemoração passou na frente).
  const announced = useRef<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (announced.current !== milestone) {
      announced.current = milestone;
      track('presence_milestone_shown', { milestone });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    if (reduceMotion) {
      pop.value = 1;
      glow.value = 1;
    } else {
      pop.value = 0.6;
      glow.value = 0;
      pop.value = withSpring(1, { damping: 10, stiffness: 140 });
      glow.value = withDelay(150, withTiming(1, { duration: 600 }));
    }
  }, [visible, milestone, reduceMotion, pop, glow]);

  const heroStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    const r = await shareViewAsImage(cardRef, { dialogTitle: t('presence.milestone.share') });
    setSharing(false);
    if (r === 'opened') track('presence_milestone_shared', { milestone });
  };

  if (milestone == null) return null;
  const bodyKey = `presence.milestone.body.m${milestone}`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <View ref={cardRef} collapsable={false} style={styles.cardWrap}>
          <LinearGradient
            colors={['#2A1A52', '#140F33', '#0A0E26']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.card}
          >
            <Animated.View style={[styles.hero, heroStyle]}>
              <Animated.View style={[styles.glowOuter, glowStyle]} pointerEvents="none" />
              <Animated.View style={[styles.glowInner, glowStyle]} pointerEvents="none" />
              {showBoneco ? (
                <View>
                  <BonecoFoto foto={foto} size={132} ringColor={P.flame} ringWidth={4} />
                  <View style={styles.flameBadge}>
                    <Ionicons name="flame" size={26} color={P.flame} />
                  </View>
                </View>
              ) : (
                <Ionicons name="flame" size={96} color={P.flame} />
              )}
            </Animated.View>
            <Text style={styles.number}>{milestone}</Text>
            <Text style={styles.title}>{t('presence.milestone.title', { count: milestone })}</Text>
            <Text style={styles.body}>{t(bodyKey)}</Text>
            <View style={styles.brandRow}>
              <Ionicons name="flame" size={12} color={P.flameCore} />
              <Text style={styles.brand}>{t('presence.milestone.cardBrand')}</Text>
            </View>
          </LinearGradient>
        </View>

        <View style={styles.actions}>
          {imageShareAvailable ? (
            <Pressable
              onPress={share}
              disabled={sharing}
              style={({ pressed }) => [styles.secondary, (pressed || sharing) && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              <Ionicons name="share-outline" size={18} color={tokens.text.hi} />
              <Text style={styles.secondaryText}>{t('presence.milestone.share')}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.primary, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>{t('presence.milestone.close')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(5, 7, 22, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.space[5],
    gap: tokens.space[4],
  },
  cardWrap: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 9 / 16,
    borderRadius: tokens.radius.xl,
    overflow: 'hidden',
  },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: tokens.space[5],
  },
  hero: {
    width: 180,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: tokens.space[2],
  },
  glowOuter: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255, 176, 46, 0.08)',
  },
  glowInner: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    backgroundColor: 'rgba(255, 176, 46, 0.12)',
  },
  flameBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1A1240',
    borderWidth: 2,
    borderColor: P.flame,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 72,
    lineHeight: 78,
    color: P.flameCore,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 22,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  body: {
    ...tokens.type.body,
    fontSize: 15,
    lineHeight: 22,
    color: tokens.text.base,
    textAlign: 'center',
    marginTop: tokens.space[2],
  },
  brandRow: {
    position: 'absolute',
    bottom: tokens.space[5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  brand: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    letterSpacing: 1,
    color: tokens.text.mid,
  },
  actions: {
    width: '100%',
    maxWidth: 340,
    flexDirection: 'row',
    gap: tokens.space[2],
  },
  secondary: {
    flex: 1,
    height: 48,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryText: { fontFamily: 'Manrope_700Bold', fontSize: 15, color: tokens.text.hi },
  primary: {
    flex: 1,
    height: 48,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.brand.violet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontFamily: 'Manrope_700Bold', fontSize: 15, color: '#FFFFFF' },
});
