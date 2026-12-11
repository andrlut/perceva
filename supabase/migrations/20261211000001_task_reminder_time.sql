-- Lembrete por prática (docs/lembrete-widget-medida-spec.md §1.2).
--
-- A pessoa escolhe UM horário pra ser lembrada de uma prática. Fica no
-- servidor, e não só no aparelho, pra sobreviver a reinstalação, valer em
-- dois aparelhos e o conector (MCP) conseguir ler.
--
--   reminder_time  hora LOCAL da pessoa, sem fuso (igual ao horário do Daily
--                  Brief, que mora nas preferências do aparelho). null = sem
--                  lembrete, que é o estado de toda prática existente.
--
-- O que NÃO muda:
--   - `task_template` não ganha a coluna: lembrete é escolha pessoal, não
--     vem do catálogo. `start_task_from_template` e os outros inserts em
--     `task` listam as colunas uma a uma, então a prática adotada nasce sem
--     lembrete.
--   - Nenhum trigger de `task` olha pra ela: `enforce_free_limit` é de
--     insert, e os de `template_id` / `origin_template_id` são por coluna.
--   - RLS: a policy de update do dono já cobre a linha inteira. O app grava
--     pelo mesmo update do formulário da prática.
--   - Economia: nada aqui cria XP nem moeda.
--
-- O agendamento é todo no aparelho (notificações locais). O servidor só
-- guarda a hora.

alter table public.task
  add column if not exists reminder_time time null;

comment on column public.task.reminder_time is
  'Hora local (sem fuso) do lembrete desta prática; null = sem lembrete. '
  'O app arma notificações locais só nos dias em que a prática está agendada.';
