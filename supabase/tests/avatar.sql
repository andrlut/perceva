-- Checagens manuais do boneco na conta: avatar_look, set_avatar, avatar_access,
-- o catálogo do servidor (avatar_catalog_*), a linha `avatar` do app_config e
-- a lista do que o app lê do app_config.
-- NÃO é migration e NÃO é pgTAP. O conteúdo do catálogo contra o catalogo.ts
-- do editor é conferido à parte: supabase/tests/avatar_catalog_check.mjs.
--
-- Rodar contra um banco LOCAL com as migrations aplicadas (nunca na cloud),
-- como superusuário (troque o nome do contêiner pelo do seu banco local):
--   docker exec -i -e PGPASSWORD=postgres supabase_db_rpgtasks \
--     psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
--     < supabase/tests/avatar.sql
--
-- Tudo roda numa transação que termina em ROLLBACK. Cada cenário imprime
-- "ok  <cenário>"; o primeiro que falha aborta. Os grants e o EXECUTE são
-- conferidos por has_*_privilege (o Postgres local já deu SEGFAULT em
-- "permission denied" de função); a escrita direta na tabela é tentada de
-- verdade, como o app faria.
--
-- Desde o catálogo v4 (18/12) o banco precisa também da migration da presença
-- (avatar_owned, avatar_box_pool) e da do catálogo v4 (earn_only, item_required).
--
-- Contas: A (grátis, liberada), B (Premium, liberada), C (grátis, fora da
-- lista), D (grátis, liberada, nunca gravou).

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000b001', 'avatar-a@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000b002', 'avatar-b@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000b003', 'avatar-c@example.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000b004', 'avatar-d@example.invalid', 'authenticated', 'authenticated');

update public.profile set subscription_tier = 'premium'
 where id = '00000000-0000-4000-8000-00000000b002';

create or replace function pg_temp.check_(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALHOU  %', p_name; end if;
  raise notice 'ok  %', p_name;
end $$;

-- quem está chamando (o que o PostgREST põe em request.jwt.claims)
create or replace function pg_temp.como_(p_user uuid) returns void
language sql as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '{}'
         else json_build_object('sub', p_user, 'role', 'authenticated')::text end, true);
$$;

-- um look v3 válido e todo grátis (a Bia de partida), com trocas por cima
create or replace function pg_temp.look_(
  p_cabeca jsonb default '{}', p_corpo jsonb default '{}', p_v jsonb default '3'
) returns jsonb
language sql as $$
  select jsonb_build_object(
    'v', p_v,
    'cabeca', '{"pele":"tom-6","cabelo":"trancas","corCabelo":"preto","olhos":"castanho-escuro",
                "barba":"nada","oculos":"nada","brinco":"argola","chapeu":"nada"}'::jsonb || p_cabeca,
    'corpo', '{"de":"bia","pele":"tom-6","cima":"camiseta","corCima":"amarelo","baixo":"jeans",
               "corBaixo":"grafite","pes":"tenis-liso","corPes":"branco","bracoD":"sem","bracoE":"sem",
               "pernaD":"sem","pernaE":"sem","colar":"nada","pulso":"nada","costas":"nada",
               "quadril":"nada","mao":"nada"}'::jsonb || p_corpo);
$$;

-- o mesmo look na v4 (os 5 campos novos, todos no neutro), com trocas por cima
create or replace function pg_temp.look4_(p_cabeca jsonb default '{}', p_corpo jsonb default '{}')
returns jsonb
language sql as $$
  select pg_temp.look_(
    '{"olhoForma":"padrao","sobrancelha":"padrao","cilios":"nada","marca":"nada"}'::jsonb || p_cabeca,
    '{"fantasia":"nada"}'::jsonb || p_corpo,
    '4');
$$;

-- grava e devolve 'ok' ou 'mensagem [hint]'
create or replace function pg_temp.tenta_(p_look jsonb) returns text
language plpgsql as $$
declare
  v_msg  text;
  v_hint text;
begin
  perform public.set_avatar(p_look);
  return 'ok';
exception when others then
  get stacked diagnostics v_msg = message_text, v_hint = pg_exception_hint;
  return v_msg || coalesce(' [' || nullif(v_hint, '') || ']', '');
end $$;

create or replace function pg_temp.salvo_(p_user uuid) returns jsonb
language sql as $$
  select look from public.avatar_look where user_id = p_user;
$$;

-- ─── catálogo do servidor ───────────────────────────────────────────────────
select pg_temp.check_('catálogo v4 carregado',
  (select max(version) = 4 from public.avatar_catalog_version));
select pg_temp.check_('30 campos, 184 opções, 35 Premium, 8 que só se ganham',
  (select count(*) = 30 from public.avatar_catalog_field)
  and (select count(*) = 184 from public.avatar_catalog_option)
  and (select count(*) = 35 from public.avatar_catalog_option where premium)
  and (select count(*) = 8 from public.avatar_catalog_option where earn_only));
select pg_temp.check_('os 5 campos novos nascem na v4',
  (select array_agg(part || '.' || field order by part, field) from public.avatar_catalog_field where since_version = 4)
    = array['cabeca.cilios', 'cabeca.marca', 'cabeca.olhoForma', 'cabeca.sobrancelha', 'corpo.fantasia']);
select pg_temp.check_('as que só se ganham: as 6 fantasias e os 2 gorros de Natal, nenhuma Premium',
  (select array_agg(field || ':' || value order by field, value) from public.avatar_catalog_option where earn_only)
    = array['chapeu:natal', 'chapeu:rena', 'fantasia:abelha', 'fantasia:astronauta', 'fantasia:dino',
            'fantasia:robo', 'fantasia:urso', 'fantasia:vaca']
  and not exists (select 1 from public.avatar_catalog_option where earn_only and premium));
select pg_temp.check_('a Caixa do dia pode dar as 6 fantasias, peso 1',
  (select count(*) = 6 and bool_and(weight = 1 and active and field = 'fantasia') from public.avatar_box_pool));
select pg_temp.check_('todo campo tem opção grátis (tirar é livre)',
  not exists (select 1 from public.avatar_catalog_field f
               where not exists (select 1 from public.avatar_catalog_option o
                                  where o.part = f.part and o.field = f.field and not o.premium and not o.earn_only)));
select pg_temp.check_('nada aposentado até a v4 (o boneco já salvo continua valendo)',
  not exists (select 1 from public.avatar_catalog_field where retired_in is not null)
  and not exists (select 1 from public.avatar_catalog_option where retired_in is not null));
select pg_temp.check_('as 4 escolhas de inclusão ficam só no aparelho, com um valor neutro grátis do campo',
  (select array_agg(field order by field) = array['bracoD', 'bracoE', 'pernaD', 'pernaE']
     from public.avatar_catalog_field where device_only_value is not null)
  and not exists (select 1 from public.avatar_catalog_field f
                   where f.device_only_value is not null
                     and not exists (select 1 from public.avatar_catalog_option o
                                      where o.part = f.part and o.field = f.field
                                        and o.value = f.device_only_value and not o.premium)));
select pg_temp.check_('o app não lê nem escreve o catálogo',
  not has_table_privilege('authenticated', 'public.avatar_catalog_version', 'select,insert,update,delete')
  and not has_table_privilege('authenticated', 'public.avatar_catalog_field', 'select,insert,update,delete')
  and not has_table_privilege('authenticated', 'public.avatar_catalog_option', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.avatar_catalog_version', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.avatar_catalog_field', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.avatar_catalog_option', 'select,insert,update,delete'));
select pg_temp.check_('RLS ligada nas quatro tabelas do boneco',
  (select bool_and(relrowsecurity) and count(*) = 4 from pg_class
    where oid in ('public.avatar_look'::regclass, 'public.avatar_catalog_version'::regclass,
                  'public.avatar_catalog_field'::regclass, 'public.avatar_catalog_option'::regclass)));

-- ─── grants e funções ───────────────────────────────────────────────────────
select pg_temp.check_('o app só lê avatar_look (sem insert, update, delete)',
  has_table_privilege('authenticated', 'public.avatar_look', 'select')
  and not has_table_privilege('authenticated', 'public.avatar_look', 'insert')
  and not has_table_privilege('authenticated', 'public.avatar_look', 'update')
  and not has_table_privilege('authenticated', 'public.avatar_look', 'delete')
  and not has_table_privilege('authenticated', 'public.avatar_look', 'truncate')
  and not has_table_privilege('anon', 'public.avatar_look', 'select,insert,update,delete,truncate'));
select pg_temp.check_('a leitura de avatar_look é só da própria linha (policy)',
  -- (o qual sai sem o "auth." quando auth está no search_path de quem roda)
  (select count(*) = 1
          and bool_and(cmd = 'SELECT' and roles = '{authenticated}'
                       and replace(qual, 'auth.', '') = '(user_id = uid())')
     from pg_policies where schemaname = 'public' and tablename = 'avatar_look'));
select pg_temp.check_('só authenticated chama avatar_access e set_avatar',
  has_function_privilege('authenticated', 'public.avatar_access()', 'execute')
  and has_function_privilege('authenticated', 'public.set_avatar(jsonb,timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.avatar_access()', 'execute')
  and not has_function_privilege('anon', 'public.set_avatar(jsonb,timestamptz)', 'execute'));
select pg_temp.check_('o helper do interruptor não é chamável de fora',
  not has_function_privilege('authenticated', 'public._avatar_allowed(uuid,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public._avatar_allowed(uuid,jsonb)', 'execute'));
select pg_temp.check_('as duas RPCs são security definer com search_path vazio',
  (select count(*) = 2 and bool_and(prosecdef and proconfig = array['search_path=""'])
     from pg_proc where oid in ('public.avatar_access()'::regprocedure, 'public.set_avatar(jsonb,timestamptz)'::regprocedure)));

-- ─── app_config `avatar` ────────────────────────────────────────────────────
select pg_temp.check_('a linha avatar nasce ligada, fechada e com a lista da IA',
  (select (a.value ->> 'enabled')::boolean
          and not (a.value ->> 'open')::boolean
          and jsonb_typeof(a.value -> 'allow_user_ids') = 'array'
          and a.value -> 'allow_user_ids' = coalesce(i.value -> 'allow_user_ids', '[]'::jsonb)
     from public.app_config a
     left join public.app_config i on i.key = 'ai'
    where a.key = 'avatar'));

-- uma chave nova qualquer (só do servidor) e a do iPhone, que nasce à mão no dia da loja
insert into public.app_config (key, value) values
  ('teste_chave_nova', '{"segredo": true}'),
  ('ios_release', '{"version": "1.5.0"}')
on conflict (key) do nothing;
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
set local role authenticated;
select set_config('teste.cfg', (select coalesce(string_agg(key, ',' order by key), '') from public.app_config), true);
reset role;
select pg_temp.check_('authenticated lê do app_config só a versão das lojas (lista do que mostrar)',
  current_setting('teste.cfg') = 'android_release,ios_release');

set local role anon;
do $$
begin
  if has_table_privilege('public.app_config', 'select') then
    perform set_config('teste.anon', (select count(*)::text from public.app_config where key = 'avatar'), true);
  else
    perform set_config('teste.anon', 'sem grant', true);
  end if;
end $$;
reset role;
select pg_temp.check_('anon não vê a linha avatar',
  current_setting('teste.anon') in ('0', 'sem grant'));

-- daqui em diante, a lista é A, B e D (o banco de teste não tem as contas reais)
update public.app_config
   set value = value || jsonb_build_object('allow_user_ids', jsonb_build_array(
         '00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002',
         '00000000-0000-4000-8000-00000000b004'))
 where key = 'avatar';

-- ─── acesso ─────────────────────────────────────────────────────────────────
select pg_temp.como_(null);
select pg_temp.check_('sem login: avatar_access = desligado',
  public.avatar_access() = '{"enabled": false}'::jsonb);
select pg_temp.check_('sem login: set_avatar recusa',
  pg_temp.tenta_(pg_temp.look_()) = 'Not authenticated');

select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
select pg_temp.check_('A na lista: avatar_access = ligado',
  public.avatar_access() = '{"enabled": true}'::jsonb);

select pg_temp.como_('00000000-0000-4000-8000-00000000b003');
select pg_temp.check_('C fora da lista: avatar_access = desligado',
  public.avatar_access() = '{"enabled": false}'::jsonb);
select pg_temp.check_('C fora da lista: avatar_off',
  pg_temp.tenta_(pg_temp.look_()) = 'avatar_off [avatar]');
select pg_temp.check_('C fora da lista: avatar_off vem antes da conferência do look',
  pg_temp.tenta_('"lixo"'::jsonb) = 'avatar_off [avatar]');

update public.app_config set value = value || '{"open": true}' where key = 'avatar';
select pg_temp.check_('open = true: C ganha o boneco',
  public.avatar_access() = '{"enabled": true}'::jsonb);
update public.app_config set value = value || '{"open": false, "enabled": false}' where key = 'avatar';
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
select pg_temp.check_('enabled = false desliga até quem está na lista',
  public.avatar_access() = '{"enabled": false}'::jsonb
  and pg_temp.tenta_(pg_temp.look_()) = 'avatar_off [avatar]');
update public.app_config set value = value || '{"enabled": true}' where key = 'avatar';
select pg_temp.check_('C sem nada gravado',
  not exists (select 1 from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b003'));

-- ─── gravar ─────────────────────────────────────────────────────────────────
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
select pg_temp.check_('A grava um look grátis',
  pg_temp.tenta_(pg_temp.look_()) = 'ok');
select pg_temp.check_('o salvo é o look, com a versão do catálogo do servidor',
  (select look = pg_temp.look_() and catalog_version = 4
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('set_avatar devolve {look, saved_at, updated_at}',
  (select array_agg(k order by k) = array['look', 'saved_at', 'updated_at']
          and r -> 'look' = pg_temp.look_(p_cabeca => '{"cabelo":"coque"}')
     from (select public.set_avatar(pg_temp.look_(p_cabeca => '{"cabelo":"coque"}')) as r) x,
          jsonb_object_keys(r) k
    group by r));

-- saved_at: a hora do Salvar no aparelho, nunca no futuro do servidor
-- (a gravação e a leitura da tabela em comandos separados: um comando só não
-- enxerga o que a função gravou nele)
select set_config('teste.r', public.set_avatar(pg_temp.look_(), '2026-12-10T12:00:00Z')::text, true);
select pg_temp.check_('p_em no passado: saved_at = p_em (updated_at segue do servidor)',
  (current_setting('teste.r')::jsonb ->> 'saved_at')::timestamptz = '2026-12-10T12:00:00Z'::timestamptz
  and (current_setting('teste.r')::jsonb ->> 'updated_at')::timestamptz = now()
  and (select saved_at = '2026-12-10T12:00:00Z'::timestamptz and updated_at = now()
         from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select set_config('teste.r', public.set_avatar(pg_temp.look_(), now() + interval '3 days')::text, true);
select pg_temp.check_('p_em no futuro: saved_at = agora',
  (current_setting('teste.r')::jsonb ->> 'saved_at')::timestamptz = now()
  and (select saved_at = now() from public.avatar_look
        where user_id = '00000000-0000-4000-8000-00000000b001'));
select set_config('teste.r', public.set_avatar(pg_temp.look_(), '2026-12-10T12:00:00Z')::text, true);
select set_config('teste.r', public.set_avatar(pg_temp.look_())::text, true);
select pg_temp.check_('sem p_em: saved_at = agora',
  (current_setting('teste.r')::jsonb ->> 'saved_at')::timestamptz = now()
  and (select saved_at = now() from public.avatar_look
        where user_id = '00000000-0000-4000-8000-00000000b001'));

-- as escolhas de inclusão ficam só no aparelho: a conta guarda o neutro
select set_config('teste.r', public.set_avatar(pg_temp.look_(
  p_corpo => '{"bracoD":"robotico","bracoE":"robotico","pernaD":"protese","pernaE":"robotica"}'))::text, true);
select pg_temp.check_('inclusão: aceita, e a conta guarda e devolve o neutro',
  current_setting('teste.r')::jsonb -> 'look' = pg_temp.look_()
  and pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') = pg_temp.look_());
select pg_temp.check_('inclusão: id desconhecido segue recusado',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"pernaD":"asa"}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('inclusão: campo faltando segue recusado',
  pg_temp.tenta_(pg_temp.look_() #- '{corpo,bracoE}') = 'avatar_invalid [avatar]');
select pg_temp.check_('v = 3.0 é gravado como 3',
  pg_temp.tenta_(pg_temp.look_(p_v => '3.0')) = 'ok');
select pg_temp.check_('... e fica 3',
  pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') ->> 'v' = '3');
select pg_temp.check_('um look v1 (sem os campos da v2) é aceito',
  pg_temp.tenta_(pg_temp.look_(p_v => '1')
                 #- '{cabeca,chapeu}' #- '{corpo,colar}' #- '{corpo,pulso}'
                 #- '{corpo,costas}' #- '{corpo,quadril}' #- '{corpo,mao}') = 'ok');
select pg_temp.check_('... e fica v1, sem os campos da v2, com catalog_version 4',
  (select look ->> 'v' = '1'
          and not (look -> 'cabeca' ? 'chapeu') and not (look -> 'corpo' ? 'mao')
          and (select count(*) from jsonb_object_keys(look -> 'corpo')) = 12
          and catalog_version = 4
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('A volta pro look v3',
  pg_temp.tenta_(pg_temp.look_()) = 'ok');

-- ─── catálogo novo: o que sai deixa de valer só da versão dele em diante ───
-- (simula um bloco v4 à mão, dentro de um savepoint; o bloco gerado de verdade
-- é testado à parte com o --emit)
savepoint catalogo_v5;
insert into public.avatar_catalog_version (version) values (5);
update public.avatar_catalog_option set retired_in = 5
 where part = 'cabeca' and field = 'corCabelo' and value = 'prateado';
insert into public.avatar_catalog_option (part, field, value) values ('cabeca', 'corCabelo', 'azul-claro');
update public.avatar_catalog_field set retired_in = 5 where part = 'corpo' and field = 'quadril';
update public.avatar_catalog_option set retired_in = 5 where part = 'corpo' and field = 'quadril';
select pg_temp.check_('v5: o look v4 com a opção aposentada segue valendo',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"corCabelo":"prateado"}')) = 'ok');
select pg_temp.check_('... e é gravado como v4, com catalog_version 5',
  (select look ->> 'v' = '4' and look -> 'cabeca' ->> 'corCabelo' = 'prateado' and catalog_version = 5
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('v5: o look v5 não pode usar a opção aposentada',
  pg_temp.tenta_(jsonb_set(pg_temp.look4_(p_cabeca => '{"corCabelo":"prateado"}'), '{v}', '5') #- '{corpo,quadril}')
    = 'avatar_invalid [avatar]');
select pg_temp.check_('v5: o look v5 com a opção nova, sem o campo aposentado',
  pg_temp.tenta_(jsonb_set(pg_temp.look4_(p_cabeca => '{"corCabelo":"azul-claro"}'), '{v}', '5') #- '{corpo,quadril}') = 'ok');
select pg_temp.check_('... e é gravado sem o campo aposentado',
  (select look ->> 'v' = '5' and not (look -> 'corpo' ? 'quadril')
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('v5: o look v5 com o campo aposentado é recusado',
  pg_temp.tenta_(jsonb_set(pg_temp.look4_(), '{v}', '5')) = 'avatar_invalid [avatar]');
select pg_temp.check_('v5: o look v4 sem o campo (que ainda valia na v4) é recusado',
  pg_temp.tenta_(pg_temp.look4_() #- '{corpo,quadril}') = 'avatar_invalid [avatar]');
rollback to savepoint catalogo_v5;
select pg_temp.check_('A de volta ao look v3 no catálogo v4',
  pg_temp.tenta_(pg_temp.look_()) = 'ok'
  and (select catalog_version = 4 from public.avatar_look
        where user_id = '00000000-0000-4000-8000-00000000b001'));

-- ─── v4: o boneco já salvo continua valendo, e o rosto novo é de todos ──────
select pg_temp.check_('v4: um look v3 continua sendo gravado como v3, sem os campos novos',
  (select look ->> 'v' = '3' and not (look -> 'cabeca' ? 'olhoForma') and not (look -> 'corpo' ? 'fantasia')
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('v4: free grava o rosto novo (olhos, sobrancelha, cílios, sardas)',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"olhoForma":"amendoado","sobrancelha":"grossa","cilios":"longos","marca":"sardas","cabelo":"dreads"}')) = 'ok');
select pg_temp.check_('... e é gravado como v4',
  (select look ->> 'v' = '4' and look -> 'cabeca' ->> 'marca' = 'sardas'
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('v4: look v4 sem um campo novo é recusado',
  pg_temp.tenta_(pg_temp.look4_() #- '{cabeca,cilios}') = 'avatar_invalid [avatar]');
select pg_temp.check_('v4: fantasia num look v3 é recusada (o campo não existe na v3)',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"fantasia":"vaca"}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('A de volta ao look v3',
  pg_temp.tenta_(pg_temp.look_()) = 'ok');

-- ─── avatar_invalid ─────────────────────────────────────────────────────────
select pg_temp.check_('id desconhecido',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"cabelo":"pompadour-azul"}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('id que existe, mas em outro campo',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"mao":"corrente"}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('campo extra no corpo',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"asa":"nada"}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('chave extra no topo',
  pg_temp.tenta_(pg_temp.look_() || '{"foto":"x"}') = 'avatar_invalid [avatar]');
select pg_temp.check_('campo faltando (v3 sem chapeu)',
  pg_temp.tenta_(pg_temp.look_() #- '{cabeca,chapeu}') = 'avatar_invalid [avatar]');
select pg_temp.check_('campo da v2 num look v1',
  pg_temp.tenta_(pg_temp.look_(p_v => '1')
                 #- '{corpo,colar}' #- '{corpo,pulso}' #- '{corpo,costas}'
                 #- '{corpo,quadril}' #- '{corpo,mao}') = 'avatar_invalid [avatar]');
select pg_temp.check_('v = 0',   pg_temp.tenta_(pg_temp.look_(p_v => '0')) = 'avatar_invalid [avatar]');
select pg_temp.check_('v = 5',   pg_temp.tenta_(pg_temp.look4_() || '{"v":5}') = 'avatar_invalid [avatar]');
select pg_temp.check_('v = 2.5', pg_temp.tenta_(pg_temp.look_(p_v => '2.5')) = 'avatar_invalid [avatar]');
select pg_temp.check_('v = -1',  pg_temp.tenta_(pg_temp.look_(p_v => '-1')) = 'avatar_invalid [avatar]');
select pg_temp.check_('v enorme', pg_temp.tenta_(pg_temp.look_(p_v => '1e300')) = 'avatar_invalid [avatar]');
select pg_temp.check_('v como texto', pg_temp.tenta_(pg_temp.look_(p_v => '"3"')) = 'avatar_invalid [avatar]');
select pg_temp.check_('v nulo', pg_temp.tenta_(pg_temp.look_(p_v => 'null')) = 'avatar_invalid [avatar]');
select pg_temp.check_('sem v', pg_temp.tenta_(pg_temp.look_() - 'v') = 'avatar_invalid [avatar]');
select pg_temp.check_('sem corpo', pg_temp.tenta_(pg_temp.look_() - 'corpo') = 'avatar_invalid [avatar]');
select pg_temp.check_('cabeca como lista',
  pg_temp.tenta_(jsonb_set(pg_temp.look_(), '{cabeca}', '["tom-6"]')) = 'avatar_invalid [avatar]');
select pg_temp.check_('valor número',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"pele":3}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('valor nulo',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"pele":null}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('valor objeto',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"pele":{"id":"tom-6"}}')) = 'avatar_invalid [avatar]');
select pg_temp.check_('objeto gigante (> 8 KB)',
  pg_temp.tenta_(jsonb_set(pg_temp.look_(), '{corpo,de}', to_jsonb(repeat('a', 9000)))) = 'avatar_invalid [avatar]');
select pg_temp.check_('objeto gigante no topo (> 8 KB)',
  pg_temp.tenta_(pg_temp.look_() || jsonb_build_object('x', repeat('a', 9000))) = 'avatar_invalid [avatar]');
select pg_temp.check_('null do SQL', pg_temp.tenta_(null) = 'avatar_invalid [avatar]');
select pg_temp.check_('null do JSON', pg_temp.tenta_('null'::jsonb) = 'avatar_invalid [avatar]');
select pg_temp.check_('lista no topo', pg_temp.tenta_('[]'::jsonb) = 'avatar_invalid [avatar]');
select pg_temp.check_('texto no topo', pg_temp.tenta_('"bia"'::jsonb) = 'avatar_invalid [avatar]');
select pg_temp.check_('objeto vazio', pg_temp.tenta_('{}'::jsonb) = 'avatar_invalid [avatar]');
select pg_temp.check_('nenhuma recusa mexeu no salvo',
  pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') = pg_temp.look_());

-- ─── Premium ────────────────────────────────────────────────────────────────
select pg_temp.check_('free trocando pra uma Premium nova: premium_required',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"chapeu":"bone"}')) = 'premium_required [avatar]');
select pg_temp.check_('... e o salvo não mudou',
  pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') = pg_temp.look_());
select pg_temp.como_('00000000-0000-4000-8000-00000000b004');
select pg_temp.check_('free sem nada salvo também precisa do Premium',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"blazer"}')) = 'premium_required [avatar]');
select pg_temp.check_('... e não ganhou linha',
  pg_temp.salvo_('00000000-0000-4000-8000-00000000b004') is null);
select pg_temp.check_('free sem nada salvo grava o grátis',
  pg_temp.tenta_(pg_temp.look_()) = 'ok');

select pg_temp.como_('00000000-0000-4000-8000-00000000b002');
select pg_temp.check_('Premium grava Premium',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"chapeu":"bone","oculos":"sol"}',
                               p_corpo => '{"cima":"blazer","mao":"livro","pes":"tenis"}')) = 'ok');

-- A assina, veste três Premium, e a assinatura acaba
update public.profile set subscription_tier = 'premium' where id = '00000000-0000-4000-8000-00000000b001';
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
select pg_temp.check_('A Premium veste blazer, livro e o fone no pescoço',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"blazer","mao":"livro","colar":"fone"}')) = 'ok');
update public.profile set subscription_tier = 'free' where id = '00000000-0000-4000-8000-00000000b001';

select pg_temp.check_('free mantendo as Premium que já vestia (e trocando uma cor)',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"blazer","mao":"livro","colar":"fone","corCima":"marinho"}')) = 'ok');
select pg_temp.check_('free trocando o blazer por outra Premium: premium_required',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"regata","mao":"livro","colar":"fone"}')) = 'premium_required [avatar]');
select pg_temp.check_('free trocando o livro por outra Premium no mesmo campo: premium_required',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"blazer","mao":"planta","colar":"fone"}')) = 'premium_required [avatar]');
select pg_temp.check_('o mesmo id em OUTRO campo é peça nova: premium_required',
  pg_temp.tenta_(pg_temp.look_(p_cabeca => '{"chapeu":"fone"}',
                               p_corpo => '{"cima":"blazer","mao":"livro","colar":"fone"}')) = 'premium_required [avatar]');
select pg_temp.check_('free tirando o blazer (fica o resto)',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"camiseta","mao":"livro","colar":"fone"}')) = 'ok');
select pg_temp.check_('free pondo o blazer de volta: premium_required',
  pg_temp.tenta_(pg_temp.look_(p_corpo => '{"cima":"blazer","mao":"livro","colar":"fone"}')) = 'premium_required [avatar]');
select pg_temp.check_('free tirando tudo',
  pg_temp.tenta_(pg_temp.look_()) = 'ok');
select pg_temp.check_('o salvo de A é o último aceito',
  pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') = pg_temp.look_());

-- ─── v4: as peças que só se ganham (avatar_owned, da presença) ──────────────
-- A e D são free, B é Premium. O inventário é escrito aqui como o servidor da
-- presença escreve (o app não escreve nele).
select pg_temp.check_('free com fantasia que não tem: item_required',
  pg_temp.tenta_(pg_temp.look4_(p_corpo => '{"fantasia":"vaca"}')) = 'item_required [avatar]');
select pg_temp.check_('... e o salvo não mudou',
  pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') = pg_temp.look_());
select pg_temp.check_('gorro de Natal (evento) que não tem: item_required',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"chapeu":"natal"}')) = 'item_required [avatar]');
select pg_temp.check_('fantasia e Premium juntos, sem nenhum dos dois: item_required vem antes',
  pg_temp.tenta_(pg_temp.look4_(p_corpo => '{"fantasia":"urso","cima":"blazer"}')) = 'item_required [avatar]');
select pg_temp.como_('00000000-0000-4000-8000-00000000b002');
select pg_temp.check_('Premium com fantasia que não tem: item_required (o Premium não libera)',
  pg_temp.tenta_(pg_temp.look4_(p_corpo => '{"fantasia":"vaca"}')) = 'item_required [avatar]');

insert into public.avatar_owned (user_id, part, field, value, source, ref) values
  ('00000000-0000-4000-8000-00000000b001', 'corpo', 'fantasia', 'vaca', 'caixa', 'teste'),
  ('00000000-0000-4000-8000-00000000b001', 'cabeca', 'chapeu', 'bone', 'parceria', 'teste');
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
select pg_temp.check_('free com a fantasia que ganhou',
  pg_temp.tenta_(pg_temp.look4_(p_corpo => '{"fantasia":"vaca"}')) = 'ok');
select pg_temp.check_('... e a conta guarda a fantasia',
  (select look -> 'corpo' ->> 'fantasia' = 'vaca'
     from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('free trocando pra uma fantasia que não tem: item_required',
  pg_temp.tenta_(pg_temp.look4_(p_corpo => '{"fantasia":"urso"}')) = 'item_required [avatar]');
select pg_temp.check_('free com uma Premium que ganhou (o boné de parceria), sem assinar',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"chapeu":"bone"}', p_corpo => '{"fantasia":"vaca"}')) = 'ok');
select pg_temp.check_('free com uma Premium que não ganhou nem vestia: premium_required',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"chapeu":"bone"}', p_corpo => '{"fantasia":"vaca","cima":"blazer"}'))
    = 'premium_required [avatar]');
select pg_temp.como_('00000000-0000-4000-8000-00000000b004');
select pg_temp.check_('o inventário de A não vale pra D',
  pg_temp.tenta_(pg_temp.look4_(p_corpo => '{"fantasia":"vaca"}')) = 'item_required [avatar]');

-- a caixa desfeita tira a peça do inventário, mas não do boneco
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
delete from public.avatar_owned
 where user_id = '00000000-0000-4000-8000-00000000b001' and field = 'fantasia' and value = 'vaca';
select pg_temp.check_('caixa desfeita: a fantasia que já vestia fica (trocando outra coisa)',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"chapeu":"bone","marca":"pinta"}', p_corpo => '{"fantasia":"vaca"}')) = 'ok');
select pg_temp.check_('caixa desfeita: tirar a fantasia é livre',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"chapeu":"bone"}')) = 'ok');
select pg_temp.check_('caixa desfeita: vestir de novo pede a peça (item_required)',
  pg_temp.tenta_(pg_temp.look4_(p_cabeca => '{"chapeu":"bone"}', p_corpo => '{"fantasia":"vaca"}')) = 'item_required [avatar]');
select pg_temp.check_('A de volta ao look v3 grátis',
  pg_temp.tenta_(pg_temp.look_()) = 'ok');
delete from public.avatar_owned where user_id = '00000000-0000-4000-8000-00000000b001';

-- ─── a tela chama como o app (role authenticated) ───────────────────────────
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
set local role authenticated;
do $$
begin
  perform set_config('teste.rpc',
    (public.set_avatar(jsonb_build_object('v', 3,
       'cabeca', '{"pele":"tom-2","cabelo":"chanel","corCabelo":"castanho-escuro","olhos":"castanho",
                   "barba":"nada","oculos":"nada","brinco":"ponto","chapeu":"nada"}'::jsonb,
       'corpo', '{"de":"marina","pele":"tom-2","cima":"blusa","corCima":"coral","baixo":"saia",
                  "corBaixo":"marinho","pes":"bota","corPes":"branco","bracoD":"sem","bracoE":"sem",
                  "pernaD":"sem","pernaE":"sem","colar":"nada","pulso":"nada","costas":"nada",
                  "quadril":"nada","mao":"nada"}'::jsonb)) -> 'look' -> 'corpo' ->> 'de')
    || ' ' || (public.avatar_access() ->> 'enabled'), true);
end $$;
reset role;
select pg_temp.check_('as RPCs funcionam com a role do app',
  current_setting('teste.rpc') = 'marina true');

-- ─── leitura e escrita direta ───────────────────────────────────────────────
select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
set local role authenticated;
select set_config('teste.ler', (select coalesce(string_agg(user_id::text, ','), '') from public.avatar_look), true);
reset role;
select pg_temp.check_('A lê só a própria linha (B também tem uma)',
  current_setting('teste.ler') = '00000000-0000-4000-8000-00000000b001'
  and exists (select 1 from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b002'));

select pg_temp.como_('00000000-0000-4000-8000-00000000b003');
set local role authenticated;
select set_config('teste.ler', (select count(*)::text from public.avatar_look), true);
reset role;
select pg_temp.check_('C não lê nada', current_setting('teste.ler') = '0');

select pg_temp.como_('00000000-0000-4000-8000-00000000b001');
set local role authenticated;
do $$
declare
  r text := '';
begin
  begin
    insert into public.avatar_look (user_id, look, catalog_version)
    values ('00000000-0000-4000-8000-00000000b003', '{"v":3,"cabeca":{},"corpo":{}}', 3);
    r := r || 'insert:ok ';
  exception when others then r := r || 'insert:' || sqlstate || ' ';
  end;
  begin
    update public.avatar_look set look = look || '{"v":9}' where user_id = auth.uid();
    r := r || 'update:ok ';
  exception when others then r := r || 'update:' || sqlstate || ' ';
  end;
  begin
    delete from public.avatar_look where user_id = auth.uid();
    r := r || 'delete:ok ';
  exception when others then r := r || 'delete:' || sqlstate || ' ';
  end;
  perform set_config('teste.dml', r, true);
end $$;
reset role;
select pg_temp.check_('insert, update e delete direto recusados (42501)',
  current_setting('teste.dml') = 'insert:42501 update:42501 delete:42501 ');
select pg_temp.check_('... e nada mudou',
  (select count(*) = 2 from public.avatar_look
    where user_id in ('00000000-0000-4000-8000-00000000b001', '00000000-0000-4000-8000-00000000b002',
                      '00000000-0000-4000-8000-00000000b003'))
  and pg_temp.salvo_('00000000-0000-4000-8000-00000000b001') ->> 'v' = '3');

-- ─── exclusão da conta (o caminho da delete-account) ─────────────────────────
delete from public.profile where id = '00000000-0000-4000-8000-00000000b001';
delete from auth.users where id = '00000000-0000-4000-8000-00000000b001';
select pg_temp.check_('excluir a conta leva o boneco',
  not exists (select 1 from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b001'));
select pg_temp.check_('... e só o dela',
  exists (select 1 from public.avatar_look where user_id = '00000000-0000-4000-8000-00000000b002'));

rollback;
