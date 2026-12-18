-- Guard mission collectibles with a unique per-mission record before inventory increment.
CREATE OR REPLACE FUNCTION public.award_mission_collectible()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_enabled boolean;
 v_chance numeric;
 v_total numeric;
 v_pick numeric;
 v_collectible_id text;
 v_recorded_id text;
begin
 if new.status<>'completed' or old.status='completed' then return new;end if;
 if exists(select 1 from public.mission_collectible_drops where player_mission_id=new.id) then return new;end if;
 select collectibles_enabled,collectible_drop_chance into v_enabled,v_chance from public.world_settings where id=1;
 if not coalesce(v_enabled,false) or coalesce(v_chance,0)<=0 or random()*100>=v_chance then return new;end if;
 select coalesce(sum(drop_weight),0) into v_total from public.collectible_catalog where enabled;
 if v_total<=0 then return new;end if;
 v_pick:=random()*v_total;
 select id into v_collectible_id from (
  select c.id,sum(c.drop_weight) over(order by c.sort_order,c.id) cumulative
  from public.collectible_catalog c where c.enabled
 ) weighted where weighted.cumulative>v_pick order by weighted.cumulative limit 1;
 if v_collectible_id is null then return new;end if;
 insert into public.mission_collectible_drops(player_mission_id,user_id,collectible_id)
 values(new.id,new.user_id,v_collectible_id) on conflict(player_mission_id) do nothing returning collectible_id into v_recorded_id;
 if v_recorded_id is null then return new;end if;
 insert into public.player_collectibles(user_id,collectible_id,quantity)
 values(new.user_id,v_collectible_id,1)
 on conflict(user_id,collectible_id) do update set quantity=public.player_collectibles.quantity+1,last_obtained_at=now();
 return new;
end;
$function$
;
revoke all on function public.award_mission_collectible() from public,anon,authenticated;
