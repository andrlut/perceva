import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LearningBody } from '@/components/LearningBody';
import { AudioPane } from '@/components/learning/AudioPane';
import { FeedbackSheet } from '@/components/learning/FeedbackSheet';
import { MediaViewer } from '@/components/learning/MediaViewer';
import { SponsorLine } from '@/components/learning/SponsorLine';
import { VideoPane } from '@/components/learning/VideoPane';
import { MaterialCover } from '@/components/MaterialCover';
import { ScreenBackground } from '@/components/ScreenBackground';
import {
  type LearningMaterialDetail,
  useMarkMaterialRead,
  useMyMaterialFeedback,
  useRateMaterial,
  useReadMaterialIds,
} from '@/lib/api/learning';
import { useT, type TranslateOptions } from '@/lib/i18n';
import { useMetaLookup } from '@/lib/i18n/meta';
import { categoryOf } from '@/lib/learningCategory';
import { learningMediaUrl, pickMedia } from '@/lib/learningMedia';
import { sponsorOf } from '@/lib/learningSponsor';
import { xpForMaterial } from '@/lib/learningXp';
import { useReadingProgressStore } from '@/lib/readingProgress';
import { showInfo } from '@/lib/util/confirm';
import { ACTIVE_THEME, tokens } from '@/theme';
import { SUB_META } from '@/theme/dimensions';

/**
 * Detail experience for materials that carry media attachments (podcast
 * audio / infographic / deck / short video). Renders a book-style hero and a
 * Read | Listen | View mode switcher; materials WITHOUT media keep the
 * original screen in `app/material/[slug].tsx` untouched.
 *
 * The audio player is mounted at screen level the first time Listen is
 * opened and then only hidden on mode switches — playback survives
 * switching to Read/View.
 */

type Translator = (key: string, options?: TranslateOptions) => string;
type Mode = 'read' | 'listen' | 'view';

// Every material advertises all three formats. The ones it doesn't carry yet
// render as a muted, non-tappable "em breve" tab so the reader sees the full
// shape of the material (and the roadmap) instead of a lonely single mode.
const ALL_MODES: Mode[] = ['read', 'listen', 'view'];

function categoryLabel(
  m: { category?: string | null; type?: string | null },
  t: Translator,
): string {
  return t(`learning.category.${categoryOf(m)}`);
}

interface Props {
  detail: LearningMaterialDetail;
  /**
   * The screen was opened by a "tap to listen" link
   * (`/material/<slug>?listen=1`, the home-screen widget): open on Listen
   * and let the player start by itself. Ignored when the material has no
   * audio for this person — the screen then opens exactly as usual.
   */
  autoListen?: boolean;
  /** Bumped when another "tap to listen" link for this material arrives
   *  while the screen is open: the same request, made again. */
  listenNonce?: number;
}

export function MaterialMediaScreen({ detail: m, autoListen = false, listenNonce = 0 }: Props) {
  const router = useRouter();
  const { t, locale } = useT();
  const meta = useMetaLookup();

  const reads = useReadMaterialIds();
  const markRead = useMarkMaterialRead();
  const myFeedback = useMyMaterialFeedback(m.slug);
  const rateMaterial = useRateMaterial();

  const [busy, setBusy] = useState(false);
  const [feedbackSheetOpen, setFeedbackSheetOpen] = useState(false);
  const [sheetRating, setSheetRating] = useState<-1 | 1 | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  // ── Content per locale (with cross-language fallback for the body) ──────
  const preferredBody = locale === 'pt' ? m.body_pt : m.body_en;
  const otherBody = locale === 'pt' ? m.body_en : m.body_pt;
  const body = preferredBody ?? otherBody;
  const bodyIsFallback = !preferredBody && !!otherBody;

  const title = locale === 'pt' ? m.title_pt : m.title_en;
  const summary = locale === 'pt' ? m.summary_pt : m.summary_en;
  const sponsor = sponsorOf(m);
  const sourceLabel = locale === 'pt' ? m.source_label_pt : m.source_label_en;
  const takeaways = locale === 'pt' ? m.takeaways_pt : m.takeaways_en;
  const tracking = locale === 'pt' ? m.tracking_pt : m.tracking_en;
  const dim = meta.dim(m.dimension_id);

  // ── Media picks (locale first, other language as fallback w/ badge) ─────
  const audioPick = useMemo(
    () => pickMedia(m.media, ['audio'], locale === 'pt' ? 'pt' : 'en'),
    [m.media, locale],
  );
  const visualPick = useMemo(
    () => pickMedia(m.media, ['infographic', 'deck'], locale === 'pt' ? 'pt' : 'en'),
    [m.media, locale],
  );
  const videoPick = useMemo(
    () => pickMedia(m.media, ['video'], locale === 'pt' ? 'pt' : 'en'),
    [m.media, locale],
  );

  const available = useMemo<Record<Mode, boolean>>(
    () => ({
      read: !!body,
      listen: !!audioPick,
      view: !!(videoPick || visualPick),
    }),
    [body, audioPick, videoPick, visualPick],
  );

  // A "tap to listen" link only counts when there is something to listen to.
  const listenRequested = autoListen && !!audioPick;

  const [mode, setMode] = useState<Mode>(() =>
    listenRequested ? 'listen' : body ? 'read' : audioPick ? 'listen' : 'view',
  );
  // Player mounts on first Listen and stays mounted (hidden) afterwards.
  // Starts true when Listen IS the default mode (audio-only material) —
  // otherwise the player would be unreachable with no switcher to tap —
  // and when the screen was opened by a "tap to listen" link, which stands
  // for the tap on Listen.
  const [audioActivated, setAudioActivated] = useState(
    () => listenRequested || (!body && !!audioPick),
  );

  // The link can also land on a screen that is ALREADY open: when this
  // material is the focused route, the navigator reuses it and only swaps
  // the params, so the initial state above never runs again. Catch the
  // request arriving (off → on, or the same link tapped again) and do what
  // a tap on Listen does. The other direction changes nothing: a plain link
  // to the material the person is listening to must not move them or stop
  // the audio.
  const listenRequest = listenRequested ? listenNonce + 1 : 0;
  const [seenListenRequest, setSeenListenRequest] = useState(listenRequest);
  if (listenRequest !== seenListenRequest) {
    setSeenListenRequest(listenRequest);
    if (listenRequested) {
      setMode('listen');
      setAudioActivated(true);
    }
  }

  const switchMode = (next: Mode) => {
    Haptics.selectionAsync().catch(() => {});
    if (next === 'listen') setAudioActivated(true);
    setMode(next);
  };

  const isRead = useMemo(
    () => reads.data?.has(m.id) ?? false,
    [reads.data, m.id],
  );

  const handleRate = (rating: -1 | 1) => {
    Haptics.selectionAsync().catch(() => {});
    if (myFeedback.data?.rating === rating) {
      rateMaterial.mutate({ slug: m.slug, rating });
      return;
    }
    rateMaterial.mutate({ slug: m.slug, rating });
    setSheetRating(rating);
    setFeedbackSheetOpen(true);
  };

  const handleSheetSave = (tags: string[], comment: string | null) => {
    if (!sheetRating) return;
    rateMaterial.mutate({ slug: m.slug, rating: sheetRating, tags, comment });
    setFeedbackSheetOpen(false);
  };

  // Reading progress only makes sense while actually reading — scrolling
  // past the player must not fabricate a "Continue reading 90%" card.
  const updateProgress = useReadingProgressStore((s) => s.update);
  const lastWriteRef = useRef<number>(0);
  // Trailing-write state. The old leading-only throttle (`return` inside
  // the 500ms window) DROPPED the final scroll events of a fling — the
  // position where the reader actually stopped (usually the end of the
  // article) never persisted, so "Continue lendo" stuck at whatever
  // mid-scroll event happened to pass the throttle.
  const pendingPercentRef = useRef<number | null>(null);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onContentScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (mode !== 'read') return;
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const scrollable = contentSize.height - layoutMeasurement.height;
    if (scrollable <= 0) return;
    const percent = (contentOffset.y / scrollable) * 100;
    const now = Date.now();
    if (now - lastWriteRef.current >= 500) {
      lastWriteRef.current = now;
      updateProgress(m.slug, m.id, percent);
      return;
    }
    pendingPercentRef.current = percent;
    if (flushTimerRef.current == null) {
      flushTimerRef.current = setTimeout(() => {
        flushTimerRef.current = null;
        if (pendingPercentRef.current != null) {
          lastWriteRef.current = Date.now();
          updateProgress(m.slug, m.id, pendingPercentRef.current);
          pendingPercentRef.current = null;
        }
      }, 550);
    }
  };
  // Leaving the screen mid-window: flush the pending position so the
  // last-read watermark survives the navigation.
  useEffect(
    () => () => {
      if (flushTimerRef.current != null) clearTimeout(flushTimerRef.current);
      if (pendingPercentRef.current != null) {
        updateProgress(m.slug, m.id, pendingPercentRef.current);
        pendingPercentRef.current = null;
      }
    },
    [m.slug, m.id, updateProgress],
  );

  const xpPreview = xpForMaterial(m.idea_count ?? 0, m.subs.length);

  const onMarkRead = async () => {
    if (isRead || busy) return;
    setBusy(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    try {
      await markRead.mutateAsync({ slug: m.slug, materialId: m.id });
      useReadingProgressStore.getState().clear(m.slug);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      showInfo(t('learning.detail.markFail'), msg);
    } finally {
      setBusy(false);
    }
  };

  const heroUrl = m.hero_image_url;
  const visualUri = visualPick ? learningMediaUrl(visualPick.media.path) : null;
  const visualMeta = visualPick?.media.meta ?? null;
  const visualAspect =
    visualMeta?.width && visualMeta?.height ? visualMeta.width / visualMeta.height : 1080 / 1920;
  const videoMeta = videoPick?.media.meta ?? null;
  const videoAspect =
    videoMeta?.width && videoMeta?.height ? videoMeta.width / videoMeta.height : 16 / 9;

  // The switcher badge for View follows the pane's primary content — the
  // video when one is attached, the infographic/deck otherwise.
  const viewPrimary = videoPick ?? visualPick;

  const modeIcon: Record<Mode, keyof typeof Ionicons.glyphMap> = {
    read: 'book-outline',
    listen: 'headset-outline',
    view: videoPick ? 'videocam-outline' : 'images-outline',
  };
  const modeBadge: Record<Mode, string | null> = {
    read: bodyIsFallback ? (locale === 'pt' ? 'EN' : 'PT') : null,
    listen: audioPick?.isFallback ? audioPick.media.locale.toUpperCase() : null,
    view: viewPrimary?.isFallback ? viewPrimary.media.locale.toUpperCase() : null,
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenBackground>
        <Stack.Screen options={{ headerShown: false }} />

        <ScrollView
          contentContainerStyle={styles.scroll}
          onScroll={onContentScroll}
          scrollEventThrottle={50}
        >
          {/* Full-bleed landscape hero — matches the non-media detail
              screen. MaterialCover crops the art into the 220-tall banner
              (or renders the generated cover when there's no art). */}
          <View style={styles.heroWrap}>
            <MaterialCover
              dimensionId={m.dimension_id}
              subId={m.subs[0] ?? null}
              imageUrl={heroUrl}
              variant="hero"
            />
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
              hitSlop={10}
            >
              <Ionicons name="chevron-back" size={22} color={tokens.text.hi} />
            </Pressable>
            <View style={styles.heroTypePill}>
              <Text style={styles.heroTypeText}>{categoryLabel(m, t)}</Text>
            </View>
          </View>

          {/* Title + summary */}
          <View style={styles.titleBlock}>
            <Text style={styles.title}>{title}</Text>
            {/* Partner content (same badge as IdeasMaterialScreen) — renders
               nothing on every other material. */}
            {sponsor && <SponsorLine name={sponsor.name} numberOfLines={2} />}
            <Text style={styles.summary}>{summary}</Text>
          </View>

          {/* Meta row — mode-aware time only. Dimension + subs move to the
              footer so switching modes lands straight on the content. */}
          <View style={styles.metaRow}>
            <View style={[styles.metaPill, { backgroundColor: dim.bg }]}>
              <Ionicons name="time-outline" size={12} color={dim.color} />
              <Text style={[styles.metaPillText, { color: dim.color }]}>
                {audioPick?.media.duration_seconds && mode === 'listen'
                  ? t('learning.media.listenMin', {
                      count: Math.round(audioPick.media.duration_seconds / 60),
                    })
                  : videoPick?.media.duration_seconds && mode === 'view'
                    ? t('learning.media.videoMin', {
                        count: Math.max(
                          1,
                          Math.round(videoPick.media.duration_seconds / 60),
                        ),
                      })
                    : t('learning.readMin', { count: m.reading_minutes })}
              </Text>
            </View>
          </View>

          {/* Mode switcher — always shows all three formats. Modes the
              material doesn't carry yet render muted + "em breve" and aren't
              tappable. */}
          <View style={styles.modeSwitch}>
            {ALL_MODES.map((mo) => {
              const active = mode === mo;
              const avail = available[mo];
              return (
                <Pressable
                  key={mo}
                  onPress={() => {
                    if (avail) switchMode(mo);
                  }}
                  disabled={!avail}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: !avail }}
                  style={[
                    styles.modeBtn,
                    active && styles.modeBtnActive,
                    !avail && styles.modeBtnSoon,
                  ]}
                >
                  <Ionicons
                    name={modeIcon[mo]}
                    size={15}
                    color={active ? tokens.text.hi : avail ? tokens.text.mid : tokens.text.faint}
                  />
                  <Text
                    style={[
                      styles.modeBtnText,
                      active && styles.modeBtnTextActive,
                      !avail && styles.modeBtnTextSoon,
                    ]}
                  >
                    {t(`learning.mode.${mo}`)}
                  </Text>
                  {avail && modeBadge[mo] && (
                    <View style={styles.modeLangBadge}>
                      <Text style={styles.modeLangBadgeText}>{modeBadge[mo]}</Text>
                    </View>
                  )}
                  {!avail && (
                    <View style={styles.modeSoonTag}>
                      <Text style={styles.modeSoonTagText}>{t('learning.mode.soon')}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* ── Mode content ──────────────────────────────────────────── */}

          {/* Read */}
          {mode === 'read' && body && (
            <View style={styles.bodyWrap}>
              <LearningBody body={body} />
            </View>
          )}

          {/* Listen — mounted once, then hidden so playback survives
              mode switches. */}
          {(audioActivated || mode === 'listen') && audioPick && (
            <View style={mode === 'listen' ? null : styles.hiddenPane}>
              <AudioPane
                uri={learningMediaUrl(audioPick.media.path)}
                fallbackDurationSeconds={audioPick.media.duration_seconds}
                episodeTitle={audioPick.media.meta?.title ?? null}
                langBadge={
                  audioPick.isFallback ? audioPick.media.locale.toUpperCase() : null
                }
                autoPlay={autoListen}
                autoPlayNonce={listenNonce}
              />
            </View>
          )}

          {/* View — short video (when attached) above the inline
              infographic. Mounted ONLY while in View mode and ONLY when the
              material actually has a kind='video' row — unmounting stops
              playback, and media-less materials never reach this screen. */}
          {mode === 'view' && videoPick && (
            <VideoPane
              uri={learningMediaUrl(videoPick.media.path)}
              aspectRatio={videoAspect}
              langBadge={videoPick.isFallback ? videoPick.media.locale.toUpperCase() : null}
            />
          )}

          {/* View — inline full infographic; tap opens the zoom viewer. */}
          {mode === 'view' && visualPick && visualUri && (
            <View style={[styles.visualWrap, videoPick != null && styles.visualAfterVideo]}>
              <Pressable
                onPress={() => setViewerOpen(true)}
                accessibilityRole="imagebutton"
                accessibilityLabel={visualMeta?.alt ?? t('learning.media.expand')}
              >
                <Image
                  source={{ uri: visualUri }}
                  style={[styles.visualImage, { aspectRatio: visualAspect }]}
                  contentFit="cover"
                  transition={150}
                />
                <View style={styles.expandHint}>
                  <Ionicons name="expand-outline" size={13} color={tokens.text.hi} />
                  <Text style={styles.expandHintText}>{t('learning.media.expand')}</Text>
                </View>
              </Pressable>
            </View>
          )}

          {/* Takeaways — the recap, shared after whatever you consumed */}
          {takeaways && takeaways.length > 0 && (
            <View style={styles.takeawaysBox}>
              <View style={styles.takeawaysHeader}>
                <Ionicons name="bulb-outline" size={16} color={tokens.brand.violet2} />
                <Text style={styles.takeawaysTitle}>{t('learning.detail.takeaways')}</Text>
              </View>
              <View style={styles.takeawaysList}>
                {takeaways.map((line, idx) => (
                  <View key={idx} style={styles.takeawayItem}>
                    <View style={styles.takeawayNumWrap}>
                      <Text style={styles.takeawayNum}>{idx + 1}</Text>
                    </View>
                    <Text style={styles.takeawayText}>{line}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Tracking — shared */}
          {tracking && (
            <View style={styles.trackingBox}>
              <View style={styles.trackingHeader}>
                <View style={styles.trackingIconWrap}>
                  <Ionicons name="navigate-circle" size={16} color={tokens.brand.violet2} />
                </View>
                <Text style={styles.trackingTitle}>{t('learning.detail.tracking')}</Text>
              </View>
              <Text style={styles.trackingBody}>{tracking}</Text>
            </View>
          )}

          {/* Catalog meta — dimension + subs, low priority, near the source */}
          <View style={styles.footerMeta}>
            <View style={[styles.metaPill, { backgroundColor: dim.bg }]}>
              <Ionicons
                name={dim.iconName as keyof typeof Ionicons.glyphMap}
                size={12}
                color={dim.color}
              />
              <Text style={[styles.metaPillText, { color: dim.color }]}>{dim.label}</Text>
            </View>
            {m.subs.map((subId) => {
              const sub = meta.sub(subId);
              return (
                <View key={subId} style={styles.metaPill}>
                  <Ionicons
                    name={SUB_META[subId].iconName as keyof typeof Ionicons.glyphMap}
                    size={12}
                    color={tokens.text.mid}
                  />
                  <Text style={styles.metaPillText}>{sub.label}</Text>
                </View>
              );
            })}
          </View>

          {/* Source */}
          {(sourceLabel || m.source_url) && (
            <View style={styles.source}>
              <Text style={styles.sourceLine}>
                <Text style={styles.sourceKey}>{t('learning.detail.source')}: </Text>
                <Text style={styles.sourceVal}>{sourceLabel ?? m.source_url}</Text>
              </Text>
            </View>
          )}

          {/* Reward preview */}
          <View style={styles.rewardCard}>
            {isRead ? (
              <>
                <Ionicons name="checkmark-circle" size={20} color={tokens.semantic.xp} />
                <Text style={styles.rewardReadText}>{t('learning.detail.alreadyRead')}</Text>
              </>
            ) : xpPreview > 0 ? (
              <>
                <Ionicons name="gift-outline" size={18} color={tokens.brand.violet2} />
                <Text style={styles.rewardText}>
                  {t('learning.detail.rewardPreview', { xp: xpPreview, coins: xpPreview })}
                </Text>
              </>
            ) : null}
          </View>

          {/* Feedback */}
          <View style={styles.feedbackBox}>
            <Text style={styles.feedbackPrompt}>{t('learning.detail.feedbackPrompt')}</Text>
            <View style={styles.feedbackRow}>
              <Pressable
                onPress={() => handleRate(1)}
                style={({ pressed }) => [
                  styles.feedbackBtn,
                  myFeedback.data?.rating === 1 && styles.feedbackBtnActiveUp,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Ionicons
                  name={myFeedback.data?.rating === 1 ? 'thumbs-up' : 'thumbs-up-outline'}
                  size={18}
                  color={myFeedback.data?.rating === 1 ? tokens.semantic.xp : tokens.text.mid}
                />
                <Text
                  style={[
                    styles.feedbackBtnText,
                    myFeedback.data?.rating === 1 && { color: tokens.semantic.xp },
                  ]}
                >
                  {t('learning.detail.feedbackUp')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => handleRate(-1)}
                style={({ pressed }) => [
                  styles.feedbackBtn,
                  myFeedback.data?.rating === -1 && styles.feedbackBtnActiveDown,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Ionicons
                  name={myFeedback.data?.rating === -1 ? 'thumbs-down' : 'thumbs-down-outline'}
                  size={18}
                  color={
                    myFeedback.data?.rating === -1 ? tokens.semantic.danger : tokens.text.mid
                  }
                />
                <Text
                  style={[
                    styles.feedbackBtnText,
                    myFeedback.data?.rating === -1 && { color: tokens.semantic.danger },
                  ]}
                >
                  {t('learning.detail.feedbackDown')}
                </Text>
              </Pressable>
            </View>
            {myFeedback.data && (myFeedback.data.tags.length > 0 || myFeedback.data.comment) && (
              <Pressable
                onPress={() => {
                  setSheetRating(myFeedback.data!.rating);
                  setFeedbackSheetOpen(true);
                }}
                style={({ pressed }) => [styles.feedbackEditRow, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="create-outline" size={13} color={tokens.text.mid} />
                <Text style={styles.feedbackEditText}>{t('learning.feedback.editExisting')}</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>

        {/* Sticky CTA */}
        <View style={[styles.footer, { paddingBottom: tokens.space[3] }]}>
          <Pressable
            disabled={isRead || busy}
            onPress={onMarkRead}
            style={({ pressed }) => [
              styles.cta,
              isRead && styles.ctaDone,
              pressed && !isRead && { opacity: 0.85 },
            ]}
          >
            {isRead ? (
              <>
                <Ionicons name="checkmark-done" size={18} color={tokens.semantic.xp} />
                <Text style={[styles.ctaText, { color: tokens.semantic.xp }]}>
                  {t('learning.detail.markedRead')}
                </Text>
              </>
            ) : busy ? (
              <ActivityIndicator color={tokens.text.hi} />
            ) : (
              <>
                <Text style={styles.ctaText}>{t('learning.detail.markRead')}</Text>
                {xpPreview > 0 ? (
                  <Text style={styles.ctaSubtext}>
                    +{xpPreview} XP · +{xpPreview} 🪙
                  </Text>
                ) : null}
              </>
            )}
          </Pressable>
        </View>

        <FeedbackSheet
          open={feedbackSheetOpen}
          rating={sheetRating}
          initialTags={myFeedback.data?.tags ?? []}
          initialComment={myFeedback.data?.comment ?? null}
          onClose={() => setFeedbackSheetOpen(false)}
          onSave={handleSheetSave}
        />

        {visualUri && (
          <MediaViewer
            open={viewerOpen}
            uri={visualUri}
            width={visualMeta?.width ?? null}
            height={visualMeta?.height ?? null}
            alt={visualMeta?.alt ?? null}
            onClose={() => setViewerOpen(false)}
          />
        )}
      </ScreenBackground>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: tokens.bg.deep },
  scroll: {
    paddingBottom: 120, // clearance for sticky CTA
  },

  // Hero
  heroWrap: {
    position: 'relative',
  },
  backBtn: {
    position: 'absolute',
    top: 14,
    left: 14,
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  heroTypePill: {
    position: 'absolute',
    top: 18,
    right: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  heroTypeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#FFFFFF',
  },

  // Title block
  titleBlock: {
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[5],
    paddingBottom: tokens.space[3],
    gap: 8,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 30,
    lineHeight: 36,
    color: tokens.text.hi,
  },
  summary: {
    fontFamily: 'Manrope_500Medium',
    fontStyle: 'italic',
    fontSize: 15,
    lineHeight: 22,
    color: tokens.text.mid,
  },

  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: tokens.space[4],
    marginBottom: tokens.space[4],
  },
  footerMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: tokens.space[4],
    marginTop: tokens.space[5],
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: tokens.bg.glassStrong,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  metaPillText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 11,
    color: tokens.text.mid,
  },

  // Mode switcher
  modeSwitch: {
    flexDirection: 'row',
    gap: 6,
    marginHorizontal: tokens.space[4],
    marginBottom: tokens.space[5],
    padding: 4,
    borderRadius: 999,
    backgroundColor: tokens.bg.glass,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 999,
  },
  modeBtnActive: {
    backgroundColor: tokens.brand.violet,
  },
  modeBtnText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.mid,
  },
  modeBtnTextActive: {
    color: tokens.text.hi,
  },
  modeLangBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  modeLangBadgeText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 8,
    letterSpacing: 0.5,
    color: tokens.text.hi,
  },
  modeBtnSoon: {
    opacity: 0.6,
  },
  modeBtnTextSoon: {
    color: tokens.text.faint,
  },
  modeSoonTag: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  modeSoonTagText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 8,
    letterSpacing: 0.3,
    color: tokens.text.dim,
  },
  hiddenPane: {
    display: 'none',
  },

  // Takeaways
  takeawaysBox: {
    marginTop: tokens.space[5],
    marginHorizontal: tokens.space[4],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    backgroundColor: 'rgba(123, 92, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(123, 92, 255, 0.28)',
    gap: 10,
  },
  takeawaysHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  takeawaysTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.brand.violet2,
  },
  takeawaysList: { gap: 8 },
  takeawayItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  takeawayNumWrap: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(123, 92, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(123, 92, 255, 0.42)',
    marginTop: 1,
  },
  takeawayNum: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    color: tokens.brand.violet2,
  },
  takeawayText: {
    flex: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.base,
  },

  bodyWrap: {
    paddingHorizontal: tokens.space[4],
  },

  // Visual pane
  visualWrap: {
    marginHorizontal: tokens.space[4],
    borderRadius: tokens.radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: tokens.border.strong,
  },
  visualAfterVideo: {
    marginTop: tokens.space[4],
  },
  visualImage: {
    width: '100%',
  },
  expandHint: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  expandHintText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 10,
    color: tokens.text.hi,
  },

  // Tracking
  trackingBox: {
    marginTop: tokens.space[4],
    marginHorizontal: tokens.space[4],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    backgroundColor: 'rgba(123, 92, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(123, 92, 255, 0.22)',
    gap: 8,
  },
  trackingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trackingIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(123, 92, 255, 0.16)',
  },
  trackingTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.brand.violet2,
  },
  trackingBody: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.base,
  },

  source: {
    marginTop: tokens.space[5],
    marginHorizontal: tokens.space[4],
    padding: tokens.space[3],
    backgroundColor: tokens.bg.glass,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  sourceLine: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    color: tokens.text.mid,
  },
  sourceKey: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    color: tokens.text.base,
  },
  sourceVal: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    color: tokens.text.mid,
  },

  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: tokens.space[5],
    marginHorizontal: tokens.space[4],
    padding: tokens.space[3],
    backgroundColor: tokens.bg.glass,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.strong,
  },
  rewardText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    color: tokens.text.base,
    flex: 1,
  },
  rewardReadText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    color: tokens.semantic.xp,
    flex: 1,
  },

  feedbackBox: {
    marginTop: tokens.space[5],
    marginHorizontal: tokens.space[4],
    padding: tokens.space[4],
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.bg.glass,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    gap: 12,
  },
  feedbackPrompt: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: tokens.text.dim,
    textAlign: 'center',
  },
  feedbackRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  feedbackBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: tokens.bg.glassStrong,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  feedbackBtnActiveUp: {
    backgroundColor: 'rgba(61, 214, 140, 0.12)',
    borderColor: tokens.semantic.xp,
  },
  feedbackBtnActiveDown: {
    backgroundColor: 'rgba(255, 92, 122, 0.10)',
    borderColor: tokens.semantic.danger,
  },
  feedbackBtnText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.base,
  },
  feedbackEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    paddingTop: 8,
  },
  feedbackEditText: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 11,
    color: tokens.text.mid,
    letterSpacing: 0.3,
  },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[3],
    paddingBottom: tokens.space[5],
    // Frosted band behind the sticky CTA — deep navy on dark, porcelain
    // on light (a hardcoded navy here was the "Concluir escuro" bug in
    // the light-theme test).
    backgroundColor:
      ACTIVE_THEME === 'light'
        ? 'rgba(249, 249, 254, 0.94)'
        : 'rgba(10, 14, 38, 0.92)',
    borderTopWidth: 1,
    borderTopColor: tokens.border.base,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    borderRadius: 999,
    backgroundColor: tokens.brand.violet,
  },
  ctaDone: {
    backgroundColor: 'rgba(61, 214, 140, 0.12)',
    borderWidth: 1,
    borderColor: tokens.semantic.xp,
  },
  ctaText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    color: tokens.text.hi,
  },
  ctaSubtext: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
  },
});
