-- Server-authoritative achievements, one-time reward claims and owner-managed catalog.
create table if not exists public.achievement_catalog (
 id text primary key check(id ~ '^[a-z0-9_]{3,48}$'),
 title text not null check(char_length(title) between 2 and 80),
 description text not null default '' check(char_length(description)<=300),
 metric text not null check(metric in('missions_completed','businesses_owned','collectibles_found','races_completed','events_claimed','skills_total_level','player_level')),
 threshold integer not null check(threshold between 1 and 1000000),
 reward_cash bigint not null default 0 check(reward_cash between 0 and 10000000),
 reward_xp integer not null default 0 check(reward_xp between 0 and 1000000),
 reward_respect integer not null default 0 check(reward_respect between 0 and 1000000),
 enabled boolean not null default true,sort_order integer not null default 100,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.player_achievements (
 user_id uuid not null references auth.users(id) on delete cascade,
 achievement_id text not null references public.achievement_catalog(id),
 progress integer not null default 0 check(progress>=0),
 unlocked_at timestamptz,claimed_at timestamptz,
 primary key(user_id,achievement_id)
);
alter table public.achievement_catalog enable row level security;
alter table public.player_achievements enable row level security;
create policy "players read enabled achievements and owner reads all" on public.achievement_catalog for select to authenticated
 using(enabled or ((select auth.jwt())->'app_metadata'->>'role')='owner');
create policy "players read own achievements and owner reads all" on public.player_achievements for select to authenticated
 using(user_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.achievement_catalog,public.player_achievements to authenticated;
insert into public.achievement_catalog(id,title,description,metric,threshold,reward_cash,reward_xp,reward_respect,sort_order) values
 ('first_steps','Prvé kroky','Dokonči svoju prvú mestskú prácu.','missions_completed',1,100,50,5,10),
 ('city_worker','Pracant mesta','Dokonči 10 mestských prác.','missions_completed',10,500,200,20,20),
 ('business_owner','Podnikateľ','Vlastni aspoň jeden podnik.','businesses_owned',1,250,100,10,30),
 ('collector','Zberateľ','Nájdi 10 zberateľských predmetov.','collectibles_found',10,500,200,15,40),
 ('first_race','Prvý pretekár','Dokonči prvé podzemné preteky.','races_completed',1,300,150,10,50),
 ('event_regular','Spoločenský život','Vyzdvihni odmenu z 3 živých udalostí.','events_claimed',3,500,250,20,60),
 ('skill_student','Učeň','Dosiahni súčet úrovní schopností 10.','skills_total_level',10,400,200,15,70),
 ('rising_star','Stúpajúca hviezda','Dosiahni hráčsku úroveň 5.','player_level',5,750,300,25,80)
on conflict(id) do nothing;
CREATE OR REPLACE FUNCTION public.underworld_achievement_action(p_user_id uuid, p_action text, p_achievement_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_a public.achievement_catalog%rowtype;v_progress integer;v_claim public.player_achievements%rowtype;
 v_wallet public.player_wallets%rowtype;v_state public.player_state%rowtype;v_cash bigint;
 v_items jsonb:='[]'::jsonb;v_new_xp bigint;
begin
 if p_user_id is null or p_action not in('get_board','claim') then raise exception using message='Neplatná požiadavka úspechov.';end if;
 if p_action='get_board' then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'description',a.description,'metric',a.metric,
   'threshold',a.threshold,'progress',coalesce(pa.progress,0),'unlocked',coalesce(pa.progress,0)>=a.threshold,
   'claimed_at',pa.claimed_at,'reward_cash',a.reward_cash,'reward_xp',a.reward_xp,'reward_respect',a.reward_respect)
   order by a.sort_order,a.id),'[]'::jsonb) into v_items
  from public.achievement_catalog a left join public.player_achievements pa on pa.achievement_id=a.id and pa.user_id=p_user_id
  where a.enabled;
  -- Progress is calculated from authoritative game records, not client values.
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'description',a.description,'metric',a.metric,
   'threshold',a.threshold,'progress',case a.metric
    when 'missions_completed' then (select count(*) from public.player_missions m where m.user_id=p_user_id and m.status='completed')
    when 'businesses_owned' then (select count(*) from public.player_businesses b where b.user_id=p_user_id)
    when 'collectibles_found' then (select coalesce(sum(c.quantity),0) from public.player_collectibles c where c.user_id=p_user_id)
    when 'races_completed' then (select count(*) from public.player_race_runs r where r.user_id=p_user_id and r.status='completed')
    when 'events_claimed' then (select count(*) from public.player_event_signups e where e.user_id=p_user_id and e.claimed_at is not null)
    when 'skills_total_level' then (select coalesce(sum(s.level),0) from public.player_skills s where s.user_id=p_user_id)
    when 'player_level' then (select coalesce(ps.level,1) from public.player_state ps where ps.user_id=p_user_id)
    else 0 end,
   'claimed_at',pa.claimed_at,'reward_cash',a.reward_cash,'reward_xp',a.reward_xp,'reward_respect',a.reward_respect)
   order by a.sort_order,a.id),'[]'::jsonb) into v_items
  from public.achievement_catalog a left join public.player_achievements pa on pa.achievement_id=a.id and pa.user_id=p_user_id
  where a.enabled;
  return jsonb_build_object('achievements',v_items);
 end if;
 select * into v_a from public.achievement_catalog where id=p_achievement_id and enabled for update;
 if not found then raise exception using message='Tento úspech nie je dostupný.';end if;
 select * into v_claim from public.player_achievements where user_id=p_user_id and achievement_id=v_a.id for update;
 if v_claim.claimed_at is not null then raise exception using message='Odmena za tento úspech už bola vyzdvihnutá.';end if;
 v_progress:=case v_a.metric
  when 'missions_completed' then (select count(*) from public.player_missions m where m.user_id=p_user_id and m.status='completed')
  when 'businesses_owned' then (select count(*) from public.player_businesses b where b.user_id=p_user_id)
  when 'collectibles_found' then (select coalesce(sum(c.quantity),0) from public.player_collectibles c where c.user_id=p_user_id)
  when 'races_completed' then (select count(*) from public.player_race_runs r where r.user_id=p_user_id and r.status='completed')
  when 'events_claimed' then (select count(*) from public.player_event_signups e where e.user_id=p_user_id and e.claimed_at is not null)
  when 'skills_total_level' then (select coalesce(sum(s.level),0) from public.player_skills s where s.user_id=p_user_id)
  when 'player_level' then (select coalesce(ps.level,1) from public.player_state ps where ps.user_id=p_user_id)
  else 0 end;
 if v_progress<v_a.threshold then raise exception using message='Podmienky úspechu ešte nie sú splnené.';end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Stav hráča sa nenašiel.';end if;
 v_cash:=v_wallet.cash+v_a.reward_cash;
 update public.player_wallets set cash=v_cash,updated_at=now() where user_id=p_user_id;
 if v_a.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason)
  values(p_user_id,'cash',v_a.reward_cash,v_cash,'Úspech: '||v_a.title);
 end if;
 v_new_xp:=v_state.xp+v_a.reward_xp;
 update public.player_state set xp=v_new_xp,level=public.underworld_level_for_xp(v_new_xp),
  respect=respect+v_a.reward_respect,updated_at=now() where user_id=p_user_id;
 insert into public.player_achievements(user_id,achievement_id,progress,unlocked_at,claimed_at)
 values(p_user_id,v_a.id,v_progress,now(),now())
 on conflict(user_id,achievement_id) do update set progress=excluded.progress,unlocked_at=coalesce(player_achievements.unlocked_at,now()),claimed_at=now();
 return jsonb_build_object('ok',true,'achievement_id',v_a.id,'reward_cash',v_a.reward_cash,'reward_xp',v_a.reward_xp,
  'reward_respect',v_a.reward_respect,'progress',v_progress);
end;
$function$
;
revoke all on function public.underworld_achievement_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_achievement_action(uuid,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_achievement_admin_action(p_actor_id uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_role text;v_id text;v_title text;v_desc text;v_metric text;v_threshold integer;v_cash bigint;v_xp integer;v_respect integer;v_before jsonb;v_after jsonb;
begin
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Úspechy môže upravovať iba majiteľ.';end if;
 v_id:=p_payload->>'id';v_title:=btrim(coalesce(p_payload->>'title',''));v_desc:=btrim(coalesce(p_payload->>'description',''));
 v_metric:=p_payload->>'metric';v_threshold:=coalesce((p_payload->>'threshold')::integer,0);
 v_cash:=coalesce((p_payload->>'reward_cash')::bigint,0);v_xp:=coalesce((p_payload->>'reward_xp')::integer,0);v_respect:=coalesce((p_payload->>'reward_respect')::integer,0);
 if coalesce(v_id,'') !~ '^[a-z0-9_]{3,48}$' or char_length(v_title) not between 2 and 80 or char_length(v_desc)>300
  or v_metric not in('missions_completed','businesses_owned','collectibles_found','races_completed','events_claimed','skills_total_level','player_level')
  or v_threshold not between 1 and 1000000 or v_cash not between 0 and 10000000 or v_xp not between 0 and 1000000 or v_respect not between 0 and 1000000 then
  raise exception using message='Neplatné nastavenie úspechu.';
 end if;
 select to_jsonb(a) into v_before from public.achievement_catalog a where id=v_id for update;
 insert into public.achievement_catalog(id,title,description,metric,threshold,reward_cash,reward_xp,reward_respect,enabled,sort_order)
 values(v_id,v_title,v_desc,v_metric,v_threshold,v_cash,v_xp,v_respect,coalesce((p_payload->>'enabled')::boolean,true),coalesce((p_payload->>'sort_order')::integer,100))
 on conflict(id) do update set title=excluded.title,description=excluded.description,metric=excluded.metric,threshold=excluded.threshold,
  reward_cash=excluded.reward_cash,reward_xp=excluded.reward_xp,reward_respect=excluded.reward_respect,
  enabled=excluded.enabled,sort_order=excluded.sort_order,updated_at=now();
 select to_jsonb(a) into v_after from public.achievement_catalog a where id=v_id;
 insert into public.audit_log(actor_id,action,reason,before_data,after_data)
 values(p_actor_id,'upsert_achievement',coalesce(p_payload->>'reason',''),v_before,v_after);
 return jsonb_build_object('ok',true,'achievement',v_after);
end;
$function$
;
revoke all on function public.underworld_achievement_admin_action(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_achievement_admin_action(uuid,jsonb) to service_role;
