import type { Ionicons } from '@expo/vector-icons';
import type { Href } from 'expo-router';

import type { ModuleKey } from '@/lib/modules';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * What the Módulos tab needs to know about each module beyond the registry
 * (lib/modules.ts): its glyph and its home screen. Both are `Record`s over
 * ModuleKey, so declaring a module in the registry without a row here does
 * not compile.
 *
 * The glyphs are the ones each module already wears elsewhere (the Home
 * strips, the Eu tab), so a card reads as the same thing the person met
 * there.
 */
export const MODULE_ICON: Record<ModuleKey, IconName> = {
  missoes: 'flash-outline',
  metas: 'flag-outline',
  semana: 'reader-outline',
  skills: 'medal-outline',
  vida: 'sparkles-outline',
  conectividades: 'pulse-outline',
  refeicoes: 'restaurant-outline',
};

/** The screen a switched-on module opens from its card. */
export const MODULE_HOME: Record<ModuleKey, Href> = {
  missoes: '/quests',
  metas: '/goals',
  semana: '/semana',
  skills: '/skills',
  vida: '/vida',
  // Cast: a route added after the typed-routes file was last generated.
  conectividades: '/conectividades' as Href,
  refeicoes: '/refeicoes' as Href,
};
