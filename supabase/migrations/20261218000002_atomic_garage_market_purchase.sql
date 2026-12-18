-- Atomic player-to-player vehicle marketplace purchase.
create table if not exists public.garage_market_purchases (
 request_id uuid primary key, car_id uuid not null, buyer_username text not null,
 seller_username text not null, price bigint not null check(price>0),
 created_at timestamptz not null default now()
);
revoke all on table public.garage_market_purchases from public, anon, authenticated;
grant select,insert on table public.garage_market_purchases to service_role;

create or replace function public.perform_garage_market_purchase(
 p_request_id uuid,p_car_id uuid,p_buyer_username text,p_max_cars integer
) returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_car public.garage_cars%rowtype; v_buyer public.players%rowtype;
 v_seller public.players%rowtype; v_existing public.garage_market_purchases%rowtype;
 v_price bigint; v_inserted uuid; v_original_seller text;
begin
 if p_request_id is null or p_car_id is null or p_buyer_username is null
 or length(trim(p_buyer_username))=0 or p_max_cars is null or p_max_cars<1 or p_max_cars>100 then
  return jsonb_build_object('ok',false,'code','invalid_operation');
 end if;
 select * into v_car from public.garage_cars where id=p_car_id and listed_price is not null;
 v_original_seller:=v_car.owner_username;
 if not found then
  select * into v_existing from public.garage_market_purchases where request_id=p_request_id;
  if found then
   if v_existing.buyer_username=p_buyer_username and v_existing.car_id=p_car_id then
    select * into v_buyer from public.players where username=p_buyer_username;
    return jsonb_build_object('ok',true,'duplicate',true,'buyer',to_jsonb(v_buyer),'seller_username',v_existing.seller_username,'price',v_existing.price);
   end if;
   return jsonb_build_object('ok',false,'code','request_id_conflict');
  end if;
  return jsonb_build_object('ok',false,'code','listing_unavailable');
 end if;
 if v_car.owner_username=p_buyer_username then return jsonb_build_object('ok',false,'code','own_listing'); end if;
 perform p.username from public.players p
  where p.username in (p_buyer_username,v_original_seller) order by p.username for update;
 -- Player rows are always locked before car rows, matching repair and other garage operations.
 select * into v_car from public.garage_cars where id=p_car_id and listed_price is not null for update;
 if not found or v_car.owner_username<>v_original_seller then
  return jsonb_build_object('ok',false,'code','listing_unavailable');
 end if;
 select * into v_buyer from public.players where username=p_buyer_username;
 if not found then return jsonb_build_object('ok',false,'code','player_not_found'); end if;
 select * into v_seller from public.players where username=v_car.owner_username;
 if not found then return jsonb_build_object('ok',false,'code','seller_not_found'); end if;
 select * into v_existing from public.garage_market_purchases where request_id=p_request_id;
 if found then
  if v_existing.car_id<>p_car_id or v_existing.buyer_username<>p_buyer_username then
   return jsonb_build_object('ok',false,'code','request_id_conflict');
  end if;
  return jsonb_build_object('ok',true,'duplicate',true,'buyer',to_jsonb(v_buyer),'seller_username',v_existing.seller_username,'price',v_existing.price);
 end if;
 v_price:=v_car.listed_price;
 if v_price is null or v_price<=0 then return jsonb_build_object('ok',false,'code','listing_unavailable'); end if;
 if coalesce(v_buyer.cash,0)<v_price then return jsonb_build_object('ok',false,'code','insufficient_cash'); end if;
 if (select count(*) from public.garage_cars where owner_username=p_buyer_username)>=p_max_cars then
  return jsonb_build_object('ok',false,'code','garage_full');
 end if;
 insert into public.garage_market_purchases(request_id,car_id,buyer_username,seller_username,price)
 values(p_request_id,p_car_id,p_buyer_username,v_car.owner_username,v_price)
 on conflict(request_id) do nothing returning request_id into v_inserted;
 if v_inserted is null then return jsonb_build_object('ok',false,'code','request_id_conflict'); end if;
 update public.players set cash=coalesce(cash,0)-v_price where username=p_buyer_username returning * into v_buyer;
 update public.players set cash=coalesce(cash,0)+v_price where username=v_car.owner_username returning * into v_seller;
 update public.garage_cars set owner_username=p_buyer_username,listed_price=null where id=p_car_id returning * into v_car;
 return jsonb_build_object('ok',true,'duplicate',false,'buyer',to_jsonb(v_buyer),'seller_username',v_seller.username,'price',v_price,'car',to_jsonb(v_car));
end;
$function$;
revoke all on function public.perform_garage_market_purchase(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.perform_garage_market_purchase(uuid,uuid,text,integer) to service_role;
