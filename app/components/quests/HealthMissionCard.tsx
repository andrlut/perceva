import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { CoinIcon } from '@/components/CoinIcon';
import type { QuestTemplate } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useLocalizedPick } from '@/lib/i18n/catalog';
import { daySpec } from '@/lib/quests/days';
import { tokens } from '@/theme';

import { dayMissionLook } from './dayMissionLook';

/** What happens on tap, shown before the tap. */
export type HealthMissionHint =
  | { kind: 'use'; title: string; auto: boolean }
  | { kind: 'create'; title: string; auto: boolean }
  | { kind: 'ask' };

interface Props {
  template: QuestTemplate;
  hint: HealthMissionHint;
  onPress: () => void;
  busy?: boolean;
}

/**
 * The invitation to a day mission (Missões de saúde): what it asks in days,
 * which practice will count, the reward. One tap starts it — or opens the
 * practice picker when there is no obvious practice.
 */
export function HealthMissionCard({ template, hint, onPress, busy }: Props) {
  const { t } = useT();
  const { pickCascade } = useLocalizedPick();
  const look = dayMissionLook(template);
  const spec = daySpec(template);
  const title = pickCascade(template.title_en, template.title_pt, template.title);
  const goal = t(`quests.days.goal.${look.unit}`, {
    target: spec?.target_count ?? 1,
    span: template.suggested_duration_days,
  });
  const hintText =
    hint.kind === 'use'
      ? t('quests.days.willUse', { title: hint.title })
      : hint.kind === 'create'
        ? t('quests.days.willCreate', { title: hint.title })
        : t('quests.days.willAsk');
  const hintAuto = hint.kind !== 'ask' && hint.auto;

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.985 }] }]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${goal}. ${hintText}`}
    >
      <View style={[styles.accent, { backgroundColor: look.color }]} />
      <View style={[styles.icon, { backgroundColor: look.bg }]}>
        <Ionicons name={look.icon as never} size={20} color={look.color} />
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.goal, { color: look.color }]}>{goal}</Text>
        <View style={styles.hintRow}>
          <Ionicons
            name={hintAuto ? 'flash' : hint.kind === 'ask' ? 'list' : 'checkmark-circle-outline'}
            size={10}
            color={hintAuto ? tokens.semantic.coin : tokens.text.dim}
          />
          <Text style={styles.hint} numberOfLines={1}>
            {hintText}
          </Text>
        </View>
        <View style={styles.rewardRow}>
          <View style={styles.rewardItem}>
            <Ionicons name="flash" size={10} color={tokens.brand.violet2} />
            <Text style={[styles.rewardText, { color: tokens.brand.violet2 }]}>
              +{template.reward_xp}
            </Text>
          </View>
          <View style={styles.rewardItem}>
            <CoinIcon size={10} />
            <Text style={[styles.rewardText, { color: tokens.semantic.coin }]}>
              +{template.reward_coins}
            </Text>
          </View>
        </View>
      </View>
      <View style={[styles.playBtn, { borderColor: look.color }]}>
        {busy ? (
          <ActivityIndicator size="small" color={look.color} />
        ) : (
          <Ionicons name="play" size={13} color={look.color} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    backgroundColor: tokens.bg.surface,
    borderWidth: 1,
    borderColor: tokens.border.base,
    borderRadius: tokens.radius.md,
    padding: tokens.space[3],
    paddingLeft: tokens.space[3] + 4,
    overflow: 'hidden',
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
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
  goal: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hint: {
    flexShrink: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 10.5,
    color: tokens.text.mid,
  },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 1,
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
  playBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
