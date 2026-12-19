-- migration: 20261218000006_mcp_create_task.sql
-- purpose: criar prática pelo conector (perceva-mcp 0.9.0), etapa 3 do plano
--          "práticas pelo conector e desafio semanal".
-- affected tables: mcp_write_log (+task_id, kind ganha 'create')
-- affected functions: mcp_create_task (nova)
--
-- Uma função só, dois modos, tudo numa transação (o app cria em duas
-- chamadas: insert + set_task_subs):
--   - catálogo (p_template_id): adota pelo start_task_from_template de
--     sempre, que não conta no limite do free. Se a pessoa já tem uma prática
--     ATIVA daquele modelo, não duplica: responde already_have.
--   - própria (p_title): mesma régua do formulário do app. Título de 1 a 80
--     caracteres sem caractere de controle; de 0 a 3 áreas existentes, sem
--     repetir, 1..5 estrelas cada; sem área, coin_stars 1..5 (só-moedas);
--     multiplicador em 0, 0,5, 1 ou 2. Título igual ao de uma prática ativa
--     (sem diferenciar maiúsculas nem espaços; o conector ainda ignora
--     acentos antes de chamar) responde duplicate. O limite do
--     free continua sendo o gatilho enforce_free_creation_limit: aqui ele vira
--     a resposta free_limit em vez de erro.
-- Recorrência (opcional no catálogo, obrigatória na própria): diária; semanal
-- com 1 a 7 dias (0 = domingo .. 6 = sábado, sem repetir); mensal com dia de 1
-- a 31. O target_count sai daqui, nunca do cliente: 1, ou o número de dias da
-- semana (a convenção do app).
-- Teto: 3 práticas novas pelo conector em 24 horas, contado em mcp_write_log
-- com a linha do character travada, como em mcp_complete_task. Arquivar a
-- prática no app não devolve o teto.
-- p_reminder_time fica pronto aqui mas o conector ainda não o envia: o lembrete
-- por prática só chega no app na 1.6.
-- Editar, arquivar e apagar seguem só no app.

begin;

-- 1. O registro passa a guardar criações -----------------------------------------

alter table public.mcp_write_log
  add column if not exists task_id uuid;

alter table public.mcp_write_log
  drop constraint if exists mcp_write_log_kind_check;
alter table public.mcp_write_log
  add constraint mcp_write_log_kind_check check (kind in ('complete', 'create'));

comment on table public.mcp_write_log is
  'Escritas do conector (perceva-mcp), uma linha por conclusão (kind complete, teto de 20 em 24h) ou prática criada (kind create, teto de 3 em 24h). Desfazer ou arquivar não apaga daqui. Sem policy.';

-- 2. mcp_create_task ---------------------------------------------------------------

create or replace function public.mcp_create_task(
  p_template_id text default null,
  p_title text default null,
  p_subs jsonb default null,
  p_coin_stars smallint default null,
  p_recurrence jsonb default null,
  p_coin_multiplier numeric default null,
  p_reminder_time time default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_title text;
  v_subs jsonb := coalesce(p_subs, '[]'::jsonb);
  v_mult numeric := coalesce(p_coin_multiplier, 1);
  v_rec jsonb := null;
  v_rec_type text;
  v_days int[];
  v_day int;
  v_target int := 1;
  v_task_type text;
  v_existing uuid;
  v_task_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if (p_template_id is null) = (p_title is null) then
    raise exception 'Pass either a template id or a title';
  end if;
  if p_template_id is not null
     and (p_subs is not null or p_coin_stars is not null or p_coin_multiplier is not null) then
    raise exception 'A catalog practice takes only a recurrence and a reminder';
  end if;
  if p_reminder_time is not null
     and (p_reminder_time >= time '24:00'
          or p_reminder_time <> date_trunc('minute', p_reminder_time)) then
    raise exception 'Invalid reminder time (HH:MM)';
  end if;

  -- Recorrência: validada e reescrita aqui, pra só entrar o formato do app.
  if p_recurrence is not null then
    if jsonb_typeof(p_recurrence) <> 'object' then
      raise exception 'Invalid recurrence';
    end if;
    v_rec_type := p_recurrence ->> 'type';
    if v_rec_type = 'daily' then
      v_rec := jsonb_build_object('type', 'daily');
    elsif v_rec_type = 'weekly' then
      if jsonb_typeof(p_recurrence -> 'days') is distinct from 'array' then
        raise exception 'Weekly recurrence needs days';
      end if;
      if exists (
        select 1 from jsonb_array_elements(p_recurrence -> 'days') e
        where jsonb_typeof(e) <> 'number' or (e #>> '{}') !~ '^[0-6]$'
      ) then
        raise exception 'Invalid weekday (0..6)';
      end if;
      select array_agg(distinct (e #>> '{}')::int order by (e #>> '{}')::int)
      into v_days
      from jsonb_array_elements(p_recurrence -> 'days') e;
      if v_days is null then
        raise exception 'Weekly recurrence needs days';
      end if;
      if array_length(v_days, 1) = 7 then
        v_rec := jsonb_build_object('type', 'daily');
      else
        v_rec := jsonb_build_object('type', 'weekly', 'days', to_jsonb(v_days));
        v_target := array_length(v_days, 1);
      end if;
    elsif v_rec_type = 'monthly' then
      if jsonb_typeof(p_recurrence -> 'day') is distinct from 'number'
         or (p_recurrence ->> 'day') !~ '^([1-9]|[12][0-9]|3[01])$' then
        raise exception 'Monthly recurrence needs a day (1..31)';
      end if;
      v_day := (p_recurrence ->> 'day')::int;
      v_rec := jsonb_build_object('type', 'monthly', 'day', v_day);
    else
      raise exception 'Invalid recurrence type';
    end if;
    v_task_type := case when v_rec ->> 'type' = 'weekly' then 'weekly' else 'daily' end;
  end if;

  -- Trava a pessoa: criações em paralelo entram em fila, então o teto e a
  -- checagem de duplicata valem.
  perform 1 from public.character where id = v_uid for update;

  -- ── catálogo ──────────────────────────────────────────────────────────────
  if p_template_id is not null then
    if not exists (select 1 from public.task_template where id = p_template_id) then
      raise exception 'Unknown template: %', p_template_id;
    end if;

    select id into v_existing
    from public.task
    where character_id = v_uid and is_archived = false and template_id = p_template_id
    limit 1;
    if found then
      return json_build_object('status', 'already_have', 'task_id', v_existing);
    end if;
  else
    -- ── própria ─────────────────────────────────────────────────────────────
    v_title := btrim(regexp_replace(p_title, '\s+', ' ', 'g'));
    if v_title ~ '[[:cntrl:]]' then
      raise exception 'Invalid title';
    end if;
    if char_length(v_title) < 1 or char_length(v_title) > 80 then
      raise exception 'Title must have 1 to 80 characters';
    end if;
    if v_rec is null then
      raise exception 'Recurrence is required';
    end if;
    if v_mult not in (0, 0.5, 1, 2) then
      raise exception 'Invalid coin multiplier % (allowed: 0, 0.5, 1, 2)', v_mult;
    end if;

    if jsonb_typeof(v_subs) <> 'array' or jsonb_array_length(v_subs) > 3 then
      raise exception 'Up to 3 subs';
    end if;
    if jsonb_array_length(v_subs) = 0 then
      if p_coin_stars is null or p_coin_stars < 1 or p_coin_stars > 5 then
        raise exception 'A practice with no sub needs coin stars (1..5)';
      end if;
    else
      if p_coin_stars is not null then
        raise exception 'Coin stars only apply to a practice with no sub';
      end if;
      if exists (
        select 1 from jsonb_array_elements(v_subs) e
        where jsonb_typeof(e -> 'stars') is distinct from 'number'
           or (e ->> 'stars') !~ '^[1-5]$'
           or not exists (select 1 from public.dimension_sub d where d.id = e ->> 'sub_id')
      ) then
        raise exception 'Each sub must exist and have 1..5 stars';
      end if;
      if (select count(distinct e ->> 'sub_id') from jsonb_array_elements(v_subs) e)
         <> jsonb_array_length(v_subs) then
        raise exception 'Repeated sub';
      end if;
    end if;

    select id into v_existing
    from public.task
    where character_id = v_uid and is_archived = false
      and lower(btrim(regexp_replace(title, '\s+', ' ', 'g'))) = lower(v_title)
    limit 1;
    if found then
      return json_build_object('status', 'duplicate', 'task_id', v_existing);
    end if;
  end if;

  if (
    select count(*) from public.mcp_write_log
    where character_id = v_uid
      and kind = 'create'
      and created_at > now() - interval '24 hours'
  ) >= 3 then
    return json_build_object('status', 'daily_cap', 'cap', 3);
  end if;

  if p_template_id is not null then
    v_task_id := public.start_task_from_template(
      p_template_id,
      v_task_type,
      v_rec,
      case when v_rec is null then null else v_target end
    );
    if p_reminder_time is not null then
      update public.task set reminder_time = p_reminder_time where id = v_task_id;
    end if;
  else
    begin
      insert into public.task (
        character_id, title, task_type, recurrence, target_count,
        coin_multiplier, coin_stars, reminder_time
      ) values (
        v_uid, v_title, v_task_type, v_rec, v_target,
        v_mult, case when jsonb_array_length(v_subs) = 0 then p_coin_stars else null end,
        p_reminder_time
      )
      returning id into v_task_id;
    exception when sqlstate 'P0001' then
      -- O gatilho do limite do free (10 práticas próprias ativas).
      if sqlerrm = 'free_limit_reached' then
        return json_build_object('status', 'free_limit', 'limit', 10);
      end if;
      raise;
    end;

    insert into public.task_sub (task_id, sub_id, stars)
    select v_task_id, e ->> 'sub_id', (e ->> 'stars')::smallint
    from jsonb_array_elements(v_subs) e;
  end if;

  insert into public.mcp_write_log (character_id, kind, task_id)
  values (v_uid, 'create', v_task_id);

  return json_build_object('status', 'created', 'task_id', v_task_id);
end $function$;

revoke execute on function public.mcp_create_task(text, text, jsonb, smallint, jsonb, numeric, time) from public, anon;
grant execute on function public.mcp_create_task(text, text, jsonb, smallint, jsonb, numeric, time) to authenticated;

commit;
