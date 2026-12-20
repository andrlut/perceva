import { Ionicons } from '@expo/vector-icons';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { Redirect, type ErrorBoundaryProps } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { OnbErrorBoundary } from '@/components/onboarding/OnbErrorBoundary';
import { OnbFooter } from '@/components/onboarding/OnbFooter';
import { OnbScreen } from '@/components/onboarding/OnbScreen';
import {
  OnbSecondaryButton,
  OnbSubtitle,
  OnbTextButton,
  OnbTitle,
} from '@/components/tour/OnboardingKit';
import { useSession } from '@/lib/auth';
import { useT } from '@/lib/i18n';
import { firstIncomplete, isSaveable } from '@/lib/onboarding/core/draft';
import { useDevOverride, type DevSaveState } from '@/lib/onboarding/devOverrides';
import { useOnbDevice } from '@/lib/onboarding/device';
import { useOnbDraft } from '@/lib/onboarding/draft';
import { onbAccount } from '@/lib/onboarding/events';
import { isFreshAccount } from '@/lib/onboarding/gate';
import { ONB_RESOLVER_HREF, onbHref, useOnbNav } from '@/lib/onboarding/nav';
import {
  applyOnboarding,
  bindDraftTo,
  finalizeSave,
  leaveForAnotherAccount,
  savePay,
} from '@/lib/onboarding/save';
import { tokens } from '@/theme';

type Mode = 'new' | 'update';
type Pay = 'credited' | 'notCredited' | 'none';

/** What the screen shows. `progress` is on screen exactly while the one request is in flight. */
type SaveView =
  | { state: 'progress' }
  | { state: 'done' | 'updated'; pay: Pay; xp: number; coins: number }
  /** `mode`: the mode of the call that failed; "try again" repeats it. */
  | { state: 'offline' | 'error'; mode: Mode }
  | { state: 'existing' }
  | { state: 'keepConfirm' };

type Busy = 'later' | 'keep' | 'leave' | null;

/** Dev panel only: sample amounts for the forced "credited" states. */
const DEV_PAY = { xp: 10, coins: 5 };

function fromForced(forced: DevSaveState): SaveView {
  switch (forced.state) {
    case 'done':
    case 'updated':
      return { state: forced.state, pay: forced.pay ?? 'none', ...DEV_PAY };
    case 'offline':
    case 'error':
      return { state: forced.state, mode: 'new' };
    default:
      return { state: forced.state };
  }
}

/**
 * One call to the server and its bookkeeping. Returns what to show next, or
 * null when the draft is not this account's (the caller then leaves the flow).
 */
async function attempt(userId: string, mode: Mode, queryClient: QueryClient): Promise<SaveView | null> {
  // Every server call and every record is made for the account the draft is bound to.
  if (!(await bindDraftTo(userId))) return null;
  const draft = useOnbDraft.getState().draft;
  if (!draft) return null;

  const outcome = await applyOnboarding(draft, mode);
  if (outcome.kind === 'ok') {
    await finalizeSave({ kind: 'ok', mode, outcome }, queryClient);
    const paid = outcome.result.completion;
    return {
      state: mode === 'update' ? 'updated' : 'done',
      pay: savePay(outcome),
      xp: paid?.xp_granted ?? 0,
      coins: paid?.coins_granted ?? 0,
    };
  }
  if (outcome.kind === 'existing') {
    await finalizeSave({ kind: 'existing' }, queryClient);
    return { state: 'existing' };
  }
  // A code starting with `onb_client_` means the call was never made: not a failed attempt.
  const neverSent = outcome.kind === 'error' && (outcome.code ?? '').startsWith('onb_client_');
  if (!neverSent) await finalizeSave({ kind: 'failed' }, queryClient);
  return { state: outcome.kind, mode };
}

/**
 * /comeco/save: the save step. It runs when a session meets a draft that is
 * complete: one request writes the answers kept on the phone into the
 * account, all or nothing. No back (a request is in flight or a choice is
 * required), no fake loading, and nothing is ever paid or dropped in silence.
 */
export default function SaveScreen() {
  const queryClient = useQueryClient();
  const nav = useOnbNav('save');
  const { user, isLoading } = useSession();
  const draftStatus = useOnbDraft((s) => s.status);
  const draft = useOnbDraft((s) => s.draft);
  const deviceStatus = useOnbDevice((s) => s.status);
  const device = useOnbDevice((s) => s.device);
  const forced = useDevOverride('save');

  const [view, setView] = useState<SaveView | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  /** "Usar outra conta" was pressed: the sign-out that follows is the gate's to handle. */
  const [leaving, setLeaving] = useState(false);
  /** The draft turned out to belong to another account. */
  const [gone, setGone] = useState(false);
  const started = useRef(false);

  const userId = user?.id ?? null;
  // From the session, never from the last button pressed (that may be a sheet the person cancelled).
  const provider = user?.app_metadata?.provider;
  const method = provider === 'apple' ? 'apple' : provider === 'google' ? 'google' : 'email';
  const existingAccount = !isFreshAccount(user?.created_at ?? null, user?.last_sign_in_at ?? null);

  const ready = !isLoading && draftStatus === 'ready' && deviceStatus === 'ready';
  const mine = !!draft && (draft.account.uid === null || draft.account.uid === userId);
  const canStart = !forced && ready && userId !== null && !!draft && mine && isSaveable(draft);

  useEffect(() => {
    if (!canStart || userId === null || started.current) return;
    started.current = true;
    void (async () => {
      // Binding first, before anything else.
      if (!(await bindDraftTo(userId))) {
        setGone(true);
        return;
      }
      onbAccount(method, existingAccount);
      const bound = useOnbDraft.getState().draft;
      // The server already said this account has data: straight to the choice.
      if (bound?.save.existing) {
        setView({ state: 'existing' });
        return;
      }
      // "Later" was chosen before and the gate brought the person back: ask, do not send by itself.
      if (bound?.save.deferred) {
        setView({ state: 'error', mode: 'new' });
        return;
      }
      setView({ state: 'progress' });
      // The first call is always `new`; `update` is only ever the person's choice.
      const next = await attempt(userId, 'new', queryClient);
      if (next) setView(next);
      else setGone(true);
    })();
  }, [canStart, userId, method, existingAccount, queryClient]);

  const send = async (mode: Mode) => {
    if (forced || userId === null) return;
    setView({ state: 'progress' });
    const next = await attempt(userId, mode, queryClient);
    if (next) setView(next);
    else setGone(true);
  };

  const later = async () => {
    if (forced || userId === null || busy) return;
    setBusy('later');
    if (await bindDraftTo(userId)) await finalizeSave({ kind: 'later' }, queryClient);
    // Recorded: the gate stamps the old tour as skipped and opens the app. Not recorded: stay usable.
    if (!useOnbDraft.getState().draft?.save.deferred) setBusy(null);
  };

  const confirmKeep = async () => {
    if (forced || userId === null || busy) return;
    setBusy('keep');
    if (!(await bindDraftTo(userId))) {
      setGone(true);
      return;
    }
    // Nothing is sent to the server. The last two screens still show.
    await finalizeSave({ kind: 'keep' }, queryClient);
    nav.next();
  };

  const leave = async () => {
    if (forced || busy) return;
    setLeaving(true);
    setBusy('leave');
    await leaveForAnotherAccount();
    setBusy(null);
  };

  const shown = forced ? fromForced(forced) : view;
  const showLater = forced ? !!forced.later : (draft?.save.failures ?? 0) >= 2 || !!draft?.save.deferred;

  if (!forced) {
    if (!ready) return <View style={styles.blank} />;
    if (gone) return <Redirect href="/" />;
    if (userId === null) {
      return leaving ? <View style={styles.blank} /> : <Redirect href={onbHref('account')} />;
    }
    if (draft) {
      // The draft belongs to another account: it is neither shown, sent nor deleted here.
      if (!mine) return <Redirect href="/" />;
      // Never the resolver here: both use `firstIncomplete`, so they cannot bounce a draft between them.
      if (!isSaveable(draft)) return <Redirect href={onbHref(firstIncomplete(draft) ?? 'welcome')} />;
    } else if (view === null) {
      // Opened without a draft: the last screens if the save already happened, else the resolver.
      const post = device?.post && device.post.uid === userId ? device.post : null;
      return <Redirect href={post ? onbHref(post.screen) : ONB_RESOLVER_HREF} />;
    }
  }

  return (
    <SaveBody
      view={shown}
      busy={busy}
      showLater={showLater}
      onContinue={nav.next}
      onRetry={() => void send(shown && (shown.state === 'offline' || shown.state === 'error') ? shown.mode : 'new')}
      onLater={() => void later()}
      onKeep={() => {
        if (!forced && !busy) setView({ state: 'keepConfirm' });
      }}
      onKeepYes={() => void confirmKeep()}
      onKeepNo={() => {
        if (!forced && !busy) setView({ state: 'existing' });
      }}
      onUpdate={() => {
        if (!busy) void send('update');
      }}
      onLeave={() => void leave()}
    />
  );
}

interface BodyProps {
  view: SaveView | null;
  busy: Busy;
  showLater: boolean;
  onContinue: () => void;
  onRetry: () => void;
  onLater: () => void;
  onKeep: () => void;
  onKeepYes: () => void;
  onKeepNo: () => void;
  onUpdate: () => void;
  onLeave: () => void;
}

function SaveBody({
  view,
  busy,
  showLater,
  onContinue,
  onRetry,
  onLater,
  onKeep,
  onKeepYes,
  onKeepNo,
  onUpdate,
  onLeave,
}: BodyProps) {
  const { t } = useT();
  const reduceMotion = useReducedMotion();

  const state = view?.state ?? null;
  const headline =
    state === 'progress'
      ? t('onboarding.save.progress')
      : state === 'done'
        ? t('onboarding.save.done')
        : state === 'updated'
          ? t('onboarding.save.existing.updated')
          : state === 'offline'
            ? t('onboarding.save.error.offlineTitle')
            : state === 'error'
              ? t('onboarding.save.error.title')
              : state === 'existing'
                ? t('onboarding.save.existing.title')
                : state === 'keepConfirm'
                  ? t('onboarding.save.existing.keepConfirmTitle')
                  : '';

  // The screen changes state without moving: say the new headline to screen readers.
  useEffect(() => {
    if (Platform.OS === 'web' || headline === '') return;
    AccessibilityInfo.announceForAccessibility(headline);
  }, [headline]);

  let body: ReactNode = null;
  let footer: ReactNode = null;

  if (view?.state === 'progress') {
    body = (
      <View style={styles.center}>
        {/* The system spinner is the screen's only motion; it stands still with reduced motion. */}
        <ActivityIndicator
          size="large"
          color={tokens.brand.violet}
          animating={!reduceMotion}
          hidesWhenStopped={false}
        />
        <OnbTitle>{headline}</OnbTitle>
        <OnbSubtitle>{t('onboarding.save.progressNote')}</OnbSubtitle>
      </View>
    );
  } else if (view?.state === 'done' || view?.state === 'updated') {
    body = (
      <View style={styles.center}>
        <View
          style={styles.doneMark}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Ionicons name="checkmark" size={30} color={tokens.semantic.coinInk} />
        </View>
        <OnbTitle>{headline}</OnbTitle>
        {/* The server's numbers, never the preview. A vote it did not pay is said, not hidden. */}
        {view.pay === 'credited' ? (
          <OnbSubtitle>{t('onboarding.save.credited', { xp: view.xp, coins: view.coins })}</OnbSubtitle>
        ) : view.pay === 'notCredited' ? (
          <OnbSubtitle>{t('onboarding.save.notCredited')}</OnbSubtitle>
        ) : null}
      </View>
    );
    footer = <OnbFooter primary={{ label: t('onboarding.shared.continue'), onPress: onContinue }} />;
  } else if (view?.state === 'offline' || view?.state === 'error') {
    const offline = view.state === 'offline';
    body = (
      <View style={styles.center}>
        <OnbTitle>{headline}</OnbTitle>
        <OnbSubtitle>
          {t(offline ? 'onboarding.save.error.offlineBody' : 'onboarding.save.error.body')}
        </OnbSubtitle>
      </View>
    );
    footer = (
      <View style={styles.footerStack}>
        <OnbFooter
          primary={{
            label: t('onboarding.save.error.retry'),
            icon: 'refresh',
            onPress: onRetry,
            disabled: busy !== null,
          }}
          secondary={
            showLater
              ? {
                  label: t('onboarding.save.error.later'),
                  onPress: onLater,
                  busy: busy === 'later',
                  disabled: busy !== null,
                }
              : undefined
          }
        />
        {showLater ? <Text style={styles.footNote}>{t('onboarding.save.error.laterNote')}</Text> : null}
      </View>
    );
  } else if (view?.state === 'existing') {
    body = (
      <View style={styles.top}>
        <View style={styles.header}>
          <OnbTitle>{headline}</OnbTitle>
          <OnbSubtitle>{t('onboarding.save.existing.body')}</OnbSubtitle>
        </View>
        {/* Two choices of equal weight: nothing is pre-selected and there is no default button. */}
        <ChoiceCard
          title={t('onboarding.save.existing.keep')}
          desc={t('onboarding.save.existing.keepDesc')}
          onPress={onKeep}
          disabled={busy !== null}
        />
        <ChoiceCard
          title={t('onboarding.save.existing.update')}
          desc={t('onboarding.save.existing.updateDesc')}
          onPress={onUpdate}
          disabled={busy !== null}
        />
        {/* Signed in to the wrong account: nothing was written to it, the answers stay on the phone. */}
        <OnbTextButton
          label={t('onboarding.welcome.otherAccount')}
          onPress={onLeave}
          busy={busy === 'leave'}
          disabled={busy !== null}
        />
      </View>
    );
  } else if (view?.state === 'keepConfirm') {
    body = (
      <View style={styles.top}>
        <View style={styles.card}>
          <Text style={styles.cardTitle} accessibilityRole="header">
            {headline}
          </Text>
          <Text style={styles.cardDesc}>{t('onboarding.save.existing.keepConfirmBody')}</Text>
          <View style={styles.confirmButtons}>
            <OnbSecondaryButton
              label={t('onboarding.save.existing.keepConfirmYes')}
              onPress={onKeepYes}
              busy={busy === 'keep'}
              disabled={busy !== null}
            />
            <OnbSecondaryButton
              label={t('onboarding.save.existing.keepConfirmNo')}
              onPress={onKeepNo}
              disabled={busy !== null}
            />
          </View>
        </View>
      </View>
    );
  }

  return (
    <OnbScreen screen="save" onBack={null} footer={footer}>
      {Platform.OS === 'web' ? (
        <Text style={styles.srOnly} aria-live="polite">
          {headline}
        </Text>
      ) : null}
      {body}
    </OnbScreen>
  );
}

function ChoiceCard({
  title,
  desc,
  onPress,
  disabled,
}: {
  title: string;
  desc: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, styles.cardRow, pressed && styles.pressed]}
    >
      <View style={styles.cardTexts}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardDesc}>{desc}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={tokens.text.mid} />
    </Pressable>
  );
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <OnbErrorBoundary screen="save" {...props} />;
}

const DONE_MARK = 56;

const styles = StyleSheet.create({
  blank: {
    flex: 1,
    backgroundColor: tokens.bg.base,
  },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space[3],
  },
  top: {
    alignSelf: 'stretch',
    gap: tokens.space[4],
  },
  header: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  doneMark: {
    width: DONE_MARK,
    height: DONE_MARK,
    borderRadius: DONE_MARK / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.semantic.coin,
  },
  card: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
    padding: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1.5,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.glass,
  },
  cardRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
  },
  cardTexts: {
    flex: 1,
    gap: tokens.space[1],
  },
  cardTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 17,
    lineHeight: 22,
    color: tokens.text.hi,
  },
  cardDesc: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.base,
  },
  confirmButtons: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
    marginTop: tokens.space[2],
  },
  pressed: {
    opacity: 0.85,
  },
  footerStack: {
    alignSelf: 'stretch',
    gap: tokens.space[2],
  },
  footNote: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 18,
    color: tokens.text.mid,
    textAlign: 'center',
  },
  // Read by screen readers, not drawn.
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
});
