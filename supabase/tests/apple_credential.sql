-- Checagens manuais da 20261219000005_apple_credential.sql (tabela fechada
-- para os papéis de cliente, uma linha por conta, some junto com a conta).
-- NÃO é migration e NÃO é pgTAP.
--
-- Rodar contra o banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário:
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/apple_credential.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta.
--
-- As checagens de privilégio usam has_table_privilege em vez de trocar de
-- papel e esperar "permission denied" (mesmo cuidado dos outros testes).

begin;

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

create or replace function pg_temp.raises(p_sql text, p_like text) returns boolean
language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlerrm ilike '%' || p_like || '%';
end $$;

-- ─── a tabela é fechada ─────────────────────────────────────────────────────

select pg_temp.check_('RLS ligada',
  (select relrowsecurity from pg_class where oid = 'public.apple_credential'::regclass));

select pg_temp.check_('nenhuma policy',
  not exists (select 1 from pg_policies
               where schemaname = 'public' and tablename = 'apple_credential'));

select pg_temp.check_('anon sem privilégio nenhum',
  not has_table_privilege('anon', 'public.apple_credential',
                          'select, insert, update, delete, truncate, references, trigger')
  and not has_any_column_privilege('anon', 'public.apple_credential',
                                   'select, insert, update, references'));

select pg_temp.check_('authenticated sem privilégio nenhum',
  not has_table_privilege('authenticated', 'public.apple_credential',
                          'select, insert, update, delete, truncate, references, trigger')
  and not has_any_column_privilege('authenticated', 'public.apple_credential',
                                   'select, insert, update, references'));

select pg_temp.check_('service_role lê e escreve',
  has_table_privilege('service_role', 'public.apple_credential', 'select')
  and has_table_privilege('service_role', 'public.apple_credential', 'insert')
  and has_table_privilege('service_role', 'public.apple_credential', 'update')
  and has_table_privilege('service_role', 'public.apple_credential', 'delete'));

-- ─── uma linha por conta, a mais nova vence ─────────────────────────────────

insert into auth.users (id, email, aud, role)
values ('00000000-0000-4000-8000-0000000a991e', 'apple-cred-test@example.invalid',
        'authenticated', 'authenticated');

insert into public.apple_credential (user_id, apple_sub, client_id, refresh_token)
values ('00000000-0000-4000-8000-0000000a991e', '000000.teste', 'perceva.app', 'token-1');

-- o mesmo upsert que a função faz (onConflict: user_id)
insert into public.apple_credential (user_id, apple_sub, client_id, refresh_token)
values ('00000000-0000-4000-8000-0000000a991e', '000000.teste', 'perceva.app.dev', 'token-2')
on conflict (user_id) do update
  set apple_sub = excluded.apple_sub,
      client_id = excluded.client_id,
      refresh_token = excluded.refresh_token;

select pg_temp.check_('segunda entrada substitui a primeira',
  (select count(*) = 1 and min(refresh_token) = 'token-2' and min(client_id) = 'perceva.app.dev'
     from public.apple_credential
    where user_id = '00000000-0000-4000-8000-0000000a991e'));

select pg_temp.check_('bundle id desconhecido é recusado',
  pg_temp.raises(
    $$update public.apple_credential set client_id = 'outro.app'
       where user_id = '00000000-0000-4000-8000-0000000a991e'$$,
    'violates check constraint'));

select pg_temp.check_('token vazio é recusado',
  pg_temp.raises(
    $$update public.apple_credential set refresh_token = ''
       where user_id = '00000000-0000-4000-8000-0000000a991e'$$,
    'violates check constraint'));

-- ─── some junto com a conta ─────────────────────────────────────────────────

delete from auth.users where id = '00000000-0000-4000-8000-0000000a991e';

select pg_temp.check_('excluir a conta apaga a linha',
  not exists (select 1 from public.apple_credential
               where user_id = '00000000-0000-4000-8000-0000000a991e'));

rollback;
