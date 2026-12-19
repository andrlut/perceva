-- Checagens manuais do desafio da semana pelo conector (migration
-- 20261219000002). NÃO é migration e NÃO é pgTAP.
--
-- Rodar contra o banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/mcp_weekly_challenge.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000f001', 'mcp-weekly-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000f002', 'mcp-weekly-b@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000f003', 'mcp-weekly-c@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000f004', 'mcp-weekly-d@example.invalid', 'authenticated', 'authenticated');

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

create or replace function pg_temp.logged(p_id uuid) returns bigint
language sql as $$
  select count(*) from public.mcp_write_log where character_id = p_id and kind = 'challenge';
$$;

-- "Hoje" é o dia UTC.
create temp table d as select (now() at time zone 'UTC')::date as today;
create temp table r (k text primary key, v jsonb);

-- O teste parte do valor da migration, qualquer que seja o que está no banco.
update public.app_config set value = '{"enabled": true, "bonus_coins": 50}'::jsonb
  where key = 'weekly_challenge';

select pg_temp.as_user('00000000-0000-4000-8000-00000000f001');
insert into public.task (id, character_id, title, recurrence, task_type, target_count) values
  ('00000000-0000-4000-8000-0000000fa001', '00000000-0000-4000-8000-00000000f001', 'Meditar', '{"type":"daily"}', 'daily', 1);
select pg_temp.as_user('00000000-0000-4000-8000-00000000f002');
insert into public.task (id, character_id, title, recurrence, task_type, target_count) values
  ('00000000-0000-4000-8000-0000000fb001', '00000000-0000-4000-8000-00000000f002', 'Da B', '{"type":"daily"}', 'daily', 1);
select pg_temp.as_user('00000000-0000-4000-8000-00000000f003');
insert into public.task (id, character_id, title, recurrence, task_type, target_count) values
  ('00000000-0000-4000-8000-0000000fc001', '00000000-0000-4000-8000-00000000f003', 'Da C', '{"type":"daily"}', 'daily', 1);

-- ─── desligado no app: não grava ─────────────────────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-00000000f001');
insert into r values ('off', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Ligar pra um amigo'));
select pg_temp.check_('desafio desligado no app: challenge_off, nada gravado, nada no registro',
  (select v ->> 'status' = 'challenge_off' from r where k = 'off')
  and not exists (select 1 from public.weekly_challenge
                   where character_id = '00000000-0000-4000-8000-00000000f001')
  and pg_temp.logged('00000000-0000-4000-8000-00000000f001') = 0);
select pg_temp.check_('o conector não liga o desafio por conta própria',
  (select modules -> 'desafio' is distinct from 'true'::jsonb from public.profile
    where id = '00000000-0000-4000-8000-00000000f001'));

select pg_temp.check_('leitura com o desafio desligado: só enabled e on, nada do desafio',
  (select g = '{"enabled": true, "on": false}'::jsonb
     from (select public.mcp_get_weekly_challenge((select today from d)) g) x));

update public.profile set modules = modules || '{"desafio": false}'::jsonb
  where id = '00000000-0000-4000-8000-00000000f001';
insert into r values ('off2', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Ligar pra um amigo'));
select pg_temp.check_('desligado de propósito (false) também responde challenge_off',
  (select v ->> 'status' = 'challenge_off' from r where k = 'off2'));

-- ─── ligado, sem desafio: semana de domingo a sábado ─────────────────────────
update public.profile set modules = modules || '{"desafio": true}'::jsonb
  where id = '00000000-0000-4000-8000-00000000f001';
insert into r values ('read0', public.mcp_get_weekly_challenge((select today from d)));
select pg_temp.check_('leitura ligada e sem desafio: bônus, nenhum desafio, a janela de domingo a sábado',
  (select v ->> 'on' = 'true' and (v ->> 'bonus_coins')::int = 50
          and v -> 'current' = 'null'::jsonb and v -> 'earlier' = '[]'::jsonb
          and extract(dow from (v -> 'plan' ->> 'week_start')::date) = 0
          and (v -> 'plan' ->> 'week_end')::date = (v -> 'plan' ->> 'week_start')::date + 6
          and (v -> 'plan' ->> 'days_left')::int
              = (v -> 'plan' ->> 'week_end')::date - (select today from d) + 1
     from r where k = 'read0'));
insert into r values ('free', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free',
  p_title => E'  Mandar o   currículo\tpra duas vagas ', p_sub_id => 'career'));
select pg_temp.check_('grava um desafio livre proposto pelo Claude',
  (select v ->> 'status' = 'set' and v -> 'challenge' ->> 'source' = 'mcp'
          and v -> 'challenge' ->> 'title' = 'Mandar o currículo pra duas vagas'
     from r where k = 'free'));
select pg_temp.check_('semana de domingo a sábado contendo hoje, bônus do servidor, sem modelo, origem mcp',
  (select extract(dow from c.week_start) = 0
          and (select today from d) between c.week_start and c.week_end
          and c.week_end = c.week_start + 6
          and c.counts_from = (select today from d)
          and c.reward_coins = 50 and c.template_id is null and c.sub_id = 'career'
          and c.kind = 'free' and c.source = 'mcp' and c.completed_at is null
     from public.weekly_challenge c
    where c.character_id = '00000000-0000-4000-8000-00000000f001'));
select pg_temp.check_('a janela gravada é a que a leitura prometeu',
  (select c.week_start = (select (v -> 'plan' ->> 'week_start')::date from r where k = 'read0')
          and c.week_end = (select (v -> 'plan' ->> 'week_end')::date from r where k = 'read0')
     from public.weekly_challenge c
    where c.character_id = '00000000-0000-4000-8000-00000000f001'));
select pg_temp.check_('leitura com desafio: o atual, e a janela passa a ser a dele',
  (select g -> 'current' ->> 'title' = 'Mandar o currículo pra duas vagas'
          and g -> 'current' ->> 'source' = 'mcp'
          and g -> 'plan' ->> 'week_start' = g -> 'current' ->> 'week_start'
          and g -> 'plan' ->> 'week_end' = g -> 'current' ->> 'week_end'
          and g -> 'earlier' = '[]'::jsonb
     from (select public.mcp_get_weekly_challenge((select today from d)) g) x));
select pg_temp.check_('a gravação entra no registro do conector',
  pg_temp.logged('00000000-0000-4000-8000-00000000f001') = 1);
select pg_temp.check_('a leitura do app devolve o desafio do Claude',
  (select g -> 'challenge' ->> 'title' = 'Mandar o currículo pra duas vagas'
          and g -> 'challenge' ->> 'source' = 'mcp'
     from (select public.get_weekly_challenge((select today from d)) g) x));

-- ─── trocar pelo conector: mesma linha, mesma janela ─────────────────────────
create temp table w as
  select id, week_start from public.weekly_challenge
   where character_id = '00000000-0000-4000-8000-00000000f001';
insert into r values ('swap', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Chamar um amigo pra almoçar'));
select pg_temp.check_('trocar reescreve a mesma linha e mantém a janela',
  (select count(*) = 1 and min(c.id::text) = (select id::text from w)
          and min(c.week_start) = (select week_start from w)
          and min(c.title) = 'Chamar um amigo pra almoçar' and min(c.sub_id) is null
          and min(c.source) = 'mcp'
     from public.weekly_challenge c
    where c.character_id = '00000000-0000-4000-8000-00000000f001'));

-- Trocar no app devolve a origem pra 'app'; o conector marca de novo.
select public.set_weekly_challenge(
  p_week_start => (select week_start from w), p_today => (select today from d),
  p_kind => 'free', p_title => 'Do app', p_template_id => 'play_2', p_sub_id => 'play');
select pg_temp.check_('trocar no app volta a origem pra app',
  (select source = 'app' from public.weekly_challenge where id = (select id from w)));
insert into r values ('swap2', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Do Claude de novo'));
select pg_temp.check_('o conector troca um desafio vindo do app e limpa o modelo do catálogo',
  (select source = 'mcp' and template_id is null and title = 'Do Claude de novo'
     from public.weekly_challenge where id = (select id from w)));

-- ─── validação que vem de set_weekly_challenge ───────────────────────────────
select pg_temp.check_('título vazio ou longo demais é recusado',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'free', p_title => '   ')$$, 'Title must be')
  and pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'free', p_title => repeat('a', 121))$$, 'Title must be'));
select pg_temp.check_('tipo desconhecido e área desconhecida são recusados',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'quest', p_title => 'x')$$, 'Invalid kind')
  and pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'free', p_title => 'x', p_sub_id => 'nope')$$, 'Unknown sub'));
select pg_temp.check_('hoje fora de ±1 dia do UTC é recusado',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today + 2 from d), p_kind => 'free', p_title => 'x')$$, 'bad_date'));
select pg_temp.check_('nada do que foi recusado mexeu no desafio nem no registro',
  (select title = 'Do Claude de novo' from public.weekly_challenge where id = (select id from w))
  and pg_temp.logged('00000000-0000-4000-8000-00000000f001') = 3);

-- ─── desafio de prática: cabe nos dias que restam ────────────────────────────
-- A B aceitou no app há 4 dias: a janela dela termina daqui a 2 (3 dias com hoje).
select pg_temp.as_user('00000000-0000-4000-8000-00000000f002');
select public.set_weekly_challenge(
  p_week_start => (select today - 4 from d), p_today => (select today from d),
  p_kind => 'free', p_title => 'Da B, no app');
update public.profile set modules = modules || '{"desafio": true}'::jsonb
  where id = '00000000-0000-4000-8000-00000000f002';
select pg_temp.check_('com desafio do app em aberto, a janela lida é a dele: 3 dias com hoje',
  (select (g -> 'plan' ->> 'days_left')::int = 3
          and (g -> 'plan' ->> 'week_start')::date = (select today - 4 from d)
     from (select public.mcp_get_weekly_challenge((select today from d)) g) x));
insert into r values ('many', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'practice',
  p_task_id => '00000000-0000-4000-8000-0000000fb001', p_target_days => 4::smallint));
select pg_temp.check_('alvo maior que os dias que restam: not_enough_days, com quantos restam',
  (select v ->> 'status' = 'not_enough_days' and (v ->> 'days_left')::int = 3 from r where k = 'many')
  and (select title = 'Da B, no app' and source = 'app' from public.weekly_challenge
        where character_id = '00000000-0000-4000-8000-00000000f002'));
insert into r values ('prac', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'practice',
  p_task_id => '00000000-0000-4000-8000-0000000fb001', p_target_days => 3::smallint));
select pg_temp.check_('desafio de prática que cabe: grava com o título da prática e a janela do app',
  (select v ->> 'status' = 'set' from r where k = 'prac')
  and (select kind = 'practice' and title = 'Da B' and target_days = 3 and source = 'mcp'
              and task_id = '00000000-0000-4000-8000-0000000fb001'
              and week_start = (select today - 4 from d)
              and counts_from = (select today from d)
         from public.weekly_challenge
        where character_id = '00000000-0000-4000-8000-00000000f002'));
select pg_temp.check_('prática de outra pessoa não vira desafio',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'practice',
        p_task_id => '00000000-0000-4000-8000-0000000fa001', p_target_days => 3::smallint)$$, 'task_not_found'));
select pg_temp.check_('alvo fora de 3 a 7 é recusado',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'practice',
        p_task_id => '00000000-0000-4000-8000-0000000fb001', p_target_days => 2::smallint)$$, 'Day target'));

-- ─── cumprido fecha a semana também pro conector ─────────────────────────────
select pg_temp.as_user('00000000-0000-4000-8000-00000000f001');
select public.complete_weekly_challenge((select id from w));
insert into r values ('done', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Outro depois de cumprir'));
select pg_temp.check_('depois de cumprido: already_completed, nada troca, nada no registro',
  (select v ->> 'status' = 'already_completed'
          and v -> 'challenge' ->> 'title' = 'Do Claude de novo' from r where k = 'done')
  and (select title = 'Do Claude de novo' and completed_at is not null
         from public.weekly_challenge where id = (select id from w))
  and pg_temp.logged('00000000-0000-4000-8000-00000000f001') = 3);

-- ─── semana que pisa no fim da anterior começa no dia seguinte ───────────────
-- A C tem um desafio cuja janela acabou ontem.
insert into public.weekly_challenge (character_id, week_start, kind, title, counts_from, reward_coins, source)
values ('00000000-0000-4000-8000-00000000f003', (select today - 7 from d), 'free', 'Semana passada',
        (select today - 7 from d), 50, 'app');
update public.profile set modules = modules || '{"desafio": true}'::jsonb
  where id = '00000000-0000-4000-8000-00000000f003';
select pg_temp.as_user('00000000-0000-4000-8000-00000000f003');
insert into r values ('readc', public.mcp_get_weekly_challenge((select today from d)));
select pg_temp.check_('semana anterior acabou ontem: a janela lida começa hoje, 7 dias, e a anterior aparece',
  (select (v -> 'plan' ->> 'week_start')::date = (select today from d)
          and (v -> 'plan' ->> 'days_left')::int = 7
          and jsonb_array_length(v -> 'earlier') = 1
          and v -> 'earlier' -> 0 ->> 'title' = 'Semana passada'
          and v -> 'earlier' -> 0 ->> 'claimed' = 'false'
     from r where k = 'readc'));
-- Sete dias só cabem se a gravação usar a janela deslocada (em qualquer dia da semana).
insert into r values ('next', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'practice',
  p_task_id => '00000000-0000-4000-8000-0000000fc001', p_target_days => 7::smallint));
select pg_temp.check_('a semana nova começa no dia seguinte ao fim da anterior e aceita os 7 dias',
  (select v ->> 'status' = 'set' from r where k = 'next')
  and (select count(*) = 2 from public.weekly_challenge
        where character_id = '00000000-0000-4000-8000-00000000f003')
  and (select c.week_start = (select today from d) and c.week_end = (select today + 6 from d)
              and c.target_days = 7 and c.source = 'mcp'
         from public.weekly_challenge c
        where c.character_id = '00000000-0000-4000-8000-00000000f003' and c.kind = 'practice'));

-- ─── desafio adiante: a leitura e a gravação concordam ───────────────────────
-- A D tem um desafio que começa amanhã (o relógio do aparelho voltou). Se ele
-- pisa ou não na semana de hoje depende do dia; as duas funções têm de concordar.
insert into public.weekly_challenge (character_id, week_start, kind, title, counts_from, reward_coins, source)
values ('00000000-0000-4000-8000-00000000f004', (select today + 1 from d), 'free', 'Adiante',
        (select today + 1 from d), 50, 'app');
update public.profile set modules = modules || '{"desafio": true}'::jsonb
  where id = '00000000-0000-4000-8000-00000000f004';
select pg_temp.as_user('00000000-0000-4000-8000-00000000f004');
insert into r values ('readd', public.mcp_get_weekly_challenge((select today from d)));
insert into r values ('setd', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Antes do adiante'));
select pg_temp.check_('desafio adiante: week_overlap quando a leitura avisou, senão grava a janela lida, sem sobrepor',
  (select case when rd.v -> 'plan' ? 'next_start'
            then sd.v ->> 'status' = 'week_overlap'
                 and sd.v ->> 'next_start' = rd.v -> 'plan' ->> 'next_start'
                 and (select count(*) = 1 from public.weekly_challenge
                       where character_id = '00000000-0000-4000-8000-00000000f004')
            else sd.v ->> 'status' = 'set'
                 and sd.v -> 'challenge' ->> 'week_start' = rd.v -> 'plan' ->> 'week_start'
                 and (sd.v -> 'challenge' ->> 'week_end')::date < (select today + 1 from d)
          end
     from r rd, r sd where rd.k = 'readd' and sd.k = 'setd'));
select pg_temp.as_user('00000000-0000-4000-8000-00000000f003');

-- ─── teto de 5 em 24 horas ───────────────────────────────────────────────────
-- Conclusões e criações do conector não contam no teto do desafio.
insert into public.mcp_write_log (character_id, kind) values
  ('00000000-0000-4000-8000-00000000f003', 'complete'),
  ('00000000-0000-4000-8000-00000000f003', 'complete'),
  ('00000000-0000-4000-8000-00000000f003', 'create'),
  ('00000000-0000-4000-8000-00000000f003', 'create');
select public.mcp_set_weekly_challenge(p_today => (select today from d), p_kind => 'free', p_title => 'Dois');
select public.mcp_set_weekly_challenge(p_today => (select today from d), p_kind => 'free', p_title => 'Três');
select public.mcp_set_weekly_challenge(p_today => (select today from d), p_kind => 'free', p_title => 'Quatro');
select public.mcp_set_weekly_challenge(p_today => (select today from d), p_kind => 'free', p_title => 'Cinco');
insert into r values ('cap', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Seis'));
select pg_temp.check_('a sexta gravação em 24 horas responde daily_cap e não troca',
  (select v ->> 'status' = 'daily_cap' and (v ->> 'cap')::int = 5 from r where k = 'cap')
  and (select title = 'Cinco' from public.weekly_challenge
        where character_id = '00000000-0000-4000-8000-00000000f003' and completed_at is null
          and week_start > (select today - 7 from d))
  and pg_temp.logged('00000000-0000-4000-8000-00000000f003') = 5);
update public.mcp_write_log set created_at = now() - interval '25 hours'
  where character_id = '00000000-0000-4000-8000-00000000f003' and kind = 'challenge';
insert into r values ('cap2', public.mcp_set_weekly_challenge(
  p_today => (select today from d), p_kind => 'free', p_title => 'Seis'));
select pg_temp.check_('passadas 24 horas o teto libera',
  (select v ->> 'status' = 'set' from r where k = 'cap2'));

-- ─── interruptor do servidor, login e permissões ─────────────────────────────
update public.app_config set value = '{"enabled": false, "bonus_coins": 50}'::jsonb
  where key = 'weekly_challenge';
select pg_temp.check_('desafio desligado no servidor: recusa',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'free', p_title => 'x')$$, 'weekly_challenge_disabled'));
select pg_temp.check_('desafio desligado no servidor: a leitura devolve só enabled false',
  (select g = '{"enabled": false}'::jsonb
     from (select public.mcp_get_weekly_challenge((select today from d)) g) x));
update public.app_config set value = '{"enabled": true, "bonus_coins": 50}'::jsonb
  where key = 'weekly_challenge';
select pg_temp.check_('leitura: hoje fora de ±1 dia do UTC é recusado',
  pg_temp.raises($$select public.mcp_get_weekly_challenge((select today - 2 from d))$$, 'bad_date'));

select pg_temp.as_user(null);
select pg_temp.check_('sem login: a leitura recusa',
  pg_temp.raises($$select public.mcp_get_weekly_challenge((select today from d))$$, 'Not authenticated'));
select pg_temp.check_('sem login: recusa',
  pg_temp.raises($$select public.mcp_set_weekly_challenge(
        p_today => (select today from d), p_kind => 'free', p_title => 'x')$$, 'Not authenticated'));
select pg_temp.check_('anon não executa; authenticated executa',
  not has_function_privilege('anon', 'public.mcp_set_weekly_challenge(date, text, text, text, uuid, smallint)', 'execute')
  and has_function_privilege('authenticated', 'public.mcp_set_weekly_challenge(date, text, text, text, uuid, smallint)', 'execute')
  and not has_function_privilege('anon', 'public.mcp_get_weekly_challenge(date)', 'execute')
  and has_function_privilege('authenticated', 'public.mcp_get_weekly_challenge(date)', 'execute')
  and not has_function_privilege('authenticated', 'public.weekly_challenge_plan(uuid, date)', 'execute'));
select pg_temp.check_('o registro aceita o tipo novo e segue recusando tipo desconhecido',
  pg_temp.raises($$insert into public.mcp_write_log (character_id, kind)
        values ('00000000-0000-4000-8000-00000000f001', 'other')$$, 'mcp_write_log_kind_check'));

rollback;
