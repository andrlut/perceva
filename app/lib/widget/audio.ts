import { pauseAppAudio, setWidgetAudioStopper } from '@/lib/audioSolo';
import { learningMediaUrl } from '@/lib/learningMedia';

import type { WidgetAudio } from './model';

/**
 * Widget "Hoje" — the audio of Aprender, played from the home screen with the
 * app closed.
 *
 * What makes that possible is the audio library's media service (a
 * foreground service with the usual media notification): while it runs, the
 * phone keeps this process and its sound alive with no screen. Two rules of
 * Android shape everything here:
 *
 *   1. A service like that may only be started from the background for a few
 *      seconds after the person touched the widget. So asking for it is the
 *      FIRST thing a "listen" tap does — before the widget's own code is even
 *      loaded (see ./gate) — and when the phone still says no (a very slow
 *      cold start), the caller falls back to opening the app.
 *   2. Outside a widget event the JS timers stand still. Nothing here waits
 *      on a timer except `listenStarted` and `stopAudio`, which the events
 *      await; what happens later (paused from the notification, the track
 *      ending) arrives as the player's own events, which need no timer.
 *
 * The player lives in this module: it dies with the process, and so does
 * everything known about it — nothing of it is saved.
 *
 * expo-audio is only `require`d when something is played: its JS reaches for
 * the native module as it loads. Style-free imports only (index.js).
 */

type AudioLib = typeof import('expo-audio');
type Player = import('expo-audio').AudioPlayer;
type Status = import('expo-audio').AudioStatus;

interface Live {
  slug: string;
  title: string;
  path: string;
  player: Player;
  sub: { remove: () => void } | null;
  phase: WidgetAudio['phase'];
  /** Sound has come out of this player at least once. */
  heard: boolean;
  /** The file could not be loaded. */
  failed: boolean;
  startedAt: number;
  /** When the media service was last asked for. */
  armedAt: number;
  tappedAt: number;
  pausedAt: number | null;
}

let live: Live | null = null;
let modeAsked = false;
let listener: (() => void) | null = null;

/** Two taps this close are one gesture. */
const TAP_GUARD_MS = 700;
/** While a track that was just asked for is still loading, another tap on
 *  it is taken as the same gesture for this long: on a cold start the two
 *  halves of a double tap are handled seconds apart, and the second one
 *  would pause what the first has not even started. (The ✕ still stops it.) */
const LOADING_GUARD_MS = 3_000;
/** A player in the "idle" state this long after it was made has given up on
 *  its file: the library reports no error, only that state. */
const IDLE_MEANS_DEAD_MS = 1_500;
/** Paused this long, the player is let go (and its notification with it). */
const PAUSED_LINGER_MS = 10 * 60_000;
/** The library must not be told to drop a player right after its service was
 *  asked for: the service would come up holding a player that is gone. */
const RELEASE_AFTER_ARM_MS = 1_200;
/** Between asking for the service and asking for sound: the phone only gives
 *  the audio focus to an app whose service is already up. */
const PLAY_AFTER_ARM_MS = 500;

const CONTROLS = { showSeekForward: true, showSeekBackward: true } as const;

/** Called (with no arguments, possibly with no widget event behind it) when
 *  what `currentAudio` answers has changed on its own. */
export function setAudioListener(fn: (() => void) | null): void {
  listener = fn;
}

function changed(): void {
  try {
    listener?.();
  } catch {
    // Drawing is the caller's business; the sound goes on.
  }
}

export function currentAudio(): WidgetAudio | null {
  return live ? { slug: live.slug, title: live.title, path: live.path, phase: live.phase } : null;
}

export interface ListenRequest {
  slug: string;
  path: string;
  title: string;
}

/**
 * What a tap asks for, checked: the data comes back through the launcher.
 * Only a path inside the app's own public media bucket is ever played.
 */
export function parseListenRequest(raw: unknown): ListenRequest | null {
  const data = raw as { slug?: unknown; path?: unknown; title?: unknown } | null | undefined;
  const slug = typeof data?.slug === 'string' ? data.slug : '';
  const path = typeof data?.path === 'string' ? data.path : '';
  if (!slug || !path || path.length > 300 || slug.length > 200) return null;
  // Relative, no way up, nothing a URL would read as something else.
  if (!/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/.test(path) || path.includes('..') || path.includes('//')) return null;
  const title = typeof data?.title === 'string' && data.title ? data.title.slice(0, 200) : slug;
  return { slug, path, title };
}

export type ListenOutcome =
  /** A new track: the service is up, the sound is on its way. */
  | 'starting'
  | 'paused'
  | 'resumed'
  /** The phone did not allow the service: nothing plays. */
  | 'blocked'
  /** Nothing to play with (bad request, no player). */
  | 'failed'
  /** The second half of a double tap. */
  | 'ignored';

/**
 * A tap on a material (or on the bar of the one playing): start it, or pause
 * / resume it when it is the one already here. Synchronous: everything up to
 * and including the request for the media service happens before this
 * returns.
 */
export function listenTap(raw: unknown): ListenOutcome {
  const request = parseListenRequest(raw);
  if (!request) return 'failed';
  const now = Date.now();
  // What the player is really doing first (an event may have been missed):
  // the tap pauses what plays and resumes what is paused. One paused for
  // long is NOT let go here — the person is asking for it right now.
  reviewAudio(now, false);
  const entry = live;
  if (entry && entry.slug === request.slug) {
    if (now - entry.tappedAt < TAP_GUARD_MS) return 'ignored';
    if (entry.phase === 'loading' && !entry.heard && now - entry.startedAt < LOADING_GUARD_MS) return 'ignored';
    entry.tappedAt = now;
    if (entry.phase === 'paused') return resume(entry, now);
    pause(entry, now);
    return 'paused';
  }
  // Another track takes over (when its service is allowed: otherwise the one
  // playing goes on). The new one's service request comes before anything
  // else; the old player is let go right after it.
  return start(request, now);
}

function metadata(entry: { title: string }) {
  return { title: entry.title, artist: 'Perceva' };
}

function start(request: ListenRequest, now: number): ListenOutcome {
  let lib: AudioLib;
  let player: Player;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    lib = require('expo-audio') as AudioLib;
    player = lib.createAudioPlayer({ uri: learningMediaUrl(request.path) }, { updateInterval: 10_000 });
  } catch {
    return 'failed';
  }
  try {
    // The media service (see the note at the top). Throws when the phone
    // does not allow it from the background any more.
    player.setActiveForLockScreen(true, metadata(request), CONTROLS);
  } catch {
    drop(player);
    return 'blocked';
  }

  // One sound at a time: the app's own player, and whatever was here.
  pauseAppAudio();
  const previous = live;
  const entry: Live = {
    ...request,
    player,
    sub: null,
    phase: 'loading',
    heard: false,
    failed: false,
    startedAt: now,
    armedAt: now,
    tappedAt: now,
    pausedAt: null,
  };
  live = entry;
  if (previous) void release(previous);
  setWidgetAudioStopper(() => {
    void stopAudio();
    changed();
  });
  try {
    entry.sub = player.addListener('playbackStatusUpdate', (status) => onStatus(entry, status));
  } catch {
    // Without events the next widget event reads the player itself.
  }
  if (!modeAsked) {
    modeAsked = true;
    // Without this the library pauses every player when the app, opened
    // meanwhile, goes to the background. Once per process: the call also
    // resets where the phone routes sound.
    lib.setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true }).catch(() => {
      modeAsked = false;
    });
  }
  return 'starting';
}

function pause(entry: Live, now: number): void {
  try {
    entry.player.pause();
  } catch {
    // Gone: the next review lets it go.
  }
  entry.phase = 'paused';
  entry.pausedAt = now;
}

function resume(entry: Live, now: number): ListenOutcome {
  try {
    // Asked for again on every resume: the service may be gone by now
    // (closing the app from the recents list ends it), and sound without it
    // does not last.
    entry.player.setActiveForLockScreen(true, metadata(entry), CONTROLS);
    entry.armedAt = now;
  } catch {
    void stopAudio();
    return 'blocked';
  }
  pauseAppAudio();
  play(entry);
  entry.phase = entry.heard ? 'playing' : 'loading';
  entry.pausedAt = null;
  return 'resumed';
}

function play(entry: Live): void {
  try {
    entry.player.play();
  } catch {
    // Read as "never started" by listenStarted / reviewAudio.
  }
}

function onStatus(entry: Live, status: Status): void {
  if (live !== entry) return;
  const before = entry.phase;
  if (status.didJustFinish) {
    void stopAudio();
    changed();
    return;
  }
  if (status.playing) {
    if (before === 'paused') {
      // An event from just before the person's own pause may arrive after
      // it: the player itself says whether it is playing now.
      try {
        if (!entry.player.currentStatus.playing) return;
      } catch {
        return;
      }
      // Resumed from the notification or a headset, which goes around the
      // library's request for the audio focus: asking to play again is
      // harmless and makes that request.
      play(entry);
    }
    entry.heard = true;
    entry.phase = 'playing';
    entry.pausedAt = null;
  } else if (status.playbackState === 'idle' && Date.now() - entry.startedAt > IDLE_MEANS_DEAD_MS) {
    // The player gave up: on the file before any sound, or on the stream in
    // the middle of it (the connection went for too long). Asking it to play
    // again does nothing in this state, so it is let go: the bar leaves, and
    // a tap on the material starts it anew. `failed` first: a "listen" tap
    // still waiting for this track reads it (see listenStarted).
    entry.failed = true;
    void stopAudio();
    changed();
    return;
  } else if (entry.heard && !status.isBuffering && before === 'playing') {
    // Paused from outside: the notification, a headset, another app's sound.
    entry.phase = 'paused';
    entry.pausedAt = Date.now();
  }
  if (entry.phase !== before) changed();
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type ListenStart =
  | 'playing'
  /** Still loading when the wait ran out: it stays on, and its events say
   *  the rest. */
  | 'slow'
  /** The person paused it meanwhile. */
  | 'paused'
  | 'failed'
  /** Stopped or replaced meanwhile. */
  | 'gone';

/**
 * After a 'starting' tap: ask for sound once the service has had its moment,
 * and wait (up to `maxMs`) for it to come out. Only to be awaited inside a
 * widget event: it waits on timers. A track that failed is let go here —
 * that one and no other: another may have taken its place meanwhile.
 */
export async function listenStarted(maxMs: number): Promise<ListenStart> {
  const entry = live;
  if (!entry) return 'gone';
  const result = await waitForSound(entry, maxMs);
  if (result === 'failed' && live === entry) await stopAudio();
  return result;
}

async function waitForSound(entry: Live, maxMs: number): Promise<ListenStart> {
  await sleep(Math.max(0, PLAY_AFTER_ARM_MS - (Date.now() - entry.armedAt)));
  // `failed` before "gone", here and below: a player that gave up is let go
  // by its own event, and this must still say why.
  if (entry.failed) return 'failed';
  if (live !== entry) return 'gone';
  // Read through a function: the phase changes under the waits below (a tap,
  // an event), which the type checker cannot see.
  const paused = () => entry.phase === 'paused';
  if (!paused()) play(entry);
  const until = Date.now() + Math.max(0, maxMs);
  let askedAgain = false;
  while (live === entry) {
    if (paused()) return 'paused';
    if (entry.heard) return 'playing';
    if (Date.now() >= until) return 'slow';
    await sleep(250);
    if (entry.failed) return 'failed';
    if (live !== entry) break;
    try {
      // The events may be late; the player itself is the truth.
      const status = entry.player.currentStatus;
      if (status.playing) {
        entry.heard = true;
        entry.phase = 'playing';
        return 'playing';
      }
      if (status.playbackState === 'idle' && Date.now() - entry.startedAt > IDLE_MEANS_DEAD_MS) return 'failed';
    } catch {
      return 'failed';
    }
    if (!askedAgain && Date.now() - entry.armedAt > 2_000 && !paused()) {
      // In case the first request came before the service was up and the
      // phone withheld the audio focus: the library asks for it again.
      askedAgain = true;
      play(entry);
    }
  }
  return entry.failed ? 'failed' : 'gone';
}

/**
 * At the start of every widget event: bring what is known here back in line
 * with the player (events may have been missed), and let go of one that has
 * ended, failed or (`reap`) sat paused for too long.
 */
export function reviewAudio(now: number, reap: boolean = true): void {
  const entry = live;
  if (!entry) return;
  let status: Status;
  try {
    status = entry.player.currentStatus;
  } catch {
    void stopAudio();
    return;
  }
  if (status.playing) {
    entry.heard = true;
    entry.phase = 'playing';
    entry.pausedAt = null;
    return;
  }
  const ended =
    status.playbackState === 'ended' ||
    (entry.heard && status.duration > 0 && status.currentTime >= status.duration - 0.5);
  // Idle = it gave up (see onStatus); "play" cannot bring it back.
  const dead = status.playbackState === 'idle' && now - entry.startedAt > IDLE_MEANS_DEAD_MS;
  // Never a sound and not even loading, half a minute on. (Not one the
  // person paused before it was heard: that is a paused track.)
  const gaveUp =
    entry.phase !== 'paused' && !entry.heard && !status.isBuffering && now - entry.startedAt > 30_000;
  if (ended || dead || gaveUp || entry.failed) {
    void stopAudio();
    return;
  }
  if (entry.heard && entry.phase === 'playing' && !status.isBuffering) {
    entry.phase = 'paused';
    entry.pausedAt = now;
  }
  if (reap && entry.phase === 'paused' && entry.pausedAt != null && now - entry.pausedAt > PAUSED_LINGER_MS) {
    void stopAudio();
  }
}

/**
 * Stop and let go of the player: the sound, the media service and its
 * notification all end. Resolves once the player has been released, which a
 * widget event awaits (the release may have to wait a moment: see
 * RELEASE_AFTER_ARM_MS).
 *
 * Never `clearLockScreenControls` / `setActiveForLockScreen(false)`: in this
 * version of the library they crash the app when the service is already
 * gone. Releasing the player is the safe way out.
 */
export function stopAudio(): Promise<void> {
  const entry = live;
  if (!entry) return Promise.resolve();
  live = null;
  setWidgetAudioStopper(null);
  return release(entry);
}

async function release(entry: Live): Promise<void> {
  try {
    entry.sub?.remove();
  } catch {
    // Already gone.
  }
  try {
    entry.player.pause();
  } catch {
    // Already gone.
  }
  const wait = RELEASE_AFTER_ARM_MS - (Date.now() - entry.armedAt);
  if (wait > 0) await sleep(wait);
  drop(entry.player);
}

function drop(player: Player): void {
  try {
    player.remove();
  } catch {
    // Already gone.
  }
  try {
    player.release();
  } catch {
    // Already gone.
  }
}
