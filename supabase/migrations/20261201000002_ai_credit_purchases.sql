-- migration: 20261201000002_ai_credit_purchases.sql
-- purpose: a base do webhook do RevenueCat pros pacotes de créditos de IA
--          (decisões do André, 01/12). Nenhum pacote está à venda ainda.
--
--   1. profile.premium_source ganha 'revenuecat_sandbox': assinatura de teste
--      continua dando Premium, mas um evento de teste nunca mexe no que uma
--      compra real gravou. Nenhuma linha muda aqui.
--   2. app_config `ai` ganha `sandbox_user_ids`, VAZIA: só as contas desta
--      lista recebem créditos de pacote comprado em sandbox (sem cobrança).
--      Precisa ter quem testa os pacotes e a conta da revisão da Apple. Não é
--      a allow_user_ids, que abre a IA.
--   3. ai_credit_purchase: soma o pacote (purchase +N, bucket paid), uma vez
--      por transação da loja.
--   4. ai_credit_purchase_refund: tira o que SOBROU do pacote reembolsado. O
--      que já foi gasto fica por nossa conta, o saldo nunca fica negativo por
--      causa do reembolso e os outros pacotes não são tocados. É um `adjust`,
--      não um `refund`: `refund` devolve um gasto e conta no teto do dia.
--
-- affected tables: profile (check de premium_source), app_config (linha ai),
--                  ai_credit_ledger (comentário)
-- new rpcs:        ai_credit_purchase(uuid, text, integer, boolean),
--                  ai_credit_purchase_refund(uuid, text, boolean) — só o
--                  service_role (a Edge Function revenuecat-webhook);
--                  helper interno _ai_purchase_ref(text, boolean)
-- breaking?        no — só acrescenta. Aplicar ANTES do deploy do webhook: o
--                  novo grava 'revenuecat_sandbox'. O webhook antigo segue
--                  funcionando com ela aplicada.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--   quais pacotes existem e quanto valem: CREDIT_PACKS, na Edge Function.
--   ref = id da transação; em sandbox, 'sandbox:' + id. O reembolso é
--     'refund:' + a ref da compra, e o unique (kind, ref) segura a repetição.
--   os créditos mais antigos são gastos primeiro. Então o saldo é feito dos
--     mais novos: o que sobrou de um pacote é o saldo menos o que entrou
--     depois dele.

begin;

-- 1. premium_source: a assinatura de teste -------------------------------------

alter table public.profile
  drop constraint if exists profile_premium_source_chk;
alter table public.profile
  add constraint profile_premium_source_chk
    check (premium_source in ('manual', 'revenuecat', 'revenuecat_sandbox'));

comment on column public.profile.premium_source is
  'Origin of subscription_tier: manual (Studio/admin grant, and the default), '
  'revenuecat (real store subscription) or revenuecat_sandbox (not confirmed '
  'as real: a test subscription, or a TRANSFER event without an environment). '
  'The revenuecat-webhook never writes or revokes a manual Premium, and a '
  'sandbox event never touches a revenuecat row.';

-- 2. Quem recebe créditos de compra em sandbox (ninguém, por enquanto) ---------

update public.app_config
   set value = jsonb_build_object('sandbox_user_ids', '[]'::jsonb) || value
 where key = 'ai';

comment on table public.ai_credit_ledger is
  'Razão dos créditos de IA (só inserção, só números — nunca texto). '
  'monthly +N free (os créditos do mês, ref <uid>:<AAAA-MM>); purchase +N paid '
  '(pacote, ref = transação da loja, com sandbox: na frente se for de teste); '
  'usage −c no bucket que pagou; refund +c no mesmo bucket; adjust ±N, que com '
  'ref refund:<ref da compra> é o reembolso de um pacote (0 = nada a tirar); '
  'outcome = métricas do cartão (delta 0). Escrita só pelas RPCs ai_*.';

-- A ref da compra no razão. A compra e o reembolso usam esta função: se cada
-- um montasse a sua, o reembolso podia não achar a compra. Null se faltar a
-- transação ou o ambiente. Interna, como as outras _ai_*.
create or replace function public._ai_purchase_ref(p_transaction text, p_sandbox boolean)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_sandbox when true then 'sandbox:' when false then '' end
         || nullif(btrim(p_transaction), '');
$$;

revoke execute on function public._ai_purchase_ref(text, boolean) from public, anon, authenticated;

-- 3. ai_credit_purchase — soma o pacote (service_role) -------------------------
--   credited             somou
--   duplicate            esta transação já tinha sido somada
--   already_refunded     o reembolso chegou antes da compra: não soma
--   sandbox_not_allowed  compra de teste de uma conta fora da lista
--   no_account           a conta não existe mais

create or replace function public.ai_credit_purchase(
  p_user        uuid,
  p_transaction text,
  p_credits     integer,
  p_sandbox     boolean
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text := public._ai_purchase_ref(p_transaction, p_sandbox);
begin
  if p_user is null or v_ref is null or coalesce(p_credits, 0) <= 0 then
    raise exception 'ai_credit_purchase: invalid arguments';
  end if;

  if p_sandbox and not coalesce((
    select value -> 'sandbox_user_ids' ? p_user::text
      from public.app_config where key = 'ai'
  ), false) then
    return 'sandbox_not_allowed';
  end if;

  if not exists (select 1 from public.profile where id = p_user) then
    return 'no_account';
  end if;

  -- As duas travas, sempre nesta ordem: a da transação (compra e reembolso
  -- podem chegar juntos, até com contas diferentes) e a da pessoa, a mesma
  -- do ai_begin.
  perform pg_advisory_xact_lock(hashtextextended('ai_purchase:' || v_ref, 0));
  perform pg_advisory_xact_lock(hashtextextended('ai:' || p_user::text, 0));

  if exists (
    select 1 from public.ai_credit_ledger where kind = 'purchase' and ref = v_ref
  ) then
    return 'duplicate';
  end if;

  if exists (
    select 1 from public.ai_credit_ledger where kind = 'adjust' and ref = 'refund:' || v_ref
  ) then
    return 'already_refunded';
  end if;

  insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket)
  values (p_user, 'purchase', v_ref, p_credits, 'paid');
  return 'credited';
end $$;

revoke execute on function public.ai_credit_purchase(uuid, text, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.ai_credit_purchase(uuid, text, integer, boolean)
  to service_role;

-- 4. ai_credit_purchase_refund — tira o que sobrou do pacote (service_role) ----
-- Quem perde os créditos é quem os recebeu na compra, mesmo que a loja já
-- tenha passado a transação pra outra conta. p_user (quem veio no evento,
-- pode ser null) só serve pra marcar um reembolso que chegou antes da compra.
--   refunded     tirou o que sobrou (pode ser 0)
--   duplicate    este reembolso já tinha sido tratado
--   no_purchase  não há compra com esta transação; se a conta existe, fica
--                a marca que impede a compra atrasada de somar

create or replace function public.ai_credit_purchase_refund(
  p_user        uuid,
  p_transaction text,
  p_sandbox     boolean
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref     text := public._ai_purchase_ref(p_transaction, p_sandbox);
  v_id      bigint;
  v_user    uuid;
  v_credits integer;
  v_balance integer;
  v_later   integer;
begin
  if v_ref is null then
    raise exception 'ai_credit_purchase_refund: invalid arguments';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ai_purchase:' || v_ref, 0));

  if exists (
    select 1 from public.ai_credit_ledger where kind = 'adjust' and ref = 'refund:' || v_ref
  ) then
    return 'duplicate';
  end if;

  select id, user_id, delta into v_id, v_user, v_credits
    from public.ai_credit_ledger
   where kind = 'purchase' and ref = v_ref;

  if v_id is null then
    insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket)
    select p.id, 'adjust', 'refund:' || v_ref, 0, 'paid'
      from public.profile p where p.id = p_user;
    return 'no_purchase';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ai:' || v_user::text, 0));

  select c.paid_left into v_balance from public._ai_credits(v_user, 0) c;

  -- O que entrou depois deste pacote: os pacotes mais novos (menos o que os
  -- reembolsos deles já tiraram) e os créditos dados à mão.
  select coalesce(sum(l.delta + coalesce(r.delta, 0)), 0) into v_later
    from public.ai_credit_ledger l
    left join public.ai_credit_ledger r
      on r.kind = 'adjust' and r.ref = 'refund:' || l.ref
   where l.user_id = v_user
     and l.bucket = 'paid'
     and l.id > v_id
     and (l.kind = 'purchase' or (l.kind = 'adjust' and l.delta > 0));

  insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket)
  values (v_user, 'adjust', 'refund:' || v_ref,
          -greatest(least(v_credits, v_balance - v_later), 0), 'paid');
  return 'refunded';
end $$;

revoke execute on function public.ai_credit_purchase_refund(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.ai_credit_purchase_refund(uuid, text, boolean)
  to service_role;

commit;
