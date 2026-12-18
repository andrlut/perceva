import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useSheetBottomInset } from '@/components/useSheetBottomInset';
import type { QuestTemplate } from '@/lib/db/types';
import { useT } from '@/lib/i18n';
import { useLocalizedPick } from '@/lib/i18n/catalog';
import type { PracticeChoice } from '@/lib/quests/days';
import { tokens } from '@/theme';

import { dayMissionLook } from './dayMissionLook';

/** The last row: make (or turn into ⚡) the practice the mission names. */
export type DayPracticeCreate =
  | { kind: 'create'; title: string; auto: boolean }
  | { kind: 'bindAuto'; taskId: string; title: string };

interface Props {
  template: QuestTemplate | null;
  choices: PracticeChoice[];
  create: DayPracticeCreate | null;
  onPick: (taskId: string) => void;
  onCreate: () => void;
  onClose: () => void;
}

/**
 * "Qual prática conta?" — opens only when a day mission has no obvious
 * practice. One tap on a row starts the mission with it; the last row makes
 * the practice the mission names. No confirm step.
 *
 * The scrim is a sibling of the sheet, never its parent: a Pressable around
 * a ScrollView kills the native scroll (memory: sheet-scroll-pressable).
 */
export function DayPracticeSheet({ template, choices, create, onPick, onCreate, onClose }: Props) {
  const { t } = useT();
  const { pickCascade } = useLocalizedPick();
  const bottom = useSheetBottomInset();
  const look = dayMissionLook(template);
  const title = template ? pickCascade(template.title_en, template.title_pt, template.title) : '';

  return (
    <Modal
      visible={template != null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        />
        <View style={[styles.sheet, { paddingBottom: bottom }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={[styles.icon, { backgroundColor: look.bg }]}>
              <Ionicons name={look.icon as never} size={18} color={look.color} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>{t('quests.days.picker.title')}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {title}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <Ionicons name="close" size={18} color={tokens.text.mid} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
            {choices.map((c) => (
              <Pressable
                key={c.taskId}
                onPress={() => onPick(c.taskId)}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel={c.title}
              >
                <Ionicons
                  name={c.match === 'auto' ? 'flash' : 'checkmark-circle-outline'}
                  size={16}
                  color={c.match === 'auto' ? tokens.semantic.coin : look.color}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {c.title}
                  </Text>
                  <Text style={styles.rowSub}>{t(`quests.days.picker.match.${c.match}`)}</Text>
                </View>
                <Ionicons name="play" size={12} color={tokens.text.dim} />
              </Pressable>
            ))}

            {create && (
              <Pressable
                onPress={onCreate}
                style={({ pressed }) => [styles.row, styles.createRow, pressed && styles.rowPressed]}
                accessibilityRole="button"
              >
                <Ionicons
                  name={create.kind === 'bindAuto' || create.auto ? 'flash' : 'add'}
                  size={16}
                  color={tokens.semantic.coin}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={2}>
                    {create.kind === 'bindAuto'
                      ? t('quests.days.picker.bindAuto', { title: create.title })
                      : create.auto
                        ? t('quests.days.picker.createAuto', { title: create.title })
                        : t('quests.days.picker.create', { title: create.title })}
                  </Text>
                  {(create.kind === 'bindAuto' || create.auto) && (
                    <Text style={styles.rowSub}>{t('quests.days.picker.autoNote')}</Text>
                  )}
                </View>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheet: {
    backgroundColor: tokens.bg.surface,
    borderTopLeftRadius: tokens.radius.xl,
    borderTopRightRadius: tokens.radius.xl,
    borderTopWidth: 1,
    borderColor: tokens.border.strong,
    paddingHorizontal: tokens.space[4],
    paddingTop: tokens.space[2],
    maxHeight: '80%',
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: tokens.text.faint,
    marginBottom: tokens.space[3],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    marginBottom: tokens.space[3],
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    color: tokens.text.hi,
  },
  subtitle: {
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 11,
    color: tokens.text.mid,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  list: {
    gap: 6,
    paddingBottom: tokens.space[2],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[3],
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.bg.surface2,
    borderWidth: 1,
    borderColor: tokens.border.base,
  },
  createRow: {
    borderStyle: 'dashed',
    borderColor: 'rgba(255, 200, 61, 0.35)',
  },
  rowPressed: {
    opacity: 0.8,
  },
  rowTitle: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
    color: tokens.text.hi,
  },
  rowSub: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 10.5,
    color: tokens.text.dim,
    marginTop: 1,
  },
});
