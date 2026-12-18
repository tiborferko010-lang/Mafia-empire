-- Server-authoritative daily and weekly contracts for Underworld only.
alter table public.world_settings add column if not exists contracts_enabled boolean not null default true,
 add column if not exists daily_contracts_enabled boolean not null default true,
 add column if not exists weekly_contracts_enabled boolean not null default true;
create table if not exists public.contract_catalog (
 id text primary key check (id ~ '^[a-z0-9_]{3,48}$'),
 period text not null check (period in ('daily','weekly')),
 title text not null check (char_length(title) between 3 and 90),
 description text not null default '' check (char_length(description)<=300),
 target_count integer not null check (target_count between 1 and 100),
 reward_cash bigint not null default 0 check (reward_cash between 0 and 1000000),
 reward_xp integer not null default 0 check (reward_xp between 0 and 100000),
 reward_respect integer not null default 0 check (reward_respect between 0 and 100000),
 enabled boolean not null default true, sort_order integer not null default 100,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.player_contract_claims (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 contract_id text not null references public.contract_catalog(id),
 period_start date not null,progress_at_claim integer not null check(progress_at_claim>=0),
 claimed_at timestamptz not null default now(),unique(user_id,contract_id,period_start)
);
create index if not exists player_contract_claims_user_idx on public.player_contract_claims(user_id,period_start desc);
alter table public.contract_catalog enable row level security;
alter table public.player_contract_claims enable row level security;
create policy "signed-in players read active contracts" on public.contract_catalog for select to authenticated using(enabled);
create policy "players read own contract claims" on public.player_contract_claims for select to authenticated using((select auth.uid())=user_id);
grant select on public.contract_catalog,public.player_contract_claims to authenticated;
insert into public.contract_catalog(id,period,title,description,target_count,reward_cash,reward_xp,reward_respect,sort_order) values
('daily_one_job','daily','Prvá zákazka','Dokonči jednu mestskú prácu dnes.',1,100,40,10,10),
('daily_three_jobs','daily','Mestský profesionál','Dokonči tri mestské práce dnes.',3,300,100,25,20),
('daily_five_jobs','daily','Neúnavný pracant','Dokonči päť mestských prác dnes.',5,600,180,40,30),
('weekly_ten_jobs','weekly','Týždenný výkon','Dokonči desať mestských prác tento týždeň.',10,1800,600,100,10),
('weekly_twentyfive_jobs','weekly','Legenda ulíc','Dokonči dvadsaťpäť mestských prác tento týždeň.',25,4500,1500,250,20)
on conflict(id) do nothing;
CREATE OR REPLACE FUNCTION public.underworld_contract_action(p_user_id uuid, p_action text, p_contract_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_settings public.world_settings%rowtype;
 v_contract public.contract_catalog%rowtype;
 v_state public.player_state%rowtype;
 v_wallet public.player_wallets%rowtype;
 v_period_start date;
 v_period_end date;
 v_progress integer;
 v_claim_id uuid;
 v_balance bigint;
 v_items jsonb := '[]'::jsonb;
begin
 if p_user_id is null or p_action not in ('get_board','claim_contract') then
  raise exception using message='Neplatná požiadavka kontraktov.';
 end if;
 select * into v_settings from public.world_settings where id=1;
 if not found or not v_settings.contracts_enabled then
  return jsonb_build_object('enabled',false,'contracts',v_items);
 end if;
 if p_action='get_board' then
  for v_contract in select * from public.contract_catalog c
   where c.enabled and ((c.period='daily' and v_settings.daily_contracts_enabled)
     or (c.period='weekly' and v_settings.weekly_contracts_enabled))
   order by c.period,c.sort_order,c.id
  loop
   if v_contract.period='daily' then
    v_period_start:=date_trunc('day',now() at time zone 'UTC')::date;
    v_period_end:=v_period_start+1;
   else
    v_period_start:=date_trunc('week',now() at time zone 'UTC')::date;
    v_period_end:=v_period_start+7;
   end if;
   select count(*)::integer into v_progress from public.player_missions pm
    where pm.user_id=p_user_id and pm.status='completed'
     and pm.completed_at >= (v_period_start::timestamp at time zone 'UTC')
     and pm.completed_at < (v_period_end::timestamp at time zone 'UTC');
   v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'id',v_contract.id,'period',v_contract.period,'title',v_contract.title,'description',v_contract.description,
    'target_count',v_contract.target_count,'reward_cash',v_contract.reward_cash,'reward_xp',v_contract.reward_xp,
    'reward_respect',v_contract.reward_respect,'progress',v_progress,'period_start',v_period_start,
    'claimed',exists(select 1 from public.player_contract_claims pc where pc.user_id=p_user_id
      and pc.contract_id=v_contract.id and pc.period_start=v_period_start)
   ));
  end loop;
  return jsonb_build_object('enabled',true,'contracts',v_items,'timezone','UTC');
 end if;
 select * into v_contract from public.contract_catalog where id=p_contract_id and enabled;
 if not found then raise exception using message='Tento kontrakt nie je dostupný.'; end if;
 if (v_contract.period='daily' and not v_settings.daily_contracts_enabled)
  or (v_contract.period='weekly' and not v_settings.weekly_contracts_enabled) then
  raise exception using message='Tento typ kontraktov je vypnutý.';
 end if;
 if v_contract.period='daily' then
  v_period_start:=date_trunc('day',now() at time zone 'UTC')::date;
  v_period_end:=v_period_start+1;
 else
  v_period_start:=date_trunc('week',now() at time zone 'UTC')::date;
  v_period_end:=v_period_start+7;
 end if;
 select count(*)::integer into v_progress from public.player_missions pm
  where pm.user_id=p_user_id and pm.status='completed'
   and pm.completed_at >= (v_period_start::timestamp at time zone 'UTC')
   and pm.completed_at < (v_period_end::timestamp at time zone 'UTC');
 if v_progress<v_contract.target_count then
  raise exception using message='Podmienka kontraktu ešte nie je splnená.';
 end if;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.'; end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found then raise exception using message='Peňaženka hráča neexistuje.'; end if;
 insert into public.player_contract_claims(user_id,contract_id,period_start,progress_at_claim)
 values(p_user_id,v_contract.id,v_period_start,v_progress)
 on conflict(user_id,contract_id,period_start) do nothing returning id into v_claim_id;
 if v_claim_id is null then raise exception using message='Odmena za tento kontrakt už bola vyzdvihnutá.'; end if;
 v_balance:=v_wallet.cash+v_contract.reward_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_contract.reward_xp,respect=respect+v_contract.reward_respect,
  level=greatest(1,floor((xp+v_contract.reward_xp)::numeric/500)::integer+1),updated_at=now()
  where user_id=p_user_id;
 if v_contract.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_contract.reward_cash,v_balance,'Odmena za kontrakt: '||v_contract.title,v_claim_id);
 end if;
 return jsonb_build_object('ok',true,'contract_id',v_contract.id,'progress',v_progress,
  'reward_cash',v_contract.reward_cash,'reward_xp',v_contract.reward_xp,
  'reward_respect',v_contract.reward_respect,'cash',v_balance);
end;
$function$

revoke all on function public.underworld_contract_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_contract_action(uuid,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_contract_admin_action(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_role text;v_before jsonb;v_after jsonb;v_reason text:=coalesce(p_payload->>'reason','');
 v_period text;v_title text;v_description text;v_id text;
begin
 if p_actor_id is null then raise exception using message='Chýba identita majiteľa.';end if;
 select u.raw_app_meta_data->>'role' into v_role from auth.users u where u.id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Túto operáciu môže vykonať iba majiteľ.';end if;
 if p_action='set_contract_module_settings' then
  select to_jsonb(ws) into v_before from public.world_settings ws where id=1 for update;
  update public.world_settings set
   contracts_enabled=coalesce((p_payload->>'contracts_enabled')::boolean,contracts_enabled),
   daily_contracts_enabled=coalesce((p_payload->>'daily_contracts_enabled')::boolean,daily_contracts_enabled),
   weekly_contracts_enabled=coalesce((p_payload->>'weekly_contracts_enabled')::boolean,weekly_contracts_enabled),
   updated_at=now(),updated_by=p_actor_id where id=1;
  select to_jsonb(ws) into v_after from public.world_settings ws where id=1;
  insert into public.audit_log(actor_id,action,reason,before_data,after_data) values(p_actor_id,p_action,v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'settings',v_after);
 elsif p_action='upsert_contract' then
  v_id:=p_payload->>'id';v_period:=p_payload->>'period';
  v_title:=btrim(coalesce(p_payload->>'title',''));v_description:=btrim(coalesce(p_payload->>'description',''));
  if not (coalesce(v_id,'') ~ '^[a-z0-9_]{3,48}$') or v_period not in ('daily','weekly')
   or char_length(v_title) not between 3 and 90 or char_length(v_description)>300
   or coalesce((p_payload->>'target_count')::integer,0) not between 1 and 100
   or coalesce((p_payload->>'reward_cash')::bigint,0) not between 0 and 1000000
   or coalesce((p_payload->>'reward_xp')::integer,0) not between 0 and 100000
   or coalesce((p_payload->>'reward_respect')::integer,0) not between 0 and 100000 then
   raise exception using message='Kontrakt má neplatné údaje alebo odmeny.';
  end if;
  select to_jsonb(c) into v_before from public.contract_catalog c where id=v_id for update;
  insert into public.contract_catalog(id,period,title,description,target_count,reward_cash,reward_xp,reward_respect,enabled,sort_order)
  values(v_id,v_period,v_title,v_description,(p_payload->>'target_count')::integer,
   (p_payload->>'reward_cash')::bigint,(p_payload->>'reward_xp')::integer,(p_payload->>'reward_respect')::integer,
   coalesce((p_payload->>'enabled')::boolean,true),coalesce((p_payload->>'sort_order')::integer,100))
  on conflict(id) do update set period=excluded.period,title=excluded.title,description=excluded.description,
   target_count=excluded.target_count,reward_cash=excluded.reward_cash,reward_xp=excluded.reward_xp,
   reward_respect=excluded.reward_respect,enabled=excluded.enabled,sort_order=excluded.sort_order,updated_at=now();
  select to_jsonb(c) into v_after from public.contract_catalog c where id=v_id;
  insert into public.audit_log(actor_id,action,reason,before_data,after_data) values(p_actor_id,p_action,v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'contract',v_after);
 end if;
 raise exception using message='Neznáma správa kontraktov.';
end;
$function$

revoke all on function public.underworld_contract_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_contract_admin_action(uuid,text,jsonb) to service_role;
