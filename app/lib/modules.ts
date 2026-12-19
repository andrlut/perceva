import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import {
  characterKeys,
  useCharacter,
  type CharacterWithProfile,
} from '@/lib/api/character';
import { supabase } from '@/lib/supabase';
import type { WEEKLY_CHALLENGE_FLAG } from '@/lib/weeklyChallenge/rules';

/**
 * Per-user opt-in modules — the foundation of the "simple by default,
 * powerful by choice" direction. `profile.modules` (jsonb) stores only the
 * keys the user explicitly flipped; everything else falls back to
 * MODULE_DEFAULTS, so shipping a new module never rewrites stored rows.
 *
 * Modules are PREMIUM (owner, 2026-10-13 — reverses the original "module ≠
 * premium" rule). A free profile reads every module as OFF whatever it has
 * stored, so the gates below hide the surfaces exactly like a switched-off
 * module; the stored flags are kept untouched, so subscribing brings back
 * whatever the user had turned on. The Settings switches route a free user
 * to /premium?source=modules instead of flipping.
 *
 * Derived from the shared `character/me` query (useIsPremium precedent):
 * zero extra fetch, survives reinstall, syncs across devices.
 */
export type ModuleKey = 'semana' | 'missoes' | 'metas' | 'skills' | 'vida';

/**
 * Chaves que moram em `profile.modules` sem serem módulos: opt-ins GRÁTIS,
 * fora de MODULE_REGISTRY e do corte Premium de useModules. Só passam pelo
 * mesmo gravador (useSetModule), pra uma escrita não atropelar a outra.
 *   desafio  Desafio da semana (lib/weeklyChallenge)
 */
export type ProfileFlagKey = typeof WEEKLY_CHALLENGE_FLAG;

export interface ModuleDef {
  key: ModuleKey;
  /** What a fresh profile gets before the user ever touches the switch. */
  default: boolean;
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
  // Missões — sub-star challenges with deadlines and claimable rewards.
  { key: 'missoes', default: false },
  // Metas — deadline-bound goals (every non-sub_stars quest kind). Shares
  // the quest table with Missões but is its own product surface and key.
  { key: 'metas', default: false },
  // Minha Semana — the weekly sheet + Monday ritual.
  { key: 'semana', default: false },
  // Habilidades — personal records with medal ladders. Co-gate: with it
  // off, quest templates that require reach_skill_value are filtered from
  // the Metas browse so no startable quest points at an invisible entity.
  { key: 'skills', default: false },
  // A vida que eu quero — the dream life in three things, each in an area,
  // plus guilt-free subs, cuts and the first practice (table life_vision,
  // versioned). Its card sits on top of Eu › Desejada, above the Norte.
  { key: 'vida', default: false },
  // Conte seu dia is NOT a key here on purpose: its switch is the AI consent
  // in Ajustes › Sua IA (owner, 2026-11-25). A second "Conte seu dia" switch
  // in this card read as the same thing and left the door hidden.
];

export const MODULE_DEFAULTS: Record<ModuleKey, boolean> = Object.fromEntries(
  MODULE_REGISTRY.map((def) => [def.key, def.default]),
) as Record<ModuleKey, boolean>;

const ALL_OFF: Record<ModuleKey, boolean> = Object.fromEntries(
  MODULE_REGISTRY.map((def) => [def.key, false]),
) as Record<ModuleKey, boolean>;

export function useModules(): Record<ModuleKey, boolean> {
  const { data } = useCharacter();
  // Fails closed like useIsPremium: while the profile loads, nothing is on.
  if (data?.profile.subscription_tier !== 'premium') return ALL_OFF;
  const stored = (data.profile.modules ?? {}) as Partial<
    Record<ModuleKey, boolean>
  >;
  return { ...MODULE_DEFAULTS, ...stored };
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
    mutationFn: async (params: { key: ModuleKey | ProfileFlagKey; value: boolean }) => {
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
