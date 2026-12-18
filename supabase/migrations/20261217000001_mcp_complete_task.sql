-- migration: 20261217000001_mcp_complete_task.sql
-- purpose: marcar e desfazer prática pelo conector (perceva-mcp 0.8.0), etapa 2
--          do plano "práticas pelo conector e desafio semanal".
-- affected tables: task_completion (+source), mcp_write_log (nova)
-- affected functions: mcp_complete_task (nova), mcp_undo_completion (nova)
--
-- Por que uma função nova e não o complete_task direto: o complete_task aceita
-- do cliente estrelas, multiplicador e estrelas de moeda e não tem trava por
-- dia. Pelo chat, um erro do modelo cunharia moedas. Aqui:
--   - paga SÓ o padrão da prática (chama complete_task sem nenhum override);
--   - trava a linha da prática (for update), como log_task_measure;
--   - uma conclusão por prática por dia local: se já existe conclusão ou pulo,
--     não grava e responde already_done / skipped (o "+1" segue só no app);
--   - janela de data: hoje e os dois dias anteriores, nunca antes da criação
--     da prática nem no futuro;
--   - prática medida não conclui por aqui (responde measured);
--   - teto de 20 conclusões pelo conector em 24 horas, contra um laço do modelo,
--     contado em mcp_write_log (o desfazer apaga a conclusão, não o registro:
--     marcar e desfazer em laço também gasta o teto) e com a linha do character
--     travada, pra chamadas em paralelo sobre práticas diferentes entrarem em fila;
--   - marca a origem em task_completion.source = 'mcp'.
-- O desfazer pelo conector (mcp_undo_completion) só alcança conclusão com
-- source = 'mcp' feita nas últimas 24 horas e estorna pelo delete_task_completion
-- de sempre. Conclusão do app ou da medida o conector não desfaz.
--
-- O dia local usa a mesma constante do conector (America/Sao_Paulo). "Hoje" é
-- a data do calendário em São Paulo; o conector manda o dia já resolvido (antes
-- das 4h = a noite anterior), e essa data cai dentro da janela.
--
-- task_completion só tem policy de SELECT pro authenticated: o cliente não
-- consegue escrever source, só estas funções (SECURITY DEFINER) e o servidor.

begin;

-- 1. Origem da conclusão -------------------------------------------------------

alter table public.task_completion
  add column if not exists source text not null default 'app';

alter table public.task_completion
  add constraint task_completion_source_check
  check (source in ('app', 'mcp'));

comment on column public.task_completion.source is
  'Quem gravou: app (padrão, inclui a medida, que tem from_measure) ou mcp (o conector do Claude, via mcp_complete_task). Só o que veio do mcp pode ser desfeito pelo conector.';

-- 2. Registro das escritas do conector -------------------------------------------
-- Uma linha por conclusão gravada pelo conector. O teto conta aqui, e não em
-- task_completion, porque o desfazer apaga a conclusão: contando lá, marcar e
-- desfazer em laço nunca chegaria ao teto. Sem policy: ninguém lê nem escreve
-- pelo PostgREST, só as funções abaixo.
create table if not exists public.mcp_write_log (
  id            bigint generated always as identity primary key,
  character_id  uuid not null references public.character(id) on delete cascade,
  kind          text not null check (kind in ('complete')),
  completion_id uuid,
  created_at    timestamptz not null default now()
);

alter table public.mcp_write_log enable row level security;
revoke all on table public.mcp_write_log from authenticated, anon;

create index if not exists mcp_write_log_character_recent_idx
  on public.mcp_write_log (character_id, created_at);

comment on table public.mcp_write_log is
  'Escritas do conector (perceva-mcp) que pagam XP/moedas, uma linha por conclusão. Só pro teto de 20 em 24h de mcp_complete_task; o desfazer não apaga daqui. Sem policy.';

-- 3. mcp_complete_task -----------------------------------------------------------

create or replace function public.mcp_complete_task(
  p_task_id uuid,
  p_local_date date
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_tz constant text := 'America/Sao_Paulo';
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_task record;
  v_existing record;
  v_at timestamptz;
  v_completion json;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_local_date is null then
    raise exception 'Local date is required';
  end if;
  if p_local_date > v_today then
    return json_build_object('status', 'future_day', 'today', v_today);
  end if;
  if p_local_date < v_today - 2 then
    return json_build_object('status', 'outside_window', 'earliest', v_today - 2);
  end if;

  -- Trava a prática: duas chamadas pra mesma prática entram em fila, então só
  -- uma decide se o dia ainda está aberto.
  select * into v_task
  from public.task
  where id = p_task_id and character_id = v_uid and is_archived = false
  for update;
  if not found then
    raise exception 'Task not found or not owned by current user';
  end if;

  if p_local_date < (v_task.created_at at time zone v_tz)::date then
    return json_build_object(
      'status', 'before_created',
      'created_on', (v_task.created_at at time zone v_tz)::date
    );
  end if;

  if v_task.measure_target is not null then
    return json_build_object('status', 'measured');
  end if;

  select id, completed_at into v_existing
  from public.task_completion
  where character_id = v_uid
    and completed_local_date = p_local_date
    and task_id = p_task_id
  order by completed_at
  limit 1;
  if found then
    return json_build_object(
      'status', 'already_done',
      'completion_id', v_existing.id,
      'completed_at', v_existing.completed_at
    );
  end if;

  if exists (
    select 1 from public.task_skip
    where character_id = v_uid and task_id = p_task_id and skipped_for = p_local_date
  ) then
    return json_build_object('status', 'skipped');
  end if;

  -- Trava a pessoa (depois da prática, a mesma ordem do complete_task e do
  -- log_task_measure): chamadas sobre práticas diferentes também entram em
  -- fila, e o teto não é furado em paralelo.
  perform 1 from public.character where id = v_uid for update;

  if (
    select count(*) from public.mcp_write_log
    where character_id = v_uid
      and kind = 'complete'
      and created_at > now() - interval '24 hours'
  ) >= 20 then
    return json_build_object('status', 'daily_cap', 'cap', 20);
  end if;

  -- Hoje: agora. Dia passado: meio-dia local, como o Conte seu dia grava.
  v_at := case
    when p_local_date = v_today then now()
    else (p_local_date + time '12:00') at time zone v_tz
  end;

  -- Sem override nenhum: estrelas, multiplicador e estrelas de moeda saem da
  -- prática. auth.uid() é o mesmo lá dentro.
  v_completion := public.complete_task(p_task_id, v_at, p_local_date);

  update public.task_completion
  set source = 'mcp'
  where id = (v_completion ->> 'completion_id')::uuid;

  insert into public.mcp_write_log (character_id, kind, completion_id)
  values (v_uid, 'complete', (v_completion ->> 'completion_id')::uuid);

  return json_build_object(
    'status', 'done',
    'completion_id', v_completion ->> 'completion_id',
    'xp_granted', (v_completion ->> 'xp_granted')::int,
    'coins_granted', (v_completion ->> 'coins_granted')::int,
    'completed_at', v_at
  );
end $function$;

revoke execute on function public.mcp_complete_task(uuid, date) from public, anon;
grant execute on function public.mcp_complete_task(uuid, date) to authenticated;

-- 4. mcp_undo_completion ----------------------------------------------------------

create or replace function public.mcp_undo_completion(p_completion_id uuid)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_comp record;
  v_undo json;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select id, task_id, source, created_at, completed_local_date
  into v_comp
  from public.task_completion
  where id = p_completion_id and character_id = v_uid
  -- Dois desfazer da mesma conclusão ao mesmo tempo: o segundo espera, não
  -- acha mais a linha e responde not_found, em vez de estornar duas vezes.
  for update;
  if not found then
    return json_build_object('status', 'not_found');
  end if;
  if v_comp.source <> 'mcp' then
    return json_build_object('status', 'not_from_chat');
  end if;
  if v_comp.created_at < now() - interval '24 hours' then
    return json_build_object('status', 'too_old');
  end if;

  v_undo := public.delete_task_completion(p_completion_id);

  return json_build_object(
    'status', 'undone',
    'task_id', v_comp.task_id,
    'local_date', v_comp.completed_local_date,
    'xp_returned', (v_undo ->> 'xp_returned')::int,
    'coins_returned', (v_undo ->> 'coins_returned')::int
  );
end $function$;

revoke execute on function public.mcp_undo_completion(uuid) from public, anon;
grant execute on function public.mcp_undo_completion(uuid) to authenticated;

commit;
