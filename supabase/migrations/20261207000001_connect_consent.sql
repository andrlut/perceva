-- migration: 20261207000001_connect_consent.sql
-- purpose: o recibo do aceite LGPD do módulo Conectividades (build 1.5.0).
--
--   O módulo lê, no aparelho, dados de saúde (sono, exercício e passos, pelo
--   Health Connect no Android e pelo Apple Saúde no iPhone) e o tempo de uso
--   dos apps. Na v1 nada disso vem pro servidor: o que vem é só a PROVA do
--   consentimento específico e destacado (LGPD art. 11 I, art. 8º §2º), um
--   escopo por fonte, gravada antes do pedido de permissão do sistema.
--
--   1. connect_consent: uma linha por aceite e por escopo ('health' |
--      'screen_time'). Revogar carimba revoked_at; a linha fica como prova.
--      Vale a única linha sem revoked_at por (pessoa, escopo). Quem escreve
--      são as RPCs abaixo; o app só lê as próprias linhas.
--   2. connect_consent_grant(text, int) / connect_consent_revoke(text): RPCs
--      do app, no molde de ai_consent_grant / ai_consent_revoke.
--
-- affected tables: connect_consent (nova)
-- new rpcs:        connect_consent_grant(text, integer),
--                  connect_consent_revoke(text) — authenticated
-- breaking?        no — tabela e funções novas; nenhum app em circulação as chama.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   trocar o texto da tela de aceite de forma material = subir a versão no
--     app (CONNECT_CONSENT_VERSION em app/lib/api/connectConsent.ts): quem
--     aceitou a versão anterior volta a ver a tela.
--   a fase 2 (agregados diários no servidor, pra IA) pede um aceite NOVO
--     (finalidade nova); não reaproveitar este.

begin;

-- 1. connect_consent ------------------------------------------------------------

create table if not exists public.connect_consent (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  scope       text not null check (scope in ('health', 'screen_time')),
  version     smallint not null check (version >= 1),
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  constraint connect_consent_revoked_after check (revoked_at is null or revoked_at >= granted_at)
);

create unique index if not exists connect_consent_one_active
  on public.connect_consent (user_id, scope) where revoked_at is null;
create index if not exists connect_consent_user_time
  on public.connect_consent (user_id, granted_at desc);

comment on table public.connect_consent is
  'Aceite do módulo Conectividades, por escopo (health | screen_time). Uma linha '
  'por aceite; revogar carimba revoked_at e a linha fica como prova. Escrita só '
  'pelas RPCs connect_consent_*. Os dados lidos ficam no aparelho (v1).';

alter table public.connect_consent enable row level security;

drop policy if exists "connect_consent_self_read" on public.connect_consent;
create policy "connect_consent_self_read" on public.connect_consent
  for select to authenticated using (user_id = auth.uid());

-- O grant padrão do Supabase dá ALL em tabela nova. O app só lê a própria.
revoke all on public.connect_consent from public, anon, authenticated;
grant select on public.connect_consent to authenticated;

-- 2. connect_consent_grant — a pessoa aceita a versão que leu (app) -------------

create or replace function public.connect_consent_grant(p_scope text, p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_current integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_scope is null or p_scope not in ('health', 'screen_time') then
    return jsonb_build_object('ok', false, 'reason', 'bad_scope');
  end if;

  -- O teto só segura lixo; a versão mínima é do app.
  if p_version is null or p_version < 1 or p_version > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'bad_version');
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('connect_consent:' || v_uid::text || ':' || p_scope, 0)
  );

  select version into v_current
    from public.connect_consent
   where user_id = v_uid and scope = p_scope and revoked_at is null;

  if v_current is not null and v_current >= p_version then
    return jsonb_build_object('ok', true, 'version', v_current);
  end if;

  -- Liga-desliga sem fim enche a tabela de prova: teto de 20 aceites em 24 h.
  if (
    select count(*) from public.connect_consent
     where user_id = v_uid and granted_at > now() - interval '24 hours'
  ) >= 20 then
    raise exception 'too many consent changes' using errcode = '54000';
  end if;

  -- Aceite de versão nova encerra o anterior do mesmo escopo.
  update public.connect_consent
     set revoked_at = now()
   where user_id = v_uid and scope = p_scope and revoked_at is null;

  insert into public.connect_consent (user_id, scope, version)
  values (v_uid, p_scope, p_version::smallint);

  return jsonb_build_object('ok', true, 'version', p_version);
end $$;

revoke execute on function public.connect_consent_grant(text, integer) from public, anon;
grant execute on function public.connect_consent_grant(text, integer) to authenticated;

-- 3. connect_consent_revoke — desconectar no app --------------------------------

create or replace function public.connect_consent_revoke(p_scope text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.connect_consent
     set revoked_at = now()
   where user_id = v_uid and scope = p_scope and revoked_at is null;

  return found;
end $$;

revoke execute on function public.connect_consent_revoke(text) from public, anon;
grant execute on function public.connect_consent_revoke(text) to authenticated;

commit;
