// ============================================================================
// perceva-ai — the app's native AI. First feature: "Conte seu dia".
//
// The person dictates their day (the phone's own speech recognizer, so only
// TEXT reaches this server); Claude Haiku 5.5 turns it into a DRAFT — mood,
// tags, note, practices done or skipped on the day being told (today, or a
// past day the person forgot: `date`) — through proposal-only tools,
// and this function validates every line and returns it WITHOUT WRITING.
// The app shows the draft on a card and writes only after the tap on
// Registrar, with the RPCs it already has (complete_task, task_skip, the
// merging mood write) — so the existing Desfazer covers every line.
//
// Guards, in order:
//   1. JWT checked server-side with auth.getUser() (same as perceva-mcp and
//      delete-account). The uid never comes from the body.
//   2. ai_begin (service_role): the `ai` row of app_config (kill-switch,
//      allowlist, `premium_open`, model, caps) — the AI is a Premium benefit
//      (profile.subscription_tier) once `premium_open` is on, the allowlist
//      before that —, the person's CURRENT CONSENT (ai_consent — without it
//      nothing reaches the model: `no_consent`), 6/minute and 30/day per
//      person, the person's AI CREDITS (40 a month, renewed on the 1st,
//      `credit_cost.day_voice` = 1 per send; none left → `rate_month`), a
//      global daily US$ cap summed from the ledger, and the reservation
//      itself (the credit is spent here) — all under one per-person
//      advisory lock (migration 20261125000001).
//   3. Size: the transcript is capped (config max_chars), max_tokens 2048.
//   4. ai_settle writes the real usage; when the model failed or proposed
//      nothing, the credit comes back (refund row, same bucket and date).
//
// Context sent to the model: the day (practices, completions, skips, mood,
// tags) and, after the consent, a short <profile> block — "Sobre você"
// (manner, rhythm, 90-day focus) and "A vida que eu quero" when the `vida`
// module is on. Both live in the user turn, outside the cached system prompt.
//
// Privacy: the transcript is never stored and never logged. The ledger keeps
// numbers only (tokens, cost, latency, line counts). Logs carry the request
// ref and numbers, never content.
//
// Deploy with --no-verify-jwt, like perceva-mcp: the gateway check is tied to
// the legacy signing secret, and the function verifies the JWT itself
// (getUser) before anything else.
// Secret: ANTHROPIC_API_KEY (supabase secrets set …). Without it the function
// answers `not_configured` before reserving anything.
// ============================================================================

import Anthropic from '@anthropic-ai/sdk';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { publishableKey, secretKey } from '../_shared/keys.ts';
import {
  dateLabel,
  daysBetween,
  isDateKey,
  isScheduledOn,
  localDate,
  parseRecurrence,
  sanitizeText,
} from './day.ts';
import {
  aboutFromRow,
  buildProfileBlock,
  buildTools,
  buildUserMessage,
  costMicros,
  extractDraft,
  lifeVisionFromRow,
  SYSTEM_PROMPT,
  type DayCtx,
  type PracticeCtx,
  type TagCatalogEntry,
} from './logic.ts';
import { handleWeek } from './week.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';

/** Hard ceiling before the config is even read (the config's max_chars,
 *  1500 by default, is checked after the reservation). */
const HARD_MAX_CHARS = 4000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function userClient(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, publishableKey(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function adminClient(): SupabaseClient {
  return createClient(SUPABASE_URL, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const anthropic = new Anthropic({
  apiKey: ANTHROPIC_API_KEY || 'missing',
  timeout: 30_000,
  maxRetries: 1,
});

// ─── The day, read under RLS ─────────────────────────────────────────────────

async function loadDay(
  db: SupabaseClient,
  day: string,
  today: string,
  dayEnd: number,
  locale: 'pt' | 'en',
): Promise<{ ctx: DayCtx; tags: TagCatalogEntry[] }> {
  const [tasksRes, compRes, skipRes, moodRes, tagRes] = await Promise.all([
    db.from('task')
      .select('id,title,icon,recurrence,sort_order,created_at')
      .eq('is_archived', false)
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true }),
    db.from('task_completion').select('task_id').eq('completed_local_date', day),
    db.from('task_skip').select('task_id').eq('skipped_for', day),
    db.from('mood_log').select('mood,note,tags').eq('logged_for', day).limit(1),
    db.from('mood_tag')
      .select('slug,label_pt,label_en')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);
  for (const r of [tasksRes, compRes, skipRes, moodRes, tagRes]) {
    if (r.error) throw new Error(`read: ${r.error.message}`);
  }

  const done = new Set((compRes.data ?? []).map((c) => c.task_id as string));
  const skipped = new Set((skipRes.data ?? []).map((s) => s.task_id as string));

  // Open ones first (they get the low refs), then the rest — the order the
  // person sees them on the Home.
  const rows = (tasksRes.data ?? []).map((t) => {
    const id = t.id as string;
    const isDone = done.has(id);
    const isSkipped = skipped.has(id);
    // A practice created after a past day was never open on it: it can be
    // marked done there, not skipped (the Home's `laterTasks`).
    const createdAt = new Date(t.created_at as string);
    const existed = day === today ||
      (Number.isFinite(dayEnd) ? createdAt.getTime() <= dayEnd : localDate(createdAt) <= day);
    const open = existed && !isDone && !isSkipped && isScheduledOn(parseRecurrence(t.recurrence), day);
    return { id, title: t.title as string, icon: (t.icon as string | null) ?? null, open, done: isDone, skipped: isSkipped };
  });
  rows.sort((a, b) => Number(b.open) - Number(a.open));
  const practices: PracticeCtx[] = rows.map((r, i) => ({ ref: `p${i + 1}`, ...r }));

  const m = moodRes.data?.[0] as { mood: number; note: string | null; tags: string[] | null } | undefined;
  return {
    ctx: {
      day,
      dateLabel: dateLabel(day, locale),
      past: day === today
        ? null
        : { today, todayLabel: dateLabel(today, locale), daysAgo: daysBetween(day, today) },
      practices,
      mood: m ? { mood: m.mood, tags: m.tags ?? [], note: m.note } : null,
    },
    tags: (tagRes.data ?? []) as TagCatalogEntry[],
  };
}

// ─── The person's profile, read under RLS ────────────────────────────────────

/**
 * The short <profile> block:
 *   - "Sobre você" (profile_context): the AI's manner, the rhythm, the
 *     90-day focus — core, no module;
 *   - the newest "A vida que eu quero" (life_vision) — only when the `vida`
 *     module is ON for this person (modules are Premium since 2026-10-13: a
 *     free profile reads every module as off, the same rule as the app's
 *     useModules and the MCP).
 * Reached only after ai_begin, so only for people with a current consent.
 *
 * Best effort: a failed read (or a table this environment doesn't have yet)
 * sends the request without that part, never fails it.
 */
async function loadProfile(db: SupabaseClient, uid: string, locale: 'pt' | 'en'): Promise<string | null> {
  try {
    const [profRes, visionRes, aboutRes] = await Promise.all([
      // RLS already scopes these to the caller; the explicit uid keeps it so
      // if a non-self read policy is ever added to one of the tables.
      db.from('profile').select('modules,subscription_tier').eq('id', uid).limit(1),
      db.from('life_vision')
        .select('headline,scene_1,scene_1_dim,scene_2,scene_2_dim,scene_3,scene_3_dim')
        .eq('character_id', uid)
        .order('created_at', { ascending: false })
        .limit(1),
      db.from('profile_context')
        .select('ai_tone,ai_push,ai_avoid,wake_time,sleep_time,work_start,work_end,best_time,focus_90d,focus_set_at')
        .eq('character_id', uid)
        .limit(1),
    ]);
    const p = profRes.error ? null : profRes.data?.[0];
    const modules = (p?.modules ?? {}) as Record<string, unknown>;
    const vidaOn = p?.subscription_tier === 'premium' && modules.vida === true;
    const vision = vidaOn && !visionRes.error
      ? lifeVisionFromRow(visionRes.data?.[0] as Record<string, unknown> | undefined, locale)
      : null;
    const about = aboutRes.error
      ? null
      : aboutFromRow(aboutRes.data?.[0] as Record<string, unknown> | undefined, new Date());
    return buildProfileBlock(vision, about);
  } catch {
    return null;
  }
}

// ─── HTTP ────────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { ok: false, reason: 'method' });

  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return json(401, { ok: false, reason: 'unauthorized' });
  const token = auth.slice(7).trim();
  const db = userClient(token);
  const { data: who, error: whoErr } = await db.auth.getUser();
  if (whoErr || !who?.user) return json(401, { ok: false, reason: 'unauthorized' });
  const uid = who.user.id;

  let body: { action?: unknown; text?: unknown; today?: unknown; date?: unknown; day_end?: unknown; locale?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, reason: 'bad_request' });
  }
  // "Resumo da semana" (Premium): its own file, same JWT check above.
  if (body.action === 'week') {
    const r = await handleWeek(body as Record<string, unknown>, {
      db, admin: adminClient(), uid, anthropic, configured: Boolean(ANTHROPIC_API_KEY),
    });
    return json(r.status, r.body);
  }
  if (body.action !== 'day_voice') return json(400, { ok: false, reason: 'bad_request' });

  const text = typeof body.text === 'string' ? sanitizeText(body.text) : '';
  if (!text) return json(200, { ok: false, reason: 'empty_text' });
  if (text.length > HARD_MAX_CHARS) return json(200, { ok: false, reason: 'too_long', max_chars: 1500 });
  const locale: 'pt' | 'en' = body.locale === 'en' ? 'en' : 'pt';

  // The app's "today" is the device's local day (the Home's). Trust it within
  // a day of the server's own reading, so a stale clock can't reach back.
  const serverToday = localDate(new Date());
  const today = isDateKey(body.today) && Math.abs(daysBetween(serverToday, body.today)) <= 1
    ? body.today
    : serverToday;

  // The day being told: today, unless the app names a past one. A date that
  // can't be honored is refused before anything is reserved, never swapped
  // for another day — the app writes the draft on the day it asked for.
  const day = body.date ?? today;
  if (!isDateKey(day) || day > today) return json(200, { ok: false, reason: 'bad_date' });
  // When that day ended on the phone (its timezone, not ours). It only says
  // which of the person's own practices already existed on a past day.
  const dayEnd = typeof body.day_end === 'string' ? Date.parse(body.day_end) : NaN;

  if (!ANTHROPIC_API_KEY) return json(200, { ok: false, reason: 'not_configured' });

  // ── Reserve ────────────────────────────────────────────────────────────────
  const admin = adminClient();
  const ref = crypto.randomUUID();
  const { data: begin, error: beginErr } = await admin.rpc('ai_begin', {
    p_user: uid,
    p_ref: ref,
    p_feature: 'day_voice',
  });
  if (beginErr) {
    console.error('perceva-ai: ai_begin failed', beginErr.code ?? '', beginErr.message);
    return json(500, { ok: false, reason: 'server' });
  }
  const gate = begin as {
    ok: boolean; reason?: string; model?: string; max_chars?: number;
    used_today?: number; per_day?: number; used_month?: number; per_month?: number;
    credits_left?: number; credits_month?: number;
  };
  // What the screen needs to redraw the balance (used_month/per_month are in
  // credits too, for the builds that only read those two).
  const balance = {
    used_today: gate.used_today,
    per_day: gate.per_day,
    used_month: gate.used_month,
    per_month: gate.per_month,
    credits_left: gate.credits_left,
    credits_month: gate.credits_month,
  };
  if (!gate.ok) {
    // `no_consent` → the app shows the consent screen; `rate_month` → "os
    // créditos deste mês acabaram". Nothing was reserved or spent.
    return json(200, { ok: false, reason: gate.reason ?? 'disabled', ...balance });
  }

  const started = Date.now();
  const model = gate.model ?? 'claude-haiku-5-5';
  let usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };

  const settle = async (status: 'ok' | 'empty' | 'failed') => {
    const { error } = await admin.rpc('ai_settle', {
      p_ref: ref,
      p_status: status,
      p_tokens_in: usage.input_tokens,
      p_tokens_out: usage.output_tokens,
      p_cache_read: usage.cache_read_input_tokens,
      p_cache_write: usage.cache_creation_input_tokens,
      p_cost_micros: costMicros(model, usage),
      p_latency_ms: Date.now() - started,
    });
    if (error) console.error('perceva-ai: ai_settle failed', ref, error.message);
    // Numbers only — never the transcript or the draft.
    console.log(JSON.stringify({
      ref, status, model,
      in: usage.input_tokens, out: usage.output_tokens,
      cr: usage.cache_read_input_tokens, cw: usage.cache_creation_input_tokens,
      ms: Date.now() - started,
    }));
  };

  if (text.length > (gate.max_chars ?? 1500)) {
    await settle('failed');
    return json(200, { ok: false, reason: 'too_long', max_chars: gate.max_chars ?? 1500, refunded: true });
  }

  try {
    const [{ ctx, tags }, profile] = await Promise.all([
      loadDay(db, day, today, dayEnd, locale),
      loadProfile(db, uid, locale),
    ]);

    const response = await anthropic.messages.create({
      model,
      max_tokens: 2048,
      output_config: { effort: 'low' },
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      tools: buildTools(tags),
      tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content: buildUserMessage(ctx, text, tags, profile) }],
    });

    usage = {
      input_tokens: response.usage.input_tokens ?? 0,
      output_tokens: response.usage.output_tokens ?? 0,
      cache_read_input_tokens: response.usage.cache_read_input_tokens ?? 0,
      cache_creation_input_tokens: response.usage.cache_creation_input_tokens ?? 0,
    };

    if (response.stop_reason === 'refusal') {
      await settle('failed');
      return json(200, { ok: false, reason: 'ai_failed', refunded: true });
    }

    const { draft, remark, lines, dropped } = extractDraft(response.content, ctx, tags);
    if (lines === 0) {
      await settle('empty');
      return json(200, { ok: false, reason: 'not_understood', remark, refunded: true });
    }

    await settle('ok');
    return json(200, {
      ok: true,
      request_id: ref,
      draft,
      remark,
      lines,
      dropped,
      ...balance,
    });
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    console.error('perceva-ai: failed', ref, status ?? '', err instanceof Error ? err.name : 'unknown');
    await settle('failed');
    return json(200, { ok: false, reason: 'ai_failed', refunded: true });
  }
});
