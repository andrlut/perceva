-- Checagens manuais da 20261207000001_ai_credits_for_all.sql: crédito
-- comprado abre a IA pra conta free, os 40 do mês ficam só pro plano do mês,
-- o Resumo da semana (custo 0) segue do Premium e a vitrine nasce fechada.
-- NÃO é migration e NÃO é pgTAP.
--
-- Rodar contra um banco LOCAL que já tenha a migration (nunca na cloud), como
-- superusuário (o `postgres` local não insere em auth.users):
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/ai_credits_for_all.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário usa contas
-- novas e imprime "ok  <cenário>"; o primeiro que falha aborta com o
-- esperado × obtido.

begin;

-- ─── ajudantes ──────────────────────────────────────────────────────────────

create function pg_temp.new_user(p_premium boolean default false) returns uuid
language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role)
  values (v, v || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.profile (id)
  select v where not exists (select 1 from public.profile where id = v);
  if p_premium then
    update public.profile set subscription_tier = 'premium' where id = v;
  end if;
  insert into public.ai_consent (user_id, version) values (v, 1);
  return v;
end $$;

create function pg_temp.buy(p uuid, tx text, n integer) returns text language sql as $$
  select public.ai_credit_purchase(p, tx, n, false);
$$;

-- ai_access como a própria pessoa (auth.uid()), e volta pro superusuário.
create function pg_temp.access_as(p uuid) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p, 'role', 'authenticated')::text, true);
  r := public.ai_access();
  perform set_config('request.jwt.claims', '', true);
  return r;
end $$;

create function pg_temp.eq(name text, got anyelement, want anyelement) returns void
language plpgsql as $$
begin
  if got is distinct from want then
    raise exception 'FALHOU  %: esperado %, obtido %', name, want, got;
  end if;
  raise notice 'ok  %', name;
end $$;

-- ─── a vitrine nasce fechada ────────────────────────────────────────────────

select pg_temp.eq('packs_open existe e vem desligado',
  (select value -> 'packs_open' from public.app_config where key = 'ai'),
  'false'::jsonb);

-- Config conhecida pro resto (a de produção tem premium_open ligado).
update public.app_config
   set value = value || jsonb_build_object(
         'enabled', true, 'premium_open', true, 'credits_per_month', 40,
         'consent_version', 1, 'per_minute', 100, 'per_day', 100,
         'credit_cost', jsonb_build_object('day_voice', 1, 'week', 0),
         'allow_user_ids', '[]'::jsonb, 'packs_open', false)
 where key = 'ai';

-- ─── conta free sem compra: nada muda ───────────────────────────────────────

do $$
declare u uuid := pg_temp.new_user(); r jsonb;
begin
  r := pg_temp.access_as(u);
  perform pg_temp.eq('free sem compra: sem IA', r ->> 'enabled', 'false');
  perform pg_temp.eq('free sem compra: vitrine fechada', r ->> 'packs', 'false');
  perform pg_temp.eq('free sem compra: o aceite segue visível', r ->> 'consent', 'true');
  r := public.ai_begin(u, 'f0-' || u, 'day_voice');
  perform pg_temp.eq('free sem compra: recusa', r ->> 'reason', 'not_allowed');
  perform pg_temp.eq('free sem compra: nada no razão',
    (select count(*) from public.ai_credit_ledger where user_id = u), 0::bigint);

  update public.app_config set value = value || '{"packs_open": true}' where key = 'ai';
  perform pg_temp.eq('vitrine aberta aparece pro free', pg_temp.access_as(u) ->> 'packs', 'true');
  update public.app_config set value = value || '{"enabled": false}' where key = 'ai';
  perform pg_temp.eq('com o kill-switch a vitrine some', pg_temp.access_as(u) ->> 'packs', 'false');
  update public.app_config set value = value || '{"enabled": true, "packs_open": false}' where key = 'ai';
end $$;

-- ─── conta free que comprou ─────────────────────────────────────────────────

do $$
declare u uuid := pg_temp.new_user(); r jsonb;
begin
  perform pg_temp.buy(u, 'F1-' || u, 2);
  r := pg_temp.access_as(u);
  perform pg_temp.eq('free com pacote: tem IA', r ->> 'enabled', 'true');
  perform pg_temp.eq('free com pacote: plano credits', r ->> 'plan', 'credits');
  perform pg_temp.eq('free com pacote: mês = 0', r ->> 'credits_month', '0');
  perform pg_temp.eq('free com pacote: mês restante = 0', r ->> 'credits_month_left', '0');
  perform pg_temp.eq('free com pacote: saldo pago', r ->> 'credits_paid', '2');
  perform pg_temp.eq('free com pacote: total gastável', r ->> 'credits_left', '2');

  r := public.ai_begin(u, 'f1-' || u, 'week');
  perform pg_temp.eq('Resumo da semana (custo 0) é do Premium', r ->> 'reason', 'not_allowed');

  r := public.ai_begin(u, 'f2-' || u, 'day_voice');
  perform pg_temp.eq('Conte seu dia: entra', r ->> 'ok', 'true');
  perform pg_temp.eq('Conte seu dia: plano no retorno', r ->> 'plan', 'credits');
  perform pg_temp.eq('Conte seu dia: sobra 1', r ->> 'credits_left', '1');
  perform pg_temp.eq('o gasto sai do pacote',
    (select bucket from public.ai_credit_ledger where ref = 'f2-' || u), 'paid');
  perform pg_temp.eq('os 40 do mês não são gravados',
    (select count(*) from public.ai_credit_ledger where user_id = u and kind = 'monthly'), 0::bigint);

  r := public.ai_begin(u, 'f3-' || u, 'day_voice');
  perform pg_temp.eq('gasta o último', r ->> 'credits_left', '0');
  r := public.ai_begin(u, 'f4-' || u, 'day_voice');
  perform pg_temp.eq('sem saldo: rate_month', r ->> 'reason', 'rate_month');
  perform pg_temp.eq('sem saldo: plano no retorno', r ->> 'plan', 'credits');
  perform pg_temp.eq('sem saldo: a porta continua', pg_temp.access_as(u) ->> 'enabled', 'true');

  -- o estorno de um envio que falhou volta pro pacote
  perform public.ai_settle('f3-' || u, 'failed', 0, 0, 0, 0, 0, 0);
  perform pg_temp.eq('estorno volta pro pacote', pg_temp.access_as(u) ->> 'credits_paid', '1');
end $$;

-- ─── quem deixou de ser Premium: os 40 trancam, o pacote segue ──────────────

do $$
declare u uuid := pg_temp.new_user(true); r jsonb;
begin
  perform pg_temp.buy(u, 'P1-' || u, 10);
  r := public.ai_begin(u, 'p1-' || u, 'day_voice');
  perform pg_temp.eq('Premium: plano do mês', r ->> 'plan', 'monthly');
  perform pg_temp.eq('Premium: gasta o mês primeiro',
    (select bucket from public.ai_credit_ledger where ref = 'p1-' || u), 'free');
  perform pg_temp.eq('Premium: 39 do mês + 10 do pacote', r ->> 'credits_left', '49');
  r := public.ai_begin(u, 'p2-' || u, 'week');
  perform pg_temp.eq('Premium: Resumo da semana entra', r ->> 'ok', 'true');

  update public.profile set subscription_tier = 'free' where id = u;
  r := pg_temp.access_as(u);
  perform pg_temp.eq('ex-Premium: plano credits', r ->> 'plan', 'credits');
  perform pg_temp.eq('ex-Premium: o que sobrou do mês não conta', r ->> 'credits_left', '10');
  r := public.ai_begin(u, 'p3-' || u, 'day_voice');
  perform pg_temp.eq('ex-Premium: entra', r ->> 'ok', 'true');
  perform pg_temp.eq('ex-Premium: gasta do pacote',
    (select bucket from public.ai_credit_ledger where ref = 'p3-' || u), 'paid');
  r := public.ai_begin(u, 'p4-' || u, 'week');
  perform pg_temp.eq('ex-Premium: Resumo da semana não', r ->> 'reason', 'not_allowed');

  update public.profile set subscription_tier = 'premium' where id = u;
  r := pg_temp.access_as(u);
  perform pg_temp.eq('Premium de volta: plano do mês', r ->> 'plan', 'monthly');
  perform pg_temp.eq('Premium de volta: 39 do mês + 9 do pacote', r ->> 'credits_left', '48');
end $$;

-- ─── reembolso do pacote inteiro: a porta fica, sem saldo ───────────────────

do $$
declare u uuid := pg_temp.new_user(); r jsonb;
begin
  perform pg_temp.buy(u, 'R1-' || u, 5);
  perform public.ai_credit_purchase_refund(u, 'R1-' || u, false);
  r := pg_temp.access_as(u);
  perform pg_temp.eq('reembolsado: plano credits', r ->> 'plan', 'credits');
  perform pg_temp.eq('reembolsado: saldo 0', r ->> 'credits_left', '0');
  r := public.ai_begin(u, 'r1-' || u, 'day_voice');
  perform pg_temp.eq('reembolsado: rate_month', r ->> 'reason', 'rate_month');
end $$;

-- ─── allowlist sem Premium continua no plano do mês ─────────────────────────

do $$
declare u uuid := pg_temp.new_user(); r jsonb;
begin
  update public.app_config
     set value = value || jsonb_build_object('allow_user_ids', jsonb_build_array(u))
   where key = 'ai';
  r := pg_temp.access_as(u);
  perform pg_temp.eq('allowlist: plano do mês', r ->> 'plan', 'monthly');
  perform pg_temp.eq('allowlist: 40 do mês', r ->> 'credits_month', '40');
  update public.app_config set value = value || '{"allow_user_ids": []}' where key = 'ai';
end $$;

-- ─── permissões ─────────────────────────────────────────────────────────────

select pg_temp.eq('_ai_plan fechado pro app',
  has_function_privilege('authenticated', 'public._ai_plan(uuid, jsonb)', 'execute'), false);
select pg_temp.eq('_ai_plan fechado pro anon',
  has_function_privilege('anon', 'public._ai_plan(uuid, jsonb)', 'execute'), false);
select pg_temp.eq('ai_begin segue só do service_role',
  has_function_privilege('authenticated', 'public.ai_begin(uuid, text, text)', 'execute'), false);
select pg_temp.eq('ai_access segue pro app',
  has_function_privilege('authenticated', 'public.ai_access()', 'execute'), true);
select pg_temp.eq('ai_access fechado pro anon',
  has_function_privilege('anon', 'public.ai_access()', 'execute'), false);

rollback;
