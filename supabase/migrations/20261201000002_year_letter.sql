-- migration: 20261201000002_year_letter.sql
-- purpose: guarda a "Carta pra 2027" (campanha de fim de ano): até 3 desejos
--          da pessoa pro ano que vem, cada um com a sua área e, se ela quiser,
--          o primeiro passo — uma prática do catálogo que ela adotou.
--
-- affected tables: year_letter (nova)
-- new rpcs:        none (o cliente escreve direto, sob RLS)
-- breaking?        no — tabela nova, nada existente muda
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--
--   VERSIONADA, como life_vision (20261118000001). Guardar = uma linha nova; a
--   carta vigente de um ano é a mais recente por created_at. Não existe UPDATE
--   (nem policy, nem grant): reescrever nunca perde o que foi escrito antes, e
--   é esse histórico que a devolução do fim do ano vai ler. A pessoa apaga a
--   carta inteira quando quiser (LGPD art. 18) — DELETE self.
--
--   O texto do desejo é íntimo (saúde, fé, dinheiro, família) e é só da
--   pessoa: RLS self-only, nenhuma função lê esta tabela, nada dela vai pro
--   cartão que a pessoa manda pra testemunha nem pra IA. O que aparece pra
--   fora é o `wish_N_template`: o id de uma prática do CATÁLOGO, cujo título é
--   texto do sistema, nunca digitado pela pessoa.
--
--   `wish_N_task_id` liga o desejo à prática de verdade (a que ela conclui em
--   Práticas). Prática apagada ou template retirado → some o vínculo, o desejo
--   fica.
--
--   A campanha é grátis: não há trava de plano aqui. Adotar prática do
--   catálogo já é ilimitado no free (20260925000001).
--
--   O trigger de validação é SECURITY INVOKER: lê `task` sob a RLS de quem
--   insere, então `wish_N_task_id` só passa se a prática for DA PESSOA (a FK
--   sozinha aceitaria o id de outra conta e revelaria que ele existe). Também
--   segura enxurrada: no máximo 30 versões em 24 h por pessoa.
--
--   PK surrogada (`id`), de propósito: tabela cuja PK é só FKs vira junção N:N
--   pro PostgREST e deixa ambíguo o embed entre as tabelas que ela liga
--   (incidente de 2026-11-15, partner_campaign_track).

begin;

create table if not exists public.year_letter (
  id              uuid primary key default gen_random_uuid(),
  character_id    uuid not null references public.character(id) on delete cascade,
  -- O ano que a carta deseja (2027 na primeira campanha).
  year            smallint not null check (year between 2027 and 2100),

  wish_1          text not null
                  check (char_length(wish_1) <= 200 and char_length(btrim(wish_1)) between 1 and 140),
  wish_1_dim      text not null references public.dimension(id),
  wish_1_template text references public.task_template(id) on delete set null,
  wish_1_task_id  uuid references public.task(id) on delete set null,

  wish_2          text
                  check (wish_2 is null
                         or (char_length(wish_2) <= 200 and char_length(btrim(wish_2)) between 1 and 140)),
  wish_2_dim      text references public.dimension(id),
  wish_2_template text references public.task_template(id) on delete set null,
  wish_2_task_id  uuid references public.task(id) on delete set null,

  wish_3          text
                  check (wish_3 is null
                         or (char_length(wish_3) <= 200 and char_length(btrim(wish_3)) between 1 and 140)),
  wish_3_dim      text references public.dimension(id),
  wish_3_template text references public.task_template(id) on delete set null,
  wish_3_task_id  uuid references public.task(id) on delete set null,

  created_at      timestamptz not null default now(),

  -- Desejo preenchido tem área; área sem desejo não existe.
  constraint year_letter_wish_2_dim check ((wish_2 is null) = (wish_2_dim is null)),
  constraint year_letter_wish_3_dim check ((wish_3 is null) = (wish_3_dim is null)),
  -- Primeiro passo sem desejo não existe.
  constraint year_letter_wish_2_step
    check (wish_2 is not null or (wish_2_template is null and wish_2_task_id is null)),
  constraint year_letter_wish_3_step
    check (wish_3 is not null or (wish_3_template is null and wish_3_task_id is null))
);

create index if not exists year_letter_char_year_created_idx
  on public.year_letter (character_id, year, created_at desc);

comment on table public.year_letter is
  'Carta pro ano que vem (campanha de fim de ano): uma linha por versão; a '
  'vigente de um ano é a mais recente. Escrita pelo cliente sob RLS, sem '
  'update; a pessoa apaga. O texto do desejo é privado: só wish_N_template '
  '(prática do catálogo) aparece no cartão compartilhado.';

-- ─── Validação (SECURITY INVOKER, só no INSERT) ─────────────────────────────

create or replace function public.year_letter_validate()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_task     uuid;
  v_template text;
  i          int;
begin
  -- wish_N_task_id: só uma prática da própria pessoa (a RLS de task filtra) e,
  -- quando o desejo aponta um template, a prática tem que ter vindo dele.
  for i in 1..3 loop
    if i = 1 then
      v_task := new.wish_1_task_id; v_template := new.wish_1_template;
    elsif i = 2 then
      v_task := new.wish_2_task_id; v_template := new.wish_2_template;
    else
      v_task := new.wish_3_task_id; v_template := new.wish_3_template;
    end if;

    if v_task is not null and not exists (
      select 1 from public.task t
      where t.id = v_task
        and t.character_id = new.character_id
        and (v_template is null or t.template_id = v_template)
    ) then
      raise exception 'o primeiro passo do desejo % não é uma prática sua', i
        using errcode = '22023';
    end if;
  end loop;

  -- Enxurrada: no máximo 30 versões em 24 h.
  if (
    select count(*) from public.year_letter l
    where l.character_id = new.character_id
      and l.created_at > now() - interval '24 hours'
  ) >= 30 then
    raise exception 'muitas versões em 24 horas' using errcode = '54000';
  end if;

  return new;
end;
$$;

revoke execute on function public.year_letter_validate() from public, anon, authenticated;

drop trigger if exists year_letter_validate on public.year_letter;
create trigger year_letter_validate
  before insert on public.year_letter
  for each row execute function public.year_letter_validate();

-- ─── RLS: self-only, sem update ─────────────────────────────────────────────

alter table public.year_letter enable row level security;

drop policy if exists "year_letter_self_select" on public.year_letter;
create policy "year_letter_self_select" on public.year_letter
  for select to authenticated using (character_id = auth.uid());

drop policy if exists "year_letter_self_insert" on public.year_letter;
create policy "year_letter_self_insert" on public.year_letter
  for insert to authenticated with check (character_id = auth.uid());

drop policy if exists "year_letter_self_delete" on public.year_letter;
create policy "year_letter_self_delete" on public.year_letter
  for delete to authenticated using (character_id = auth.uid());

-- O grant padrão do Supabase dá ALL pra anon/authenticated em tabela nova.
-- Fica só o necessário; id e created_at são do servidor.
revoke all on public.year_letter from public, anon, authenticated;
grant select, delete on public.year_letter to authenticated;
grant insert (
  character_id, year,
  wish_1, wish_1_dim, wish_1_template, wish_1_task_id,
  wish_2, wish_2_dim, wish_2_template, wish_2_task_id,
  wish_3, wish_3_dim, wish_3_template, wish_3_task_id
) on public.year_letter to authenticated;

commit;
