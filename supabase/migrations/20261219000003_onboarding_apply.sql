-- migration: 20261219000003_onboarding_apply.sql
-- purpose: server side of the new onboarding. One atomic, idempotent save
--          (apply_onboarding) that writes everything the person answered on
--          the device once the account exists, backed by a receipt table.
--
-- affected tables: onboarding_receipt (new). Written through existing RPCs or
--                  directly: character_sub_score, assessment_log,
--                  dimension_note, profile_context, task, task_sub,
--                  task_completion (+ character, character_dimension via
--                  complete_task), mood_log. No existing object is altered.
-- new rpcs:        apply_onboarding(jsonb) -> jsonb   (authenticated)
--                  _onb_parse_date(text), _onb_parse_ts(text), _onb_score(jsonb)
--                  (private helpers, no client grant)
-- breaking?        no - purely additive; old clients never call it.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--   * The client never sends stars or pay: the first completion is replayed
--     through complete_task with NO overrides.
--   * mode 'new' on an account that already has data writes nothing and
--     answers 'existing_account'. mode 'update' overwrites only what the
--     header of apply_onboarding lists.
--   * The receipt stores no answer, only that the save happened and what it
--     produced.

begin;

-- The FK to character needs a lock that conflicts with writes to it: fail fast
-- and retry rather than queue the app.
set local lock_timeout = '3s';

-- ─── 1. Receipt ───────────────────────────────────────────────────────────
create table public.onboarding_receipt (
  character_id    uuid primary key references public.character(id) on delete cascade,
  v               smallint    not null,
  mode            text        not null check (mode in ('new', 'update')),
  fingerprint     text        not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  local_date      date        not null,
  applied_at      timestamptz not null default now(),
  last_applied_at timestamptz not null default now(),
  assessed_at     timestamptz not null,
  completion_id   uuid,
  result          jsonb       not null
);

comment on table public.onboarding_receipt is
  'One row per account that saved the new onboarding (apply_onboarding). '
  'Idempotency key of the save and marker of the quick assessment. Holds no answer.';
comment on column public.onboarding_receipt.character_id is
  'The account. Primary key: one receipt per account. Cascade: deleted with the account.';
comment on column public.onboarding_receipt.v is
  'Payload version that was applied (1).';
comment on column public.onboarding_receipt.mode is
  'Mode of the last successful apply: new | update.';
comment on column public.onboarding_receipt.fingerprint is
  'sha256 hex of the payload minus mode, top-level local_date and first_vote. Same value = retry '
  'of the same draft (already_applied); different value = another draft (existing_account in mode new).';
comment on column public.onboarding_receipt.local_date is
  'Device day of the save, clamped to utc today +/- 1. Day zero of the account for the metric.';
comment on column public.onboarding_receipt.applied_at is
  'First successful apply. Never changes.';
comment on column public.onboarding_receipt.last_applied_at is
  'Last successful apply (differs from applied_at only after an update).';
comment on column public.onboarding_receipt.assessed_at is
  'When the six quick ratings were written. The assessment is still the quick one while no '
  'character_sub_score row (self or questionnaire) has updated_at > assessed_at.';
comment on column public.onboarding_receipt.completion_id is
  'task_completion created by the replay of the first vote, when one was credited. No FK: the '
  'person may undo it; the id then simply matches nothing.';
comment on column public.onboarding_receipt.result is
  'What the apply answered (tasks, completion, first_vote, mood), returned again on a retry.';

alter table public.onboarding_receipt enable row level security;

create policy "onboarding_receipt_self_select" on public.onboarding_receipt
  for select to authenticated using (character_id = auth.uid());

-- New tables get ALL for anon/authenticated by Supabase default: take it back,
-- then give the client the one thing it needs. Only apply_onboarding writes.
revoke all on table public.onboarding_receipt from public, anon, authenticated;
grant select on table public.onboarding_receipt to authenticated;

-- ─── 2. Private helpers ────────────────────────────────────────────────────
-- 'YYYY-MM-DD' -> date, anything else -> null. Never raises.
create or replace function public._onb_parse_date(p text)
returns date
language plpgsql
stable
set search_path = ''
as $$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then
    return null;
  end if;
  return p::date;
exception when others then
  return null;
end $$;

-- ISO 8601 with seconds and an explicit zone ('Z' or +hh:mm) -> timestamptz,
-- anything else -> null. Never raises. JS toISOString() always matches.
create or replace function public._onb_parse_ts(p text)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if p is null
     or p !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then
    return null;
  end if;
  return p::timestamptz;
exception when others then
  return null;
end $$;

-- JSON number between 0 and 5 in steps of 0.5 -> numeric, anything else -> null.
create or replace function public._onb_score(p jsonb)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  n numeric;
begin
  if p is null or jsonb_typeof(p) <> 'number' then
    return null;
  end if;
  n := (p #>> '{}')::numeric;
  if n < 0 or n > 5 or (n * 2) <> trunc(n * 2) then
    return null;
  end if;
  return n;
end $$;

revoke execute on function public._onb_parse_date(text) from public, anon, authenticated;
revoke execute on function public._onb_parse_ts(text)   from public, anon, authenticated;
revoke execute on function public._onb_score(jsonb)     from public, anon, authenticated;

-- ─── 3. apply_onboarding ───────────────────────────────────────────────────
-- Payload v1:
--   { v: 1, local_date, ratings{6}, lower_sub|null,
--     norte{areas[1..2], targets{area: n}, want{area: text<=140}},
--     best_time|null, practices[0..5], first_vote{template_id, completed_at, local_date}|null,
--     mood{value, local_date}|null, mode: 'new'|'update' }
-- Result:
--   { status: 'applied'|'already_applied'|'existing_account',
--     tasks: [{template_id, task_id}], completion: {xp_granted, coins_granted}|null,
--     first_vote: 'credited'|'already_done'|'too_old'|'future'|'measured'|null,
--     mood: 'written'|'kept_existing'|'out_of_window'|null }
--
-- mode 'new' on an account that already has data: writes NOTHING, 'existing_account'.
-- mode 'update' OVERWRITES: the 12 self scores; desired targets of the chosen
--   areas; want only where a phrase is given; best_time only when not null; the
--   mood value of that day. It only ADDS: matters on chosen areas, practices not
--   already active, one completion if that task has none on that date.
--   It NEVER deletes, archives, unmarks, or touches today / notes / tags.
create or replace function public.apply_onboarding(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_dims       constant text[] := array['health', 'body', 'mind', 'wealth', 'bonds', 'craft'];
  c_keys       constant text[] := array['v', 'local_date', 'ratings', 'lower_sub', 'norte',
                                        'best_time', 'practices', 'first_vote', 'mood', 'mode'];
  c_max_bytes  constant integer := 8192;
  c_back_days  constant integer := 7;

  v_uid          uuid := auth.uid();
  v_today        date := (now() at time zone 'utc')::date;

  v_key          text;
  v_mode         text;
  v_fp           text;
  v_receipt      public.onboarding_receipt%rowtype;
  v_has_receipt  boolean := false;
  v_has_data     boolean := false;

  v_local        date;
  v_ratings      jsonb;
  v_dim          text;
  v_sub          text;
  v_num          numeric;
  v_min          numeric;
  v_lower        text;
  v_lower_dim    text;

  v_norte        jsonb;
  v_areas        text[];
  v_targets      jsonb;
  v_want         jsonb;
  v_wants        jsonb := '{}'::jsonb;   -- area -> cleaned phrase
  v_text         text;

  v_best         text;

  v_practices    text[];
  v_tpl          text;
  v_pos          integer := 0;
  v_n            integer;

  v_fv           jsonb;
  v_fv_tpl       text;
  v_fv_at        timestamptz;
  v_fv_date      date;
  v_fv_task      uuid;
  v_fv_status    text;

  v_mood         jsonb;
  v_mood_val     smallint;
  v_mood_date    date;
  v_mood_status  text;

  v_task_id       uuid;
  v_tasks         jsonb := '[]'::jsonb;
  v_done          jsonb;
  v_completion    jsonb;
  v_completion_id uuid;
  v_result        jsonb;
begin
  -- ── 1. who ──
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  -- ── 2. shape ──
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'onb_payload_not_object' using errcode = '22023', hint = 'onboarding';
  end if;
  if octet_length(p_payload::text) > c_max_bytes then
    raise exception 'onb_payload_too_large' using errcode = '22023', hint = 'onboarding';
  end if;
  select t.k into v_key from unnest(c_keys) as t(k) where not (p_payload ? t.k) limit 1;
  if v_key is not null then
    raise exception 'onb_missing_key' using errcode = '22023', hint = 'onboarding', detail = v_key;
  end if;
  if public._onb_score(p_payload -> 'v') is distinct from 1 then
    raise exception 'onb_version_unsupported' using errcode = '22023', hint = 'onboarding';
  end if;
  v_mode := p_payload ->> 'mode';
  if jsonb_typeof(p_payload -> 'mode') <> 'string' or v_mode not in ('new', 'update') then
    raise exception 'onb_mode_invalid' using errcode = '22023', hint = 'onboarding';
  end if;

  -- ── 3. one save at a time per account, then the receipt ──
  perform pg_advisory_xact_lock(hashtextextended('onboarding:' || v_uid::text, 0));

  -- first_vote stays out of the hash: between retries of one draft the client drops a
  -- vote that got too old to be paid, and that retry must still be recognised.
  v_fp := encode(sha256(convert_to((p_payload - 'mode' - 'local_date' - 'first_vote')::text, 'UTF8')), 'hex');

  select * into v_receipt from public.onboarding_receipt r where r.character_id = v_uid;
  v_has_receipt := found;
  if v_has_receipt and v_receipt.fingerprint = v_fp then
    return jsonb_build_object('status', 'already_applied') || v_receipt.result;
  end if;

  -- ── 4. validation (nothing is written before every field passed) ──
  -- 4.1 local_date: must parse; a wrong clock is clamped, never fatal.
  v_local := public._onb_parse_date(p_payload ->> 'local_date');
  if v_local is null then
    raise exception 'onb_local_date_invalid' using errcode = '22023', hint = 'onboarding';
  end if;
  v_local := greatest(v_today - 1, least(v_today + 1, v_local));

  -- 4.2 ratings: exactly the six areas, 0..5 step 0.5.
  v_ratings := p_payload -> 'ratings';
  if jsonb_typeof(v_ratings) <> 'object' then
    raise exception 'onb_ratings_invalid' using errcode = '22023', hint = 'onboarding', detail = 'ratings';
  end if;
  if (select count(*) from jsonb_object_keys(v_ratings)) <> 6 then
    raise exception 'onb_ratings_invalid' using errcode = '22023', hint = 'onboarding', detail = 'keys';
  end if;
  foreach v_dim in array c_dims loop
    if public._onb_score(v_ratings -> v_dim) is null then
      raise exception 'onb_ratings_invalid' using errcode = '22023', hint = 'onboarding', detail = v_dim;
    end if;
  end loop;
  select min((e.value #>> '{}')::numeric) into v_min from jsonb_each(v_ratings) as e;

  -- 4.3 lower_sub: null, or a sub of an area that holds the lowest rating.
  if jsonb_typeof(p_payload -> 'lower_sub') = 'null' then
    v_lower := null;
  elsif jsonb_typeof(p_payload -> 'lower_sub') = 'string' then
    v_lower := p_payload ->> 'lower_sub';
    select ds.dimension_id into v_lower_dim from public.dimension_sub ds where ds.id = v_lower;
    if not found or not (v_lower_dim = any (c_dims)) then
      raise exception 'onb_lower_sub_invalid' using errcode = '22023', hint = 'onboarding', detail = left(v_lower, 60);
    end if;
    if (v_ratings ->> v_lower_dim)::numeric <> v_min then
      raise exception 'onb_lower_sub_not_lowest' using errcode = '22023', hint = 'onboarding', detail = v_lower;
    end if;
  else
    raise exception 'onb_lower_sub_invalid' using errcode = '22023', hint = 'onboarding', detail = 'type';
  end if;

  -- 4.4 norte.
  v_norte := p_payload -> 'norte';
  if jsonb_typeof(v_norte) <> 'object' then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'norte';
  end if;
  if not (v_norte ? 'areas') or not (v_norte ? 'targets') or not (v_norte ? 'want') then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'keys';
  end if;
  v_targets := v_norte -> 'targets';
  v_want    := v_norte -> 'want';
  if jsonb_typeof(v_norte -> 'areas') <> 'array'
     or jsonb_typeof(v_targets) <> 'object'
     or jsonb_typeof(v_want) <> 'object' then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'types';
  end if;
  if jsonb_array_length(v_norte -> 'areas') not between 1 and 2 then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'areas';
  end if;
  if exists (select 1 from jsonb_array_elements(v_norte -> 'areas') as e(value)
              where jsonb_typeof(e.value) <> 'string') then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'areas';
  end if;
  select array_agg(t.x order by t.ord) into v_areas
    from jsonb_array_elements_text(v_norte -> 'areas') with ordinality as t(x, ord);
  if exists (select 1 from unnest(v_areas) as a(x) where not (a.x = any (c_dims)))
     or (select count(distinct a.x) from unnest(v_areas) as a(x)) <> cardinality(v_areas) then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'areas';
  end if;
  if (select count(*) from jsonb_object_keys(v_targets)) <> cardinality(v_areas) then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'targets';
  end if;
  foreach v_dim in array v_areas loop
    if public._onb_score(v_targets -> v_dim) is null then
      raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'targets';
    end if;
  end loop;
  if exists (select 1 from jsonb_object_keys(v_want) as k(x) where not (k.x = any (v_areas))) then
    raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'want';
  end if;
  foreach v_dim in array v_areas loop
    if v_want ? v_dim and jsonb_typeof(v_want -> v_dim) <> 'null' then
      if jsonb_typeof(v_want -> v_dim) <> 'string' then
        raise exception 'onb_norte_invalid' using errcode = '22023', hint = 'onboarding', detail = 'want';
      end if;
      -- same cleaning as the dimension_note_touch trigger; blank = no phrase.
      v_text := nullif(btrim(regexp_replace(v_want ->> v_dim, '\s+', ' ', 'g')), '');
      if v_text is not null then
        if char_length(v_text) > 140 then
          raise exception 'onb_want_too_long' using errcode = '22023', hint = 'onboarding', detail = v_dim;
        end if;
        v_wants := v_wants || jsonb_build_object(v_dim, v_text);
      end if;
    end if;
  end loop;

  -- 4.5 best_time.
  if jsonb_typeof(p_payload -> 'best_time') = 'null' then
    v_best := null;
  elsif jsonb_typeof(p_payload -> 'best_time') = 'string'
        and (p_payload ->> 'best_time') in ('morning', 'afternoon', 'evening') then
    v_best := p_payload ->> 'best_time';
  else
    raise exception 'onb_best_time_invalid' using errcode = '22023', hint = 'onboarding';
  end if;

  -- 4.6 practices: 0..5 distinct catalog ids.
  if jsonb_typeof(p_payload -> 'practices') <> 'array' then
    raise exception 'onb_practices_invalid' using errcode = '22023', hint = 'onboarding', detail = 'type';
  end if;
  v_n := jsonb_array_length(p_payload -> 'practices');
  if v_n > 5 then
    raise exception 'onb_practices_invalid' using errcode = '22023', hint = 'onboarding', detail = 'count';
  end if;
  if exists (select 1 from jsonb_array_elements(p_payload -> 'practices') as e(value)
              where jsonb_typeof(e.value) <> 'string') then
    raise exception 'onb_practices_invalid' using errcode = '22023', hint = 'onboarding', detail = 'type';
  end if;
  select coalesce(array_agg(t.x order by t.ord), '{}'::text[]) into v_practices
    from jsonb_array_elements_text(p_payload -> 'practices') with ordinality as t(x, ord);
  if (select count(distinct a.x) from unnest(v_practices) as a(x)) <> v_n then
    raise exception 'onb_practices_invalid' using errcode = '22023', hint = 'onboarding', detail = 'duplicate';
  end if;
  select a.x into v_tpl from unnest(v_practices) as a(x)
   where not exists (select 1 from public.task_template tt where tt.id = a.x)
   limit 1;
  if v_tpl is not null then
    raise exception 'onb_template_unknown' using errcode = '22023', hint = 'onboarding', detail = left(v_tpl, 60);
  end if;

  -- 4.7 first_vote.
  v_fv := p_payload -> 'first_vote';
  if jsonb_typeof(v_fv) = 'null' then
    v_fv := null;
  elsif jsonb_typeof(v_fv) <> 'object' then
    raise exception 'onb_first_vote_invalid' using errcode = '22023', hint = 'onboarding', detail = 'type';
  else
    if not (v_fv ? 'template_id') or jsonb_typeof(v_fv -> 'template_id') <> 'string' then
      raise exception 'onb_first_vote_invalid' using errcode = '22023', hint = 'onboarding', detail = 'template_id';
    end if;
    v_fv_tpl  := v_fv ->> 'template_id';
    v_fv_at   := public._onb_parse_ts(v_fv ->> 'completed_at');
    v_fv_date := public._onb_parse_date(v_fv ->> 'local_date');
    if v_fv_at is null then
      raise exception 'onb_first_vote_invalid' using errcode = '22023', hint = 'onboarding', detail = 'completed_at';
    end if;
    if v_fv_date is null then
      raise exception 'onb_first_vote_invalid' using errcode = '22023', hint = 'onboarding', detail = 'local_date';
    end if;
    -- a local date is never more than a day away from the UTC date of the same instant
    if abs((v_fv_at at time zone 'utc')::date - v_fv_date) > 1 then
      raise exception 'onb_first_vote_invalid' using errcode = '22023', hint = 'onboarding', detail = 'date_mismatch';
    end if;
    if not (v_fv_tpl = any (v_practices)) then
      raise exception 'onb_first_vote_not_in_practices' using errcode = '22023', hint = 'onboarding';
    end if;
  end if;

  -- 4.8 mood.
  v_mood := p_payload -> 'mood';
  if jsonb_typeof(v_mood) = 'null' then
    v_mood := null;
  elsif jsonb_typeof(v_mood) <> 'object' then
    raise exception 'onb_mood_invalid' using errcode = '22023', hint = 'onboarding', detail = 'type';
  else
    if not (v_mood ? 'value') or jsonb_typeof(v_mood -> 'value') <> 'number' then
      raise exception 'onb_mood_invalid' using errcode = '22023', hint = 'onboarding', detail = 'value';
    end if;
    v_num := (v_mood ->> 'value')::numeric;
    if v_num not in (1, 2, 3, 4, 5) then
      raise exception 'onb_mood_invalid' using errcode = '22023', hint = 'onboarding', detail = 'value';
    end if;
    v_mood_val  := v_num::smallint;
    v_mood_date := public._onb_parse_date(v_mood ->> 'local_date');
    if v_mood_date is null then
      raise exception 'onb_mood_invalid' using errcode = '22023', hint = 'onboarding', detail = 'local_date';
    end if;
  end if;

  -- ── 5. existing account: mode 'new' never touches an account that has data ──
  if v_mode = 'new' then
    v_has_data :=
         exists (select 1 from public.task t where t.character_id = v_uid)
      or exists (select 1 from public.assessment_log al where al.character_id = v_uid)
      or exists (select 1 from public.character_sub_score s
                  where s.character_id = v_uid
                    and (s.score > 0 or s.score_decimal is not null or s.source <> 'self'))
      or exists (select 1 from public.dimension_note dn where dn.character_id = v_uid)
      or exists (select 1 from public.profile_context pc
                  where pc.character_id = v_uid and pc.best_time is not null);
    if v_has_receipt or v_has_data then
      return jsonb_build_object(
        'status', 'existing_account', 'tasks', '[]'::jsonb,
        'completion', null, 'first_vote', null, 'mood', null);
    end if;
  end if;

  -- ── 6. locks: tasks that already exist first, then the character row ──
  perform 1 from public.task t
   where t.character_id = v_uid
     and t.is_archived = false
     and coalesce(t.origin_template_id, t.template_id) = any (v_practices)
   order by t.id
     for no key update;

  perform 1 from public.character c where c.id = v_uid for update;
  if not found then
    raise exception 'onb_no_character' using errcode = '22023', hint = 'onboarding';
  end if;

  -- ── 7. writes ──
  -- 7.1 six ratings -> twelve self scores (lower_sub gets half a point less).
  for v_sub, v_dim in
    select ds.id, ds.dimension_id
      from public.dimension_sub ds
     where ds.dimension_id = any (c_dims)
     order by ds.dimension_id, ds.sort_order
  loop
    v_num := (v_ratings ->> v_dim)::numeric;
    if v_sub = v_lower then
      v_num := greatest(0, v_num - 0.5);
    end if;
    perform public.set_sub_score('self', v_sub, null::smallint, v_num);
  end loop;

  -- 7.2 Norte: target on both subs of each chosen area; the area matters; the phrase.
  foreach v_dim in array v_areas loop
    v_num := (v_targets ->> v_dim)::numeric;
    for v_sub in
      select ds.id from public.dimension_sub ds where ds.dimension_id = v_dim order by ds.sort_order
    loop
      perform public.set_sub_score('desired', v_sub, null::smallint, v_num);
    end loop;

    insert into public.dimension_note as dn (character_id, dimension_id, matters, want)
    values (v_uid, v_dim, true, v_wants ->> v_dim)
    on conflict (character_id, dimension_id) do update
      set matters = true,
          want    = coalesce(excluded.want, dn.want);
  end loop;

  -- 7.3 best time: null never erases.
  if v_best is not null then
    insert into public.profile_context as pc (character_id, best_time)
    values (v_uid, v_best)
    on conflict (character_id) do update set best_time = excluded.best_time;
  end if;

  -- 7.4 practices: each template exactly once; Home order = payload order.
  foreach v_tpl in array v_practices loop
    v_pos := v_pos + 1;
    select t.id into v_task_id
      from public.task t
     where t.character_id = v_uid
       and t.is_archived = false
       and coalesce(t.origin_template_id, t.template_id) = v_tpl
     order by t.created_at, t.id
     limit 1;
    if not found then
      v_task_id := public.start_task_from_template(v_tpl);
      -- rows born in one transaction share created_at; stagger by a millisecond so the
      -- list (sort_order asc, created_at asc) follows the order the person chose.
      update public.task t
         set created_at = now() - (v_n - v_pos) * interval '1 millisecond'
       where t.id = v_task_id;
    end if;
    if v_fv is not null and v_tpl = v_fv_tpl then
      v_fv_task := v_task_id;
    end if;
    v_tasks := v_tasks || jsonb_build_object('template_id', v_tpl, 'task_id', v_task_id);
  end loop;

  -- 7.5 first vote: device date, no overrides, at most one for that task and date.
  if v_fv is not null then
    if v_fv_date < v_today - c_back_days then
      v_fv_status := 'too_old';
    elsif v_fv_date > v_today + 1 then
      v_fv_status := 'future';
    elsif exists (select 1 from public.task t
                   where t.id = v_fv_task and t.measure_target is not null) then
      v_fv_status := 'measured';
    elsif exists (select 1 from public.task_completion tc
                   where tc.task_id = v_fv_task and tc.completed_local_date = v_fv_date) then
      v_fv_status := 'already_done';
    else
      v_done := public.complete_task(v_fv_task, least(v_fv_at, now()), v_fv_date)::jsonb;
      v_fv_status     := 'credited';
      v_completion_id := (v_done ->> 'completion_id')::uuid;
      v_completion    := jsonb_build_object(
        'xp_granted',    v_done -> 'xp_granted',
        'coins_granted', v_done -> 'coins_granted');
    end if;
  end if;

  -- 7.6 mood: quick log (note and tags of that day are preserved by log_mood).
  if v_mood is not null then
    if v_mood_date < v_today - c_back_days
       or v_mood_date > least(v_today, current_date) + 1 then
      v_mood_status := 'out_of_window';
    elsif v_mode = 'new'
          and exists (select 1 from public.mood_log ml
                       where ml.character_id = v_uid and ml.logged_for = v_mood_date) then
      v_mood_status := 'kept_existing';
    else
      perform public.log_mood(v_mood_val, null::text, v_mood_date, null::text[]);
      v_mood_status := 'written';
    end if;
  end if;

  -- ── 8. receipt ──
  v_result := jsonb_build_object(
    'tasks',      v_tasks,
    'completion', v_completion,
    'first_vote', v_fv_status,
    'mood',       v_mood_status);

  insert into public.onboarding_receipt as r
    (character_id, v, mode, fingerprint, local_date,
     applied_at, last_applied_at, assessed_at, completion_id, result)
  values
    (v_uid, 1, v_mode, v_fp, v_local,
     now(), now(), now(), v_completion_id, v_result)
  on conflict (character_id) do update
    set v               = excluded.v,
        mode            = excluded.mode,
        fingerprint     = excluded.fingerprint,
        local_date      = excluded.local_date,
        last_applied_at = excluded.last_applied_at,
        assessed_at     = excluded.assessed_at,
        completion_id   = coalesce(excluded.completion_id, r.completion_id),
        result          = excluded.result;

  return jsonb_build_object('status', 'applied') || v_result;
end $$;

comment on function public.apply_onboarding(jsonb) is
  'Saves the onboarding answers in one transaction, once per draft (receipt in '
  'onboarding_receipt). The client never sends stars or pay.';

revoke execute on function public.apply_onboarding(jsonb) from public, anon;
grant  execute on function public.apply_onboarding(jsonb) to authenticated;

commit;
