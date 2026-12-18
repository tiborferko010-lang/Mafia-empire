-- Server-authoritative checkpoint time trials with server-side timing and rewards.
alter table public.world_settings add column if not exists races_enabled boolean not null default true;
create table if not exists public.race_track_catalog (
 id text primary key check(id ~ '^[a-z0-9_]{3,48}$'),
 title text not null check(char_length(title) between 3 and 90),
 district text not null check(district in ('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie')),
 description text not null default '' check(char_length(description)<=300),
 checkpoint_count integer not null check(checkpoint_count between 3 and 20),
 min_checkpoint_seconds integer not null check(min_checkpoint_seconds between 2 and 60),
 max_run_seconds integer not null check(max_run_seconds between 30 and 3600),
 reward_cash bigint not null default 0 check(reward_cash between 0 and 1000000),
 reward_xp integer not null default 0 check(reward_xp between 0 and 100000),
 reward_respect integer not null default 0 check(reward_respect between 0 and 100000),
 enabled boolean not null default true,sort_order integer not null default 100,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.player_race_runs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 track_id text not null references public.race_track_catalog(id),
 status text not null default 'active' check(status in ('active','completed','cancelled','expired')),
 current_checkpoint integer not null default 0 check(current_checkpoint between 0 and 20),
 started_at timestamptz not null default now(),last_checkpoint_at timestamptz not null default now(),
 finished_at timestamptz,elapsed_seconds integer,
 reward_cash bigint not null default 0,reward_xp integer not null default 0,reward_respect integer not null default 0
);
create unique index if not exists player_race_one_active_run_idx on public.player_race_runs(user_id) where status='active';
create index if not exists player_race_best_times_idx on public.player_race_runs(track_id,status,elapsed_seconds);
alter table public.race_track_catalog enable row level security;
alter table public.player_race_runs enable row level security;
create policy "players and owner read race tracks" on public.race_track_catalog for select to authenticated
 using(enabled or ((select auth.jwt())->'app_metadata'->>'role')='owner');
create policy "players and owner read race results" on public.player_race_runs for select to authenticated
 using((select auth.uid())=user_id or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.race_track_catalog,public.player_race_runs to authenticated;
insert into public.race_track_catalog(id,title,district,description,checkpoint_count,min_checkpoint_seconds,max_run_seconds,reward_cash,reward_xp,reward_respect,sort_order) values
 ('dockside_sprint','Prístavný šprint','Prístav','Krátka trať popri dokoch a skladoch.',3,4,120,250,70,10,10),
 ('industrial_loop','Priemyselný okruh','Priemyselná zóna','Technický okruh medzi starými továrňami.',5,4,240,500,140,25,20),
 ('casino_night_run','Nočný okruh kasína','Kasíno','Dlhšia nočná časovka cez mestské ulice.',7,5,360,900,260,50,30)
on conflict(id) do nothing;
CREATE OR REPLACE FUNCTION public.underworld_race_action(p_user_id uuid, p_action text, p_track_id text DEFAULT NULL::text, p_run_id uuid DEFAULT NULL::uuid, p_checkpoint integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_settings public.world_settings%rowtype;v_track public.race_track_catalog%rowtype;
 v_run public.player_race_runs%rowtype;v_wallet public.player_wallets%rowtype;v_state public.player_state%rowtype;
 v_elapsed integer;v_segment integer;v_balance bigint;v_best jsonb;v_tracks jsonb:='[]'::jsonb;
begin
 if p_user_id is null or p_action not in('get_tracks','start','checkpoint','cancel') then
  raise exception using message='Neplatná požiadavka pretekov.';
 end if;
 select * into v_settings from public.world_settings where id=1;
 if not found then raise exception using message='Nastavenia pretekov sa nenašli.';end if;
 if not v_settings.races_enabled and p_action in ('get_tracks','start') then
  return jsonb_build_object('enabled',false,'tracks',v_tracks);
 end if;
 if p_action='get_tracks' then
  for v_track in select * from public.race_track_catalog where enabled order by sort_order,id loop
   select * into v_run from public.player_race_runs where user_id=p_user_id and track_id=v_track.id and status='active' order by started_at desc limit 1;
   select coalesce(jsonb_agg(jsonb_build_object('username',q.username,'elapsed_seconds',q.elapsed_seconds)
    order by q.elapsed_seconds),'[]'::jsonb) into v_best
   from (select coalesce(p.username,'Hráč') username,r.elapsed_seconds from public.player_race_runs r
     left join public.profiles p on p.id=r.user_id where r.track_id=v_track.id and r.status='completed'
      and r.elapsed_seconds is not null order by r.elapsed_seconds limit 5) q;
   v_tracks:=v_tracks||jsonb_build_array(jsonb_build_object(
    'id',v_track.id,'title',v_track.title,'district',v_track.district,'description',v_track.description,
    'checkpoint_count',v_track.checkpoint_count,'min_checkpoint_seconds',v_track.min_checkpoint_seconds,
    'max_run_seconds',v_track.max_run_seconds,'reward_cash',v_track.reward_cash,'reward_xp',v_track.reward_xp,
    'reward_respect',v_track.reward_respect,'best_times',v_best,
    'active_run',case when v_run.id is null then null else jsonb_build_object('id',v_run.id,'current_checkpoint',v_run.current_checkpoint,'started_at',v_run.started_at,'last_checkpoint_at',v_run.last_checkpoint_at) end
   ));
  end loop;
  return jsonb_build_object('enabled',true,'tracks',v_tracks,'server_timing',true);
 end if;
 if p_action='start' then
  select * into v_track from public.race_track_catalog where id=p_track_id and enabled;
  if not found then raise exception using message='Táto trať nie je dostupná.';end if;
  select * into v_run from public.player_race_runs where user_id=p_user_id and status='active' for update;
  if found then
   if now()>v_run.started_at+make_interval(secs=>(select max_run_seconds from public.race_track_catalog where id=v_run.track_id)) then
    update public.player_race_runs set status='expired' where id=v_run.id;
   else raise exception using message='Najprv dokonči alebo zruš rozbehnuté preteky.';end if;
  end if;
  insert into public.player_race_runs(user_id,track_id) values(p_user_id,v_track.id) returning * into v_run;
  return jsonb_build_object('ok',true,'run_id',v_run.id,'track_id',v_track.id,'checkpoint_count',v_track.checkpoint_count,
   'min_checkpoint_seconds',v_track.min_checkpoint_seconds);
 end if;
 select * into v_run from public.player_race_runs where id=p_run_id and user_id=p_user_id for update;
 if not found or v_run.status<>'active' then raise exception using message='Aktívne preteky sa nenašli.';end if;
 select * into v_track from public.race_track_catalog where id=v_run.track_id;
 if p_action='cancel' then
  update public.player_race_runs set status='cancelled' where id=v_run.id;
  return jsonb_build_object('ok',true,'cancelled',true);
 end if;
 if now()>v_run.started_at+make_interval(secs=>v_track.max_run_seconds) then
  update public.player_race_runs set status='expired' where id=v_run.id;
  return jsonb_build_object('ok',false,'expired',true,'message','Časový limit trate vypršal.');
 end if;
 if p_checkpoint is null or p_checkpoint<>v_run.current_checkpoint+1 then
  raise exception using message='Checkpoint musíš prejsť v správnom poradí.';
 end if;
 if p_checkpoint>v_track.checkpoint_count then raise exception using message='Trať už nemá ďalší checkpoint.';end if;
 v_segment:=floor(extract(epoch from (now()-v_run.last_checkpoint_at)))::integer;
 if v_segment<v_track.min_checkpoint_seconds then
  raise exception using message='Checkpoint je prejdený príliš rýchlo. Dodrž minimálny čas trate.';
 end if;
 if p_checkpoint<v_track.checkpoint_count then
  update public.player_race_runs set current_checkpoint=p_checkpoint,last_checkpoint_at=now() where id=v_run.id;
  return jsonb_build_object('ok',true,'checkpoint',p_checkpoint,'checkpoint_count',v_track.checkpoint_count,
   'remaining',v_track.checkpoint_count-p_checkpoint);
 end if;
 v_elapsed:=greatest(1,floor(extract(epoch from (now()-v_run.started_at)))::integer);
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.';end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found then raise exception using message='Peňaženka hráča neexistuje.';end if;
 v_balance:=v_wallet.cash+v_track.reward_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_track.reward_xp,respect=respect+v_track.reward_respect,
  level=greatest(1,floor((xp+v_track.reward_xp)::numeric/500)::integer+1),updated_at=now() where user_id=p_user_id;
 update public.player_race_runs set status='completed',current_checkpoint=p_checkpoint,finished_at=now(),
  elapsed_seconds=v_elapsed,reward_cash=v_track.reward_cash,reward_xp=v_track.reward_xp,reward_respect=v_track.reward_respect
  where id=v_run.id;
 if v_track.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_track.reward_cash,v_balance,'Odmena za preteky: '||v_track.title,v_run.id);
 end if;
 return jsonb_build_object('ok',true,'completed',true,'elapsed_seconds',v_elapsed,'reward_cash',v_track.reward_cash,
  'reward_xp',v_track.reward_xp,'reward_respect',v_track.reward_respect,'cash',v_balance);
end;
$function$
;
revoke all on function public.underworld_race_action(uuid,text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.underworld_race_action(uuid,text,text,uuid,integer) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_race_admin_action(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_role text;v_before jsonb;v_after jsonb;v_id text;v_title text;v_district text;v_description text;
 v_checkpoints integer;v_min_seconds integer;v_max_seconds integer;v_cash bigint;v_xp integer;v_respect integer;
begin
 if p_actor_id is null then raise exception using message='Chýba identita majiteľa.';end if;
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Túto operáciu môže vykonať iba majiteľ.';end if;
 if p_action='set_race_settings' then
  select to_jsonb(ws) into v_before from public.world_settings ws where id=1 for update;
  update public.world_settings set races_enabled=coalesce((p_payload->>'enabled')::boolean,races_enabled),
   updated_at=now(),updated_by=p_actor_id where id=1;
  select to_jsonb(ws) into v_after from public.world_settings ws where id=1;
  insert into public.audit_log(actor_id,action,reason,before_data,after_data)
   values(p_actor_id,p_action,coalesce(p_payload->>'reason',''),v_before,v_after);
  return jsonb_build_object('ok',true,'settings',v_after);
 elsif p_action='upsert_race_track' then
  v_id:=p_payload->>'id';v_title:=btrim(coalesce(p_payload->>'title',''));
  v_district:=p_payload->>'district';v_description:=btrim(coalesce(p_payload->>'description',''));
  v_checkpoints:=coalesce((p_payload->>'checkpoint_count')::integer,0);
  v_min_seconds:=coalesce((p_payload->>'min_checkpoint_seconds')::integer,0);
  v_max_seconds:=coalesce((p_payload->>'max_run_seconds')::integer,0);
  v_cash:=coalesce((p_payload->>'reward_cash')::bigint,0);v_xp:=coalesce((p_payload->>'reward_xp')::integer,0);
  v_respect:=coalesce((p_payload->>'reward_respect')::integer,0);
  if not(coalesce(v_id,'')~'^[a-z0-9_]{3,48}$') or char_length(v_title) not between 3 and 90
   or v_district not in('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie')
   or char_length(v_description)>300 or v_checkpoints not between 3 and 20
   or v_min_seconds not between 2 and 60 or v_max_seconds not between 30 and 3600
   or v_cash not between 0 and 1000000 or v_xp not between 0 and 100000 or v_respect not between 0 and 100000 then
   raise exception using message='Trať má neplatné údaje alebo odmeny.';
  end if;
  if exists(select 1 from public.player_race_runs where track_id=v_id and status='active') then
   raise exception using message='Trať nemožno meniť, kým na nej prebiehajú preteky.';
  end if;
  select to_jsonb(t) into v_before from public.race_track_catalog t where id=v_id for update;
  insert into public.race_track_catalog(id,title,district,description,checkpoint_count,min_checkpoint_seconds,max_run_seconds,reward_cash,reward_xp,reward_respect,enabled,sort_order)
   values(v_id,v_title,v_district,v_description,v_checkpoints,v_min_seconds,v_max_seconds,v_cash,v_xp,v_respect,
    coalesce((p_payload->>'enabled')::boolean,true),coalesce((p_payload->>'sort_order')::integer,100))
   on conflict(id) do update set title=excluded.title,district=excluded.district,description=excluded.description,
    checkpoint_count=excluded.checkpoint_count,min_checkpoint_seconds=excluded.min_checkpoint_seconds,
    max_run_seconds=excluded.max_run_seconds,reward_cash=excluded.reward_cash,reward_xp=excluded.reward_xp,
    reward_respect=excluded.reward_respect,enabled=excluded.enabled,sort_order=excluded.sort_order,updated_at=now();
  select to_jsonb(t) into v_after from public.race_track_catalog t where id=v_id;
  insert into public.audit_log(actor_id,action,reason,before_data,after_data)
   values(p_actor_id,p_action,coalesce(p_payload->>'reason',''),v_before,v_after);
  return jsonb_build_object('ok',true,'track',v_after);
 end if;
 raise exception using message='Neznáma správa pretekov.';
end;
$function$
;
revoke all on function public.underworld_race_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_race_admin_action(uuid,text,jsonb) to service_role;
