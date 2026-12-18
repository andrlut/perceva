-- migration: 20261218000003_presence.sql
-- purpose: a economia de presença e a Chama ("Perceva todo dia", decisões do
--          André de 18/12/2026). Tudo novo, ao lado das Moedas e do XP, que
--          não mudam em nada.
--
--   1. Moeda de presença: uma 2ª moeda, nunca vendida nem convertida. Ganha
--      +1 por fonte, uma vez por dia de presença: abrir o app, o primeiro
--      registro do dia (conclusão de prática à mão ou Automática), o humor do
--      dia e o Recanto (abrir, ler ou treinar uma ideia). O "uma vez por dia"
--      é um índice único do razão (presence_ledger), não uma regra do app.
--   2. Dois relógios, no fuso da pessoa (presence_state.tz, que o app manda
--      ao abrir; trocar de fuso vale no máximo uma vez a cada 24 h):
--      - a MOEDA conta por dia de presença, que vira às 04h (decisão do
--        André): abrir às 23h e à 01h é o mesmo dia;
--      - a CHAMA, a caixa e a Dedicação contam pelo dia do app, o mesmo
--        task_completion.completed_local_date (vira à meia-noite). Uma chave
--        só pra acender, decidir folgas, abrir a caixa e contar a Dedicação.
--   3. Chama: dias com registro real (presence_day). Um registro conta como
--      "no dia" (live) quando a conclusão é do dia de hoje; preencher um dia
--      até 7 dias atrás segura a chama (backfill) mas não paga presença. Os
--      dias de antes de a pessoa entrar ficam como history. Desfazer a
--      última conclusão de um dia apaga o dia e devolve o que ele pagou (a
--      moeda do registro e o prêmio da caixa, com saldo nunca abaixo de 0);
--      a conclusão que volta devolve o dia como era, com o que foi tirado e
--      sem sortear a caixa de novo.
--   4. Folgas: começa com 2, guarda no máximo 2, são gastas sozinhas num dia
--      vazio com a chama acesa (presence_day kind folga). Preencher depois um
--      dia coberto por folga devolve a folga. Voltam pela caixa ou compradas
--      com 15 de presença, nunca com dinheiro.
--   5. Reacender: depois de um buraco de até 5 dias, 3 dias com registro, um
--      depois do outro, religam a chama antiga (calculado na leitura).
--   6. Caixa do dia: uma por dia, só no dia de hoje. O servidor sorteia
--      (presence_box); as chances são as que a leitura devolve. Prêmios:
--      moedas de presença, folga (só com menos de 2) ou peça do boneco (do
--      avatar_box_pool, que a pessoa ainda não tem e que não saiu do
--      catálogo, e só pra quem tem o boneco ligado em app_config.avatar). A
--      regra do servidor é "um registro no dia de hoje"; fechar o dia (o
--      selo, que depende da recorrência de cada prática) é conferido no app.
--   7. Dedicação: aposta 10, 20 ou 30 de presença; recebe o dobro com 7 dias
--      de registro no próprio dia (live). Começa hoje se hoje já tem registro,
--      senão amanhã; paga quando o 7º dia termina. Folga e preencher depois
--      não contam.
--   8. Inventário do boneco (avatar_owned): as peças ganhas. O catálogo e o
--      que pode cair na caixa são do editor do boneco (avatar_box_pool).
--      Caso raro que fica como está: desfazer um dia passado que deu a peça
--      P, a caixa de hoje sortear P e depois refazer aquele dia deixa as
--      duas caixas com P (a pessoa tem a peça, mas um dos prêmios se perdeu).
--      Mudar isso é um create or replace numa migration nova.
--   9. Interruptor: app_config.presence = {enabled, open, allow_user_ids},
--      como o do boneco. Fora dele, nada é gravado (nem pelos gatilhos).
--
-- affected tables: presence_state, presence_day, presence_ledger,
--                  presence_box, presence_dedication, avatar_owned,
--                  avatar_box_pool (novas); app_config (linha presence);
--                  gatilhos AFTER em task_completion, mood_log e
--                  learning_idea_collect (só leem a linha e gravam nas
--                  tabelas novas; um erro neles nunca desfaz a ação).
-- new rpcs:        presence_sync(text, text), presence_open_box(date),
--                  presence_buy_folga(), dedication_start(smallint)
--                  — authenticated
-- breaking?        no — tabelas, funções e gatilhos novos. Os gatilhos não
--                  mudam o que complete_task, log_mood, collect_idea,
--                  review_idea e train_idea gravam nem devolvem.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   valores de saúde e de comida nunca chegam aqui: só a conclusão (que já
--     existia) e a data.
--   presence_state.balance é o saldo; o razão é a prova. Os dois mudam juntos,
--     sempre pelas funções daqui.
--   a regra de folgas roda em _presence_settle (ao abrir o app); a chama é
--     calculada na leitura (_presence_run), e a melhor chama fica gravada.
--   task_completion é a fonte da verdade da chama: antes de decidir um dia, o
--     settle confere as conclusões (_presence_reconcile), pra um gatilho que
--     falhou ou o interruptor desligado nunca custarem folga nem Dedicação.
--   desfazer a última conclusão de um dia guarda o dia em
--     presence_day_removed; a conclusão que volta devolve o dia como era.
--   ordem das travas nos gatilhos e em presence_open_box: character, depois
--     presence_state.

begin;

-- Criar os gatilhos trava task_completion, mood_log e learning_idea_collect:
-- melhor falhar rápido e tentar de novo do que enfileirar o app.
set local lock_timeout = '3s';

-- 0. Interruptor -----------------------------------------------------------------

insert into public.app_config (key, value)
select 'presence', jsonb_build_object(
         'enabled', true,
         'open', false,
         'allow_user_ids', case
           when jsonb_typeof(av.value -> 'allow_user_ids') = 'array' then av.value -> 'allow_user_ids'
           else '[]'::jsonb
         end
       )
  from (select (select c.value from public.app_config c where c.key = 'avatar') as value) av
on conflict (key) do nothing;

create or replace function public._presence_allowed(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  -- um valor torto na linha (ex.: "enabled": "sim" digitado à mão) desliga,
  -- nunca vira erro: o case confere os tipos antes de ler
  select p_user is not null and coalesce((
    select case
             when jsonb_typeof(c.value -> 'enabled') = 'boolean'
              and coalesce(jsonb_typeof(c.value -> 'open'), 'boolean') = 'boolean'
             then (c.value -> 'enabled') = 'true'::jsonb
              and (
                (c.value -> 'open') = 'true'::jsonb
                or (jsonb_typeof(c.value -> 'allow_user_ids') = 'array'
                    and (c.value -> 'allow_user_ids') ? p_user::text)
              )
             else false
           end
      from public.app_config c
     where c.key = 'presence'
  ), false);
$$;

-- A caixa só dá peça do boneco a quem tem o boneco: o interruptor do boneco
-- (app_config.avatar, 20261215000001) é outro e pode estar desligado pra quem
-- tem a presença.
create or replace function public._presence_avatar_on(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  -- _avatar_allowed lê 'enabled' e 'open' com ::boolean: um valor torto lá
  -- derrubaria a leitura e a caixa de todo mundo da presença. O case confere
  -- os tipos antes e, na dúvida, a caixa só não dá peça.
  select coalesce((
    select case
             when jsonb_typeof(c.value -> 'enabled') = 'boolean'
              and coalesce(jsonb_typeof(c.value -> 'open'), 'boolean') = 'boolean'
             then public._avatar_allowed(p_user, c.value)
             else false
           end
      from public.app_config c
     where c.key = 'avatar'
  ), false);
$$;

-- 1. Tabelas -----------------------------------------------------------------------

create table if not exists public.presence_state (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  tz              text not null default 'America/Sao_Paulo' check (char_length(tz) between 1 and 64),
  -- a última troca de fuso pelo app (no máximo uma a cada 24 h)
  tz_changed_at   timestamptz,
  balance        integer not null default 0 check (balance >= 0),
  folgas          smallint not null default 2 check (folgas between 0 and 2),
  -- o primeiro dia de presença da conta; folga nunca é gasta antes dele
  started_on      date not null,
  -- o último dia já decidido (folga gasta ou não)
  settled_through date not null,
  best_flame      integer not null default 0 check (best_flame >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.presence_day (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  -- live: registro feito no próprio dia; backfill: preenchido depois (até 7
  -- dias); history: dia com registro de antes de a conta entrar; folga: dia
  -- vazio coberto por uma folga
  kind    text not null check (kind in ('live', 'backfill', 'history', 'folga')),
  at      timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists public.presence_ledger (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  -- o dia de presença a que o lançamento pertence
  day        date not null,
  source     text not null check (source in (
               'open', 'record', 'mood', 'recanto',
               'box', 'folga', 'dedication_stake', 'dedication_payout', 'adjust')),
  amount     integer not null check (amount <> 0 and amount between -1000 and 1000),
  ref        text check (char_length(ref) <= 80),
  created_at timestamptz not null default now()
);

-- O "uma vez por fonte por dia" mora aqui.
create unique index if not exists presence_ledger_once_a_day
  on public.presence_ledger (user_id, day, source)
  where source in ('open', 'record', 'mood', 'recanto');

create index if not exists presence_ledger_user_idx
  on public.presence_ledger (user_id, created_at desc);

create table if not exists public.presence_box (
  user_id    uuid not null references auth.users (id) on delete cascade,
  day        date not null,
  prize      text not null check (prize in ('coins', 'folga', 'item')),
  coins      smallint check (coins between 1 and 100),
  item_part  text,
  item_field text,
  item_value text,
  opened_at  timestamptz not null default now(),
  -- o dia ficou sem registro (a conclusão foi desfeita): o prêmio voltou e
  -- revoked_amount diz quanto dele saiu de fato; refazer devolve isso (a peça
  -- do boneco volta sempre: com a caixa valendo de novo, ela é da pessoa)
  revoked_at     timestamptz,
  revoked_amount smallint not null default 0 check (revoked_amount >= 0),
  primary key (user_id, day),
  check ((prize = 'coins') = (coins is not null)),
  check ((prize = 'item') = (item_value is not null))
);

create table if not exists public.presence_dedication (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  stake       smallint not null check (stake in (10, 20, 30)),
  start_day   date not null,
  status      text not null default 'active' check (status in ('active', 'won', 'lost')),
  -- o dia em que terminou: o 7º dia (won) ou o primeiro dia sem registro (lost)
  ended_on    date,
  created_at  timestamptz not null default now(),
  settled_at  timestamptz
);

create unique index if not exists presence_dedication_one_active
  on public.presence_dedication (user_id) where status = 'active';
create index if not exists presence_dedication_user_idx
  on public.presence_dedication (user_id, created_at desc);

-- O dia que ficou sem registro porque a conclusão foi desfeita: o que ele era
-- e quanto da moeda do registro saiu. A conclusão que volta devolve o dia.
-- Só do servidor.
create table if not exists public.presence_day_removed (
  user_id      uuid not null references auth.users (id) on delete cascade,
  day          date not null,
  kind         text not null check (kind in ('live', 'backfill', 'history')),
  record_taken smallint not null default 0 check (record_taken >= 0),
  removed_at   timestamptz not null default now(),
  primary key (user_id, day)
);

-- O inventário do boneco: as peças ganhas (caixa, marco, evento, parceria).
-- A chave é a do catálogo. Sem cascade de propósito: opção do catálogo nunca
-- é apagada, só aposentada (retired_in), então uma peça ganha nunca some;
-- apagar uma opção que alguém ganhou falha.
-- Contrato pra quem gravar aqui por evento, marco ou parceria: no conflito,
-- promova a fonte (on conflict (user_id, part, field, value) do update set
-- source = excluded.source, ref = excluded.ref where avatar_owned.source =
-- 'caixa'), senão desfazer o dia da caixa apaga a peça que o evento deu.
create table if not exists public.avatar_owned (
  user_id   uuid not null references auth.users (id) on delete cascade,
  part      text not null,
  field     text not null,
  value     text not null,
  source    text not null check (source in ('caixa', 'marco', 'evento', 'parceria')),
  ref       text check (char_length(ref) <= 80),
  earned_at timestamptz not null default now(),
  primary key (user_id, part, field, value),
  foreign key (part, field, value) references public.avatar_catalog_option (part, field, value)
);

-- O que pode cair na caixa (conteúdo do editor do boneco; só do servidor).
create table if not exists public.avatar_box_pool (
  part   text not null,
  field  text not null,
  value  text not null,
  weight smallint not null default 1 check (weight between 1 and 100),
  active boolean not null default true,
  primary key (part, field, value),
  foreign key (part, field, value) references public.avatar_catalog_option (part, field, value) on delete cascade
);

comment on table public.presence_state is
  'Presença: saldo da moeda de presença, folgas (0..2), fuso, dias decididos e melhor chama. Uma linha por conta; só as funções presence_* escrevem.';
comment on table public.presence_day is
  'Presença: os dias da chama (live, backfill, history) e os cobertos por folga.';
comment on table public.presence_ledger is
  'Presença: o razão da moeda de presença. Fontes do dia: uma vez por dia de presença (índice único).';
comment on table public.presence_box is
  'Presença: a caixa do dia, uma por dia, sorteada no servidor.';
comment on table public.presence_dedication is
  'Presença: a missão Dedicação (aposta de presença, 7 dias, paga o dobro).';
comment on table public.presence_day_removed is
  'Presença: dias que ficaram sem registro por desfazer, com o que eram; a conclusão que volta devolve o dia. Só do servidor.';
comment on table public.avatar_owned is
  'Boneco: as peças ganhas pela conta (inventário). Escrita só por função. Evento, marco ou parceria que gravar aqui promove a fonte no conflito (source = excluded.source onde era caixa), senão desfazer a caixa apaga a peça.';
comment on table public.avatar_box_pool is
  'Boneco: as peças que podem cair na caixa do dia, com peso. Só do servidor.';

-- RLS: a pessoa lê o que é dela; escrever é só pelas funções.
alter table public.presence_state enable row level security;
alter table public.presence_day enable row level security;
alter table public.presence_ledger enable row level security;
alter table public.presence_box enable row level security;
alter table public.presence_dedication enable row level security;
alter table public.avatar_owned enable row level security;
alter table public.avatar_box_pool enable row level security;
alter table public.presence_day_removed enable row level security;

drop policy if exists "presence_state_self_read" on public.presence_state;
create policy "presence_state_self_read" on public.presence_state
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "presence_day_self_read" on public.presence_day;
create policy "presence_day_self_read" on public.presence_day
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "presence_ledger_self_read" on public.presence_ledger;
create policy "presence_ledger_self_read" on public.presence_ledger
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "presence_box_self_read" on public.presence_box;
create policy "presence_box_self_read" on public.presence_box
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "presence_dedication_self_read" on public.presence_dedication;
create policy "presence_dedication_self_read" on public.presence_dedication
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "avatar_owned_self_read" on public.avatar_owned;
create policy "avatar_owned_self_read" on public.avatar_owned
  for select to authenticated using (user_id = auth.uid());

revoke all on public.presence_state, public.presence_day, public.presence_ledger,
              public.presence_box, public.presence_dedication, public.avatar_owned,
              public.avatar_box_pool, public.presence_day_removed
  from public, anon, authenticated;
grant select on public.presence_state, public.presence_day, public.presence_ledger,
                public.presence_box, public.presence_dedication, public.avatar_owned
  to authenticated;

-- 2. Ajudantes (só chamados de dentro das funções daqui) ---------------------------

-- O dia no fuso da pessoa: t_mid = o dia do app (vira à meia-noite; a chave
-- da chama, da caixa e da Dedicação), t_p = o dia da moeda (vira às 04h).
create or replace function public._presence_today(p_tz text, out t_mid date, out t_p date)
language sql
stable
set search_path = ''
as $$
  select (now() at time zone p_tz)::date,
         ((now() at time zone p_tz) - interval '4 hours')::date;
$$;

create or replace function public._presence_is_lit(p_user uuid, p_day date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.presence_day d
     where d.user_id = p_user and d.day = p_day and d.kind <> 'folga'
  );
$$;

-- Cria a linha da conta na primeira vez. Os dias com conclusão dos últimos
-- 400 dias entram como history; os de hoje, como live.
create or replace function public._presence_ensure(p_user uuid)
returns public.presence_state
language plpgsql
volatile
set search_path = ''
as $$
declare
  v     public.presence_state;
  v_mid date;
begin
  select * into v from public.presence_state s where s.user_id = p_user;
  if found then
    return v;
  end if;

  select t.t_mid into v_mid from public._presence_today('America/Sao_Paulo') t;

  insert into public.presence_state (user_id, started_on, settled_through)
  values (p_user, v_mid, v_mid - 1)
  on conflict (user_id) do nothing;

  insert into public.presence_day (user_id, day, kind)
  select distinct p_user, tc.completed_local_date,
         case when tc.completed_local_date >= v_mid then 'live' else 'history' end
    from public.task_completion tc
   where tc.character_id = p_user
     and tc.completed_local_date between v_mid - 400 and v_mid
  on conflict (user_id, day) do nothing;

  -- a melhor chama da história: a maior sequência de dias com registro
  update public.presence_state s
     set best_flame = coalesce((
       select max(g.n) from (
         select count(*) as n
           from (
             select pd.day, pd.day - (row_number() over (order by pd.day))::integer as grp
               from public.presence_day pd
              where pd.user_id = p_user and pd.kind <> 'folga'
           ) x
          group by x.grp
       ) g
     ), 0)
   where s.user_id = p_user;

  select * into v from public.presence_state s where s.user_id = p_user;
  return v;
end $$;

-- Um lançamento no razão. Devolve false quando a fonte do dia já pagou.
create or replace function public._presence_credit(
  p_user uuid, p_day date, p_source text, p_amount integer, p_ref text default null
)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.presence_ledger (user_id, day, source, amount, ref)
  values (p_user, p_day, p_source, p_amount, p_ref)
  on conflict do nothing
  returning id into v_id;

  if v_id is null then
    return false;
  end if;

  update public.presence_state
     set balance = balance + p_amount, updated_at = now()
   where user_id = p_user;
  return true;
end $$;

-- Tira presença de volta (o desfazer): no máximo o saldo, que nunca fica
-- abaixo de 0. Vira uma linha 'adjust' negativa no razão, que segue somando
-- o saldo. Devolve quanto saiu de fato.
create or replace function public._presence_debit(p_user uuid, p_day date, p_amount integer, p_ref text)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_bal  integer;
  v_take integer;
begin
  if coalesce(p_amount, 0) <= 0 then
    return 0;
  end if;
  select s.balance into v_bal from public.presence_state s where s.user_id = p_user for update;
  v_take := least(coalesce(v_bal, 0), p_amount);
  if v_take > 0 then
    insert into public.presence_ledger (user_id, day, source, amount, ref)
    values (p_user, p_day, 'adjust', -v_take, p_ref);
    update public.presence_state
       set balance = balance - v_take, updated_at = now()
     where user_id = p_user;
  end if;
  return v_take;
end $$;

-- O dia da caixa ficou sem registro: o prêmio volta (o que der) e a caixa
-- fica marcada, pra não sortear de novo.
create or replace function public._presence_box_revoke(p_user uuid, p_day date)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  b       public.presence_box;
  v_take  integer := 0;
  v_n     integer;
  v_other date;
begin
  select * into b from public.presence_box x
   where x.user_id = p_user and x.day = p_day and x.revoked_at is null
   for update;
  if not found then
    return;
  end if;

  if b.prize = 'coins' then
    v_take := public._presence_debit(p_user, p_day, b.coins, 'undo:box:' || p_day::text);
  elsif b.prize = 'folga' then
    update public.presence_state set folgas = folgas - 1, updated_at = now()
     where user_id = p_user and folgas > 0;
    get diagnostics v_n = row_count;
    v_take := v_n;
  elsif b.prize = 'item' then
    -- a mesma peça pode ter saído em outra caixa (a desta foi tirada e o
    -- sorteio a deu de novo): enquanto outra caixa valer, a peça fica e
    -- passa a ser dela
    select x.day into v_other from public.presence_box x
     where x.user_id = p_user and x.day <> p_day and x.revoked_at is null
       and x.prize = 'item' and x.item_part = b.item_part
       and x.item_field = b.item_field and x.item_value = b.item_value
     order by x.day
     limit 1;
    if v_other is not null then
      update public.avatar_owned o set ref = 'box:' || v_other::text
       where o.user_id = p_user and o.part = b.item_part and o.field = b.item_field
         and o.value = b.item_value and o.source = 'caixa';
    else
      delete from public.avatar_owned o
       where o.user_id = p_user and o.part = b.item_part and o.field = b.item_field
         and o.value = b.item_value and o.source = 'caixa';
      get diagnostics v_n = row_count;
      v_take := least(v_n, 1);
    end if;
  end if;

  update public.presence_box
     set revoked_at = now(), revoked_amount = v_take
   where user_id = p_user and day = p_day;
end $$;

-- O dia voltou a ter registro no próprio dia: devolve o que a caixa tirou.
create or replace function public._presence_box_regrant(p_user uuid, p_day date)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  b public.presence_box;
begin
  select * into b from public.presence_box x
   where x.user_id = p_user and x.day = p_day and x.revoked_at is not null
   for update;
  if not found then
    return;
  end if;

  if b.prize = 'item' then
    -- a caixa volta a valer, então a peça é da pessoa (mesmo que a revogação
    -- não a tenha tirado porque outra caixa a segurava e essa outra já foi
    -- tirada depois)
    insert into public.avatar_owned (user_id, part, field, value, source, ref)
    select p_user, co.part, co.field, co.value, 'caixa', 'box:' || p_day::text
      from public.avatar_catalog_option co
     where co.part = b.item_part and co.field = b.item_field and co.value = b.item_value
    on conflict do nothing;
  elsif b.revoked_amount > 0 then
    if b.prize = 'coins' then
      perform public._presence_credit(p_user, p_day, 'adjust', b.revoked_amount, 'redo:box:' || p_day::text);
    elsif b.prize = 'folga' then
      update public.presence_state set folgas = least(2, folgas + 1), updated_at = now()
       where user_id = p_user;
    end if;
  end if;

  update public.presence_box
     set revoked_at = null, revoked_amount = 0
   where user_id = p_user and day = p_day;
end $$;

-- Acende um dia. Um dia coberto por folga que ganha registro devolve a folga.
create or replace function public._presence_light(p_user uuid, p_day date, p_kind text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_old text;
begin
  select d.kind into v_old from public.presence_day d
   where d.user_id = p_user and d.day = p_day
   for update;

  if not found then
    insert into public.presence_day (user_id, day, kind)
    values (p_user, p_day, p_kind)
    on conflict (user_id, day) do nothing;
    return;
  end if;

  if v_old = 'folga' then
    update public.presence_day set kind = p_kind, at = now()
     where user_id = p_user and day = p_day;
    update public.presence_state set folgas = least(2, folgas + 1), updated_at = now()
     where user_id = p_user;
  end if;
end $$;

-- Uma conclusão voltou num dia que o desfazer tinha esvaziado: o dia volta
-- como era (live, backfill ou history), com a caixa e a moeda do registro.
create or replace function public._presence_restore(p_user uuid, p_day date)
returns boolean
language plpgsql
volatile
set search_path = ''
as $$
declare
  t public.presence_day_removed;
begin
  delete from public.presence_day_removed r
   where r.user_id = p_user and r.day = p_day
  returning * into t;
  if t.user_id is null then
    return false;
  end if;

  perform public._presence_light(p_user, p_day, t.kind);
  perform public._presence_box_regrant(p_user, p_day);
  if t.record_taken > 0 then
    perform public._presence_credit(p_user, p_day, 'adjust', t.record_taken, 'redo:day:' || p_day::text);
  end if;
  return true;
end $$;

-- A chama confere a fonte da verdade antes de decidir os dias: um dia com
-- conclusão e sem marcação (um gatilho que falhou, o interruptor desligado,
-- uma data à frente do relógio do servidor) ganha a marcação que teria.
-- live = alguma conclusão entrou até o fim do próprio dia; backfill = entrou
-- até 7 dias depois. Não paga moeda: só acerta a chama.
create or replace function public._presence_reconcile(p_user uuid, p_from date, p_to date, p_tz text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  r record;
begin
  if p_from > p_to then
    return;
  end if;
  for r in
    select tc.completed_local_date as day,
           bool_or(tc.created_at is not null
                   and (tc.created_at at time zone p_tz)::date <= tc.completed_local_date) as on_time,
           bool_or(tc.created_at is not null
                   and (tc.created_at at time zone p_tz)::date <= tc.completed_local_date + 7) as in_week
      from public.task_completion tc
     where tc.character_id = p_user
       and tc.completed_local_date between p_from and p_to
       and not exists (
         select 1 from public.presence_day pd
          where pd.user_id = p_user and pd.day = tc.completed_local_date and pd.kind <> 'folga'
       )
     group by tc.completed_local_date
  loop
    if public._presence_restore(p_user, r.day) then
      continue;
    end if;
    if r.on_time then
      perform public._presence_light(p_user, r.day, 'live');
    elsif r.in_week then
      perform public._presence_light(p_user, r.day, 'backfill');
    end if;
  end loop;
end $$;

-- A Dedicação ativa (p_today = o dia do app): encerra no primeiro dia já
-- passado sem registro no próprio dia; paga o dobro quando o 7º dia termina
-- com os 7 dias com registro (pagar só depois deixa desfazer valer).
create or replace function public._presence_settle_dedication(p_user uuid, p_today date)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_d    public.presence_dedication;
  v_n    integer;
  v_miss date;
begin
  select * into v_d from public.presence_dedication d
   where d.user_id = p_user and d.status = 'active'
   for update;
  if not found then
    return;
  end if;

  select count(*) into v_n from public.presence_day d
   where d.user_id = p_user and d.kind = 'live'
     and d.day between v_d.start_day and v_d.start_day + 6;

  if v_n >= 7 and p_today > v_d.start_day + 6 then
    update public.presence_dedication
       set status = 'won', ended_on = v_d.start_day + 6, settled_at = now()
     where id = v_d.id;
    perform public._presence_credit(p_user, p_today, 'dedication_payout', v_d.stake * 2, v_d.id::text);
    return;
  end if;

  select min(g.d::date) into v_miss
    from generate_series(v_d.start_day::timestamp, least(v_d.start_day + 6, p_today - 1)::timestamp, interval '1 day') g(d)
   where not exists (
     select 1 from public.presence_day d
      where d.user_id = p_user and d.day = g.d::date and d.kind = 'live'
   );

  if v_miss is not null then
    update public.presence_dedication
       set status = 'lost', ended_on = v_miss, settled_at = now()
     where id = v_d.id;
  end if;
end $$;

-- Decide os dias do app que já passaram: dia vazio com a chama acesa gasta
-- uma folga, enquanto houver. Olha no máximo 60 dias pra trás.
create or replace function public._presence_settle(p_user uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v       public.presence_state;
  v_mid   date;
  v_from  date;
  v_alive boolean;
  v_left  smallint;
  d       date;
begin
  select * into v from public.presence_state s where s.user_id = p_user for update;
  if not found then
    return;
  end if;
  select t.t_mid into v_mid from public._presence_today(v.tz) t;

  -- antes de decidir qualquer dia, a marcação bate com as conclusões
  perform public._presence_reconcile(p_user, greatest(v.started_on, v_mid - 60), v_mid, v.tz);

  if v.settled_through < v_mid - 1 then
    v_from := greatest(v.settled_through + 1, v.started_on, v_mid - 60);
    v_alive := exists (
      select 1 from public.presence_day pd where pd.user_id = p_user and pd.day = v_from - 1
    );
    v_left := v.folgas;
    d := v_from;
    while d <= v_mid - 1 loop
      if exists (select 1 from public.presence_day pd where pd.user_id = p_user and pd.day = d) then
        v_alive := true;
      elsif v_alive and v_left > 0 then
        insert into public.presence_day (user_id, day, kind) values (p_user, d, 'folga')
        on conflict (user_id, day) do nothing;
        v_left := v_left - 1;
      else
        v_alive := false;
      end if;
      d := d + 1;
    end loop;

    update public.presence_state
       set folgas = v_left, settled_through = v_mid - 1, updated_at = now()
     where user_id = p_user;
  end if;

  perform public._presence_settle_dedication(p_user, v_mid);
end $$;

-- Uma corrida da chama, de p_from pra trás: conta os dias com registro
-- (folga segura mas não conta), pula um dia de hoje ainda vazio e atravessa
-- um buraco quando a pessoa voltou com 3 dias com registro, um depois do
-- outro, até 7 dias depois de a chama apagar. Para no primeiro buraco que não
-- dá pra atravessar e devolve onde ele está.
create or replace function public._presence_run(p_user uuid, p_from date, p_today date)
returns table (flame integer, run_start date, gap_first date, gap_last date)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_first date;
  d       date := p_from;
  v_kind  text;
  g1      date;
  g2      date;
  v_guard integer := 0;
begin
  flame := 0;
  run_start := null;
  gap_first := null;
  gap_last := null;

  select min(pd.day) into v_first from public.presence_day pd where pd.user_id = p_user;
  if v_first is null then
    return next;
    return;
  end if;

  loop
    v_guard := v_guard + 1;
    exit when v_guard > 4000 or d < v_first;

    select pd.kind into v_kind from public.presence_day pd where pd.user_id = p_user and pd.day = d;
    if found then
      if v_kind <> 'folga' then
        flame := flame + 1;
        run_start := d;
      end if;
      d := d - 1;
      continue;
    end if;

    -- hoje ainda vazio: não apaga nada
    if d >= p_today then
      d := d - 1;
      continue;
    end if;

    -- um buraco: [g1, g2]
    g2 := d;
    while d >= v_first
          and not exists (select 1 from public.presence_day pd where pd.user_id = p_user and pd.day = d) loop
      d := d - 1;
    end loop;
    g1 := d + 1;
    exit when d < v_first;

    if g2 + 3 <= g1 + 7
       and public._presence_is_lit(p_user, g2 + 1)
       and public._presence_is_lit(p_user, g2 + 2)
       and public._presence_is_lit(p_user, g2 + 3) then
      continue;
    end if;

    gap_first := g1;
    gap_last := g2;
    exit;
  end loop;

  return next;
end $$;

-- As chances da caixa pra esta conta agora: o que o sorteio usa e o app mostra.
create or replace function public._presence_box_odds(p_user uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_agg(o.item order by o.ord)
    from (
      select 1 as ord, jsonb_build_object('kind', 'coins', 'amount', 2, 'weight', 55) as item
      union all
      select 2, jsonb_build_object('kind', 'coins', 'amount', 4, 'weight', 20)
      union all
      select 3, jsonb_build_object('kind', 'folga', 'amount', 1, 'weight', 15)
       where coalesce((select s.folgas from public.presence_state s where s.user_id = p_user), 2) < 2
      union all
      select 4, jsonb_build_object('kind', 'item', 'amount', 1, 'weight', 10)
       where public._presence_avatar_on(p_user)
         and exists (
         select 1 from public.avatar_box_pool bp
           join public.avatar_catalog_option co
             on co.part = bp.part and co.field = bp.field and co.value = bp.value
          where bp.active and co.retired_in is null
            and not exists (
              select 1 from public.avatar_owned ow
               where ow.user_id = p_user and ow.part = bp.part and ow.field = bp.field and ow.value = bp.value
            )
       )
    ) o;
$$;

-- O retrato que o app lê.
create or replace function public._presence_status(p_user uuid)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v          public.presence_state;
  v_mid      date;
  v_p        date;
  r          record;
  r_old      record;
  v_relight  jsonb := null;
  v_k        integer := 0;
  v_ded      jsonb := null;
  v_boxes    jsonb;
  v_best_m   integer;
  v_month    integer;
  v_total    integer;
  v_live     boolean;
begin
  select * into v from public.presence_state s where s.user_id = p_user;
  select t.t_mid, t.t_p into v_mid, v_p from public._presence_today(v.tz) t;
  v_live := exists (
    select 1 from public.presence_day pd
     where pd.user_id = p_user and pd.kind = 'live' and pd.day = v_mid
  );

  select * into r from public._presence_run(p_user, v_mid, v_mid);

  -- Chama apagada e ainda dá pra reacender: o buraco mais novo tem até 5
  -- dias e a pessoa ainda pode juntar os 3 dias até o 7º dia depois dele.
  if r.gap_last is not null and r.gap_last + 3 <= r.gap_first + 7 then
    while v_k < 3 and public._presence_is_lit(p_user, r.gap_last + 1 + v_k) loop
      v_k := v_k + 1;
    end loop;
    if v_k < 3 and r.gap_last + 1 + v_k >= v_mid then
      select * into r_old from public._presence_run(p_user, r.gap_first - 1, v_mid);
      if r_old.flame > 0 then
        v_relight := jsonb_build_object(
          'flame', r_old.flame,
          'need', 3 - v_k,
          'by', r.gap_last + 3
        );
      end if;
    end if;
  end if;

  if r.flame > v.best_flame then
    update public.presence_state set best_flame = r.flame, updated_at = now() where user_id = p_user;
    v.best_flame := r.flame;
  end if;

  select count(*) filter (where date_trunc('month', pd.day) = date_trunc('month', v_mid::timestamp)),
         count(*)
    into v_month, v_total
    from public.presence_day pd
   where pd.user_id = p_user and pd.kind <> 'folga';

  select coalesce(max(m.n), 0) into v_best_m
    from (
      select count(*) as n from public.presence_day pd
       where pd.user_id = p_user and pd.kind <> 'folga'
       group by date_trunc('month', pd.day)
    ) m;

  select coalesce(jsonb_agg(jsonb_build_object(
           'day', b.day, 'prize', b.prize, 'coins', b.coins,
           'part', b.item_part, 'field', b.item_field, 'value', b.item_value,
           'opened_at', b.opened_at, 'revoked', b.revoked_at is not null) order by b.day), '[]'::jsonb)
    into v_boxes
    from public.presence_box b
   where b.user_id = p_user and b.day between v_mid - 1 and v_mid;

  select jsonb_build_object(
           'id', d.id, 'stake', d.stake, 'payout', d.stake * 2,
           'start_day', d.start_day, 'status', d.status, 'ended_on', d.ended_on,
           'days_live', (
             select count(*) from public.presence_day pd
              where pd.user_id = p_user and pd.kind = 'live'
                and pd.day between d.start_day and d.start_day + 6
           ),
           'live_days', (
             select coalesce(jsonb_agg(pd.day order by pd.day), '[]'::jsonb) from public.presence_day pd
              where pd.user_id = p_user and pd.kind = 'live'
                and pd.day between d.start_day and d.start_day + 6
           )
         )
    into v_ded
    from public.presence_dedication d
   where d.user_id = p_user
     and (d.status = 'active' or d.settled_at > now() - interval '7 days')
   order by (d.status = 'active') desc, d.created_at desc
   limit 1;

  return jsonb_build_object(
    'enabled', true,
    'today', v_mid,
    'today_calendar', v_mid,
    'coin_day', v_p,
    'tz', v.tz,
    'balance', v.balance,
    'folgas', v.folgas,
    'folgas_max', 2,
    'flame', r.flame,
    'flame_start', r.run_start,
    'today_lit', public._presence_is_lit(p_user, v_mid),
    'today_live', v_live,
    'best_flame', v.best_flame,
    'month_days', v_month,
    'best_month_days', v_best_m,
    'total_days', v_total,
    'relight', v_relight,
    'folga_days', (
      select coalesce(jsonb_agg(pd.day order by pd.day), '[]'::jsonb) from public.presence_day pd
       where pd.user_id = p_user and pd.kind = 'folga' and pd.day >= v_mid - 7
    ),
    'earned_today', (
      select coalesce(jsonb_agg(l.source order by l.id), '[]'::jsonb) from public.presence_ledger l
       where l.user_id = p_user and l.day = v_p and l.source in ('open', 'record', 'mood', 'recanto')
         -- o registro desfeito (o dia guardado em presence_day_removed) não conta
         and not (l.source = 'record' and exists (
           select 1 from public.presence_day_removed dr
            where dr.user_id = p_user and l.ref = 'day:' || dr.day::text
         ))
    ),
    'boxes', v_boxes,
    'odds', public._presence_box_odds(p_user),
    'price_folga', 15,
    'stakes', jsonb_build_array(10, 20, 30),
    -- uma aposta feita agora conta a partir deste dia
    'dedication_starts', case when v_live then v_mid else v_mid + 1 end,
    'dedication', v_ded
  );
end $$;

revoke execute on function
  public._presence_allowed(uuid),
  public._presence_avatar_on(uuid),
  public._presence_today(text),
  public._presence_is_lit(uuid, date),
  public._presence_ensure(uuid),
  public._presence_credit(uuid, date, text, integer, text),
  public._presence_debit(uuid, date, integer, text),
  public._presence_restore(uuid, date),
  public._presence_reconcile(uuid, date, date, text),
  public._presence_box_revoke(uuid, date),
  public._presence_box_regrant(uuid, date),
  public._presence_light(uuid, date, text),
  public._presence_settle_dedication(uuid, date),
  public._presence_settle(uuid),
  public._presence_run(uuid, date, date),
  public._presence_box_odds(uuid),
  public._presence_status(uuid)
  from public, anon, authenticated;

-- 3. RPCs do app -------------------------------------------------------------------

-- Abre o app / o Recanto: grava o fuso, paga a fonte do dia (open, recanto),
-- decide as folgas e devolve o retrato. Repetir não paga de novo.
create or replace function public.presence_sync(p_tz text default null, p_source text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     public.presence_state;
  v_p   date;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public._presence_allowed(v_uid) then
    return jsonb_build_object('enabled', false);
  end if;
  if p_source is not null and p_source not in ('open', 'recanto') then
    raise exception 'presence_source' using hint = 'presence';
  end if;

  v := public._presence_ensure(v_uid);

  -- o fuso do aparelho: um fuso de verdade, trocado no máximo uma vez a
  -- cada 24 h (viagem vale; ir e voltar pra adiantar o dia, não)
  if p_tz is not null and p_tz is distinct from v.tz and char_length(p_tz) <= 64
     and (v.tz_changed_at is null or v.tz_changed_at < now() - interval '24 hours')
     and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then
    update public.presence_state set tz = p_tz, tz_changed_at = now(), updated_at = now()
     where user_id = v_uid;
    v.tz := p_tz;
  end if;

  select t.t_p into v_p from public._presence_today(v.tz) t;

  if p_source is not null then
    perform public._presence_credit(v_uid, v_p, p_source, 1, null);
  end if;

  perform public._presence_settle(v_uid);
  return public._presence_status(v_uid);
end $$;

-- A caixa do dia: só hoje (o dia do app), só com registro feito hoje, uma
-- por dia. O servidor sorteia com as chances de _presence_box_odds. Fechar o
-- dia (o selo) é conferido no app.
create or replace function public.presence_open_box(p_day date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v       public.presence_state;
  v_mid   date;
  v_odds  jsonb;
  v_total integer;
  v_roll  numeric;
  v_acc   integer := 0;
  v_pick  jsonb;
  e       jsonb;
  v_part  text;
  v_field text;
  v_value text;
  v_coins integer;
  v_n     integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public._presence_allowed(v_uid) then
    raise exception 'presence_off' using hint = 'presence';
  end if;

  -- a mesma ordem de travas dos gatilhos (character, depois presence_state):
  -- assim o sorteio enxerga a peça que um refazer acabou de devolver
  perform 1 from public.character c where c.id = v_uid for update;
  perform public._presence_ensure(v_uid);
  select * into v from public.presence_state s where s.user_id = v_uid for update;
  select t.t_mid into v_mid from public._presence_today(v.tz) t;

  if p_day is null or p_day <> v_mid then
    raise exception 'box_day' using hint = 'presence';
  end if;
  if exists (select 1 from public.presence_box b where b.user_id = v_uid and b.day = p_day) then
    raise exception 'box_opened' using hint = 'presence';
  end if;
  if not exists (
    select 1 from public.presence_day pd where pd.user_id = v_uid and pd.day = p_day and pd.kind = 'live'
  ) then
    raise exception 'box_locked' using hint = 'presence';
  end if;

  v_odds := public._presence_box_odds(v_uid);
  select sum((x ->> 'weight')::integer) into v_total from jsonb_array_elements(v_odds) x;
  v_roll := random() * v_total;
  for e in select x from jsonb_array_elements(v_odds) x loop
    v_acc := v_acc + (e ->> 'weight')::integer;
    if v_roll < v_acc then
      v_pick := e;
      exit;
    end if;
  end loop;
  v_pick := coalesce(v_pick, v_odds -> 0);

  if v_pick ->> 'kind' = 'folga' then
    update public.presence_state set folgas = least(2, folgas + 1), updated_at = now() where user_id = v_uid;
    insert into public.presence_box (user_id, day, prize) values (v_uid, p_day, 'folga');
  elsif v_pick ->> 'kind' = 'item' then
    select bp.part, bp.field, bp.value into v_part, v_field, v_value
      from public.avatar_box_pool bp
      join public.avatar_catalog_option co
        on co.part = bp.part and co.field = bp.field and co.value = bp.value
     where bp.active and co.retired_in is null
       and public._presence_avatar_on(v_uid)
       and not exists (
         select 1 from public.avatar_owned ow
          where ow.user_id = v_uid and ow.part = bp.part and ow.field = bp.field and ow.value = bp.value
       )
     order by -ln(greatest(random(), 1e-12)) / bp.weight
     limit 1;

    if v_value is not null then
      insert into public.avatar_owned (user_id, part, field, value, source, ref)
      values (v_uid, v_part, v_field, v_value, 'caixa', 'box:' || p_day::text)
      on conflict do nothing;
      get diagnostics v_n = row_count;
      if v_n = 0 then
        v_part := null; v_field := null; v_value := null;
      end if;
    end if;
  end if;

  if v_pick ->> 'kind' = 'item' and v_value is not null then
    insert into public.presence_box (user_id, day, prize, item_part, item_field, item_value)
    values (v_uid, p_day, 'item', v_part, v_field, v_value);
  elsif v_pick ->> 'kind' = 'folga' then
    null;
  else
    -- moedas (ou a peça que não achou mais o que dar: vira 5)
    if v_pick ->> 'kind' = 'item' then
      v_pick := jsonb_build_object('kind', 'coins', 'amount', 5, 'weight', 0);
    end if;
    v_coins := (v_pick ->> 'amount')::integer;
    insert into public.presence_box (user_id, day, prize, coins) values (v_uid, p_day, 'coins', v_coins);
    perform public._presence_credit(v_uid, p_day, 'box', v_coins, 'box:' || p_day::text);
  end if;

  return jsonb_build_object(
    'prize', jsonb_build_object(
      'kind', v_pick ->> 'kind',
      'coins', v_coins,
      'part', v_part, 'field', v_field, 'value', v_value
    ),
    'odds', v_odds,
    'status', public._presence_status(v_uid)
  );
end $$;

-- Uma folga por 15 de presença, até ter 2.
create or replace function public.presence_buy_folga()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     public.presence_state;
  v_p   date;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public._presence_allowed(v_uid) then
    raise exception 'presence_off' using hint = 'presence';
  end if;

  perform public._presence_ensure(v_uid);
  select * into v from public.presence_state s where s.user_id = v_uid for update;
  if v.folgas >= 2 then
    raise exception 'folga_full' using hint = 'presence';
  end if;
  if v.balance < 15 then
    raise exception 'presence_low' using hint = 'presence';
  end if;

  select t.t_p into v_p from public._presence_today(v.tz) t;
  perform public._presence_credit(v_uid, v_p, 'folga', -15, 'buy');
  update public.presence_state set folgas = folgas + 1, updated_at = now() where user_id = v_uid;

  return public._presence_status(v_uid);
end $$;

-- A Dedicação: aposta de presença. Começa hoje se hoje já tem registro no
-- próprio dia; senão, amanhã (apostar à noite sem registro não perde).
create or replace function public.dedication_start(p_stake smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     public.presence_state;
  v_mid date;
  v_p   date;
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if not public._presence_allowed(v_uid) then
    raise exception 'presence_off' using hint = 'presence';
  end if;
  if p_stake is null or p_stake not in (10, 20, 30) then
    raise exception 'dedication_stake' using hint = 'presence';
  end if;

  perform public._presence_ensure(v_uid);
  perform public._presence_settle(v_uid);
  select * into v from public.presence_state s where s.user_id = v_uid for update;

  if exists (select 1 from public.presence_dedication d where d.user_id = v_uid and d.status = 'active') then
    raise exception 'dedication_active' using hint = 'presence';
  end if;
  if v.balance < p_stake then
    raise exception 'presence_low' using hint = 'presence';
  end if;

  select t.t_mid, t.t_p into v_mid, v_p from public._presence_today(v.tz) t;
  insert into public.presence_dedication (user_id, stake, start_day)
  values (
    v_uid, p_stake,
    case when exists (
      select 1 from public.presence_day pd
       where pd.user_id = v_uid and pd.day = v_mid and pd.kind = 'live'
    ) then v_mid else v_mid + 1 end
  )
  returning id into v_id;
  perform public._presence_credit(v_uid, v_p, 'dedication_stake', -p_stake, v_id::text);

  return public._presence_status(v_uid);
end $$;

revoke execute on function public.presence_sync(text, text) from public, anon;
revoke execute on function public.presence_open_box(date) from public, anon;
revoke execute on function public.presence_buy_folga() from public, anon;
revoke execute on function public.dedication_start(smallint) from public, anon;
grant execute on function public.presence_sync(text, text) to authenticated;
grant execute on function public.presence_open_box(date) to authenticated;
grant execute on function public.presence_buy_folga() to authenticated;
grant execute on function public.dedication_start(smallint) to authenticated;

-- 4. Gatilhos (derivam a presença das ações que já existem) ------------------------
-- Um erro aqui vira aviso no log e nunca desfaz a conclusão, o humor ou a ideia.

create or replace function public._presence_on_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := new.character_id;
  v     public.presence_state;
  v_mid date;
  v_p   date;
  d     date := new.completed_local_date;
begin
  begin
    if not public._presence_allowed(v_uid) then
      return null;
    end if;
    -- ordem das travas: character, depois presence_state
    perform 1 from public.character c where c.id = v_uid for update;
    v := public._presence_ensure(v_uid);
    select t.t_mid, t.t_p into v_mid, v_p from public._presence_today(v.tz) t;

    -- um dia que o desfazer tinha esvaziado volta como era
    perform public._presence_restore(v_uid, d);

    -- a chave é o dia da conclusão (o dia do app); a moeda vai pro dia da
    -- moeda, com o dia da conclusão no ref pra desfazer achar
    if d = v_mid then
      perform public._presence_light(v_uid, d, 'live');
      perform public._presence_credit(v_uid, v_p, 'record', 1, 'day:' || d::text);
      perform public._presence_box_regrant(v_uid, d);
    elsif d < v_mid and d >= v_mid - 7 then
      perform public._presence_light(v_uid, d, 'backfill');
    end if;
  exception when others then
    raise warning 'presence (completion): %', sqlerrm;
  end;
  return null;
end $$;

create or replace function public._presence_on_completion_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := old.character_id;
  v        public.presence_state;
  d        date := old.completed_local_date;
  v_kind   text;
  v_mid    date;
  v_taken  integer := 0;
  v_folgas smallint;
  r        record;
begin
  begin
    if not public._presence_allowed(v_uid) then
      return null;
    end if;
    -- ainda sobra conclusão no dia: nada muda (antes de travar qualquer coisa)
    if exists (
      select 1 from public.task_completion tc
       where tc.character_id = v_uid and tc.completed_local_date = d
    ) then
      return null;
    end if;
    -- ordem das travas: character, depois presence_state
    perform 1 from public.character c where c.id = v_uid for update;
    select * into v from public.presence_state s where s.user_id = v_uid for update;
    if not found then
      return null;
    end if;

    select pd.kind into v_kind from public.presence_day pd where pd.user_id = v_uid and pd.day = d;
    if v_kind is null or v_kind = 'folga' then
      return null;
    end if;
    select t.t_mid into v_mid from public._presence_today(v.tz) t;

    -- o dia ficou sem registro: o que ele pagou volta (cada moeda de registro
    -- dele e o prêmio da caixa), e o dia fica guardado pra voltar como era
    for r in
      select l.day, l.amount from public.presence_ledger l
       where l.user_id = v_uid and l.source = 'record' and l.ref = 'day:' || d::text
    loop
      v_taken := v_taken + public._presence_debit(v_uid, r.day, r.amount, 'undo:day:' || d::text);
    end loop;
    perform public._presence_box_revoke(v_uid, d);

    delete from public.presence_day where user_id = v_uid and day = d;
    insert into public.presence_day_removed (user_id, day, kind, record_taken)
    values (v_uid, d, v_kind, least(v_taken, 32767))
    on conflict (user_id, day) do update
      set kind = excluded.kind, record_taken = excluded.record_taken, removed_at = now();

    -- um dia já decidido que ficou vazio: a folga cobre só se ele faz parte
    -- da chama de agora (o dia antes aceso ou coberto, e nenhum buraco dele
    -- até ontem), a mesma regra do _presence_settle
    select s.folgas into v_folgas from public.presence_state s where s.user_id = v_uid;
    if d <= v.settled_through and d >= v.started_on and v_folgas > 0
       and exists (select 1 from public.presence_day pd where pd.user_id = v_uid and pd.day = d - 1)
       and not exists (
         select 1
           from generate_series((d + 1)::timestamp, (v_mid - 1)::timestamp, interval '1 day') g(x)
          where not exists (
            select 1 from public.presence_day pd where pd.user_id = v_uid and pd.day = g.x::date
          )
       ) then
      insert into public.presence_day (user_id, day, kind) values (v_uid, d, 'folga');
      update public.presence_state set folgas = folgas - 1, updated_at = now() where user_id = v_uid;
    end if;
  exception when others then
    raise warning 'presence (completion delete): %', sqlerrm;
  end;
  return null;
end $$;

create or replace function public._presence_on_mood()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := new.character_id;
  v     public.presence_state;
  v_mid date;
  v_p   date;
begin
  begin
    if not public._presence_allowed(v_uid) then
      return null;
    end if;
    -- ordem das travas: character, depois presence_state
    perform 1 from public.character c where c.id = v_uid for update;
    v := public._presence_ensure(v_uid);
    select t.t_mid, t.t_p into v_mid, v_p from public._presence_today(v.tz) t;
    if new.logged_for = v_mid or new.logged_for = v_p then
      perform public._presence_credit(v_uid, v_p, 'mood', 1, null);
    end if;
  exception when others then
    raise warning 'presence (mood): %', sqlerrm;
  end;
  return null;
end $$;

-- Ler (absorver), revisar ou treinar uma ideia: o Recanto do dia.
create or replace function public._presence_on_idea()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := new.character_id;
  v     public.presence_state;
  v_p   date;
begin
  begin
    if tg_op = 'UPDATE'
       and new.reviewed_at is not distinct from old.reviewed_at
       and new.trained_on is not distinct from old.trained_on then
      return null;
    end if;
    if not public._presence_allowed(v_uid) then
      return null;
    end if;
    -- ordem das travas: character, depois presence_state
    perform 1 from public.character c where c.id = v_uid for update;
    v := public._presence_ensure(v_uid);
    select t.t_p into v_p from public._presence_today(v.tz) t;
    perform public._presence_credit(v_uid, v_p, 'recanto', 1, null);
  exception when others then
    raise warning 'presence (idea): %', sqlerrm;
  end;
  return null;
end $$;

revoke execute on function
  public._presence_on_completion(),
  public._presence_on_completion_delete(),
  public._presence_on_mood(),
  public._presence_on_idea()
  from public, anon, authenticated;

drop trigger if exists presence_on_completion on public.task_completion;
create trigger presence_on_completion
  after insert on public.task_completion
  for each row execute function public._presence_on_completion();

drop trigger if exists presence_on_completion_delete on public.task_completion;
create trigger presence_on_completion_delete
  after delete on public.task_completion
  for each row execute function public._presence_on_completion_delete();

drop trigger if exists presence_on_mood on public.mood_log;
create trigger presence_on_mood
  after insert or update on public.mood_log
  for each row execute function public._presence_on_mood();

drop trigger if exists presence_on_idea on public.learning_idea_collect;
create trigger presence_on_idea
  after insert or update on public.learning_idea_collect
  for each row execute function public._presence_on_idea();

notify pgrst, 'reload schema';

commit;
