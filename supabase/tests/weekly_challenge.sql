-- Checagens manuais do desafio da semana (migration 20261219000001).
-- NÃO é migration e NÃO é pgTAP.
--
-- Rodar contra o banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/weekly_challenge.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000e001', 'weekly-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000e002', 'weekly-b@example.invalid', 'authenticated', 'authenticated');

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

-- true quando o comando levanta um erro cuja mensagem contém p_like.
create or replace function pg_temp.raises(p_sql text, p_like text) returns boolean
language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  if position(p_like in sqlerrm) = 0 then
    raise notice 'erro inesperado: %', sqlerrm;
    return false;
  end if;
  return true;
end $$;

create or replace function pg_temp.as_user(p_id text) returns void
language sql as $$
  select set_config('request.jwt.claims',
    case when p_id is null then '' else '{"sub":"' || p_id || '","role":"authenticated"}' end, true);
$$;

-- "Hoje" é o dia UTC; a semana do teste começou anteontem.
create temp table d as
  select (now() at time zone 'UTC')::date as today,
         (now() at time zone 'UTC')::date - 2 as ws;
create temp table r (k text primary key, v jsonb);
create temp table ids (k text primary key, id uuid);

-- O teste parte do valor da migration, qualquer que seja o que está no banco.
update public.app_config set value = '{"enabled": true, "bonus_coins": 50}'::jsonb
  where key = 'weekly_challenge';

-- Práticas: duas da A (uma arquivada depois), uma da B.
select pg_temp.as_user('00000000-0000-4000-8000-00000000e001');
insert into public.task (id, character_id, title, recurrence, task_type, target_count) values
  ('00000000-0000-4000-8000-0000000ea001', '00000000-0000-4000-8000-00000000e001', 'Meditar', '{"type":"daily"}', 'daily', 1),
  ('00000000-0000-4000-8000-0000000ea002', '00000000-0000-4000-8000-00000000e001', 'Arquivada', '{"type":"daily"}', 'daily', 1);
insert into public.task_sub (task_id, sub_id, stars) values
  ('00000000-0000-4000-8000-0000000ea001', 'contemplate', 3),
  ('00000000-0000-4000-8000-0000000ea001', 'sleep', 1);
update public.task set is_archived = true where id = '00000000-0000-4000-8000-0000000ea002';
select pg_temp.as_user('00000000-0000-4000-8000-00000000e002');
insert into public.task (id, character_id, title, recurrence, task_type, target_count) values
  ('00000000-0000-4000-8000-0000000eb001', '00000000-0000-4000-8000-00000000e002', 'Da B', '{"type":"daily"}', 'daily', 1);
select pg_temp.as_user('00000000-0000-4000-8000-00000000e001');

-- ─── ler sem desafio ────────────────────────────────────────────────────────
select pg_temp.check_('sem desafio: devolve o bônus em vigor e nenhum desafio',
  (select g ->> 'enabled' = 'true' and (g ->> 'bonus_coins')::int = 50
          and g -> 'challenge' = 'null'::jsonb
     from (select public.get_weekly_challenge((select today from d)) g) x));
select pg_temp.check_('hoje fora de ±1 dia do UTC é recusado na leitura',
  pg_temp.raises($$select public.get_weekly_challenge((select today + 2 from d))$$, 'bad_date'));

-- ─── aceitar (livre) ─────────────────────────────────────────────────────────
insert into r values ('free', public.set_weekly_challenge(
  p_week_start => (select ws from d), p_today => (select today from d), p_kind => 'free',
  p_title => E'  Dar um   passo\tno projeto ', p_template_id => 'career.1', p_sub_id => 'career'));
select pg_temp.check_('aceita um desafio livre',
  (select v ->> 'status' = 'set' from r where k = 'free'));
select pg_temp.check_('título limpo, janela de 7 dias, bônus do servidor, origem app',
  (select c.title = 'Dar um passo no projeto' and c.week_start = (select ws from d)
          and c.week_end = (select ws + 6 from d) and c.reward_coins = 50
          and c.counts_from = (select today from d)
          and c.source = 'app' and c.kind = 'free' and c.template_id = 'career.1'
          and c.sub_id = 'career' and c.completed_at is null
     from public.weekly_challenge c
    where c.character_id = '00000000-0000-4000-8000-00000000e001'));
select pg_temp.check_('aceitar liga o desafio no perfil',
  (select (modules ->> 'desafio')::boolean from public.profile
    where id = '00000000-0000-4000-8000-00000000e001'));
select pg_temp.check_('a leitura devolve o desafio, livre já conta como cumprível',
  (select g -> 'challenge' ->> 'title' = 'Dar um passo no projeto'
          and (g -> 'challenge' ->> 'met')::boolean
          and g -> 'challenge' -> 'done_days' = '[]'::jsonb
     from (select public.get_weekly_challenge((select today from d)) g) x));
select pg_temp.check_('a leitura acha o desafio em qualquer dia da janela (ontem)',
  (select g -> 'challenge' ->> 'kind' = 'free'
     from (select public.get_weekly_challenge((select today - 1 from d)) g) x));

-- ─── trocar ──────────────────────────────────────────────────────────────────
insert into r values ('swap', public.set_weekly_challenge(
  p_week_start => (select today from d), p_today => (select today from d), p_kind => 'free',
  p_title => 'Ligar pra um amigo'));
select pg_temp.check_('trocar reescreve a mesma linha e mantém a janela de quando aceitou',
  (select count(*) = 1 and min(title) = 'Ligar pra um amigo' and min(week_start) = (select ws from d)
          and bool_and(template_id is null and sub_id is null)
     from public.weekly_challenge
    where character_id = '00000000-0000-4000-8000-00000000e001'));

insert into r values ('prac', public.set_weekly_challenge(
  p_week_start => (select ws from d), p_today => (select today from d), p_kind => 'practice',
  p_task_id => '00000000-0000-4000-8000-0000000ea001', p_target_days => 3::smallint));
select pg_temp.check_('troca pra desafio de prática: título e área vêm da prática',
  (select v ->> 'status' = 'set' and v -> 'challenge' ->> 'title' = 'Meditar'
          and v -> 'challenge' ->> 'sub_id' = 'contemplate'
          and (v -> 'challenge' ->> 'target_days')::int = 3
          and not (v -> 'challenge' ->> 'met')::boolean
     from r where k = 'prac'));
insert into ids select 'ch', (v -> 'challenge' ->> 'id')::uuid from r where k = 'prac';

update public.task set title = 'Meditar 10 min' where id = '00000000-0000-4000-8000-0000000ea001';
select pg_temp.check_('prática renomeada: o desafio mostra o nome atual',
  (select g -> 'challenge' ->> 'title' = 'Meditar 10 min'
     from (select public.get_weekly_challenge((select today from d)) g) x));
update public.task set title = 'Meditar' where id = '00000000-0000-4000-8000-0000000ea001';

-- ─── cumprir ─────────────────────────────────────────────────────────────────
create temp table coins0 as
  select coins from public.character where id = '00000000-0000-4000-8000-00000000e001';

select pg_temp.check_('sem dias feitos: not_met e nada pago',
  (select x ->> 'status' = 'not_met' and (x ->> 'done')::int = 0 and (x ->> 'target')::int = 3
     from (select public.complete_weekly_challenge((select id from ids where k = 'ch')) x) y)
  and (select c.coins = (select coins from coins0) from public.character c
        where c.id = '00000000-0000-4000-8000-00000000e001'));

insert into public.task_completion (task_id, character_id, xp_granted, coins_granted, completed_local_date)
select '00000000-0000-4000-8000-0000000ea001', '00000000-0000-4000-8000-00000000e001', 0, 0, day
from (values ((select ws from d)), ((select ws from d)), ((select ws + 1 from d)),
             ((select today + 2 from d)), ((select ws - 1 from d))) v(day);
select pg_temp.check_('aceito hoje: os dias feitos antes do aceite não contam',
  (select g -> 'challenge' -> 'done_days' = '[]'::jsonb
          and g -> 'challenge' ->> 'counts_from' = (select today::text from d)
     from (select public.get_weekly_challenge((select today from d)) g) x));
-- Daqui em diante o desafio passa a ter sido aceito no primeiro dia da semana.
update public.weekly_challenge set counts_from = (select ws from d)
  where id = (select id from ids where k = 'ch');
select pg_temp.check_('conta dias distintos da janela; repetição, dia futuro e dia de fora não contam',
  (select g -> 'challenge' -> 'done_days'
            = to_jsonb(array[(select ws from d), (select ws + 1 from d)])
     from (select public.get_weekly_challenge((select today from d)) g) x));
select pg_temp.check_('2 de 3 dias: ainda not_met',
  (select x ->> 'status' = 'not_met' and (x ->> 'done')::int = 2
     from (select public.complete_weekly_challenge((select id from ids where k = 'ch')) x) y));

insert into public.task_completion (task_id, character_id, xp_granted, coins_granted, completed_local_date, source)
values ('00000000-0000-4000-8000-0000000ea001', '00000000-0000-4000-8000-00000000e001', 0, 0, (select today from d), 'mcp');
insert into r values ('done', public.complete_weekly_challenge((select id from ids where k = 'ch')));
select pg_temp.check_('3 de 3 (o do chat conta): cumpre e paga 50',
  (select v ->> 'status' = 'completed' and (v ->> 'reward_coins')::int = 50
          and (v ->> 'coins')::int = (select coins + 50 from coins0)
          and v -> 'challenge' ->> 'completed_at' is not null
          and (v -> 'challenge' ->> 'id')::uuid = (select id from ids where k = 'ch')
     from r where k = 'done')
  and (select c.coins = (select coins + 50 from coins0) from public.character c
        where c.id = '00000000-0000-4000-8000-00000000e001')
  and (select completed_at is not null from public.weekly_challenge
        where id = (select id from ids where k = 'ch')));
select pg_temp.check_('cumprir de novo não paga de novo',
  public.complete_weekly_challenge((select id from ids where k = 'ch')) ->> 'status' = 'already_completed'
  and (select c.coins = (select coins + 50 from coins0) from public.character c
        where c.id = '00000000-0000-4000-8000-00000000e001'));
select pg_temp.check_('cumprido fecha a semana: não troca nem abre outro',
  (select x ->> 'status' = 'already_completed' and x -> 'challenge' ->> 'kind' = 'practice'
     from (select public.set_weekly_challenge(
       p_week_start => (select today from d), p_today => (select today from d),
       p_kind => 'free', p_title => 'Outro') x) y)
  and (select count(*) = 1 from public.weekly_challenge
        where character_id = '00000000-0000-4000-8000-00000000e001'));

-- ─── prática apagada depois de cumprir ───────────────────────────────────────
delete from public.task where id = '00000000-0000-4000-8000-0000000ea001';
select pg_temp.check_('apagar a prática de um desafio cumprido não reabre a semana',
  (select count(*) = 1 and bool_and(task_id is null and completed_at is not null)
     from public.weekly_challenge where character_id = '00000000-0000-4000-8000-00000000e001')
  and (select g -> 'challenge' ->> 'title' = 'Meditar'
              and g -> 'challenge' ->> 'completed_at' is not null
         from (select public.get_weekly_challenge((select today from d)) g) x)
  and (select x ->> 'status' = 'already_completed'
         from (select public.set_weekly_challenge(
           p_week_start => (select today from d), p_today => (select today from d),
           p_kind => 'free', p_title => 'De novo') x) y));

-- ─── semanas não se sobrepõem ───────────────────────────────────────────────
-- A semana cumprida passa a ter acabado anteontem (hoje-8 a hoje-2).
update public.weekly_challenge
  set week_start = (select today - 8 from d), counts_from = (select today - 8 from d)
  where id = (select id from ids where k = 'ch');
-- O aparelho mudou o início da semana: a semana pedida (hoje-3) pisa no fim
-- da anterior. A nova começa no dia seguinte ao fim dela.
insert into r values ('next', public.set_weekly_challenge(
  p_week_start => (select today - 3 from d), p_today => (select today from d),
  p_kind => 'free', p_title => 'Semana seguinte'));
select pg_temp.check_('semana que pisa no fim da anterior começa no dia seguinte ao fim dela',
  (select v ->> 'status' = 'set'
          and (v -> 'challenge' ->> 'week_start')::date = (select today - 1 from d)
          and (v -> 'challenge' ->> 'week_end')::date = (select today + 5 from d)
     from r where k = 'next'));
insert into ids select 'next', (v -> 'challenge' ->> 'id')::uuid from r where k = 'next';

-- O bônus em vigor muda; o que já foi cumprido guarda o valor de quando aceitou.
update public.app_config set value = '{"enabled": true, "bonus_coins": 80}'::jsonb
  where key = 'weekly_challenge';
select pg_temp.check_('trocar regrava o bônus em vigor; o cumprido guarda o dele',
  (select x ->> 'status' = 'set' and (x -> 'challenge' ->> 'reward_coins')::int = 80
          and (x -> 'challenge' ->> 'id')::uuid = (select id from ids where k = 'next')
     from (select public.set_weekly_challenge(
       p_week_start => (select today from d), p_today => (select today from d),
       p_kind => 'free', p_title => 'Outro da semana seguinte') x) y)
  and (select reward_coins = 50 from public.weekly_challenge
        where id = (select id from ids where k = 'ch')));

-- Um desafio adiante (o relógio do aparelho voltou): não abre outro por cima.
update public.weekly_challenge
  set week_start = (select today + 2 from d), counts_from = (select today + 2 from d)
  where id = (select id from ids where k = 'next');
select pg_temp.check_('semana que pisa num desafio adiante é recusada, com a data livre',
  (select x ->> 'status' = 'week_overlap' and (x ->> 'next_start')::date = (select today + 9 from d)
     from (select public.set_weekly_challenge(
       p_week_start => (select today - 1 from d), p_today => (select today from d),
       p_kind => 'free', p_title => 'Sobreposto') x) y)
  and (select count(*) = 2 from public.weekly_challenge where character_id = '00000000-0000-4000-8000-00000000e001'));

-- ─── semana que passou ───────────────────────────────────────────────────────
update public.weekly_challenge
  set week_start = (select today - 20 from d), counts_from = (select today - 20 from d)
  where id = (select id from ids where k = 'next');
select pg_temp.check_('desafio de semana que passou não paga',
  public.complete_weekly_challenge((select id from ids where k = 'next')) ->> 'status' = 'expired'
  and (select c.coins = (select coins + 50 from coins0) from public.character c
        where c.id = '00000000-0000-4000-8000-00000000e001'));

-- ─── interruptor do servidor ────────────────────────────────────────────────
update public.app_config set value = '{"enabled": false, "bonus_coins": 50}'::jsonb
  where key = 'weekly_challenge';
select pg_temp.check_('desligado: a leitura avisa, aceitar e cumprir são recusados',
  (public.get_weekly_challenge((select today from d)) ->> 'enabled')::boolean = false
  and pg_temp.raises($$select public.set_weekly_challenge(
        p_week_start => (select today from d), p_today => (select today from d),
        p_kind => 'free', p_title => 'x')$$, 'weekly_challenge_disabled')
  and pg_temp.raises($$select public.complete_weekly_challenge(
        (select id from ids where k = 'next'))$$, 'weekly_challenge_disabled'));
update public.app_config set value = '{"enabled": true, "bonus_coins": 50}'::jsonb
  where key = 'weekly_challenge';

-- ─── validações (todas falham alto e não gravam) ────────────────────────────
create temp table n0 as select count(*) n from public.weekly_challenge;

select pg_temp.check_('hoje fora de ±1 dia do UTC',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today + 2 from d), p_today => (select today + 2 from d),
    p_kind => 'free', p_title => 'x')$$, 'bad_date'));
select pg_temp.check_('semana que começa amanhã',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today + 1 from d), p_today => (select today from d),
    p_kind => 'free', p_title => 'x')$$, 'bad_week'));
select pg_temp.check_('semana que acabou ontem',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today - 7 from d), p_today => (select today from d),
    p_kind => 'free', p_title => 'x')$$, 'bad_week'));
select pg_temp.check_('tipo desconhecido',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'quest', p_title => 'x')$$, 'Invalid kind'));
select pg_temp.check_('livre sem título',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'free', p_title => '   ')$$, '1 to 120 characters'));
select pg_temp.check_('título com mais de 120 caracteres',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'free', p_title => repeat('a', 121))$$, '1 to 120 characters'));
select pg_temp.check_('título com caractere de controle',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'free', p_title => 'a' || chr(7) || 'b')$$, '1 to 120 characters'));
select pg_temp.check_('livre com prática',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'free', p_title => 'x',
    p_task_id => '00000000-0000-4000-8000-0000000ea002')$$, 'takes no practice'));
select pg_temp.check_('chave de catálogo inválida',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'free', p_title => 'x', p_template_id => 'Tem Espaço')$$, 'Invalid template id'));
select pg_temp.check_('área que não existe',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'free', p_title => 'x', p_sub_id => 'nope')$$, 'Unknown sub'));
select pg_temp.check_('prática sem prática',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'practice', p_target_days => 3::smallint)$$, 'needs a practice'));
select pg_temp.check_('alvo de 2 dias',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'practice', p_task_id => '00000000-0000-4000-8000-0000000ea001',
    p_target_days => 2::smallint)$$, '3 to 7'));
select pg_temp.check_('alvo de 8 dias',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'practice', p_task_id => '00000000-0000-4000-8000-0000000ea001',
    p_target_days => 8::smallint)$$, '3 to 7'));
select pg_temp.check_('prática com chave de catálogo',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'practice', p_task_id => '00000000-0000-4000-8000-0000000ea001',
    p_target_days => 3::smallint, p_template_id => 'career.1')$$, 'takes no template'));
select pg_temp.check_('prática de outra pessoa',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'practice', p_task_id => '00000000-0000-4000-8000-0000000eb001',
    p_target_days => 3::smallint)$$, 'task_not_found'));
select pg_temp.check_('prática arquivada',
  pg_temp.raises($$select public.set_weekly_challenge(
    p_week_start => (select today from d), p_today => (select today from d),
    p_kind => 'practice', p_task_id => '00000000-0000-4000-8000-0000000ea002',
    p_target_days => 3::smallint)$$, 'task_not_found'));
select pg_temp.check_('nenhuma validação recusada gravou linha',
  (select count(*) = (select n from n0) from public.weekly_challenge));

-- ─── outra pessoa ────────────────────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-00000000e002');
select pg_temp.check_('B não vê nem cumpre o desafio da A',
  public.get_weekly_challenge((select today from d)) -> 'challenge' = 'null'::jsonb
  and pg_temp.raises($$select public.complete_weekly_challenge(
        (select id from ids where k = 'ch'))$$, 'Challenge not found'));
insert into r values ('b', public.set_weekly_challenge(
  p_week_start => (select ws from d), p_today => (select today from d),
  p_kind => 'practice', p_task_id => '00000000-0000-4000-8000-0000000eb001',
  p_target_days => 7::smallint));
select pg_temp.check_('B tem o próprio desafio na mesma semana',
  (select v ->> 'status' = 'set' from r where k = 'b'));
delete from public.task where id = '00000000-0000-4000-8000-0000000eb001';
select pg_temp.check_('apagar a prática leva o desafio em aberto junto',
  (select count(*) = 0 from public.weekly_challenge
    where character_id = '00000000-0000-4000-8000-00000000e002'));

-- ─── sem login e permissões ──────────────────────────────────────────────────
select pg_temp.as_user(null);
select pg_temp.check_('sem login: as três funções recusam',
  pg_temp.raises($$select public.get_weekly_challenge((select today from d))$$, 'Not authenticated')
  and pg_temp.raises($$select public.set_weekly_challenge(
        p_week_start => (select today from d), p_today => (select today from d),
        p_kind => 'free', p_title => 'x')$$, 'Not authenticated')
  and pg_temp.raises($$select public.complete_weekly_challenge(
        (select id from ids where k = 'ch'))$$, 'Not authenticated'));
select pg_temp.check_('anon não executa nada; authenticated executa as três e não a interna',
  not has_function_privilege('anon', 'public.get_weekly_challenge(date)', 'execute')
  and not has_function_privilege('anon', 'public.set_weekly_challenge(date, date, text, text, text, text, uuid, smallint)', 'execute')
  and not has_function_privilege('anon', 'public.complete_weekly_challenge(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_weekly_challenge(date)', 'execute')
  and has_function_privilege('authenticated', 'public.set_weekly_challenge(date, date, text, text, text, text, uuid, smallint)', 'execute')
  and has_function_privilege('authenticated', 'public.complete_weekly_challenge(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.weekly_challenge_view(public.weekly_challenge)', 'execute')
  and not has_function_privilege('authenticated', 'public.weekly_challenge_config()', 'execute')
  and not has_function_privilege('authenticated', 'public.weekly_challenge_current(uuid, date)', 'execute')
  and not has_function_privilege('authenticated', 'public.weekly_challenge_on_task_delete()', 'execute'));
select pg_temp.check_('a tabela só deixa o app LER (RLS ligada, sem escrita)',
  (select relrowsecurity from pg_class where oid = 'public.weekly_challenge'::regclass)
  and has_table_privilege('authenticated', 'public.weekly_challenge', 'select')
  and not has_table_privilege('authenticated', 'public.weekly_challenge', 'insert')
  and not has_table_privilege('authenticated', 'public.weekly_challenge', 'update')
  and not has_table_privilege('authenticated', 'public.weekly_challenge', 'delete')
  and not has_table_privilege('anon', 'public.weekly_challenge', 'select'));
select pg_temp.check_('a chave do bônus não entra na leitura pública do app_config',
  (select position('weekly_challenge' in pg_get_expr(polqual, polrelid)) = 0
     from pg_policy where polrelid = 'public.app_config'::regclass and polname = 'app_config_public_read'));

rollback;
