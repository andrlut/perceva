-- migration: 20261218000004_avatar_catalog_v4.sql
-- purpose: o catálogo v4 do boneco (pedido do André, 18/12): mais rosto e
--          cabelo, e as fantasias, peças que só se ganham.
--
--   1. avatar_catalog_option.earn_only: a peça que NÃO se compra nem vem com
--      o Premium; só veste quem a tem no inventário (avatar_owned, da
--      presença). Fantasias (da Caixa do dia) e os gorros de Natal (evento).
--   2. O bloco v4 do catálogo, GERADO do catalogo.ts do editor por
--      supabase/tests/avatar_catalog_check.mjs --emit (não editar à mão):
--      30 campos (5 novos: olhoForma, sobrancelha, cilios, marca, fantasia),
--      184 opções (35 Premium, as mesmas; 8 só ganhas). Nada sai: todo campo
--      e opção da v3 segue valendo, então o boneco já salvo continua valendo.
--   3. set_avatar: mesma assinatura e mesmas recusas, mais uma:
--        item_required     vestindo uma peça earn_only que não está no
--                          inventário da conta nem estava NAQUELE campo no
--                          look salvo (Premium não libera)
--      e o Premium passa a aceitar a peça Premium que está no inventário
--      (ganha é dela, mesmo sem a assinatura).
--   4. avatar_box_pool: as 6 fantasias, peso 1, ativas. É o que a Caixa do
--      dia pode dar (a presença sorteia; o app só mostra a fantasia trancada
--      onde a caixa existe).
--
-- affected tables: avatar_catalog_option (coluna earn_only), avatar_catalog_*
--                  (bloco v4), avatar_box_pool (6 linhas)
-- new rpcs:        none (set_avatar trocada, mesma assinatura)
-- breaking?        no. Look v1..v3 segue igual (os campos novos não existem
--                  nessas versões). Um app com a página v3 nunca manda
--                  fantasia. A página v4 contra o servidor v3 recebe
--                  avatar_invalid: por isso esta migration vem ANTES da OTA.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   depende da migration da presença (avatar_owned e avatar_box_pool).
--   o earn_only segue a regra do Premium: a peça que já estava naquele campo
--     no look salvo fica, mesmo fora do inventário. É o caso da caixa desfeita
--     (desfazer o dia chama _presence_box_revoke, pelo gatilho
--     _presence_on_completion_delete, que apaga a peça de avatar_owned; refazer
--     o dia devolve, por _presence_box_regrant): sem isso, quem estava
--     de fantasia não conseguiria salvar mais nada até tirá-la. Tirar e vestir
--     de novo pede a peça no inventário. A página faz a mesma conta (a peça
--     vestida no look salvo aparece como dela).
--   a fantasia é um campo de corpo: com ela vestida o look ainda guarda o
--     cabelo e a roupa de baixo, que voltam quando ela sai.

begin;

-- 1. earn_only -----------------------------------------------------------------
alter table public.avatar_catalog_option
  add column if not exists earn_only boolean not null default false;

comment on column public.avatar_catalog_option.earn_only is
  'Peça que só se ganha (caixa, evento, parceria): veste só quem a tem em avatar_owned. '
  'Nunca é Premium ao mesmo tempo (o catalogo.ts não deixa).';

-- 2. O catálogo v4 (gerado) ----------------------------------------------------
-- avatar-catalog:begin v4
-- Gerado por supabase/tests/avatar_catalog_check.mjs --emit a partir do catalogo.ts do editor. Não editar à mão:
-- a conferência compara linha por linha. 30 campos (4 só no aparelho), 184 opções (35 Premium, 8 só ganhas).
-- É o retrato inteiro da v4: grava o que está aqui e aposenta (retired_in = 4) o que não está.
insert into public.avatar_catalog_version (version) values (4)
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
  ('cabeca', 'olhoForma', 4, null),
  ('cabeca', 'sobrancelha', 4, null),
  ('cabeca', 'cilios', 4, null),
  ('cabeca', 'marca', 4, null),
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
  ('corpo', 'mao', 2, null),
  ('corpo', 'fantasia', 4, null)
), grava as (
  insert into public.avatar_catalog_field (part, field, since_version, device_only_value)
  select c.part, c.field, c.since_version, c.device_only_value from catalogo c
  on conflict (part, field) do update
     set since_version = excluded.since_version, device_only_value = excluded.device_only_value, retired_in = null
)
update public.avatar_catalog_field f
   set retired_in = 4
 where f.retired_in is null
   and not exists (select 1 from catalogo c where c.part = f.part and c.field = f.field);

with catalogo (part, field, value, premium, earn_only) as (values
  ('cabeca', 'pele', 'tom-1', false, false),
  ('cabeca', 'pele', 'tom-2', false, false),
  ('cabeca', 'pele', 'tom-3', false, false),
  ('cabeca', 'pele', 'tom-4', false, false),
  ('cabeca', 'pele', 'tom-5', false, false),
  ('cabeca', 'pele', 'tom-6', false, false),
  ('cabeca', 'cabelo', 'raspado', false, false),
  ('cabeca', 'cabelo', 'fade', false, false),
  ('cabeca', 'cabelo', 'curto', false, false),
  ('cabeca', 'cabelo', 'calvo', false, false),
  ('cabeca', 'cabelo', 'cachinhos', false, false),
  ('cabeca', 'cabelo', 'black', false, false),
  ('cabeca', 'cabelo', 'ondulado', false, false),
  ('cabeca', 'cabelo', 'chanel', false, false),
  ('cabeca', 'cabelo', 'longo', false, false),
  ('cabeca', 'cabelo', 'cacheado', false, false),
  ('cabeca', 'cabelo', 'trancas', false, false),
  ('cabeca', 'cabelo', 'coque', false, false),
  ('cabeca', 'cabelo', 'rabo', false, false),
  ('cabeca', 'cabelo', 'moicano', false, false),
  ('cabeca', 'cabelo', 'topete', false, false),
  ('cabeca', 'cabelo', 'franja', false, false),
  ('cabeca', 'cabelo', 'lateral', false, false),
  ('cabeca', 'cabelo', 'dreads', false, false),
  ('cabeca', 'cabelo', 'dois-coques', false, false),
  ('cabeca', 'cabelo', 'maria-chiquinha', false, false),
  ('cabeca', 'cabelo', 'longo-franja', false, false),
  ('cabeca', 'corCabelo', 'preto', false, false),
  ('cabeca', 'corCabelo', 'preto-neutro', false, false),
  ('cabeca', 'corCabelo', 'castanho-escuro', false, false),
  ('cabeca', 'corCabelo', 'castanho', false, false),
  ('cabeca', 'corCabelo', 'castanho-claro', false, false),
  ('cabeca', 'corCabelo', 'ruivo', false, false),
  ('cabeca', 'corCabelo', 'loiro', false, false),
  ('cabeca', 'corCabelo', 'grisalho', false, false),
  ('cabeca', 'corCabelo', 'prateado', false, false),
  ('cabeca', 'corCabelo', 'branco', false, false),
  ('cabeca', 'olhos', 'castanho-escuro', false, false),
  ('cabeca', 'olhos', 'castanho', false, false),
  ('cabeca', 'olhos', 'mel', false, false),
  ('cabeca', 'olhos', 'verde', false, false),
  ('cabeca', 'olhos', 'azul', false, false),
  ('cabeca', 'olhos', 'cinza', false, false),
  ('cabeca', 'barba', 'nada', false, false),
  ('cabeca', 'barba', 'rala', false, false),
  ('cabeca', 'barba', 'cheia', false, false),
  ('cabeca', 'barba', 'bigode', false, false),
  ('cabeca', 'oculos', 'nada', false, false),
  ('cabeca', 'oculos', 'redondo', false, false),
  ('cabeca', 'oculos', 'quadrado', false, false),
  ('cabeca', 'oculos', 'sol', true, false),
  ('cabeca', 'brinco', 'nada', false, false),
  ('cabeca', 'brinco', 'ponto', false, false),
  ('cabeca', 'brinco', 'argola', false, false),
  ('cabeca', 'chapeu', 'nada', false, false),
  ('cabeca', 'chapeu', 'bone', true, false),
  ('cabeca', 'chapeu', 'gorro', true, false),
  ('cabeca', 'chapeu', 'chapeu', true, false),
  ('cabeca', 'chapeu', 'faixa', true, false),
  ('cabeca', 'chapeu', 'fone', true, false),
  ('cabeca', 'chapeu', 'natal', false, true),
  ('cabeca', 'chapeu', 'rena', false, true),
  ('cabeca', 'olhoForma', 'padrao', false, false),
  ('cabeca', 'olhoForma', 'amendoado', false, false),
  ('cabeca', 'olhoForma', 'puxado', false, false),
  ('cabeca', 'olhoForma', 'caido', false, false),
  ('cabeca', 'olhoForma', 'grande', false, false),
  ('cabeca', 'sobrancelha', 'padrao', false, false),
  ('cabeca', 'sobrancelha', 'fina', false, false),
  ('cabeca', 'sobrancelha', 'grossa', false, false),
  ('cabeca', 'sobrancelha', 'reta', false, false),
  ('cabeca', 'sobrancelha', 'arqueada', false, false),
  ('cabeca', 'cilios', 'nada', false, false),
  ('cabeca', 'cilios', 'curtos', false, false),
  ('cabeca', 'cilios', 'longos', false, false),
  ('cabeca', 'marca', 'nada', false, false),
  ('cabeca', 'marca', 'sardas', false, false),
  ('cabeca', 'marca', 'pinta', false, false),
  ('cabeca', 'marca', 'bochecha', false, false),
  ('corpo', 'de', 'bia', false, false),
  ('corpo', 'de', 'caio', false, false),
  ('corpo', 'de', 'marina', false, false),
  ('corpo', 'de', 'theo', false, false),
  ('corpo', 'de', 'lucia', false, false),
  ('corpo', 'de', 'rafa', false, false),
  ('corpo', 'de', 'celia', false, false),
  ('corpo', 'de', 'antonio', false, false),
  ('corpo', 'de', 'leo', false, false),
  ('corpo', 'pele', 'tom-1', false, false),
  ('corpo', 'pele', 'tom-2', false, false),
  ('corpo', 'pele', 'tom-3', false, false),
  ('corpo', 'pele', 'tom-4', false, false),
  ('corpo', 'pele', 'tom-5', false, false),
  ('corpo', 'pele', 'tom-6', false, false),
  ('corpo', 'cima', 'camiseta', false, false),
  ('corpo', 'cima', 'manga-longa', false, false),
  ('corpo', 'cima', 'blusa', false, false),
  ('corpo', 'cima', 'moletom', false, false),
  ('corpo', 'cima', 'jaqueta', false, false),
  ('corpo', 'cima', 'vestido', false, false),
  ('corpo', 'cima', 'regata', true, false),
  ('corpo', 'cima', 'camisa', true, false),
  ('corpo', 'cima', 'blazer', true, false),
  ('corpo', 'cima', 'pijama', true, false),
  ('corpo', 'corCima', 'branco', false, false),
  ('corpo', 'corCima', 'cinza', false, false),
  ('corpo', 'corCima', 'grafite', false, false),
  ('corpo', 'corCima', 'marinho', false, false),
  ('corpo', 'corCima', 'azul', false, false),
  ('corpo', 'corCima', 'verde', false, false),
  ('corpo', 'corCima', 'coral', false, false),
  ('corpo', 'corCima', 'amarelo', false, false),
  ('corpo', 'baixo', 'jeans', false, false),
  ('corpo', 'baixo', 'calca', false, false),
  ('corpo', 'baixo', 'legging', false, false),
  ('corpo', 'baixo', 'bermuda', false, false),
  ('corpo', 'baixo', 'saia', false, false),
  ('corpo', 'baixo', 'short', true, false),
  ('corpo', 'corBaixo', 'branco', false, false),
  ('corpo', 'corBaixo', 'cinza', false, false),
  ('corpo', 'corBaixo', 'grafite', false, false),
  ('corpo', 'corBaixo', 'marinho', false, false),
  ('corpo', 'corBaixo', 'azul', false, false),
  ('corpo', 'corBaixo', 'verde', false, false),
  ('corpo', 'corBaixo', 'coral', false, false),
  ('corpo', 'corBaixo', 'amarelo', false, false),
  ('corpo', 'pes', 'tenis-liso', false, false),
  ('corpo', 'pes', 'sapato', false, false),
  ('corpo', 'pes', 'bota', false, false),
  ('corpo', 'pes', 'chinelo', false, false),
  ('corpo', 'pes', 'tenis', true, false),
  ('corpo', 'pes', 'meia', true, false),
  ('corpo', 'corPes', 'branco', false, false),
  ('corpo', 'corPes', 'cinza', false, false),
  ('corpo', 'corPes', 'grafite', false, false),
  ('corpo', 'corPes', 'marinho', false, false),
  ('corpo', 'corPes', 'azul', false, false),
  ('corpo', 'corPes', 'verde', false, false),
  ('corpo', 'corPes', 'coral', false, false),
  ('corpo', 'corPes', 'amarelo', false, false),
  ('corpo', 'bracoD', 'sem', false, false),
  ('corpo', 'bracoD', 'robotico', false, false),
  ('corpo', 'bracoE', 'sem', false, false),
  ('corpo', 'bracoE', 'robotico', false, false),
  ('corpo', 'pernaD', 'sem', false, false),
  ('corpo', 'pernaD', 'protese', false, false),
  ('corpo', 'pernaD', 'robotica', false, false),
  ('corpo', 'pernaE', 'sem', false, false),
  ('corpo', 'pernaE', 'protese', false, false),
  ('corpo', 'pernaE', 'robotica', false, false),
  ('corpo', 'colar', 'nada', false, false),
  ('corpo', 'colar', 'corrente', true, false),
  ('corpo', 'colar', 'perolas', true, false),
  ('corpo', 'colar', 'medalha', true, false),
  ('corpo', 'colar', 'fone', true, false),
  ('corpo', 'pulso', 'nada', false, false),
  ('corpo', 'pulso', 'relogio', true, false),
  ('corpo', 'pulso', 'smartwatch', true, false),
  ('corpo', 'pulso', 'pulseira', true, false),
  ('corpo', 'costas', 'nada', false, false),
  ('corpo', 'costas', 'mochila', true, false),
  ('corpo', 'costas', 'bolsa', true, false),
  ('corpo', 'quadril', 'nada', false, false),
  ('corpo', 'quadril', 'cinto', true, false),
  ('corpo', 'quadril', 'pochete', true, false),
  ('corpo', 'quadril', 'blusa', true, false),
  ('corpo', 'quadril', 'chaveiro', true, false),
  ('corpo', 'mao', 'nada', false, false),
  ('corpo', 'mao', 'garrafa', true, false),
  ('corpo', 'mao', 'halter', true, false),
  ('corpo', 'mao', 'copo', true, false),
  ('corpo', 'mao', 'coqueteleira', true, false),
  ('corpo', 'mao', 'suco', true, false),
  ('corpo', 'mao', 'livro', true, false),
  ('corpo', 'mao', 'xicara', true, false),
  ('corpo', 'mao', 'maleta', true, false),
  ('corpo', 'mao', 'planta', true, false),
  ('corpo', 'fantasia', 'nada', false, false),
  ('corpo', 'fantasia', 'vaca', false, true),
  ('corpo', 'fantasia', 'urso', false, true),
  ('corpo', 'fantasia', 'abelha', false, true),
  ('corpo', 'fantasia', 'dino', false, true),
  ('corpo', 'fantasia', 'robo', false, true),
  ('corpo', 'fantasia', 'astronauta', false, true)
), grava as (
  insert into public.avatar_catalog_option (part, field, value, premium, earn_only)
  select c.part, c.field, c.value, c.premium, c.earn_only from catalogo c
  on conflict (part, field, value) do update set premium = excluded.premium, earn_only = excluded.earn_only, retired_in = null
)
update public.avatar_catalog_option o
   set retired_in = 4
 where o.retired_in is null
   and not exists (select 1 from catalogo c where c.part = o.part and c.field = o.field and c.value = o.value);
-- avatar-catalog:end

-- 3. set_avatar ----------------------------------------------------------------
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

  select a.look into v_prev from public.avatar_look a where a.user_id = v_uid;

  -- A peça que só se ganha (fantasia, evento, parceria): só veste quem a tem
  -- no inventário, Premium ou não. Vem antes do Premium, que não a libera.
  -- A que já estava NAQUELE campo no look salvo fica (a caixa desfeita tira
  -- a peça do inventário, mas não do boneco: igual ao Premium que acabou).
  if exists (
       select 1
         from public.avatar_catalog_option o
        where o.earn_only
          and (v_look -> o.part ->> o.field) = o.value
          and (v_prev -> o.part ->> o.field) is distinct from o.value
          and not exists (
                select 1 from public.avatar_owned w
                 where w.user_id = v_uid
                   and w.part = o.part and w.field = o.field and w.value = o.value)
     ) then
    raise exception 'item_required' using hint = 'avatar';
  end if;

  -- O Premium: sem a assinatura, uma peça Premium só passa se já estava
  -- naquele mesmo campo no look salvo OU se está no inventário (ganha na
  -- caixa, num evento ou numa parceria: é dela).
  if not exists (
       select 1 from public.profile pr
        where pr.id = v_uid and pr.subscription_tier = 'premium'
     ) then
    if exists (
         select 1
           from public.avatar_catalog_option o
          where o.premium
            and (v_look -> o.part ->> o.field) = o.value
            and (v_prev -> o.part ->> o.field) is distinct from o.value
            and not exists (
                  select 1 from public.avatar_owned w
                   where w.user_id = v_uid
                     and w.part = o.part and w.field = o.field and w.value = o.value)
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

-- 4. O que a Caixa do dia pode dar -----------------------------------------------
insert into public.avatar_box_pool (part, field, value, weight, active) values
  ('corpo', 'fantasia', 'vaca', 1, true),
  ('corpo', 'fantasia', 'urso', 1, true),
  ('corpo', 'fantasia', 'abelha', 1, true),
  ('corpo', 'fantasia', 'dino', 1, true),
  ('corpo', 'fantasia', 'robo', 1, true),
  ('corpo', 'fantasia', 'astronauta', 1, true)
on conflict (part, field, value) do nothing;

notify pgrst, 'reload schema';

commit;
