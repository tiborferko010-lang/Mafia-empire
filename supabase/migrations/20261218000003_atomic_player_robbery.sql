-- Atomic player robbery: balances and attempt state commit together.
create table if not exists public.player_robberies (
 request_id uuid primary key,
 actor_username text not null,
 target_username text not null,
 stolen bigint not null check(stolen>=0),
 success boolean not null,
 created_at timestamptz not null default now()
);
revoke all on table public.player_robberies from public,anon,authenticated;
grant select,insert on table public.player_robberies to service_role;

create or replace function public.perform_player_robbery(
 p_request_id uuid,p_actor_username text,p_target_username text,
 p_requested_amount bigint,p_success boolean,p_caught boolean,
 p_now_ms bigint,p_cooldown_ms bigint
) returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_actor public.players%rowtype; v_target public.players%rowtype;
 v_existing public.player_robberies%rowtype;
 v_stolen bigint:=0; v_inserted uuid; v_new_xp bigint;
begin
 if p_request_id is null or p_actor_username is null or p_target_username is null
 or p_actor_username=p_target_username or p_requested_amount is null or p_requested_amount<0 or p_requested_amount>1000000000
 or p_success is null or p_caught is null or p_now_ms is null or p_cooldown_ms is null or p_cooldown_ms<0 then
  return jsonb_build_object('ok',false,'code','invalid_operation');
 end if;
 perform p.username from public.players p
 where p.username in (p_actor_username,p_target_username) order by p.username for update;
 select * into v_actor from public.players where username=p_actor_username;
 if not found then return jsonb_build_object('ok',false,'code','actor_not_found'); end if;
 select * into v_target from public.players where username=p_target_username;
 if not found then return jsonb_build_object('ok',false,'code','target_not_found'); end if;
 select * into v_existing from public.player_robberies where request_id=p_request_id;
 if found then
  if v_existing.actor_username<>p_actor_username or v_existing.target_username<>p_target_username then
   return jsonb_build_object('ok',false,'code','request_id_conflict');
  end if;
  return jsonb_build_object('ok',true,'duplicate',true,'actor',to_jsonb(v_actor),'stolen',v_existing.stolen,'success',v_existing.success);
 end if;
 if p_success then v_stolen:=least(coalesce(v_target.cash,0),p_requested_amount); end if;
 insert into public.player_robberies(request_id,actor_username,target_username,stolen,success)
 values(p_request_id,p_actor_username,p_target_username,v_stolen,p_success)
 on conflict(request_id) do nothing returning request_id into v_inserted;
 if v_inserted is null then return jsonb_build_object('ok',false,'code','request_id_conflict'); end if;
 v_new_xp:=coalesce(v_actor.xp,0)+case when v_stolen>0 then 12 else 0 end;
 update public.players set
  cash=coalesce(cash,0)+v_stolen,
  xp=v_new_xp,
  level=case when v_stolen>0 then greatest(coalesce(level,1),floor(v_new_xp/100.0)::integer+1) else coalesce(level,1) end,
  wanted=least(100,coalesce(wanted,0)+case when p_success then 5 else 10 end),
  next_crime_at=p_now_ms+p_cooldown_ms,
  last_crime_at=p_now_ms,
  jail_until=case when p_caught then p_now_ms+300000 else coalesce(jail_until,0) end
 where username=p_actor_username returning * into v_actor;
 if v_stolen>0 then
  update public.players set cash=coalesce(cash,0)-v_stolen where username=p_target_username returning * into v_target;
 end if;
 return jsonb_build_object('ok',true,'duplicate',false,'actor',to_jsonb(v_actor),'stolen',v_stolen,'success',p_success);
end;
$function$;
revoke all on function public.perform_player_robbery(uuid,text,text,bigint,boolean,boolean,bigint,bigint) from public,anon,authenticated;
grant execute on function public.perform_player_robbery(uuid,text,text,bigint,boolean,boolean,bigint,bigint) to service_role;
