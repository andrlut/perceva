-- Manual checks of apply_onboarding (migration 20261219000003).
-- NOT a migration and NOT pgTAP.
--
-- Run against the LOCAL database with the migrations applied (never the cloud
-- outside the ROLLBACK dry run), as superuser:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/onboarding_apply.sql
--
-- Everything runs in one transaction that ends in ROLLBACK. Each scenario
-- prints "ok  <scenario>"; the first one that fails aborts.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000e001', 'onb-1@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000e002', 'onb-2@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000e003', 'onb-3@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000e004', 'onb-4@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000e005', 'onb-5@example.invalid', 'authenticated', 'authenticated');

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

-- true when the command raises an error whose message contains p_like (and
-- nothing of it stays written). Another message counts as a failure.
create or replace function pg_temp.raises(p_sql text, p_like text) returns boolean
language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  if position(p_like in sqlerrm) = 0 then
    raise notice 'unexpected error: %', sqlerrm;
    return false;
  end if;
  return true;
end $$;

create or replace function pg_temp.u(p_n int) returns uuid
language sql immutable as $$
  select ('00000000-0000-4000-8000-00000000e00' || p_n)::uuid
$$;

-- auth.uid() reads this setting; the SECURITY DEFINER RPCs run as the owner anyway.
create or replace function pg_temp.as_(p_n int) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    format('{"sub":"%s","role":"authenticated"}', pg_temp.u(p_n)), true);
end $$;

create or replace function pg_temp.iso_(p_at timestamptz) returns text
language sql stable as $$
  select to_char(p_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

create or replace function pg_temp.day_(p_at timestamptz) returns text
language sql stable as $$
  select to_char((p_at at time zone 'utc')::date, 'YYYY-MM-DD')
$$;

-- A complete valid payload. wealth (1.5) is the lowest area; money is one of its subs.
create or replace function pg_temp.base_() returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'v', 1,
    'local_date', pg_temp.day_(now()),
    'ratings', jsonb_build_object(
      'health', 3, 'body', 2.5, 'mind', 4, 'wealth', 1.5, 'bonds', 3.5, 'craft', 2),
    'lower_sub', 'money',
    'norte', jsonb_build_object(
      'areas',   jsonb_build_array('wealth', 'mind'),
      'targets', jsonb_build_object('wealth', 3.5, 'mind', 4.5),
      'want',    jsonb_build_object('wealth', '  Poder   escolher onde morar ')),
    'best_time', 'morning',
    'practices', jsonb_build_array(
      'contemplate_meditate_10', 'money_review_budget', 'learn_read_20min'),
    'first_vote', jsonb_build_object(
      'template_id',  'contemplate_meditate_10',
      'completed_at', pg_temp.iso_(now() - interval '5 minutes'),
      'local_date',   pg_temp.day_(now() - interval '5 minutes')),
    'mood', jsonb_build_object('value', 4, 'local_date', pg_temp.day_(now())),
    'mode', 'new')
$$;

create temp table r (k text primary key, v jsonb);

-- ─── 1. happy path ─────────────────────────────────────────────────────────
select pg_temp.as_(1);
insert into r values ('c0', (select to_jsonb(c) from public.character c where c.id = pg_temp.u(1)));
insert into r values ('a1', public.apply_onboarding(pg_temp.base_()));

select pg_temp.check_('new account: applied',
  (select v ->> 'status' = 'applied' from r where k = 'a1'));
select pg_temp.check_('six ratings became twelve self scores, lower_sub half a point less',
  (select count(*) = 12
     from public.character_sub_score s
     join public.dimension_sub ds on ds.id = s.sub_id
    where s.character_id = pg_temp.u(1) and s.source = 'self'
      and s.score_decimal = case when s.sub_id = 'money' then 1.0
                                 else (pg_temp.base_() -> 'ratings' ->> ds.dimension_id)::numeric end));
select pg_temp.check_('targets on both subs of each chosen area, and only those',
  (select count(*) = 4
          and count(*) filter (where s.sub_id in ('money', 'career') and s.score_decimal = 3.5) = 2
          and count(*) filter (where s.sub_id in ('learn', 'contemplate') and s.score_decimal = 4.5) = 2
     from public.character_sub_score s
    where s.character_id = pg_temp.u(1) and s.source = 'desired'));
select pg_temp.check_('history: 12 self + 4 desired rows',
  (select count(*) = 16 from public.assessment_log where character_id = pg_temp.u(1)));
select pg_temp.check_('norte: two areas matter, phrase cleaned, today untouched',
  (select count(*) = 2
          and bool_and(matters) and bool_and(today is null)
          and count(*) filter (where dimension_id = 'wealth' and want = 'Poder escolher onde morar') = 1
          and count(*) filter (where dimension_id = 'mind' and want is null) = 1
     from public.dimension_note where character_id = pg_temp.u(1)));
select pg_temp.check_('best time saved',
  (select best_time = 'morning' from public.profile_context where character_id = pg_temp.u(1)));
select pg_temp.check_('three practices, each once, linked to the catalog, in payload order',
  (select count(*) = 3
          and array_agg(t.template_id order by t.sort_order, t.created_at)
              = array['contemplate_meditate_10', 'money_review_budget', 'learn_read_20min']::text[]
     from public.task t where t.character_id = pg_temp.u(1) and not t.is_archived));
select pg_temp.check_('result lists every practice in order with the ids of this account',
  (select array_agg(e.value ->> 'template_id' order by e.ord)
            = array['contemplate_meditate_10', 'money_review_budget', 'learn_read_20min']::text[]
          and bool_and(exists (select 1 from public.task t
                                where t.id = (e.value ->> 'task_id')::uuid
                                  and t.character_id = pg_temp.u(1)
                                  and t.template_id = e.value ->> 'template_id'))
     from jsonb_array_elements((select v -> 'tasks' from r where k = 'a1')) with ordinality as e(value, ord)));
select pg_temp.check_('first vote credited once, on the device date, pay decided by the server',
  (select count(*) = 1
          and min(tc.completed_local_date) = (pg_temp.base_() -> 'first_vote' ->> 'local_date')::date
          and min(tc.xp_granted) > 0
          and min(tc.xp_granted) = (select (v -> 'completion' ->> 'xp_granted')::int from r where k = 'a1')
          and min(tc.coins_granted) = (select (v -> 'completion' ->> 'coins_granted')::int from r where k = 'a1')
          and bool_and(t.template_id = 'contemplate_meditate_10')
     from public.task_completion tc
     join public.task t on t.id = tc.task_id
    where tc.character_id = pg_temp.u(1))
  and (select v ->> 'first_vote' = 'credited' from r where k = 'a1'));
select pg_temp.check_('pay equals what the practice is worth: 10 XP per star',
  (select (select (v -> 'completion' ->> 'xp_granted')::int from r where k = 'a1')
          = (select sum(ts.stars) * 10 from public.task_template_sub ts
              where ts.template_id = 'contemplate_meditate_10')));
select pg_temp.check_('the character got exactly that pay',
  (select c.total_xp - (select (v ->> 'total_xp')::numeric from r where k = 'c0')
            = (select (v -> 'completion' ->> 'xp_granted')::numeric from r where k = 'a1')
          and c.coins - (select (v ->> 'coins')::numeric from r where k = 'c0')
            = (select (v -> 'completion' ->> 'coins_granted')::numeric from r where k = 'a1')
     from public.character c where c.id = pg_temp.u(1)));
select pg_temp.check_('mood written',
  (select count(*) = 1 and min(mood) = 4 from public.mood_log where character_id = pg_temp.u(1))
  and (select v ->> 'mood' = 'written' from r where k = 'a1'));
select pg_temp.check_('receipt: one row, mode new, points at the completion, quick marker holds',
  (select rc.mode = 'new' and rc.v = 1 and rc.fingerprint ~ '^[0-9a-f]{64}$'
          and rc.completion_id = (select tc.id from public.task_completion tc where tc.character_id = pg_temp.u(1))
          and not exists (select 1 from public.character_sub_score s
                           where s.character_id = rc.character_id
                             and s.source in ('self', 'questionnaire')
                             and s.updated_at > rc.assessed_at)
     from public.onboarding_receipt rc where rc.character_id = pg_temp.u(1)));
select pg_temp.check_('the receipt stores no answer',
  (select not (rc.result ? 'ratings') and not (rc.result ? 'norte') and rc.result::text not like '%escolher%'
     from public.onboarding_receipt rc where rc.character_id = pg_temp.u(1)));

-- ─── 2. retry ──────────────────────────────────────────────────────────────
insert into r values ('c1', (select to_jsonb(c) from public.character c where c.id = pg_temp.u(1)));
insert into r values ('a2', public.apply_onboarding(pg_temp.base_()));
select pg_temp.check_('same draft again: already_applied with the same tasks and pay',
  (select (select v ->> 'status' from r where k = 'a2') = 'already_applied'
          and (select v - 'status' from r where k = 'a2') = (select v - 'status' from r where k = 'a1')));
select pg_temp.check_('retry: no second pay, no duplicate practice, no new history, one mood',
  (select c.total_xp = (select (v ->> 'total_xp')::numeric from r where k = 'c1')
          and c.coins = (select (v ->> 'coins')::numeric from r where k = 'c1')
     from public.character c where c.id = pg_temp.u(1))
  and (select count(*) = 1 from public.task_completion where character_id = pg_temp.u(1))
  and (select count(*) = 3 from public.task where character_id = pg_temp.u(1))
  and (select count(*) = 16 from public.assessment_log where character_id = pg_temp.u(1))
  and (select count(*) = 1 from public.mood_log where character_id = pg_temp.u(1)));
-- The call goes in one statement and the reads in a later one: a statement does not
-- see the rows written by a function it calls itself.
insert into r values ('a3', public.apply_onboarding(pg_temp.base_() || '{"mode":"update"}'::jsonb));
insert into r values ('a4', public.apply_onboarding(pg_temp.base_()
  || jsonb_build_object('local_date', pg_temp.day_(now() + interval '1 day'))));
select pg_temp.check_('same draft resent as update, or after midnight: still already_applied',
  (select v ->> 'status' = 'already_applied' from r where k = 'a3')
  and (select v ->> 'status' = 'already_applied' from r where k = 'a4')
  and (select count(*) = 1 from public.task_completion where character_id = pg_temp.u(1)));
insert into r values ('a6', public.apply_onboarding(pg_temp.base_() || '{"first_vote":null}'::jsonb));
select pg_temp.check_('same draft resent after the client dropped the stale vote: already_applied, stored pay',
  (select v ->> 'status' = 'already_applied'
          and v - 'status' = (select v - 'status' from r where k = 'a1')
     from r where k = 'a6')
  and (select count(*) = 1 from public.task_completion where character_id = pg_temp.u(1)));
insert into r values ('a5', public.apply_onboarding(pg_temp.base_() || '{"best_time":"evening"}'::jsonb));
select pg_temp.check_('a different draft in mode new on the same account: existing_account, nothing changes',
  (select v ->> 'status' = 'existing_account' from r where k = 'a5')
  and (select best_time = 'morning' from public.profile_context where character_id = pg_temp.u(1))
  and (select count(*) = 16 from public.assessment_log where character_id = pg_temp.u(1)));

-- ─── 3. existing account ───────────────────────────────────────────────────
select pg_temp.as_(2);
select public.start_task_from_template('sleep_no_phone_22');
select public.set_sub_score('self', 'sleep', null::smallint, 2.0);
insert into r values ('b0', public.apply_onboarding(pg_temp.base_()));
select pg_temp.check_('account with a practice and a score: existing_account',
  (select v ->> 'status' = 'existing_account'
          and v -> 'tasks' = '[]'::jsonb and v -> 'completion' = 'null'::jsonb
     from r where k = 'b0'));
select pg_temp.check_('existing_account writes nothing at all',
  not exists (select 1 from public.onboarding_receipt where character_id = pg_temp.u(2))
  and (select count(*) = 1 from public.task where character_id = pg_temp.u(2))
  and (select count(*) = 0 from public.task_completion where character_id = pg_temp.u(2))
  and (select count(*) = 1 from public.assessment_log where character_id = pg_temp.u(2))
  and (select score_decimal = 2.0 from public.character_sub_score
        where character_id = pg_temp.u(2) and source = 'self' and sub_id = 'sleep')
  and not exists (select 1 from public.character_sub_score
                   where character_id = pg_temp.u(2) and source = 'desired')
  and not exists (select 1 from public.dimension_note where character_id = pg_temp.u(2))
  and not exists (select 1 from public.profile_context where character_id = pg_temp.u(2))
  and not exists (select 1 from public.mood_log where character_id = pg_temp.u(2)));

select pg_temp.as_(3);
insert into public.dimension_note (character_id, dimension_id, matters, want)
  values (pg_temp.u(3), 'health', true, 'Dormir bem');
insert into r values ('n1', public.apply_onboarding(pg_temp.base_()));
select pg_temp.check_('account with only a Norte note: existing_account',
  (select v ->> 'status' = 'existing_account' from r where k = 'n1')
  and not exists (select 1 from public.task where character_id = pg_temp.u(3)));

-- ─── 4. update mode ────────────────────────────────────────────────────────
select pg_temp.as_(2);
select public.set_sub_score('desired', 'sleep', null::smallint, 5);
insert into public.dimension_note (character_id, dimension_id, matters, want, today) values
  (pg_temp.u(2), 'health', true, 'Acordar descansado', 'Durmo tarde'),
  (pg_temp.u(2), 'wealth', true, 'Frase antiga', 'Hoje aperta');
insert into public.profile_context (character_id, best_time) values (pg_temp.u(2), 'night');
insert into r values ('t0', (select to_jsonb(t) from public.task t where t.character_id = pg_temp.u(2)));

insert into r values ('b1', public.apply_onboarding(
  jsonb_set(pg_temp.base_(), '{first_vote,template_id}', '"sleep_no_phone_22"')
  || jsonb_build_object(
       'mode', 'update',
       'practices', jsonb_build_array('sleep_no_phone_22', 'contemplate_meditate_10'))));
select pg_temp.check_('update on an existing account: applied',
  (select v ->> 'status' = 'applied' from r where k = 'b1'));
select pg_temp.check_('update reuses the practice the account already had and adds only the new one',
  (select count(*) = 2 from public.task where character_id = pg_temp.u(2) and not is_archived)
  and (select (v -> 'tasks' -> 0 ->> 'task_id') from r where k = 'b1') = (select v ->> 'id' from r where k = 't0')
  and (select count(*) = 1 from public.task
        where character_id = pg_temp.u(2) and template_id = 'sleep_no_phone_22'));
select pg_temp.check_('update overwrites the twelve self scores',
  (select score_decimal = 3 from public.character_sub_score
    where character_id = pg_temp.u(2) and source = 'self' and sub_id = 'sleep')
  and (select score_decimal = 1.0 from public.character_sub_score
        where character_id = pg_temp.u(2) and source = 'self' and sub_id = 'money'));
select pg_temp.check_('update leaves the target of an area that was not chosen',
  (select score_decimal = 5 from public.character_sub_score
    where character_id = pg_temp.u(2) and source = 'desired' and sub_id = 'sleep'));
select pg_temp.check_('update: new phrase replaces the old one, today stays, other areas untouched',
  (select want = 'Poder escolher onde morar' and today = 'Hoje aperta' and matters
     from public.dimension_note where character_id = pg_temp.u(2) and dimension_id = 'wealth')
  and (select want = 'Acordar descansado' and today = 'Durmo tarde' and matters
         from public.dimension_note where character_id = pg_temp.u(2) and dimension_id = 'health')
  and (select want is null and matters
         from public.dimension_note where character_id = pg_temp.u(2) and dimension_id = 'mind'));
select pg_temp.check_('update overwrites best time when one is given',
  (select best_time = 'morning' from public.profile_context where character_id = pg_temp.u(2)));
select pg_temp.check_('update credits the first vote on the reused practice, once',
  (select count(*) = 1 from public.task_completion where character_id = pg_temp.u(2))
  and (select v ->> 'first_vote' = 'credited' from r where k = 'b1'));
select pg_temp.check_('update leaves a receipt in mode update',
  (select mode = 'update' from public.onboarding_receipt where character_id = pg_temp.u(2)));

insert into r values ('rc0', (select to_jsonb(rc) from public.onboarding_receipt rc where rc.character_id = pg_temp.u(2)));
insert into r values ('b2', public.apply_onboarding(
  jsonb_set(jsonb_set(pg_temp.base_(), '{first_vote,template_id}', '"sleep_no_phone_22"'),
            '{norte,want}', '{}'::jsonb)
  || jsonb_build_object(
       'mode', 'update', 'best_time', null,
       'practices', jsonb_build_array('sleep_no_phone_22', 'contemplate_meditate_10'))));
select pg_temp.check_('second update with another draft: applied, nothing paid twice, nothing duplicated',
  (select v ->> 'status' = 'applied' and v ->> 'first_vote' = 'already_done'
          and v -> 'completion' = 'null'::jsonb from r where k = 'b2')
  and (select count(*) = 1 from public.task_completion where character_id = pg_temp.u(2))
  and (select count(*) = 2 from public.task where character_id = pg_temp.u(2)));
select pg_temp.check_('update without a phrase or a best time erases neither',
  (select want = 'Poder escolher onde morar'
     from public.dimension_note where character_id = pg_temp.u(2) and dimension_id = 'wealth')
  and (select best_time = 'morning' from public.profile_context where character_id = pg_temp.u(2)));
select pg_temp.check_('receipt after a second update: new fingerprint, same first date, completion kept',
  (select rc.fingerprint <> (select v ->> 'fingerprint' from r where k = 'rc0')
          and rc.applied_at = (select (v ->> 'applied_at')::timestamptz from r where k = 'rc0')
          and rc.completion_id = (select (v ->> 'completion_id')::uuid from r where k = 'rc0')
     from public.onboarding_receipt rc where rc.character_id = pg_temp.u(2)));

-- ─── 5. invalid payloads (account 4 stays empty until the end of the block) ─
select pg_temp.as_(4);
select pg_temp.check_('not an object',
  pg_temp.raises($$select public.apply_onboarding('[]'::jsonb)$$, 'onb_payload_not_object'));
select pg_temp.check_('too large',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || jsonb_build_object('pad', repeat('x', 9000)))$$,
                 'onb_payload_too_large'));
select pg_temp.check_('missing key',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() - 'mood')$$, 'onb_missing_key'));
select pg_temp.check_('camelCase key is a missing key',
  pg_temp.raises($$select public.apply_onboarding((pg_temp.base_() - 'best_time') || '{"bestTime":"morning"}'::jsonb)$$,
                 'onb_missing_key'));
select pg_temp.check_('unknown version',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"v":2}'::jsonb)$$, 'onb_version_unsupported'));
select pg_temp.check_('unknown mode',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"mode":"merge"}'::jsonb)$$, 'onb_mode_invalid'));
select pg_temp.check_('local_date that is not a date',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"local_date":"ontem"}'::jsonb)$$,
                 'onb_local_date_invalid'));
select pg_temp.check_('rating off the half-point grid',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{ratings,health}', '3.3'))$$,
                 'onb_ratings_invalid'));
select pg_temp.check_('rating above five',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{ratings,health}', '5.5'))$$,
                 'onb_ratings_invalid'));
select pg_temp.check_('rating as text',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{ratings,health}', '"3"'))$$,
                 'onb_ratings_invalid'));
select pg_temp.check_('five ratings',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() #- '{ratings,craft}')$$, 'onb_ratings_invalid'));
select pg_temp.check_('seven ratings',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{ratings,strength}', '3'))$$,
                 'onb_ratings_invalid'));
select pg_temp.check_('lower_sub that does not exist',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"lower_sub":"nope"}'::jsonb)$$,
                 'onb_lower_sub_invalid'));
select pg_temp.check_('lower_sub outside the lowest area',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"lower_sub":"learn"}'::jsonb)$$,
                 'onb_lower_sub_not_lowest'));
select pg_temp.check_('no area chosen',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,areas}', '[]'))$$,
                 'onb_norte_invalid'));
select pg_temp.check_('three areas',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,areas}', '["wealth","mind","craft"]'))$$,
                 'onb_norte_invalid'));
select pg_temp.check_('same area twice',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,areas}', '["wealth","wealth"]'))$$,
                 'onb_norte_invalid'));
select pg_temp.check_('area that does not exist',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,areas}', '["wealth","strength"]'))$$,
                 'onb_norte_invalid'));
select pg_temp.check_('target missing for a chosen area',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() #- '{norte,targets,mind}')$$, 'onb_norte_invalid'));
select pg_temp.check_('target for an area that was not chosen',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,targets}', '{"wealth":3.5,"craft":4}'))$$,
                 'onb_norte_invalid'));
select pg_temp.check_('phrase for an area that was not chosen',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,want,craft}', '"x"'))$$,
                 'onb_norte_invalid'));
select pg_temp.check_('phrase with 141 characters',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{norte,want,wealth}', to_jsonb(repeat('a', 141))))$$,
                 'onb_want_too_long'));
select pg_temp.check_('best_time night is not offered',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"best_time":"night"}'::jsonb)$$,
                 'onb_best_time_invalid'));
select pg_temp.check_('six practices',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"first_vote":null,"practices":["sleep_no_phone_22","movement_strength_3x","contemplate_meditate_10","learn_read_20min","career_skill_30min","dexterity_balance"]}'::jsonb)$$,
                 'onb_practices_invalid'));
select pg_temp.check_('same practice twice',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"practices":["contemplate_meditate_10","contemplate_meditate_10"]}'::jsonb)$$,
                 'onb_practices_invalid'));
select pg_temp.check_('practice that is not in the catalog',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_() || '{"first_vote":null,"practices":["nao_existe"]}'::jsonb)$$,
                 'onb_template_unknown'));
select pg_temp.check_('first vote for a template that is not among the practices',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{first_vote,template_id}', '"sleep_no_phone_22"'))$$,
                 'onb_first_vote_not_in_practices'));
select pg_temp.check_('first vote with a time that is not ISO with zone',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{first_vote,completed_at}', '"2026-12-20 10:00"'))$$,
                 'onb_first_vote_invalid'));
select pg_temp.check_('first vote whose date does not match its time',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{first_vote,local_date}', to_jsonb(pg_temp.day_(now() - interval '4 days'))))$$,
                 'onb_first_vote_invalid'));
select pg_temp.check_('mood six',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{mood,value}', '6'))$$, 'onb_mood_invalid'));
select pg_temp.check_('mood two and a half',
  pg_temp.raises($$select public.apply_onboarding(jsonb_set(pg_temp.base_(), '{mood,value}', '2.5'))$$, 'onb_mood_invalid'));
select pg_temp.check_('an invalid payload leaves nothing behind',
  not exists (select 1 from public.onboarding_receipt where character_id = pg_temp.u(4))
  and not exists (select 1 from public.task where character_id = pg_temp.u(4))
  and not exists (select 1 from public.assessment_log where character_id = pg_temp.u(4))
  and not exists (select 1 from public.character_sub_score
                   where character_id = pg_temp.u(4) and (score > 0 or score_decimal is not null))
  and not exists (select 1 from public.dimension_note where character_id = pg_temp.u(4))
  and not exists (select 1 from public.mood_log where character_id = pg_temp.u(4)));

select set_config('request.jwt.claims', '', true);
select pg_temp.check_('no session: refused',
  pg_temp.raises($$select public.apply_onboarding(pg_temp.base_())$$, 'Not authenticated'));

-- a first vote older than the window: practice adopted, nothing paid.
select pg_temp.as_(4);
insert into r values ('d1', public.apply_onboarding(
  jsonb_set(jsonb_set(pg_temp.base_(),
    '{first_vote,completed_at}', to_jsonb(pg_temp.iso_(now() - interval '10 days'))),
    '{first_vote,local_date}',   to_jsonb(pg_temp.day_(now() - interval '10 days')))));
select pg_temp.check_('first vote from ten days ago: applied, practice adopted, not credited',
  (select v ->> 'status' = 'applied' and v ->> 'first_vote' = 'too_old'
          and v -> 'completion' = 'null'::jsonb from r where k = 'd1')
  and (select count(*) = 3 from public.task where character_id = pg_temp.u(4))
  and (select count(*) = 0 from public.task_completion where character_id = pg_temp.u(4))
  and (select completion_id is null from public.onboarding_receipt where character_id = pg_temp.u(4)));

-- ─── 6. mood on a day that already has a note ──────────────────────────────
select pg_temp.as_(5);
insert into public.mood_log (character_id, logged_for, mood, note)
  values (pg_temp.u(5), (now() at time zone 'utc')::date, 2, 'dia puxado');
insert into r values ('m1', public.apply_onboarding(pg_temp.base_()));
select pg_temp.check_('a mood alone does not make the account existing; mode new keeps that day as it was',
  (select v ->> 'status' = 'applied' and v ->> 'mood' = 'kept_existing' from r where k = 'm1')
  and (select count(*) = 1 and min(mood) = 2 and min(note) = 'dia puxado'
         from public.mood_log where character_id = pg_temp.u(5)));
insert into r values ('m2', public.apply_onboarding(
  pg_temp.base_() || '{"mode":"update","best_time":"evening"}'::jsonb));
select pg_temp.check_('update changes the mood of the day and never erases the note',
  (select v ->> 'status' = 'applied' and v ->> 'mood' = 'written' from r where k = 'm2')
  and (select count(*) = 1 and min(mood) = 4 and min(note) = 'dia puxado'
         from public.mood_log where character_id = pg_temp.u(5)));

-- ─── 7. grants and RLS ─────────────────────────────────────────────────────
select pg_temp.check_('anon cannot run apply_onboarding; authenticated can',
  not has_function_privilege('anon', 'public.apply_onboarding(jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.apply_onboarding(jsonb)', 'execute'));
select pg_temp.check_('helpers are not callable by clients',
  not has_function_privilege('authenticated', 'public._onb_parse_date(text)', 'execute')
  and not has_function_privilege('authenticated', 'public._onb_parse_ts(text)', 'execute')
  and not has_function_privilege('authenticated', 'public._onb_score(jsonb)', 'execute')
  and not has_function_privilege('anon', 'public._onb_score(jsonb)', 'execute'));
select pg_temp.check_('receipt: clients read only, anon nothing',
  has_table_privilege('authenticated', 'public.onboarding_receipt', 'select')
  and not has_table_privilege('authenticated', 'public.onboarding_receipt', 'insert')
  and not has_table_privilege('authenticated', 'public.onboarding_receipt', 'update')
  and not has_table_privilege('authenticated', 'public.onboarding_receipt', 'delete')
  and not has_table_privilege('anon', 'public.onboarding_receipt', 'select'));
select pg_temp.check_('receipt: RLS on, one select policy scoped to the owner',
  (select c.relrowsecurity from pg_class c where c.oid = 'public.onboarding_receipt'::regclass)
  and (select count(*) = 1 and bool_and(p.cmd = 'SELECT' and p.qual like '%character_id%auth.uid()%')
         from pg_policies p where p.schemaname = 'public' and p.tablename = 'onboarding_receipt'));
select pg_temp.check_('apply_onboarding is definer with an empty search_path',
  (select p.prosecdef and p.proconfig @> array['search_path=""']
     from pg_proc p where p.oid = 'public.apply_onboarding(jsonb)'::regprocedure));

rollback;
