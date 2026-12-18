create or replace function public.handle_new_underworld_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_username text;
  fallback_username text;
begin
  chosen_username := coalesce(nullif(new.raw_user_meta_data ->> 'username',''), '');
  chosen_username := regexp_replace(chosen_username, '[^A-Za-z0-9_]', '', 'g');
  if length(chosen_username) < 3 or length(chosen_username) > 24 then
    chosen_username := 'player_' || substr(replace(new.id::text,'-',''),1,12);
  end if;
  fallback_username := 'player_' || substr(replace(new.id::text,'-',''),1,12);
  insert into public.profiles(id, username, display_name)
  values(new.id, chosen_username, coalesce(nullif(new.raw_user_meta_data ->> 'display_name',''), chosen_username))
  on conflict do nothing;
  if not exists (select 1 from public.profiles where id = new.id) then
    insert into public.profiles(id, username, display_name)
    values(new.id, fallback_username, fallback_username)
    on conflict (id) do nothing;
  end if;
  insert into public.player_state(user_id) values(new.id) on conflict (user_id) do nothing;
  insert into public.player_wallets(user_id,cash) values(new.id,1000) on conflict (user_id) do nothing;
  if not exists (select 1 from public.currency_ledger where user_id = new.id and reason = 'Štartovací kapitál') then
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason)
    values(new.id,'cash',1000,1000,'Štartovací kapitál');
  end if;
  return new;
end;
$$;
revoke all on function public.handle_new_underworld_user() from public;
revoke all on function public.handle_new_underworld_user() from anon;
revoke all on function public.handle_new_underworld_user() from authenticated;
