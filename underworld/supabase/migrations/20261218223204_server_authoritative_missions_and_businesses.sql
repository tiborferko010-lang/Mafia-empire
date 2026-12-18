create table if not exists public.world_settings (
  id smallint primary key default 1 check (id = 1),
  max_energy integer not null default 100 check (max_energy between 1 and 500),
  energy_regen_seconds integer not null default 1200 check (energy_regen_seconds between 30 and 86400),
  action_cooldown_seconds integer not null default 3 check (action_cooldown_seconds between 0 and 60),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.world_settings(id) values (1) on conflict (id) do nothing;

alter table public.player_state
  add column if not exists energy_updated_at timestamptz not null default now(),
  add column if not exists last_action_at timestamptz;

create table if not exists public.mission_catalog (
  id text primary key, title text not null, description text not null default '',
  energy_cost integer not null check (energy_cost between 0 and 100),
  duration_seconds integer not null default 15 check (duration_seconds between 0 and 86400),
  reward_cash bigint not null default 0 check (reward_cash >= 0),
  reward_xp integer not null default 0 check (reward_xp >= 0),
  reward_respect integer not null default 0 check (reward_respect >= 0),
  enabled boolean not null default true
);
create table if not exists public.player_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mission_id text not null references public.mission_catalog(id),
  status text not null default 'active' check (status in ('active','completed')),
  started_at timestamptz not null default now(), completed_at timestamptz
);
create unique index if not exists one_active_mission_per_player
  on public.player_missions(user_id, mission_id) where status = 'active';
create index if not exists player_missions_user_started_idx
  on public.player_missions(user_id, started_at desc);

create table if not exists public.business_catalog (
  id text primary key, title text not null, description text not null default '',
  cost_cash bigint not null check (cost_cash >= 0),
  income_cash bigint not null check (income_cash >= 0),
  income_interval_seconds integer not null check (income_interval_seconds between 60 and 604800),
  enabled boolean not null default true
);
create table if not exists public.player_businesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  business_id text not null references public.business_catalog(id),
  purchased_at timestamptz not null default now(),
  last_collected_at timestamptz not null default now(),
  unique(user_id, business_id)
);
create index if not exists player_businesses_user_idx on public.player_businesses(user_id);

create table if not exists public.currency_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  currency text not null check (currency in ('cash','credits')),
  amount bigint not null check (amount <> 0),
  balance_after bigint not null check (balance_after >= 0),
  reason text not null, reference_id uuid, created_at timestamptz not null default now()
);
create index if not exists currency_ledger_user_created_idx on public.currency_ledger(user_id, created_at desc);

insert into public.mission_catalog(id,title,description,energy_cost,duration_seconds,reward_cash,reward_xp,reward_respect)
values
 ('coffee_delivery','Rozvoz kávy','Doruč objednávky miestnym podnikom.',8,15,120,25,2),
 ('garage_shift','Zmena v autoservise','Pomôž pripraviť vozidlá zákazníkov.',12,20,180,35,3),
 ('hotel_event','Mestské podujatie','Priprav priestory na večerné podujatie.',10,18,150,30,2),
 ('neighborhood_help','Pomoc v susedstve','Vyrieš drobné úlohy pre obyvateľov štvrte.',6,12,90,18,2)
on conflict (id) do nothing;
insert into public.business_catalog(id,title,description,cost_cash,income_cash,income_interval_seconds)
values
 ('cafe','Kaviareň','Malý podnik s pravidelnými tržbami.',800,80,1800),
 ('garage','Autoservis','Servis a údržba vozidiel.',1800,180,3600),
 ('restaurant','Reštaurácia','Mestská reštaurácia s vyšším obratom.',2500,250,3600),
 ('hotel','Hotel','Veľká nehnuteľnosť s dlhším výnosovým cyklom.',8000,700,7200)
on conflict (id) do nothing;

alter table public.world_settings enable row level security;
alter table public.mission_catalog enable row level security;
alter table public.player_missions enable row level security;
alter table public.business_catalog enable row level security;
alter table public.player_businesses enable row level security;
alter table public.currency_ledger enable row level security;

create policy "signed-in players read world settings" on public.world_settings
for select to authenticated using (true);
create policy "signed-in players read mission catalog" on public.mission_catalog
for select to authenticated using (enabled);
create policy "players read own missions" on public.player_missions
for select to authenticated using ((select auth.uid()) = user_id);
create policy "signed-in players read business catalog" on public.business_catalog
for select to authenticated using (enabled);
create policy "players read own businesses" on public.player_businesses
for select to authenticated using ((select auth.uid()) = user_id);
create policy "players read own currency ledger" on public.currency_ledger
for select to authenticated using ((select auth.uid()) = user_id);

grant select on public.world_settings, public.mission_catalog, public.player_missions,
  public.business_catalog, public.player_businesses, public.currency_ledger to authenticated;

create or replace function public.underworld_game_action(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_settings public.world_settings%rowtype;
  v_state public.player_state%rowtype;
  v_wallet public.player_wallets%rowtype;
  v_mission public.mission_catalog%rowtype;
  v_business public.business_catalog%rowtype;
  v_player_mission public.player_missions%rowtype;
  v_player_business public.player_businesses%rowtype;
  v_regen_count integer := 0;
  v_energy integer;
  v_energy_updated_at timestamptz;
  v_new_balance bigint;
  v_intervals integer;
  v_income bigint;
  v_id uuid;
begin
  if p_user_id is null or p_action not in ('start_mission','complete_mission','buy_business','collect_income') then
    raise exception using message = 'Neplatná herná požiadavka.';
  end if;
  select * into v_settings from public.world_settings where id = 1;
  select * into v_state from public.player_state where user_id = p_user_id for update;
  if not found then raise exception using message = 'Herná postava neexistuje.'; end if;
  select * into v_wallet from public.player_wallets where user_id = p_user_id for update;
  if not found then raise exception using message = 'Peňaženka hráča neexistuje.'; end if;

  v_regen_count := greatest(0, floor(extract(epoch from (now() - v_state.energy_updated_at)) / v_settings.energy_regen_seconds)::integer);
  v_energy := least(v_settings.max_energy, v_state.energy + v_regen_count);
  v_energy_updated_at := case
    when v_energy >= v_settings.max_energy then now()
    when v_regen_count > 0 then v_state.energy_updated_at + make_interval(secs => v_regen_count * v_settings.energy_regen_seconds)
    else v_state.energy_updated_at
  end;
  if v_settings.action_cooldown_seconds > 0 and v_state.last_action_at is not null
     and now() < v_state.last_action_at + make_interval(secs => v_settings.action_cooldown_seconds) then
    raise exception using message = 'Počkaj ešte chvíľu pred ďalšou hernou akciou.';
  end if;

  if p_action = 'start_mission' then
    select * into v_mission from public.mission_catalog where id = p_payload ->> 'mission_id' and enabled;
    if not found then raise exception using message = 'Táto úloha nie je dostupná.'; end if;
    if exists (select 1 from public.player_missions where user_id = p_user_id and mission_id = v_mission.id and status = 'active') then
      raise exception using message = 'Túto úlohu už máš rozpracovanú.'; end if;
    if v_energy < v_mission.energy_cost then raise exception using message = 'Nemáš dostatok energie.'; end if;
    insert into public.player_missions(user_id,mission_id) values(p_user_id,v_mission.id) returning id into v_id;
    update public.player_state set energy = v_energy - v_mission.energy_cost, energy_updated_at = v_energy_updated_at, last_action_at = now()
      where user_id = p_user_id;
    return jsonb_build_object('ok',true,'action',p_action,'player_mission_id',v_id,'energy',v_energy-v_mission.energy_cost);
  elsif p_action = 'complete_mission' then
    select pm.* into v_player_mission from public.player_missions pm
      where pm.id = (p_payload ->> 'player_mission_id')::uuid and pm.user_id = p_user_id for update;
    if not found or v_player_mission.status <> 'active' then raise exception using message = 'Rozpracovaná úloha sa nenašla.'; end if;
    select * into v_mission from public.mission_catalog where id = v_player_mission.mission_id;
    if now() < v_player_mission.started_at + make_interval(secs => v_mission.duration_seconds) then
      raise exception using message = 'Úloha ešte nie je dokončená.'; end if;
    update public.player_missions set status = 'completed', completed_at = now() where id = v_player_mission.id;
    v_new_balance := v_wallet.cash + v_mission.reward_cash;
    update public.player_wallets set cash = v_new_balance, updated_at = now() where user_id = p_user_id;
    update public.player_state set xp = xp + v_mission.reward_xp, respect = respect + v_mission.reward_respect,
      level = greatest(1, floor((xp + v_mission.reward_xp)::numeric / 500)::integer + 1),
      energy = v_energy, energy_updated_at = v_energy_updated_at, last_action_at = now() where user_id = p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
      values(p_user_id,'cash',v_mission.reward_cash,v_new_balance,'Odmena za úlohu: ' || v_mission.title,v_player_mission.id);
    return jsonb_build_object('ok',true,'action',p_action,'cash',v_new_balance,'reward_xp',v_mission.reward_xp,'reward_respect',v_mission.reward_respect);
  elsif p_action = 'buy_business' then
    select * into v_business from public.business_catalog where id = p_payload ->> 'business_id' and enabled;
    if not found then raise exception using message = 'Tento podnik nie je dostupný.'; end if;
    if exists (select 1 from public.player_businesses where user_id = p_user_id and business_id = v_business.id) then
      raise exception using message = 'Tento podnik už vlastníš.'; end if;
    if v_wallet.cash < v_business.cost_cash then raise exception using message = 'Nemáš dostatok hotovosti.'; end if;
    insert into public.player_businesses(user_id,business_id) values(p_user_id,v_business.id) returning id into v_id;
    v_new_balance := v_wallet.cash - v_business.cost_cash;
    update public.player_wallets set cash = v_new_balance, updated_at = now() where user_id = p_user_id;
    update public.player_state set energy = v_energy, energy_updated_at = v_energy_updated_at, last_action_at = now() where user_id = p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
      values(p_user_id,'cash',-v_business.cost_cash,v_new_balance,'Nákup podniku: ' || v_business.title,v_id);
    return jsonb_build_object('ok',true,'action',p_action,'player_business_id',v_id,'cash',v_new_balance);
  elsif p_action = 'collect_income' then
    select pb.* into v_player_business from public.player_businesses pb
      where pb.id = (p_payload ->> 'player_business_id')::uuid and pb.user_id = p_user_id for update;
    if not found then raise exception using message = 'Podnik sa nenašiel.'; end if;
    select * into v_business from public.business_catalog where id = v_player_business.business_id;
    v_intervals := floor(extract(epoch from (now() - v_player_business.last_collected_at)) / v_business.income_interval_seconds)::integer;
    v_intervals := least(v_intervals,10);
    if v_intervals < 1 then raise exception using message = 'Zatiaľ nie je pripravený ďalší výnos.'; end if;
    v_income := v_business.income_cash * v_intervals;
    update public.player_businesses set last_collected_at = last_collected_at + make_interval(secs => v_intervals * v_business.income_interval_seconds)
      where id = v_player_business.id;
    v_new_balance := v_wallet.cash + v_income;
    update public.player_wallets set cash = v_new_balance, updated_at = now() where user_id = p_user_id;
    update public.player_state set energy = v_energy, energy_updated_at = v_energy_updated_at, last_action_at = now() where user_id = p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
      values(p_user_id,'cash',v_income,v_new_balance,'Výnos podniku: ' || v_business.title,v_player_business.id);
    return jsonb_build_object('ok',true,'action',p_action,'income',v_income,'cash',v_new_balance);
  end if;
  raise exception using message = 'Neznáma herná akcia.';
end;
$$;

revoke all on function public.underworld_game_action(uuid,text,jsonb) from public;
revoke all on function public.underworld_game_action(uuid,text,jsonb) from anon;
revoke all on function public.underworld_game_action(uuid,text,jsonb) from authenticated;
grant execute on function public.underworld_game_action(uuid,text,jsonb) to service_role;
