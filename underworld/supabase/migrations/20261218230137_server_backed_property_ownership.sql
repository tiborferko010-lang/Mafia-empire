create table if not exists public.property_catalog (
  id text primary key,title text not null,district text not null,description text not null default '',
  cost_cash bigint not null check(cost_cash>=0),rent_cash bigint not null check(rent_cash>=0),
  rent_interval_seconds integer not null check(rent_interval_seconds between 300 and 604800),
  enabled boolean not null default true
);
create table if not exists public.player_properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  property_id text not null references public.property_catalog(id),
  purchased_at timestamptz not null default now(),last_rent_collected_at timestamptz not null default now(),
  unique(user_id,property_id)
);
alter table public.property_catalog enable row level security;
alter table public.player_properties enable row level security;
revoke all on public.property_catalog,public.player_properties from public,anon,authenticated;
grant select on public.property_catalog,public.player_properties to authenticated;
create policy "players read enabled property catalog" on public.property_catalog for select to authenticated using(enabled);
create policy "players read own properties" on public.player_properties for select to authenticated using(user_id=(select auth.uid()));

insert into public.property_catalog(id,title,district,description,cost_cash,rent_cash,rent_interval_seconds) values
('small_apartment','Malý byt','Predmestie','Prvé vlastné bývanie v pokojnej štvrti.',2500,60,900),
('townhouse','Mestský dom','Malá Itália','Priestranný dom s pravidelným výnosom.',7500,180,1800),
('penthouse','Luxusný penthouse','Centrum','Prestížna adresa a vyšší pasívny príjem.',22000,600,3600)
on conflict(id) do nothing;

create or replace function public.underworld_property_action(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_settings public.world_settings%rowtype;v_state public.player_state%rowtype;v_wallet public.player_wallets%rowtype;
  v_property public.property_catalog%rowtype;v_owned public.player_properties%rowtype;
  v_regen integer;v_energy integer;v_energy_at timestamptz;v_balance bigint;v_periods integer;v_income bigint;
begin
  if p_user_id is null or p_action not in ('buy_property','collect_rent') then raise exception using message='Neplatná požiadavka nehnuteľnosti.'; end if;
  select * into v_settings from public.world_settings where id=1;
  select * into v_state from public.player_state where user_id=p_user_id for update;
  if not found then raise exception using message='Herná postava neexistuje.'; end if;
  select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
  if not found then raise exception using message='Peňaženka hráča neexistuje.'; end if;
  v_regen:=greatest(0,floor(extract(epoch from (now()-v_state.energy_updated_at))/v_settings.energy_regen_seconds)::integer);
  v_energy:=least(v_settings.max_energy,v_state.energy+v_regen);
  v_energy_at:=case when v_energy>=v_settings.max_energy then now() when v_regen>0 then v_state.energy_updated_at+make_interval(secs=>v_regen*v_settings.energy_regen_seconds) else v_state.energy_updated_at end;
  if v_settings.action_cooldown_seconds>0 and v_state.last_action_at is not null and now()<v_state.last_action_at+make_interval(secs=>v_settings.action_cooldown_seconds) then raise exception using message='Počkaj ešte chvíľu pred ďalšou hernou akciou.'; end if;
  if p_action='buy_property' then
    select * into v_property from public.property_catalog where id=p_payload->>'property_id' and enabled;
    if not found then raise exception using message='Táto nehnuteľnosť nie je dostupná.'; end if;
    if exists(select 1 from public.player_properties where user_id=p_user_id and property_id=v_property.id) then raise exception using message='Túto nehnuteľnosť už vlastníš.'; end if;
    if v_wallet.cash<v_property.cost_cash then raise exception using message='Nemáš dostatok hotovosti.'; end if;
    insert into public.player_properties(user_id,property_id) values(p_user_id,v_property.id) returning * into v_owned;
    v_balance:=v_wallet.cash-v_property.cost_cash;
    update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
    update public.player_state set energy=v_energy,energy_updated_at=v_energy_at,last_action_at=now() where user_id=p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id) values(p_user_id,'cash',-v_property.cost_cash,v_balance,'Nákup nehnuteľnosti: '||v_property.title,v_owned.id);
    return jsonb_build_object('ok',true,'property_id',v_owned.id,'cash',v_balance);
  elsif p_action='collect_rent' then
    select pp.* into v_owned from public.player_properties pp where pp.id=(p_payload->>'player_property_id')::uuid and pp.user_id=p_user_id for update;
    if not found then raise exception using message='Nehnuteľnosť sa nenašla.'; end if;
    select * into v_property from public.property_catalog where id=v_owned.property_id;
    v_periods:=least(24,floor(extract(epoch from (now()-v_owned.last_rent_collected_at))/v_property.rent_interval_seconds)::integer);
    if v_periods<1 then raise exception using message='Nájom ešte nie je pripravený na vyzdvihnutie.'; end if;
    v_income:=v_periods*v_property.rent_cash;v_balance:=v_wallet.cash+v_income;
    update public.player_properties set last_rent_collected_at=now() where id=v_owned.id;
    update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
    update public.player_state set energy=v_energy,energy_updated_at=v_energy_at,last_action_at=now() where user_id=p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id) values(p_user_id,'cash',v_income,v_balance,'Nájom z nehnuteľnosti: '||v_property.title,v_owned.id);
    return jsonb_build_object('ok',true,'income',v_income,'periods',v_periods,'cash',v_balance);
  end if;
  raise exception using message='Neznáma požiadavka nehnuteľnosti.';
end;
$$;
revoke all on function public.underworld_property_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_property_action(uuid,text,jsonb) to service_role;
