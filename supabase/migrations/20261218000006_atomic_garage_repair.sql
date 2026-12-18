-- Atomic garage repair: charge the owner and restore condition in one transaction.
create table if not exists public.garage_repairs (
 request_id uuid primary key,
 username text not null,
 car_id uuid not null,
 cost bigint not null check(cost>=0),
 created_at timestamptz not null default now()
);
revoke all on table public.garage_repairs from public,anon,authenticated;
grant select,insert on table public.garage_repairs to service_role;

create or replace function public.perform_garage_repair(
 p_request_id uuid,p_username text,p_car_id uuid,p_repair_rate bigint
) returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_player public.players%rowtype; v_car public.garage_cars%rowtype;
 v_existing public.garage_repairs%rowtype; v_cost bigint; v_inserted uuid;
begin
 if p_request_id is null or p_username is null or length(trim(p_username))=0
 or p_car_id is null or p_repair_rate is null or p_repair_rate<1 or p_repair_rate>1000000 then
  return jsonb_build_object('ok',false,'code','invalid_operation');
 end if;
 select * into v_player from public.players where username=p_username for update;
 if not found then return jsonb_build_object('ok',false,'code','player_not_found'); end if;
 select * into v_car from public.garage_cars where id=p_car_id and owner_username=p_username for update;
 if not found then
  select * into v_existing from public.garage_repairs where request_id=p_request_id;
  if found and v_existing.username=p_username and v_existing.car_id=p_car_id then
   return jsonb_build_object('ok',true,'duplicate',true,'player',to_jsonb(v_player),'cost',v_existing.cost);
  end if;
  return jsonb_build_object('ok',false,'code','car_not_found');
 end if;
 select * into v_existing from public.garage_repairs where request_id=p_request_id;
 if found then
  if v_existing.username<>p_username or v_existing.car_id<>p_car_id then return jsonb_build_object('ok',false,'code','request_id_conflict'); end if;
  return jsonb_build_object('ok',true,'duplicate',true,'player',to_jsonb(v_player),'cost',v_existing.cost);
 end if;
 if v_car.condition>=100 then return jsonb_build_object('ok',false,'code','already_repaired'); end if;
 v_cost:=(100-v_car.condition)*p_repair_rate;
 if coalesce(v_player.cash,0)<v_cost then return jsonb_build_object('ok',false,'code','insufficient_cash'); end if;
 insert into public.garage_repairs(request_id,username,car_id,cost)
 values(p_request_id,p_username,p_car_id,v_cost) on conflict(request_id) do nothing returning request_id into v_inserted;
 if v_inserted is null then return jsonb_build_object('ok',false,'code','request_id_conflict'); end if;
 update public.players set cash=coalesce(cash,0)-v_cost where username=p_username returning * into v_player;
 update public.garage_cars set condition=100 where id=p_car_id returning * into v_car;
 return jsonb_build_object('ok',true,'duplicate',false,'player',to_jsonb(v_player),'car',to_jsonb(v_car),'cost',v_cost);
end;
$function$;
revoke all on function public.perform_garage_repair(uuid,text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.perform_garage_repair(uuid,text,uuid,bigint) to service_role;
