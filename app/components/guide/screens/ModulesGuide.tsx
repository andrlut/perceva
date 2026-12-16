import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import {
  GuideGesture,
  GuideGestureRow,
  GuidePlayground,
  GuideTapHint,
  GuideTryIt,
} from '@/components/guide/GuidePlayground';
import { GuideFit } from '@/components/guide/GuideFit';
import { GuideLabel, GuideStep } from '@/components/guide/GuideStep';
import { HubCard } from '@/components/hub/HubCard';
import { HubSpotlight } from '@/components/hub/HubSpotlight';
import { MODULE_ICON } from '@/components/hub/moduleMeta';
import { useYearLetter } from '@/lib/api/yearLetter';
import { screenGuidePrompt } from '@/lib/guide';
import { useT } from '@/lib/i18n';
import { LETTER_ENABLED, LETTER_YEAR, letterDoors } from '@/lib/letter';
import { MODULE_REGISTRY, type ModuleKey } from '@/lib/modules';
import { HUB_TOGETHER_CARD_ENABLED } from '@/lib/nav';
import { useIsPremium } from '@/lib/premium';
import { widgetAvailable } from '@/lib/widget/gate';
import { tokens } from '@/theme';

/**
 * The guide of the Módulos tab — docs/informativo-de-tela.md.
 *
 * The playground is one REAL module card (HubCard, the screen's only tile)
 * on a sample module. It answers the tap like the screen would, minus the
 * write and the navigation: on Premium the card switches on ("ligar" →
 * "ligado", with a live number) and a line says where Desfazer shows up; a
 * second tap says the card would now open the module. On a free account the
 * card wears the Premium tag and the tap says what the sheet would bring.
 *
 * The steps follow the screen top to bottom, each with the screen's own
 * component as its replica, on sample numbers.
 *
 * Two items depend on the plan and leave the sheet AND the prompt with it:
 * "Desligar" is for who can switch a module on (Premium); "Premium" is for
 * who cannot yet (free). "Carta pra 2027" is only listed while its card is
 * on the screen (lib/letter.ts decides). "Widget" follows its card too: it
 * is listed only where the binary has the home-screen widget (Android,
 * lib/widget/gate.ts).
 */

const HELP = 'hub.help';

/** Every option of the Módulos tab, in the guide's order. */
export const MODULES_GUIDE_ITEMS = [
  'modules',
  'spotlight',
  'rewards',
  'ai',
  'widget',
  'letter',
  'together',
  'turnOff',
  'premium',
] as const;

type ItemKey = (typeof MODULES_GUIDE_ITEMS)[number];
type GestureKey = Extract<ItemKey, 'modules'>;
type StepKey = Exclude<ItemKey, GestureKey>;

const isGesture = (k: ItemKey): k is GestureKey => k === 'modules';

/** The module the playground's card stands for. */
const SAMPLE_MODULE: ModuleKey = 'missoes';

/** The options this person has on screen (see the plan note above). */
function useModulesGuideKeys(): readonly ItemKey[] {
  const isPremium = useIsPremium();
  const letter = useYearLetter(LETTER_YEAR, LETTER_ENABLED);
  const letterCard = letterDoors(letter.data === undefined ? null : letter.data != null).hubCard;
  return useMemo(
    () =>
      MODULES_GUIDE_ITEMS.filter((k) =>
        k === 'turnOff'
          ? // free modules (Conectividades) switch off in Ajustes for anyone
            isPremium || MODULE_REGISTRY.some((d) => !d.premium)
          : k === 'premium'
            ? !isPremium
            : k === 'together'
              ? HUB_TOGETHER_CARD_ENABLED
              : k === 'letter'
                ? letterCard
                : k === 'widget'
                  ? // cached and synchronous: fixed for the life of the binary
                    widgetAvailable()
                  : true,
      ),
    [isPremium, letterCard],
  );
}

/** The AI door's prompt — every option on screen, with its mechanics. */
export function useModulesGuidePrompt(): string {
  const { t } = useT();
  const keys = useModulesGuideKeys();
  return useMemo(() => screenGuidePrompt(t, HELP, keys), [t, keys]);
}

type Feedback = 'on' | 'open' | 'premium' | null;

export function ModulesGuide() {
  const { t } = useT();
  const keys = useModulesGuideKeys();
  const isPremium = useIsPremium();
  const [tried, setTried] = useState(false);
  const [on, setOn] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  // The screen's real measures (16dp gutters, a 12dp gap between the two
  // columns): replicas are laid out at them, so cards keep their proportions.
  const naturalWidth = useWindowDimensions().width - tokens.space[4] * 2;
  const cardWidth = (naturalWidth - tokens.space[3]) / 2;

  const moduleName = t(`profile.modules.${SAMPLE_MODULE}`);
  const moduleWhat = t(`hub.modules.${SAMPLE_MODULE}.off`);

  const tapSample = () => {
    setTried(true);
    if (!isPremium) {
      setFeedback('premium');
    } else if (on) {
      setFeedback('open');
    } else {
      setOn(true);
      setFeedback('on');
    }
  };

  const half = (card: React.ReactNode) => <View style={{ width: cardWidth }}>{card}</View>;

  const steps: Record<
    StepKey,
    { icon: keyof typeof Ionicons.glyphMap; iconColor?: string; replica?: React.ReactNode }
  > = {
    spotlight: {
      icon: 'star-outline',
      iconColor: tokens.semantic.coin,
      replica: (
        <GuideFit naturalWidth={naturalWidth}>
          <HubSpotlight
            eyebrow={t('hub.spotlight.eyebrow')}
            icon="newspaper-outline"
            title={t('hub.spotlight.week.title')}
            line={t('hub.spotlight.week.line')}
          />
        </GuideFit>
      ),
    },
    rewards: {
      icon: 'gift-outline',
      iconColor: tokens.semantic.coin,
      replica: half(
        <HubCard
          icon="gift-outline"
          tone="gold"
          name={t('tabs.rewards')}
          line={t('hub.cards.rewards.toRedeem', {
            coins: t('hub.cards.rewards.coins', { count: 142, amount: '142' }),
            n: 2,
          })}
        />,
      ),
    },
    ai: {
      icon: 'chatbubbles-outline',
      replica: half(
        <HubCard
          icon="chatbubbles-outline"
          name={t('hub.cards.ai.name')}
          line={t('hub.cards.ai.credits', { left: 38, month: 40 })}
        />,
      ),
    },
    widget: {
      icon: 'phone-portrait-outline',
      replica: half(
        <HubCard
          icon="phone-portrait-outline"
          name={t('hub.cards.widget.name')}
          line={t('hub.cards.widget.line')}
          tag={{ label: t('hub.cards.widget.onTag'), tone: 'on' }}
        />,
      ),
    },
    letter: {
      icon: 'mail-outline',
      iconColor: tokens.semantic.coin,
      replica: half(
        <HubCard
          icon="mail-outline"
          tone="gold"
          name={t('letter.title')}
          line={t('letter.hub.invite')}
        />,
      ),
    },
    together: {
      icon: 'people-outline',
      iconColor: tokens.text.mid,
      replica: half(
        <HubCard
          icon="people-outline"
          ghost
          name={t('hub.cards.together.name')}
          line={t('hub.cards.together.line')}
          tag={{ label: t('hub.cards.together.tag'), tone: 'neutral' }}
        />,
      ),
    },
    turnOff: { icon: 'settings-outline' },
    premium: {
      icon: 'star',
      iconColor: tokens.semantic.coin,
      replica: half(
        <HubCard
          icon={MODULE_ICON[SAMPLE_MODULE]}
          dashed
          name={moduleName}
          line={moduleWhat}
          tag={{ label: t('hub.modules.state.premium'), tone: 'gold' }}
        />,
      ),
    },
  };

  const gestureKeys = keys.filter(isGesture);
  const stepKeys = keys.filter((k): k is StepKey => !isGesture(k));

  return (
    <>
      <GuideLabel>{t(`${HELP}.cardLabel`)}</GuideLabel>
      <GuidePlayground column>
        <View style={[styles.sample, { width: cardWidth }]}>
          <HubCard
            icon={MODULE_ICON[SAMPLE_MODULE]}
            name={moduleName}
            line={on ? t(`hub.modules.${SAMPLE_MODULE}.live`, { count: 2 }) : moduleWhat}
            dashed={!on}
            tag={
              !isPremium
                ? { label: t('hub.modules.state.premium'), tone: 'gold' }
                : on
                  ? { label: t('hub.modules.state.on'), tone: 'on' }
                  : { label: t('hub.modules.state.turnOn'), tone: 'gold' }
            }
            onPress={tapSample}
          />
          {!tried && <GuideTapHint />}
        </View>

        {feedback ? (
          <View style={styles.feedback}>
            <Ionicons
              name={feedback === 'premium' ? 'star' : 'sparkles'}
              size={15}
              color={feedback === 'premium' ? tokens.semantic.coin : tokens.brand.violet2}
            />
            <Text style={styles.feedbackText}>
              {t(
                feedback === 'on'
                  ? `${HELP}.demoOn`
                  : feedback === 'open'
                    ? `${HELP}.demoOpen`
                    : `${HELP}.demoPremium`,
              )}
            </Text>
          </View>
        ) : null}

        <GuideTryIt>{t(`${HELP}.tryIt`)}</GuideTryIt>
        <GuideGestureRow>
          {gestureKeys.map((k) => (
            <GuideGesture
              key={k}
              icon="apps-outline"
              title={t(`${HELP}.items.${k}.title`)}
              body={t(`${HELP}.items.${k}.body`)}
            />
          ))}
        </GuideGestureRow>
      </GuidePlayground>

      <GuideLabel>{t(`${HELP}.screenLabel`)}</GuideLabel>

      {stepKeys.map((k) => (
        <GuideStep
          key={k}
          icon={steps[k].icon}
          iconColor={steps[k].iconColor}
          title={t(`${HELP}.items.${k}.title`)}
          body={t(`${HELP}.items.${k}.body`)}
        >
          {steps[k].replica}
        </GuideStep>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  // The card keeps its on-screen width (half the grid) inside the box.
  sample: { alignSelf: 'flex-start' },
  feedback: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  feedbackText: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.hi,
  },
});
