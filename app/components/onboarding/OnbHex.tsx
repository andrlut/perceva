import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { HexRadar, type HexAxis } from '@/components/HexRadar';
import { useT } from '@/lib/i18n';
import { AREA_ORDER, type AreaId } from '@/lib/onboarding/core/types';
import { areaLabel, fmtScore } from '@/lib/onboarding/format';
import { tokens } from '@/theme';

/** Under this the plot has no radius left to draw on (badge 32 + padding 41 per side). */
export const ONB_HEX_MIN_SIZE = 160;

interface Props {
  /** Today's ratings, 0..5. A missing key is "not rated yet", which is not zero. */
  ratings: Partial<Record<AreaId, number>>;
  /** Norte targets of the chosen areas. Given (even empty), the gold outline is drawn. */
  targets?: Partial<Record<AreaId, number>>;
  /** Areas whose vertex is ringed: the lowest ones on the mirror, the chosen ones later. */
  highlight?: AreaId[];
  /** Area names around the figure. Off on the live hexagon of the ratings screen. */
  labels?: boolean;
  /** Outer box, at least ONB_HEX_MIN_SIZE. Default 260. */
  size?: number;
  /** Unique per hexagon on screen (SVG defs share one namespace). */
  idSuffix: string;
}

/**
 * The onboarding's hexagon: filled shape = today, gold outline = where the
 * person wants to be. The outline holds the target on the chosen areas and
 * today's rating on the others, so it leaves the shape only at the chosen
 * vertices.
 */
export function OnbHex({ ratings, targets, highlight, labels = false, size = 260, idSuffix }: Props) {
  const { t } = useT();

  const { axes, list } = useMemo(() => {
    const axisText = (a: AreaId): string => {
      const area = areaLabel(t, a);
      const today = ratings[a];
      const score = today === undefined ? t('onboarding.ratings.unset') : fmtScore(today);
      const target = targets?.[a];
      return target !== undefined
        ? t('onboarding.a11y.hexAxisNorte', { area, score, target: fmtScore(target) })
        : t('onboarding.a11y.hexAxis', { area, score });
    };
    const texts = AREA_ORDER.map(axisText);
    return {
      axes: AREA_ORDER.map(
        (a, j): HexAxis => ({
          dimId: a,
          ratio: (ratings[a] ?? 0) / 5,
          active: ratings[a] !== undefined,
          a11yLabel: texts[j] ?? '',
        }),
      ),
      list: texts.join(t('format.listSeparator')),
    };
  }, [ratings, targets, t]);

  const secondary = useMemo(
    () => (targets ? AREA_ORDER.map((a) => (targets[a] ?? ratings[a] ?? 0) / 5) : undefined),
    [ratings, targets],
  );

  const axisLabels = useMemo(
    () => (labels ? AREA_ORDER.map((a) => areaLabel(t, a)) : undefined),
    [labels, t],
  );

  return (
    <View style={styles.wrap}>
      <HexRadar
        axes={axes}
        zeroIsValue
        secondary={secondary}
        secondaryColor={tokens.semantic.coin}
        highlight={highlight}
        axisLabels={axisLabels}
        size={Math.max(ONB_HEX_MIN_SIZE, size)}
        idSuffix={idSuffix}
        a11yLabel={t(targets ? 'onboarding.a11y.hexNorte' : 'onboarding.a11y.hex', { list })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'center',
  },
});
