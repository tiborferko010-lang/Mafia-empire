create table if not exists public.vehicle_catalog (
  id text primary key,title text not null,description text not null default '',
  cost_cash bigint not null check (cost_cash >= 0),
  top_speed integer not null check (top_speed between 40 and 400),
  vehicle_class text not null default 'Mestské',enabled boolean not null default true
);
create table if not exists public.player_vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  vehicle_id text not null references public.vehicle_catalog(id),
  nickname text not null default '',is_active boolean not null default false,
  purchased_at timestamptz not null default now(),unique(user_id,vehicle_id),
  check (char_length(nickname) <= 24)
);
create unique index if not exists one_active_vehicle_per_player on public.player_vehicles(user_id) where is_active;
alter table public.vehicle_catalog enable row level security;
alter table public.player_vehicles enable row level security;
revoke all on public.vehicle_catalog,public.player_vehicles from public,anon,authenticated;
grant select on public.vehicle_catalog,public.player_vehicles to authenticated;
create policy "players read enabled vehicle catalog" on public.vehicle_catalog for select to authenticated using (enabled);
create policy "players read own vehicles" on public.player_vehicles for select to authenticated using (user_id=(select auth.uid()));

insert into public.vehicle_catalog(id,title,description,cost_cash,top_speed,vehicle_class) values
('city_sedan','Mestský sedan','Spoľahlivé auto na každodenné jazdy.',1200,145,'Mestské'),
('sport_coupe','Športové kupé','Ľahké a svižné vozidlo.',8500,220,'Športové'),
('executive_suv','Luxusné SUV','Pohodlie a priestor pre dlhé cesty.',16500,190,'Luxusné'),
('classic_luxury','Klasická limuzína','Elegantné vozidlo pre náročných vodičov.',28000,175,'Klasické')
on conflict(id) do nothing;

create or replace function public.underworld_garage_action(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_settings public.world_settings%rowtype;v_state public.player_state%rowtype;
  v_wallet public.player_wallets%rowtype;v_vehicle public.vehicle_catalog%rowtype;
  v_owned public.player_vehicles%rowtype;v_regen integer;v_energy integer;
  v_energy_at timestamptz;v_balance bigint;v_id uuid;v_nickname text;
begin
  if p_user_id is null or p_action not in ('buy_vehicle','set_active_vehicle','rename_vehicle') then raise exception using message='Neplatná požiadavka garáže.'; end if;
  select * into v_settings from public.world_settings where id=1;
  select * into v_state from public.player_state where user_id=p_user_id for update;
  if not found then raise exception using message='Herná postava neexistuje.'; end if;
  select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
  if not found then raise exception using message='Peňaženka hráča neexistuje.'; end if;
  v_regen:=greatest(0,floor(extract(epoch from (now()-v_state.energy_updated_at))/v_settings.energy_regen_seconds)::integer);
  v_energy:=least(v_settings.max_energy,v_state.energy+v_regen);
  v_energy_at:=case when v_energy>=v_settings.max_energy then now() when v_regen>0 then v_state.energy_updated_at+make_interval(secs=>v_regen*v_settings.energy_regen_seconds) else v_state.energy_updated_at end;
  if v_settings.action_cooldown_seconds>0 and v_state.last_action_at is not null and now()<v_state.last_action_at+make_interval(secs=>v_settings.action_cooldown_seconds) then raise exception using message='Počkaj ešte chvíľu pred ďalšou hernou akciou.'; end if;
  if p_action='buy_vehicle' then
    select * into v_vehicle from public.vehicle_catalog where id=p_payload->>'vehicle_id' and enabled;
    if not found then raise exception using message='Toto vozidlo nie je dostupné.'; end if;
    if exists(select 1 from public.player_vehicles where user_id=p_user_id and vehicle_id=v_vehicle.id) then raise exception using message='Toto vozidlo už vlastníš.'; end if;
    if v_wallet.cash<v_vehicle.cost_cash then raise exception using message='Nemáš dostatok hotovosti.'; end if;
    insert into public.player_vehicles(user_id,vehicle_id,is_active) values(p_user_id,v_vehicle.id,not exists(select 1 from public.player_vehicles where user_id=p_user_id and is_active)) returning id into v_id;
    v_balance:=v_wallet.cash-v_vehicle.cost_cash;
    update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
    update public.player_state set energy=v_energy,energy_updated_at=v_energy_at,last_action_at=now() where user_id=p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id) values(p_user_id,'cash',-v_vehicle.cost_cash,v_balance,'Nákup vozidla: '||v_vehicle.title,v_id);
    return jsonb_build_object('ok',true,'vehicle_id',v_id,'cash',v_balance);
  elsif p_action='set_active_vehicle' then
    select * into v_owned from public.player_vehicles where id=(p_payload->>'player_vehicle_id')::uuid and user_id=p_user_id for update;
    if not found then raise exception using message='Vozidlo sa nenašlo.'; end if;
    update public.player_vehicles set is_active=false where user_id=p_user_id;
    update public.player_vehicles set is_active=true where id=v_owned.id;
    update public.player_state set energy=v_energy,energy_updated_at=v_energy_at,last_action_at=now() where user_id=p_user_id;
    return jsonb_build_object('ok',true,'active_vehicle_id',v_owned.id);
  elsif p_action='rename_vehicle' then
    v_id:=(p_payload->>'player_vehicle_id')::uuid;v_nickname:=btrim(coalesce(p_payload->>'nickname',''));
    if char_length(v_nickname)>24 then raise exception using message='Názov vozidla môže mať najviac 24 znakov.'; end if;
    update public.player_vehicles set nickname=v_nickname where id=v_id and user_id=p_user_id returning * into v_owned;
    if not found then raise exception using message='Vozidlo sa nenašlo.'; end if;
    update public.player_state set energy=v_energy,energy_updated_at=v_energy_at,last_action_at=now() where user_id=p_user_id;
    return jsonb_build_object('ok',true,'vehicle',to_jsonb(v_owned));
  end if;
  raise exception using message='Neznáma požiadavka garáže.';
end;
$$;
revoke all on function public.underworld_garage_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_garage_action(uuid,text,jsonb) to service_role;
