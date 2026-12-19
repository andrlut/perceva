-- Checagens manuais de marcar e desfazer prática pelo conector
-- (mcp_complete_task / mcp_undo_completion, migrations 20261218000005 e
-- 20261218000007, a guarda do saldo já gasto).
-- NÃO é migration e NÃO é pgTAP.
--
-- Rodar contra o banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/mcp_complete_task.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta. "Hoje" é a data do
-- calendário em America/Sao_Paulo, a mesma que a função usa.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000c001', 'mcp-complete-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000c002', 'mcp-complete-b@example.invalid', 'authenticated', 'authenticated');

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

create or replace function pg_temp.today() returns date
language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Práticas da conta A: uma normal (Sono 2★, moedas 0,5×), uma só-moedas
-- (3★, 2×), uma medida e uma criada agora. A conta B tem uma prática.
insert into public.task (id, character_id, title, task_type, recurrence, created_at, coin_multiplier, coin_stars)
values
  ('00000000-0000-4000-8000-0000000c0a01', '00000000-0000-4000-8000-00000000c001', 'Dormir cedo', 'daily', '{"type":"daily"}', now() - interval '10 days', 0.5, null),
  ('00000000-0000-4000-8000-0000000c0a02', '00000000-0000-4000-8000-00000000c001', 'Sem açúcar', 'daily', '{"type":"daily"}', now() - interval '10 days', 2, 3),
  ('00000000-0000-4000-8000-0000000c0a04', '00000000-0000-4000-8000-00000000c001', 'Nova', 'daily', '{"type":"daily"}', now(), 1, null),
  ('00000000-0000-4000-8000-0000000c0b01', '00000000-0000-4000-8000-00000000c002', 'Da B', 'daily', '{"type":"daily"}', now() - interval '10 days', 1, null);
insert into public.task (id, character_id, title, task_type, recurrence, created_at, measure_target, measure_unit, measure_step)
values
  ('00000000-0000-4000-8000-0000000c0a03', '00000000-0000-4000-8000-00000000c001', 'Água', 'daily', '{"type":"daily"}', now() - interval '10 days', 2, 'L', 0.25);
insert into public.task_sub (task_id, sub_id, stars) values
  ('00000000-0000-4000-8000-0000000c0a01', 'sleep', 2),
  ('00000000-0000-4000-8000-0000000c0a03', 'nutrition', 1),
  ('00000000-0000-4000-8000-0000000c0a04', 'learn', 1),
  ('00000000-0000-4000-8000-0000000c0b01', 'sleep', 1);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000c001","role":"authenticated"}', true);

create temp table bal0 as
  select coins, total_xp from public.character where id = '00000000-0000-4000-8000-00000000c001';
create temp table r (k text primary key, v json);

-- ─── marcar ─────────────────────────────────────────────────────────────────
insert into r values ('hoje', public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a01', pg_temp.today()));
select pg_temp.check_('marca hoje',
  (select v ->> 'status' = 'done' from r where k = 'hoje'));
select pg_temp.check_('paga o padrão da prática: 20 XP, 10 moedas (0,5×)',
  (select (v ->> 'xp_granted')::int = 20 and (v ->> 'coins_granted')::int = 10 from r where k = 'hoje'));
select pg_temp.check_('grava source = mcp',
  (select source = 'mcp' from public.task_completion where id = (select (v ->> 'completion_id')::uuid from r where k = 'hoje')));
select pg_temp.check_('soma no saldo',
  (select c.coins - b.coins = 10 and c.total_xp - b.total_xp = 20
     from public.character c, bal0 b where c.id = '00000000-0000-4000-8000-00000000c001'));
select pg_temp.check_('o mesmo dia de novo não grava',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a01', pg_temp.today()) ->> 'status' = 'already_done');
select pg_temp.check_('continua uma conclusão só',
  (select count(*) = 1 from public.task_completion
    where task_id = '00000000-0000-4000-8000-0000000c0a01' and completed_local_date = pg_temp.today()));

insert into r values ('ontem', public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a02', pg_temp.today() - 1));
select pg_temp.check_('só-moedas: 0 XP, 60 moedas (3★ × 2)',
  (select v ->> 'status' = 'done' and (v ->> 'xp_granted')::int = 0 and (v ->> 'coins_granted')::int = 60
     from r where k = 'ontem'));
select pg_temp.check_('dia passado grava ao meio-dia local',
  (select (completed_at at time zone 'America/Sao_Paulo')::time = time '12:00'
     from public.task_completion where id = (select (v ->> 'completion_id')::uuid from r where k = 'ontem')));

select pg_temp.check_('anteontem ainda entra na janela',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a01', pg_temp.today() - 2) ->> 'status' = 'done');
select pg_temp.check_('3 dias atrás fica fora da janela',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a01', pg_temp.today() - 3) ->> 'status' = 'outside_window');
select pg_temp.check_('amanhã é recusado',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a01', pg_temp.today() + 1) ->> 'status' = 'future_day');

insert into public.task_skip (task_id, character_id, skipped_for) values
  ('00000000-0000-4000-8000-0000000c0a01', '00000000-0000-4000-8000-00000000c001', pg_temp.today() - 1);
select pg_temp.check_('dia pulado não é marcado',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a01', pg_temp.today() - 1) ->> 'status' = 'skipped');

select pg_temp.check_('prática medida não conclui por aqui',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a03', pg_temp.today()) ->> 'status' = 'measured');
select pg_temp.check_('antes de a prática existir é recusado',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a04', pg_temp.today() - 1) ->> 'status' = 'before_created');

do $$
begin
  perform public.mcp_complete_task('00000000-0000-4000-8000-0000000c0b01', pg_temp.today());
  raise exception 'FALHOU  marcou a prática de outra conta';
exception when others then
  if sqlerrm like 'FALHOU%' then raise; end if;
  raise notice 'ok  prática de outra conta falha alto';
end $$;
select pg_temp.check_('nada foi gravado na conta B',
  (select count(*) = 0 from public.task_completion where character_id = '00000000-0000-4000-8000-00000000c002'));

-- ─── desfazer ───────────────────────────────────────────────────────────────
select pg_temp.check_('desfaz a marcada pelo chat',
  public.mcp_undo_completion((select (v ->> 'completion_id')::uuid from r where k = 'hoje')) ->> 'status' = 'undone');
select pg_temp.check_('estorna XP e moedas',
  (select c.coins - b.coins = 60 + 10 and c.total_xp - b.total_xp = 20
     from public.character c, bal0 b where c.id = '00000000-0000-4000-8000-00000000c001'));
select pg_temp.check_('desfazer de novo não acha nada',
  public.mcp_undo_completion((select (v ->> 'completion_id')::uuid from r where k = 'hoje')) ->> 'status' = 'not_found');

-- Moedas já gastas (20261218000007): uma conclusão do chat cujas moedas o
-- saldo já não cobre não se desfaz, e nada muda. A conclusão nasce pelo
-- complete_task e vira 'mcp' aqui, pra não gastar o teto do registro.
insert into r values ('gasta', public.complete_task('00000000-0000-4000-8000-0000000c0a04', now(), pg_temp.today()));
update public.task_completion set source = 'mcp'
  where id = (select (v ->> 'completion_id')::uuid from r where k = 'gasta');
create temp table bal1 as
  select coins, total_xp from public.character where id = '00000000-0000-4000-8000-00000000c001';
update public.character
  set coins = (select coins_granted - 1 from public.task_completion
                where id = (select (v ->> 'completion_id')::uuid from r where k = 'gasta'))
  where id = '00000000-0000-4000-8000-00000000c001';
select pg_temp.check_('moedas já gastas: o chat não desfaz',
  public.mcp_undo_completion((select (v ->> 'completion_id')::uuid from r where k = 'gasta')) ->> 'status' = 'spent');
select pg_temp.check_('a conclusão fica e o saldo não muda',
  (select count(*) = 1 from public.task_completion
    where id = (select (v ->> 'completion_id')::uuid from r where k = 'gasta'))
  and (select c.coins = t.coins_granted - 1
         from public.character c, public.task_completion t
        where c.id = '00000000-0000-4000-8000-00000000c001'
          and t.id = (select (v ->> 'completion_id')::uuid from r where k = 'gasta')));
update public.character c set coins = b.coins
  from bal1 b where c.id = '00000000-0000-4000-8000-00000000c001';
insert into r values ('gasta_undo',
  public.mcp_undo_completion((select (v ->> 'completion_id')::uuid from r where k = 'gasta')));
select pg_temp.check_('com o saldo de volta, desfaz e devolve o que a conclusão pagou',
  (select v ->> 'status' = 'undone' and (v ->> 'coins_returned')::int = 10 and (v ->> 'xp_returned')::int = 10
     from r where k = 'gasta_undo')
  and (select c.coins = b.coins - 10 and c.total_xp = b.total_xp - 10
         from public.character c, bal1 b where c.id = '00000000-0000-4000-8000-00000000c001'));

insert into r values ('app', public.complete_task('00000000-0000-4000-8000-0000000c0a01', now(), pg_temp.today()));
select pg_temp.check_('conclusão do app fica com source = app',
  (select source = 'app' from public.task_completion where id = (select (v ->> 'completion_id')::uuid from r where k = 'app')));
select pg_temp.check_('conclusão do app não se desfaz pelo chat',
  public.mcp_undo_completion((select (v ->> 'completion_id')::uuid from r where k = 'app')) ->> 'status' = 'not_from_chat');

update public.task_completion set created_at = now() - interval '25 hours'
  where id = (select (v ->> 'completion_id')::uuid from r where k = 'ontem');
select pg_temp.check_('marcada há mais de 24h não se desfaz pelo chat',
  public.mcp_undo_completion((select (v ->> 'completion_id')::uuid from r where k = 'ontem')) ->> 'status' = 'too_old');

-- ─── teto de 20 em 24 horas ─────────────────────────────────────────────────
select pg_temp.check_('o registro do conector guarda as 3 marcadas, inclusive a desfeita',
  (select count(*) = 3 from public.mcp_write_log
    where character_id = '00000000-0000-4000-8000-00000000c001'));
select pg_temp.check_('o cliente não lê nem escreve o registro',
  not has_table_privilege('authenticated', 'public.mcp_write_log', 'select')
  and not has_table_privilege('authenticated', 'public.mcp_write_log', 'insert'));
insert into public.mcp_write_log (character_id, kind)
select '00000000-0000-4000-8000-00000000c001', 'complete' from generate_series(1, 17);
select pg_temp.check_('com 20 escritas do chat em 24h (desfeitas contam), a 21ª é recusada',
  public.mcp_complete_task('00000000-0000-4000-8000-0000000c0a02', pg_temp.today()) ->> 'status' = 'daily_cap');

-- ─── grants e escrita direta ────────────────────────────────────────────────
select pg_temp.check_('anon não executa mcp_complete_task',
  not has_function_privilege('anon', 'public.mcp_complete_task(uuid, date)', 'execute'));
select pg_temp.check_('anon não executa mcp_undo_completion',
  not has_function_privilege('anon', 'public.mcp_undo_completion(uuid)', 'execute'));
select pg_temp.check_('authenticated executa as duas',
  has_function_privilege('authenticated', 'public.mcp_complete_task(uuid, date)', 'execute')
  and has_function_privilege('authenticated', 'public.mcp_undo_completion(uuid)', 'execute'));
select pg_temp.check_('o cliente não escreve source (só policy de leitura)',
  not exists (select 1 from pg_policies where tablename = 'task_completion' and cmd in ('UPDATE', 'INSERT', 'ALL')));

rollback;
