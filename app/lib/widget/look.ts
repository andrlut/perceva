import type { WidgetDimension, WidgetTab } from './model';

/**
 * Widget "Hoje" — colours and drawings.
 *
 * The app's palettes written out (theme/tokens.ts and tokens.light.ts): the
 * theme module must not be captured here before the app picks one (the theme
 * gate in index.js), and the widget is drawn for the PHONE's light/dark, not
 * for the screen the app happens to be on.
 *
 * Icons are SVG strings: the widget is a picture, and the app's icon fonts
 * are not inside the binary's assets. Plain shapes only (path, circle, rect,
 * polygon, line) with hex colours and separate opacity attributes — the
 * renderer on the phone is AndroidSVG, not react-native-svg.
 */

export type Hex = `#${string}`;

export interface WidgetPalette {
  /** Background gradient, top-left to bottom-right. */
  bgFrom: Hex;
  bgTo: Hex;
  /** A row / card on top of the background. */
  row: Hex;
  rowMuted: Hex;
  line: Hex;
  hi: Hex;
  mid: Hex;
  violet: Hex;
  violetSoft: Hex;
  xp: Hex;
  xpSoft: Hex;
  /** Coin as a fill (icon, pill) and as text on the background. */
  coin: Hex;
  coinText: Hex;
  coinSoft: Hex;
  /** Text on top of a coin-coloured pill. */
  coinInk: Hex;
  warn: Hex;
  dimension: Record<WidgetDimension, Hex>;
}

export const DARK: WidgetPalette = {
  bgFrom: '#1D2358',
  bgTo: '#0A0E26',
  row: '#FFFFFF14',
  rowMuted: '#FFFFFF0A',
  line: '#FFFFFF24',
  hi: '#F2F3FF',
  mid: '#9AA0D4',
  violet: '#9B82FF',
  violetSoft: '#9B82FF2E',
  xp: '#3DD68C',
  xpSoft: '#3DD68C24',
  coin: '#FFC83D',
  coinText: '#FFC83D',
  coinSoft: '#FFC83D24',
  coinInk: '#3A2A00',
  warn: '#FF9F43',
  dimension: {
    health: '#FF6B7A',
    body: '#FF8A3D',
    mind: '#B07BFF',
    wealth: '#FFC83D',
    bonds: '#4DD0FF',
    craft: '#2EC4B6',
  },
};

export const LIGHT: WidgetPalette = {
  bgFrom: '#FFFFFF',
  bgTo: '#E9E6FB',
  row: '#1C20400F',
  rowMuted: '#1C204008',
  line: '#1C204029',
  hi: '#1C2040',
  mid: '#6B70A0',
  violet: '#6A4BF4',
  violetSoft: '#6A4BF41F',
  xp: '#1E9E63',
  xpSoft: '#1E9E631F',
  coin: '#F2B21B',
  coinText: '#A66F0E',
  coinSoft: '#F2B21B2E',
  coinInk: '#3A2A00',
  warn: '#DA7A18',
  dimension: {
    health: '#E85566',
    body: '#E5732A',
    mind: '#7C4DEF',
    wealth: '#C9920A',
    bonds: '#1592C9',
    craft: '#159C8E',
  },
};

/** `#rrggbb` or `#rrggbbaa` → the colour and its opacity, as SVG wants them. */
function paint(color: Hex): { rgb: string; opacity: string } {
  const rgb = color.slice(0, 7);
  const alpha = color.length === 9 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
  return { rgb, opacity: alpha.toFixed(3) };
}

/** No size here: the widget scales each drawing to the box its SvgWidget is
 *  given in the tree, whatever the SVG says. */
function svg(body: string, box: number = 24): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}">${body}</svg>`;
}

function stroked(d: string, color: Hex, width: number = 2): string {
  const { rgb, opacity } = paint(color);
  return `<path d="${d}" fill="none" stroke="${rgb}" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function disc(cx: number, cy: number, r: number, color: Hex): string {
  const { rgb, opacity } = paint(color);
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${rgb}" fill-opacity="${opacity}"/>`;
}

function ring(cx: number, cy: number, r: number, color: Hex, width: number): string {
  const { rgb, opacity } = paint(color);
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${rgb}" stroke-opacity="${opacity}" stroke-width="${width}"/>`;
}

const TAB_PATH: Record<WidgetTab, string> = {
  // The tick of a ticked circle (the circle is added in tabIcon).
  practices: 'M8 12.4 l2.8 2.8 L16 9.6',
  // A gift.
  rewards:
    'M4 9 h16 v4 H4 Z M5.5 13 v7 h13 v-7 M12 9 v11 M12 9 C10.5 5.5 6.5 5.5 7 8 C7.3 9 9 9 12 9 Z M12 9 C13.5 5.5 17.5 5.5 17 8 C16.7 9 15 9 12 9 Z',
  // The hexagon of "Praticada".
  profile: 'M12 3 L19.8 7.5 V16.5 L12 21 L4.2 16.5 V7.5 Z M12 8 L15.5 10 V14 L12 16 L8.5 14 V10 Z',
  // Headphones.
  learn:
    'M4 14 v-2 a8 8 0 0 1 16 0 v2 M3.5 13.5 h3 v6 h-3 Z M17.5 13.5 h3 v6 h-3 Z',
};

export function tabIcon(tab: WidgetTab, color: Hex): string {
  const outline = tab === 'practices' ? ring(12, 12, 9, color, 1.9) : '';
  return svg(outline + stroked(TAB_PATH[tab], color, 1.9));
}

/** The circle on the right of a practice: empty (open) or filled and ticked. */
export function checkMark(done: boolean, p: WidgetPalette): string {
  return done
    ? svg(disc(12, 12, 10, p.xp) + stroked('M7.6 12.4 l3 3 L16.6 9.4', p.bgTo, 2.4))
    : svg(disc(12, 12, 10, p.violetSoft) + ring(12, 12, 9.5, p.violet, 1.8));
}

/** The "+" of a measured practice. */
export function plusMark(p: WidgetPalette): string {
  return svg(disc(12, 12, 10, p.violetSoft) + ring(12, 12, 9.5, p.violet, 1.8) + stroked('M12 7.5 v9 M7.5 12 h9', p.violet, 2.2),
  );
}

export function playMark(p: WidgetPalette): string {
  const { rgb } = paint(p.violet);
  return svg(disc(12, 12, 11, p.violetSoft) + `<path d="M9.6 7.4 v9.2 l7.6 -4.6 Z" fill="${rgb}"/>`,
  );
}

/** The same disc with the two bars: this one is playing here. */
export function pauseMark(p: WidgetPalette): string {
  return svg(disc(12, 12, 11, p.violet) + stroked('M9.5 8 v8 M14.5 8 v8', p.bgTo, 2.6));
}

/** Asked to play, no sound yet. (Nothing moves in a widget: three dots.) */
export function waitMark(p: WidgetPalette): string {
  return svg(disc(12, 12, 11, p.violetSoft) + disc(7.5, 12, 1.6, p.violet) + disc(12, 12, 1.6, p.violet) + disc(16.5, 12, 1.6, p.violet));
}

/** The small hexagon of the 6 / 12 pill. */
export function grainMark(color: Hex): string {
  return svg(stroked('M12 3.5 L19.4 7.75 V16.25 L12 20.5 L4.6 16.25 V7.75 Z', color, 2.2));
}

export function coinMark(p: WidgetPalette): string {
  return svg(disc(12, 12, 10, p.coin) + ring(12, 12, 6.2, p.coinInk, 1.6));
}

export function chevron(color: Hex): string {
  return svg(stroked('M9 6 l6 6 l-6 6', color, 2.2));
}

export function closeMark(color: Hex): string {
  return svg(stroked('M7 7 l10 10 M17 7 l-10 10', color, 2.2));
}

export function undoMark(color: Hex): string {
  return svg(stroked('M9 7 L4.5 11.5 L9 16 M5 11.5 h9 a5 5 0 0 1 0 10 h-2', color, 2.1), 26);
}

/**
 * The day's progress as a ring: a track plus an arc from the top, clockwise.
 * Drawn as an arc path (not a dash pattern) so it does not depend on how the
 * phone's renderer treats dashes.
 */
export function progressRing(done: number, total: number, p: WidgetPalette): string {
  const r = 9;
  const fraction = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  let arc = '';
  if (fraction >= 0.999) {
    arc = ring(12, 12, r, p.xp, 3);
  } else if (fraction > 0) {
    const angle = fraction * 2 * Math.PI;
    const x = (12 + r * Math.sin(angle)).toFixed(2);
    const y = (12 - r * Math.cos(angle)).toFixed(2);
    arc = stroked(`M12 ${12 - r} A${r} ${r} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y}`, p.xp, 3);
  }
  return svg(ring(12, 12, r, p.line, 3) + arc);
}

/**
 * "Praticada" as a radar: one axis per value (6 dimensions, or the 12 subs),
 * the first one on top, clockwise — the same geometry as the app's HexRadar —
 * with three guide rings, the practised shape, and a dot in each axis's
 * colour at the rim. With 12, a sub takes its dimension's colour and the two
 * of a dimension are joined at the rim: the chart reads as six pairs.
 */
export function radarChart(ratios: number[], colors: Hex[], p: WidgetPalette): string {
  const box = 200;
  const c = box / 2;
  const R = 74;
  const n = ratios.length;
  const fine = n > 6;
  const at = (i: number, radius: number) => {
    const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
    return [c + radius * Math.cos(angle), c + radius * Math.sin(angle)] as const;
  };
  const xy = (i: number, radius: number) => at(i, radius).map((v) => v.toFixed(1));
  const points = (radiusOf: (i: number) => number) =>
    ratios.map((_, i) => xy(i, radiusOf(i)).join(',')).join(' ');
  const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

  const line = paint(p.line);
  const mid = paint(p.mid);
  const hi = paint(p.hi);
  const spoke = fine ? 1.2 : 1.5;
  let body = '';
  for (const step of [0.34, 0.67, 1]) {
    body += `<polygon points="${points(() => R * step)}" fill="none" stroke="${line.rgb}" stroke-opacity="${line.opacity}" stroke-width="1.5"/>`;
  }
  ratios.forEach((_, i) => {
    const [x, y] = xy(i, R);
    body += `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="${line.rgb}" stroke-opacity="${line.opacity}" stroke-width="${spoke}"/>`;
  });
  if (ratios.some((v) => v > 0)) {
    body += `<polygon points="${points((i) => R * clamp(ratios[i]))}" fill="${hi.rgb}" fill-opacity="0.16" stroke="${mid.rgb}" stroke-opacity="${mid.opacity}" stroke-width="2.5" stroke-linejoin="round"/>`;
    ratios.forEach((ratio, i) => {
      // Only where something was practised, like the app: the axes at zero
      // would pile their dots up on the centre.
      if (!(ratio > 0)) return;
      const [x, y] = xy(i, R * clamp(ratio));
      body += disc(Number(x), Number(y), fine ? 4 : 5, colors[i] ?? p.mid);
    });
  }
  const rim = R + 16;
  if (fine) {
    // The two subs of a dimension, joined along the rim.
    for (let i = 0; i + 1 < n; i += 2) {
      const [x1, y1] = xy(i, rim);
      const [x2, y2] = xy(i + 1, rim);
      body += stroked(`M${x1} ${y1} A${rim} ${rim} 0 0 1 ${x2} ${y2}`, colors[i] ?? p.mid, 3.5);
    }
  }
  ratios.forEach((_, i) => {
    const [x, y] = xy(i, rim);
    body += disc(Number(x), Number(y), fine ? 5.5 : 7, colors[i] ?? p.mid);
  });
  return svg(body, box);
}
