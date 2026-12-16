-- migration: 20261215000003_task_measure.sql
-- (escrita como 20261211000002 na PR #628 do Artur; renumerada na aplicação, 15/12)
-- purpose: prática medida (docs/lembrete-widget-medida-spec.md §3).
--
--   Uma prática pode ter META DIÁRIA EM QUANTIDADE ("Beber água · 2 L"). A
--   pessoa registra aos poucos; quando a soma do dia alcança a meta, a
--   prática conclui sozinha, pelo MESMO caminho de uma conclusão normal
--   (complete_task), uma vez por dia.
--
--   1. task.measure_target / measure_unit / measure_step: a meta. Tudo null
--      = prática sim/não, que é o estado de toda prática existente.
--   2. task_measure_log: um registro por toque ("+0,25 L"). Quem escreve são
--      as RPCs abaixo; o app só lê as próprias linhas.
--   3. task_completion.from_measure: marca a conclusão que nasceu da soma,
--      pra que apagar um registro desfaça só ela, nunca uma manual.
--   4. log_task_measure / delete_task_measure_log: as duas RPCs do app.
--
-- affected tables: task (3 colunas anuláveis), task_completion (1 coluna com
--                  default), task_measure_log (nova)
-- new rpcs:        log_task_measure(uuid, numeric, date, timestamptz),
--                  delete_task_measure_log(bigint) — authenticated
-- breaking?        no — colunas anuláveis ou com default, tabela e funções
--                  novas; nenhum app em circulação as usa. O app novo só
--                  manda as colunas de medida quando a prática é medida, e só
--                  consulta task_measure_log quando existe prática medida;
--                  ainda assim esta migration precisa estar aplicada ANTES do
--                  OTA que traz o formulário novo.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   ECONOMIA (regras do spec, não negociáveis):
--     - registro parcial não paga nada: as RPCs não tocam em character;
--     - a conclusão automática paga exatamente o que complete_task pagaria
--       com os padrões da prática, porque É uma chamada de complete_task;
--     - passar da meta não paga mais: só nasce conclusão automática se
--       AINDA NÃO houver conclusão nenhuma daquela prática naquele dia
--       (manual ou automática);
--     - apagar registro que derruba a soma abaixo da meta estorna a
--       conclusão automática por delete_task_completion.
--     Não abre porta nova de cunhagem: complete_task já pode ser chamada
--     direto, sem teto por dia. Aqui o máximo é UMA conclusão por dia.
--   CONCORRÊNCIA: as duas RPCs travam a linha da prática (for update). Dois
--     toques rápidos no "+" viram duas chamadas em fila; a segunda já enxerga
--     a conclusão da primeira e não cria outra.
--   task_template não ganha measure_*: catálogo com prática medida fica pra
--     depois (pede chave de unidade traduzida, *_pt/*_en).
--   isOpenOnDay não muda: prática medida fica "aberta" até a conclusão
--     automática. O conector (MCP) expor o progresso é leva separada.
--   LIMITES: valor por registro entre 0,001 e 1.000.000; até 200 registros
--     por prática por dia.
--   mudar a meta no meio do dia não recalcula nada: a regra é avaliada a
--     cada registro (log ou delete).
--   desfazer a conclusão automática pela gaveta de feitas (delete_task_
--     completion direto) deixa os registros: o próximo registro conclui de
--     novo. Pagamento continua um por dia.

begin;

-- 1. task: a meta ---------------------------------------------------------------

alter table public.task
  add column if not exists measure_target numeric(12, 3) null,
  add column if not exists measure_unit   text null,
  add column if not exists measure_step   numeric(12, 3) null;

alter table public.task drop constraint if exists task_measure_shape;
alter table public.task add constraint task_measure_shape check (
  (
    measure_target is null and measure_unit is null and measure_step is null
  ) or (
    measure_target is not null
    and measure_target > 0
    and measure_unit is not null
    and char_length(measure_unit) between 1 and 12
    and (measure_step is null or measure_step > 0)
  )
);

comment on column public.task.measure_target is
  'Meta diária em quantidade; null = prática sim/não. A soma dos registros do '
  'dia (task_measure_log) alcançando a meta conclui a prática (log_task_measure).';
comment on column public.task.measure_unit is
  'Unidade da meta: uma chave fixa que o app traduz (min, h, pages, cups, l, '
  'ml, km, steps, times, brl) ou texto livre da pessoa, até 12 caracteres.';
comment on column public.task.measure_step is
  'Quanto o botão "+" do cartão soma num toque; null = 1.';

-- 2. task_completion: a conclusão que nasceu da soma -----------------------------

alter table public.task_completion
  add column if not exists from_measure boolean not null default false;

comment on column public.task_completion.from_measure is
  'true = criada por log_task_measure quando a soma do dia alcançou a meta. '
  'delete_task_measure_log só desfaz conclusões com esta marca.';

-- 3. task_measure_log -------------------------------------------------------------

create table if not exists public.task_measure_log (
  id           bigint generated always as identity primary key,
  task_id      uuid not null references public.task (id) on delete cascade,
  character_id uuid not null references public.character (id) on delete cascade,
  -- O dia LOCAL da pessoa (mesmo conceito de task_completion.completed_local_date).
  local_date   date not null,
  amount       numeric(12, 3) not null check (amount > 0),
  logged_at    timestamptz not null default now()
);

create index if not exists task_measure_log_task_date_idx
  on public.task_measure_log (task_id, local_date);
create index if not exists task_measure_log_character_date_idx
  on public.task_measure_log (character_id, local_date);

alter table public.task_measure_log enable row level security;

-- Só leitura das próprias linhas. Sem insert/update/delete pro cliente: a
-- escrita passa pelas RPCs, que é onde a regra da conclusão automática mora.
revoke all on table public.task_measure_log from anon, authenticated;
grant select on table public.task_measure_log to authenticated;

drop policy if exists "task_measure_log_self_select" on public.task_measure_log;
create policy "task_measure_log_self_select" on public.task_measure_log
  for select to authenticated
  using (character_id = auth.uid());

comment on table public.task_measure_log is
  'Registros de quantidade de uma prática medida, por dia local. Escrita só '
  'por log_task_measure / delete_task_measure_log. Corrigir = apagar e registrar de novo.';

-- 4. log_task_measure -------------------------------------------------------------

create or replace function public.log_task_measure(
  p_task_id uuid,
  p_amount numeric,
  p_local_date date,
  p_completed_at timestamptz default null
)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_task record;
  v_log_id bigint;
  v_total numeric;
  v_completion json := null;
  v_completed boolean := false;
  -- O que a coluna guarda: 3 casas. Arredonda ANTES de validar, pra que
  -- 0,0004 seja recusado aqui e não pelo check da tabela.
  v_amount numeric := round(p_amount, 3);
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if v_amount is null or v_amount <= 0 or v_amount > 1000000 then
    raise exception 'Invalid amount';
  end if;
  if p_local_date is null then
    raise exception 'Local date is required';
  end if;
  -- O dia local pode estar um à frente do UTC, nunca mais que isso.
  if p_local_date > (now() at time zone 'UTC')::date + 1 then
    raise exception 'Cannot log a future day';
  end if;

  -- Trava a prática: registros da mesma prática entram em fila, então só uma
  -- chamada por vez decide se a soma alcançou a meta.
  select * into v_task
  from public.task
  where id = p_task_id and character_id = v_uid and is_archived = false
  for update;
  if not found then
    raise exception 'Task not found or not owned by current user';
  end if;
  if v_task.measure_target is null then
    raise exception 'Task is not a measured practice';
  end if;

  -- Teto de registros por prática por dia: ninguém toca no "+" 200 vezes, e
  -- um laço de chamadas não enche a tabela.
  if (
    select count(*) from public.task_measure_log
    where task_id = p_task_id and local_date = p_local_date
  ) >= 200 then
    raise exception 'Too many logs for this day';
  end if;

  insert into public.task_measure_log (task_id, character_id, local_date, amount)
  values (p_task_id, v_uid, p_local_date, v_amount)
  returning id into v_log_id;

  select coalesce(sum(amount), 0) into v_total
  from public.task_measure_log
  where task_id = p_task_id and local_date = p_local_date;

  -- Alcançou a meta e a prática ainda não foi concluída nesse dia (nem à
  -- mão): conclui pelo caminho normal, com os padrões da prática, na mesma
  -- transação. auth.uid() é o mesmo lá dentro.
  if v_total >= v_task.measure_target
     and not exists (
       -- character_id entra pra usar task_completion_character_local_date_idx.
       select 1 from public.task_completion
       where character_id = v_uid
         and completed_local_date = p_local_date
         and task_id = p_task_id
     )
  then
    v_completion := public.complete_task(
      p_task_id,
      coalesce(p_completed_at, now()),
      p_local_date
    );
    update public.task_completion
    set from_measure = true
    where id = (v_completion ->> 'completion_id')::uuid;
    v_completed := true;
  end if;

  return json_build_object(
    'log_id', v_log_id,
    'total', v_total,
    'target', v_task.measure_target,
    'completed', v_completed,
    'completion', v_completion
  );
end $function$;

revoke execute on function public.log_task_measure(uuid, numeric, date, timestamptz) from public, anon;
grant execute on function public.log_task_measure(uuid, numeric, date, timestamptz) to authenticated;

-- 5. delete_task_measure_log ------------------------------------------------------

create or replace function public.delete_task_measure_log(p_log_id bigint)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_log record;
  v_task record;
  v_total numeric;
  v_completion_id uuid;
  v_undo json := null;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_log
  from public.task_measure_log
  where id = p_log_id and character_id = v_uid;
  if not found then
    raise exception 'Measure log not found or not owned by current user';
  end if;

  -- Mesma trava de log_task_measure. Prática arquivada pode ter registro
  -- apagado (o histórico continua editável).
  select * into v_task
  from public.task
  where id = v_log.task_id and character_id = v_uid
  for update;

  delete from public.task_measure_log where id = p_log_id;

  select coalesce(sum(amount), 0) into v_total
  from public.task_measure_log
  where task_id = v_log.task_id and local_date = v_log.local_date;

  -- A soma caiu abaixo da meta: desfaz a conclusão AUTOMÁTICA daquele dia,
  -- se houver. Uma conclusão manual não tem a marca e fica onde está. Se a
  -- prática deixou de ser medida, não há meta pra comparar: nada é desfeito.
  if v_task.measure_target is not null and v_total < v_task.measure_target then
    select id into v_completion_id
    from public.task_completion
    where task_id = v_log.task_id
      and character_id = v_uid
      and completed_local_date = v_log.local_date
      and from_measure
    order by completed_at desc
    limit 1;
    if v_completion_id is not null then
      v_undo := public.delete_task_completion(v_completion_id);
    end if;
  end if;

  return json_build_object(
    'total', v_total,
    'target', v_task.measure_target,
    'completion_undone', v_completion_id is not null,
    'undo', v_undo
  );
end $function$;

revoke execute on function public.delete_task_measure_log(bigint) from public, anon;
grant execute on function public.delete_task_measure_log(bigint) to authenticated;

commit;
