-- Integration checks for atomic and idempotent player cash transfers.
insert into public.players (username, role, cash, bank, bank_actions, bank_actions_day, bank_actions_bonus)
values
  ('sender', 'player', 1000, 0, 20, current_date, 0),
  ('recipient', 'player', 200, 0, 20, current_date, 0),
  ('parallel_sender', 'player', 1000, 0, 20, current_date, 0),
  ('parallel_recipient', 'player', 0, 0, 20, current_date, 0);

set role service_role;

do $test$
declare v_result jsonb;
begin
  v_result := public.perform_player_cash_transfer('11111111-1111-4111-8111-111111111111','sender','recipient',250);
  if v_result->>'ok' <> 'true' or v_result->>'duplicate' <> 'false' then raise exception 'Initial transfer failed: %', v_result; end if;
  if (select cash from public.players where username='sender') <> 750 or (select cash from public.players where username='recipient') <> 450 then raise exception 'Balances incorrect after first transfer'; end if;
  v_result := public.perform_player_cash_transfer('11111111-1111-4111-8111-111111111111','sender','recipient',250);
  if v_result->>'ok' <> 'true' or v_result->>'duplicate' <> 'true' then raise exception 'Idempotent retry was not recognized: %', v_result; end if;
  if (select cash from public.players where username='sender') <> 750 or (select cash from public.players where username='recipient') <> 450 then raise exception 'Duplicate request moved money a second time'; end if;
  v_result := public.perform_player_cash_transfer('11111111-1111-4111-8111-111111111111','sender','recipient',100);
  if v_result->>'ok' <> 'false' or v_result->>'code' <> 'request_id_conflict' then raise exception 'Reused idempotency key with changed payload was accepted: %', v_result; end if;
  v_result := public.perform_player_cash_transfer('22222222-2222-4222-8222-222222222222','sender','recipient',9999);
  if v_result->>'ok' <> 'false' or v_result->>'code' <> 'insufficient_cash' then raise exception 'Insufficient balance was not rejected: %', v_result; end if;
  if (select cash from public.players where username='sender') <> 750 or (select cash from public.players where username='recipient') <> 450 then raise exception 'Failed transfer changed balances'; end if;
  v_result := public.perform_player_cash_transfer('33333333-3333-4333-8333-333333333333','sender','recipient',1);
  if v_result->>'ok' <> 'true' then raise exception 'Valid follow-up transfer failed: %', v_result; end if;
end;
$test$;

reset role;
