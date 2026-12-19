import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import { useT } from '@/lib/i18n';
import { firstIncomplete, ONB_WANT_MAX } from '@/lib/onboarding/core/draft';
import { AREA_ORDER, type AreaId } from '@/lib/onboarding/core/types';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbAnswer } from '@/lib/onboarding/events';
import { areaLabel } from '@/lib/onboarding/format';
import { ARRIVAL_GUARD_MS, ONB_RESOLVER_HREF, onbHref, useOnbNav } from '@/lib/onboarding/nav';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { tokens } from '@/theme';

/** The counter shows from this many characters on. */
const COUNTER_FROM = 100;

/**
 * /comeco/want — screen 7, optional: for each chosen area, the ending of
 * "I want to be free to choose…", in the person's own words. One page per
 * area inside this one route. An empty field is a valid answer, and what is
 * kept is the ending only.
 *
 * This screen is never counted as seen and a skip is never reported: either
 * would give away the answer of screen 2.
 */
export default function OnbWantScreen() {
  const draft = useOnbDraft((s) => s.draft);

  if (!draft) return <Redirect href={ONB_RESOLVER_HREF} />;
  const missing = firstIncomplete(draft);
  if (missing === 'ratings' || missing === 'areas') {
    // The resolver would send a draft that stopped here straight back: go to the missing answer.
    return <Redirect href={draft.screen === 'want' ? onbHref(missing) : ONB_RESOLVER_HREF} />;
  }

  return <WantPages areas={AREA_ORDER.filter((a) => draft.norte.areas.includes(a))} />;
}

/** `areas` holds one or two areas. */
function WantPages({ areas }: { areas: AreaId[] }) {
  const { t } = useT();
  const [page, setPage] = useState(0);
  // What is on screen. The draft gets it on blur, on "continue" and on "back".
  const [texts, setTexts] = useState<Partial<Record<AreaId, string>>>(() => ({
    ...(useOnbDraft.getState().draft?.norte.want ?? {}),
  }));
  const turnedAt = useRef(0);
  // While typing, the footer keeps only its main button: on a small phone the
  // field would not fit between the title and a three-row footer over the keyboard.
  const typing = useKeyboardHeight() > 0;

  const index = Math.min(page, areas.length - 1);
  const area = areas[index];
  const text = texts[area] ?? '';

  const turnTo = (next: number) => {
    turnedAt.current = Date.now();
    setPage(next);
  };

  const commit = () => {
    const value = text.trim();
    if (value === (useOnbDraft.getState().draft?.norte.want[area] ?? '')) return;
    void useOnbDraft.getState().patch((d) => {
      const want = { ...d.norte.want };
      if (value.length > 0) want[area] = value;
      else delete want[area];
      return { ...d, norte: { ...d.norte, want } };
    });
  };

  // The back handler outlives a render; it reads the page as it is when pressed.
  const live = useRef({ commit, index, turnTo });
  useEffect(() => {
    live.current = { commit, index, turnTo };
  });
  const onBack = useCallback(() => {
    const now = live.current;
    now.commit();
    if (now.index === 0) return false;
    // First the previous area, then the previous screen.
    now.turnTo(now.index - 1);
    return true;
  }, []);
  const nav = useOnbNav('want', { onBack });

  const onContinue = () => {
    // The button does not move when the page turns: the second tap of a double tap is not an answer.
    if (Date.now() - turnedAt.current < ARRIVAL_GUARD_MS) return;
    commit();
    if (index < areas.length - 1) {
      turnTo(index + 1);
      return;
    }
    const want = useOnbDraft.getState().draft?.norte.want ?? {};
    if (areas.some((a) => (want[a] ?? '').length > 0)) onbAnswer('want', 'answered');
    nav.next();
  };

  const prompt = t('onboarding.want.prompt', { area: areaLabel(t, area) });
  const examples = [t(`onboarding.want.examples.${area}.a`), t(`onboarding.want.examples.${area}.b`)];
  const trimmed = text.trim();
  // An example never replaces the person's own words: only an empty field or the other example.
  const examplesOpen = trimmed.length === 0 || examples.includes(trimmed);

  return (
    <OnbScreen
      screen="want"
      eyebrow={
        areas.length > 1 ? t('onboarding.want.step', { index: index + 1, total: areas.length }) : undefined
      }
      title={t('onboarding.want.title')}
      onBack={nav.canGoBack || index > 0 ? nav.back : null}
      keyboard
      footer={
        <OnbFooter
          primary={{ label: t('onboarding.shared.continue'), onPress: onContinue }}
          note={typing ? undefined : t('onboarding.want.later')}
          // Leaves the screen; what was written on an earlier page stays.
          link={typing ? undefined : { label: t('onboarding.shared.skip'), onPress: nav.next }}
        />
      }
    >
      <View style={styles.block}>
        <Text style={styles.prompt}>{prompt}</Text>
        <TextInput
          style={styles.input}
          value={text}
          // One sentence: a line break typed or pasted becomes a space.
          onChangeText={(v) => setTexts((m) => ({ ...m, [area]: v.replace(/\r?\n/g, ' ') }))}
          onBlur={commit}
          placeholder={t('onboarding.want.placeholder')}
          placeholderTextColor={tokens.text.dim}
          accessibilityLabel={prompt}
          multiline
          numberOfLines={4}
          maxLength={ONB_WANT_MAX}
          autoCapitalize="none"
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          textAlignVertical="top"
        />
        {text.length >= COUNTER_FROM ? (
          <Text style={styles.counter}>
            {t('onboarding.want.counter', { used: text.length, max: ONB_WANT_MAX })}
          </Text>
        ) : null}
        <Text style={styles.small}>{t('onboarding.want.privacy')}</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.small}>{t('onboarding.want.examplesLabel')}</Text>
        {examples.map((example) => (
          <Pressable
            key={example}
            onPress={() => setTexts((m) => ({ ...m, [area]: example }))}
            disabled={!examplesOpen}
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.a11y.example', { text: example })}
            accessibilityState={{ disabled: !examplesOpen }}
            style={({ pressed }) => [
              styles.chip,
              trimmed === example && styles.chipOn,
              pressed && styles.pressed,
              !examplesOpen && styles.off,
            ]}
          >
            <Text style={styles.chipText}>{example}</Text>
          </Pressable>
        ))}
      </View>
    </OnbScreen>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="want" {...props} />;
}

const styles = StyleSheet.create({
  block: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  prompt: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    lineHeight: 24,
    color: tokens.text.hi,
  },
  input: {
    minHeight: 104,
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[3],
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 16,
    lineHeight: 22,
    color: tokens.text.hi,
  },
  counter: {
    alignSelf: 'flex-end',
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.base,
  },
  small: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
    paddingHorizontal: tokens.space[4],
    paddingVertical: tokens.space[2],
  },
  chipOn: {
    borderColor: tokens.brand.violet,
  },
  pressed: {
    opacity: 0.85,
  },
  off: {
    opacity: 0.5,
  },
  chipText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 15,
    lineHeight: 21,
    color: tokens.text.base,
  },
});
