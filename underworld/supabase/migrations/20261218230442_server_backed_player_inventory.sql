create table if not exists public.item_catalog (
  id text primary key,title text not null,description text not null default '',
  cost_cash bigint not null check(cost_cash>=0),energy_restore integer not null check(energy_restore between 0 and 500),
  enabled boolean not null default true
);
create table if not exists public.player_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.item_catalog(id),
  quantity integer not null default 0 check(quantity between 0 and 99),
  updated_at timestamptz not null default now(),
  primary key(user_id,item_id)
);
alter table public.item_catalog enable row level security;
alter table public.player_inventory enable row level security;
revoke all on public.item_catalog,public.player_inventory from public,anon,authenticated;
grant select on public.item_catalog,public.player_inventory to authenticated;
create policy "players read enabled items" on public.item_catalog for select to authenticated using(enabled);
create policy "players read own inventory" on public.player_inventory for select to authenticated using(user_id=(select auth.uid()));

insert into public.item_catalog(id,title,description,cost_cash,energy_restore) values
('energy_drink','Energetický nápoj','Doplní 25 bodov energie.',150,25),
('first_aid','Regeneračný balíček','Doplní 10 bodov energie.',70,10),
('energy_pack','Veľký energetický balíček','Doplní 50 bodov energie.',300,50)
on conflict(id) do nothing;

create or replace function public.underworld_inventory_action(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_settings public.world_settings%rowtype;v_state public.player_state%rowtype;v_wallet public.player_wallets%rowtype;
  v_item public.item_catalog%rowtype;v_quantity integer;v_regen integer;v_energy integer;v_energy_at timestamptz;
  v_balance bigint;v_new_quantity integer;
begin
  if p_user_id is null or p_action not in ('buy_item','use_item') then raise exception using message='Neplatná požiadavka inventára.'; end if;
  select * into v_settings from public.world_settings where id=1;
  select * into v_state from public.player_state where user_id=p_user_id for update;
  if not found then raise exception using message='Herná postava neexistuje.'; end if;
  select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
  if not found then raise exception using message='Peňaženka hráča neexistuje.'; end if;
  v_regen:=greatest(0,floor(extract(epoch from (now()-v_state.energy_updated_at))/v_settings.energy_regen_seconds)::integer);
  v_energy:=least(v_settings.max_energy,v_state.energy+v_regen);
  v_energy_at:=case when v_energy>=v_settings.max_energy then now() when v_regen>0 then v_state.energy_updated_at+make_interval(secs=>v_regen*v_settings.energy_regen_seconds) else v_state.energy_updated_at end;
  if v_settings.action_cooldown_seconds>0 and v_state.last_action_at is not null and now()<v_state.last_action_at+make_interval(secs=>v_settings.action_cooldown_seconds) then raise exception using message='Počkaj ešte chvíľu pred ďalšou hernou akciou.'; end if;
  select * into v_item from public.item_catalog where id=p_payload->>'item_id' and enabled;
  if not found then raise exception using message='Predmet nie je dostupný.'; end if;
  if p_action='buy_item' then
    v_quantity:=greatest(1,least(99,coalesce((p_payload->>'quantity')::integer,1)));
    if v_wallet.cash<v_item.cost_cash*v_quantity then raise exception using message='Nemáš dostatok hotovosti.'; end if;
    select quantity into v_new_quantity from public.player_inventory where user_id=p_user_id and item_id=v_item.id for update;
    v_new_quantity:=coalesce(v_new_quantity,0)+v_quantity;
    if v_new_quantity>99 then raise exception using message='Inventár je plný.'; end if;
    insert into public.player_inventory(user_id,item_id,quantity) values(p_user_id,v_item.id,v_quantity)
    on conflict(user_id,item_id) do update set quantity=excluded.quantity+public.player_inventory.quantity,updated_at=now();
    v_balance:=v_wallet.cash-v_item.cost_cash*v_quantity;
    update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
    update public.player_state set energy=v_energy,energy_updated_at=v_energy_at,last_action_at=now() where user_id=p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason)
      values(p_user_id,'cash',-(v_item.cost_cash*v_quantity),v_balance,'Nákup predmetu: '||v_item.title);
    return jsonb_build_object('ok',true,'quantity',v_new_quantity,'cash',v_balance);
  elsif p_action='use_item' then
    select quantity into v_quantity from public.player_inventory where user_id=p_user_id and item_id=v_item.id for update;
    if coalesce(v_quantity,0)<1 then raise exception using message='Tento predmet nemáš v inventári.'; end if;
    if v_energy>=v_settings.max_energy then raise exception using message='Energia je už plná.'; end if;
    v_energy:=least(v_settings.max_energy,v_energy+v_item.energy_restore);
    update public.player_inventory set quantity=quantity-1,updated_at=now() where user_id=p_user_id and item_id=v_item.id;
    update public.player_state set energy=v_energy,energy_updated_at=now(),last_action_at=now() where user_id=p_user_id;
    return jsonb_build_object('ok',true,'energy',v_energy,'quantity',v_quantity-1);
  end if;
  raise exception using message='Neznáma požiadavka inventára.';
end;
$$;
revoke all on function public.underworld_inventory_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_inventory_action(uuid,text,jsonb) to service_role;
