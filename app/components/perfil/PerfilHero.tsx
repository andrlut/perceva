import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BonecoFoto } from '@/components/boneco/BonecoFoto';
import { BonecoWeb } from '@/components/boneco/BonecoWeb';
import { Emblema } from '@/components/Emblema';
import { PersonalizarSheet } from '@/components/perfil/PersonalizarSheet';
import { EmblemaLegend } from '@/components/perfil/EmblemaLegend';
import { trackOnce } from '@/lib/analytics';
import { useCharacter } from '@/lib/api/character';
import { bonecoLiberado } from '@/lib/boneco/flags';
import { useBoneco } from '@/lib/boneco/store';
import { bonecoWebViewAvailable } from '@/lib/boneco/webview';
import { useEmblemaState } from '@/lib/emblema';
import { resolvePalette, useActiveTitle } from '@/lib/identity';
import { useT } from '@/lib/i18n';
import { useMetaLookup } from '@/lib/i18n/meta';
import { tokens } from '@/theme';

const EMBLEM = 200;
/** The Emblema over its legend, when the boneco holds the top (below). */
const LEGEND_EMBLEM = 120;
/** The live boneco's stage: a fixed box, so the page never resizes the
 *  scroll it sits in. Taller than wide — the boneco stands. */
const LIVE_W = 240;
const LIVE_H = 280;

/**
 * O topo do /perfil: o Emblema grande, o nome, o título e a frase.
 *
 * É aqui que o emblema aparece inteiro — cinco anéis e os satélites das
 * subs — porque só neste tamanho dá para ler o que cada canal diz. Na capa
 * ele é a versão de três anéis, sem satélites.
 *
 * A legenda de baixo existe para ENSINAR a ler o emblema: cada número dela
 * corresponde a um canal, na mesma ordem. Ela é informativa e não tem
 * botão — a capa e o topo do perfil não dizem o que fazer depois.
 *
 * Fase 1 mostra o arquétipo DISC como título, que é o comportamento que a
 * capa já tinha. Escolher entre os títulos dos vários instrumentos é a
 * Fase 2, junto com `profile.identity`.
 *
 * Boneco (only where bonecoLiberado): with a saved look, the LIVE boneco
 * takes the Emblema's place (a tap on it opens the editor); with a look but
 * no WebView in this binary, its still photo does; with no look, the
 * Emblema stays. The doors to the editor — "Monte o seu boneco" with no
 * look, "Editar boneco" with one — exist only where the editor can open.
 * While the boneco holds the top, a smaller Emblema heads the legend: the
 * legend reads the Emblema line by line ("os braços dourados", "o brilho
 * atrás"), and the Perfil tab shows the photo too, so without this the
 * legend would explain a drawing that is nowhere on screen.
 */
export function PerfilHero() {
  const { t } = useT();
  const character = useCharacter();
  const emblema = useEmblemaState();
  const meta = useMetaLookup();
  const active = useActiveTitle();
  const [customizing, setCustomizing] = useState(false);
  const router = useRouter();
  // null while the boneco is off for this build or not loaded yet; `ready`
  // tells "no look" from "not known yet", so the CTA never flashes.
  const { ready: bonecoReady, guardado } = useBoneco();
  const canEdit = bonecoLiberado() && bonecoWebViewAvailable;
  const openEditor = (source: 'perfil_cta' | 'perfil_pill' | 'perfil_live') =>
    router.push(`/boneco?source=${source}`);

  // The live stage gave up on THIS look (a new Salvar remounts it, so the
  // flag is keyed by the look's `em`).
  const [liveDownFor, setLiveDownFor] = useState<string | null>(null);
  const liveDown = guardado != null && liveDownFor === guardado.em;
  // The top still shows the Emblema: no look, or a look with no photo
  // whose live stage is absent or fell back (BonecoFoto then draws it).
  const emblemOnTop =
    !guardado || (guardado.foto == null && (!bonecoWebViewAvailable || liveDown));

  // A saved look this binary cannot draw live: counted once per account.
  const noLive = guardado != null && !bonecoWebViewAvailable;
  useEffect(() => {
    if (noLive) {
      void trackOnce('boneco.unavailable.no_webview', 'avatar_live_unavailable', {
        reason: 'no_webview',
      });
    }
  }, [noLive]);

  const identity = character.data?.profile.identity;
  const displayName = character.data?.profile.display_name ?? '';
  // O título escolhido, com queda para o vigente do DISC — a mesma regra
  // que a capa segue, para as duas telas nunca discordarem.
  const title = active?.label ?? null;
  const phrase = active?.phrase ?? null;

  // As subs que o emblema está desenhando agora, em texto — responde
  // "quem são aquelas bolinhas" sem precisar tocar em nada.
  // Enquanto carrega não se afirma nada. Antes o retrato zerado vinha
  // acompanhado de "Sem prática nos últimos 30 dias" — uma afirmação falsa
  // sobre quem praticou todo dia, dita no primeiro instante da tela.
  const practiceLabel = emblema.loading
    ? ' '
    : emblema.center
      ? [emblema.center, ...emblema.satellites]
          .slice(0, 3)
          .map((s) => meta.sub(s.subId).label.toLowerCase())
          .join(', ')
      : t('perfil.emblema.noPractice');

  const emblem = (
    <Emblema
      state={emblema}
      size={EMBLEM}
      rings={5}
      showOrbit
      palette={resolvePalette(identity?.palette)}
      idSuffix="perfil"
    />
  );
  const photo = guardado ? (
    <BonecoFoto foto={guardado.foto} size={EMBLEM} accessibilityLabel={t('boneco.photo.a11y')}>
      {emblem}
    </BonecoFoto>
  ) : null;

  return (
    <View style={styles.root}>
      {guardado && bonecoWebViewAvailable ? (
        // One element for screen readers: the page has no controls in this
        // mode, and "activate" opens the editor like the page's own tap.
        <View
          style={styles.live}
          accessible
          accessibilityRole="button"
          accessibilityLabel={t('boneco.live.a11y')}
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'activate') openEditor('perfil_live');
          }}
        >
          <BonecoWeb
            // A new Salvar remounts the stage with the new look.
            key={guardado.em}
            modo="vivo"
            style={styles.liveStage}
            loading={<View style={styles.liveCenter}>{photo}</View>}
            fallback={() => <View style={styles.liveCenter}>{photo}</View>}
            onUnavailable={() => setLiveDownFor(guardado.em)}
            onToque={() => openEditor('perfil_live')}
          />
        </View>
      ) : (
        (photo ?? emblem)
      )}

      <View style={styles.textCol}>
        <Text style={styles.name} numberOfLines={1}>
          {displayName}
        </Text>
        {title && <Text style={styles.title}>{title.toUpperCase()}</Text>}
        {phrase && (
          <Text style={styles.phrase} numberOfLines={3}>
            {phrase}
          </Text>
        )}

        <Text style={styles.subs}>{practiceLabel}</Text>
      </View>

      {/* No look yet: the door to the editor, under the Emblema. */}
      {canEdit && bonecoReady && !guardado ? (
        <Pressable
          onPress={() => openEditor('perfil_cta')}
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={t('boneco.cta.a11y')}
        >
          <View style={styles.ctaIcon}>
            <Ionicons name="body-outline" size={20} color={tokens.brand.violet2} />
          </View>
          <View style={styles.ctaText}>
            <Text style={styles.ctaTitle}>{t('boneco.cta.title')}</Text>
            <Text style={styles.ctaBody}>{t('boneco.cta.body')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={tokens.text.dim} />
        </Pressable>
      ) : null}

      {emblemOnTop ? null : (
        <Emblema
          state={emblema}
          size={LEGEND_EMBLEM}
          rings={5}
          showOrbit
          palette={resolvePalette(identity?.palette)}
          idSuffix="perfil-legend"
        />
      )}
      <EmblemaLegend state={emblema} />

      <View style={styles.pills}>
        <Pressable
          onPress={() => setCustomizing(true)}
          style={({ pressed }) => [styles.customize, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons
            name="color-palette-outline"
            size={15}
            color={tokens.brand.violet2}
          />
          <Text style={styles.customizeText}>{t('personalizar.title')}</Text>
        </Pressable>
        {canEdit && guardado ? (
          <Pressable
            onPress={() => openEditor('perfil_pill')}
            style={({ pressed }) => [styles.customize, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={t('boneco.edit.a11y')}
          >
            <Ionicons name="body-outline" size={15} color={tokens.brand.violet2} />
            <Text style={styles.customizeText}>{t('boneco.edit.label')}</Text>
          </Pressable>
        ) : null}
      </View>

      <PersonalizarSheet
        visible={customizing}
        onClose={() => setCustomizing(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    // Espaço em volta para o emblema respirar — o halo dele transborda a
    // própria caixa, então apertar aqui corta o brilho da leitura.
    paddingTop: tokens.space[5],
    paddingBottom: tokens.space[5],
    gap: tokens.space[4],
  },
  textCol: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: tokens.space[4],
  },
  name: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.3,
    color: tokens.text.hi,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 1.4,
    color: tokens.semantic.coinLight,
  },
  phrase: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
    color: tokens.text.mid,
    textAlign: 'center',
    marginTop: 2,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: tokens.space[2],
    marginTop: tokens.space[2],
  },
  customize: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingVertical: tokens.space[2],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(155, 130, 255, 0.30)',
  },
  live: {
    width: LIVE_W,
    height: LIVE_H,
  },
  liveStage: {
    flex: 1,
  },
  liveCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space[3],
    alignSelf: 'stretch',
    paddingVertical: tokens.space[3],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.border.strong,
    backgroundColor: tokens.bg.surface,
  },
  ctaIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.bg.surface2,
  },
  ctaText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  ctaTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
    lineHeight: 18,
    color: tokens.text.hi,
  },
  ctaBody: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    lineHeight: 17,
    color: tokens.text.mid,
  },
  customizeText: {
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    letterSpacing: 0.3,
    color: tokens.brand.violet2,
  },
  subs: {
    fontFamily: 'Manrope_500Medium',
    fontSize: 11,
    lineHeight: 16,
    color: tokens.text.dim,
    textAlign: 'center',
    marginTop: 4,
  },
});
