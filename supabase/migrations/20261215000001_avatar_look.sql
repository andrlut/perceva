-- migration: 20261215000001_avatar_look.sql
-- purpose: o boneco da pessoa passa a ficar na CONTA (até aqui ficava só no
--          aparelho, no Perceva Dev). Decisão do André, 15/12: guardar as
--          escolhas no servidor, conferir o Premium no servidor e ligar por
--          conta (primeiro ele e o Artur; ninguém vê nada até ligar).
--
--   1. O catálogo do boneco, só do servidor: avatar_catalog_version (a versão
--      vigente é a maior), avatar_catalog_field (os campos de cabeca e corpo,
--      a versão em que cada um nasceu e a em que saiu) e avatar_catalog_option
--      (os ids válidos de cada campo, quais são Premium e a versão em que
--      saíram). O conteúdo é GERADO do catalogo.ts do editor por
--      supabase/tests/avatar_catalog_check.mjs (--emit) e conferido pelo mesmo
--      script; nunca digitado à mão. Cada bloco é o retrato inteiro de uma
--      versão: grava o que tem e aposenta (retired_in) o que não tem. Catálogo
--      novo (v4) = o bloco novo numa migration nova, sem tocar nas funções.
--   2. avatar_look: uma linha por conta, com o look (o Boneco do catalogo.ts:
--      {v, cabeca, corpo}), a hora em que a pessoa salvou (saved_at, do
--      aparelho, nunca no futuro) e a versão do catálogo do servidor na hora
--      de gravar. O app só LÊ a própria linha; escrever é só pela set_avatar.
--   3. app_config: a leitura do app passa a ser uma lista do que MOSTRAR (a
--      versão de cada loja). A linha nova `avatar` = {enabled, open,
--      allow_user_ids} é o interruptor: nasce ligada, fechada (open = false)
--      e com as contas que já têm a IA liberada à mão (a allow_user_ids da
--      linha `ai`, copiada agora).
--   4. avatar_access(): {enabled}. enabled = enabled E (open OU a conta na
--      allow_user_ids). É o que o app lê pra mostrar o boneco.
--   5. set_avatar(jsonb, timestamptz): confere e grava. Recusas (message
--      exata, hint 'avatar'):
--        avatar_off        a conta não tem o boneco ligado
--        avatar_invalid    não é um look daquela versão do catálogo: forma,
--                          campo ou id desconhecido (ou aposentado), campo
--                          faltando, v fora de 1..versão do servidor, tipo
--                          errado, > 8 KB
--        premium_required  quem não é Premium vestindo uma peça Premium que
--                          não estava NAQUELE campo no look salvo (o que já
--                          veste fica; tirar é livre; vestir outra pede o
--                          Premium)
--
-- affected tables: avatar_look (nova), avatar_catalog_version,
--                  avatar_catalog_field, avatar_catalog_option (novas, só do
--                  servidor), app_config (linha avatar + policy de leitura)
-- new rpcs:        avatar_access(), set_avatar(jsonb, timestamptz) — authenticated
-- breaking?        no — tabelas e funções novas; nenhum app em circulação as
--                  chama. Todo app em circulação lê do app_config só
--                  android_release / ios_release (lib/api/appConfig.ts), que
--                  seguem na lista.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   o `v` gravado é o do PRÓPRIO look (a versão da página que salvou), não o
--     do servidor. A página recusa look de versão maior que a dela
--     ("mais-nova"); se o servidor carimbasse a versão dele, o catálogo v4 no
--     servidor faria toda página v3 recusar o próprio boneco até o app
--     atualizar. A versão do servidor fica em catalog_version.
--   o look gravado é refeito pelo servidor: só os campos que a versão do look
--     conhece, cada um com um id do catálogo. Nada do cliente entra além disso.
--   as escolhas de inclusão (braços e pernas: catalogo.ts MEMBROS_DO_CORPO)
--     ficam só no aparelho: a conta guarda o valor neutro (device_only_value)
--     no lugar delas, e o app reaplica o que está no aparelho.
--   saved_at é a hora do Salvar no aparelho e só desempata quando o aparelho
--     e a conta mudaram (lib/boneco/sincroniza.ts); updated_at é do servidor.
--   ordem numa versão nova do catálogo: o bloco novo no servidor vem ANTES
--     da página nova (página v4 contra servidor v3 recebe avatar_invalid).
--   app_config: chave nova que o app precisa ler = uma migration que reescreve
--     a lista da policy app_config_public_read. Chave fora da lista é só do
--     servidor.
--   o MCP e a IA não leem o boneco.
--   exclusão de conta: user_id → auth.users ON DELETE CASCADE.

begin;

-- 1. O catálogo do boneco (só do servidor) ---------------------------------------

create table if not exists public.avatar_catalog_version (
  version    smallint primary key check (version >= 1),
  created_at timestamptz not null default now()
);

create table if not exists public.avatar_catalog_field (
  part              text not null check (part in ('cabeca', 'corpo')),
  field             text not null check (field ~ '^[A-Za-z]+$'),
  -- a versão do catálogo em que o campo nasceu: um look de versão anterior
  -- não tem o campo (e não pode ter)
  since_version     smallint not null check (since_version >= 1),
  -- a versão em que o campo saiu do catálogo (null = vale): um look dessa
  -- versão em diante não tem o campo
  retired_in        smallint check (retired_in >= 1),
  -- não null = a escolha fica só no aparelho, e a conta guarda este valor
  device_only_value text check (device_only_value ~ '^[a-z0-9-]+$'),
  primary key (part, field)
);

create table if not exists public.avatar_catalog_option (
  part       text not null,
  field      text not null,
  value      text not null check (value ~ '^[a-z0-9-]+$'),
  premium    boolean not null default false,
  -- a versão em que a opção saiu do catálogo (null = vale): um look dessa
  -- versão em diante não pode usar a opção; um de versão anterior, sim
  retired_in smallint check (retired_in >= 1),
  primary key (part, field, value),
  foreign key (part, field) references public.avatar_catalog_field (part, field) on delete cascade
);

comment on table public.avatar_catalog_version is
  'Catálogo do boneco no servidor: as versões carregadas (a vigente é a maior). '
  'Gerado do catalogo.ts do editor (supabase/tests/avatar_catalog_check.mjs). Só do servidor.';
comment on table public.avatar_catalog_field is
  'Catálogo do boneco no servidor: os campos de cabeca e corpo, a versão em que cada um nasceu '
  'e a em que saiu, e os que ficam só no aparelho.';
comment on table public.avatar_catalog_option is
  'Catálogo do boneco no servidor: os ids válidos de cada campo, quais são Premium e a versão em que saíram.';

-- RLS ligada e nenhuma policy: o app não lê nem escreve. Quem lê são as
-- funções abaixo (security definer).
alter table public.avatar_catalog_version enable row level security;
alter table public.avatar_catalog_field enable row level security;
alter table public.avatar_catalog_option enable row level security;
revoke all on public.avatar_catalog_version from public, anon, authenticated;
revoke all on public.avatar_catalog_field from public, anon, authenticated;
revoke all on public.avatar_catalog_option from public, anon, authenticated;

-- avatar-catalog:begin v3
-- Gerado por supabase/tests/avatar_catalog_check.mjs --emit a partir do catalogo.ts do editor. Não editar à mão:
-- a conferência compara linha por linha. 25 campos (4 só no aparelho), 150 opções (35 Premium).
-- É o retrato inteiro da v3: grava o que está aqui e aposenta (retired_in = 3) o que não está.
insert into public.avatar_catalog_version (version) values (3)
on conflict (version) do nothing;

with catalogo (part, field, since_version, device_only_value) as (values
  ('cabeca', 'pele', 1, null),
  ('cabeca', 'cabelo', 1, null),
  ('cabeca', 'corCabelo', 1, null),
  ('cabeca', 'olhos', 1, null),
  ('cabeca', 'barba', 1, null),
  ('cabeca', 'oculos', 1, null),
  ('cabeca', 'brinco', 1, null),
  ('cabeca', 'chapeu', 2, null),
  ('corpo', 'de', 1, null),
  ('corpo', 'pele', 1, null),
  ('corpo', 'cima', 1, null),
  ('corpo', 'corCima', 1, null),
  ('corpo', 'baixo', 1, null),
  ('corpo', 'corBaixo', 1, null),
  ('corpo', 'pes', 1, null),
  ('corpo', 'corPes', 1, null),
  ('corpo', 'bracoD', 1, 'sem'),
  ('corpo', 'bracoE', 1, 'sem'),
  ('corpo', 'pernaD', 1, 'sem'),
  ('corpo', 'pernaE', 1, 'sem'),
  ('corpo', 'colar', 2, null),
  ('corpo', 'pulso', 2, null),
  ('corpo', 'costas', 2, null),
  ('corpo', 'quadril', 2, null),
  ('corpo', 'mao', 2, null)
), grava as (
  insert into public.avatar_catalog_field (part, field, since_version, device_only_value)
  select c.part, c.field, c.since_version, c.device_only_value from catalogo c
  on conflict (part, field) do update
     set since_version = excluded.since_version, device_only_value = excluded.device_only_value, retired_in = null
)
update public.avatar_catalog_field f
   set retired_in = 3
 where f.retired_in is null
   and not exists (select 1 from catalogo c where c.part = f.part and c.field = f.field);

with catalogo (part, field, value, premium) as (values
  ('cabeca', 'pele', 'tom-1', false),
  ('cabeca', 'pele', 'tom-2', false),
  ('cabeca', 'pele', 'tom-3', false),
  ('cabeca', 'pele', 'tom-4', false),
  ('cabeca', 'pele', 'tom-5', false),
  ('cabeca', 'pele', 'tom-6', false),
  ('cabeca', 'cabelo', 'raspado', false),
  ('cabeca', 'cabelo', 'fade', false),
  ('cabeca', 'cabelo', 'curto', false),
  ('cabeca', 'cabelo', 'calvo', false),
  ('cabeca', 'cabelo', 'cachinhos', false),
  ('cabeca', 'cabelo', 'black', false),
  ('cabeca', 'cabelo', 'ondulado', false),
  ('cabeca', 'cabelo', 'chanel', false),
  ('cabeca', 'cabelo', 'longo', false),
  ('cabeca', 'cabelo', 'cacheado', false),
  ('cabeca', 'cabelo', 'trancas', false),
  ('cabeca', 'cabelo', 'coque', false),
  ('cabeca', 'cabelo', 'rabo', false),
  ('cabeca', 'corCabelo', 'preto', false),
  ('cabeca', 'corCabelo', 'preto-neutro', false),
  ('cabeca', 'corCabelo', 'castanho-escuro', false),
  ('cabeca', 'corCabelo', 'castanho', false),
  ('cabeca', 'corCabelo', 'castanho-claro', false),
  ('cabeca', 'corCabelo', 'ruivo', false),
  ('cabeca', 'corCabelo', 'loiro', false),
  ('cabeca', 'corCabelo', 'grisalho', false),
  ('cabeca', 'corCabelo', 'prateado', false),
  ('cabeca', 'corCabelo', 'branco', false),
  ('cabeca', 'olhos', 'castanho-escuro', false),
  ('cabeca', 'olhos', 'castanho', false),
  ('cabeca', 'olhos', 'mel', false),
  ('cabeca', 'olhos', 'verde', false),
  ('cabeca', 'olhos', 'azul', false),
  ('cabeca', 'olhos', 'cinza', false),
  ('cabeca', 'barba', 'nada', false),
  ('cabeca', 'barba', 'rala', false),
  ('cabeca', 'barba', 'cheia', false),
  ('cabeca', 'barba', 'bigode', false),
  ('cabeca', 'oculos', 'nada', false),
  ('cabeca', 'oculos', 'redondo', false),
  ('cabeca', 'oculos', 'quadrado', false),
  ('cabeca', 'oculos', 'sol', true),
  ('cabeca', 'brinco', 'nada', false),
  ('cabeca', 'brinco', 'ponto', false),
  ('cabeca', 'brinco', 'argola', false),
  ('cabeca', 'chapeu', 'nada', false),
  ('cabeca', 'chapeu', 'bone', true),
  ('cabeca', 'chapeu', 'gorro', true),
  ('cabeca', 'chapeu', 'chapeu', true),
  ('cabeca', 'chapeu', 'faixa', true),
  ('cabeca', 'chapeu', 'fone', true),
  ('corpo', 'de', 'bia', false),
  ('corpo', 'de', 'caio', false),
  ('corpo', 'de', 'marina', false),
  ('corpo', 'de', 'theo', false),
  ('corpo', 'de', 'lucia', false),
  ('corpo', 'de', 'rafa', false),
  ('corpo', 'de', 'celia', false),
  ('corpo', 'de', 'antonio', false),
  ('corpo', 'de', 'leo', false),
  ('corpo', 'pele', 'tom-1', false),
  ('corpo', 'pele', 'tom-2', false),
  ('corpo', 'pele', 'tom-3', false),
  ('corpo', 'pele', 'tom-4', false),
  ('corpo', 'pele', 'tom-5', false),
  ('corpo', 'pele', 'tom-6', false),
  ('corpo', 'cima', 'camiseta', false),
  ('corpo', 'cima', 'manga-longa', false),
  ('corpo', 'cima', 'blusa', false),
  ('corpo', 'cima', 'moletom', false),
  ('corpo', 'cima', 'jaqueta', false),
  ('corpo', 'cima', 'vestido', false),
  ('corpo', 'cima', 'regata', true),
  ('corpo', 'cima', 'camisa', true),
  ('corpo', 'cima', 'blazer', true),
  ('corpo', 'cima', 'pijama', true),
  ('corpo', 'corCima', 'branco', false),
  ('corpo', 'corCima', 'cinza', false),
  ('corpo', 'corCima', 'grafite', false),
  ('corpo', 'corCima', 'marinho', false),
  ('corpo', 'corCima', 'azul', false),
  ('corpo', 'corCima', 'verde', false),
  ('corpo', 'corCima', 'coral', false),
  ('corpo', 'corCima', 'amarelo', false),
  ('corpo', 'baixo', 'jeans', false),
  ('corpo', 'baixo', 'calca', false),
  ('corpo', 'baixo', 'legging', false),
  ('corpo', 'baixo', 'bermuda', false),
  ('corpo', 'baixo', 'saia', false),
  ('corpo', 'baixo', 'short', true),
  ('corpo', 'corBaixo', 'branco', false),
  ('corpo', 'corBaixo', 'cinza', false),
  ('corpo', 'corBaixo', 'grafite', false),
  ('corpo', 'corBaixo', 'marinho', false),
  ('corpo', 'corBaixo', 'azul', false),
  ('corpo', 'corBaixo', 'verde', false),
  ('corpo', 'corBaixo', 'coral', false),
  ('corpo', 'corBaixo', 'amarelo', false),
  ('corpo', 'pes', 'tenis-liso', false),
  ('corpo', 'pes', 'sapato', false),
  ('corpo', 'pes', 'bota', false),
  ('corpo', 'pes', 'chinelo', false),
  ('corpo', 'pes', 'tenis', true),
  ('corpo', 'pes', 'meia', true),
  ('corpo', 'corPes', 'branco', false),
  ('corpo', 'corPes', 'cinza', false),
  ('corpo', 'corPes', 'grafite', false),
  ('corpo', 'corPes', 'marinho', false),
  ('corpo', 'corPes', 'azul', false),
  ('corpo', 'corPes', 'verde', false),
  ('corpo', 'corPes', 'coral', false),
  ('corpo', 'corPes', 'amarelo', false),
  ('corpo', 'bracoD', 'sem', false),
  ('corpo', 'bracoD', 'robotico', false),
  ('corpo', 'bracoE', 'sem', false),
  ('corpo', 'bracoE', 'robotico', false),
  ('corpo', 'pernaD', 'sem', false),
  ('corpo', 'pernaD', 'protese', false),
  ('corpo', 'pernaD', 'robotica', false),
  ('corpo', 'pernaE', 'sem', false),
  ('corpo', 'pernaE', 'protese', false),
  ('corpo', 'pernaE', 'robotica', false),
  ('corpo', 'colar', 'nada', false),
  ('corpo', 'colar', 'corrente', true),
  ('corpo', 'colar', 'perolas', true),
  ('corpo', 'colar', 'medalha', true),
  ('corpo', 'colar', 'fone', true),
  ('corpo', 'pulso', 'nada', false),
  ('corpo', 'pulso', 'relogio', true),
  ('corpo', 'pulso', 'smartwatch', true),
  ('corpo', 'pulso', 'pulseira', true),
  ('corpo', 'costas', 'nada', false),
  ('corpo', 'costas', 'mochila', true),
  ('corpo', 'costas', 'bolsa', true),
  ('corpo', 'quadril', 'nada', false),
  ('corpo', 'quadril', 'cinto', true),
  ('corpo', 'quadril', 'pochete', true),
  ('corpo', 'quadril', 'blusa', true),
  ('corpo', 'quadril', 'chaveiro', true),
  ('corpo', 'mao', 'nada', false),
  ('corpo', 'mao', 'garrafa', true),
  ('corpo', 'mao', 'halter', true),
  ('corpo', 'mao', 'copo', true),
  ('corpo', 'mao', 'coqueteleira', true),
  ('corpo', 'mao', 'suco', true),
  ('corpo', 'mao', 'livro', true),
  ('corpo', 'mao', 'xicara', true),
  ('corpo', 'mao', 'maleta', true),
  ('corpo', 'mao', 'planta', true)
), grava as (
  insert into public.avatar_catalog_option (part, field, value, premium)
  select c.part, c.field, c.value, c.premium from catalogo c
  on conflict (part, field, value) do update set premium = excluded.premium, retired_in = null
)
update public.avatar_catalog_option o
   set retired_in = 3
 where o.retired_in is null
   and not exists (select 1 from catalogo c where c.part = o.part and c.field = o.field and c.value = o.value);
-- avatar-catalog:end

-- 2. avatar_look -------------------------------------------------------------------

create table if not exists public.avatar_look (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  look            jsonb not null
                  check (jsonb_typeof(look) = 'object' and octet_length(look::text) <= 8192),
  catalog_version smallint not null check (catalog_version >= 1),
  -- a hora do Salvar no aparelho (nunca no futuro do servidor)
  saved_at        timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.avatar_look is
  'O boneco da pessoa: o look do editor ({v, cabeca, corpo}, sem as escolhas que ficam só no aparelho), '
  'a hora do Salvar (saved_at) e a versão do catálogo do servidor na hora de gravar. Uma linha por conta. '
  'O app lê a própria; escrita só por set_avatar.';

alter table public.avatar_look enable row level security;

drop policy if exists "avatar_look_self_read" on public.avatar_look;
create policy "avatar_look_self_read" on public.avatar_look
  for select to authenticated using (user_id = auth.uid());

-- O grant padrão do Supabase dá ALL em tabela nova. O app só lê a própria.
revoke all on public.avatar_look from public, anon, authenticated;
grant select on public.avatar_look to authenticated;

-- 3. app_config: a lista do que o app lê, e a linha `avatar` -----------------------
-- O app só lê a versão de cada loja (lib/api/appConfig.ts, em todas as versões
-- em circulação). Toda outra chave, `ai` e `avatar` inclusive, é só do servidor.

drop policy if exists "app_config_public_read" on public.app_config;
create policy "app_config_public_read" on public.app_config
  for select to authenticated using (key in ('android_release', 'ios_release'));

insert into public.app_config (key, value)
select 'avatar', jsonb_build_object(
         'enabled', true,
         'open', false,
         'allow_user_ids', case
           when jsonb_typeof(ai.value -> 'allow_user_ids') = 'array' then ai.value -> 'allow_user_ids'
           else '[]'::jsonb
         end
       )
  from (select (select c.value from public.app_config c where c.key = 'ai') as value) ai
on conflict (key) do nothing;

do $$
declare
  v_n integer;
begin
  select jsonb_array_length(c.value -> 'allow_user_ids') into v_n
    from public.app_config c where c.key = 'avatar';
  raise notice 'avatar: % conta(s) liberada(s)', coalesce(v_n, 0);
end $$;

-- 4. Quem tem o boneco ligado (helper interno) --------------------------------------
-- SECURITY INVOKER de propósito: só é chamado de dentro das funções definer
-- abaixo, e ninguém de fora o executa.

create or replace function public._avatar_allowed(p_user uuid, p_cfg jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_user is not null
     and jsonb_typeof(p_cfg) = 'object'
     and coalesce((p_cfg ->> 'enabled')::boolean, false)
     and (
       coalesce((p_cfg ->> 'open')::boolean, false)
       or (
         jsonb_typeof(p_cfg -> 'allow_user_ids') = 'array'
         and (p_cfg -> 'allow_user_ids') ? p_user::text
       )
     );
$$;

revoke execute on function public._avatar_allowed(uuid, jsonb) from public, anon, authenticated;

-- 5. avatar_access — o boneco aparece pra esta conta? (app) ------------------------

create or replace function public.avatar_access()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cfg jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('enabled', false);
  end if;

  select c.value into v_cfg from public.app_config c where c.key = 'avatar';
  return jsonb_build_object('enabled', coalesce(public._avatar_allowed(v_uid, v_cfg), false));
end $$;

revoke execute on function public.avatar_access() from public, anon;
grant execute on function public.avatar_access() to authenticated;

-- 6. set_avatar — confere e grava o look (app) ---------------------------------------
-- p_em = a hora do Salvar no aparelho (null = agora). Fica em saved_at, nunca
-- depois do relógio do servidor.

drop function if exists public.set_avatar(jsonb);

create or replace function public.set_avatar(p_look jsonb, p_em timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_cfg     jsonb;
  v_catalog smallint;
  v_num     numeric;
  v_v       smallint;
  v_look    jsonb;
  v_prev    jsonb;
  v_out     jsonb;
  v_at      timestamptz;
  v_saved   timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select c.value into v_cfg from public.app_config c where c.key = 'avatar';
  if not coalesce(public._avatar_allowed(v_uid, v_cfg), false) then
    raise exception 'avatar_off' using hint = 'avatar';
  end if;

  select max(cv.version) into v_catalog from public.avatar_catalog_version cv;
  if v_catalog is null then
    raise exception 'avatar_off' using hint = 'avatar';
  end if;

  -- A forma: um objeto pequeno com exatamente v, cabeca e corpo. (Em dois
  -- passos: jsonb_object_keys só pode rodar depois de saber que é objeto.)
  if p_look is null
     or jsonb_typeof(p_look) <> 'object'
     or octet_length(p_look::text) > 8192 then
    raise exception 'avatar_invalid' using hint = 'avatar';
  end if;
  if exists (select 1 from jsonb_object_keys(p_look) k where k not in ('v', 'cabeca', 'corpo'))
     or jsonb_typeof(p_look -> 'v') is distinct from 'number'
     or jsonb_typeof(p_look -> 'cabeca') is distinct from 'object'
     or jsonb_typeof(p_look -> 'corpo') is distinct from 'object' then
    raise exception 'avatar_invalid' using hint = 'avatar';
  end if;

  -- v: um inteiro entre 1 e a versão do catálogo do servidor.
  v_num := (p_look ->> 'v')::numeric;
  if v_num <> trunc(v_num) or v_num < 1 or v_num > v_catalog then
    raise exception 'avatar_invalid' using hint = 'avatar';
  end if;
  v_v := v_num::smallint;

  -- Cada chave de cabeca e corpo: um campo que a versão do look conhece, com
  -- um id que valia nessa versão (texto). E nenhum campo dessa versão pode
  -- faltar. (Um campo vale na versão v se nasceu até v e não saiu até v.)
  if exists (
       select 1
         from unnest(array['cabeca', 'corpo']) p(part)
         cross join lateral jsonb_each(p_look -> p.part) e
         left join public.avatar_catalog_field f
                on f.part = p.part and f.field = e.key
               and f.since_version <= v_v and (f.retired_in is null or f.retired_in > v_v)
         left join public.avatar_catalog_option o
                on o.part = p.part and o.field = e.key
               and (o.retired_in is null or o.retired_in > v_v)
               and jsonb_typeof(e.value) = 'string' and o.value = (e.value #>> '{}')
        where f.field is null or o.value is null
     )
     or exists (
       select 1
         from public.avatar_catalog_field f
        where f.since_version <= v_v and (f.retired_in is null or f.retired_in > v_v)
          and not ((p_look -> f.part) ? f.field)
     ) then
    raise exception 'avatar_invalid' using hint = 'avatar';
  end if;

  -- O look refeito aqui: só o que o catálogo conhece. A escolha que fica só
  -- no aparelho vai pra conta como o valor neutro do campo.
  select jsonb_build_object(
           'v', v_v,
           'cabeca', jsonb_object_agg(f.field, coalesce(to_jsonb(f.device_only_value), p_look -> 'cabeca' -> f.field))
                       filter (where f.part = 'cabeca'),
           'corpo', jsonb_object_agg(f.field, coalesce(to_jsonb(f.device_only_value), p_look -> 'corpo' -> f.field))
                       filter (where f.part = 'corpo')
         )
    into v_look
    from public.avatar_catalog_field f
   where f.since_version <= v_v and (f.retired_in is null or f.retired_in > v_v);

  v_saved := least(coalesce(p_em, now()), now());

  -- Duas gravações da mesma conta entram em fila (dois aparelhos).
  perform pg_advisory_xact_lock(hashtextextended('avatar:' || v_uid::text, 0));

  -- O Premium: sem a assinatura, uma peça Premium só passa se já estava
  -- naquele mesmo campo no look salvo.
  if not exists (
       select 1 from public.profile pr
        where pr.id = v_uid and pr.subscription_tier = 'premium'
     ) then
    select a.look into v_prev from public.avatar_look a where a.user_id = v_uid;
    if exists (
         select 1
           from public.avatar_catalog_option o
          where o.premium
            and (v_look -> o.part ->> o.field) = o.value
            and (v_prev -> o.part ->> o.field) is distinct from o.value
       ) then
      raise exception 'premium_required' using hint = 'avatar';
    end if;
  end if;

  insert into public.avatar_look as a (user_id, look, catalog_version, saved_at)
  values (v_uid, v_look, v_catalog, v_saved)
  on conflict (user_id) do update
     set look            = excluded.look,
         catalog_version = excluded.catalog_version,
         saved_at        = excluded.saved_at,
         updated_at      = now()
  returning a.look, a.updated_at into v_out, v_at;

  return jsonb_build_object('look', v_out, 'updated_at', v_at, 'saved_at', v_saved);
end $$;

revoke execute on function public.set_avatar(jsonb, timestamptz) from public, anon;
grant execute on function public.set_avatar(jsonb, timestamptz) to authenticated;

notify pgrst, 'reload schema';

commit;
