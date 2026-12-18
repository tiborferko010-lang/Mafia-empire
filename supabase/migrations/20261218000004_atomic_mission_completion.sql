-- Serialize mission attempts and rewards to prevent duplicate rewards and stale balance writes.
create table if not exists public.player_mission_attempts (
 request_id uuid primary key,
 username text not null,
 mission_key text not null,
 reward bigint not null check(reward>=0),
 xp_gained bigint not null check(xp_gained>=0),
 success boolean not null,
 caught boolean not null,
 created_at timestamptz not null default now()
);
revoke all on table public.player_mission_attempts from public,anon,authenticated;
grant select,insert on table public.player_mission_attempts to service_role;

create or replace function public.perform_mission_completion(
 p_request_id uuid,p_username text,p_mission_key text,p_now_ms bigint,p_cooldown_ms bigint,
 p_required_level integer,p_reward bigint,p_xp_gained bigint,p_success boolean,p_caught boolean,
 p_jail_ms bigint,p_wanted_success integer,p_wanted_fail integer
) returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_player public.players%rowtype; v_existing public.player_mission_attempts%rowtype;
 v_inserted uuid; v_new_xp bigint;
begin
 if p_request_id is null or p_username is null or length(trim(p_username))=0
 or p_mission_key is null or length(trim(p_mission_key))=0
 or p_now_ms is null or p_cooldown_ms is null or p_cooldown_ms<0
 or p_required_level is null or p_required_level<1
 or p_reward is null or p_reward<0 or p_reward>1000000000
 or p_xp_gained is null or p_xp_gained<0 or p_xp_gained>1000000
 or p_success is null or p_caught is null
 or p_jail_ms is null or p_jail_ms<0 or p_wanted_success is null or p_wanted_success<0
 or p_wanted_fail is null or p_wanted_fail<0 then
  return jsonb_build_object('ok',false,'code','invalid_operation');
 end if;
 select * into v_player from public.players where username=p_username for update;
 if not found then return jsonb_build_object('ok',false,'code','player_not_found'); end if;
 select * into v_existing from public.player_mission_attempts where request_id=p_request_id;
 if found then
  if v_existing.username<>p_username or v_existing.mission_key<>p_mission_key then
   return jsonb_build_object('ok',false,'code','request_id_conflict');
  end if;
  return jsonb_build_object('ok',true,'duplicate',true,'player',to_jsonb(v_player),
   'success',v_existing.success,'caught',v_existing.caught,'reward',v_existing.reward,'xp',v_existing.xp_gained);
 end if;
 if coalesce(v_player.jail_until,0)>p_now_ms then return jsonb_build_object('ok',false,'code','in_jail'); end if;
 if coalesce(v_player.next_mission_at,0)>p_now_ms then return jsonb_build_object('ok',false,'code','cooldown'); end if;
 if coalesce(v_player.level,1)<p_required_level then return jsonb_build_object('ok',false,'code','level_locked'); end if;
 if (p_success=false and p_reward<>0) or (p_success=false and p_xp_gained<>0) or (p_caught and p_success) then
  return jsonb_build_object('ok',false,'code','invalid_operation');
 end if;
 insert into public.player_mission_attempts(request_id,username,mission_key,reward,xp_gained,success,caught)
 values(p_request_id,p_username,p_mission_key,p_reward,p_xp_gained,p_success,p_caught)
 on conflict(request_id) do nothing returning request_id into v_inserted;
 if v_inserted is null then return jsonb_build_object('ok',false,'code','request_id_conflict'); end if;
 v_new_xp:=coalesce(v_player.xp,0)+p_xp_gained;
 update public.players set
  cash=coalesce(cash,0)+p_reward,
  xp=v_new_xp,
  level=greatest(coalesce(level,1),floor(v_new_xp/1000.0)::integer+1),
  respect=coalesce(respect,0)+case when p_success then greatest(1,floor(p_xp_gained/3.0)::integer) else 0 end,
  wanted=least(100,coalesce(wanted,0)+case when p_success then p_wanted_success else p_wanted_fail end),
  jail_until=case when p_caught then p_now_ms+p_jail_ms else coalesce(jail_until,0) end,
  last_mission_at=p_now_ms,
  next_mission_at=p_now_ms+p_cooldown_ms,
  last_active=to_timestamp(p_now_ms/1000.0)
 where username=p_username returning * into v_player;
 return jsonb_build_object('ok',true,'duplicate',false,'player',to_jsonb(v_player),
  'success',p_success,'caught',p_caught,'reward',p_reward,'xp',p_xp_gained);
end;
$function$;
revoke all on function public.perform_mission_completion(uuid,text,text,bigint,bigint,integer,bigint,bigint,boolean,boolean,bigint,integer,integer) from public,anon,authenticated;
grant execute on function public.perform_mission_completion(uuid,text,text,bigint,bigint,integer,bigint,bigint,boolean,boolean,bigint,integer,integer) to service_role;
