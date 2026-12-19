-- migration: 20261219000001_weekly_challenge.sql
-- purpose: Desafio da semana (etapa 5 do plano "práticas pelo conector e
--          desafio semanal"). Um desafio por semana, RECEBIDO (do catálogo do
--          app agora, do Claude pelo conector depois), grátis, com bônus fixo
--          só em moedas.
--
--   1. app_config ganha a chave `weekly_challenge`: {enabled, bonus_coins}.
--      O valor do bônus (50) mora aqui: nem o app nem o conector mandam o
--      valor, e ele muda sem migration nem versão nova. A chave não entra na
--      leitura pública do app_config: quem lê são as funções abaixo.
--   2. Tabela `weekly_challenge`: UMA linha por pessoa e semana. Dois tipos:
--        free     — uma ação da semana em texto; a própria pessoa marca feito.
--        practice — uma prática em N dias distintos da semana (3 a 7); o
--                   progresso sai de task_completion.completed_local_date, o
--                   mesmo dia que a Home mostra (inclui dia passado marcado
--                   depois e o que veio do chat). Conta do dia do aceite em
--                   diante (counts_from): o que já estava feito antes não
--                   cumpre o desafio sozinho.
--      A semana é do aparelho (o início da semana é ajuste local): o app
--      manda week_start e o servidor só confere que "hoje" cai nela. São
--      sempre sete dias: week_end é coluna calculada (week_start + 6).
--   3. get_weekly_challenge(hoje): o desafio cuja semana contém hoje, com os
--      dias feitos, mais o bônus em vigor.
--   4. set_weekly_challenge(...): aceita ou troca o desafio da semana. Trocar
--      vale enquanto ele não foi cumprido; cumprido, a semana está fechada.
--      Semanas nunca se sobrepõem (mudar o início da semana no aparelho não
--      abre um segundo desafio nos mesmos dias): se a semana pedida pisa no
--      fim da anterior, a nova começa no dia seguinte ao fim dela.
--   5. complete_weekly_challenge(id): confere (os N dias, no tipo practice),
--      marca cumprido e paga o bônus gravado na linha. Uma vez só, com a
--      linha travada. Sem recompensa parcial: semana que passou, passou.
--      Devolve o desafio já cumprido e o saldo novo (o app não relê nada).
--
-- Por que tabela própria e não a `quest`: os apps em circulação leem a
-- tabela `quest` inteira e mostrariam o desafio como missão comum; o gatilho
-- do limite do free conta toda missão ativa (o desafio ocuparia 1 das 3); e
-- a expiração com recompensa parcial passaria por ele. Fica tudo separado, e
-- o conector lê daqui na etapa 6.
--
--   6. Apagar uma prática: o desafio EM ABERTO sobre ela sai junto (gatilho
--      em `task`); o já cumprido fica, sem a prática, e a semana continua
--      fechada. Sem isso, apagar a prática reabriria a semana e o bônus
--      pagaria de novo.
--
-- affected tables: app_config (1 linha), weekly_challenge (nova),
--                  profile (só `modules.desafio`, ligado ao aceitar),
--                  task (ganha o gatilho weekly_challenge_task_delete)
-- new rpcs:        get_weekly_challenge, set_weekly_challenge,
--                  complete_weekly_challenge (+ internas: weekly_challenge_config,
--                  weekly_challenge_current, weekly_challenge_view)
-- breaking?        não. Nada existente muda.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   Teste: supabase/tests/weekly_challenge.sql.

begin;

-- 1. O bônus e o interruptor ------------------------------------------------
insert into public.app_config (key, value)
values ('weekly_challenge', '{"enabled": true, "bonus_coins": 50}'::jsonb)
on conflict (key) do nothing;

-- 2. A tabela -----------------------------------------------------------------
create table if not exists public.weekly_challenge (
  id            uuid primary key default gen_random_uuid(),
  character_id  uuid not null references public.character(id) on delete cascade,
  week_start    date not null,
  -- Sempre sete dias: o último é calculado, nunca gravado à parte.
  week_end      date generated always as (week_start + 6) stored,
  kind          text not null,
  title         text not null,
  template_id   text,
  sub_id        text references public.dimension_sub(id) on delete set null,
  -- Prática apagada: o desafio em aberto sai (gatilho abaixo); o cumprido
  -- fica sem ela.
  task_id       uuid references public.task(id) on delete set null,
  target_days   smallint,
  -- O dia do aceite (ou da troca). Um desafio de prática conta daqui em diante.
  counts_from   date not null,
  reward_coins  integer not null,
  source        text not null default 'app',
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint weekly_challenge_kind_check check (kind in ('free', 'practice')),
  constraint weekly_challenge_source_check check (source in ('app', 'mcp')),
  constraint weekly_challenge_title_len check (char_length(title) between 1 and 120),
  constraint weekly_challenge_template_len
    check (template_id is null or char_length(template_id) between 1 and 64),
  constraint weekly_challenge_reward_check check (reward_coins >= 0),
  constraint weekly_challenge_kind_payload check (
    (kind = 'free' and task_id is null and target_days is null)
    or (kind = 'practice' and target_days between 3 and 7
        and (task_id is not null or completed_at is not null))
  ),
  constraint weekly_challenge_counts_from_check
    check (counts_from between week_start and week_start + 6),
  -- Também é o índice das leituras: toda busca é por pessoa + faixa de
  -- week_start (a janela tem tamanho fixo).
  constraint weekly_challenge_one_per_week unique (character_id, week_start)
);

comment on table public.weekly_challenge is
  'Desafio da semana: um por pessoa e semana, recebido (catálogo do app ou '
  'Claude), com bônus fixo em moedas. Só as funções *_weekly_challenge gravam.';
comment on column public.weekly_challenge.week_start is
  'Primeiro dia LOCAL da semana, mandado pelo app (o servidor não calcula semanas).';
comment on column public.weekly_challenge.reward_coins is
  'Bônus gravado ao aceitar, lido de app_config.weekly_challenge.bonus_coins.';
comment on column public.weekly_challenge.template_id is
  'Chave do catálogo de desafios do app, quando veio dele (o app traduz por ela).';

-- Apagar uma prática mexe no desafio dela (gatilho e FK abaixo). Sem este
-- índice, cada exclusão de prática varreria a tabela inteira, de todo mundo.
create index if not exists weekly_challenge_task_idx
  on public.weekly_challenge (task_id) where task_id is not null;

drop trigger if exists weekly_challenge_touch_updated_at on public.weekly_challenge;
create trigger weekly_challenge_touch_updated_at
  before update on public.weekly_challenge
  for each row execute function public.touch_updated_at();

alter table public.weekly_challenge enable row level security;

-- Leitura própria; nenhuma policy de escrita: só as funções gravam.
drop policy if exists weekly_challenge_self_select on public.weekly_challenge;
create policy weekly_challenge_self_select on public.weekly_challenge
  for select to authenticated
  using (character_id = (select auth.uid()));

revoke all on public.weekly_challenge from anon, authenticated;
grant select on public.weekly_challenge to authenticated;

-- Prática apagada: o desafio em aberto sobre ela sai junto (sem a prática não
-- há o que contar, e o app volta a propor um). O cumprido NÃO sai: o FK só
-- solta a prática dele. Definer porque o app pode apagar `task` direto (RLS)
-- e não tem escrita nesta tabela.
create or replace function public.weekly_challenge_on_task_delete()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  delete from public.weekly_challenge
  where task_id = old.id and completed_at is null;
  return old;
end;
$$;

revoke execute on function public.weekly_challenge_on_task_delete()
  from public, anon, authenticated;

drop trigger if exists weekly_challenge_task_delete on public.task;
create trigger weekly_challenge_task_delete
  before delete on public.task
  for each row execute function public.weekly_challenge_on_task_delete();

-- 3. Internas: o interruptor, o desafio do dia e o formato devolvido ----------
-- Só as funções públicas abaixo chamam estas três (security definer; rodam
-- como o dono). Ninguém mais tem execute.
create or replace function public.weekly_challenge_config()
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  -- Sem a linha no app_config, ou com um valor torto nela, vale desligado e
  -- bônus zero (nunca um erro de conversão no meio do aceite).
  select jsonb_build_object(
    'enabled', coalesce(c.value -> 'enabled' = 'true'::jsonb, false),
    'bonus_coins', case when jsonb_typeof(c.value -> 'bonus_coins') = 'number'
                        then greatest(trunc((c.value ->> 'bonus_coins')::numeric)::int, 0)
                        else 0 end
  )
  from (select 1) one
  left join public.app_config c on c.key = 'weekly_challenge'
$$;

revoke execute on function public.weekly_challenge_config()
  from public, anon, authenticated;

create or replace function public.weekly_challenge_current(p_character_id uuid, p_today date)
returns public.weekly_challenge
language sql
stable
set search_path to 'public'
as $$
  -- A semana que contém o dia começou nele ou até seis dias antes.
  select c.*
  from public.weekly_challenge c
  where c.character_id = p_character_id
    and c.week_start between p_today - 6 and p_today
  order by c.week_start desc
  limit 1
$$;

revoke execute on function public.weekly_challenge_current(uuid, date)
  from public, anon, authenticated;

create or replace function public.weekly_challenge_view(p_row public.weekly_challenge)
returns jsonb
language sql
stable
set search_path to 'public'
as $$
  with d as (
    select coalesce(array_agg(x.day order by x.day), '{}'::date[]) as days
    from (
      select distinct tc.completed_local_date as day
      from public.task_completion tc
      where p_row.kind = 'practice'
        and tc.task_id = p_row.task_id
        and tc.character_id = p_row.character_id
        and tc.completed_local_date between p_row.counts_from and p_row.week_end
        -- Um dia que ainda não chegou não conta. Amanhã no UTC cobre todo fuso.
        and tc.completed_local_date <= (now() at time zone 'UTC')::date + 1
    ) x
  )
  select jsonb_build_object(
    'id', p_row.id,
    'week_start', p_row.week_start,
    'week_end', p_row.week_end,
    'kind', p_row.kind,
    -- No tipo practice, o título ATUAL da prática (ela pode ter sido renomeada).
    'title', coalesce(
      (select t.title from public.task t where t.id = p_row.task_id),
      p_row.title
    ),
    'template_id', p_row.template_id,
    -- No tipo practice a área é a de mais estrelas da prática.
    'sub_id', coalesce(p_row.sub_id, (
      select ts.sub_id from public.task_sub ts
      where ts.task_id = p_row.task_id
      order by ts.stars desc, ts.sub_id
      limit 1
    )),
    'task_id', p_row.task_id,
    'target_days', p_row.target_days,
    'counts_from', p_row.counts_from,
    'done_days', to_jsonb(d.days),
    'met', case when p_row.kind = 'practice'
                then coalesce(array_length(d.days, 1), 0) >= p_row.target_days
                else true end,
    'reward_coins', p_row.reward_coins,
    'source', p_row.source,
    'completed_at', p_row.completed_at
  )
  from d
$$;

revoke execute on function public.weekly_challenge_view(public.weekly_challenge)
  from public, anon, authenticated;

-- 4. Ler o desafio da semana ---------------------------------------------------
create or replace function public.get_weekly_challenge(p_today date)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_utc date := (now() at time zone 'UTC')::date;
  v_row public.weekly_challenge;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  -- "Hoje" é o dia local do aparelho: qualquer fuso cabe em ±1 dia do UTC.
  if p_today is null or p_today < v_utc - 1 or p_today > v_utc + 1 then
    raise exception 'bad_date' using hint = 'bad_date';
  end if;

  v_row := public.weekly_challenge_current(v_uid, p_today);

  return public.weekly_challenge_config() || jsonb_build_object(
    'challenge', case when v_row.id is null then null
                      else public.weekly_challenge_view(v_row) end
  );
end;
$$;

revoke execute on function public.get_weekly_challenge(date) from public, anon;
grant execute on function public.get_weekly_challenge(date) to authenticated;

-- 5. Aceitar ou trocar ---------------------------------------------------------
create or replace function public.set_weekly_challenge(
  p_week_start  date,
  p_today       date,
  p_kind        text,
  p_title       text default null,
  p_template_id text default null,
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
  v_uid      uuid := auth.uid();
  v_cfg      jsonb := public.weekly_challenge_config();
  v_bonus    integer := (v_cfg ->> 'bonus_coins')::int;
  v_utc      date := (now() at time zone 'UTC')::date;
  v_title    text;
  v_template text;
  v_sub      text;
  v_row      public.weekly_challenge;
  v_start    date := p_week_start;
  v_last_end date;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;

  if not (v_cfg ->> 'enabled')::boolean then
    raise exception 'weekly_challenge_disabled' using hint = 'weekly_challenge_disabled';
  end if;

  if p_today is null or p_today < v_utc - 1 or p_today > v_utc + 1 then
    raise exception 'bad_date' using hint = 'bad_date';
  end if;
  if p_week_start is null or p_today < p_week_start or p_today > p_week_start + 6 then
    raise exception 'bad_week' using hint = 'bad_week';
  end if;

  if p_kind = 'free' then
    if p_task_id is not null or p_target_days is not null then
      raise exception 'A free challenge takes no practice and no day target';
    end if;
    v_title := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
    if v_title ~ '[[:cntrl:]]' or char_length(v_title) not between 1 and 120 then
      raise exception 'Title must be 1 to 120 characters';
    end if;
    v_template := nullif(btrim(coalesce(p_template_id, '')), '');
    if v_template is not null and v_template !~ '^[a-z0-9_.-]{1,64}$' then
      raise exception 'Invalid template id';
    end if;
    if p_sub_id is not null then
      select id into v_sub from public.dimension_sub where id = p_sub_id;
      if not found then raise exception 'Unknown sub: %', p_sub_id; end if;
    end if;
  elsif p_kind = 'practice' then
    if p_task_id is null then
      raise exception 'A practice challenge needs a practice';
    end if;
    if p_target_days is null or p_target_days < 3 or p_target_days > 7 then
      raise exception 'Day target must be 3 to 7';
    end if;
    if p_template_id is not null or p_sub_id is not null then
      raise exception 'A practice challenge takes no template and no sub';
    end if;
    -- O título é o da prática (o app escreve "em N dias" a partir do alvo).
    select t.title into v_title
    from public.task t
    where t.id = p_task_id
      and t.character_id = v_uid
      and t.is_archived = false;
    if not found then
      raise exception 'task_not_found' using hint = 'task_not_found';
    end if;
    v_title := left(v_title, 120);
    if char_length(v_title) < 1 then
      raise exception 'task_not_found' using hint = 'task_not_found';
    end if;
  else
    raise exception 'Invalid kind: %', p_kind;
  end if;

  -- Uma escrita por vez por pessoa: fecha a corrida de dois toques juntos.
  perform 1 from public.character where id = v_uid for update;

  v_row := public.weekly_challenge_current(v_uid, p_today);

  if v_row.id is not null and v_row.completed_at is not null then
    -- Cumprido fecha a semana: não troca nem abre outro nos mesmos dias.
    return jsonb_build_object(
      'status', 'already_completed',
      'challenge', public.weekly_challenge_view(v_row)
    );
  end if;

  if v_row.id is not null then
    -- Trocar: a janela é a de quando foi aceito, o conteúdo é o novo.
    update public.weekly_challenge
    set kind = p_kind,
        title = v_title,
        template_id = v_template,
        sub_id = v_sub,
        task_id = p_task_id,
        target_days = p_target_days,
        counts_from = p_today,
        reward_coins = v_bonus,
        source = 'app'
    where id = v_row.id
    returning * into v_row;
  else
    -- Semana nova: não pode pisar nos dias de outro desafio (mudar o início
    -- da semana no aparelho não rende um segundo desafio nos mesmos dias).
    select max(week_end) into v_last_end
    from public.weekly_challenge
    where character_id = v_uid
      and week_start between v_start - 6 and v_start + 6;
    if v_last_end < p_today then
      -- Pisa só no fim de uma semana que já acabou: a nova começa no dia
      -- seguinte ao fim dela (e ainda contém hoje).
      v_start := v_last_end + 1;
      select max(week_end) into v_last_end
      from public.weekly_challenge
      where character_id = v_uid
        and week_start between v_start - 6 and v_start + 6;
    end if;
    if v_last_end is not null then
      -- Há um desafio adiante (o relógio do aparelho voltou): espera ele passar.
      return jsonb_build_object('status', 'week_overlap', 'next_start', v_last_end + 1);
    end if;

    insert into public.weekly_challenge (
      character_id, week_start, kind, title, template_id, sub_id,
      task_id, target_days, counts_from, reward_coins, source
    ) values (
      v_uid, v_start, p_kind, v_title, v_template, v_sub,
      p_task_id, p_target_days, p_today, v_bonus, 'app'
    )
    returning * into v_row;
  end if;

  -- Aceitar liga o desafio pra conta (o cartão aparece nos outros aparelhos).
  update public.profile
  set modules = modules || '{"desafio": true}'::jsonb
  where id = v_uid
    and modules -> 'desafio' is distinct from 'true'::jsonb;

  return jsonb_build_object(
    'status', 'set',
    'challenge', public.weekly_challenge_view(v_row)
  );
end;
$$;

revoke execute on function public.set_weekly_challenge(date, date, text, text, text, text, uuid, smallint)
  from public, anon;
grant execute on function public.set_weekly_challenge(date, date, text, text, text, text, uuid, smallint)
  to authenticated;

-- 6. Cumprir e pegar o bônus -----------------------------------------------------
create or replace function public.complete_weekly_challenge(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid   uuid := auth.uid();
  v_row   public.weekly_challenge;
  v_view  jsonb;
  v_coins integer;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;

  if not (public.weekly_challenge_config() ->> 'enabled')::boolean then
    raise exception 'weekly_challenge_disabled' using hint = 'weekly_challenge_disabled';
  end if;

  -- A mesma ordem de trava do aceite (a pessoa, depois o desafio): trocar e
  -- cumprir ao mesmo tempo esperam um pelo outro, sem deadlock.
  perform 1 from public.character where id = v_uid for update;

  select * into v_row
  from public.weekly_challenge
  where id = p_id and character_id = v_uid
  for update;
  if not found then raise exception 'Challenge not found'; end if;

  if v_row.completed_at is not null then
    return jsonb_build_object('status', 'already_completed');
  end if;

  -- Meia-noite UTC dois dias depois do último dia: depois do fim desse dia em
  -- qualquer fuso, com a manhã seguinte pra marcar (no Brasil, até as 21h).
  if now() >= ((v_row.week_end + 2)::timestamp at time zone 'UTC') then
    return jsonb_build_object('status', 'expired');
  end if;

  v_view := public.weekly_challenge_view(v_row);
  if not (v_view ->> 'met')::boolean then
    return jsonb_build_object(
      'status', 'not_met',
      'done', jsonb_array_length(v_view -> 'done_days'),
      'target', v_row.target_days
    );
  end if;

  update public.weekly_challenge
  set completed_at = now()
  where id = v_row.id
  returning * into v_row;

  update public.character
  set coins = coins + v_row.reward_coins
  where id = v_uid
  returning coins into v_coins;

  return jsonb_build_object(
    'status', 'completed',
    'reward_coins', v_row.reward_coins,
    'coins', v_coins,
    'challenge', public.weekly_challenge_view(v_row)
  );
end;
$$;

revoke execute on function public.complete_weekly_challenge(uuid) from public, anon;
grant execute on function public.complete_weekly_challenge(uuid) to authenticated;

commit;
