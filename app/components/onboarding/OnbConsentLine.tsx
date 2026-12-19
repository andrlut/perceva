import { Linking, StyleSheet, Text } from 'react-native';

import { useT } from '@/lib/i18n';
import { CONSENT_SENTINEL, splitConsent } from '@/lib/onboarding/format';
import { tokens } from '@/theme';

const CONSENT_URL = {
  terms: 'https://perceva.app/terms',
  privacy: 'https://perceva.app/privacy',
} as const;

function open(url: string): void {
  // No browser on the phone, or a blocked pop-up on web: nothing to say here.
  Linking.openURL(url).catch(() => {});
}

/**
 * The one line of acceptance under the account buttons: the sentence of
 * `onboarding.account.consent` with its two links, at body size (never
 * footnote size). The sentence wraps and grows with the system text size.
 */
export function OnbConsentLine() {
  const { t } = useT();
  const parts = splitConsent(
    t('onboarding.account.consent', { terms: CONSENT_SENTINEL, privacy: CONSENT_SENTINEL }),
  );

  return (
    <Text style={styles.line}>
      {parts.map((part, i) =>
        part.kind === 'text' ? (
          <Text key={i}>{part.text}</Text>
        ) : (
          <Text
            key={i}
            accessibilityRole="link"
            onPress={() => open(CONSENT_URL[part.link])}
            style={styles.link}
          >
            {t(`onboarding.account.${part.link}`)}
          </Text>
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: {
    ...tokens.type.body,
    color: tokens.text.base,
    textAlign: 'center',
  },
  // Underlined as well as coloured: a link must not depend on colour alone.
  link: {
    fontFamily: 'Manrope_700Bold',
    color: tokens.brand.violet2,
    textDecorationLine: 'underline',
  },
});
