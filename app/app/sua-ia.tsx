import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBottomSafeClearance } from '@/components/BottomNavBar';
import { GuideStep } from '@/components/guide/GuideStep';
import { ScreenInfoButton } from '@/components/guide/ScreenInfoButton';
import { InfoSheet } from '@/components/InfoSheet';
import { ScreenBackground } from '@/components/ScreenBackground';
import { AiCreditsCard, type AiStatus } from '@/components/suaIa/AiCreditsCard';
import { AiRow } from '@/components/suaIa/AiRow';
import { creditCost, useAiAccess, useRevokeAiConsent } from '@/lib/api/ai';
import { screenGuidePrompt } from '@/lib/guide';
import { useCharacter } from '@/lib/api/character';
import { useT } from '@/lib/i18n';
import { useIsPremium } from '@/lib/premium';
import { purchasesAvailable } from '@/lib/purchases';
import { confirmAction, showInfo } from '@/lib/util/confirm';
import { tokens } from '@/theme';

/**
 * Sua IA — the home of the app's AI (menu v2, opened from the Módulos tab).
 * It gathers what was spread over five corners: the credits, the two things
 * the AI does today, the Claude connector and the on/off switch. Every AI
 * feature that ships gets its row here.
 *
 *   credits card      the month's balance (Premium), the bought balance
 *                     (packs only), the Premium invitation (free) or
 *                     "indisponível agora" (server switched off); with the
 *                     sale open, the door to the packs (app/ai-credits.tsx)
 *   Usar agora        Conte seu dia · Resumo da semana
 *   Ligações          Conectar ao Claude · the "IA no app" switch
 *
 * The block in Ajustes › Sua IA stays; this screen runs the same logic
 * (ai_access for the gate and the credits, ai_consent for the switch) and
 * reuses its confirmation dialog, copy included.
 *
 * Titles come from each feature's own screen (`dayVoice.title`,
 * `weekSummary.eyebrow`, `conector.connectTitle`), so a rename there renames
 * the row here. Captions are short enough for one line on a 360dp phone, so
 * the rows keep one height.
 */
const HELP = 'suaIa.help';

/** The screen's guide: ONE ordered list feeds the sheet AND the AI prompt
 *  (docs/informativo-de-tela.md). Every option of the screen is here. */
const SUA_IA_GUIDE_ITEMS = ['credits', 'buy', 'dayVoice', 'week', 'connector', 'toggle'] as const;
type GuideKey = (typeof SUA_IA_GUIDE_ITEMS)[number];

const GUIDE_ICONS: Record<GuideKey, keyof typeof Ionicons.glyphMap> = {
  credits: 'sparkles-outline',
  buy: 'bag-add-outline',
  dayVoice: 'mic-outline',
  week: 'calendar-outline',
  connector: 'chatbubbles-outline',
  toggle: 'toggle-outline',
};

export default function SuaIaScreen() {
  const router = useRouter();
  const { t } = useT();
  const bottomClearance = useBottomSafeClearance();
  const access = useAiAccess();
  const revokeAi = useRevokeAiConsent();
  const character = useCharacter();
  const isPremium = useIsPremium();
  const [helpOpen, setHelpOpen] = useState(false);

  const ai = access.data;
  const aiOn = ai?.enabled === true;
  const aiConsent = ai?.consent === true;
  // `enabled: false` is both "not Premium" and "the server has it off": the
  // plan tells them apart, so an unknown plan is still loading (useIsPremium
  // fails closed, and a Premium account must never flash the invitation).
  // And a plan that could not load at all (no network, no cache) is not a
  // free account either: it reads as "indisponível agora".
  const planKnown = character.data != null;
  const status: AiStatus = access.isLoading
    ? 'loading'
    : aiOn
      ? 'on'
      : !planKnown
        ? character.isLoading
          ? 'loading'
          : 'down'
        : isPremium
          ? 'down'
          : 'free';

  // A Premium plan with the AI reported off is usually a stale answer from
  // before the purchase (or before the store's webhook landed): ask again
  // once. No loop — if the server still says off, nothing here changes.
  const refetchAccess = access.refetch;
  const aiEnabled = ai?.enabled;
  useEffect(() => {
    if (isPremium && aiEnabled === false) void refetchAccess({ cancelRefetch: false });
  }, [isPremium, aiEnabled, refetchAccess]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const openPremium = () => router.push('/premium?source=settings');
  // The credit packs, while the sale is open and this binary can buy.
  const canBuyPacks = ai?.packs === true && purchasesAvailable();
  const openPacks = () => router.push('/ai-credits');

  // What a request costs, as the caption's tail: "1 crédito" / "sem custo".
  const costLabel = (cost: number | null) =>
    cost == null ? null : cost === 0 ? t('suaIa.cost.free') : t('suaIa.cost.credits', { count: cost });
  const caption = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ');

  const dayVoiceSub =
    status === 'down'
      ? t('suaIa.unavailable')
      : status === 'free'
        ? t(canBuyPacks ? 'suaIa.rows.dayVoice.subFreePacks' : 'suaIa.rows.dayVoice.subFree')
        : caption(t('suaIa.rows.dayVoice.sub'), costLabel(creditCost(ai, 'day_voice')));
  // The week's numbers are free for everyone and need no AI, so this row
  // never closes; without a price from the server it costs nothing.
  const weekSub = caption(t('suaIa.rows.week.sub'), costLabel(creditCost(ai, 'week') ?? 0));

  // With the AI on and accepted this is the mood card's door (the phone
  // already listening). Without the consent, /day-voice opens on the consent
  // screen — the same way Ajustes switches the AI on. A free account has
  // nothing to open there: the row leads to Premium.
  const openDayVoice = () => {
    if (status === 'free') openPremium();
    else if (aiOn && aiConsent) router.push({ pathname: '/day-voice', params: { autostart: '1' } });
    else router.push('/day-voice');
  };

  // The switch IS the LGPD consent (server-side, ai_consent). ON never grants
  // here: it opens /day-voice, whose consent screen says what goes to the
  // model before the yes. OFF revokes, and the server refuses every request
  // from then on. Shown to whoever has the AI or still has a consent on
  // file, so it can always be revoked — the rule of Ajustes › Sua IA.
  const showSwitch = aiOn || aiConsent;
  // The guide lists what THIS person has on screen: no switch (or no sale),
  // no item.
  const guideKeys = useMemo(
    () =>
      SUA_IA_GUIDE_ITEMS.filter(
        (k) => (k !== 'toggle' || showSwitch) && (k !== 'buy' || canBuyPacks),
      ),
    [showSwitch, canBuyPacks],
  );
  const guidePrompt = useMemo(() => screenGuidePrompt(t, HELP, guideKeys), [t, guideKeys]);
  const handleSwitch = async (on: boolean) => {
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenBackground>
        {/* Same corner as Recompensas in menu v2: chevron + the screen's
            name on the left (one target), the (i) on the right. */}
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
              {t('suaIa.title')}
            </Text>
          </Pressable>
          <ScreenInfoButton onPress={() => setHelpOpen(true)} a11yLabel={t(`${HELP}.a11y`)} />
        </View>

        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottomClearance }]}
          showsVerticalScrollIndicator={false}
        >
          <AiCreditsCard
            status={status}
            access={ai}
            onPremium={openPremium}
            onBuy={canBuyPacks ? openPacks : undefined}
          />

          <Text style={styles.section} accessibilityRole="header">
            {t('suaIa.sections.use')}
          </Text>
          <AiRow
            icon="mic-outline"
            title={t('dayVoice.title')}
            sub={dayVoiceSub}
            onPress={openDayVoice}
            disabled={status === 'down'}
          />
          <AiRow
            icon="calendar-outline"
            title={t('weekSummary.eyebrow')}
            sub={weekSub}
            onPress={() => router.push('/week')}
          />

          <Text style={styles.section} accessibilityRole="header">
            {t('suaIa.sections.links')}
          </Text>
          <AiRow
            icon="chatbubbles-outline"
            title={t('conector.connectTitle')}
            sub={t('suaIa.rows.connector.sub')}
            onPress={() => router.push('/conector')}
          />
          {showSwitch ? (
            <AiRow
              icon="sparkles-outline"
              title={t('suaIa.rows.toggle.title')}
              sub={t(aiConsent ? 'suaIa.rows.toggle.subOn' : 'suaIa.rows.toggle.subOff')}
              trailing={
                <Switch
                  value={aiConsent && !revokeAi.isPending}
                  onValueChange={handleSwitch}
                  disabled={revokeAi.isPending}
                  trackColor={{ false: tokens.bg.surface2, true: tokens.brand.violet }}
                  thumbColor={tokens.text.hi}
                  accessibilityLabel={t('suaIa.rows.toggle.title')}
                />
              }
            />
          ) : null}

        </ScrollView>
      </ScreenBackground>

      {/* The screen's guide (docs/informativo-de-tela.md): one item per
          option, in the screen's own words, and the AI door built from the
          same list. Deliberately not the consent screen's lines: that text
          is rewritten elsewhere and its keys come and go. */}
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

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  // paddingLeft 8 puts the chevron's stroke on the content edge (its glyph
  // box has ~6px of air); the (i) pulls itself 8px into the right gutter.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space[3],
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
  section: {
    ...tokens.type.eyebrow,
    color: tokens.text.mid,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: tokens.space[4],
    paddingLeft: tokens.space[1],
  },
});
