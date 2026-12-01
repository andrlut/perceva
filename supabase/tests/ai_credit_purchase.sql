-- Checagens manuais da 20261201000002_ai_credit_purchases.sql: compra de
-- pacote uma vez só, reembolso do que sobrou, sandbox e premium_source. NÃO é
-- migration e NÃO é pgTAP (`supabase test db` não é o runner deste arquivo).
--
-- Rodar contra um banco LOCAL que já tenha a migration (nunca na cloud), como
-- superusuário (o `postgres` local não insere em auth.users):
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/ai_credit_purchase.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário usa contas
-- novas e imprime "ok  <cenário>"; o primeiro que falha aborta com o
-- esperado × obtido.
--
-- Não testa o EXECUTE negado chamando a função: o Postgres local já deu
-- SEGFAULT nesse caso (a cloud não), por isso usa has_function_privilege.

begin;

-- ─── ajudantes ──────────────────────────────────────────────────────────────

create function pg_temp.new_user() returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, aud, role)
  values (v, v || '@example.invalid', 'authenticated', 'authenticated');
  -- no banco completo o gatilho do signup já criou o profile
  insert into public.profile (id)
  select v where not exists (select 1 from public.profile where id = v);
  return v;
end $$;

-- Saldo pago sem o "nunca menor que zero" do _ai_credits, pra pegar negativo.
create function pg_temp.paid(p uuid) returns integer language sql as $$
  select coalesce(sum(delta), 0)::integer from public.ai_credit_ledger
   where user_id = p and bucket = 'paid';
$$;

create function pg_temp.spend(p uuid, n integer) returns void language sql as $$
  insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket, feature, status)
  values (p, 'usage', gen_random_uuid()::text, -n, 'paid', 'day_voice', 'ok');
$$;

create function pg_temp.buy(p uuid, tx text, n integer default 100, sandbox boolean default false)
returns text language sql as $$
  select public.ai_credit_purchase(p, tx, n, sandbox);
$$;

create function pg_temp.refund(p uuid, tx text, sandbox boolean default false)
returns text language sql as $$
  select public.ai_credit_purchase_refund(p, tx, sandbox);
$$;

create function pg_temp.eq(name text, got anyelement, want anyelement) returns void
language plpgsql as $$
begin
  if got is distinct from want then
    raise exception 'FALHOU  %: esperado %, obtido %', name, want, got;
  end if;
  raise notice 'ok  %', name;
end $$;

-- ─── compra ─────────────────────────────────────────────────────────────────

do $$
declare a uuid := pg_temp.new_user(); b uuid := pg_temp.new_user();
begin
  perform pg_temp.eq('compra soma', pg_temp.buy(a, 'T1'), 'credited');
  perform pg_temp.eq('evento repetido não soma', pg_temp.buy(a, 'T1'), 'duplicate');
  perform pg_temp.eq('nem com outra quantidade', pg_temp.buy(a, ' T1 ', 999), 'duplicate');
  perform pg_temp.eq('nem pra outra conta', pg_temp.buy(b, 'T1'), 'duplicate');
  perform pg_temp.eq('outra transação soma', pg_temp.buy(a, 'T2', 300), 'credited');
  perform pg_temp.eq('saldo de quem comprou', pg_temp.paid(a), 400);
  perform pg_temp.eq('saldo da outra conta', pg_temp.paid(b), 0);
  perform pg_temp.eq('linha do razão', (
    select format('%s %s %s', kind, bucket, delta) from public.ai_credit_ledger where ref = 'T2'
  ), 'purchase paid 300');
  perform pg_temp.eq('plano e origem não mudam', (
    select subscription_tier || ' ' || premium_source from public.profile where id = a
  ), 'free manual');
  perform pg_temp.eq('os 40 do mês não mudam', (
    select month_left || ' ' || paid_left from public._ai_credits(a, 40)
  ), '40 400');
  perform pg_temp.eq('conta que não existe', pg_temp.buy(gen_random_uuid(), 'T3'), 'no_account');
end $$;

-- ─── reembolso de um pacote ─────────────────────────────────────────────────

do $$
declare a uuid := pg_temp.new_user(); b uuid := pg_temp.new_user();
begin
  perform pg_temp.buy(a, 'R1');
  perform pg_temp.eq('reembolso sem gasto', pg_temp.refund(a, 'R1'), 'refunded');
  perform pg_temp.eq('tira o pacote todo', pg_temp.paid(a), 0);
  perform pg_temp.buy(a, 'R2');
  perform pg_temp.eq('reembolso repetido', pg_temp.refund(a, 'R1'), 'duplicate');
  perform pg_temp.eq('compra repetida depois do reembolso', pg_temp.buy(a, 'R1'), 'duplicate');
  perform pg_temp.eq('nenhum dos dois muda o saldo', pg_temp.paid(a), 100);

  perform pg_temp.spend(a, 30);
  perform pg_temp.eq('reembolso com 30 gastos', pg_temp.refund(a, 'R2'), 'refunded');
  perform pg_temp.eq('tira os 70 que sobraram', pg_temp.paid(a), 0);

  perform pg_temp.buy(a, 'R3');
  perform pg_temp.spend(a, 100);
  perform pg_temp.eq('reembolso com tudo gasto', pg_temp.refund(a, 'R3'), 'refunded');
  perform pg_temp.eq('não fica negativo', pg_temp.paid(a), 0);
  perform pg_temp.buy(a, 'R4');
  perform pg_temp.eq('a próxima compra entra inteira', pg_temp.paid(a), 100);

  -- a loja passou a transação pra outra conta
  perform pg_temp.buy(b, 'R5');
  perform pg_temp.eq('reembolso com outra conta no evento', pg_temp.refund(b, 'R4'), 'refunded');
  perform pg_temp.eq('tira de quem recebeu', pg_temp.paid(a), 0);
  perform pg_temp.eq('e não de quem veio no evento', pg_temp.paid(b), 100);
  perform pg_temp.eq('reembolso sem conta no evento', pg_temp.refund(null, 'R5'), 'refunded');
  perform pg_temp.eq('também acha a compra', pg_temp.paid(b), 0);
end $$;

-- ─── mais de um pacote: os outros não são tocados ───────────────────────────

do $$
declare u uuid;
begin
  u := pg_temp.new_user();
  perform pg_temp.buy(u, 'M1'); perform pg_temp.spend(u, 100); perform pg_temp.buy(u, 'M2');
  perform pg_temp.refund(u, 'M1');
  perform pg_temp.eq('reembolso do antigo, já gasto, não come o novo', pg_temp.paid(u), 100);
  perform pg_temp.refund(u, 'M2');
  perform pg_temp.eq('e o novo ainda pode ser reembolsado', pg_temp.paid(u), 0);

  u := pg_temp.new_user();
  perform pg_temp.buy(u, 'M3'); perform pg_temp.spend(u, 30); perform pg_temp.buy(u, 'M4', 300);
  perform pg_temp.refund(u, 'M3');
  perform pg_temp.eq('antigo com 30 gastos: tira 70', pg_temp.paid(u), 300);
  perform pg_temp.spend(u, 50);
  perform pg_temp.refund(u, 'M4');
  perform pg_temp.eq('novo com 50 gastos: tira 250', pg_temp.paid(u), 0);

  u := pg_temp.new_user();
  perform pg_temp.buy(u, 'M5'); perform pg_temp.buy(u, 'M6'); perform pg_temp.spend(u, 30);
  perform pg_temp.refund(u, 'M6');
  perform pg_temp.eq('novo primeiro: tira os 100 dele', pg_temp.paid(u), 70);
  perform pg_temp.buy(u, 'M7', 10);
  perform pg_temp.refund(u, 'M5');
  perform pg_temp.eq('depois o antigo: tira 70 e deixa o mais novo', pg_temp.paid(u), 10);

  u := pg_temp.new_user();
  perform pg_temp.buy(u, 'M8'); perform pg_temp.buy(u, 'M9'); perform pg_temp.spend(u, 130);
  perform pg_temp.refund(u, 'M9');
  perform pg_temp.refund(u, 'M8');
  perform pg_temp.eq('gasto que atravessa dois pacotes', pg_temp.paid(u), 0);
  perform pg_temp.eq('tira só os 70 que sobraram', (
    select sum(delta)::integer from public.ai_credit_ledger
     where user_id = u and kind = 'adjust'
  ), -70);

  u := pg_temp.new_user();
  perform pg_temp.buy(u, 'M10'); perform pg_temp.spend(u, 100);
  insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket)
  values (u, 'adjust', 'presente-' || u, 20, 'paid');
  perform pg_temp.refund(u, 'M10');
  perform pg_temp.eq('créditos dados à mão depois ficam', pg_temp.paid(u), 20);
end $$;

-- ─── reembolso antes da compra ──────────────────────────────────────────────

do $$
declare a uuid := pg_temp.new_user(); b uuid := pg_temp.new_user();
begin
  perform pg_temp.eq('reembolso chega antes', pg_temp.refund(a, 'O1'), 'no_purchase');
  perform pg_temp.eq('a compra atrasada não soma', pg_temp.buy(b, 'O1'), 'already_refunded');
  perform pg_temp.eq('saldos seguem zerados', pg_temp.paid(a) + pg_temp.paid(b), 0);
  perform pg_temp.eq('e o reembolso repetido', pg_temp.refund(a, 'O1'), 'duplicate');
  perform pg_temp.eq('sem conta no evento', pg_temp.refund(null, 'O2'), 'no_purchase');
  perform pg_temp.eq('conta que não existe', pg_temp.refund(gen_random_uuid(), 'O2'), 'no_purchase');
  perform pg_temp.eq('sem conta não grava nada', (
    select count(*)::integer from public.ai_credit_ledger where ref = 'refund:O2'
  ), 0);
end $$;

-- ─── sandbox ────────────────────────────────────────────────────────────────

do $$
declare t uuid := pg_temp.new_user(); x uuid := pg_temp.new_user();
begin
  perform pg_temp.eq('a lista nasce vazia', (
    select value -> 'sandbox_user_ids' from public.app_config where key = 'ai'
  ), '[]'::jsonb);
  update public.app_config
     set value = value || jsonb_build_object('allow_user_ids', jsonb_build_array(x))
   where key = 'ai';
  perform pg_temp.eq('fora da lista não soma', pg_temp.buy(t, 'S1', 100, true), 'sandbox_not_allowed');
  perform pg_temp.eq('a allowlist da IA não vale', pg_temp.buy(x, 'S1', 100, true), 'sandbox_not_allowed');
  perform pg_temp.eq('nada foi gravado', (
    select count(*)::integer from public.ai_credit_ledger where user_id in (t, x)
  ), 0);

  update public.app_config
     set value = value || jsonb_build_object('sandbox_user_ids', jsonb_build_array(t))
   where key = 'ai';
  perform pg_temp.eq('na lista soma', pg_temp.buy(t, 'S1', 100, true), 'credited');
  perform pg_temp.eq('repetida não', pg_temp.buy(t, 'S1', 100, true), 'duplicate');
  perform pg_temp.eq('compra real com o mesmo id é outra', pg_temp.buy(t, 'S1', 300), 'credited');
  perform pg_temp.eq('as refs mostram qual é de teste', (
    select string_agg(ref, ' ' order by id) from public.ai_credit_ledger where user_id = t
  ), 'sandbox:S1 S1');
  perform pg_temp.eq('reembolso de teste', pg_temp.refund(t, 'S1', true), 'refunded');
  perform pg_temp.eq('não toca na compra real', pg_temp.paid(t), 300);
  update public.app_config
     set value = value - 'sandbox_user_ids' where key = 'ai';
  perform pg_temp.eq('sem a chave, ninguém', pg_temp.buy(t, 'S2', 100, true), 'sandbox_not_allowed');
end $$;

-- ─── o gasto de verdade (ai_begin) com saldo pago e depois do reembolso ─────

do $$
declare u uuid := pg_temp.new_user(); r jsonb;
begin
  update public.app_config
     set value = value || jsonb_build_object(
           'enabled', true, 'premium_open', false, 'credits_per_month', 1,
           'consent_version', 1, 'allow_user_ids', jsonb_build_array(u))
   where key = 'ai';
  insert into public.ai_consent (user_id, version) values (u, 1);
  perform pg_temp.buy(u, 'B1', 2);

  r := public.ai_begin(u, 'req1-' || u, 'day_voice');
  perform pg_temp.eq('1º gasto sai do mês', pg_temp.paid(u), 2);
  r := public.ai_begin(u, 'req2-' || u, 'day_voice');
  perform pg_temp.eq('2º gasto sai do pacote', pg_temp.paid(u), 1);
  perform pg_temp.refund(u, 'B1');
  perform pg_temp.eq('reembolso tira o que sobrou', pg_temp.paid(u), 0);
  r := public.ai_begin(u, 'req3-' || u, 'day_voice');
  perform pg_temp.eq('sem saldo, recusa', r ->> 'reason', 'rate_month');

  perform pg_temp.buy(u, 'B2', 5);
  r := public.ai_begin(u, 'req4-' || u, 'day_voice');
  perform pg_temp.eq('a nova compra vale inteira', r ->> 'credits_left', '4');
  perform pg_temp.eq('o reembolso não conta no teto do dia', r ->> 'used_today', '3');
end $$;

-- ─── argumentos, permissões e premium_source ────────────────────────────────

do $$
declare u uuid := pg_temp.new_user(); v_call text; v_raised boolean; v_fn text;
begin
  foreach v_call in array array[
    format('select public.ai_credit_purchase(null, %L, 100, false)', 'X'),
    format('select public.ai_credit_purchase(%L, null, 100, false)', u),
    format('select public.ai_credit_purchase(%L, %L, 100, false)', u, '  '),
    format('select public.ai_credit_purchase(%L, %L, 0, false)', u, 'X'),
    format('select public.ai_credit_purchase(%L, %L, -5, false)', u, 'X'),
    format('select public.ai_credit_purchase(%L, %L, null, false)', u, 'X'),
    format('select public.ai_credit_purchase(%L, %L, 100, null)', u, 'X'),
    format('select public.ai_credit_purchase_refund(%L, %L, false)', u, ' '),
    format('select public.ai_credit_purchase_refund(%L, %L, null)', u, 'X')
  ] loop
    v_raised := false;
    begin
      execute v_call;
    exception when raise_exception then
      v_raised := true;
    end;
    perform pg_temp.eq('recusa ' || replace(v_call, u::text, '<conta>'), v_raised, true);
  end loop;

  foreach v_fn in array array[
    'public.ai_credit_purchase(uuid, text, integer, boolean)',
    'public.ai_credit_purchase_refund(uuid, text, boolean)'
  ] loop
    perform pg_temp.eq('quem executa ' || v_fn, concat_ws(' ',
      has_function_privilege('anon', v_fn, 'execute'),
      has_function_privilege('authenticated', v_fn, 'execute'),
      has_function_privilege('service_role', v_fn, 'execute')
    ), 'f f t');
  end loop;

  update public.profile
     set subscription_tier = 'premium', premium_source = 'revenuecat_sandbox' where id = u;
  perform pg_temp.eq('premium_source aceita sandbox', (
    select premium_source from public.profile where id = u
  ), 'revenuecat_sandbox');
  v_raised := false;
  begin
    update public.profile set premium_source = 'outra' where id = u;
  exception when check_violation then
    v_raised := true;
  end;
  perform pg_temp.eq('e recusa qualquer outra', v_raised, true);
end $$;

rollback;
