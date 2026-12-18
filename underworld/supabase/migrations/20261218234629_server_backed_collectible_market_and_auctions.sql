-- Server-authoritative fixed-price collectible market and timed auctions.
alter table public.world_settings
 add column if not exists market_enabled boolean not null default true,
 add column if not exists market_fee_percent numeric(5,2) not null default 5 check(market_fee_percent between 0 and 20),
 add column if not exists market_max_active_listings integer not null default 5 check(market_max_active_listings between 1 and 50),
 add column if not exists market_min_bid_increment bigint not null default 1 check(market_min_bid_increment between 1 and 100000);
create table if not exists public.market_listings (
 id uuid primary key default gen_random_uuid(),
 seller_id uuid not null references auth.users(id) on delete cascade,
 collectible_id text not null references public.collectible_catalog(id),
 quantity integer not null check(quantity between 1 and 100),
 mode text not null check(mode in('fixed','auction')),
 price bigint not null default 0 check(price between 0 and 10000000),
 starting_bid bigint not null default 0 check(starting_bid between 0 and 10000000),
 highest_bid bigint not null default 0 check(highest_bid between 0 and 10000000),
 highest_bidder uuid references auth.users(id) on delete set null,
 status text not null default 'open' check(status in('open','sold','expired','cancelled')),
 buyer_id uuid references auth.users(id) on delete set null,
 sold_price bigint,fee_paid bigint not null default 0,expires_at timestamptz not null,
 created_at timestamptz not null default now(),settled_at timestamptz
);
create index if not exists market_open_listings_idx on public.market_listings(status,expires_at,created_at desc);
create index if not exists market_seller_idx on public.market_listings(seller_id,status);
create table if not exists public.market_bids (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.market_listings(id) on delete cascade,
 bidder_id uuid not null references auth.users(id) on delete cascade,
 amount bigint not null check(amount between 1 and 10000000),
 created_at timestamptz not null default now()
);
create index if not exists market_bids_listing_idx on public.market_bids(listing_id,created_at desc);
alter table public.market_listings enable row level security;
alter table public.market_bids enable row level security;
create policy "players read open and own market listings" on public.market_listings
 for select to authenticated using(status='open' or seller_id=(select auth.uid()) or buyer_id=(select auth.uid())
  or highest_bidder=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='owner');
create policy "players read relevant market bids" on public.market_bids
 for select to authenticated using(bidder_id=(select auth.uid())
  or exists(select 1 from public.market_listings l where l.id=listing_id and l.seller_id=(select auth.uid()))
  or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.market_listings,public.market_bids to authenticated;
CREATE OR REPLACE FUNCTION public.underworld_market_action(p_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_settings public.world_settings%rowtype;
 v_listing public.market_listings%rowtype;
 v_item public.collectible_catalog%rowtype;
 v_inventory public.player_collectibles%rowtype;
 v_wallet public.player_wallets%rowtype;
 v_seller_wallet public.player_wallets%rowtype;
 v_listing_id uuid;
 v_collectible_id text;
 v_quantity integer;
 v_mode text;
 v_price bigint;
 v_duration integer;
 v_bid bigint;
 v_fee bigint;
 v_proceeds bigint;
 v_seller_name text;
 v_items jsonb;
 v_rows jsonb:='[]'::jsonb;
begin
 if p_user_id is null or p_action not in('get_market','create_listing','buy','bid','settle','cancel') then
  raise exception using message='Neplatná požiadavka mestskej burzy.';
 end if;
 select * into v_settings from public.world_settings where id=1;
 if not found then raise exception using message='Nastavenia burzy sa nenašli.';end if;

 if p_action='get_market' then
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',q.id,'seller_id',q.seller_id,'seller_name',q.seller_name,'collectible_id',q.collectible_id,
   'collectible_title',q.collectible_title,'rarity',q.rarity,'quantity',q.quantity,'mode',q.mode,
   'price',q.price,'starting_bid',q.starting_bid,'highest_bid',q.highest_bid,
   'highest_bidder',q.highest_bidder,'expires_at',q.expires_at,'status',q.status,
   'can_buy',v_settings.market_enabled and q.mode='fixed' and q.seller_id<>p_user_id and q.expires_at>now(),
   'can_bid',v_settings.market_enabled and q.mode='auction' and q.seller_id<>p_user_id and q.expires_at>now(),
   'can_settle',q.mode='auction' and q.expires_at<=now() and q.status='open',
   'can_cancel',q.seller_id=p_user_id and q.status='open' and (q.mode='fixed' or q.highest_bidder is null)
  ) order by q.created_at desc),'[]'::jsonb) into v_rows
  from (
   select l.*,p.username seller_name,c.title collectible_title,c.rarity
   from public.market_listings l
   join public.collectible_catalog c on c.id=l.collectible_id
   left join public.profiles p on p.id=l.seller_id
   where l.status='open' and (l.expires_at>now() or l.seller_id=p_user_id or l.highest_bidder=p_user_id or l.mode='auction')
   order by l.created_at desc limit 50
  ) q;
  return jsonb_build_object('enabled',v_settings.market_enabled,'fee_percent',v_settings.market_fee_percent,
   'max_active_listings',v_settings.market_max_active_listings,'min_bid_increment',v_settings.market_min_bid_increment,'listings',v_rows);
 end if;

 if not v_settings.market_enabled and p_action in('create_listing','buy','bid') then
  raise exception using message='Mestská burza je momentálne vypnutá majiteľom.';
 end if;

 if p_action='create_listing' then
  v_collectible_id:=p_payload->>'collectible_id';
  v_quantity:=coalesce((p_payload->>'quantity')::integer,0);
  v_mode:=p_payload->>'mode';
  v_price:=coalesce((p_payload->>'price')::bigint,0);
  v_duration:=coalesce((p_payload->>'duration_hours')::integer,0);
  if v_mode not in('fixed','auction') or v_quantity not between 1 and 100 or v_price not between 1 and 10000000
   or v_duration not between 1 and 168 then raise exception using message='Ponuka má neplatné údaje.';end if;
  select count(*) into v_quantity from public.market_listings where seller_id=p_user_id and status='open';
  if v_quantity>=v_settings.market_max_active_listings then raise exception using message='Dosiahol si limit aktívnych ponúk.';end if;
  v_quantity:=coalesce((p_payload->>'quantity')::integer,0);
  select * into v_item from public.collectible_catalog where id=v_collectible_id and enabled;
  if not found then raise exception using message='Tento predmet nemožno obchodovať.';end if;
  select * into v_inventory from public.player_collectibles where user_id=p_user_id and collectible_id=v_collectible_id for update;
  if not found or v_inventory.quantity<v_quantity then raise exception using message='Nemáš dostatok kusov tohto predmetu.';end if;
  if v_inventory.quantity=v_quantity then
   delete from public.player_collectibles where user_id=p_user_id and collectible_id=v_collectible_id;
  else
   update public.player_collectibles set quantity=quantity-v_quantity
    where user_id=p_user_id and collectible_id=v_collectible_id;
  end if;
  insert into public.market_listings(seller_id,collectible_id,quantity,mode,price,starting_bid,expires_at)
  values(p_user_id,v_collectible_id,v_quantity,v_mode,case when v_mode='fixed' then v_price else 0 end,
   case when v_mode='auction' then v_price else 0 end,now()+make_interval(hours=>v_duration))
  returning id into v_listing_id;
  return jsonb_build_object('ok',true,'listing_id',v_listing_id);
 end if;

 v_listing_id:=nullif(p_payload->>'listing_id','')::uuid;
 if v_listing_id is null then raise exception using message='Chýba identifikácia ponuky.';end if;
 select * into v_listing from public.market_listings where id=v_listing_id for update;
 if not found or v_listing.status<>'open' then raise exception using message='Ponuka už nie je aktívna.';end if;

 if p_action='cancel' then
  if v_listing.seller_id<>p_user_id then raise exception using message='Zrušiť ponuku môže iba predávajúci.';end if;
  if v_listing.mode='auction' and v_listing.highest_bidder is not null then raise exception using message='Aukciu s platnou ponukou už nemožno zrušiť.';end if;
  insert into public.player_collectibles(user_id,collectible_id,quantity) values(v_listing.seller_id,v_listing.collectible_id,v_listing.quantity)
   on conflict(user_id,collectible_id) do update set quantity=public.player_collectibles.quantity+excluded.quantity,last_obtained_at=now();
  update public.market_listings set status='cancelled',settled_at=now() where id=v_listing.id;
  return jsonb_build_object('ok',true,'cancelled',true);
 end if;

 if p_action='settle' then
  if v_listing.mode<>'auction' or v_listing.expires_at>now() then raise exception using message='Aukciu možno vyhodnotiť až po jej skončení.';end if;
  if v_listing.highest_bidder is null then
   insert into public.player_collectibles(user_id,collectible_id,quantity) values(v_listing.seller_id,v_listing.collectible_id,v_listing.quantity)
    on conflict(user_id,collectible_id) do update set quantity=public.player_collectibles.quantity+excluded.quantity,last_obtained_at=now();
   update public.market_listings set status='expired',settled_at=now() where id=v_listing.id;
   return jsonb_build_object('ok',true,'expired',true,'returned_to_seller',true);
  end if;
  select * into v_seller_wallet from public.player_wallets where user_id=v_listing.seller_id for update;
  if not found then raise exception using message='Peňaženka predávajúceho sa nenašla.';end if;
  v_fee:=floor(v_listing.highest_bid*v_settings.market_fee_percent/100)::bigint;
  v_proceeds:=v_listing.highest_bid-v_fee;
  update public.player_wallets set cash=cash+v_proceeds,updated_at=now() where user_id=v_listing.seller_id;
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
   values(v_listing.seller_id,'cash',v_proceeds,v_seller_wallet.cash+v_proceeds,'Výnos z aukcie',v_listing.id);
  insert into public.player_collectibles(user_id,collectible_id,quantity) values(v_listing.highest_bidder,v_listing.collectible_id,v_listing.quantity)
   on conflict(user_id,collectible_id) do update set quantity=public.player_collectibles.quantity+excluded.quantity,last_obtained_at=now();
  update public.market_listings set status='sold',buyer_id=v_listing.highest_bidder,sold_price=v_listing.highest_bid,
   fee_paid=v_fee,settled_at=now() where id=v_listing.id;
  return jsonb_build_object('ok',true,'sold',true,'buyer_id',v_listing.highest_bidder,'price',v_listing.highest_bid,'fee',v_fee);
 end if;

 if v_listing.expires_at<=now() then raise exception using message='Ponuka už vypršala.';end if;
 if v_listing.seller_id=p_user_id then raise exception using message='Nemôžeš obchodovať s vlastnou ponukou.';end if;
 if p_action='buy' then
  if v_listing.mode<>'fixed' then raise exception using message='Toto je aukcia, nie ponuka na okamžitý nákup.';end if;
  perform 1 from public.player_wallets where user_id in(p_user_id,v_listing.seller_id) order by user_id for update;
  select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
  if not found or v_wallet.cash<v_listing.price then raise exception using message='Nemáš dostatok hotovosti.';end if;
  select * into v_seller_wallet from public.player_wallets where user_id=v_listing.seller_id for update;
  if not found then raise exception using message='Peňaženka predávajúceho sa nenašla.';end if;
  v_fee:=floor(v_listing.price*v_settings.market_fee_percent/100)::bigint;v_proceeds:=v_listing.price-v_fee;
  update public.player_wallets set cash=cash-v_listing.price,updated_at=now() where user_id=p_user_id;
  update public.player_wallets set cash=cash+v_proceeds,updated_at=now() where user_id=v_listing.seller_id;
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
   values(p_user_id,'cash',-v_listing.price,v_wallet.cash-v_listing.price,'Nákup na mestskej burze',v_listing.id);
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
   values(v_listing.seller_id,'cash',v_proceeds,v_seller_wallet.cash+v_proceeds,'Predaj na mestskej burze',v_listing.id);
  insert into public.player_collectibles(user_id,collectible_id,quantity) values(p_user_id,v_listing.collectible_id,v_listing.quantity)
   on conflict(user_id,collectible_id) do update set quantity=public.player_collectibles.quantity+excluded.quantity,last_obtained_at=now();
  update public.market_listings set status='sold',buyer_id=p_user_id,sold_price=v_listing.price,fee_paid=v_fee,settled_at=now() where id=v_listing.id;
  return jsonb_build_object('ok',true,'bought',true,'price',v_listing.price,'fee',v_fee);
 end if;

 if p_action='bid' then
  if v_listing.mode<>'auction' then raise exception using message='Ponuka nie je aukcia.';end if;
  v_bid:=coalesce((p_payload->>'bid_amount')::bigint,0);
  if v_bid<greatest(v_listing.starting_bid,v_listing.highest_bid+v_settings.market_min_bid_increment) or v_bid>10000000 then
   raise exception using message='Ponuka musí byť vyššia než aktuálna cena a minimálny príhoz.';
  end if;
  if v_listing.highest_bidder is not null then
   perform 1 from public.player_wallets where user_id in(p_user_id,v_listing.highest_bidder) order by user_id for update;
   update public.player_wallets set cash=cash+v_listing.highest_bid,updated_at=now() where user_id=v_listing.highest_bidder;
   insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
    select user_id,'cash',v_listing.highest_bid,cash,'Vrátenie preplatenej aukčnej ponuky',v_listing.id
    from public.player_wallets where user_id=v_listing.highest_bidder;
  else
   perform 1 from public.player_wallets where user_id=p_user_id for update;
  end if;
  select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
  if not found or v_wallet.cash<v_bid then raise exception using message='Nemáš dostatok hotovosti na príhoz.';end if;
  update public.player_wallets set cash=cash-v_bid,updated_at=now() where user_id=p_user_id;
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
   values(p_user_id,'cash',-v_bid,v_wallet.cash-v_bid,'Rezervácia aukčnej ponuky',v_listing.id);
  insert into public.market_bids(listing_id,bidder_id,amount) values(v_listing.id,p_user_id,v_bid);
  update public.market_listings set highest_bid=v_bid,highest_bidder=p_user_id where id=v_listing.id;
  return jsonb_build_object('ok',true,'bid_amount',v_bid,'previous_bid_refunded',v_listing.highest_bid);
 end if;
 raise exception using message='Neznáma akcia burzy.';
end;
$function$
;
revoke all on function public.underworld_market_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_market_action(uuid,text,jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_market_admin_action(p_actor_id uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_role text;v_before jsonb;v_after jsonb;v_fee numeric;v_max integer;v_increment bigint;
begin
 if p_actor_id is null then raise exception using message='Chýba identita majiteľa.';end if;
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Túto operáciu môže vykonať iba majiteľ.';end if;
 v_fee:=coalesce((p_payload->>'fee_percent')::numeric,(select market_fee_percent from public.world_settings where id=1));
 v_max:=coalesce((p_payload->>'max_active_listings')::integer,(select market_max_active_listings from public.world_settings where id=1));
 v_increment:=coalesce((p_payload->>'min_bid_increment')::bigint,(select market_min_bid_increment from public.world_settings where id=1));
 if v_fee not between 0 and 20 or v_max not between 1 and 50 or v_increment not between 1 and 100000 then
  raise exception using message='Neplatné nastavenie burzy.';
 end if;
 select to_jsonb(ws) into v_before from public.world_settings ws where id=1 for update;
 update public.world_settings set market_enabled=coalesce((p_payload->>'enabled')::boolean,market_enabled),
  market_fee_percent=v_fee,market_max_active_listings=v_max,market_min_bid_increment=v_increment,
  updated_at=now(),updated_by=p_actor_id where id=1;
 select to_jsonb(ws) into v_after from public.world_settings ws where id=1;
 insert into public.audit_log(actor_id,action,reason,before_data,after_data)
 values(p_actor_id,'set_market_settings',coalesce(p_payload->>'reason',''),v_before,v_after);
 return jsonb_build_object('ok',true,'settings',v_after);
end;
$function$
;
revoke all on function public.underworld_market_admin_action(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_market_admin_action(uuid,jsonb) to service_role;
