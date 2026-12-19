import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import {
  characterKeys,
  useCharacter,
  type CharacterWithProfile,
} from '@/lib/api/character';
import { screenTimeShownHere } from '@/lib/connect/screenTimeIOS';
import { mealsLiberado } from '@/lib/meals/flags';
import { supabase } from '@/lib/supabase';

/**
 * Per-user opt-in modules — the foundation of the "simple by default,
 * powerful by choice" direction. `profile.modules` (jsonb) stores only the
 * keys the user explicitly flipped; everything else falls back to
 * MODULE_DEFAULTS, so shipping a new module never rewrites stored rows.
 *
 * Modules are PREMIUM (owner, 2026-10-13 — reverses the original "module ≠
 * premium" rule), except the ones declared `premium: false`. A free profile
 * reads every Premium module as OFF whatever it has stored, so the gates
 * below hide the surfaces exactly like a switched-off module; the stored
 * flags are kept untouched, so subscribing brings back whatever the user had
 * turned on. A free module reads its stored value on every plan. The
 * Settings switches and the Módulos cards route a free user to
 * /premium?source=modules only for a Premium module.
 *
 * Derived from the shared `character/me` query (useIsPremium precedent):
 * zero extra fetch, survives reinstall, syncs across devices.
 */
export type ModuleKey =
  | 'semana'
  | 'missoes'
  | 'metas'
  | 'skills'
  | 'vida'
  | 'conectividades'
  | 'refeicoes';

export interface ModuleDef {
  key: ModuleKey;
  /** What a fresh profile gets before the user ever touches the switch. */
  default: boolean;
  /** Needs Premium. false = the module works on a free account too (its
   *  switch flips and its screen opens there). */
  premium: boolean;
  /** Whether this build offers the module at all (a kill-switch, a gate by
   *  build). Without it: no card, no switch, and the module reads OFF
   *  whatever is stored. Omitted = always offered. */
  available?: () => boolean;
}

/**
 * Central module registry — the single place a module is declared. The
 * Settings "Módulos" card maps over this, and the i18n keys follow the
 * registry shape (`profile.modules.{key}` / `{key}Desc`). Adding a module =
 * one entry here + the two i18n strings + the gates on its surfaces.
 *
 * Every default is FALSE — simple is the factory setting (owner decision,
 * 2026-08-28). The core loop (practices + mood + Avaliação) needs no key;
 * everything computed on top of it starts hidden and is one switch away.
 */
export const MODULE_REGISTRY: readonly ModuleDef[] = [
  // Missões — the health missions counted in days ("5 de 7 noites", ⚡ when
  // the practice marks itself) and the sub-star challenges, with deadlines
  // and claimable rewards. To open it to free accounts, flip `premium` to
  // false (like Conectividades): free then gets the board, capped by the
  // server's FREE_LIMITS of 3 active quests. The connector still reads every
  // module as off on a free account (perceva-mcp, get_profile_summary): that
  // is a second, separate edit there, and a deploy.
  { key: 'missoes', default: false, premium: true },
  // Metas — deadline-bound goals (every non-sub_stars quest kind). Shares
  // the quest table with Missões but is its own product surface and key.
  { key: 'metas', default: false, premium: true },
  // Minha Semana — the weekly sheet + Monday ritual.
  { key: 'semana', default: false, premium: true },
  // Habilidades — personal records with medal ladders. Co-gate: with it
  // off, quest templates that require reach_skill_value are filtered from
  // the Metas browse so no startable quest points at an invisible entity.
  { key: 'skills', default: false, premium: true },
  // A vida que eu quero — the dream life in three things, each in an area,
  // plus guilt-free subs, cuts and the first practice (table life_vision,
  // versioned). Its card sits on top of Eu › Desejada, above the Norte.
  { key: 'vida', default: false, premium: true },
  // Conectividades — sleep, exercise and steps (Health Connect / Apple
  // Saúde) and screen time, read on the device (lib/connect). The FIRST FREE
  // module, and it has to be: the App Store forbids monetizing the Screen
  // Time APIs (guideline 4.10) and says paid functionality must not depend
  // on granting access to health data (5.1.1(ii)).
  { key: 'conectividades', default: false, premium: false },
  // Comer bem — the meals of the day, each noted as bem / mais ou menos /
  // mal / pulei (lib/meals, kept on this phone). Under it, ONE ordinary
  // practice ("Comer bem", Nutrição) that the day's last note completes; the
  // practice lists leave it out and the Hoje card is its door
  // (lib/meals/module.ts). Perceva Dev only while the owner tries it. Free
  // for now: Premium × free is decided before the store.
  { key: 'refeicoes', default: false, premium: false, available: mealsLiberado },
  // Conte seu dia is NOT a key here on purpose: its switch is the AI consent
  // in Ajustes › Sua IA (owner, 2026-11-25). A second "Conte seu dia" switch
  // in this card read as the same thing and left the door hidden.
];

/**
 * The i18n key of a module text, given its usual key. Conectividades on an
 * iPhone binary without Screen Time reads the health-only twin (`<key>Ios`:
 * `profile.modules.conectividadesDescIos`, `hub.modules.conectividades.offIos`,
 * `…emptyIos`), see screenTimeShownHere. Every other module, and every
 * other build, reads the key as is.
 */
export function moduleTextKey(module: ModuleKey, key: string): string {
  return module === 'conectividades' && !screenTimeShownHere() ? `${key}Ios` : key;
}

/** The registry as this build offers it: the cards in Módulos and the
 *  switches in Ajustes map over this, never over MODULE_REGISTRY. */
export function shownModules(): readonly ModuleDef[] {
  return MODULE_REGISTRY.filter((def) => def.available?.() ?? true);
}

export const MODULE_DEFAULTS: Record<ModuleKey, boolean> = Object.fromEntries(
  MODULE_REGISTRY.map((def) => [def.key, def.default]),
) as Record<ModuleKey, boolean>;

/** Whether each module needs Premium (the registry's `premium`, by key). */
export const MODULE_NEEDS_PREMIUM: Record<ModuleKey, boolean> = Object.fromEntries(
  MODULE_REGISTRY.map((def) => [def.key, def.premium]),
) as Record<ModuleKey, boolean>;

const ALL_OFF: Record<ModuleKey, boolean> = Object.fromEntries(
  MODULE_REGISTRY.map((def) => [def.key, false]),
) as Record<ModuleKey, boolean>;

export function useModules(): Record<ModuleKey, boolean> {
  const { data } = useCharacter();
  // Fails closed like useIsPremium: while the profile loads, nothing is on.
  if (!data) return ALL_OFF;
  const stored = (data.profile.modules ?? {}) as Partial<
    Record<ModuleKey, boolean>
  >;
  const merged = { ...MODULE_DEFAULTS, ...stored };
  const premium = data.profile.subscription_tier === 'premium';
  // Free: a Premium module reads OFF (its stored flag is kept for the day
  // the person subscribes); a free module keeps its own value. A module this
  // build doesn't offer reads OFF on every plan.
  return Object.fromEntries(
    MODULE_REGISTRY.map((def) => [
      def.key,
      (def.available?.() ?? true) && (premium || !def.premium) && merged[def.key] === true,
    ]),
  ) as Record<ModuleKey, boolean>;
}

export function useModuleEnabled(key: ModuleKey): boolean {
  return useModules()[key];
}

/**
 * Route gate for module-owned screens — call at the top of every screen a
 * module owns. Bounces home once the profile has loaded and the module is
 * off (covers deep links). Returns fail-closed: `false` until the profile
 * loads, so screens can feed it straight into their query `enabled` and
 * never fetch for a module the user turned off.
 */
export function useRequireModule(key: ModuleKey): boolean {
  const router = useRouter();
  const { data } = useCharacter();
  const enabled = useModuleEnabled(key);
  const ready = data != null;
  useEffect(() => {
    if (ready && !enabled) router.replace('/');
  }, [ready, enabled, router]);
  return ready && enabled;
}

/**
 * Route gate for screens SHARED by more than one module (quest-create and
 * quest-detail serve both Missões and Metas): pass while ANY of the keys is
 * on, bounce home when the profile has loaded and every one is off. Same
 * fail-closed contract as useRequireModule.
 */
export function useRequireAnyModule(keys: readonly ModuleKey[]): boolean {
  const router = useRouter();
  const { data } = useCharacter();
  const modules = useModules();
  const enabled = keys.some((k) => modules[k]);
  const ready = data != null;
  useEffect(() => {
    if (ready && !enabled) router.replace('/');
  }, [ready, enabled, router]);
  return ready && enabled;
}

/**
 * Flip one module flag. Read-modify-write over the cached profile so unknown
 * keys written by newer app versions are preserved (forward-compat across
 * OTA updates); last-write-wins between devices is acceptable single-user.
 *
 * Each write sends the WHOLE `modules` object, so two writes in flight could
 * land out of order and the older payload would erase the newer flag — easy
 * to hit on the Módulos tab, where cards are tapped one after another and
 * "Desfazer" follows a switch within seconds. `scope` makes the writes run
 * one at a time (each optimistic update still paints at once; the request
 * waits its turn and reads the cache when it runs). A failed write restores
 * only its own key, never a snapshot of the whole profile, so it cannot
 * undo a neighbour's optimistic flag.
 */
export function useSetModule() {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: 'profile-modules' },
    mutationFn: async (params: { key: ModuleKey; value: boolean }) => {
      const cached = qc.getQueryData<CharacterWithProfile>(characterKeys.me());
      if (!cached) throw new Error('Profile not loaded yet');
      const next = { ...cached.profile.modules, [params.key]: params.value };
      const { error } = await supabase
        .from('profile')
        .update({ modules: next })
        .eq('id', cached.profile.id);
      if (error) throw error;
    },
    onMutate: async (params) => {
      await qc.cancelQueries({ queryKey: characterKeys.me() });
      const prev = qc.getQueryData<CharacterWithProfile>(characterKeys.me());
      const stored = (prev?.profile.modules ?? {}) as Record<string, boolean>;
      const had = Object.prototype.hasOwnProperty.call(stored, params.key);
      const prevValue = stored[params.key];
      if (prev) {
        qc.setQueryData<CharacterWithProfile>(characterKeys.me(), {
          ...prev,
          profile: {
            ...prev.profile,
            modules: { ...prev.profile.modules, [params.key]: params.value },
          },
        });
      }
      return { had, prevValue };
    },
    onError: (_err, params, ctx) => {
      if (!ctx) return;
      qc.setQueryData<CharacterWithProfile>(characterKeys.me(), (cur) => {
        if (!cur) return cur;
        const next: Record<string, boolean> = { ...cur.profile.modules };
        if (ctx.had) next[params.key] = ctx.prevValue;
        else delete next[params.key];
        return { ...cur, profile: { ...cur.profile, modules: next } };
      });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: characterKeys.me() });
    },
  });
}
