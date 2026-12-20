-- migration: 20261219000005_apple_credential.sql
-- purpose: guardar, por conta, o refresh token do Sign in with Apple, para a
--          função delete-account revogar a autorização na Apple antes de
--          excluir a conta (App Store Review Guideline 5.1.1(v); Apple
--          TN3194). O Supabase Auth não guarda token nenhum da Apple: ele só
--          confere o identity token na entrada.
--
-- affected tables: apple_credential (nova)
-- new rpcs:        none
-- breaking?        no — tabela nova; nenhum cliente lê ou escreve nela.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--   - Quem escreve: a Edge Function apple-credential (service_role), logo
--     depois de cada entrada com a Apple. Uma linha por conta; a entrada mais
--     nova substitui a anterior.
--   - Quem lê: a Edge Function delete-account (service_role), uma vez, antes
--     de excluir.
--   - Sem policy de propósito, e com os privilégios dos papéis de cliente
--     revogados: anon e authenticated não leem, não escrevem e não enxergam a
--     tabela pela API.
--   - O token fica em texto: sozinho ele não serve para nada, porque renovar
--     e revogar exigem o client secret assinado com a chave .p8, que só existe
--     nos segredos das funções.
--   - A linha some junto com a conta (on delete cascade a partir de
--     auth.users), por isso a revogação roda ANTES da exclusão.
--   - client_id é o App ID (bundle id) que pediu a autorização. A revogação
--     tem que usar o mesmo. Um bundle id novo exige uma migration nova que
--     troque esta checagem.

begin;

create table if not exists public.apple_credential (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  apple_sub     text not null check (char_length(apple_sub) between 1 and 255),
  client_id     text not null check (client_id in ('perceva.app', 'perceva.app.dev')),
  refresh_token text not null check (char_length(refresh_token) between 1 and 4096),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.apple_credential is
  'Refresh token do Sign in with Apple, um por conta. Só as Edge Functions (service_role) leem e escrevem. Serve para revogar a autorização na Apple quando a conta é excluída.';

alter table public.apple_credential enable row level security;
-- sem policy de propósito: nenhum papel de cliente lê ou escreve

revoke all on public.apple_credential from public, anon, authenticated;
grant select, insert, update, delete on public.apple_credential to service_role;

drop trigger if exists apple_credential_touch_updated_at on public.apple_credential;
create trigger apple_credential_touch_updated_at
  before update on public.apple_credential
  for each row execute function public.touch_updated_at();

commit;
