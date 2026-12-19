-- migration: 20261219000002_mcp_weekly_challenge.sql
-- purpose: o Claude vê e propõe o desafio da semana pelo conector (perceva-mcp
--          0.10.0), etapa 6 do plano "práticas pelo conector e desafio semanal".
-- affected tables: mcp_write_log (kind ganha 'challenge')
-- affected functions: weekly_challenge_plan (nova, interna),
--                     mcp_get_weekly_challenge (nova), mcp_set_weekly_challenge (nova)
--
-- A régua do desafio (um por semana, trocar vale até cumprir, bônus do
-- servidor, semanas que não se sobrepõem) continua em set_weekly_challenge
-- (20261219000001). O que entra aqui é o que o conector acrescenta:
--   - só existe pra quem LIGOU o desafio no app (profile.modules.desafio).
--     Desligado, a leitura não devolve nada do desafio e a escrita responde
--     challenge_off sem gravar: o cartão que mostra o desafio e o botão de
--     pegar o bônus só existem no app que tem a função, e ligar continua sendo
--     um gesto da pessoa, no app.
--   - a semana sai do servidor, não do cliente. weekly_challenge_plan faz a
--     mesma caminhada de set_weekly_challenge: a janela do desafio em aberto
--     (trocar não mexe nela) ou, sem desafio, a semana de domingo a sábado que
--     contém hoje, que é o padrão do app; se ela pisa no fim de uma semana que
--     já acabou, começa no dia seguinte; se há um desafio adiante, nada se
--     grava até ele passar. A prévia do conector e a gravação leem a MESMA
--     função, então o que a pessoa viu é o que entra.
--   - um desafio de prática não pede mais dias do que restam na janela
--     (not_enough_days). O conector ainda confere os dias agendados antes.
--   - a linha fica com source = 'mcp' (trocar no app volta pra 'app').
--   - teto de 5 desafios gravados em 24 horas, contado em mcp_write_log com a
--     linha do character travada, como em mcp_complete_task e mcp_create_task.
--     Trocar não paga nada e não cria linha nova; o teto só segura um modelo
--     que entre em laço.
-- O conector NÃO pega o bônus: complete_weekly_challenge segue só no app.

begin;

-- 1. O registro passa a guardar desafios gravados --------------------------------

alter table public.mcp_write_log
  drop constraint if exists mcp_write_log_kind_check;
alter table public.mcp_write_log
  add constraint mcp_write_log_kind_check
  check (kind in ('complete', 'create', 'challenge'));

comment on table public.mcp_write_log is
  'Escritas do conector (perceva-mcp), uma linha por conclusão (kind complete, teto de 20 em 24h), prática criada (kind create, teto de 3 em 24h) ou desafio da semana gravado (kind challenge, teto de 5 em 24h). Desfazer, arquivar ou trocar não apaga daqui. Sem policy.';

-- 2. A janela que um desafio gravado hoje teria (interna) -------------------------

create or replace function public.weekly_challenge_plan(p_character_id uuid, p_today date)
returns jsonb
language plpgsql
stable
set search_path to 'public'
as $$
declare
  v_cur      public.weekly_challenge := public.weekly_challenge_current(p_character_id, p_today);
  v_start    date;
  v_last_end date;
begin
  if v_cur.id is not null then
    return jsonb_build_object(
      'week_start', v_cur.week_start,
      'week_end', v_cur.week_end,
      'days_left', v_cur.week_end - p_today + 1
    );
  end if;

  -- extract(dow): 0 = domingo. Daqui em diante é a caminhada de
  -- set_weekly_challenge, que recebe o início já resolvido e não o desloca.
  v_start := p_today - extract(dow from p_today)::int;
  select max(week_end) into v_last_end
  from public.weekly_challenge
  where character_id = p_character_id
    and week_start between v_start - 6 and v_start + 6;
  if v_last_end < p_today then
    v_start := v_last_end + 1;
    select max(week_end) into v_last_end
    from public.weekly_challenge
    where character_id = p_character_id
      and week_start between v_start - 6 and v_start + 6;
  end if;
  if v_last_end is not null then
    return jsonb_build_object('next_start', v_last_end + 1);
  end if;

  return jsonb_build_object(
    'week_start', v_start,
    'week_end', v_start + 6,
    'days_left', v_start + 6 - p_today + 1
  );
end;
$$;

revoke execute on function public.weekly_challenge_plan(uuid, date)
  from public, anon, authenticated;

-- 3. mcp_get_weekly_challenge: tudo que o conector lê, numa chamada ---------------

create or replace function public.mcp_get_weekly_challenge(p_today date)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_utc date := (now() at time zone 'UTC')::date;
  v_cfg jsonb := public.weekly_challenge_config();
  v_cur public.weekly_challenge;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_today is null or p_today < v_utc - 1 or p_today > v_utc + 1 then
    raise exception 'bad_date' using hint = 'bad_date';
  end if;

  if not (v_cfg ->> 'enabled')::boolean then
    return jsonb_build_object('enabled', false);
  end if;
  if not exists (
    select 1 from public.profile
    where id = v_uid and modules -> 'desafio' = 'true'::jsonb
  ) then
    return jsonb_build_object('enabled', true, 'on', false);
  end if;

  v_cur := public.weekly_challenge_current(v_uid, p_today);

  return jsonb_build_object(
    'enabled', true,
    'on', true,
    'bonus_coins', (v_cfg ->> 'bonus_coins')::int,
    'current', case when v_cur.id is null then null
                    else public.weekly_challenge_view(v_cur) end,
    'plan', public.weekly_challenge_plan(v_uid, p_today),
    -- As seis semanas anteriores, da mais nova pra mais antiga.
    'earlier', coalesce((
      select jsonb_agg(jsonb_build_object(
               'week_start', e.week_start,
               'week_end', e.week_end,
               'kind', e.kind,
               'title', e.title,
               'target_days', e.target_days,
               'source', e.source,
               'claimed', e.completed_at is not null
             ) order by e.week_start desc)
      from (
        select c.*
        from public.weekly_challenge c
        where c.character_id = v_uid
          and (v_cur.id is null or c.id <> v_cur.id)
        order by c.week_start desc
        limit 6
      ) e
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.mcp_get_weekly_challenge(date) from public, anon;
grant execute on function public.mcp_get_weekly_challenge(date) to authenticated;

comment on function public.mcp_get_weekly_challenge(date) is
  'Conector (perceva-mcp): o desafio da semana de quem ligou a função no app: bônus, o desafio em aberto, a janela que um novo teria e as seis semanas anteriores. Desligado devolve só enabled/on.';

-- 4. mcp_set_weekly_challenge ------------------------------------------------------

create or replace function public.mcp_set_weekly_challenge(
  p_today       date,
  p_kind        text,
  p_title       text default null,
  p_sub_id      text default null,
  p_task_id     uuid default null,
  p_target_days smallint default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid  uuid := auth.uid();
  v_utc  date := (now() at time zone 'UTC')::date;
  v_plan jsonb;
  v_res  jsonb;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;

  if p_today is null or p_today < v_utc - 1 or p_today > v_utc + 1 then
    raise exception 'bad_date' using hint = 'bad_date';
  end if;

  -- A prática antes da pessoa, na ordem de mcp_complete_task (que trava a
  -- prática e depois o character): marcar e propor ao mesmo tempo esperam um
  -- pelo outro em vez de se abraçarem.
  if p_task_id is not null then
    perform 1 from public.task
    where id = p_task_id and character_id = v_uid
    for key share;
  end if;
  -- A pessoa, como no aceite e no cumprir do app: o teto conta sem corrida.
  perform 1 from public.character where id = v_uid for update;

  if not exists (
    select 1 from public.profile
    where id = v_uid and modules -> 'desafio' = 'true'::jsonb
  ) then
    return jsonb_build_object('status', 'challenge_off');
  end if;

  if (
    select count(*) from public.mcp_write_log
    where character_id = v_uid
      and kind = 'challenge'
      and created_at > now() - interval '24 hours'
  ) >= 5 then
    return jsonb_build_object('status', 'daily_cap', 'cap', 5);
  end if;

  v_plan := public.weekly_challenge_plan(v_uid, p_today);
  if v_plan ? 'next_start' then
    return jsonb_build_object('status', 'week_overlap', 'next_start', v_plan -> 'next_start');
  end if;

  if p_kind = 'practice' and p_target_days > (v_plan ->> 'days_left')::int then
    return jsonb_build_object('status', 'not_enough_days', 'days_left', v_plan -> 'days_left');
  end if;

  v_res := public.set_weekly_challenge(
    p_week_start  => (v_plan ->> 'week_start')::date,
    p_today       => p_today,
    p_kind        => p_kind,
    p_title       => p_title,
    p_template_id => null,
    p_sub_id      => p_sub_id,
    p_task_id     => p_task_id,
    p_target_days => p_target_days
  );
  -- already_completed passa como veio: nada foi gravado.
  if v_res ->> 'status' <> 'set' then
    return v_res;
  end if;

  update public.weekly_challenge
  set source = 'mcp'
  where id = (v_res -> 'challenge' ->> 'id')::uuid
    and character_id = v_uid;

  insert into public.mcp_write_log (character_id, kind)
  values (v_uid, 'challenge');

  return jsonb_set(v_res, '{challenge,source}', '"mcp"'::jsonb);
end;
$$;

revoke execute on function public.mcp_set_weekly_challenge(date, text, text, text, uuid, smallint)
  from public, anon;
grant execute on function public.mcp_set_weekly_challenge(date, text, text, text, uuid, smallint)
  to authenticated;

comment on function public.mcp_set_weekly_challenge(date, text, text, text, uuid, smallint) is
  'Conector (perceva-mcp): grava ou troca o desafio da semana proposto pelo Claude, só pra quem ligou o desafio no app. Fina por cima de set_weekly_challenge; a semana vem de weekly_challenge_plan; marca source = mcp. Teto de 5 em 24h.';

commit;
