import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { PeriodSelector } from '@/components/dedicacao/PeriodSelector';
import {
  GuideGesture,
  GuideGestureRow,
  GuidePlayground,
  GuideTapHint,
  GuideTryIt,
} from '@/components/guide/GuidePlayground';
import { GuideFit } from '@/components/guide/GuideFit';
import { GuideLabel, GuideStep } from '@/components/guide/GuideStep';
import { HexChart } from '@/components/HexChart';
import { HexGrainToggle, HexPill } from '@/components/HexGrainToggle';
import { HexSeriesLegend } from '@/components/HexSeriesLegend';
import { PillarSwitcher, type PillarKey } from '@/components/PillarSwitcher';
import { DimensionPillarCard, ScoreBar } from '@/components/pillars/DimensionPillarCard';
import { NorthFolded, NorthPhrase, NorthReview } from '@/components/pillars/NorteParts';
import { PillarActions } from '@/components/pillars/PillarActions';
import { useVidaSample } from '@/components/guide/screens/VidaGuide';
import { VidaEntryCard } from '@/components/vida/VidaParts';
import type { WindowSpec } from '@/lib/api/dedicacao';
import { bonecoLiberado } from '@/lib/boneco/flags';
import { bonecoWebViewAvailable } from '@/lib/boneco/webview';
import type { DimensionId, SubId } from '@/lib/db/types';
import { windowChipLabels } from '@/lib/dedicacao/windowLabel';
import { screenGuidePrompt } from '@/lib/guide';
import { useT } from '@/lib/i18n';
import { useMetaLookup } from '@/lib/i18n/meta';
import { useModules, type ModuleKey } from '@/lib/modules';
import { NAV_V2_ENABLED } from '@/lib/nav';
import type { HexGrain } from '@/lib/settings';
import { formatScore } from '@/lib/util/formatScore';
import { tokens } from '@/theme';
import { DIMENSION_META } from '@/theme/dimensions';

/**
 * The guide of the Eu tab — docs/informativo-de-tela.md.
 *
 * The playground is the tab in miniature: the REAL PillarSwitcher driving a
 * REAL HexChart on sample scores, with the 6/12 toggle under it. Switching
 * pillars reshapes the hex (Desejada draws the target over today's
 * outline, like the Norte panel), the toggle flips 6 areas ↔ 12 sub-areas,
 * and tapping an icon around the hex says which area it would open — no
 * navigation from inside the sheet.
 *
 * Steps go top to bottom and then pillar by pillar; the period selector,
 * the ceiling pill and the legend are the screen's own components.
 */

const HELP = 'hero.help';

/** Every option of the Eu tab, in the guide's order. The area cards come
 *  right after the legend: all three portraits share them now. Mood left the
 *  tab (Home and the calendar keep it), so it has no item here. */
export const HERO_GUIDE_ITEMS = [
  'pillars',
  'grain',
  'hexIcons',
  'profile',
  'boneco',
  'gear',
  'legend',
  'cards',
  'assessment',
  'period',
  'ruler',
  'history',
  'life',
  'north',
  'northLife',
  'northReview',
  'northEdit',
  'path',
] as const;

type ItemKey = (typeof HERO_GUIDE_ITEMS)[number];
type GestureKey = Extract<ItemKey, 'pillars' | 'grain' | 'hexIcons'>;
type StepKey = Exclude<ItemKey, GestureKey>;

const GESTURES: readonly GestureKey[] = ['pillars', 'grain', 'hexIcons'];
const isGesture = (k: ItemKey): k is GestureKey => (GESTURES as readonly string[]).includes(k);

const GESTURE_ICONS: Record<GestureKey, keyof typeof Ionicons.glyphMap> = {
  pillars: 'swap-horizontal-outline',
  grain: 'grid-outline',
  hexIcons: 'navigate-circle-outline',
};

/** Caminho exists only with Metas or Habilidades on; the "A vida que eu
 *  quero" card, and the Norte suggestions it feeds, only with its module. */
const GATES: Partial<Record<ItemKey, readonly ModuleKey[]>> = {
  life: ['vida'],
  northLife: ['vida'],
  path: ['metas', 'skills'],
};

function useVisibleKeys(): ItemKey[] {
  const modules = useModules();
  return useMemo(
    () =>
      HERO_GUIDE_ITEMS.filter((k) => {
        // The gear exists in menu v2 only (lib/nav.ts).
        if (k === 'gear' && !NAV_V2_ENABLED) return false;
        // The boneco only where its doors exist: this build shows it
        // (lib/boneco/flags.ts) AND the binary can open the editor — the
        // same gate as PerfilHero's "Build" / "Edit" doors.
        if (k === 'boneco' && !(bonecoLiberado() && bonecoWebViewAvailable)) return false;
        const gate = GATES[k];
        return !gate || gate.some((m) => modules[m]);
      }),
    [modules],
  );
}

/** The AI door's prompt — the options this person actually has on screen. */
export function useHeroGuidePrompt(): string {
  const { t } = useT();
  const keys = useVisibleKeys();
  return useMemo(() => screenGuidePrompt(t, HELP, keys), [t, keys]);
}

const SUBS: readonly SubId[] = [
  'sleep',
  'nutrition',
  'strength',
  'dexterity',
  'learn',
  'contemplate',
  'money',
  'career',
  'circle',
  'romance',
  'play',
  'build',
];

/** Sample 0..5 scores, one shape per pillar, so switching visibly moves. */
const SAMPLE: Record<PillarKey, readonly number[]> = {
  percebida: [3.5, 3, 2.5, 2, 4, 3.5, 2.5, 3, 4, 3, 2, 3.5],
  praticada: [4.5, 2, 3.5, 1.5, 4, 3, 1, 3.5, 2.5, 1.5, 2, 3],
  desejada: [4.5, 4, 4, 3, 4.5, 4, 3.5, 4, 4.5, 4, 3.5, 4],
};

const CENTER: Record<PillarKey, string> = {
  percebida: '6,3',
  praticada: '840',
  desejada: '8,0',
};

const toMap = (values: readonly number[]) =>
  new Map<SubId, number>(SUBS.map((s, i) => [s, values[i] ?? 0]));

export function HeroGuide() {
  const { t } = useT();
  const meta = useMetaLookup();
  const keys = useVisibleKeys();
  const [tried, setTried] = useState(false);
  const [pillar, setPillar] = useState<PillarKey>('praticada');
  const [grain, setGrain] = useState<HexGrain>('dims');
  const [opened, setOpened] = useState<DimensionId | null>(null);
  // The switcher's miniature is laid out a little wider than the sheet:
  // squeezed into it, "Percebida" lost its last letter, and at the tab's
  // full width its 10px labels would shrink to ~8px. ~288dp keeps every
  // label whole at nearly full size.
  const switcherWidth = Math.min(288, useWindowDimensions().width - 32);

  const scores = useMemo(() => toMap(SAMPLE[pillar]), [pillar]);
  const today = useMemo(() => toMap(SAMPLE.percebida), []);

  const steps: Record<
    StepKey,
    { icon: keyof typeof Ionicons.glyphMap; iconColor?: string; replica?: React.ReactNode }
  > = {
    profile: { icon: 'person-circle-outline' },
    boneco: { icon: 'body-outline' },
    gear: { icon: 'settings-outline' },
    legend: {
      icon: 'eye-outline',
      replica: (
        <HexSeriesLegend
          accent={tokens.brand.violet2}
          entries={[
            { key: 'self', label: t('hex.seriesSelf'), shape: 'fill', visible: true, onToggle: () => {} },
            { key: 'quiz', label: t('hex.seriesQuiz'), shape: 'outline', visible: false, onToggle: () => {} },
          ]}
        />
      ),
    },
    cards: { icon: 'albums-outline', replica: <CardReplica /> },
    assessment: { icon: 'create-outline', replica: <AssessmentReplica /> },
    period: {
      icon: 'calendar-outline',
      iconColor: tokens.semantic.xp2,
      replica: <PeriodReplica />,
    },
    ruler: {
      icon: 'expand-outline',
      iconColor: tokens.semantic.xp2,
      replica: (
        <View style={styles.row}>
          <HexPill
            icon="expand-outline"
            label={t('dedicacao.rimLabel', { xp: '300' })}
            accent={tokens.semantic.xp2}
            onPress={() => {}}
            selected={false}
            a11yLabel={t('dedicacao.rimLabel', { xp: '300' })}
          />
        </View>
      ),
    },
    history: {
      icon: 'time-outline',
      iconColor: tokens.semantic.xp2,
      replica: <HistoryReplica />,
    },
    life: { icon: 'sparkles-outline', iconColor: tokens.semantic.coin, replica: <LifeReplica /> },
    north: { icon: 'compass-outline', iconColor: tokens.semantic.coin, replica: <NorthReplica /> },
    northLife: {
      icon: 'sparkles-outline',
      iconColor: tokens.semantic.coin,
      replica: <NorthLifeReplica />,
    },
    northReview: {
      icon: 'time-outline',
      iconColor: tokens.semantic.coin,
      replica: <NorthReviewReplica />,
    },
    northEdit: {
      icon: 'create-outline',
      iconColor: tokens.semantic.coin,
      replica: <NorthEditReplica />,
    },
    path: { icon: 'flag-outline', iconColor: tokens.semantic.coin },
  };

  const gestureKeys = keys.filter(isGesture);
  const stepKeys = keys.filter((k): k is StepKey => !isGesture(k));

  return (
    <>
      <GuideLabel>{t(`${HELP}.cardLabel`)}</GuideLabel>
      <GuidePlayground column>
        <GuideFit naturalWidth={switcherWidth}>
          <View>
            <PillarSwitcher
              active={pillar}
              onChange={(p) => {
                setTried(true);
                setOpened(null);
                setPillar(p);
              }}
            />
            {!tried && <GuideTapHint />}
          </View>
        </GuideFit>
        <View style={styles.hexWrap}>
          <HexChart
            scores={scores}
            variant={grain}
            size={210}
            idSuffix="guide-hero"
            centerValue={CENTER[pillar]}
            secondaryScores={pillar === 'desejada' ? today : undefined}
            secondaryColor={pillar === 'desejada' ? tokens.text.dim : undefined}
            onDimPress={(d) => {
              setTried(true);
              setOpened(d);
            }}
          />
        </View>
        <HexGrainToggle
          mode={grain}
          onToggle={() => {
            setTried(true);
            setGrain((g) => (g === 'dims' ? 'subs' : 'dims'));
          }}
          accent={tokens.brand.violet2}
        />
        {opened && (
          <View style={styles.feedback}>
            <Ionicons name="navigate-circle" size={15} color={tokens.brand.violet2} />
            <Text style={styles.feedbackText}>
              {t(`${HELP}.demoDim`, { dim: meta.dim(opened).label })}
            </Text>
          </View>
        )}

        <GuideTryIt>{t(`${HELP}.tryIt`)}</GuideTryIt>
        <GuideGestureRow>
          {gestureKeys.map((k) => (
            <GuideGesture
              key={k}
              icon={GESTURE_ICONS[k]}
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

/** Dedicação's period selector, on the current 30 days — the real one, as
 *  a miniature at the tab's real width: its five chips share one row, and
 *  in the guide's narrower column "Trimestre" split mid-word. */
function PeriodReplica() {
  const { t } = useT();
  const naturalWidth = useWindowDimensions().width - 32;
  const spec: WindowSpec = { granularity: 'days30', offset: 0 };
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <PeriodSelector
        spec={spec}
        onChange={() => {}}
        label={t('dedicacaoWindow.last30Days')}
        accent={tokens.semantic.xp2}
        halo="rgba(111, 232, 170, 0.18)"
        border="rgba(61, 214, 140, 0.35)"
        labels={windowChipLabels(t)}
      />
    </GuideFit>
  );
}

const noop = () => {};

/** One area card, Percebida's reading — the real card, on sample scores.
 *  Full-width on the tab, so it goes in as a miniature (GuideFit). */
function CardReplica() {
  const naturalWidth = useWindowDimensions().width - 32;
  const color = DIMENSION_META.health.color;
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <DimensionPillarCard
        dimId="health"
        value={formatScore(6.5)}
        unit="/10"
        onPress={noop}
        subs={[
          { subId: 'sleep', value: formatScore(3.5), bar: <ScoreBar fill={3.5 / 5} color={color} /> },
          { subId: 'nutrition', value: formatScore(3), bar: <ScoreBar fill={3 / 5} color={color} /> },
        ]}
      />
    </GuideFit>
  );
}

/** Percebida's closing card, as it reads once the questionnaire was taken. */
function AssessmentReplica() {
  const { t } = useT();
  const naturalWidth = useWindowDimensions().width - 32;
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <PillarActions
        accent={tokens.brand.violet2}
        actions={[
          { key: 'self', icon: 'create-outline', label: t('avaliacao.actions.self'), onPress: noop },
          {
            key: 'questionnaire',
            icon: 'clipboard-outline',
            label: t('avaliacao.actions.questionnaire'),
            value: t('avaliacao.actions.daysAgo', { count: 12 }),
            onPress: noop,
          },
          { key: 'mirror', icon: 'git-compare-outline', label: t('avaliacao.actions.mirror'), onPress: noop },
        ]}
      />
    </GuideFit>
  );
}

/** Desejada's top card with the "A vida que eu quero" module on — the real
 *  card on the module guide's sample vision, as a miniature. */
function LifeReplica() {
  const naturalWidth = useWindowDimensions().width - 32;
  const sample = useVidaSample();
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <VidaEntryCard headline={sample.headline} scenes={sample.scenes} onPress={noop} />
    </GuideFit>
  );
}

/** Desejada's Norte: an area that matters (its phrase over the ruler, gold
 *  rim) and a folded one — the real cards, on the guide's sample. */
function NorthReplica() {
  const { t } = useT();
  const meta = useMetaLookup();
  const naturalWidth = useWindowDimensions().width - 32;
  const color = DIMENSION_META.wealth.color;
  const sub = (id: SubId, cur: number, des: number) => ({
    subId: id,
    value: `${formatScore(cur)} → ${formatScore(des)}`,
    bar: <ScoreBar fill={des / 5} from={cur / 5} color={color} />,
  });
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <View style={styles.stack}>
        <DimensionPillarCard
          dimId="wealth"
          value={formatScore(8)}
          unit="/10"
          rim={tokens.semantic.coinRim}
          onPress={noop}
          lead={<NorthPhrase want={t(`${HELP}.northSample.want`)} today={t(`${HELP}.northSample.today`)} />}
          subs={[sub('money', 3, 4), sub('career', 4, 4)]}
        />
        <DimensionPillarCard
          dimId="body"
          value={formatScore(8.5)}
          unit="/10"
          onPress={noop}
          lead={
            <NorthFolded
              line={`${meta.sub('strength').label} ${formatScore(2)} → ${formatScore(4)} · ${meta.sub('dexterity').label} ${formatScore(3)} → ${formatScore(4.5)}`}
            />
          }
          subs={[]}
        />
      </View>
    </GuideFit>
  );
}

/** An area marked, nothing written yet: the scene of "A vida que eu quero"
 *  stands in as the suggestion. */
function NorthLifeReplica() {
  const { t } = useT();
  const naturalWidth = useWindowDimensions().width - 32;
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <DimensionPillarCard
        dimId="bonds"
        value={formatScore(7)}
        unit="/10"
        rim={tokens.semantic.coinRim}
        onPress={noop}
        lead={<NorthPhrase want={null} suggestion={t(`${HELP}.northSample.scene`)} />}
        subs={[]}
      />
    </GuideFit>
  );
}

/** The six-month question, as it sits inside a card. */
function NorthReviewReplica() {
  const naturalWidth = useWindowDimensions().width - 32;
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <NorthReview onKeep={noop} onChange={noop} />
    </GuideFit>
  );
}

/** Desejada's closing card once an area is marked. */
function NorthEditReplica() {
  const { t } = useT();
  const naturalWidth = useWindowDimensions().width - 32;
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <PillarActions
        accent={tokens.semantic.coin}
        actions={[
          { key: 'want', icon: 'create-outline', label: t('norte.editWant'), onPress: noop },
          { key: 'north', icon: 'flag-outline', label: t('norte.cta'), onPress: noop },
        ]}
      />
    </GuideFit>
  );
}

/** Praticada's closing card: the full history. */
function HistoryReplica() {
  const { t } = useT();
  const naturalWidth = useWindowDimensions().width - 32;
  return (
    <GuideFit naturalWidth={naturalWidth}>
      <PillarActions
        accent={tokens.semantic.xp2}
        actions={[
          { key: 'history', icon: 'calendar-outline', label: t('dedicacao.fullHistory'), onPress: noop },
        ]}
      />
    </GuideFit>
  );
}

const styles = StyleSheet.create({
  hexWrap: { alignItems: 'center' },
  row: { flexDirection: 'row' },
  stack: { gap: 8 },
  feedback: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  feedbackText: {
    flex: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.hi,
  },
});
