-- migration: 20261218000007_mcp_undo_spent_guard.sql
-- purpose: o desfazer pelo conector (mcp_undo_completion) só desfaz quando o
--          saldo ainda cobre o que aquela conclusão pagou. Se as moedas (ou o
--          XP) já não estão lá, responde 'spent' e não mexe em nada.
--
-- affected tables: nenhuma
-- new rpcs:        none (redefine mcp_undo_completion, da 20261218000005)
-- breaking?       no — o conector 0.9.1 entende 'spent'; um conector mais
--                 antigo cai no ramo "Nothing was undone", que é verdade.
--
-- notes:
--   migrations são write-once; nunca editar depois de aplicar
--   - O estorno do app (delete_task_completion) não muda aqui. Com a guarda,
--     o que sai do saldo é sempre o valor que a conclusão pagou, e é isso que
--     a resposta do chat devolve.
--   - Ordem das travas: a conclusão (for update) e depois o personagem
--     (for update), a mesma ordem em que o desfazer já tocava os dois.

begin;

create or replace function public.mcp_undo_completion(p_completion_id uuid)
returns json
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_comp record;
  v_char record;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select id, task_id, source, created_at, completed_local_date, xp_granted, coins_granted
  into v_comp
  from public.task_completion
  where id = p_completion_id and character_id = v_uid
  -- Dois desfazer da mesma conclusão ao mesmo tempo: o segundo espera, não
  -- acha mais a linha e responde not_found, em vez de estornar duas vezes.
  for update;
  if not found then
    return json_build_object('status', 'not_found');
  end if;
  if v_comp.source <> 'mcp' then
    return json_build_object('status', 'not_from_chat');
  end if;
  if v_comp.created_at < now() - interval '24 hours' then
    return json_build_object('status', 'too_old');
  end if;

  -- O saldo tem que cobrir o estorno inteiro. A trava vale até o fim da
  -- transação. (Um resgate em paralelo lê o saldo sem trava e pode deixá-lo
  -- negativo, como dois resgates em paralelo já podiam; nada é cunhado.)
  select coins, total_xp into v_char
  from public.character
  where id = v_uid
  for update;
  if v_char.coins < v_comp.coins_granted or v_char.total_xp < v_comp.xp_granted then
    return json_build_object(
      'status', 'spent',
      'task_id', v_comp.task_id,
      'local_date', v_comp.completed_local_date,
      'coins_granted', v_comp.coins_granted
    );
  end if;

  perform public.delete_task_completion(p_completion_id);

  return json_build_object(
    'status', 'undone',
    'task_id', v_comp.task_id,
    'local_date', v_comp.completed_local_date,
    'xp_returned', v_comp.xp_granted,
    'coins_returned', v_comp.coins_granted
  );
end $function$;

revoke execute on function public.mcp_undo_completion(uuid) from public, anon;
grant execute on function public.mcp_undo_completion(uuid) to authenticated;

commit;
