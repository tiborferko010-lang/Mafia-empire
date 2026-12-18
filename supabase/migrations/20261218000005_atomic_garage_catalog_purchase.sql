-- Atomic catalog car purchase: charge, garage slot, and car insert in one transaction.
create table if not exists public.garage_catalog_purchases (
 request_id uuid primary key,
 username text not null,
 model text not null,
 car_id uuid,
 price bigint not null check(price>0),
 created_at timestamptz not null default now()
);
revoke all on table public.garage_catalog_purchases from public,anon,authenticated;
grant select,insert,update on table public.garage_catalog_purchases to service_role;

create or replace function public.perform_garage_catalog_purchase(
 p_request_id uuid,p_username text,p_model text,p_car_name text,p_price bigint,p_max_cars integer
) returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_player public.players%rowtype; v_existing public.garage_catalog_purchases%rowtype;
 v_car public.garage_cars%rowtype; v_inserted uuid;
begin
 if p_request_id is null or p_username is null or length(trim(p_username))=0
 or p_model is null or length(trim(p_model))=0 or p_car_name is null or length(trim(p_car_name))=0
 or p_price is null or p_price<1 or p_price>1000000000
 or p_max_cars is null or p_max_cars<1 or p_max_cars>100 then
  return jsonb_build_object('ok',false,'code','invalid_operation');
 end if;
 select * into v_player from public.players where username=p_username for update;
 if not found then return jsonb_build_object('ok',false,'code','player_not_found'); end if;
 select * into v_existing from public.garage_catalog_purchases where request_id=p_request_id;
 if found then
  if v_existing.username<>p_username or v_existing.model<>p_model or v_existing.price<>p_price then
   return jsonb_build_object('ok',false,'code','request_id_conflict');
  end if;
  select * into v_car from public.garage_cars where id=v_existing.car_id;
  return jsonb_build_object('ok',true,'duplicate',true,'player',to_jsonb(v_player),'car',to_jsonb(v_car));
 end if;
 if coalesce(v_player.cash,0)<p_price then return jsonb_build_object('ok',false,'code','insufficient_cash'); end if;
 if (select count(*) from public.garage_cars where owner_username=p_username)>=p_max_cars then
  return jsonb_build_object('ok',false,'code','garage_full');
 end if;
 insert into public.garage_catalog_purchases(request_id,username,model,price)
 values(p_request_id,p_username,p_model,p_price) on conflict(request_id) do nothing returning request_id into v_inserted;
 if v_inserted is null then return jsonb_build_object('ok',false,'code','request_id_conflict'); end if;
 update public.players set cash=coalesce(cash,0)-p_price where username=p_username returning * into v_player;
 insert into public.garage_cars(owner_username,model,car_name,condition)
 values(p_username,p_model,p_car_name,100) returning * into v_car;
 update public.garage_catalog_purchases set car_id=v_car.id where request_id=p_request_id;
 return jsonb_build_object('ok',true,'duplicate',false,'player',to_jsonb(v_player),'car',to_jsonb(v_car));
end;
$function$;
revoke all on function public.perform_garage_catalog_purchase(uuid,text,text,text,bigint,integer) from public,anon,authenticated;
grant execute on function public.perform_garage_catalog_purchase(uuid,text,text,text,bigint,integer) to service_role;
