-- migration: 20261207000001_ai_credits_for_all.sql
-- purpose: crédito comprado abre a IA pra qualquer conta (decisão do André,
--          07/12: pacotes de 10 créditos por R$ 2,99 e 25 por R$ 4,99, pra
--          todos, free inclusive; crédito comprado não vence). Nada vai à
--          venda com esta migration: a vitrine depende de `packs_open`, que
--          nasce DESLIGADO.
--
--   1. app_config `ai` ganha `packs_open` (false). Ligado, o app mostra a
--      compra de pacotes (ai_access.packs). Não mexe no que o webhook soma:
--      uma compra feita é sempre creditada.
--   2. _ai_plan: de onde vem a IA desta conta.
--        'monthly'  os 40 do mês (Premium com premium_open, ou a allowlist),
--                   e depois o saldo comprado, como hoje.
--        'credits'  sem os 40, mas já recebeu crédito pago (pacote, ou
--                   crédito dado à mão no bucket paid): o free que comprou,
--                   ou quem deixou de ser Premium e ainda tem pacote (antes
--                   ele perdia o acesso ao que pagou). Vale mesmo com o
--                   saldo zerado: a porta continua e a recusa é
--                   `rate_month`, onde o app oferece mais créditos.
--        null       sem IA.
--   3. ai_begin: a porta é o plano. No plano 'credits':
--        - os 40 do mês ficam TRANCADOS: o grant do mês não é gravado e o
--          que sobrou de um mês de Premium não é gasto;
--        - função de custo 0 (o Resumo da semana) é benefício do Premium:
--          recusa `not_allowed` antes de gastar qualquer coisa;
--        - o gasto sai só do bucket `paid`; sem saldo, `rate_month`.
--      O resto é igual: aceite, 6/min, 30/dia, teto global em US$, a trava
--      por pessoa.
--      Uma conta no plano 'credits' com o saldo zerado recebe `rate_month`
--      (e não `not_allowed`), igual ao Premium sem crédito.
--   4. ai_access: devolve `plan` e `packs`. Sem plano, `packs` também vem,
--      pra conta free saber se pode comprar. No plano 'credits' o mês vale 0
--      (`credits_month` 0, `credits_month_left` 0).
--
-- affected tables: app_config (linha ai)
-- new rpcs:        none — ai_begin e ai_access trocam de corpo (mesmas
--                  assinaturas e tipos); helper interno _ai_plan
-- breaking?        no — pra quem já tem a IA (Premium, allowlist) nada muda.
--                  Uma conta sem Premium só entra com saldo comprado, e hoje
--                  nenhuma tem (nada foi vendido). O app da loja não lê
--                  `plan` nem `packs`.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--   ai_settle não muda: o estorno volta pro bucket que pagou.
--   o plano é lido antes da trava da pessoa; o saldo é conferido de novo
--     depois dela, então dois envios juntos não gastam o mesmo crédito.
--   abrir a venda = `update app_config set value = value || '{"packs_open":
--     true}' where key = 'ai'`, SÓ depois da checagem do webhook estar no ar
--     e dos produtos existirem nas lojas.

begin;

-- 1. app_config: a vitrine nasce fechada (o que já está lá fica) --------------

update public.app_config
   set value = jsonb_build_object('packs_open', false) || value
 where key = 'ai';

-- 2. _ai_plan — de onde vem a IA desta conta -----------------------------------
-- SECURITY INVOKER, como os outros _ai_*: só roda de dentro das definer.

create or replace function public._ai_plan(p_user uuid, p_cfg jsonb)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when public._ai_entitled(p_user, p_cfg) then 'monthly'
    when p_cfg is not null
     and coalesce((p_cfg ->> 'enabled')::boolean, false)
     and exists (
       select 1 from public.ai_credit_ledger l
        where l.user_id = p_user
          and l.bucket = 'paid'
          and l.kind in ('purchase', 'adjust')
          and l.delta > 0
     )
      then 'credits'
  end;
$$;

revoke execute on function public._ai_plan(uuid, jsonb) from public, anon, authenticated;

-- 3. ai_begin — a porta é o plano (service_role) --------------------------------

create or replace function public.ai_begin(
  p_user    uuid,
  p_ref     text,
  p_feature text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg         jsonb;
  v_plan        text;
  v_per_minute  integer;
  v_per_day     integer;
  v_per_month   integer;
  v_cost        integer;
  v_consent_req integer;
  v_consent     integer;
  v_cap_micros  bigint;
  v_day_start   timestamptz := public._ai_day_start();
  v_minute      integer;
  v_used        integer;
  v_attempts    integer;
  v_usd         bigint;
  v_total       integer;
  v_month_left  integer;
  v_paid_left   integer;
  v_bucket      text;
begin
  if p_user is null or coalesce(btrim(p_ref), '') = '' then
    raise exception 'ai_begin: user and ref are required';
  end if;

  select value into v_cfg from public.app_config where key = 'ai';
  if v_cfg is null or not coalesce((v_cfg ->> 'enabled')::boolean, false) then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  v_per_minute  := coalesce((v_cfg ->> 'per_minute')::integer, 6);
  v_per_day     := coalesce((v_cfg ->> 'per_day')::integer, 30);
  v_per_month   := greatest(coalesce((v_cfg ->> 'credits_per_month')::integer, 40), 0);
  v_cost        := greatest(coalesce((v_cfg -> 'credit_cost' ->> p_feature)::integer, 1), 0);
  v_consent_req := coalesce((v_cfg ->> 'consent_version')::integer, 1);
  v_cap_micros  := round(coalesce((v_cfg ->> 'daily_usd_cap')::numeric, 2) * 1000000);

  v_plan := public._ai_plan(p_user, v_cfg);
  -- Sem plano, ou crédito comprado tentando uma função que não cobra (o
  -- Resumo da semana): isso é do Premium.
  if v_plan is null or (v_plan = 'credits' and v_cost = 0) then
    return jsonb_build_object('ok', false, 'reason', 'not_allowed');
  end if;

  -- Pedidos simultâneos da mesma pessoa entram em fila aqui: sem isso, dois
  -- toques no mesmo segundo liam o mesmo saldo e gastavam o mesmo crédito.
  perform pg_advisory_xact_lock(hashtextextended('ai:' || p_user::text, 0));

  -- Sem aceite vigente (ou aceite de uma versão anterior do texto), nada sai
  -- daqui pro modelo: o que a pessoa conta do dia é dado de saúde.
  v_consent := public._ai_consent_version(p_user);
  if v_consent is null or v_consent < v_consent_req then
    return jsonb_build_object('ok', false, 'reason', 'no_consent',
                              'consent_version', v_consent_req);
  end if;

  select count(*) into v_minute
    from public.ai_credit_ledger
   where user_id = p_user and kind = 'usage'
     and created_at > now() - interval '1 minute';
  if v_minute >= v_per_minute then
    return jsonb_build_object('ok', false, 'reason', 'rate_minute');
  end if;

  -- Teto do dia = créditos gastos e não devolvidos hoje (usage −c, refund +c).
  select coalesce(-sum(delta), 0), count(*) filter (where kind = 'usage')
    into v_used, v_attempts
    from public.ai_credit_ledger
   where user_id = p_user and kind in ('usage', 'refund')
     and created_at >= v_day_start;
  if v_used >= v_per_day then
    return jsonb_build_object('ok', false, 'reason', 'rate_day',
                              'used_today', v_used, 'per_day', v_per_day);
  end if;
  -- Falha não gasta crédito, mas custa: tentativas têm teto próprio.
  if v_attempts >= v_per_day * 3 then
    return jsonb_build_object('ok', false, 'reason', 'rate_day',
                              'used_today', v_used, 'per_day', v_per_day);
  end if;

  -- O saldo. O grant do mês só é gravado pro plano do mês, e só quando há
  -- gasto de verdade.
  if v_cost > 0 and v_plan = 'monthly' then
    insert into public.ai_credit_ledger (user_id, kind, ref, delta, bucket)
    values (p_user, 'monthly', p_user::text || ':' || public._ai_month_key(), v_per_month, 'free')
    on conflict (kind, ref) do nothing;
  end if;

  select c.month_total, c.month_left, c.paid_left
    into v_total, v_month_left, v_paid_left
    from public._ai_credits(p_user, case when v_plan = 'monthly' then v_per_month else 0 end) c;

  -- A trava dos 40: fora do plano do mês, o mês não existe (nem o que sobrou
  -- de quando a conta era Premium).
  if v_plan <> 'monthly' then
    v_total := 0;
    v_month_left := 0;
  end if;

  if v_cost > 0 then
    if v_month_left >= v_cost then
      v_bucket := 'free';
    elsif v_paid_left >= v_cost then
      v_bucket := 'paid';
    else
      -- Sem crédito. `rate_month` é a recusa que o app já sabe mostrar.
      return jsonb_build_object('ok', false, 'reason', 'rate_month',
                                'used_month', greatest(v_total - v_month_left, 0),
                                'per_month', v_total,
                                'credits_left', v_month_left + v_paid_left,
                                'credits_month', v_total,
                                'cost', v_cost,
                                'plan', v_plan);
    end if;
  end if;

  -- Teto global do dia, somado no razão (todas as pessoas).
  select coalesce(sum(cost_usd_micros), 0) into v_usd
    from public.ai_credit_ledger
   where kind = 'usage' and created_at >= v_day_start;
  if v_usd >= v_cap_micros then
    return jsonb_build_object('ok', false, 'reason', 'budget');
  end if;

  insert into public.ai_credit_ledger
    (user_id, kind, ref, delta, bucket, feature, status, model)
  values
    (p_user, 'usage', p_ref, -v_cost, v_bucket, p_feature, 'pending', v_cfg ->> 'model');

  if v_bucket = 'free' then
    v_month_left := v_month_left - v_cost;
  elsif v_bucket = 'paid' then
    v_paid_left := v_paid_left - v_cost;
  end if;

  return jsonb_build_object(
    'ok', true,
    'model', coalesce(v_cfg ->> 'model', 'claude-haiku-5-5'),
    'max_chars', coalesce((v_cfg ->> 'max_chars')::integer, 1500),
    'cost', v_cost,
    'plan', v_plan,
    'used_today', v_used + v_cost,
    'per_day', v_per_day,
    'used_month', greatest(v_total - v_month_left, 0),
    'per_month', v_total,
    'credits_left', v_month_left + v_paid_left,
    'credits_month', v_total
  );
end $$;

revoke execute on function public.ai_begin(uuid, text, text) from public, anon, authenticated;
grant execute on function public.ai_begin(uuid, text, text) to service_role;

-- 4. ai_access — o plano, a vitrine e o saldo (app) ------------------------------

create or replace function public.ai_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid         uuid := auth.uid();
  v_cfg         jsonb;
  v_plan        text;
  v_packs       boolean;
  v_per_day     integer;
  v_per_month   integer;
  v_consent_req integer;
  v_consent     integer;
  v_used        integer;
  v_total       integer;
  v_month_left  integer;
  v_paid_left   integer;
begin
  if v_uid is null then
    return jsonb_build_object('enabled', false);
  end if;

  select value into v_cfg from public.app_config where key = 'ai';
  v_consent_req := coalesce((v_cfg ->> 'consent_version')::integer, 1);
  v_consent := public._ai_consent_version(v_uid);
  -- A vitrine só aparece com a IA ligada: com o kill-switch, nada a vender.
  v_packs := coalesce((v_cfg ->> 'enabled')::boolean, false)
         and coalesce((v_cfg ->> 'packs_open')::boolean, false);
  v_plan := public._ai_plan(v_uid, v_cfg);

  if v_plan is null then
    -- O aceite segue visível: revogar em Ajustes não pode depender da IA
    -- estar ligada pra esta conta (nem de ela ainda ser Premium).
    return jsonb_build_object('enabled', false,
                              'consent', v_consent is not null,
                              'packs', v_packs);
  end if;

  v_per_day   := coalesce((v_cfg ->> 'per_day')::integer, 30);
  v_per_month := case when v_plan = 'monthly'
                      then greatest(coalesce((v_cfg ->> 'credits_per_month')::integer, 40), 0)
                      else 0 end;
  select coalesce(-sum(delta), 0) into v_used
    from public.ai_credit_ledger
   where user_id = v_uid and kind in ('usage', 'refund')
     and created_at >= public._ai_day_start();

  select c.month_total, c.month_left, c.paid_left
    into v_total, v_month_left, v_paid_left
    from public._ai_credits(v_uid, v_per_month) c;

  -- A trava dos 40, igual ao ai_begin.
  if v_plan <> 'monthly' then
    v_total := 0;
    v_month_left := 0;
  end if;

  return jsonb_build_object(
    'enabled', true,
    'plan', v_plan,
    'packs', v_packs,
    'consent', v_consent is not null and v_consent >= v_consent_req,
    'consent_version', v_consent_req,
    'used_today', greatest(v_used, 0),
    'per_day', v_per_day,
    -- Em créditos desde 20261125000001 (o app da loja lê estes dois).
    'used_month', greatest(v_total - v_month_left, 0),
    'per_month', v_total,
    'credits_left', v_month_left + v_paid_left,
    'credits_month', v_total,
    'credits_month_left', v_month_left,
    'credits_paid', v_paid_left,
    'credit_cost', coalesce(v_cfg -> 'credit_cost', '{}'::jsonb),
    'renews_on', ((date_trunc('month', now() at time zone 'America/Sao_Paulo')
                   + interval '1 month')::date),
    'max_chars', coalesce((v_cfg ->> 'max_chars')::integer, 1500)
  );
end $$;

revoke execute on function public.ai_access() from public, anon;
grant execute on function public.ai_access() to authenticated;

commit;
