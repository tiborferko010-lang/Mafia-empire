-- Atomic bank transfers for Mafia Empire.
-- Apply this migration before deploying the server code that calls the RPC.
create or replace function public.perform_bank_operation(
  p_username text,
  p_amount bigint,
  p_direction text,
  p_today date,
  p_base_actions integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_player public.players%rowtype;
  v_available_actions integer;
begin
  if p_username is null or length(trim(p_username)) = 0
     or p_amount is null or p_amount <= 0 or p_amount > 10000000
     or p_direction is null or p_direction not in ('deposit', 'withdraw')
     or p_today is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_operation');
  end if;

  select * into v_player
  from public.players
  where username = p_username
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'player_not_found');
  end if;

  v_available_actions := case
    when v_player.bank_actions_day = p_today
      then coalesce(v_player.bank_actions, p_base_actions)
    else greatest(0, p_base_actions) + coalesce(v_player.bank_actions_bonus, 0)
  end;

  if v_available_actions <= 0 then
    return jsonb_build_object('ok', false, 'code', 'bank_actions_exhausted');
  end if;

  if p_direction = 'deposit' and coalesce(v_player.cash, 0) < p_amount then
    return jsonb_build_object('ok', false, 'code', 'insufficient_cash');
  end if;

  if p_direction = 'withdraw' and coalesce(v_player.bank, 0) < p_amount then
    return jsonb_build_object('ok', false, 'code', 'insufficient_bank');
  end if;

  update public.players
  set cash = case
        when p_direction = 'deposit' then coalesce(cash, 0) - p_amount
        else coalesce(cash, 0) + p_amount
      end,
      bank = case
        when p_direction = 'deposit' then bank + p_amount
        else bank - p_amount
      end,
      bank_actions = v_available_actions - 1,
      bank_actions_day = p_today
  where username = p_username
  returning * into v_player;

  return jsonb_build_object('ok', true, 'player', to_jsonb(v_player));
end;
$function$;

revoke all on function public.perform_bank_operation(text, bigint, text, date, integer) from public;
revoke all on function public.perform_bank_operation(text, bigint, text, date, integer) from anon;
revoke all on function public.perform_bank_operation(text, bigint, text, date, integer) from authenticated;
grant execute on function public.perform_bank_operation(text, bigint, text, date, integer) to service_role;
