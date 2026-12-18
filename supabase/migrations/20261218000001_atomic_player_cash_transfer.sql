-- Atomic player-to-player cash transfers with request idempotency.
-- Apply this migration before deploying the server code that calls the RPC.
create table if not exists public.player_cash_transfers (
  request_id uuid primary key,
  sender_username text not null,
  recipient_username text not null,
  amount bigint not null check (amount > 0),
  created_at timestamptz not null default now()
);

revoke all on table public.player_cash_transfers from public;
revoke all on table public.player_cash_transfers from anon;
revoke all on table public.player_cash_transfers from authenticated;
grant select, insert on table public.player_cash_transfers to service_role;

create or replace function public.perform_player_cash_transfer(
  p_request_id uuid,
  p_sender_username text,
  p_recipient_username text,
  p_amount bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_sender public.players%rowtype;
  v_recipient public.players%rowtype;
  v_existing public.player_cash_transfers%rowtype;
  v_inserted uuid;
begin
  if p_request_id is null
     or p_sender_username is null or length(trim(p_sender_username)) = 0
     or p_recipient_username is null or length(trim(p_recipient_username)) = 0
     or lower(trim(p_sender_username)) = lower(trim(p_recipient_username))
     or p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    return jsonb_build_object('ok', false, 'code', 'invalid_operation');
  end if;

  -- Lock both accounts in a stable order to prevent lost updates and deadlocks
  -- when two players send money to each other at the same time.
  perform p.username
  from public.players as p
  where p.username in (p_sender_username, p_recipient_username)
  order by p.username
  for update;

  select * into v_sender
  from public.players
  where username = p_sender_username;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'player_not_found');
  end if;

  select * into v_recipient
  from public.players
  where username = p_recipient_username;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'player_not_found');
  end if;

  if v_recipient.role = 'owner' then
    return jsonb_build_object('ok', false, 'code', 'target_owner');
  end if;

  -- Check the idempotency key after locking accounts. A retry of the same
  -- request returns success without moving money again.
  select * into v_existing
  from public.player_cash_transfers
  where request_id = p_request_id;

  if found then
    if v_existing.sender_username <> p_sender_username
       or v_existing.recipient_username <> p_recipient_username
       or v_existing.amount <> p_amount then
      return jsonb_build_object('ok', false, 'code', 'request_id_conflict');
    end if;

    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'sender', to_jsonb(v_sender),
      'recipient_username', v_recipient.username,
      'recipient_cash', v_recipient.cash
    );
  end if;

  if coalesce(v_sender.cash, 0) < p_amount then
    return jsonb_build_object('ok', false, 'code', 'insufficient_cash');
  end if;

  insert into public.player_cash_transfers (
    request_id, sender_username, recipient_username, amount
  ) values (
    p_request_id, p_sender_username, p_recipient_username, p_amount
  )
  on conflict (request_id) do nothing
  returning request_id into v_inserted;

  if v_inserted is null then
    -- A different concurrent request claimed this key while this call waited.
    select * into v_existing
    from public.player_cash_transfers
    where request_id = p_request_id;

    if v_existing.sender_username = p_sender_username
       and v_existing.recipient_username = p_recipient_username
       and v_existing.amount = p_amount then
      select * into v_sender from public.players where username = p_sender_username;
      select * into v_recipient from public.players where username = p_recipient_username;
      return jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'sender', to_jsonb(v_sender),
        'recipient_username', v_recipient.username,
        'recipient_cash', v_recipient.cash
      );
    end if;

    return jsonb_build_object('ok', false, 'code', 'request_id_conflict');
  end if;

  update public.players
  set cash = coalesce(cash, 0) - p_amount
  where username = p_sender_username
  returning * into v_sender;

  update public.players
  set cash = coalesce(cash, 0) + p_amount
  where username = p_recipient_username
  returning * into v_recipient;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'sender', to_jsonb(v_sender),
    'recipient_username', v_recipient.username,
    'recipient_cash', v_recipient.cash
  );
end;
$function$;

revoke all on function public.perform_player_cash_transfer(uuid, text, text, bigint) from public;
revoke all on function public.perform_player_cash_transfer(uuid, text, text, bigint) from anon;
revoke all on function public.perform_player_cash_transfer(uuid, text, text, bigint) from authenticated;
grant execute on function public.perform_player_cash_transfer(uuid, text, text, bigint) to service_role;
