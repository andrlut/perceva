// ============================================================================
// Pure logic of the two practice reads (0.7.0): list_practices and
// get_practice_catalog. No network, no database — index.ts fetches the rows
// under the user's token and hands them here.
//
// The numbers mirror the server, not a guess: XP per sub = 10 × stars
// (base_xp_for_stars, linear since 20260927000005), coins per sub =
// round(XP × the practice's coin_multiplier), summed over the subs
// (complete_task, 20261013000001). A practice with no sub is coins-only:
// round(10 × coin_stars × multiplier) coins and zero XP. The client mirror is
// rewardForTaskSubs in app/lib/xp.ts — change one, change the three.
// ============================================================================

export const XP_PER_STAR = 10;

/** The free plan's cap on CUSTOM practices (FREE_LIMITS.tasks in the app);
 *  catalog adoptions never count (20260925000001). */
export const FREE_CUSTOM_PRACTICES = 10;

export type SubRow = { sub_id: string; stars: number };

export type SubInfo = { name: string; dimension_id: string };

export type Area = {
  sub_id: string;
  sub: string;
  dimension_id: string | null;
  area: string | null;
  stars: number;
};

export type Reward = {
  xp_per_completion: number;
  coins_per_completion: number;
  coins_only: boolean;
};

/** What one completion pays, by the server's own formula. */
export function rewardFor(
  subs: SubRow[],
  coinMultiplier: number,
  coinStars: number | null,
): Reward {
  const mult = Number.isFinite(coinMultiplier) ? coinMultiplier : 1;
  if (subs.length === 0) {
    const stars = coinStars ?? 0;
    return {
      xp_per_completion: 0,
      coins_per_completion: Math.round(XP_PER_STAR * stars * mult),
      coins_only: true,
    };
  }
  let xp = 0;
  let coins = 0;
  for (const s of subs) {
    const subXp = XP_PER_STAR * Number(s.stars);
    xp += subXp;
    coins += Math.round(subXp * mult);
  }
  return { xp_per_completion: xp, coins_per_completion: coins, coins_only: false };
}

export function areasOf(
  subs: SubRow[],
  subInfo: Map<string, SubInfo>,
  dimLabel: Record<string, string>,
): Area[] {
  return subs.map((s) => {
    const info = subInfo.get(s.sub_id);
    return {
      sub_id: s.sub_id,
      sub: info?.name ?? s.sub_id,
      dimension_id: info?.dimension_id ?? null,
      area: info ? dimLabel[info.dimension_id] ?? info.dimension_id : null,
      stars: Number(s.stars),
    };
  });
}

export type CatalogRow = {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  subs: SubRow[];
  cadence: string;
};

export type CatalogItem = {
  template_id: string;
  title: string;
  description: string | null;
  cadence: string;
  areas: Area[];
  xp_per_completion: number;
  /** At the default multiplier (1×): the user can change it after adopting. */
  coins_per_completion: number;
  you_have: boolean;
};

/**
 * The catalog as the app's Gerenciar › Sugeridas shows it: "already have" is
 * an ACTIVE practice adopted from that template (task.template_id), the same
 * set the app's suggested count subtracts. `subId` keeps only templates that
 * touch that sub; `excludeAdopted` drops the ones the user already has.
 */
export function buildCatalog(
  rows: CatalogRow[],
  adopted: Set<string>,
  subInfo: Map<string, SubInfo>,
  dimLabel: Record<string, string>,
  opts: { subId?: string; dimensionId?: string; excludeAdopted: boolean },
): CatalogItem[] {
  return rows
    .filter((r) => !opts.subId || r.subs.some((s) => s.sub_id === opts.subId))
    .filter((r) =>
      !opts.dimensionId ||
      r.subs.some((s) => subInfo.get(s.sub_id)?.dimension_id === opts.dimensionId)
    )
    .filter((r) => !(opts.excludeAdopted && adopted.has(r.id)))
    .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
    .map((r) => {
      const reward = rewardFor(r.subs, 1, null);
      return {
        template_id: r.id,
        title: r.title,
        description: r.description,
        cadence: r.cadence,
        areas: areasOf(r.subs, subInfo, dimLabel),
        xp_per_completion: reward.xp_per_completion,
        coins_per_completion: reward.coins_per_completion,
        you_have: adopted.has(r.id),
      };
    });
}

// ─── complete_practice (0.8.0): the two-step code ──────────────────────────

export type MarkItem = { task_id: string; date: string; xp?: number; coins?: number };

/**
 * The confirm code of a complete_practice preview, the same shape as
 * update_about_me's (about-me.ts confirmCode): 8 hex chars of a SHA-256 over
 * the user, the exact (practice, day) pairs with the XP and coins shown, and a
 * stamp of the state those pairs were read in (the completions and skips on
 * them, by id). Editing the practice's stars also changes the code. Marking
 * one of them in the app between the preview and the "yes" changes the stamp,
 * so the old code stops matching and the model has to show a fresh preview.
 * The RPC's own lock and one-per-day check are the real guard; this only
 * makes sure what gets written is what the user saw.
 */
export async function markCode(
  userId: string,
  items: MarkItem[],
  stateStamp: string,
): Promise<string> {
  const pairs = items.map((i) => `${i.task_id}|${i.date}|${i.xp ?? 0}|${i.coins ?? 0}`).sort();
  const payload = JSON.stringify([userId, stateStamp, pairs]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return [...new Uint8Array(digest)].slice(0, 4)
    .map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** How far back the chat may mark: today and the two days before. */
export const MARK_DAYS_BACK = 2;
/** Practices per complete_practice call. */
export const MARK_MAX_ITEMS = 5;
