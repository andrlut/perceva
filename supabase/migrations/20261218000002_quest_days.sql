-- migration: 20261218000002_quest_days.sql
-- purpose: Missões de saúde, contadas em DIAS ("durma bem em 5 de 7 noites").
--
--   1. quest_requirement ganha o tipo `complete_task_n_days`: N dias locais
--      distintos em que UMA prática (task_id) foi concluída, dentro da janela
--      da missão. O dia é o `task_completion.completed_local_date` que o app
--      já grava em toda conclusão (é o mesmo dia que a Home mostra).
--   2. quest ganha `first_day`/`last_day`: a janela em dias locais. Só a
--      missão por dias preenche; as outras continuam com started_at/deadline.
--   3. quest_template ganha `min_client`. O catálogo novo nasce com 1 e só é
--      lido pela função `quest_catalog(p_client)`: a leitura direta da tabela
--      (apps em circulação) continua vendo só o catálogo de sempre, então um
--      app antigo nunca oferece uma missão que ele não sabe começar.
--   4. start_day_quest(template, prática, hoje): começa a missão apontando
--      para a prática que a pessoa escolheu (ou que o app criou). Uma por
--      template ao mesmo tempo, garantida por índice único parcial.
--      Dia contado = dia local da conclusão, até amanhã no UTC (nenhum fuso
--      passa disso; um dia que ainda não chegou não conta).
--   5. quest_days(ids): a janela e os dias feitos de cada missão por dias
--      (security invoker: a RLS das tabelas é a fronteira).
--   6. complete_quest: confere os dias da missão por dias antes de pagar (e
--      que o tempo de N dias passou), e trava a linha da missão (duas
--      chamadas juntas não pagam duas vezes).
--   7. mcp_get_quests: o conector conta os dias desse tipo, não o chama de
--      meta e devolve a janela (first_day, last_day e os dias feitos); o
--      prazo de uma missão por dias é o último dia da janela.
--   8. Catálogo: 6 missões de saúde (sono, passos, exercício, refeições).
--
-- affected tables: quest_requirement (checks), quest (2 colunas + 1 índice),
--                  quest_template (1 coluna, policy de leitura, 6 linhas)
-- new rpcs:        start_day_quest, quest_days, quest_catalog
--                  (+ quest_requirement_days, a regra do dia, usada por elas)
-- replaced:        complete_quest (mesma assinatura e retorno),
--                  mcp_get_quests (mesma assinatura e formato)
-- breaking?        não. As linhas de catálogo existentes ficam com
--                  min_client = 0 e continuam visíveis como antes;
--                  start_quest_from_template e start_custom_quest não mudam.
--                  mcp_get_quests ganha campos (first_day, last_day,
--                  done_days) e só muda o prazo da missão por dias.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   Nenhum valor de saúde entra aqui: a missão só vê a CONCLUSÃO da prática.

begin;

-- 1. Tipo novo de requisito ----------------------------------------------
alter table public.quest_requirement
  drop constraint if exists quest_requirement_kind_check;
alter table public.quest_requirement
  add constraint quest_requirement_kind_check check (kind in (
    'complete_task_n_times',
    'complete_any_in_dim',
    'reach_skill_value',
    'accumulate_sub_stars',
    'complete_task_n_days'
  ));

alter table public.quest_requirement
  drop constraint if exists quest_requirement_kind_payload;
alter table public.quest_requirement
  add constraint quest_requirement_kind_payload check (
    (kind = 'complete_task_n_times'   and task_id      is not null and target_count is not null)
    or (kind = 'complete_any_in_dim'  and dimension_id is not null and target_count is not null)
    or (kind = 'reach_skill_value'    and skill_id     is not null and min_value    is not null)
    or (kind = 'accumulate_sub_stars' and sub_id       is not null and target_count is not null)
    or (kind = 'complete_task_n_days' and task_id      is not null and target_count is not null)
  );

-- 2. Janela em dias locais -------------------------------------------------
alter table public.quest
  add column if not exists first_day date,
  add column if not exists last_day  date;

alter table public.quest
  drop constraint if exists quest_day_window_check;
alter table public.quest
  add constraint quest_day_window_check check (
    (first_day is null and last_day is null)
    or (first_day is not null and last_day is not null and last_day >= first_day)
  );

comment on column public.quest.first_day is
  'Missão por dias: primeiro dia local da janela (o "hoje" do app ao começar).';
comment on column public.quest.last_day is
  'Missão por dias: último dia local da janela (inclusive).';

-- Uma missão por dias ativa por template e pessoa (só as por dias: as linhas
-- antigas não têm first_day e não entram no índice).
create unique index if not exists quest_one_active_day_template
  on public.quest (character_id, template_id)
  where status = 'active' and first_day is not null;

-- 3. Catálogo que só o app novo lê ------------------------------------------
alter table public.quest_template
  add column if not exists min_client smallint not null default 0;

comment on column public.quest_template.min_client is
  '0 = catálogo de sempre (leitura direta da tabela). >= 1 = só aparece pela '
  'função quest_catalog(p_client), para apps que entendem aquela revisão.';

drop policy if exists quest_template_read_authenticated on public.quest_template;
create policy quest_template_read_authenticated on public.quest_template
  for select to authenticated
  using (min_client = 0);

create or replace function public.quest_catalog(p_client integer)
returns setof public.quest_template
language sql
stable
security definer
set search_path to 'public'
as $$
  select *
  from public.quest_template
  where min_client <= greatest(coalesce(p_client, 0), 0)
  order by sort_order
$$;

revoke execute on function public.quest_catalog(integer) from public, anon;
grant execute on function public.quest_catalog(integer) to authenticated;

-- 4. A regra do dia (uma só, lida por tudo o que conta dias) --------------
create or replace function public.quest_requirement_days(p_requirement_id uuid)
returns setof date
language sql
stable
set search_path to 'public'
as $$
  select distinct tc.completed_local_date
  from public.quest_requirement qr
  join public.quest q on q.id = qr.quest_id
  join public.task_completion tc
    on tc.task_id = qr.task_id
   and tc.character_id = q.character_id
  where qr.id = p_requirement_id
    and qr.kind = 'complete_task_n_days'
    and tc.completed_local_date
        between coalesce(q.first_day, (q.started_at at time zone 'UTC')::date)
            and coalesce(q.last_day,  (q.deadline   at time zone 'UTC')::date)
    -- Um dia que ainda não chegou não conta. Amanhã no UTC cobre todo fuso.
    and tc.completed_local_date <= (now() at time zone 'UTC')::date + 1
  order by 1
$$;

revoke execute on function public.quest_requirement_days(uuid) from public, anon;
grant execute on function public.quest_requirement_days(uuid) to authenticated;

-- 5. Leitura do app: janela e dias feitos -----------------------------------
create or replace function public.quest_days(p_quest_ids uuid[])
returns table (
  quest_id       uuid,
  requirement_id uuid,
  first_day      date,
  last_day       date,
  done_days      date[]
)
language sql
stable
set search_path to 'public'
as $$
  select
    q.id,
    qr.id,
    coalesce(q.first_day, (q.started_at at time zone 'UTC')::date),
    coalesce(q.last_day,  (q.deadline   at time zone 'UTC')::date),
    coalesce(array(select d from public.quest_requirement_days(qr.id) d), '{}'::date[])
  from public.quest q
  join public.quest_requirement qr on qr.quest_id = q.id
  where q.id = any(coalesce(p_quest_ids, '{}'::uuid[]))
    and qr.kind = 'complete_task_n_days'
$$;

revoke execute on function public.quest_days(uuid[]) from public, anon;
grant execute on function public.quest_days(uuid[]) to authenticated;

-- 6. Começar uma missão por dias ---------------------------------------------
create or replace function public.start_day_quest(
  p_template_id text,
  p_task_id     uuid,
  p_today       date
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid      uuid := auth.uid();
  v_template public.quest_template;
  v_target   integer;
  v_span     integer;
  v_utc      date := (now() at time zone 'UTC')::date;
  v_last     date;
  v_quest_id uuid;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;

  select * into v_template from public.quest_template where id = p_template_id;
  if not found then
    raise exception 'Quest template % not found', p_template_id;
  end if;

  if jsonb_typeof(v_template.requirements) <> 'array'
     or jsonb_array_length(v_template.requirements) <> 1
     or v_template.requirements->0->>'kind' <> 'complete_task_n_days' then
    raise exception 'not_a_day_quest' using hint = 'not_a_day_quest';
  end if;

  v_span   := v_template.suggested_duration_days;
  v_target := nullif(v_template.requirements->0->>'target_count', '')::int;
  if v_target is null or v_target < 1 or v_target > v_span then
    raise exception 'Quest template % has an invalid day target', p_template_id;
  end if;

  -- "Hoje" é o dia local do aparelho: qualquer fuso cabe em ±1 dia do UTC.
  -- Fora disso a janela poderia ser posta no passado.
  if p_today is null or p_today < v_utc - 1 or p_today > v_utc + 1 then
    raise exception 'bad_date' using hint = 'bad_date';
  end if;

  perform 1
  from public.task
  where id = p_task_id
    and character_id = v_uid
    and is_archived = false;
  if not found then
    raise exception 'task_not_found' using hint = 'task_not_found';
  end if;

  perform 1
  from public.quest
  where character_id = v_uid
    and template_id = p_template_id
    and status = 'active';
  if found then
    raise exception 'quest_already_active' using hint = 'quest_already_active';
  end if;

  v_last := p_today + v_span - 1;

  -- O índice único parcial fecha a corrida de dois toques juntos.
  begin
    insert into public.quest (
      character_id, template_id, title, description,
      deadline, reward_xp, reward_coins, allow_partial,
      first_day, last_day
    ) values (
      v_uid,
      v_template.id,
      coalesce(v_template.title_pt, v_template.title_en, v_template.title),
      coalesce(v_template.description_pt, v_template.description_en, v_template.description),
      -- Meia-noite UTC dois dias depois do último dia: depois do fim desse dia
      -- em qualquer fuso, o que dá a manhã seguinte pra marcar o último dia
      -- (no Brasil, até as 21h).
      ((v_last + 2)::timestamp at time zone 'UTC'),
      v_template.reward_xp,
      v_template.reward_coins,
      false,
      p_today,
      v_last
    )
    returning id into v_quest_id;
  exception when unique_violation then
    raise exception 'quest_already_active' using hint = 'quest_already_active';
  end;

  insert into public.quest_requirement (
    quest_id, kind, task_id, target_count, sort_order
  ) values (
    v_quest_id, 'complete_task_n_days', p_task_id, v_target, 0
  );

  return v_quest_id;
end;
$$;

revoke execute on function public.start_day_quest(text, uuid, date) from public, anon;
grant execute on function public.start_day_quest(text, uuid, date) to authenticated;

-- 7. complete_quest: confere os dias antes de pagar ------------------------
create or replace function public.complete_quest(p_quest_id uuid)
returns json
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_quest public.quest;
  v_req   record;
  v_done  integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  select * into v_quest
  from public.quest
  where id = p_quest_id and character_id = auth.uid()
  for update;
  if not found then raise exception 'Quest not found'; end if;
  if v_quest.status <> 'active' then
    raise exception 'Quest is %, not active', v_quest.status;
  end if;

  -- Missão por dias: cada requisito precisa dos seus N dias na janela.
  for v_req in
    select id, target_count
    from public.quest_requirement
    where quest_id = p_quest_id
      and kind = 'complete_task_n_days'
  loop
    select count(*) into v_done
    from public.quest_requirement_days(v_req.id);
    if v_done < coalesce(v_req.target_count, 1) then
      raise exception 'quest_not_met' using hint = 'quest_not_met';
    end if;
    -- E o tempo precisa ter passado: o N-ésimo dia de verdade nunca chega
    -- antes de N-2 dias depois do começo (começar às 23h59 do 1º dia e
    -- fechar à 0h do N-ésimo). Sem isso, o dia de ontem, o de hoje e o de
    -- amanhã aceitos pelas bordas de fuso fechariam uma missão curta na hora.
    if now() < v_quest.started_at
              + make_interval(days => greatest(coalesce(v_req.target_count, 1) - 2, 0)) then
      raise exception 'quest_not_met' using hint = 'quest_not_met';
    end if;
  end loop;

  update public.quest
  set status = 'completed',
      completed_at = now()
  where id = p_quest_id;

  update public.character
  set total_xp = total_xp + v_quest.reward_xp,
      coins = coins + v_quest.reward_coins
  where id = auth.uid();

  return json_build_object(
    'reward_xp', v_quest.reward_xp,
    'reward_coins', v_quest.reward_coins
  );
end;
$$;

revoke execute on function public.complete_quest(uuid) from public, anon;
grant execute on function public.complete_quest(uuid) to authenticated;

-- 8. Conector: conta os dias, não chama de meta e mostra a janela ---------
create or replace function public.mcp_get_quests(
  p_from date default null,
  p_to date default null,
  p_status text default 'all'
) returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_quests jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if (p_from is null) <> (p_to is null) then
    raise exception 'Provide both from and to, or neither';
  end if;
  if p_from is not null and p_to < p_from then
    raise exception 'Invalid window: from=% to=%', p_from, p_to;
  end if;
  if p_status not in ('all', 'active', 'completed', 'failed', 'expired', 'abandoned') then
    raise exception 'Invalid status filter: %', p_status;
  end if;

  select coalesce(jsonb_agg(q_obj order by q_started desc), '[]'::jsonb)
  into v_quests
  from (
    select q.started_at as q_started,
      jsonb_build_object(
        'quest_id', q.id,
        'title', q.title,
        'quest_type', q.quest_type,
        'status', q.status,
        'started_at', q.started_at::date,
        -- Missão por dias: o prazo é o último dia da janela.
        'deadline', coalesce(q.last_day, q.deadline::date),
        'first_day', q.first_day,
        'last_day', q.last_day,
        'completed_at', q.completed_at::date,
        'reward_xp', q.reward_xp,
        'reward_coins', q.reward_coins,
        'is_meta', not exists (
          select 1 from public.quest_requirement r0
          where r0.quest_id = q.id
            and r0.kind in ('accumulate_sub_stars', 'complete_task_n_days')
        ),
        'challenge', case when q.quest_type = 'challenge' then jsonb_build_object(
          'target', q.challenge_target_value,
          'unit_pt', q.challenge_unit_pt,
          'current', (
            select max(l.value) from public.quest_challenge_log l
            where l.quest_id = q.id
          )
        ) else null end,
        'requirements', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'kind', r.kind,
            'task_id', r.task_id,
            'task_title', (select t.title from public.task t where t.id = r.task_id),
            'dimension_id', r.dimension_id,
            'sub_id', r.sub_id,
            'skill_id', r.skill_id,
            'target', coalesce(r.target_count, r.min_value::int),
            'current', case r.kind
              when 'complete_task_n_times' then (
                select count(*) from public.task_completion tc
                where tc.character_id = v_uid
                  and tc.task_id = r.task_id
                  and tc.completed_at >= q.started_at
                  and tc.completed_at <= q.deadline
              )
              when 'complete_any_in_dim' then (
                select count(distinct tc.id)
                from public.task_completion tc
                join public.task_completion_sub tcs on tcs.completion_id = tc.id
                join public.dimension_sub ds on ds.id = tcs.sub_id
                where tc.character_id = v_uid
                  and ds.dimension_id = r.dimension_id
                  and tc.completed_at >= q.started_at
                  and tc.completed_at <= q.deadline
              )
              when 'accumulate_sub_stars' then (
                select coalesce(sum(tcs.stars), 0)
                from public.task_completion tc
                join public.task_completion_sub tcs on tcs.completion_id = tc.id
                where tc.character_id = v_uid
                  and tcs.sub_id = r.sub_id
                  and tc.completed_at >= q.started_at
                  and tc.completed_at <= q.deadline
              )
              when 'reach_skill_value' then (
                select coalesce(max(sl.value), 0)::bigint
                from public.skill_log sl
                where sl.character_id = v_uid
                  and sl.skill_id = r.skill_id
              )
              when 'complete_task_n_days' then (
                select count(*) from public.quest_requirement_days(r.id)
              )
              else null end,
            'unit', case when r.kind = 'complete_task_n_days' then 'days' else null end,
            'done_days', case when r.kind = 'complete_task_n_days' then (
              select coalesce(jsonb_agg(d order by d), '[]'::jsonb)
              from public.quest_requirement_days(r.id) d
            ) else null end
          ) order by r.sort_order), '[]'::jsonb)
          from public.quest_requirement r
          where r.quest_id = q.id
        )
      ) as q_obj
    from public.quest q
    where q.character_id = v_uid
      and (p_status = 'all' or q.status = p_status)
      and (p_from is null or (
        q.started_at::date <= p_to
        and greatest(coalesce(q.completed_at, q.deadline), q.deadline)::date >= p_from
      ))
  ) sub;

  return jsonb_build_object(
    'window', case when p_from is null then null
      else jsonb_build_object('from', p_from, 'to', p_to) end,
    'status_filter', p_status,
    'quests', v_quests
  );
end $$;

revoke all on function public.mcp_get_quests(date, date, text) from public, anon;
grant execute on function public.mcp_get_quests(date, date, text) to authenticated;

-- 9. Catálogo: missões de saúde (só para o app que lê quest_catalog(1)) ----
-- Prêmio: 20 XP + 4 moedas por dia exigido. Cada requisito diz ao app que
-- prática procurar (`auto` = a fonte da ⚡ Automática; `task_template_id` =
-- a prática do catálogo; `practice` = um tipo de prática do app) e como criar
-- uma quando a pessoa não tem (`auto_target`, `sub_id`, `practice_pt/en`).
-- O servidor só usa `kind` e `target_count`.
insert into public.quest_template (
  id, title, title_pt, title_en, description, description_pt, description_en,
  category, suggested_duration_days, reward_xp, reward_coins, allow_partial,
  requirements, sort_order, min_client
) values
  ('days_sleep_5of7', null,
   'Cinco noites boas', 'Five good nights',
   null,
   'Bata a sua meta de sono em 5 das próximas 7 noites.',
   'Hit your sleep goal on 5 of the next 7 nights.',
   'sleep', 7, 100, 20, false,
   '[{"kind":"complete_task_n_days","target_count":5,"auto":"sleep","auto_target":7,"task_template_id":"sleep_7h","sub_id":"sleep","practice_pt":"Dormir 7 horas ou mais","practice_en":"Sleep 7 hours or more"}]'::jsonb,
   300, 1),
  ('days_sleep_10of14', null,
   'Duas semanas dormindo bem', 'Two weeks of good sleep',
   null,
   'Bata a sua meta de sono em 10 das próximas 14 noites.',
   'Hit your sleep goal on 10 of the next 14 nights.',
   'sleep', 14, 200, 40, false,
   '[{"kind":"complete_task_n_days","target_count":10,"auto":"sleep","auto_target":7,"task_template_id":"sleep_7h","sub_id":"sleep","practice_pt":"Dormir 7 horas ou mais","practice_en":"Sleep 7 hours or more"}]'::jsonb,
   301, 1),
  ('days_steps_5of7', null,
   'Cinco dias andando', 'Five days on foot',
   null,
   'Bata a sua meta de passos em 5 dos próximos 7 dias.',
   'Hit your step goal on 5 of the next 7 days.',
   'strength', 7, 100, 20, false,
   '[{"kind":"complete_task_n_days","target_count":5,"auto":"steps","auto_target":8000,"sub_id":"strength","practice_pt":"Andar 8 mil passos","practice_en":"Walk 8,000 steps"}]'::jsonb,
   302, 1),
  ('days_exercise_3of7', null,
   'Três treinos na semana', 'Three workouts this week',
   null,
   'Faça a sua prática de exercício em 3 dos próximos 7 dias.',
   'Do your exercise practice on 3 of the next 7 days.',
   'strength', 7, 60, 12, false,
   '[{"kind":"complete_task_n_days","target_count":3,"auto":"exercise","auto_target":30,"task_template_id":"movement_30min","sub_id":"strength","practice_pt":"Mover-se 30 minutos","practice_en":"Move for 30 minutes"}]'::jsonb,
   303, 1),
  ('days_exercise_12of28', null,
   'Um mês em movimento', 'A month on the move',
   null,
   'Faça a sua prática de exercício em 12 dos próximos 28 dias.',
   'Do your exercise practice on 12 of the next 28 days.',
   'strength', 28, 240, 48, false,
   '[{"kind":"complete_task_n_days","target_count":12,"auto":"exercise","auto_target":30,"task_template_id":"movement_30min","sub_id":"strength","practice_pt":"Mover-se 30 minutos","practice_en":"Move for 30 minutes"}]'::jsonb,
   304, 1),
  ('days_meals_5of7', null,
   'Cinco dias comendo bem', 'Five days of eating well',
   null,
   'Feche o dia de refeições em 5 dos próximos 7 dias. Pular uma refeição também conta como anotar.',
   'Close your meals day on 5 of the next 7 days. Skipping a meal counts as logging it.',
   'nutrition', 7, 100, 20, false,
   '[{"kind":"complete_task_n_days","target_count":5,"practice":"meals","sub_id":"nutrition","practice_pt":"Refeições","practice_en":"Meals"}]'::jsonb,
   305, 1)
on conflict (id) do nothing;

commit;
