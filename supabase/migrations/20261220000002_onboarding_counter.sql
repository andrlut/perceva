-- migration: 20261220000002_onboarding_counter.sql
-- purpose: anonymous, identifier-free aggregate counter for the onboarding
--          funnel, so the steps BEFORE the account can be counted at all.
--
-- affected tables: onboarding_funnel_count (new)
-- new rpcs:        onboarding_count(text, text, text) -> void   (anon, authenticated)
-- breaking?        no - additive; nothing else reads or writes it.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--   * No identifier is stored: the key is (day, step, platform, variant).
--   * The day is the server date in America/Sao_Paulo, never a client value.
--   * Closed lists only. A new step id needs a new migration (replace the function).
--   * anon needs an explicit grant: default privileges give functions to
--     authenticated and service_role only (20261008000003).
--   * Off switch: app_config key 'onboarding_counter' = {"enabled": false}.

begin;

create table public.onboarding_funnel_count (
  day      date    not null,
  step     text    not null,
  platform text    not null check (platform in ('ios', 'android')),
  variant  text    not null check (variant in ('new', 'old')),
  n        integer not null default 0 check (n >= 0),
  primary key (day, step, platform, variant)
);

comment on table public.onboarding_funnel_count is
  'Onboarding funnel, counts only: how many times each step happened per day, platform and '
  'flow variant. No person, device or session is identified. Written only by onboarding_count.';

alter table public.onboarding_funnel_count enable row level security;
-- no policy on purpose: not readable or writable through the API.
revoke all on table public.onboarding_funnel_count from public, anon, authenticated;

create or replace function public.onboarding_count(
  p_step     text,
  p_platform text,
  p_variant  text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_steps constant text[] := array[
    'start', 'from_web',
    'welcome', 'why', 'scores', 'mirror', 'closer_done', 'areas', 'phrase_done',
    'nozero', 'rhythm', 'result',
    'vote', 'vote_done', 'vote_later',
    'account', 'account_done', 'saved', 'saved_existing',
    'mood', 'mood_done',
    'notif_ask', 'notif_yes', 'notif_granted',
    'close', 'done'];
  c_cap constant integer := 5000;
  v_day date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_step is null or not (p_step = any (c_steps)) then
    raise exception 'onb_count_step_invalid' using errcode = '22023', hint = 'onboarding';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    raise exception 'onb_count_platform_invalid' using errcode = '22023', hint = 'onboarding';
  end if;
  if p_variant is null or p_variant not in ('new', 'old') then
    raise exception 'onb_count_variant_invalid' using errcode = '22023', hint = 'onboarding';
  end if;

  if exists (select 1 from public.app_config ac
              where ac.key = 'onboarding_counter'
                and ac.value ->> 'enabled' = 'false') then
    return;
  end if;

  insert into public.onboarding_funnel_count as c (day, step, platform, variant, n)
  values (v_day, p_step, p_platform, p_variant, 1)
  on conflict (day, step, platform, variant) do update
    set n = c.n + 1
    where c.n < c_cap;
end $$;

comment on function public.onboarding_count(text, text, text) is
  'Adds one to the onboarding funnel counter of today. Closed lists, no identifier stored.';

revoke execute on function public.onboarding_count(text, text, text) from public;
grant  execute on function public.onboarding_count(text, text, text) to anon, authenticated;

commit;
