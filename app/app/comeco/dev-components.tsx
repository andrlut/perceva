import { Redirect, useRouter, type ErrorBoundaryProps, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { OnbChoiceList } from '@/components/onboarding/OnbChoiceList';
import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbHex } from '@/components/onboarding/OnbHex';
import { OnbProgressBar } from '@/components/onboarding/OnbProgress';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { setLocale, useT } from '@/lib/i18n';
import { FLOW, type AreaId, type ScreenId } from '@/lib/onboarding/core/types';
import { ACTIVE_THEME, tokens } from '@/theme';

/**
 * Component gallery of the new onboarding (dev builds only): the hexagon in
 * its edge states, the progress bar of each act, the choice list and the
 * footer, all inside the real screen skeleton. The captions are for
 * developers and are not translated; the samples use the real texts.
 *
 * A signed-out browser stays here because the gate (lib/onboarding/gate.ts)
 * holds every `/comeco/dev*` route in a dev build.
 */
export default function DevComponents() {
  return __DEV__ ? <Gallery /> : <Redirect href="/" />;
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="welcome" {...props} />;
}

type Ratings = Partial<Record<AreaId, number>>;

const MIXED: Ratings = { health: 4, body: 3, mind: 2.5, wealth: 3, bonds: 1.5, craft: 4.5 };
const ZEROS: Ratings = { health: 0, body: 0, mind: 0, wealth: 0, bonds: 0, craft: 0 };
const PARTIAL: Ratings = { health: 4, body: 0, mind: 2.5 };
const FIVES: Ratings = { health: 5, body: 5, mind: 5, wealth: 5, bonds: 5, craft: 5 };
const TARGETS: Ratings = { mind: 3.5, bonds: 2.5 };
const TWO_AREAS: AreaId[] = ['mind', 'bonds'];
const LOWEST: AreaId[] = ['bonds'];

const MOTIVES = ['plan', 'quitApps', 'understand', 'behind', 'looking'] as const;
const COUNTS = ['c1', 'c3', 'c5'] as const;

const BARS = [
  { act: 'see', actNumber: 1, step: 1, steps: 4 },
  { act: 'see', actNumber: 1, step: 3, steps: 4 },
  { act: 'choose', actNumber: 2, step: 2, steps: 5 },
  { act: 'practice', actNumber: 3, step: 1, steps: 5 },
  { act: 'practice', actNumber: 3, step: 5, steps: 5 },
] as const;

function Gallery() {
  const router = useRouter();
  const { t, locale } = useT();

  const [screen, setScreen] = useState<ScreenId>('mirror');
  const [motive, setMotive] = useState<(typeof MOTIVES)[number] | null>(null);
  const [count, setCount] = useState<(typeof COUNTS)[number] | null>(null);
  const [withBack, setWithBack] = useState(true);
  const [secondary, setSecondary] = useState(false);
  const [link, setLink] = useState(true);
  const [note, setNote] = useState(false);
  const [noteAbove, setNoteAbove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [presses, setPresses] = useState(0);
  const [boom, setBoom] = useState(false);

  if (boom) throw new Error('dev-components: thrown on purpose');

  return (
    <OnbScreen
      screen={screen}
      eyebrow={t('onboarding.welcome.season')}
      title={t('onboarding.welcome.title')}
      lead={t('onboarding.welcome.body')}
      onBack={withBack ? () => router.replace('/comeco/dev' as Href) : null}
      keyboard
      footer={
        <OnbFooter
          primary={{
            label: t('onboarding.shared.continue'),
            onPress: () => setPresses((n) => n + 1),
            busy,
            disabled,
          }}
          secondary={
            secondary
              ? { label: t('onboarding.save.error.later'), onPress: () => setPresses((n) => n + 1) }
              : undefined
          }
          link={link ? { label: t('onboarding.shared.skip'), onPress: () => setPresses((n) => n + 1) } : undefined}
          note={note ? t('onboarding.ratings.pending', { count: 2 }) : undefined}
          noteAbove={noteAbove ? t('onboarding.result.noneTicked') : undefined}
        />
      }
    >
      <Section title={`Language (${locale}) and theme (${ACTIVE_THEME}, follows the system; reload after changing it)`}>
        <Chips>
          <Chip label="pt" on={locale === 'pt'} onPress={() => void setLocale('pt')} />
          <Chip label="en" on={locale === 'en'} onPress={() => void setLocale('en')} />
        </Chips>
      </Section>

      <Section title="Top bar: progress of the screen (live, uses the stored draft)">
        <Chips>
          {FLOW.map((id) => (
            <Chip key={id} label={id} on={id === screen} onPress={() => setScreen(id)} />
          ))}
          <Chip label="back arrow" on={withBack} onPress={() => setWithBack((v) => !v)} />
        </Chips>
      </Section>

      <Section title="OnbProgressBar: each act">
        {BARS.map((bar) => (
          <View key={`${bar.act}-${bar.step}`} style={styles.barBox}>
            <Text style={styles.caption}>{`${bar.act} ${bar.step}/${bar.steps}`}</Text>
            <OnbProgressBar {...bar} />
          </View>
        ))}
      </Section>

      <Section title="OnbHex 168: all zeros (six dots at the centre)">
        <OnbHex ratings={ZEROS} size={168} idSuffix="dev-zeros" />
      </Section>
      <Section title="OnbHex 168: three areas rated (one of them 0), three not rated">
        <OnbHex ratings={PARTIAL} size={168} idSuffix="dev-partial" />
      </Section>
      <Section title="OnbHex 168: nothing rated">
        <OnbHex ratings={{}} size={168} idSuffix="dev-empty" />
      </Section>
      <Section title="OnbHex 260: labels, lowest area highlighted (mirror)">
        <OnbHex ratings={MIXED} labels highlight={LOWEST} idSuffix="dev-mirror" />
      </Section>
      <Section title="OnbHex 220: labels, gold outline and highlight on two areas (areas, result)">
        <OnbHex ratings={MIXED} targets={TARGETS} labels highlight={TWO_AREAS} size={220} idSuffix="dev-norte" />
      </Section>
      <Section title="OnbHex 220: targets given but empty (areas, nothing marked yet)">
        <OnbHex ratings={MIXED} targets={{}} labels size={220} idSuffix="dev-norte-empty" />
      </Section>
      <Section title="OnbHex 180: labels (account)">
        <OnbHex ratings={MIXED} labels size={180} idSuffix="dev-account" />
      </Section>
      <Section title="OnbHex 220: all fives, targets equal to today">
        <OnbHex ratings={FIVES} targets={{ health: 5 }} labels highlight={['health']} size={220} idSuffix="dev-fives" />
      </Section>
      <Section title="OnbHex 220: all zeros with labels and a target">
        <OnbHex ratings={ZEROS} targets={{ craft: 1 }} labels highlight={['craft']} size={220} idSuffix="dev-zeros-norte" />
      </Section>
      <Section title="OnbHex 160: the smallest allowed size">
        <OnbHex ratings={MIXED} size={160} idSuffix="dev-min" />
      </Section>

      <Section title="OnbChoiceList: labels only">
        <OnbChoiceList
          a11yLabel={t('onboarding.motive.title')}
          options={MOTIVES.map((id) => ({ id, label: t(`onboarding.motive.options.${id}`) }))}
          value={motive}
          onChange={setMotive}
        />
      </Section>
      <Section title="OnbChoiceList: notes and a tag">
        <OnbChoiceList
          a11yLabel={t('onboarding.rhythm.countTitle')}
          options={COUNTS.map((id) => ({
            id,
            label: t(`onboarding.rhythm.counts.${id}.label`),
            note: t(`onboarding.rhythm.counts.${id}.desc`),
            tag: id === 'c3' ? t('onboarding.rhythm.suggested') : undefined,
          }))}
          value={count}
          onChange={setCount}
        />
      </Section>

      <Section title={`OnbFooter (below): primary presses counted ${presses}`}>
        <Chips>
          <Chip label="secondary" on={secondary} onPress={() => setSecondary((v) => !v)} />
          <Chip label="link" on={link} onPress={() => setLink((v) => !v)} />
          <Chip label="note" on={note} onPress={() => setNote((v) => !v)} />
          <Chip label="noteAbove" on={noteAbove} onPress={() => setNoteAbove((v) => !v)} />
          <Chip label="busy" on={busy} onPress={() => setBusy((v) => !v)} />
          <Chip label="disabled" on={disabled} onPress={() => setDisabled((v) => !v)} />
        </Chips>
      </Section>

      <Section title="Keyboard: the footer rides above it">
        <TextInput
          style={styles.input}
          placeholder={t('onboarding.want.placeholder')}
          placeholderTextColor={tokens.text.dim}
          multiline
          maxLength={140}
          autoCapitalize="none"
        />
      </Section>

      <Section title="OnbErrorBoundary">
        <Chips>
          <Chip label="throw while rendering" on={false} onPress={() => setBoom(true)} />
        </Chips>
      </Section>
    </OnbScreen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Chips({ children }: { children: ReactNode }) {
  return <View style={styles.chips}>{children}</View>;
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    alignSelf: 'stretch',
    gap: tokens.space[3],
    paddingTop: tokens.space[4],
    borderTopWidth: 1,
    borderTopColor: tokens.border.divider,
  },
  sectionTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  caption: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    color: tokens.text.dim,
  },
  barBox: {
    gap: 2,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.space[2],
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.pill,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
  },
  chipOn: {
    borderColor: tokens.brand.violet,
    backgroundColor: `${tokens.brand.violet}33`,
  },
  chipText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  pressed: {
    opacity: 0.7,
  },
  input: {
    minHeight: 80,
    padding: tokens.space[3],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    color: tokens.text.hi,
    textAlignVertical: 'top',
  },
});
