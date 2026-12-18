import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import type { ConnectPlatform } from '@/lib/connect/hooks';
import { useT } from '@/lib/i18n';
import { tokens } from '@/theme';

import { CONNECT_TONE, ConnectLink, type ConnectTone } from './ConnectParts';

/**
 * The LGPD consent of a Conectividades source — specific and prominent,
 * shown on /conectividades-conectar BEFORE the OS permission sheet (and,
 * on Android, before Settings › Acesso ao uso, which the Play policy asks to
 * be preceded by an in-app disclosure). Body only: the screen's pinned
 * footer carries "Agora não" / "Concordo e conectar".
 *
 * Three cards, one question each: what is read, what never happens to it,
 * how to switch it off; then the policy link. The text version lives in
 * CONNECT_CONSENT_VERSION (lib/api/connectConsent.ts): changing what this
 * says materially = bump it, so whoever accepted the old text sees this
 * again.
 */
type IconName = keyof typeof Ionicons.glyphMap;

export function ConnectConsent({
  source,
  platform,
  onPolicy,
}: {
  source: ConnectTone;
  platform: ConnectPlatform;
  onPolicy: () => void;
}) {
  const { t } = useT();
  const P = 'conectividades.consent';
  const S = source === 'health' ? `${P}.health` : `${P}.screen`;
  const ios = platform === 'ios';
  const tone = CONNECT_TONE[source];

  const reads: { icon: IconName; text: string }[] =
    source === 'health'
      ? [
          { icon: 'moon-outline', text: t(`${S}.readSleep`) },
          { icon: 'barbell-outline', text: t(`${S}.readExercise`) },
          { icon: 'footsteps-outline', text: t(`${S}.readSteps`) },
        ]
      : [
          { icon: 'hourglass-outline', text: t(`${S}.readTotal`) },
          { icon: 'apps-outline', text: t(`${S}.readApps`) },
          // Only Android lists the installed apps (for the picker); the
          // iPhone picker is Apple's and the app never sees the list.
          ...(ios ? [] : [{ icon: 'list-outline' as IconName, text: t(`${S}.readList`) }]),
        ];

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: tone.bg }]}>
          <Ionicons
            name={source === 'health' ? 'heart-outline' : 'phone-portrait-outline'}
            size={26}
            color={tone.ink}
          />
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {t(`${S}.title`)}
        </Text>
        <Text style={styles.lead}>{t(`${P}.lead`)}</Text>
      </View>

      <View style={styles.card}>
        <CardHead icon="eye-outline" title={t(`${P}.readsTitle`)} />
        <Text style={styles.sub}>{t(ios ? `${S}.readsSubIos` : `${S}.readsSubAndroid`)}</Text>
        {reads.map((r) => (
          <Item key={r.text} icon={r.icon} text={r.text} />
        ))}
        <Text style={styles.body}>{t(`${S}.why`)}</Text>
      </View>

      <View style={styles.card}>
        <CardHead icon="shield-checkmark-outline" title={t(`${P}.neverTitle`)} />
        <Item icon="phone-portrait-outline" text={t(`${P}.neverServer`)} />
        <Item icon="megaphone-outline" text={t(`${P}.neverAds`)} />
        <Item icon="people-outline" text={t(`${P}.neverShare`)} />
        <Text style={styles.sub}>{t(`${P}.receipt`)}</Text>
      </View>

      <View style={styles.card}>
        <CardHead icon="power-outline" title={t(`${P}.offTitle`)} />
        <Text style={styles.body}>{t(ios ? `${S}.offIos` : `${S}.offAndroid`)}</Text>
      </View>

      {source === 'screen' && !ios ? (
        <View style={[styles.card, styles.nextCard]}>
          <CardHead icon="settings-outline" title={t(`${S}.nextTitle`)} />
          <Text style={styles.body}>{t(`${S}.nextAndroid`)}</Text>
        </View>
      ) : null}

      <View style={styles.policy}>
        <ConnectLink label={t(`${P}.policy`)} onPress={onPolicy} tone="violet" />
      </View>
    </View>
  );
}

function CardHead({ icon, title }: { icon: IconName; title: string }) {
  return (
    <View style={styles.cardHead}>
      <Ionicons name={icon} size={18} color={tokens.brand.violet2} />
      <Text style={styles.cardTitle}>{title}</Text>
    </View>
  );
}

function Item({ icon, text }: { icon: IconName; text: string }) {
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
  wrap: { gap: tokens.space[3] },
  hero: { alignItems: 'center', gap: tokens.space[2], paddingVertical: tokens.space[2] },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...tokens.type.h3, color: tokens.text.hi, textAlign: 'center' },
  lead: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 14,
    lineHeight: 20,
    color: tokens.text.mid,
    textAlign: 'center',
    maxWidth: 330,
  },
  card: {
    backgroundColor: tokens.bg.surface,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.base,
    padding: tokens.space[3],
    gap: tokens.space[2],
  },
  nextCard: { borderColor: tokens.semantic.coinRim },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
  cardTitle: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, color: tokens.text.hi },
  sub: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12.5,
    lineHeight: 17,
    color: tokens.text.dim,
  },
  body: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 13.5,
    lineHeight: 19,
    color: tokens.text.base,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: tokens.space[2] },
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
  policy: { alignItems: 'center' },
});
