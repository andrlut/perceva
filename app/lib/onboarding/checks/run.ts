/**
 * Runner of the onboarding core checks. The app has no test runner, so this
 * compiles with the TypeScript compiler alone (core/ and checks/ import
 * nothing outside themselves) and runs on Node. Never imported by the app.
 *
 *   cd app
 *   npx tsc --strict --target es2022 --module commonjs --skipLibCheck \
 *     --outDir "$TEMP/onb-check" lib/onboarding/core/*.ts lib/onboarding/checks/*.ts
 *   node "$TEMP/onb-check/checks/run.js"
 *
 * Prints one block per failure and throws at the end if any failed.
 */
import { CATALOG, otherOfArea, practiceById, practicesOfArea } from '../core/catalog';
import { addDays, daysBetweenKeys, daysSinceEpoch2026Utc, isOnOrBefore, localDateKey } from '../core/dates';
import {
  allEqual,
  closerArea,
  emptyDraft,
  firstIncomplete,
  freshenVote,
  isExpired,
  isSaveable,
  lowestAreas,
  normalizeDraft,
  ratingsComplete,
  reviveDraft,
} from '../core/draft';
import { decideOnbGate, passesNow } from '../core/gate';
import { accountButtons, nextScreen, prevScreen, progress, resumeScreen } from '../core/machine';
import { mirrorLines } from '../core/mirror';
import { buildPayload, isSaveable as isSaveableFromPayload, rhythmToBestTime, rhythmToReminder } from '../core/payload';
import { parseReferrer } from '../core/referrerParse';
import { canMarkToday, opensTomorrow, reasonFor, smallestMarkable, suggest, swapTarget } from '../core/suggest';
import type { OnbDraft, ScreenId } from '../core/types';
import { AREA_ORDER, FLOW, STEP_ID, SUBS_BY_AREA } from '../core/types';
import {
  AREA_ORDER_CASES,
  BUTTONS_CASES,
  EXPIRE_CASES,
  FRESHEN_CASES,
  GATE_CASES,
  GATE_SEQUENCES,
  INCOMPLETE_CASES,
  MACHINE_CASES,
  MIRROR_CASES,
  MIRROR_EXTRA_CASES,
  NORMALIZE_CASES,
  PAYLOAD_CASES,
  PAYLOAD_FULL,
  PAYLOAD_KEYS,
  PASSES_CASES,
  PROGRESS_CASES,
  REASON_CASES,
  REFERRER_CASES,
  RESUME_CASES,
  REVIVE_CASES,
  RHYTHM_CASES,
  SMALLEST_CASES,
  SUGGEST_CASES,
  SWAP_CASES,
  WEEKDAY_TABLE,
} from './cases';

const NOW = '2026-12-23T12:00:00.000Z';

let passed = 0;
let failed = 0;
const groups: string[] = [];

/** JSON with sorted keys, so two objects compare whatever order their keys were written in. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) => {
    if (typeof x === 'object' && x !== null && !Array.isArray(x)) {
      const src = x as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(src).sort()) out[k] = src[k];
      return out;
    }
    return x;
  });
}

function check(name: string, got: unknown, want: unknown): void {
  const a = canon(got);
  const b = canon(want);
  if (a === b) {
    passed++;
    return;
  }
  failed++;
  console.log(`FAIL ${name}\n  got:  ${a}\n  want: ${b}`);
}

function group(name: string, run: () => void): void {
  const before = passed + failed;
  run();
  groups.push(`${name}: ${passed + failed - before}`);
}

function make(partial: Partial<OnbDraft> | null): OnbDraft | null {
  return partial === null ? null : { ...emptyDraft(NOW), ...partial };
}

function must(partial: Partial<OnbDraft>): OnbDraft {
  return { ...emptyDraft(NOW), ...partial };
}

group('machine', () => {
  for (const c of MACHINE_CASES) {
    const d = must(c.draft);
    check(`machine ${c.name}: next`, nextScreen(c.from, d, c.ctx), c.next);
    check(`machine ${c.name}: prev`, prevScreen(c.from, d, c.ctx), c.prev);
  }
  for (const c of RESUME_CASES) {
    check(`resume ${c.name}`, resumeScreen(make(c.draft), c.ctx, c.post), c.resume);
  }
  for (const c of BUTTONS_CASES) {
    check(`accountButtons ${c.name}`, accountButtons(c.ctx), c.buttons);
  }
  for (const c of PROGRESS_CASES) {
    check(`progress ${c.name}`, progress(c.screen, make(c.draft), c.ctx), c.progress);
  }
  // Walking forward from welcome reaches closing on every path, and every step can be walked back.
  for (const c of MACHINE_CASES) {
    const d = must(c.draft);
    let at: ScreenId | null = 'welcome';
    let hops = 0;
    let last: ScreenId = 'welcome';
    while (at !== null && hops < 20) {
      last = at;
      at = nextScreen(at, d, c.ctx);
      hops++;
    }
    check(`machine ${c.name}: the walk ends on closing`, last, 'closing');
  }
});

group('types', () => {
  check('FLOW has the 15 screens', FLOW.length, 15);
  check('FLOW has no repeated screen', new Set(FLOW).size, 15);
  check('every screen has a STEP_ID entry', Object.keys(STEP_ID).sort(), [...FLOW].sort());
  check('14 distinct step ids (save has none)', new Set(FLOW.map((s) => STEP_ID[s]).filter((x) => x !== null)).size, 14);
  check('six areas', AREA_ORDER, ['health', 'body', 'mind', 'wealth', 'bonds', 'craft']);
  check('twelve sub-areas, none repeated', new Set(AREA_ORDER.flatMap((a) => [...SUBS_BY_AREA[a]])).size, 12);
});

group('catalog', () => {
  check('12 practices', CATALOG.length, 12);
  check('ids are unique', new Set(CATALOG.map((p) => p.id)).size, 12);
  check('size ranks are 1..12', CATALOG.map((p) => p.sizeRank).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const p of CATALOG) {
    check(`${p.id}: sub-area belongs to its area`, SUBS_BY_AREA[p.area].includes(p.sub), true);
    check(`${p.id}: preview pay is stars x 10`, p.xp, p.stars * 10);
    check(`${p.id}: everyDay only for daily`, p.everyDay, p.recurrence.type === 'daily');
    check(`${p.id}: a "where" line unless it is on Today every day`, p.whereKey === null, p.everyDay);
    check(`${p.id}: named weekdays only with fixed days`, p.daysKey !== null, p.recurrence.type === 'weekly' && !!p.recurrence.days);
    check(`${p.id}: practiceById`, practiceById(p.id)?.id, p.id);
    check(`${p.id}: otherOfArea is the other sub-area of the same area`, [otherOfArea(p.id)?.area, otherOfArea(p.id)?.sub !== p.sub], [p.area, true]);
  }
  for (const c of AREA_ORDER_CASES) {
    check(`practicesOfArea ${c.area}`, practicesOfArea(c.area).map((p) => p.id), c.ids);
  }
  check('practiceById unknown', practiceById('nope'), null);
});

group('suggest', () => {
  for (const c of SUGGEST_CASES) {
    const got = suggest(c.input);
    check(`suggest ${c.name}: ids`, got.map((s) => s.id), c.ids);
    check(`suggest ${c.name}: fills the count`, got.length, c.input.count);
    check(`suggest ${c.name}: no repeated practice`, new Set(got.map((s) => s.id)).size, got.length);
    if (c.reasons) check(`suggest ${c.name}: reasons`, got.map((s) => s.reason), c.reasons);
    if (c.input.closer === null || c.input.closer.choice === 'circle') {
      check(`suggest ${c.name}: romance absent by default`, got.some((s) => s.id === 'romance_intentional_date'), false);
    }
  }
  for (const c of REASON_CASES) check(`reasonFor ${c.name}`, reasonFor(c.id, c.input), c.reason);
  for (const c of SWAP_CASES) check(`swapTarget ${c.name}`, swapTarget(c.id, c.offered), c.target);
  for (const row of WEEKDAY_TABLE) {
    const p = practiceById(row.id);
    check(`weekday table knows ${row.id}`, p !== null, true);
    if (!p) continue;
    for (let w = 0; w < 7; w++) {
      check(`canMarkToday ${row.id} weekday ${w}`, canMarkToday(p, w), row.mark[w]);
      check(`opensTomorrow ${row.id} weekday ${w}`, opensTomorrow(p, w), row.tomorrow[w]);
    }
  }
  check('the weekday table covers the whole catalog', WEEKDAY_TABLE.map((r) => r.id), CATALOG.map((p) => p.id));
  for (const c of SMALLEST_CASES) check(`smallestMarkable ${c.name}`, smallestMarkable(c.ids, c.weekday), c.id);
});

group('mirror', () => {
  for (const c of [...MIRROR_CASES, ...MIRROR_EXTRA_CASES]) {
    check(`mirror ${c.name}`, mirrorLines(c.ratings), c.lines);
  }
  check('the nine deck examples are all there', MIRROR_CASES.length, 9);
});

group('referrer', () => {
  for (const c of REFERRER_CASES) {
    check(`referrer ${c.name}`, parseReferrer(c.raw, new Date(c.today), c.maxAgeDays), c.result);
  }
});

group('gate', () => {
  for (const c of GATE_CASES) check(`gate ${c.name}`, decideOnbGate(c.input), c.decision);
  for (const c of PASSES_CASES) check(`passesNow ${c.name}`, passesNow(c.input, decideOnbGate(c.input)), c.passes);
  // Launch by launch, doing what the hook does: an account the decision lets
  // through is written into `device.passed` before the next step.
  for (const seq of GATE_SEQUENCES) {
    let passedAccounts: string[] = [];
    seq.steps.forEach((s, n) => {
      const input = { ...s.input, device: { ...s.input.device, passed: passedAccounts } };
      const got = decideOnbGate(input);
      check(`gate sequence ${seq.name}, step ${n + 1} (${s.note})`, [got.target, got.adoptDraft], [s.target, s.adoptDraft ?? false]);
      if (passesNow(input, got) && input.userId !== null) passedAccounts = [...passedAccounts, input.userId];
    });
  }
});

group('payload', () => {
  for (const c of PAYLOAD_CASES) {
    const d = must(c.draft);
    const first = buildPayload(d, c.mode, c.localDate);
    check(`payload ${c.name}`, first, c.payload);
    check(`payload ${c.name}: identical JSON twice`, JSON.stringify(buildPayload(d, c.mode, c.localDate)), JSON.stringify(first));
    check(`payload ${c.name}: the ten keys, in order`, Object.keys(first), PAYLOAD_KEYS);
    check(`payload ${c.name}: mood is null`, first.mood, null);
    check(`payload ${c.name}: ratings are numbers`, AREA_ORDER.every((a) => typeof first.ratings[a] === 'number'), true);
    check(`payload ${c.name}: far below 8192 bytes`, JSON.stringify(first).length < 2048, true);
    check(`payload ${c.name}: the motive never leaves the phone`, /motive|plan"|quitApps|understand|behind|looking/.test(JSON.stringify(first)), false);
    // A stored draft read back gives the same bytes.
    const revived = reviveDraft(JSON.parse(JSON.stringify(d)));
    check(`payload ${c.name}: same payload after a storage round trip`, revived ? JSON.stringify(buildPayload(revived, c.mode, c.localDate)) : null, JSON.stringify(first));
  }
  // A retry may differ only in `mode` and the top-level `local_date`.
  const full = must(PAYLOAD_FULL);
  const a = buildPayload(full, 'new', '2026-12-23');
  const b = buildPayload(full, 'update', '2026-12-25');
  check('payload retry: only mode and local_date differ', { ...b, mode: a.mode, local_date: a.local_date }, a);
  check('payload retry: first_vote keeps its own date', b.first_vote?.local_date, '2026-12-22');
  // Where the ratings came from stays on the phone (the server fingerprints the payload).
  check('payload: the site marks never leave the phone', buildPayload({ ...full, fromSite: true, siteEdited: true }, 'new', '2026-12-23'), a);
  // Signed in with a vote that is too old: the payload goes without it.
  const stale = freshenVote(full, '2026-12-30', true);
  check('payload after freshenVote (signed in, 8 days): no first vote', buildPayload(stale.draft, 'new', '2026-12-30').first_vote, null);
  check('payload after freshenVote: voteDropped', stale.voteDropped, true);
  for (const c of RHYTHM_CASES) {
    const r = rhythmToReminder(c.rhythm);
    check(`rhythmToReminder ${String(c.rhythm)}`, r, c.reminder);
    check(`rhythmToReminder ${String(c.rhythm)}: inside what Ajustes accepts (04:00 to 13:45)`, r.hour >= 4 && r.hour <= 13 && r.minute % 15 === 0, true);
    check(`rhythmToBestTime ${String(c.rhythm)}`, rhythmToBestTime(c.rhythm), c.bestTime);
  }
});

group('draft', () => {
  const empty = emptyDraft(NOW);
  check('emptyDraft', [empty.v, empty.screen, empty.createdAt, empty.updatedAt, empty.plan, empty.account.uid], [1, 'welcome', NOW, NOW, null, null]);
  check('ratingsComplete empty', ratingsComplete(empty), false);
  check('allEqual needs the six ratings', allEqual({ health: 3, body: 3 }), false);
  check('allEqual', allEqual({ health: 3, body: 3, mind: 3, wealth: 3, bonds: 3, craft: 3 }), true);
  check('lowestAreas in area order', lowestAreas({ health: 2, body: 1, mind: 3, wealth: 1, bonds: 4, craft: 5 }), ['body', 'wealth']);
  check('lowestAreas with nothing rated', lowestAreas({}), []);
  check('closerArea is the first of the lowest', closerArea({ health: 2, body: 1, mind: 3, wealth: 1, bonds: 4, craft: 5 }), 'body');

  for (const c of INCOMPLETE_CASES) {
    const d = must(c.draft);
    check(`firstIncomplete ${c.name}`, firstIncomplete(d), c.first);
    check(`isSaveable ${c.name}`, isSaveable(d), c.first === null);
    check(`isSaveable (re-exported by payload) ${c.name}`, isSaveableFromPayload(d), c.first === null);
    // The save step redirects to firstIncomplete; the resolver must resolve to the same screen
    // for a signed-in draft at the account step, or the two would bounce it between them.
    const reached: OnbDraft = { ...d, screen: 'save', account: { ...d.account, reached: true } };
    check(
      `resolver agrees with the save step: ${c.name}`,
      resumeScreen(reached, { platform: 'ios', hasSession: true, appleEnabled: true, googleEnabled: false }, null),
      c.first ?? 'save',
    );
  }

  for (const c of NORMALIZE_CASES) {
    const prev = normalizeDraft(must(c.base));
    const next = normalizeDraft({ ...prev, ...c.change }, prev);
    for (const key of Object.keys(c.expect) as (keyof OnbDraft)[]) {
      check(`normalize ${c.name}: ${key}`, next[key], c.expect[key]);
    }
    check(`normalize ${c.name}: applying it again changes nothing`, normalizeDraft(next), next);
    check(`normalize ${c.name}: the base was already stable`, normalizeDraft(prev), prev);
  }

  for (const c of FRESHEN_CASES) {
    const d = must(c.draft);
    const out = freshenVote(d, c.today, c.signedIn);
    check(`freshenVote ${c.name}: voteDropped`, out.voteDropped, c.voteDropped);
    if (c.expect === null) {
      check(`freshenVote ${c.name}: untouched`, out.draft === d, true);
    } else {
      check(`freshenVote ${c.name}: changed`, out.draft === d, false);
      for (const key of Object.keys(c.expect) as (keyof OnbDraft)[]) {
        check(`freshenVote ${c.name}: ${key}`, out.draft[key], c.expect[key]);
      }
    }
  }

  for (const c of EXPIRE_CASES) {
    check(`isExpired ${c.name}`, isExpired({ createdAt: c.createdAt }, Date.parse(c.now), c.maxAgeDays), c.expired);
  }

  for (const c of REVIVE_CASES) check(`reviveDraft ${c.name}`, reviveDraft(c.value) !== null, c.ok);
  const stored: unknown = JSON.parse(JSON.stringify(must(PAYLOAD_FULL)));
  check('reviveDraft gives back a stored draft unchanged', reviveDraft(stored), normalizeDraft(must(PAYLOAD_FULL)));
  check('a normalized full draft equals what was written', normalizeDraft(must(PAYLOAD_FULL)), must(PAYLOAD_FULL));
});

group('dates', () => {
  check('localDateKey pads and uses the local day', localDateKey(new Date(2026, 11, 5, 23, 59)), '2026-12-05');
  check('addDays crosses the year', localDateKey(addDays(new Date(2026, 11, 31, 10, 0), 1)), '2027-01-01');
  check('addDays goes back', localDateKey(addDays(new Date(2027, 0, 1, 10, 0), -1)), '2026-12-31');
  check('daysSinceEpoch2026Utc day 0', daysSinceEpoch2026Utc(new Date('2026-01-01T00:00:00Z')), 0);
  check('daysSinceEpoch2026Utc 2026-12-23 is day 356', daysSinceEpoch2026Utc(new Date('2026-12-23T18:00:00Z')), 356);
  check('isOnOrBefore the same day', isOnOrBefore('2027-01-31', '2027-01-31'), true);
  check('isOnOrBefore the day after', isOnOrBefore('2027-02-01', '2027-01-31'), false);
  check('daysBetweenKeys', daysBetweenKeys('2026-12-17', '2026-12-23'), 6);
  check('daysBetweenKeys backwards', daysBetweenKeys('2026-12-23', '2026-12-17'), -6);
  check('daysBetweenKeys over a leap day', daysBetweenKeys('2028-02-28', '2028-03-01'), 2);
});

console.log(groups.join('\n'));
console.log(`${passed} checks passed, ${failed} failed`);
if (failed > 0) throw new Error(`onboarding checks: ${failed} failed`);
