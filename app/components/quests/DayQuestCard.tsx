import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CoinIcon } from '@/components/CoinIcon';
import type { QuestTemplate, QuestWithProgress } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useLocalizedPick } from '@/lib/i18n/catalog';
import { DAY_KIND, dayCells, dayProgress } from '@/lib/quests/days';
import { tokens } from '@/theme';

import { DayDots } from './DayDots';
import { dayMissionLook } from './dayMissionLook';

interface Props {
  data: QuestWithProgress;
  /** The catalog row it came from (localized title, icon, unit). */
  template: QuestTemplate | null;
  /** The practice that counts, or null when it left the list. */
  practice: { title: string; auto: boolean } | null;
  today: string;
  onLongPress?: () => void;
  onClaim?: () => void;
  isClaiming?: boolean;
}

/**
 * An active day mission: what it asks, which practice counts, the window
 * dot by dot and where it stands. Same outer card as QuestCard (accent bar,
 * rewards, gold claim) so the board reads as one list.
 */
export function DayQuestCard({
  data,
  template,
  practice,
  today,
  onLongPress,
  onClaim,
  isClaiming,
}: Props) {
  const { t } = useT();
  const { pickCascade } = useLocalizedPick();
  const look = dayMissionLook(template);
  const req = data.requirements.find((r) => r.requirement.kind === DAY_KIND);
  const win = req?.dayWindow ?? null;
  const target = Number(req?.requirement.target_count ?? 1);
  const progress = win ? dayProgress(win, target, today) : null;
  const cells = win ? dayCells(win, today) : [];
  const title = template
    ? pickCascade(template.title_en, template.title_pt, data.quest.title)
    : data.quest.title;
  const statusKey =
    progress && progress.status !== 'onTrack' ? `quests.days.status.${progress.status}` : null;

  return (
    <Pressable
      onLongPress={onLongPress}
      delayLongPress={400}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={[styles.accent, { backgroundColor: look.color }]} />

      <View style={styles.topRow}>
        <View style={[styles.icon, { backgroundColor: look.bg }]}>
          <Ionicons name={look.icon as never} size={16} color={look.color} />
        </View>
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.practiceRow}>
            {practice?.auto && <Ionicons name="flash" size={10} color={tokens.semantic.coin} />}
            <Text style={styles.practice} numberOfLines={1}>
              {practice
                ? t('quests.days.counts', { title: practice.title })
                : t('quests.days.practiceGone')}
            </Text>
          </View>
        </View>
        <View style={styles.rewards}>
          <View style={styles.rewardItem}>
            <Ionicons name="flash" size={10} color={tokens.brand.violet2} />
            <Text style={[styles.rewardText, { color: tokens.brand.violet2 }]}>
              +{data.quest.reward_xp}
            </Text>
          </View>
          <View style={styles.rewardItem}>
            <CoinIcon size={10} />
            <Text style={[styles.rewardText, { color: tokens.semantic.coin }]}>
              +{data.quest.reward_coins}
            </Text>
          </View>
        </View>
      </View>

      {cells.length > 0 && (
        <View style={styles.dots}>
          <DayDots cells={cells} color={look.color} />
        </View>
      )}

      {progress && (
        <View style={styles.footer}>
          <Text style={styles.count}>
            {t(`quests.days.progress.${look.unit}`, {
              done: Math.min(progress.done, progress.target),
              target: progress.target,
            })}
          </Text>
          {progress.status !== 'met' && progress.status !== 'over' && (
            <Text style={styles.left}>{t('quests.days.open', { count: progress.open })}</Text>
          )}
        </View>
      )}
      {statusKey && (
        <Text
          style={[
            styles.status,
            progress?.status === 'met' && { color: tokens.semantic.coin },
          ]}
        >
          {t(statusKey)}
        </Text>
      )}

      {data.isComplete && onClaim && (
        <Pressable
          onPress={onClaim}
          disabled={isClaiming}
          style={({ pressed }) => [styles.claimBtn, (pressed || isClaiming) && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={t('quests.claim')}
        >
          <LinearGradient
            colors={tokens.gradient.coinBtn}
            locations={tokens.gradient.coinBtnLocations}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="trophy" size={14} color="#3D2A00" />
          <Text style={styles.claimText}>{t('quests.claim')}</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    backgroundColor: 'rgba(26,31,68,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(123,92,255,0.22)',
    borderRadius: tokens.radius.md,
    padding: tokens.space[3],
    paddingLeft: tokens.space[3] + 4,
    overflow: 'hidden',
    gap: tokens.space[2] + 2,
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2] + 2,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  practiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  practice: {
    flexShrink: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 10.5,
    color: tokens.text.mid,
  },
  rewards: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rewardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  rewardText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 10.5,
  },
  dots: {
    paddingHorizontal: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  count: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12,
    color: tokens.text.hi,
  },
  left: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 10.5,
    color: tokens.text.dim,
  },
  status: {
    marginTop: -4,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 10.5,
    color: tokens.text.dim,
  },
  claimBtn: {
    height: 38,
    borderRadius: 10,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  claimText: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
    color: '#3D2A00',
  },
});
