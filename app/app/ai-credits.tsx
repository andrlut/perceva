import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import { ScreenBackground } from '@/components/ScreenBackground';
import { AiRow } from '@/components/suaIa/AiRow';
import { aiKeys, creditCost, useAiAccess } from '@/lib/api/ai';
import { useT } from '@/lib/i18n';
import {
  purchaseCreditPack,
  purchasesAvailable,
  useCreditPacks,
  type CreditPackOffer,
} from '@/lib/purchases';
import { tokens } from '@/theme';

/**
 * Comprar créditos — the AI credit packs (decision of 2026-12-07: 10 credits
 * and 25 credits, for every account, free included; bought credits never
 * expire). Opened from Sua IA's credits card and from Conte seu dia when the
 * credits run out, only while the sale is open (ai_access.packs).
 *
 *   the balance        what the person can spend now
 *   two pack rows      the Sua IA row anatomy; the trailing is the store's
 *                      price, and the row itself is the button
 *   after the store    the webhook adds the credits a moment later, so the
 *                      screen waits for ai_access to show them (it never
 *                      adds anything itself)
 *
 * Fails closed: sale not open, a binary that cannot buy (Expo Go, web) or a
 * store that returned no product each get a plain line instead of rows.
 */

type Phase =
  | { kind: 'idle' }
  | { kind: 'buying'; id: string }
  | { kind: 'arriving'; credits: number; before: number; tries: number }
  | { kind: 'done'; credits: number }
  | { kind: 'late' }
  | { kind: 'pending' }
  | { kind: 'error' };

/** How long the screen waits for the webhook: 12 × 2.5 s. */
const POLL_MS = 2500;
const POLL_TRIES = 12;

export default function AiCreditsScreen() {
  const router = useRouter();
  const { t } = useT();
  const qc = useQueryClient();
  const bottomClearance = useBottomSafeClearance();
  const access = useAiAccess();
  const ai = access.data;
  const open = ai?.packs === true;
  const canBuy = purchasesAvailable();
  const packs = useCreditPacks(open);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  const balance = ai?.enabled ? Math.max(ai.credits_left ?? 0, 0) : 0;
  const paid = Math.max(ai?.credits_paid ?? 0, 0);
  const dayCost = creditCost(ai, 'day_voice') ?? 1;

  // Waiting for the webhook: ask the server again until the bought credits
  // show, then say so. Past the last try the purchase still stands (the
  // webhook retries for hours): the screen says they are on their way.
  const paidRef = useRef(paid);
  paidRef.current = paid;
  useEffect(() => {
    if (phase.kind !== 'arriving') return;
    if (paidRef.current >= phase.before + phase.credits) {
      setPhase({ kind: 'done', credits: phase.credits });
      return;
    }
    if (phase.tries >= POLL_TRIES) {
      setPhase({ kind: 'late' });
      return;
    }
    const id = setTimeout(async () => {
      await qc.invalidateQueries({ queryKey: aiKeys.access() });
      setPhase((p) => (p.kind === 'arriving' ? { ...p, tries: p.tries + 1 } : p));
    }, POLL_MS);
    return () => clearTimeout(id);
  }, [phase, paid, qc]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/sua-ia');
  };

  const buy = async (pack: CreditPackOffer) => {
    if (phase.kind === 'buying' || phase.kind === 'arriving') return;
    const before = paid;
    setPhase({ kind: 'buying', id: pack.id });
    try {
      const outcome = await purchaseCreditPack(pack.product);
      if (outcome === 'cancelled') setPhase({ kind: 'idle' });
      else if (outcome === 'pending') setPhase({ kind: 'pending' });
      else setPhase({ kind: 'arriving', credits: pack.credits, before, tries: 0 });
    } catch {
      setPhase({ kind: 'error' });
    }
  };

  const busy = phase.kind === 'buying' || phase.kind === 'arriving';
  const store = Platform.OS === 'ios' ? 'App Store' : 'Google Play';

  // What stands where the rows go when there is nothing to buy.
  const closedLine = !open
    ? t('aiCredits.closed')
    : !canBuy
      ? t('aiCredits.noStore')
      : packs.isError || (packs.data && packs.data.length === 0)
        ? t('aiCredits.noPacks')
        : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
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
              {t('aiCredits.title')}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.balance} accessible>
            <Text style={styles.balanceLabel}>{t('aiCredits.balanceLabel')}</Text>
            {access.isLoading ? (
              <View style={styles.bone} />
            ) : (
              <Text style={styles.balanceValue}>
                {t('aiCredits.balance', { count: balance })}
              </Text>
            )}
          </View>

          {phase.kind !== 'idle' && phase.kind !== 'buying' ? (
            <View
              style={[styles.notice, (phase.kind === 'error') && styles.noticeWarn]}
              accessibilityLiveRegion="polite"
            >
              {phase.kind === 'arriving' ? (
                <ActivityIndicator size="small" color={tokens.brand.violet2} />
              ) : (
                <Ionicons
                  name={phase.kind === 'done' ? 'checkmark-circle' : phase.kind === 'error' ? 'alert-circle' : 'time-outline'}
                  size={20}
                  color={phase.kind === 'error' ? tokens.semantic.danger : tokens.brand.violet2}
                />
              )}
              <Text style={styles.noticeText}>
                {phase.kind === 'arriving'
                  ? t('aiCredits.arriving')
                  : phase.kind === 'done'
                    ? t('aiCredits.done', { count: phase.credits })
                    : phase.kind === 'late'
                      ? t('aiCredits.late')
                      : phase.kind === 'pending'
                        ? t('aiCredits.pending')
                        : t('aiCredits.error')}
              </Text>
            </View>
          ) : null}

          {phase.kind === 'done' ? (
            <Pressable
              onPress={() => router.replace('/day-voice')}
              style={({ pressed }) => [styles.useBtn, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.useBtnText}>{t('aiCredits.useNow')}</Text>
            </Pressable>
          ) : null}

          <Text style={styles.section} accessibilityRole="header">
            {t('aiCredits.packsTitle')}
          </Text>

          {closedLine ? (
            <Text style={styles.line}>{closedLine}</Text>
          ) : packs.isLoading || !packs.data ? (
            <>
              <View style={styles.rowBone} />
              <View style={styles.rowBone} />
            </>
          ) : (
            packs.data.map((pack) => (
              <AiRow
                key={pack.id}
                icon="sparkles-outline"
                title={t('aiCredits.pack', { count: pack.credits })}
                sub={t('aiCredits.packSub', { count: Math.floor(pack.credits / Math.max(dayCost, 1)) })}
                onPress={() => void buy(pack)}
                disabled={busy}
                trailing={
                  phase.kind === 'buying' && phase.id === pack.id ? (
                    <ActivityIndicator size="small" color={tokens.brand.violet2} />
                  ) : (
                    <Text style={styles.price}>{pack.price}</Text>
                  )
                }
              />
            ))
          )}

          <Text style={styles.foot}>
            {[
              t('aiCredits.footNoExpiry'),
              ai?.plan === 'monthly' ? t('aiCredits.footAfterMonth') : null,
              t('aiCredits.footStore', { store }),
            ]
              .filter(Boolean)
              .join(' ')}
          </Text>
        </ScrollView>
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: tokens.space[2],
    paddingRight: tokens.space[4],
    paddingTop: tokens.space[2],
    paddingBottom: tokens.space[1],
  },
  back: {
    flexShrink: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  title: {
    flexShrink: 1,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 17,
    color: tokens.text.hi,
  },
  content: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    gap: tokens.space[2],
  },
  balance: {
    gap: tokens.space[1],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    borderWidth: 1,
    borderColor: tokens.brand.violetGlow,
    backgroundColor: tokens.bg.surface,
  },
  balanceLabel: {
    ...tokens.type.caption,
    color: tokens.text.mid,
  },
  balanceValue: {
    ...tokens.type.h3,
    fontFamily: 'Manrope_800ExtraBold',
    color: tokens.text.hi,
  },
  bone: {
    width: '48%',
    height: 18,
    borderRadius: tokens.radius.xs,
    backgroundColor: tokens.border.strong,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
    padding: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.brand.violetGlow,
    backgroundColor: tokens.bg.surface,
  },
  noticeWarn: { borderColor: tokens.semantic.danger },
  noticeText: {
    flex: 1,
    ...tokens.type.body,
    color: tokens.text.hi,
  },
  useBtn: {
    alignSelf: 'flex-start',
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.brand.violet,
  },
  useBtnText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  section: {
    ...tokens.type.eyebrow,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: tokens.space[4],
    paddingLeft: tokens.space[1],
  },
  line: {
    ...tokens.type.body,
    color: tokens.text.mid,
    paddingHorizontal: tokens.space[1],
  },
  rowBone: {
    height: 64,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.surface,
  },
  price: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.text.hi,
  },
  foot: {
    ...tokens.type.caption,
    color: tokens.text.dim,
    marginTop: tokens.space[3],
    paddingHorizontal: tokens.space[1],
  },
});
