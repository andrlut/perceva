import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  type AudioPlayer,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { setAppAudioPauser, stopWidgetAudio } from '@/lib/audioSolo';
import { useT } from '@/lib/i18n';
import { formatAudioTime } from '@/lib/learningMedia';
import { formatSpeed, nextSpeed, type PlaybackSpeed } from '@/lib/playbackSpeed';
import { tokens } from '@/theme';

/**
 * Podcast player pane for a learning material. Mounted ONCE the user first
 * enters the Listen mode and kept mounted (hidden) afterwards, so switching
 * modes never interrupts playback. Streams straight from the public bucket
 * URL — no download step.
 *
 * Playback only ever starts from the person's tap, with one exception:
 * `autoPlay`, set when the screen was opened by a "tap to listen" link
 * (`/material/<slug>?listen=1`, the home-screen widget). That tap IS the
 * request to listen, so the pane starts on its own once — see the effect.
 */

interface Props {
  uri: string;
  /** DB-cached duration shown before the file metadata arrives. */
  fallbackDurationSeconds?: number | null;
  /** Episode title (from the media row's meta). */
  episodeTitle?: string | null;
  /** e.g. 'EN' when the audio language differs from the app language. */
  langBadge?: string | null;
  /**
   * Start playing on its own, once, as soon as the file is ready. Only for
   * a screen opened by a "tap to listen" link; absent/false = today's
   * behaviour (nothing plays until the person taps).
   */
  autoPlay?: boolean;
  /**
   * Bumped each time ANOTHER "tap to listen" link arrives for this same
   * material while its screen is open: the one automatic start is given
   * again (a link is the person asking to hear it now).
   */
  autoPlayNonce?: number;
}

/**
 * The pane that is playing, across every material screen in the stack. A
 * "tap to listen" link for another material PUSHES a second screen on top of
 * the first, whose pane stays mounted (and audible, by design, in the
 * background): starting one pane pauses the one before it, so two tracks
 * never play at once.
 */
let audible: AudioPlayer | null = null;

/**
 * Counts "start playing" requests across every pane: each pane opened by a
 * "tap to listen" link takes a number, and so does every start. An automatic
 * start only goes ahead while its number is still the latest — a pane left
 * underneath, whose file gets ready late, must not take the sound from the
 * one the person asked for after it.
 */
let listenRequests = 0;

function playAlone(player: AudioPlayer): void {
  listenRequests += 1;
  if (audible && audible !== player) {
    try {
      audible.pause();
    } catch {
      // Its screen is gone and the player with it.
    }
  }
  // The Android widget may be playing a material of its own from the home
  // screen: it stops, and learns how to pause this one if it starts again.
  stopWidgetAudio();
  setAppAudioPauser(() => player.pause());
  audible = player;
  player.play();
}

export function AudioPane({
  uri,
  fallbackDurationSeconds,
  episodeTitle,
  langBadge,
  autoPlay = false,
  autoPlayNonce = 0,
}: Props) {
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);
  const { t, locale } = useT();
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1);
  const [scrub, setScrub] = useState<number | null>(null);
  // True once setAudioModeAsync has settled (either way). Only the autoplay
  // below waits on it: a manual tap always comes long after the session is
  // configured, but an automatic start could beat it — and on iOS a play()
  // that lands before `playsInSilentMode` is applied is silenced by the
  // mute switch.
  const [sessionReady, setSessionReady] = useState(false);

  // Podcast-grade session: keep playing with the screen locked and through
  // the iPhone mute switch. Requires ios.infoPlist.UIBackgroundModes=audio.
  useEffect(() => {
    let alive = true;
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
    })
      .catch(() => {})
      .then(() => {
        if (alive) setSessionReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    player.shouldCorrectPitch = true;
    return () => {
      if (audible === player) {
        audible = null;
        setAppAudioPauser(null);
      }
    };
  }, [player]);

  // Autoplay for the "tap to listen" link. Spent at most ONCE per request
  // (the link that opened the screen, and each later one for the same
  // material — `autoPlayNonce`): the
  // ref flips before play(), so a pause (or the track ending) never brings
  // the audio back, and neither does `isLoaded` flickering — on Android
  // expo-audio reports it false again every time ExoPlayer resumes
  // buffering ahead. We wait for `isLoaded` instead of calling play() on a
  // player that is still fetching: readiness is the only start condition
  // the library documents ("finished loading and is ready to play").
  const autoPlaySpent = useRef(false);
  const listenRequest = useRef(0);
  useEffect(() => {
    if (!autoPlay) return;
    listenRequest.current = ++listenRequests;
    autoPlaySpent.current = false;
  }, [autoPlay, autoPlayNonce]);
  useEffect(() => {
    if (!autoPlay || autoPlaySpent.current) return;
    if (!sessionReady || !status.isLoaded) return;
    autoPlaySpent.current = true;
    // Something else was asked to play since (see listenRequests).
    if (listenRequest.current !== listenRequests) return;
    // Already going (the person was faster than the download) — nothing to do.
    if (status.playing) return;
    try {
      playAlone(player);
    } catch {
      // play() throws when the native audio session can't be activated
      // (iOS, e.g. during a phone call). Inside an effect that would take
      // the whole screen down; the play button is right there instead.
    }
  }, [autoPlay, autoPlayNonce, sessionReady, status.isLoaded, status.playing, player]);

  const duration =
    status.duration > 0 ? status.duration : (fallbackDurationSeconds ?? 0);
  const position = scrub ?? status.currentTime;
  const busy = status.playing && status.isBuffering;

  const togglePlay = () => {
    // The person took the controls while an autoplay was still waiting for
    // the file: their tap wins, so a pause before the download finishes is
    // not undone by the automatic start.
    if (autoPlay) autoPlaySpent.current = true;
    if (status.didJustFinish) {
      player.seekTo(0);
      playAlone(player);
      return;
    }
    if (status.playing) player.pause();
    else playAlone(player);
  };

  // Same ladder as the idea videos (lib/playbackSpeed): 1× → 1,25× → 1,5× → 2×.
  const cycleSpeed = () => {
    const next = nextSpeed(speed);
    setSpeedState(next);
    player.setPlaybackRate(next);
  };
  const speedLabel = formatSpeed(speed, locale);

  return (
    <View style={styles.card}>
      {(episodeTitle || langBadge) && (
        <View style={styles.headerRow}>
          {episodeTitle ? (
            <Text style={styles.episode} numberOfLines={1}>
              {episodeTitle}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {langBadge && (
            <View style={styles.langBadge}>
              <Text style={styles.langBadgeText}>{langBadge}</Text>
            </View>
          )}
        </View>
      )}

      <View style={styles.controlsRow}>
        <Pressable
          onPress={togglePlay}
          accessibilityRole="button"
          style={({ pressed }) => [styles.playBtn, pressed && { opacity: 0.8 }]}
        >
          {busy ? (
            <ActivityIndicator color={tokens.text.hi} size="small" />
          ) : (
            <Ionicons
              name={status.playing ? 'pause' : 'play'}
              size={26}
              color={tokens.text.hi}
              style={status.playing ? undefined : { marginLeft: 3 }}
            />
          )}
        </Pressable>

        <View style={styles.sliderWrap}>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={duration > 0 ? duration : 1}
            value={Math.min(position, duration > 0 ? duration : 1)}
            minimumTrackTintColor={tokens.brand.violet2}
            maximumTrackTintColor="rgba(255,255,255,0.16)"
            thumbTintColor={tokens.brand.violet2}
            onSlidingStart={() => setScrub(status.currentTime)}
            onValueChange={(v) => {
              if (scrub !== null) setScrub(v);
            }}
            onSlidingComplete={(v) => {
              player.seekTo(v);
              setScrub(null);
            }}
          />
          <View style={styles.timeRow}>
            <Text style={styles.time}>{formatAudioTime(position)}</Text>
            <Text style={styles.time}>{formatAudioTime(duration)}</Text>
          </View>
        </View>

        <Pressable
          onPress={cycleSpeed}
          accessibilityRole="button"
          accessibilityLabel={t('learning.media.audioSpeedA11y', { speed: speedLabel })}
          style={({ pressed }) => [styles.speedChip, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.speedText}>{speedLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: tokens.space[4],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.glass,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  episode: {
    flex: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    color: tokens.text.mid,
  },
  langBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(123, 92, 255, 0.42)',
  },
  langBadgeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 9,
    letterSpacing: 0.6,
    color: tokens.brand.violet2,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playBtn: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.brand.violet,
  },
  sliderWrap: {
    flex: 1,
  },
  slider: {
    width: '100%',
    height: 28,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  time: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 11,
    color: tokens.text.dim,
    fontVariant: ['tabular-nums'],
  },
  speedChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: tokens.bg.glassStrong,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  speedText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.text.base,
    fontVariant: ['tabular-nums'],
  },
});
