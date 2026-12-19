-- Manual checks of the anonymous onboarding counter (migration 20261220000002).
-- NOT a migration and NOT pgTAP. Same way to run as onboarding_apply.sql.
-- Everything runs in one transaction that ends in ROLLBACK.

begin;

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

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

-- today's count of one row (0 when the row does not exist yet)
create or replace function pg_temp.n_(p_step text, p_platform text, p_variant text) returns integer
language sql stable as $$
  select coalesce((select c.n from public.onboarding_funnel_count c
                    where c.day = (now() at time zone 'America/Sao_Paulo')::date
                      and c.step = p_step and c.platform = p_platform and c.variant = p_variant), 0)
$$;

create temp table n0 as
  select 'welcome_ios_new' as k, pg_temp.n_('welcome', 'ios', 'new') as n
  union all select 'welcome_android_new', pg_temp.n_('welcome', 'android', 'new')
  union all select 'start_ios_old',       pg_temp.n_('start', 'ios', 'old')
  union all select 'why_ios_new',         pg_temp.n_('why', 'ios', 'new')
  union all select 'total', (select coalesce(sum(n), 0)::int from public.onboarding_funnel_count);

-- the dry run on the cloud must not depend on the switch being on there
delete from public.app_config where key = 'onboarding_counter';

-- ─── accepts ───────────────────────────────────────────────────────────────
select public.onboarding_count('welcome', 'ios', 'new');
select public.onboarding_count('welcome', 'ios', 'new');
select public.onboarding_count('welcome', 'android', 'new');
select public.onboarding_count('start', 'ios', 'old');
select pg_temp.check_('each call adds exactly one to its own row',
  pg_temp.n_('welcome', 'ios', 'new') = (select n from n0 where k = 'welcome_ios_new') + 2
  and pg_temp.n_('welcome', 'android', 'new') = (select n from n0 where k = 'welcome_android_new') + 1
  and pg_temp.n_('start', 'ios', 'old') = (select n from n0 where k = 'start_ios_old') + 1
  and (select sum(n)::int from public.onboarding_funnel_count) = (select n from n0 where k = 'total') + 4);
-- a step the function refuses aborts the file right here
select public.onboarding_count(s.x, 'android', 'new')
  from unnest(array[
    'start', 'from_web', 'welcome', 'why', 'scores', 'mirror', 'closer_done', 'areas',
    'phrase_done', 'nozero', 'rhythm', 'result', 'vote', 'vote_done', 'vote_later',
    'account', 'account_done', 'saved', 'saved_existing', 'mood', 'mood_done',
    'notif_ask', 'notif_yes', 'notif_granted', 'close', 'done']) as s(x);
select pg_temp.check_('every one of the 26 listed steps is accepted',
  (select count(*) = 26 from public.onboarding_funnel_count c
    where c.day = (now() at time zone 'America/Sao_Paulo')::date
      and c.platform = 'android' and c.variant = 'new' and c.n >= 1));

-- ─── rejects ───────────────────────────────────────────────────────────────
select pg_temp.check_('unknown step',
  pg_temp.raises($$select public.onboarding_count('hacked', 'ios', 'new')$$, 'onb_count_step_invalid'));
select pg_temp.check_('screens 5 and 7 are never counted as seen or skipped',
  pg_temp.raises($$select public.onboarding_count('closer', 'ios', 'new')$$, 'onb_count_step_invalid')
  and pg_temp.raises($$select public.onboarding_count('phrase', 'ios', 'new')$$, 'onb_count_step_invalid')
  and pg_temp.raises($$select public.onboarding_count('closer_skip', 'ios', 'new')$$, 'onb_count_step_invalid'));
select pg_temp.check_('null step',
  pg_temp.raises($$select public.onboarding_count(null, 'ios', 'new')$$, 'onb_count_step_invalid'));
select pg_temp.check_('unknown platform',
  pg_temp.raises($$select public.onboarding_count('welcome', 'web', 'new')$$, 'onb_count_platform_invalid'));
select pg_temp.check_('unknown variant',
  pg_temp.raises($$select public.onboarding_count('welcome', 'ios', 'b')$$, 'onb_count_variant_invalid'));
select pg_temp.check_('a rejected call counts nothing',
  not exists (select 1 from public.onboarding_funnel_count
               where step in ('hacked', 'closer', 'phrase', 'closer_skip')
                  or platform not in ('ios', 'android') or variant not in ('new', 'old')));

-- ─── bounds ────────────────────────────────────────────────────────────────
update public.onboarding_funnel_count set n = 5000
 where day = (now() at time zone 'America/Sao_Paulo')::date
   and step = 'welcome' and platform = 'ios' and variant = 'new';
select public.onboarding_count('welcome', 'ios', 'new');
select pg_temp.check_('a row stops at the daily cap',
  pg_temp.n_('welcome', 'ios', 'new') = 5000);

insert into public.app_config (key, value) values ('onboarding_counter', '{"enabled": false}'::jsonb);
select public.onboarding_count('why', 'ios', 'new');
select pg_temp.check_('switched off: valid calls return and count nothing, invalid ones still raise',
  pg_temp.n_('why', 'ios', 'new') = (select n from n0 where k = 'why_ios_new')
  and pg_temp.raises($$select public.onboarding_count('hacked', 'ios', 'new')$$, 'onb_count_step_invalid'));
update public.app_config set value = '{"enabled": true}'::jsonb where key = 'onboarding_counter';
select public.onboarding_count('why', 'ios', 'new');
select pg_temp.check_('switched back on: counts again',
  pg_temp.n_('why', 'ios', 'new') = (select n from n0 where k = 'why_ios_new') + 1);

-- ─── shape and grants ──────────────────────────────────────────────────────
select pg_temp.check_('the table has no column that could identify anyone',
  (select array_agg(a.attname::text order by a.attnum) = array['day', 'step', 'platform', 'variant', 'n']
     from pg_attribute a
    where a.attrelid = 'public.onboarding_funnel_count'::regclass and a.attnum > 0 and not a.attisdropped));
select pg_temp.check_('anon and authenticated can count',
  has_function_privilege('anon', 'public.onboarding_count(text, text, text)', 'execute')
  and has_function_privilege('authenticated', 'public.onboarding_count(text, text, text)', 'execute'));
select pg_temp.check_('nobody reads or writes the table through the API',
  not has_table_privilege('anon', 'public.onboarding_funnel_count', 'select')
  and not has_table_privilege('anon', 'public.onboarding_funnel_count', 'insert')
  and not has_table_privilege('authenticated', 'public.onboarding_funnel_count', 'select')
  and not has_table_privilege('authenticated', 'public.onboarding_funnel_count', 'update')
  and (select c.relrowsecurity from pg_class c where c.oid = 'public.onboarding_funnel_count'::regclass)
  and not exists (select 1 from pg_policies p
                   where p.schemaname = 'public' and p.tablename = 'onboarding_funnel_count'));

rollback;
