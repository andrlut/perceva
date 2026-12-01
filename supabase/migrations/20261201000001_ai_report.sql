-- migration: 20261201000001_ai_report.sql
-- purpose: denúncia do conteúdo da IA sem sair do app (Conte seu dia e
--          Resumo da semana). SEM TEXTO: nem o relato, nem notas, nem o que a
--          IA escreveu. Só o motivo (lista fechada) e o código do pedido, que
--          já existe no razão de créditos (que também só tem números).
--
--   1. ai_report: uma linha por pessoa e pedido (denunciar de novo troca o
--      motivo). O app não lê nem escreve na tabela: só pela RPC.
--   2. ai_report_create(motivo, pedido, semana): confere que o pedido é da
--      pessoa e deu certo. O Resumo manda a semana, e o servidor acha o pedido.
--   3. Apaga sozinho depois de 180 dias (pg_cron, todo dia). Excluir a conta
--      apaga antes (cascade).
--   4. Trava do Resumo (#607) nas observações escritas ANTES dela: o pedido
--      delas não leva a semana no código, então apagar e gerar de novo
--      passava. Põe a semana no código, o mesmo formato de hoje.
--
-- affected tables: ai_report (nova); ai_credit_ledger e week_insight (só o
--                  código `ref` das observações anteriores à #607)
-- new rpcs:        ai_report_create(text, text, date) — authenticated
-- breaking?        no

begin;

-- 1. ai_report -------------------------------------------------------------------

create table if not exists public.ai_report (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  ref         text not null,
  feature     text not null check (feature in ('day_voice', 'week')),
  reason      text not null check (reason in ('offensive', 'wrong', 'harmful', 'other')),
  created_at  timestamptz not null default now(),
  unique (user_id, ref)
);

create index if not exists ai_report_created on public.ai_report (created_at);

comment on table public.ai_report is
  'Denúncia do conteúdo da IA: motivo e código do pedido, nunca texto. '
  'Escrita só pela RPC ai_report_create; some em 180 dias (pg_cron).';

alter table public.ai_report enable row level security;
-- Sem policy de propósito: o app não lê. O grant padrão do Supabase dá ALL.
revoke all on public.ai_report from public, anon, authenticated;

-- 2. ai_report_create ------------------------------------------------------------

create or replace function public.ai_report_create(
  p_reason text,
  p_ref    text default null,
  p_week   date default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_ref     text := p_ref;
  v_feature text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_reason is null or p_reason not in ('offensive', 'wrong', 'harmful', 'other')
     or (p_ref is null) = (p_week is null) then
    return jsonb_build_object('ok', false, 'reason', 'bad_request');
  end if;

  if p_week is not null then
    select w.ref into v_ref
      from public.week_insight w
     where w.character_id = v_uid and w.week_start = p_week;
  end if;

  -- Só pedido próprio que deu certo: ninguém denuncia o pedido de outra conta
  -- nem enche a tabela com códigos inventados.
  select l.feature into v_feature
    from public.ai_credit_ledger l
   where l.kind = 'usage' and l.ref = v_ref
     and l.user_id = v_uid and l.status = 'ok'
     and l.feature in ('day_voice', 'week');
  if v_feature is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  insert into public.ai_report (user_id, ref, feature, reason)
  values (v_uid, v_ref, v_feature, p_reason)
  on conflict (user_id, ref) do update
    set reason = excluded.reason, created_at = now();

  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.ai_report_create(text, text, date) from public, anon;
grant execute on function public.ai_report_create(text, text, date) to authenticated;

-- 3. Some em 180 dias --------------------------------------------------------------

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'ai-report-purge',
  '17 6 * * *',
  $$delete from public.ai_report where created_at < now() - interval '180 days'$$
);

-- 4. A trava do #607 nas observações anteriores a ela -----------------------------

update public.ai_credit_ledger l
   set ref = 'week:' || w.week_start || ':' || w.ref
  from public.week_insight w
 where l.kind = 'usage' and l.feature = 'week' and l.status = 'ok'
   and l.user_id = w.character_id and l.ref = w.ref
   and w.ref not like 'week:%';

update public.week_insight
   set ref = 'week:' || week_start || ':' || ref
 where ref not like 'week:%';

commit;
