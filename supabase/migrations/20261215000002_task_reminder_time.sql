-- migration: 20261215000002_task_reminder_time.sql
-- (escrita como 20261211000001 na PR #627 do Artur; renumerada na aplicação, 15/12)
-- purpose: lembrete por prática (docs/lembrete-widget-medida-spec.md §1.2).
--
--   A pessoa escolhe UM horário pra ser lembrada de uma prática. Fica no
--   servidor, e não só no aparelho, pra sobreviver a reinstalação, valer em
--   dois aparelhos e o conector (MCP) conseguir ler.
--
--   reminder_time: hora LOCAL da pessoa, sem fuso (igual ao horário do Daily
--   Brief, que mora nas preferências do aparelho). null = sem lembrete, que
--   é o estado de toda prática existente.
--
-- affected tables: task (coluna nova, anulável)
-- new rpcs:        none
-- breaking?        no — coluna anulável sem default; nenhum app em circulação
--                  a lê nem escreve. O app novo só manda a coluna quando o
--                  lembrete foi ligado ou mudou, então esta migration precisa
--                  estar aplicada ANTES do OTA que traz o formulário novo.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar.
--   task_template não ganha a coluna: lembrete é escolha pessoal, não vem do
--     catálogo. start_task_from_template e os outros inserts em task listam
--     as colunas uma a uma, então a prática adotada nasce sem lembrete.
--   nenhum trigger de task olha pra ela: enforce_free_limit é de insert, e os
--     de template_id / origin_template_id são por coluna.
--   RLS: a policy de update do dono já cobre a linha inteira. O app grava
--     pelo mesmo update do formulário da prática.
--   economia: nada aqui cria XP nem moeda.
--   o agendamento é todo no aparelho (notificações locais). O servidor só
--     guarda a hora.

begin;

alter table public.task
  add column if not exists reminder_time time null;

comment on column public.task.reminder_time is
  'Hora local (sem fuso) do lembrete desta prática; null = sem lembrete. '
  'O app arma notificações locais só nos dias em que a prática está agendada.';

commit;
