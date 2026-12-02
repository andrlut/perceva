import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

/**
 * The LGPD consent of the app's AI ("Conte seu dia" and "Resumo da
 * semana"), shown once on /day-voice before the
 * first request (and again after a revoke in Ajustes, or when the text's
 * version goes up — AI_CONSENT_VERSION). Body only: the screen's footer
 * carries "Agora não" / "Aceitar e continuar", in the same chassis as the
 * rest of the screen.
 *
 * Four cards, one question each: what goes to the model (by feature), what
 * happens to the voice, what is kept, how to switch it off. Every line must
 * match what perceva-ai really sends (logic.ts buildUserMessage, week.ts
 * buildWeekMessage) and keeps: change one, change the other. The server refuses every request without a current
 * consent (ai_begin → no_consent), so this screen is the only way in.
 */
export function AiConsent() {
  const { t } = useT();

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="shield-checkmark" size={26} color="#FFFFFF" />
        </View>
        <Text style={styles.title}>{t('dayVoice.consent.title')}</Text>
        <Text style={styles.lead}>{t('dayVoice.consent.lead')}</Text>
      </View>

      <View style={styles.card}>
        <CardHead icon="paper-plane-outline" title={t('dayVoice.consent.sendsTitle')} />
        <Text style={styles.sub}>{t('dayVoice.consent.sendsSub')}</Text>
        <Group label={t('dayVoice.consent.dayGroup')} />
        <Item icon="text-outline" text={t('dayVoice.consent.dayText')} />
        <Item icon="checkmark-circle-outline" text={t('dayVoice.consent.dayPractices')} />
        <Item icon="happy-outline" text={t('dayVoice.consent.dayMood')} />
        <Group label={t('dayVoice.consent.weekGroup')} />
        <Item icon="stats-chart-outline" text={t('dayVoice.consent.weekNumbers')} />
        <Item icon="checkmark-circle-outline" text={t('dayVoice.consent.weekPractices')} />
        <Item icon="happy-outline" text={t('dayVoice.consent.weekMood')} />
        <Item icon="gift-outline" text={t('dayVoice.consent.weekRewards')} />
        <Group label={t('dayVoice.consent.bothGroup')} />
        <Item icon="person-outline" text={t('dayVoice.consent.bothAbout')} />
        <Item icon="compass-outline" text={t('dayVoice.consent.bothLife')} />
      </View>

      <View style={styles.card}>
        <CardHead icon="mic-outline" title={t('dayVoice.consent.voiceTitle')} />
        <Text style={styles.body}>{t('dayVoice.consent.voiceBody')}</Text>
      </View>

      <View style={styles.card}>
        <CardHead icon="lock-closed-outline" title={t('dayVoice.consent.keepsTitle')} />
        <Item icon="stats-chart-outline" text={t('dayVoice.consent.keepsNumbers')} />
        <Item icon="create-outline" text={t('dayVoice.consent.keepsRegistered')} />
        <Item icon="newspaper-outline" text={t('dayVoice.consent.keepsWeek')} />
        <Item icon="cloud-outline" text={t('dayVoice.consent.keepsAnthropic')} />
      </View>

      <View style={styles.card}>
        <CardHead icon="toggle-outline" title={t('dayVoice.consent.offTitle')} />
        <Text style={styles.body}>{t('dayVoice.consent.offBody')}</Text>
      </View>
    </View>
  );
}

function CardHead({ icon, title }: { icon: keyof typeof Ionicons.glyphMap; title: string }) {
  return (
    <View style={styles.cardHead}>
      <Ionicons name={icon} size={18} color={tokens.brand.violet2} />
      <Text style={styles.cardTitle}>{title}</Text>
    </View>
  );
}

function Group({ label }: { label: string }) {
  return <Text style={styles.group}>{label}</Text>;
}

function Item({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.item}>
      <View style={styles.itemIcon}>
        <Ionicons name={icon} size={14} color={tokens.text.mid} />
      </View>
      <Text style={styles.itemText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: tokens.space[3],
  },
  hero: {
    alignItems: 'center',
    gap: tokens.space[2],
    paddingVertical: tokens.space[2],
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.brand.violet,
  },
  title: {
    ...tokens.type.h3,
    color: tokens.text.hi,
    textAlign: 'center',
  },
  lead: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
    maxWidth: 320,
  },
  card: {
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    padding: tokens.space[3],
    gap: tokens.space[2],
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  cardTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
    color: tokens.text.hi,
  },
  sub: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12.5,
    lineHeight: 17,
    color: tokens.text.dim,
    marginTop: -4,
  },
  group: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 12.5,
    color: tokens.text.mid,
    marginTop: tokens.space[1],
  },
  body: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 13.5,
    lineHeight: 19,
    color: tokens.text.base,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[2],
  },
  itemIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.bg.surface2,
  },
  itemText: {
    flex: 1,
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13.5,
    lineHeight: 19,
    color: tokens.text.base,
  },
});
