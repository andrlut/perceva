-- Checagens manuais de criar prática pelo conector (mcp_create_task,
-- migration 20261218000006). NÃO é migration e NÃO é pgTAP.
--
-- Rodar contra o banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/mcp_create_task.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000d001', 'mcp-create-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000d002', 'mcp-create-b@example.invalid', 'authenticated', 'authenticated');

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

-- true quando o comando levanta um erro cuja mensagem contém p_like (e nada
-- dele fica gravado). Erro com outra mensagem conta como falha: é assim que se
-- sabe que foi a regra da função, e não uma constraint da tabela, que barrou.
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

create temp table tpl as
  select id, row_number() over (order by sort_order, id) n from public.task_template;
create temp table r (k text primary key, v json);

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000d001","role":"authenticated"}', true);

-- ─── catálogo ───────────────────────────────────────────────────────────────
insert into r values ('cat', public.mcp_create_task(p_template_id => (select id from tpl where n = 1)));
select pg_temp.check_('adota do catálogo',
  (select v ->> 'status' = 'created' from r where k = 'cat'));
select pg_temp.check_('a prática nasce ligada ao modelo, com as áreas dele',
  (select t.template_id = (select id from tpl where n = 1)
          and (select count(*) from public.task_sub s where s.task_id = t.id)
            = (select count(*) from public.task_template_sub s where s.template_id = t.template_id)
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'cat')));
select pg_temp.check_('o mesmo modelo de novo não duplica',
  public.mcp_create_task(p_template_id => (select id from tpl where n = 1)) ->> 'status' = 'already_have');
select pg_temp.check_('modelo desconhecido falha alto',
  pg_temp.raises($$select public.mcp_create_task(p_template_id => 'nao_existe')$$, 'Unknown template'));

-- ─── própria ────────────────────────────────────────────────────────────────
insert into r values ('own', public.mcp_create_task(
  p_title => '  Caminhar   no parque ',
  p_subs => '[{"sub_id":"strength","stars":1},{"sub_id":"contemplate","stars":2}]',
  p_recurrence => '{"type":"weekly","days":[5,1,3,3]}',
  p_coin_multiplier => 0.5,
  p_reminder_time => time '07:30'));
select pg_temp.check_('cria prática própria',
  (select v ->> 'status' = 'created' from r where k = 'own'));
select pg_temp.check_('título limpo, dias ordenados sem repetir, alvo = nº de dias, lembrete',
  (select t.title = 'Caminhar no parque' and t.template_id is null
          and t.recurrence = '{"type":"weekly","days":[1,3,5]}'::jsonb
          and t.target_count = 3 and t.task_type = 'weekly'
          and t.coin_multiplier = 0.5 and t.coin_stars is null
          and t.reminder_time = time '07:30'
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'own')));
select pg_temp.check_('grava as duas áreas com as estrelas',
  (select count(*) = 2 and sum(stars) = 3 from public.task_sub
    where task_id = (select (v ->> 'task_id')::uuid from r where k = 'own')));
select pg_temp.check_('mesmo título (maiúsculas e espaços à parte) responde duplicate',
  public.mcp_create_task(p_title => 'caminhar NO  parque',
    p_subs => '[{"sub_id":"strength","stars":1}]', p_recurrence => '{"type":"daily"}') ->> 'status' = 'duplicate');

insert into r values ('coins', public.mcp_create_task(
  p_title => 'Sem doce', p_coin_stars => 3::smallint, p_recurrence => '{"type":"weekly","days":[0,1,2,3,4,5,6]}'));
select pg_temp.check_('só-moedas: sem área, com coin_stars; 7 dias vira diária',
  (select t.coin_stars = 3 and t.recurrence = '{"type":"daily"}'::jsonb and t.target_count = 1
          and not exists (select 1 from public.task_sub s where s.task_id = t.id)
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'coins')));

-- ─── teto de 3 em 24 horas ──────────────────────────────────────────────────
select pg_temp.check_('o registro guarda as 3 criadas',
  (select count(*) = 3 from public.mcp_write_log
    where character_id = '00000000-0000-4000-8000-00000000d001' and kind = 'create'));
select pg_temp.check_('a 4ª em 24h é recusada',
  public.mcp_create_task(p_template_id => (select id from tpl where n = 2)) ->> 'status' = 'daily_cap');
select pg_temp.check_('já ter a prática responde antes do teto',
  public.mcp_create_task(p_template_id => (select id from tpl where n = 1)) ->> 'status' = 'already_have');
update public.mcp_write_log set created_at = now() - interval '25 hours'
  where character_id = '00000000-0000-4000-8000-00000000d001';

-- ─── validações (todas falham alto e não gravam) ────────────────────────────
select pg_temp.check_('modelo e título juntos',
  pg_temp.raises($$select public.mcp_create_task(p_template_id => 'x', p_title => 'y')$$, 'either a template id or a title'));
select pg_temp.check_('nem modelo nem título',
  pg_temp.raises($$select public.mcp_create_task()$$, 'either a template id or a title'));
select pg_temp.check_('título com mais de 80 caracteres',
  pg_temp.raises($$select public.mcp_create_task(p_title => repeat('a', 81), p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}')$$, '1 to 80 characters'));
select pg_temp.check_('título vazio',
  pg_temp.raises($$select public.mcp_create_task(p_title => '   ', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}')$$, '1 to 80 characters'));
select pg_temp.check_('própria sem recorrência',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint)$$, 'Recurrence is required'));
select pg_temp.check_('semanal sem dias',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"weekly"}')$$, 'Weekly recurrence needs days'));
select pg_temp.check_('dia da semana 7',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"weekly","days":[7]}')$$, 'Invalid weekday'));
select pg_temp.check_('mensal com dia 32',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"monthly","day":32}')$$, 'Monthly recurrence needs a day'));
select pg_temp.check_('tipo de recorrência desconhecido',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"one_shot"}')$$, 'Invalid recurrence type'));
select pg_temp.check_('área que não existe',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '[{"sub_id":"nope","stars":1}]', p_recurrence => '{"type":"daily"}')$$, 'Each sub must exist'));
select pg_temp.check_('6 estrelas',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '[{"sub_id":"sleep","stars":6}]', p_recurrence => '{"type":"daily"}')$$, 'Each sub must exist'));
select pg_temp.check_('área repetida',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '[{"sub_id":"sleep","stars":1},{"sub_id":"sleep","stars":2}]', p_recurrence => '{"type":"daily"}')$$, 'Repeated sub'));
select pg_temp.check_('4 áreas',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '[{"sub_id":"sleep","stars":1},{"sub_id":"learn","stars":1},{"sub_id":"build","stars":1},{"sub_id":"play","stars":1}]', p_recurrence => '{"type":"daily"}')$$, 'Up to 3 subs'));
select pg_temp.check_('sem área e sem coin_stars',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_recurrence => '{"type":"daily"}')$$, 'needs coin stars'));
select pg_temp.check_('coin_stars junto com área',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '[{"sub_id":"sleep","stars":1}]', p_coin_stars => 2::smallint, p_recurrence => '{"type":"daily"}')$$, 'Coin stars only apply'));
select pg_temp.check_('multiplicador 3',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}', p_coin_multiplier => 3)$$, 'Invalid coin multiplier'));
select pg_temp.check_('estrelas como texto',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '[{"sub_id":"sleep","stars":"3"}]', p_recurrence => '{"type":"daily"}')$$, 'Each sub must exist'));
select pg_temp.check_('áreas que não são uma lista',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_subs => '{"sub_id":"sleep","stars":1}', p_recurrence => '{"type":"daily"}')$$, 'Up to 3 subs'));
select pg_temp.check_('dia da semana quebrado (1.5)',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"weekly","days":[1.5]}')$$, 'Invalid weekday'));
select pg_temp.check_('catálogo não aceita áreas nem moedas por fora',
  pg_temp.raises($$select public.mcp_create_task(p_template_id => (select id from tpl where n = 3), p_coin_multiplier => 2)$$, 'takes only a recurrence'));
select pg_temp.check_('lembrete com segundos',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}', p_reminder_time => time '07:30:15')$$, 'Invalid reminder time'));
select pg_temp.check_('lembrete 24:00',
  pg_temp.raises($$select public.mcp_create_task(p_title => 'A', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}', p_reminder_time => time '24:00')$$, 'Invalid reminder time'));

-- ─── arquivada não conta; mensal; segunda conta ─────────────────────────────
update public.task set is_archived = true
  where id in (select (v ->> 'task_id')::uuid from r where k in ('own', 'cat'));
insert into r values ('own2', public.mcp_create_task(
  p_title => 'Caminhar no parque', p_subs => '[{"sub_id":"strength","stars":1}]',
  p_recurrence => '{"type":"monthly","day":15,"lixo":true}'));
select pg_temp.check_('título de prática arquivada pode ser criado de novo; mensal grava só o dia',
  (select (select v ->> 'status' from r where k = 'own2') = 'created'
          and t.recurrence = '{"type":"monthly","day":15}'::jsonb and t.target_count = 1 and t.task_type = 'daily'
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'own2')));
insert into r values ('cat1b', public.mcp_create_task(
  p_template_id => (select id from tpl where n = 1), p_reminder_time => time '21:00'));
select pg_temp.check_('modelo arquivado pode ser adotado de novo, com lembrete',
  (select (select v ->> 'status' from r where k = 'cat1b') = 'created' and t.reminder_time = time '21:00'
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'cat1b')));

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000d002","role":"authenticated"}', true);
insert into r values ('b', public.mcp_create_task(
  p_title => 'Caminhar no parque', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}'));
select pg_temp.check_('outra conta: mesmo título não é duplicata, a prática é dela e o teto é dela',
  (select (select v ->> 'status' from r where k = 'b') = 'created'
          and t.character_id = '00000000-0000-4000-8000-00000000d002'
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'b'))
  and (select count(*) = 1 from public.mcp_write_log where character_id = '00000000-0000-4000-8000-00000000d002'));
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000d001","role":"authenticated"}', true);
update public.mcp_write_log set created_at = now() - interval '25 hours'
  where character_id = '00000000-0000-4000-8000-00000000d001';

-- ─── limite do free (10 próprias ativas) ────────────────────────────────────
insert into public.task (character_id, title, task_type, recurrence, coin_stars)
select '00000000-0000-4000-8000-00000000d001', 'Enche ' || g, 'daily', '{"type":"daily"}', 1
  from generate_series(1, 8) g;
select pg_temp.check_('com 10 próprias, a 11ª pelo chat responde free_limit',
  public.mcp_create_task(p_title => 'Onze', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}') ->> 'status' = 'free_limit');
select pg_temp.check_('free_limit não gasta o teto nem deixa prática',
  (select count(*) = 0 from public.mcp_write_log
    where character_id = '00000000-0000-4000-8000-00000000d001' and created_at > now() - interval '24 hours')
  and not exists (select 1 from public.task where title = 'Onze'));
insert into r values ('cat2', public.mcp_create_task(
  p_template_id => (select id from tpl where n = 2), p_recurrence => '{"type":"weekly","days":[2,4]}'));
select pg_temp.check_('catálogo não conta no limite do free',
  (select v ->> 'status' = 'created' from r where k = 'cat2'));
select pg_temp.check_('catálogo com recorrência trocada: 2 dias, alvo 2',
  (select t.recurrence = '{"type":"weekly","days":[2,4]}'::jsonb and t.target_count = 2 and t.task_type = 'weekly'
     from public.task t where t.id = (select (v ->> 'task_id')::uuid from r where k = 'cat2')));

-- ─── grants ─────────────────────────────────────────────────────────────────
select pg_temp.check_('anon não executa mcp_create_task',
  not has_function_privilege('anon', 'public.mcp_create_task(text, text, jsonb, smallint, jsonb, numeric, time)', 'execute'));
select pg_temp.check_('authenticated executa',
  has_function_privilege('authenticated', 'public.mcp_create_task(text, text, jsonb, smallint, jsonb, numeric, time)', 'execute'));

-- ─── premium passa de 10 ────────────────────────────────────────────────────
update public.profile set subscription_tier = 'premium' where id = '00000000-0000-4000-8000-00000000d001';
update public.mcp_write_log set created_at = now() - interval '25 hours'
  where character_id = '00000000-0000-4000-8000-00000000d001';
select pg_temp.check_('premium cria a 11ª própria',
  public.mcp_create_task(p_title => 'Onze', p_coin_stars => 1::smallint, p_recurrence => '{"type":"daily"}') ->> 'status' = 'created');
select pg_temp.check_('e fica com 11 próprias ativas',
  (select count(*) = 11 from public.task
    where character_id = '00000000-0000-4000-8000-00000000d001' and not is_archived and template_id is null));

rollback;
