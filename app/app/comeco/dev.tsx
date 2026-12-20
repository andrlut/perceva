import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect, useRouter, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { DevSettings, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuthUser } from '@/lib/auth';
import { setLocale, useT } from '@/lib/i18n';
import { practiceById } from '@/lib/onboarding/core/catalog';
import { addDays, localDateKey } from '@/lib/onboarding/core/dates';
import { allEqual, closerArea, emptyDraft } from '@/lib/onboarding/core/draft';
import { canMarkToday, smallestMarkable, suggest } from '@/lib/onboarding/core/suggest';
import {
  AREA_ORDER,
  FLOW,
  SUBS_BY_AREA,
  type AreaId,
  type CountId,
  type MotiveId,
  type OnbDevice,
  type OnbDraft,
  type ScreenId,
} from '@/lib/onboarding/core/types';
import {
  clearDevOverrides,
  setDevOverride,
  useDevOverride,
  type DevAccountVariant,
  type DevNotifyOutcome,
  type DevSaveState,
} from '@/lib/onboarding/devOverrides';
import { ONB_DEVICE_KEY, ONB_DRAFT_KEY, ONB_EVENTS_KEY, useOnbDevice } from '@/lib/onboarding/device';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { ONBOARDING_V2_ENABLED } from '@/lib/onboarding/flags';
import { ONB_RESOLVER_HREF, onbHref } from '@/lib/onboarding/nav';
import { tokens } from '@/theme';

/**
 * /comeco/dev — the dev panel of the new onboarding (dev builds only): draft
 * presets, a jump to any screen, and the forced states that need a phone, a
 * session or a server answer, so every screen can be photographed on web.
 *
 * Outside `__DEV__` the route is inert: it renders a redirect, and the
 * overrides it writes answer null. The guard is a wrapper, so no hook ever
 * follows an early return. Opening this route is also what keeps the gate
 * inside the flow for the rest of the JS session (`devForce`).
 *
 * It imports no onboarding component on purpose (the component gallery is
 * its own route, /comeco/dev-components). The captions are for developers
 * and are not translated; the answers it writes use the real texts.
 */
export default function Dev() {
  return __DEV__ ? <DevPanel /> : <Redirect href="/" />;
}

type Ratings = Record<AreaId, number>;
type Post = NonNullable<OnbDevice['post']>;

const MIXED: Ratings = { health: 2.5, body: 1.5, mind: 3.5, wealth: 2, bonds: 5, craft: 1 };
const BODY_LOWEST: Ratings = { health: 2.5, body: 1, mind: 3.5, wealth: 2, bonds: 5, craft: 2 };
const EQUAL: Ratings = { health: 3, body: 3, mind: 3, wealth: 3, bonds: 3, craft: 3 };
const ZEROS: Ratings = { health: 0, body: 0, mind: 0, wealth: 0, bonds: 0, craft: 0 };

interface DraftOptions {
  screen: ScreenId;
  motive?: MotiveId;
  ratings?: Ratings;
  fromSite?: boolean;
  /** Default: the first sub-area of the lowest area (none on the short path or with six equal ratings). */
  closer?: OnbDraft['closer'];
  /** Default: the lowest area. */
  areas?: AreaId[];
  want?: Partial<Record<AreaId, string>>;
  count?: CountId;
  ticked?: 'all' | 'none';
  vote?: 'done' | 'none';
}

/** A complete draft, as the flow itself would have written it up to `screen`. */
function buildDraft(o: DraftOptions, now: Date): OnbDraft {
  const ratings = o.ratings ?? MIXED;
  const motive = o.motive ?? 'plan';
  const lowest = closerArea(ratings);
  const closer =
    o.closer !== undefined
      ? o.closer
      : motive !== 'looking' && !allEqual(ratings)
        ? { area: lowest, choice: SUBS_BY_AREA[lowest][0] }
        : null;
  const areas = o.areas ?? [lowest];
  const count = o.count ?? 3;
  const offered = suggest({ ratings, closer, norteAreas: areas, count }).map((s) => s.id);
  const ticked = o.ticked === 'none' ? [] : offered;
  const first = smallestMarkable(ticked, now.getDay()) ?? ticked[0];
  const vote: OnbDraft['vote'] =
    o.vote === 'done' && first
      ? { outcome: 'done', templateId: first, completedAt: now.toISOString(), localDate: localDateKey(now) }
      : o.vote === 'none'
        ? { outcome: 'none' }
        : null;
  return {
    ...emptyDraft(now.toISOString()),
    screen: o.screen,
    fromSite: o.fromSite ?? false,
    motive,
    ratings,
    closer,
    // Targets are filled by the draft's own rules (today + 1).
    norte: { areas, targets: {}, want: o.want ?? {} },
    rhythm: 'early',
    count,
    plan: { offered, ticked },
    vote,
  };
}

/**
 * One practice with fixed weekdays that cannot be marked today. On a
 * Wednesday both of them can, so the forced date moves to Thursday (the vote
 * screen reads the forced date for its weekday).
 */
function wrongDay(now: Date): { options: DraftOptions; today: string | null } {
  const strength = practiceById('movement_strength_3x');
  const sport = practiceById('play_sport_1h');
  const weekday = now.getDay();
  const useSport = !!strength && canMarkToday(strength, weekday) && !!sport && !canMarkToday(sport, weekday);
  const bothOpen = !!strength && canMarkToday(strength, weekday) && !useSport;
  const options: DraftOptions = useSport
    ? { screen: 'vote', ratings: MIXED, closer: { area: 'craft', choice: 'play' }, areas: ['craft'], count: 1 }
    : { screen: 'vote', ratings: BODY_LOWEST, closer: { area: 'body', choice: 'strength' }, areas: ['body'], count: 1 };
  return { options, today: bothOpen ? localDateKey(addDays(now, 1)) : null };
}

interface Preset {
  label: string;
  options: DraftOptions;
}

const PRESETS: readonly Preset[] = [
  { label: 'Full path', options: { screen: 'vote' } },
  { label: 'Short path (just looking)', options: { screen: 'vote', motive: 'looking' } },
  { label: 'Six equal ratings', options: { screen: 'mirror', ratings: EQUAL } },
  { label: 'All zero', options: { screen: 'mirror', ratings: ZEROS } },
  { label: 'From the site', options: { screen: 'welcome', fromSite: true } },
  { label: 'One chosen area', options: { screen: 'areas' } },
  { label: 'Count 1', options: { screen: 'result', count: 1 } },
  { label: 'Count 3', options: { screen: 'result', count: 3 } },
  { label: 'Count 5', options: { screen: 'result', count: 5 } },
  { label: 'Nothing ticked', options: { screen: 'result', ticked: 'none' } },
  { label: 'Voted', options: { screen: 'vote', vote: 'done' } },
  { label: 'None today', options: { screen: 'vote', vote: 'none' } },
];

const ACCOUNT_VARIANTS: readonly { label: string; value: DevAccountVariant }[] = [
  { label: 'iPhone + Apple', value: 'iosApple' },
  { label: 'iPhone, no Apple', value: 'ios' },
  { label: 'Android', value: 'android' },
  { label: 'Web', value: 'web' },
];

const SAVE_STATES: readonly { label: string; value: DevSaveState }[] = [
  { label: 'progress', value: { state: 'progress' } },
  { label: 'done, credited', value: { state: 'done', pay: 'credited' } },
  { label: 'done, not credited', value: { state: 'done', pay: 'notCredited' } },
  { label: 'done, no vote', value: { state: 'done', pay: 'none' } },
  { label: 'offline', value: { state: 'offline' } },
  { label: 'offline + later', value: { state: 'offline', later: true } },
  { label: 'error', value: { state: 'error' } },
  { label: 'error + later', value: { state: 'error', later: true } },
  { label: 'existing', value: { state: 'existing' } },
  { label: 'keep confirm', value: { state: 'keepConfirm' } },
  { label: 'updated, credited', value: { state: 'updated', pay: 'credited' } },
  { label: 'updated, not credited', value: { state: 'updated', pay: 'notCredited' } },
  { label: 'updated, no vote', value: { state: 'updated', pay: 'none' } },
];

const NOTIFY_OUTCOMES: readonly DevNotifyOutcome[] = ['ask', 'on', 'declined', 'refusedIos', 'refusedAndroid'];

const MOTIVES: readonly (MotiveId | null)[] = [null, 'plan', 'quitApps', 'understand', 'behind', 'looking'];

/** Before the Letter opens, inside the season, its last day, after it. */
const DATES: readonly string[] = ['2026-12-19', '2026-12-25', '2027-01-31', '2027-02-15'];

function sameSave(a: DevSaveState | null, b: DevSaveState): boolean {
  return !!a && a.state === b.state && a.pay === b.pay && !!a.later === !!b.later;
}

function DevPanel() {
  const router = useRouter();
  const { t, locale } = useT();
  const { userId } = useAuthUser();
  const device = useOnbDevice((s) => s.device);
  const draft = useOnbDraft((s) => s.draft);
  const account = useDevOverride('account');
  const save = useDevOverride('save');
  const notify = useDevOverride('notify');
  const post = useDevOverride('post');
  const today = useDevOverride('today');

  const [motive, setMotive] = useState<MotiveId | null>('plan');
  const [voted, setVoted] = useState(true);
  const [kept, setKept] = useState<boolean | null>(null);
  const [opensTomorrow, setOpensTomorrow] = useState(true);
  const [voteDropped, setVoteDropped] = useState(false);

  const go = (screen: ScreenId) => router.replace(onbHref(screen));

  /** Replaces the draft in ONE write, so the draft's reset rules keep the list as given. */
  const writeDraft = async (options: DraftOptions, forcedDay?: string | null) => {
    const built = buildDraft(options, new Date());
    const store = useOnbDraft.getState();
    await store.load();
    await store.reset();
    await store.start();
    await store.patch(() => built);
    if (forcedDay !== undefined) setDevOverride('today', forcedDay);
    go(options.screen);
  };

  const twoAreas = (): DraftOptions => ({
    screen: 'want',
    areas: ['body', 'craft'],
    want: {
      body: t('onboarding.want.examples.body.a'),
      craft: t('onboarding.want.examples.craft.a'),
    },
  });

  const openPost = (screen: Post['screen']) => {
    const forced: Post = {
      uid: userId ?? 'dev',
      screen,
      motive,
      voted,
      kept,
      // The first chosen area of the presets; none when the account's data was kept.
      area: kept === true ? null : 'craft',
      opensTomorrow,
      voteDropped,
    };
    setDevOverride('post', forced);
    go(screen);
  };

  /** Deletes the three device keys, then reloads: the stores keep their own copy in memory. */
  const wipe = async () => {
    clearDevOverrides();
    await AsyncStorage.multiRemove([ONB_DEVICE_KEY, ONB_DRAFT_KEY, ONB_EVENTS_KEY]);
    if (Platform.OS === 'web') (globalThis as { location?: { reload(): void } }).location?.reload();
    else DevSettings.reload();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.h1} accessibilityRole="header">
          Onboarding dev panel
        </Text>
        <Text style={styles.note}>
          {`flag ${ONBOARDING_V2_ENABLED ? 'on' : 'off'} · session ${userId ? 'yes' : 'no'} · variant ${device?.variant ?? 'none'} · hadSession ${device ? String(device.hadSession) : '?'}`}
        </Text>
        <Text style={styles.note}>
          {`draft ${draft ? `at ${draft.screen}${draft.account.uid ? ', bound' : ''}` : 'none'} · saved ${device?.saved?.outcome ?? 'no'} · post ${device?.post?.screen ?? 'no'}`}
        </Text>

        <Section title="Draft presets (each replaces the draft and jumps)">
          {PRESETS.map((p) => (
            <Chip key={p.label} label={p.label} onPress={() => void writeDraft(p.options)} />
          ))}
          <Chip label="Two areas with sentences" onPress={() => void writeDraft(twoAreas())} />
          <Chip
            label="Fixed weekday, wrong day"
            onPress={() => {
              const w = wrongDay(new Date());
              void writeDraft(w.options, w.today);
            }}
          />
        </Section>

        <Section title="Jump to a screen with the current draft">
          <Chip label="resolver" onPress={() => router.replace(ONB_RESOLVER_HREF)} />
          {FLOW.map((s) => (
            <Chip key={s} label={s} selected={draft?.screen === s} onPress={() => go(s)} />
          ))}
        </Section>

        <Section title="Account screen: forced platform">
          <Chip label="real" selected={account === null} onPress={() => setDevOverride('account', null)} />
          {ACCOUNT_VARIANTS.map((v) => (
            <Chip
              key={v.value}
              label={v.label}
              selected={account === v.value}
              onPress={() => setDevOverride('account', v.value)}
            />
          ))}
        </Section>

        <Section title="Save screen: forced state (no session, no request)">
          <Chip label="real" selected={save === null} onPress={() => setDevOverride('save', null)} />
          {SAVE_STATES.map((s) => (
            <Chip
              key={s.label}
              label={s.label}
              selected={sameSave(save, s.value)}
              onPress={() => {
                setDevOverride('save', s.value);
                go('save');
              }}
            />
          ))}
        </Section>

        <Section title="Mood and closing: forced record">
          <Row label="motive">
            {MOTIVES.map((m) => (
              <Chip key={m ?? 'none'} label={m ?? 'none'} selected={motive === m} onPress={() => setMotive(m)} />
            ))}
          </Row>
          <Row label="voted">
            <Chip label="yes" selected={voted} onPress={() => setVoted(true)} />
            <Chip label="no" selected={!voted} onPress={() => setVoted(false)} />
          </Row>
          <Row label="account">
            <Chip label="new" selected={kept === null} onPress={() => setKept(null)} />
            <Chip label="kept" selected={kept === true} onPress={() => setKept(true)} />
            <Chip label="updated" selected={kept === false} onPress={() => setKept(false)} />
          </Row>
          <Row label="opens tomorrow">
            <Chip label="yes" selected={opensTomorrow} onPress={() => setOpensTomorrow(true)} />
            <Chip label="no" selected={!opensTomorrow} onPress={() => setOpensTomorrow(false)} />
          </Row>
          <Row label="vote dropped">
            <Chip label="no" selected={!voteDropped} onPress={() => setVoteDropped(false)} />
            <Chip label="yes" selected={voteDropped} onPress={() => setVoteDropped(true)} />
          </Row>
          <Chip label="Open mood" onPress={() => openPost('mood')} />
          <Chip label="Open closing" onPress={() => openPost('closing')} />
          <Chip label="real" selected={post === null} onPress={() => setDevOverride('post', null)} />
        </Section>

        <Section title="Forced date (seasonal texts, Letter row, weekday of the vote)">
          <Chip label="real" selected={today === null} onPress={() => setDevOverride('today', null)} />
          {DATES.map((d) => (
            <Chip key={d} label={d} selected={today === d} onPress={() => setDevOverride('today', d)} />
          ))}
        </Section>

        <Section title="Notification question: forced outcome (rendered even on web)">
          <Chip label="real" selected={notify === null} onPress={() => setDevOverride('notify', null)} />
          {NOTIFY_OUTCOMES.map((n) => (
            <Chip key={n} label={n} selected={notify === n} onPress={() => setDevOverride('notify', n)} />
          ))}
        </Section>

        <Section title="Language (theme follows the browser: switch the emulated scheme, then reload)">
          <Chip label="pt" selected={locale === 'pt'} onPress={() => void setLocale('pt')} />
          <Chip label="en" selected={locale === 'en'} onPress={() => void setLocale('en')} />
        </Section>

        <Section title="More">
          <Chip label="Component page" onPress={() => router.replace('/comeco/dev-components' as Href)} />
          <Chip label="Clear forced states" onPress={clearDevOverrides} />
          <Chip label="Reset: delete the three onboarding keys and reload" onPress={() => void wipe()} />
        </Section>

        <Text style={styles.note}>{`areas: ${AREA_ORDER.join(', ')}`}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.h2} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

function Chip({ label, onPress, selected = false }: { label: string; onPress: () => void; selected?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && styles.pressed]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  content: { padding: tokens.space[4], gap: tokens.space[4] },
  h1: { fontFamily: 'Manrope_800ExtraBold', fontSize: 20, color: tokens.text.hi },
  h2: { fontFamily: 'Manrope_700Bold', fontSize: 14, color: tokens.text.hi },
  note: { fontFamily: 'Manrope_500Medium', fontSize: 12, lineHeight: 17, color: tokens.text.base },
  section: { gap: tokens.space[2] },
  row: { width: '100%', gap: tokens.space[1] },
  rowLabel: { fontFamily: 'Manrope_600SemiBold', fontSize: 12, color: tokens.text.base },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space[2] },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
    borderColor: tokens.text.base,
  },
  chipOn: { backgroundColor: tokens.text.hi, borderColor: tokens.text.hi },
  chipText: { fontFamily: 'Manrope_600SemiBold', fontSize: 13, color: tokens.text.hi },
  chipTextOn: { color: tokens.bg.deep },
  pressed: { opacity: 0.7 },
});
