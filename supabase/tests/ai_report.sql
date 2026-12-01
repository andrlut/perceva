-- Checagens manuais da denúncia do conteúdo da IA (ai_report), da exclusão
-- das observações da semana (week_insight) e da trava do razão (#607). NÃO é
-- migration e NÃO é pgTAP.
--
-- Rodar contra o banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/ai_report.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta. O EXECUTE e os grants são
-- conferidos por has_*_privilege (o Postgres local já deu SEGFAULT em
-- "permission denied" de função).

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000a001', 'ai-report-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000a002', 'ai-report-b@example.invalid', 'authenticated', 'authenticated');

insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket, feature, status) values
  ('00000000-0000-4000-8000-00000000a001', 'usage', 'req-day-a', -1, 'free', 'day_voice', 'ok'),
  ('00000000-0000-4000-8000-00000000a001', 'usage', 'req-fail-a', -1, 'free', 'day_voice', 'failed'),
  ('00000000-0000-4000-8000-00000000a001', 'usage', 'week:2026-11-23:x', 0, 'free', 'week', 'ok'),
  ('00000000-0000-4000-8000-00000000a002', 'usage', 'req-day-b', -1, 'free', 'day_voice', 'ok'),
  ('00000000-0000-4000-8000-00000000a002', 'usage', 'week:2026-11-23:y', 0, 'free', 'week', 'ok');

insert into public.week_insight (character_id, week_start, locale, observations, suggestion, model, ref)
select u, date '2026-11-23', 'pt', '["obs"]'::jsonb, null, 'test', r
  from (values
    ('00000000-0000-4000-8000-00000000a001'::uuid, 'week:2026-11-23:x'),
    ('00000000-0000-4000-8000-00000000a002'::uuid, 'week:2026-11-23:y')) v(u, r);

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000a001","role":"authenticated"}', true);

-- ─── denúncia ───────────────────────────────────────────────────────────────
select pg_temp.check_('denuncia o rascunho do Conte seu dia',
  (public.ai_report_create('wrong', 'req-day-a', null) ->> 'ok')::boolean);
select pg_temp.check_('denuncia o Resumo pela semana',
  (public.ai_report_create('offensive', null, date '2026-11-23') ->> 'ok')::boolean);
select pg_temp.check_('guarda a função certa de cada pedido',
  (select string_agg(feature, ',' order by feature) = 'day_voice,week' from public.ai_report
    where user_id = '00000000-0000-4000-8000-00000000a001'));
-- Em dois comandos: no mesmo, a leitura ainda veria o motivo anterior.
select pg_temp.check_('denunciar de novo é aceito',
  (public.ai_report_create('harmful', 'req-day-a', null) ->> 'ok')::boolean);
select pg_temp.check_('denunciar de novo troca o motivo, sem duplicar',
  (select count(*) = 1 and max(reason) = 'harmful' from public.ai_report where ref = 'req-day-a'));
select pg_temp.check_('recusa pedido de outra conta',
  public.ai_report_create('wrong', 'req-day-b', null) ->> 'reason' = 'not_found');
select pg_temp.check_('recusa pedido que falhou',
  public.ai_report_create('wrong', 'req-fail-a', null) ->> 'reason' = 'not_found');
select pg_temp.check_('recusa semana sem observações',
  public.ai_report_create('wrong', null, date '2026-11-16') ->> 'reason' = 'not_found');
select pg_temp.check_('recusa motivo fora da lista',
  public.ai_report_create('texto livre', 'req-day-a', null) ->> 'reason' = 'bad_request');
select pg_temp.check_('recusa pedido e semana juntos',
  public.ai_report_create('wrong', 'req-day-a', date '2026-11-23') ->> 'reason' = 'bad_request');
select pg_temp.check_('recusa sem pedido nem semana',
  public.ai_report_create('wrong', null, null) ->> 'reason' = 'bad_request');
select pg_temp.check_('a tabela não tem coluna de texto livre',
  (select array_agg(column_name::text order by ordinal_position)
     = array['id','user_id','ref','feature','reason','created_at']
     from information_schema.columns where table_schema = 'public' and table_name = 'ai_report'));
select pg_temp.check_('o app não lê nem escreve na tabela',
  not has_table_privilege('authenticated', 'public.ai_report', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.ai_report', 'select,insert,update,delete'));
select pg_temp.check_('RLS ligada, sem policy',
  (select relrowsecurity from pg_class where oid = 'public.ai_report'::regclass)
  and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ai_report'));
select pg_temp.check_('só authenticated chama a RPC',
  has_function_privilege('authenticated', 'public.ai_report_create(text,text,date)', 'execute')
  and not has_function_privilege('anon', 'public.ai_report_create(text,text,date)', 'execute'));
select pg_temp.check_('a limpeza de 180 dias está agendada',
  exists (select 1 from cron.job where jobname = 'ai-report-purge' and command like '%180 days%'));

-- ─── exclusão e trava ───────────────────────────────────────────────────────
set local role authenticated;
delete from public.week_insight where week_start = date '2026-11-23';
select pg_temp.check_('o razão da própria semana continua legível (week_done no app)',
  (select count(*) = 1 from public.ai_credit_ledger
    where kind = 'usage' and feature = 'week' and status = 'ok' and ref like 'week:2026-11-23:%'));
reset role;

select pg_temp.check_('apaga só as observações da própria conta',
  (select array_agg(character_id) = array['00000000-0000-4000-8000-00000000a002'::uuid]
     from public.week_insight
    where week_start = date '2026-11-23'
      and character_id in ('00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-00000000a002')));
select pg_temp.check_('o app não apaga o razão (a trava fica)',
  not has_table_privilege('authenticated', 'public.ai_credit_ledger', 'delete'));
select pg_temp.check_('semana apagada não pode mais ser denunciada',
  public.ai_report_create('wrong', null, date '2026-11-23') ->> 'reason' = 'not_found');

-- ─── exclusão da conta ──────────────────────────────────────────────────────
delete from auth.users where id = '00000000-0000-4000-8000-00000000a001';
select pg_temp.check_('excluir a conta apaga as denúncias',
  not exists (select 1 from public.ai_report where user_id = '00000000-0000-4000-8000-00000000a001'));

rollback;
