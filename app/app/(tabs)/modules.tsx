import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Redirect, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomNavClearance } from '@/components/BottomNavBar';
import { ScreenGearButton } from '@/components/guide/ScreenGearButton';
import { ScreenInfoButton } from '@/components/guide/ScreenInfoButton';
import { ModulesGuide, useModulesGuidePrompt } from '@/components/guide/screens/ModulesGuide';
import { HubCard, type HubCardProps } from '@/components/hub/HubCard';
import { HubGrid, HubSection } from '@/components/hub/HubSection';
import { HubSpotlight } from '@/components/hub/HubSpotlight';
import { HubToast } from '@/components/hub/HubToast';
import { ModulePreviewSheet } from '@/components/hub/ModulePreviewSheet';
import { MODULE_HOME, MODULE_ICON } from '@/components/hub/moduleMeta';
import { pickSpotlight } from '@/components/hub/spotlight';
import { useModuleLines } from '@/components/hub/useModuleLines';
import { InfoSheet } from '@/components/InfoSheet';
import { PremiumBadge } from '@/components/PremiumBadge';
import { ScreenBackground } from '@/components/ScreenBackground';
import { readAiCredits } from '@/components/suaIa/AiCreditsCard';
import { useAiAccess } from '@/lib/api/ai';
import { track } from '@/lib/analytics';
import { useCharacter } from '@/lib/api/character';
import { dateKeyFromLocal, useCompletionStats } from '@/lib/api/history';
import {
  partnerKeys,
  useActivePartnerCampaign,
  usePartnerCampaignStatus,
} from '@/lib/api/partners';
import { useOwnedOneShotIds, useRewards } from '@/lib/api/rewards';
import { useWeeklyChallenge } from '@/lib/api/weeklyChallenge';
import { useYearLetter } from '@/lib/api/yearLetter';
import { useT } from '@/lib/i18n';
import { LETTER_ENABLED, LETTER_YEAR, letterDoors } from '@/lib/letter';
import { MODULE_REGISTRY, useModules, useSetModule, type ModuleKey } from '@/lib/modules';
import {
  HUB_TOGETHER_CARD_ENABLED,
  NAV_V2_ENABLED,
  rememberNavOrigin,
  trackNav,
} from '@/lib/nav';
import { usePendingPartnerCoupons } from '@/lib/partnerPending';
import { useIsPremium } from '@/lib/premium';
import {
  WEEKLY_CHALLENGE_ENABLED,
  WEEKLY_CHALLENGE_FLAG,
  useWeeklyChallengeOn,
} from '@/lib/weeklyChallenge';
import { UNLOCK_TRIGGERS, useIsLocked } from '@/lib/unlock';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { tokens } from '@/theme';

/** How long the "ligado · Desfazer" notice stays up. */
const TOAST_MS = 5000;
/** …and with a screen reader on, long enough to reach its button. */
const TOAST_READER_MS = 20000;

/** Só o "ligado" diz o nome do módulo e traz o Desfazer. */
type Toast = { kind: 'on'; key: ModuleKey } | { kind: 'failed' | 'undoFailed' };

/**
 * Módulos — menu v2's fourth tab (lib/nav.ts): everything that is not one
 * of the three pillars, as cards that each show a number or a state.
 *
 *   Em cartaz        one wide gold card: what is worth opening now
 *                    (components/hub/spotlight.ts decides)
 *   Sempre com você  Recompensas, Sua IA, the year-end letter while its
 *                    door is up (lib/letter.ts), the weekly challenge (free
 *                    opt-in, lib/weeklyChallenge) and Juntos (coming)
 *   Seus módulos     one card per MODULE_REGISTRY key — the Premium modules
 *
 * A module card is a three-state control with one gesture, the tap:
 *   on (Premium)   opens the module's screen
 *   off (Premium)  switches it on at once and shows "Desfazer" — it does
 *                  NOT navigate (the route gate would bounce an unpropagated
 *                  switch back to Práticas)
 *   free account   opens what the module does, with the way to Premium
 * Switching a module OFF stays in Ajustes › Módulos; there is no hidden
 * gesture here.
 *
 * Menu v1 has no Módulos tab: the route is registered either way, so anyone
 * landing here with v2 off is sent home.
 */
export default function ModulesScreen() {
  if (!NAV_V2_ENABLED) return <Redirect href="/(tabs)" />;
  return <ModulesScreenContent />;
}

function ModulesScreenContent() {
  const router = useRouter();
  const { t } = useT();
  const bottomClearance = useBottomNavClearance();
  const queryClient = useQueryClient();

  // ── Profile: the tier and the module flags ──────────────────────────────
  // Both hooks below fail closed while it loads (free, everything off), so
  // the module cards wait for it instead of flashing "Premium" at a
  // subscriber.
  const character = useCharacter();
  const profileReady = character.data != null;
  const profileFailed = !profileReady && character.isError;
  const isPremium = useIsPremium();
  const modules = useModules();
  const setModule = useSetModule();
  const moduleLines = useModuleLines(modules);

  // ── Recompensas ─────────────────────────────────────────────────────────
  const rewardsLocked = useIsLocked('rewards');
  const stats = useCompletionStats();
  const rewards = useRewards();
  const ownedOneShots = useOwnedOneShotIds();
  // The coupons of the live partner campaign still within reach. The two
  // queries are read again here (same keys, no extra request) only to know
  // whether that answer is still on its way.
  const pendingCoupons = usePendingPartnerCoupons();
  const campaign = useActivePartnerCampaign();
  const couponStatus = usePartnerCampaignStatus(campaign.data?.id, {
    enabled: campaign.data != null,
  });
  const couponsLoading = campaign.isLoading || (campaign.data != null && couponStatus.isLoading);
  const openCoupons = rewardsLocked ? 0 : (pendingCoupons.count ?? 0);

  // ── Sua IA ──────────────────────────────────────────────────────────────
  const aiAccess = useAiAccess();
  // The month's grant only, like Sua IA's card: bought credits are apart.
  const aiCredits = readAiCredits(aiAccess.data);

  // ── Carta pra 2027 ──────────────────────────────────────────────────────
  // Which doors are up is the campaign's call; null while the letter query
  // has not answered (no invitation is drawn on a guess).
  const letter = useYearLetter(LETTER_YEAR, LETTER_ENABLED);
  const hasLetter = letter.data === undefined ? null : letter.data != null;
  const letterDoor = letterDoors(hasLetter);

  // ── Desafio da semana ───────────────────────────────────────────────────
  // Opt-in grátis: null enquanto o perfil carrega. O estado da semana só é
  // buscado com ele ligado.
  const challengeOn = useWeeklyChallengeOn();
  // Lê mesmo com o desafio desligado: é a leitura que diz se o servidor está
  // oferecendo o desafio (sem isso o cartão ligaria uma coisa que não aparece).
  const challenge = useWeeklyChallenge(dateKeyFromLocal(new Date()), WEEKLY_CHALLENGE_ENABLED);
  // The invitation would lead "em cartaz" once the answer arrives: hold the
  // card's place until then, so its content does not swap under the thumb.
  const letterPending = letter.isLoading && letterDoors(false).invite;

  const [helpOpen, setHelpOpen] = useState(false);
  const guidePrompt = useModulesGuidePrompt();
  const [preview, setPreview] = useState<ModuleKey | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);

  // The notice leaves by itself; a new one restarts the clock. With a
  // screen reader on it stays longer: "Desfazer" is the only way back on
  // this tab, and it sits after every card in the reading order.
  const [readerOn, setReaderOn] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (alive) setReaderOn(on);
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setReaderOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), readerOn ? TOAST_READER_MS : TOAST_MS);
    return () => clearTimeout(id);
  }, [toast, readerOn]);

  const tap = () => {
    Haptics.selectionAsync().catch(() => {});
  };

  // ── Em cartaz ───────────────────────────────────────────────────────────
  const profileLocked = useIsLocked('me');
  const createdAt = character.data?.profile.created_at;
  const accountDays =
    createdAt != null
      ? Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000)
      : null;
  const spotlight = pickSpotlight({
    letterInvite: letterDoor.invite,
    partnerName: pendingCoupons.partnerName,
    openCoupons,
    profileLocked,
    accountDays,
  });

  // Either way into Recompensas from here, its "back" returns to this tab.
  const openPartnerCoupons = () => {
    rememberNavOrigin('rewards', 'modules');
    router.navigate({
      pathname: '/(tabs)/rewards',
      params: { tab: 'parcerias', at: String(Date.now()) },
    });
  };

  const openSpotlight = () => {
    tap();
    trackNav(spotlight.dest, 'hub_spotlight');
    switch (spotlight.id) {
      case 'letter':
        router.push({ pathname: '/carta', params: { source: 'hub_spotlight' } });
        break;
      case 'partner':
        openPartnerCoupons();
        break;
      case 'assessment':
        router.push('/self-assessment');
        break;
      case 'week':
        router.push('/week');
        break;
      case 'tutorial':
        router.push('/tour-replay');
        break;
    }
  };

  // ── The three cards that are always there ───────────────────────────────
  const coins = character.data?.character.coins;

  const rewardsState = (): Pick<HubCardProps, 'icon' | 'tone' | 'line' | 'tag'> => {
    if (rewardsLocked) {
      // The neutral lock of the progressive gate ("ainda não", never the
      // gold Premium seal), with LockedScreen's own numbers.
      const total = UNLOCK_TRIGGERS.rewardsAfterCompletions;
      const done = Math.min(stats.data?.total ?? 0, total);
      return {
        icon: 'lock-closed-outline',
        tone: 'neutral',
        tag: { label: t('hub.cards.rewards.lockedTag', { done, total }), tone: 'neutral' },
        line: t('hub.cards.rewards.lockedLine', { total }),
      };
    }
    const gold = { icon: 'gift-outline', tone: 'gold' } as const;
    if (openCoupons > 0 && pendingCoupons.partnerName) {
      return {
        ...gold,
        line: t('hub.cards.rewards.coupons', {
          count: openCoupons,
          partner: pendingCoupons.partnerName,
        }),
      };
    }
    if (coins == null) {
      // No balance to show: a placeholder while it loads, a plain line when
      // it cannot load (no network).
      return { ...gold, line: profileFailed ? t('hub.cards.rewards.fallback') : undefined };
    }
    const balance = t('hub.cards.rewards.coins', {
      count: coins,
      amount: coins.toLocaleString(),
    });
    const list = rewards.data;
    // The list has not answered: the balance alone.
    if (!list) return { ...gold, line: balance };
    if (list.length === 0) {
      return { ...gold, line: t('hub.cards.rewards.noneYet', { coins: balance }) };
    }
    // What the shop lists under "Disponíveis agora": the balance pays it,
    // and a one-time reward already bought is out.
    const owned = ownedOneShots.data;
    const redeemable = list.filter(
      (r) => r.cost <= coins && !(r.is_one_shot && owned?.has(r.id)),
    ).length;
    return {
      ...gold,
      line:
        redeemable > 0
          ? t('hub.cards.rewards.toRedeem', { coins: balance, n: redeemable })
          : balance,
    };
  };

  // Locked too: the locked screen is what explains the lock.
  const openRewards = () => {
    tap();
    trackNav('rewards', 'hub');
    if (openCoupons > 0) {
      openPartnerCoupons();
    } else {
      rememberNavOrigin('rewards', 'modules');
      router.navigate('/(tabs)/rewards');
    }
  };

  const openLetter = () => {
    tap();
    trackNav('carta', 'hub');
    router.push({ pathname: '/carta', params: { source: 'hub' } });
  };

  // Desligado: liga e leva pra Hoje, onde o cartão propõe o da semana.
  // Espera a gravação antes de sair daqui: se falhar, o aviso é nesta tela.
  const turnOnChallenge = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    track('weekly_challenge_on', { source: 'hub' });
    setModule.mutateAsync({ key: WEEKLY_CHALLENGE_FLAG, value: true }).then(
      () => router.navigate('/(tabs)'),
      () => setToast({ kind: 'failed' }),
    );
  };

  const openChallenge = () => {
    tap();
    router.navigate('/(tabs)');
  };

  /** A linha do cartão ligado; undefined enquanto a leitura não chega. */
  const challengeLine = (): string | undefined => {
    if (!challenge.data) return undefined;
    const current = challenge.data.challenge;
    if (!current) return t('weeklyChallenge.hub.pick');
    if (current.completed_at) return t('weeklyChallenge.hub.done');
    if (current.kind === 'free') return t('weeklyChallenge.hub.running');
    return t('weeklyChallenge.hub.days', {
      done: current.done_days.length,
      target: current.target_days,
    });
  };

  const challengeCard = () => {
    // Fora: desligado por OTA, desligado no servidor, ou a leitura falhou sem
    // nada guardado (não dá pra saber se está valendo).
    const unknown = challenge.isError && !challenge.data;
    if (!WEEKLY_CHALLENGE_ENABLED || unknown || challenge.data?.enabled === false) return null;
    const what = t('weeklyChallenge.hub.off');
    // Três estados: o perfil ainda carregando, desligado, ligado.
    const state =
      challengeOn == null
        ? ({ tone: 'neutral', line: profileFailed ? what : undefined } as const)
        : !challengeOn
          ? ({
              tone: 'gold',
              line: what,
              dashed: true,
              tag: { label: t('hub.modules.state.turnOn'), tone: 'gold' },
              onPress: turnOnChallenge,
              a11yHint: t('hub.a11y.turnOn'),
            } as const)
          : ({
              tone: 'gold',
              line: challengeLine(),
              tag: { label: t('hub.modules.state.on'), tone: 'on' },
              onPress: openChallenge,
            } as const);
    return <HubCard icon="trophy-outline" name={t('weeklyChallenge.hub.name')} {...state} />;
  };

  const openAi = () => {
    tap();
    trackNav('sua-ia', 'hub');
    router.push('/sua-ia' as Href);
  };

  // ── Module cards ────────────────────────────────────────────────────────
  const openModule = (key: ModuleKey) => {
    tap();
    trackNav(key, 'hub');
    router.push(MODULE_HOME[key]);
  };

  const turnOn = (key: ModuleKey) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setToast({ kind: 'on', key });
    // mutateAsync, not mutate + onError: a per-call onError only survives for
    // the hook's LAST call, so switching a second module on (or undoing)
    // before the answer would swallow this one's failure. The optimistic
    // switch already rolled back: say so, with no Desfazer.
    setModule
      .mutateAsync({ key, value: true })
      .catch(() => setToast({ kind: 'failed' }));
  };

  const undoTurnOn = () => {
    if (toast?.kind !== 'on') return;
    tap();
    const { key } = toast;
    setToast(null);
    setModule
      .mutateAsync({ key, value: false })
      .catch(() => setToast({ kind: 'undoFailed' }));
  };

  const openPreview = (key: ModuleKey) => {
    tap();
    setPreview(key);
  };

  const seePremium = () => {
    setPreview(null);
    router.push('/premium?source=modules');
  };

  const moduleCard = (key: ModuleKey) => {
    const icon = MODULE_ICON[key];
    const name = t(`profile.modules.${key}`);
    // One short sentence: what the module does.
    const what = t(`hub.modules.${key}.off`);

    // The tier is not known yet: a neutral card, no state claimed. Once the
    // profile cannot load at all, the sentence instead of a bar forever.
    if (!profileReady) {
      return (
        <HubCard
          key={key}
          icon={icon}
          tone="neutral"
          name={name}
          line={profileFailed ? what : undefined}
        />
      );
    }
    if (!isPremium) {
      return (
        <HubCard
          key={key}
          icon={icon}
          name={name}
          line={what}
          dashed
          tag={{ label: t('hub.modules.state.premium'), tone: 'gold' }}
          onPress={() => openPreview(key)}
          a11yHint={t('hub.a11y.preview')}
        />
      );
    }
    if (!modules[key]) {
      return (
        <HubCard
          key={key}
          icon={icon}
          name={name}
          line={what}
          dashed
          tag={{ label: t('hub.modules.state.turnOn'), tone: 'gold' }}
          onPress={() => turnOn(key)}
          a11yHint={t('hub.a11y.turnOn')}
        />
      );
    }
    return (
      <HubCard
        key={key}
        icon={icon}
        name={name}
        line={moduleLines.lines[key] ?? what}
        tag={{ label: t('hub.modules.state.on'), tone: 'on' }}
        onPress={() => openModule(key)}
      />
    );
  };

  // Pull indicator is local state (the queries also refetch in the
  // background). Only what this screen reads, each behind its own gate.
  const pull = usePullToRefresh(() =>
    Promise.all([
      character.refetch(),
      rewards.refetch(),
      aiAccess.refetch(),
      // refetch() ignores `enabled`: guarded by the campaign's switch
      LETTER_ENABLED ? letter.refetch() : null,
      WEEKLY_CHALLENGE_ENABLED ? challenge.refetch() : null,
      rewardsLocked ? stats.refetch() : null,
      // invalidate (not refetch): respects the partner queries' `enabled`
      queryClient.invalidateQueries({ queryKey: partnerKeys.all }),
      // guarded per module inside (refetch() ignores `enabled`)
      moduleLines.refetch(),
    ]),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenBackground>
        <ScrollView
          contentContainerStyle={{ paddingBottom: bottomClearance }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={pull.refreshing}
              onRefresh={pull.onRefresh}
              tintColor={tokens.text.mid}
            />
          }
        >
          {/* The tabs' header: title, then the (i) and the gear as a pair. */}
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {t('hub.title')}
            </Text>
            <ScreenInfoButton onPress={() => setHelpOpen(true)} a11yLabel={t('hub.help.a11y')} />
            <ScreenGearButton />
          </View>

          <View style={styles.body}>
            {profileFailed ? (
              <View style={styles.offline}>
                <Ionicons name="cloud-offline-outline" size={16} color={tokens.text.mid} />
                <Text style={styles.offlineText}>{t('hub.offline')}</Text>
              </View>
            ) : null}

            <HubSpotlight
              eyebrow={t('hub.spotlight.eyebrow')}
              icon={spotlight.icon}
              title={t(spotlight.titleKey, spotlight.params)}
              line={t(spotlight.lineKey, spotlight.params)}
              loading={couponsLoading || letterPending}
              onPress={openSpotlight}
            />

            <HubSection title={t('hub.sections.always')}>
              <HubGrid>
                <HubCard name={t('tabs.rewards')} onPress={openRewards} {...rewardsState()} />
                <HubCard
                  icon="chatbubbles-outline"
                  name={t('hub.cards.ai.name')}
                  line={
                    aiAccess.isLoading
                      ? undefined
                      : aiCredits
                        ? t('hub.cards.ai.credits', {
                            left: aiCredits.left,
                            month: aiCredits.month,
                          })
                        : t('hub.cards.ai.connect')
                  }
                  onPress={openAi}
                />
                {letterDoor.hubCard ? (
                  <HubCard
                    icon={hasLetter ? 'mail' : 'mail-outline'}
                    tone="gold"
                    name={t('letter.title')}
                    line={t(hasLetter ? 'letter.hub.kept' : 'letter.hub.invite')}
                    onPress={openLetter}
                  />
                ) : null}
                {challengeCard()}
                {HUB_TOGETHER_CARD_ENABLED ? (
                  <HubCard
                    icon="people-outline"
                    ghost
                    disabled
                    name={t('hub.cards.together.name')}
                    line={t('hub.cards.together.line')}
                    tag={{ label: t('hub.cards.together.tag'), tone: 'neutral' }}
                  />
                ) : null}
              </HubGrid>
            </HubSection>

            <HubSection title={t('hub.sections.modules')} badge={<PremiumBadge size="sm" />}>
              <HubGrid>{MODULE_REGISTRY.map((def) => moduleCard(def.key))}</HubGrid>
            </HubSection>
          </View>
        </ScrollView>
      </ScreenBackground>

      {toast ? (
        <HubToast
          bottom={bottomClearance}
          tone={toast.kind === 'on' ? 'ok' : 'error'}
          message={
            toast.kind === 'on'
              ? t('hub.toast.on', { name: t(`profile.modules.${toast.key}`) })
              : toast.kind === 'undoFailed'
                ? t('hub.toast.undoFailed')
                : t('hub.toast.failed')
          }
          actionLabel={toast.kind === 'on' ? t('hub.toast.undo') : undefined}
          onAction={toast.kind === 'on' ? undoTurnOn : undefined}
        />
      ) : null}

      {/* The tab's guide (docs/informativo-de-tela.md). */}
      <InfoSheet
        visible={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t('hub.help.title')}
        aiPrompt={guidePrompt}
      >
        <ModulesGuide />
      </InfoSheet>

      {/* A free account's tap on a module: what it does + the way to Premium. */}
      <ModulePreviewSheet
        moduleKey={preview}
        onClose={() => setPreview(null)}
        onSeePremium={seePremium}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  // Same header as the other tabs (learning.tsx).
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[4],
    paddingBottom: tokens.space[2],
  },
  title: {
    flex: 1,
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 28,
    color: tokens.text.hi,
  },
  body: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    gap: tokens.space[5],
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  offlineText: {
    ...tokens.type.caption,
    flex: 1,
    color: tokens.text.mid,
  },
});
