begin;
insert into public.players(username,role,cash,bank,bank_actions,bank_actions_day,bank_actions_bonus)
values ('market_buyer','player',50000,0,20,current_date,0),('market_seller','player',1000,0,20,current_date,0)
on conflict(username) do update set cash=excluded.cash,role=excluded.role;
insert into public.garage_cars(id,owner_username,model,car_name,condition,listed_price)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','market_seller','sedan','Test Sedan',85,12000)
on conflict(id) do update set owner_username=excluded.owner_username,listed_price=excluded.listed_price,condition=excluded.condition;
set local role service_role;
do $test$
declare r jsonb; dup jsonb; bad jsonb;
begin
 r:=public.perform_garage_market_purchase('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','market_buyer',5);
 if not (r->>'ok')::boolean or (r->>'duplicate')::boolean then raise exception 'Purchase failed: %',r; end if;
 if (select cash from public.players where username='market_buyer')<>38000 then raise exception 'Buyer balance incorrect'; end if;
 if (select cash from public.players where username='market_seller')<>13000 then raise exception 'Seller balance incorrect'; end if;
 if (select owner_username from public.garage_cars where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')<>'market_buyer' then raise exception 'Car owner incorrect'; end if;
 dup:=public.perform_garage_market_purchase('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','market_buyer',5);
 if not (dup->>'ok')::boolean or not (dup->>'duplicate')::boolean then raise exception 'Retry failed: %',dup; end if;
 if (select cash from public.players where username='market_buyer')<>38000 then raise exception 'Retry charged buyer twice'; end if;
 bad:=public.perform_garage_market_purchase('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','market_seller',5);
 if (bad->>'ok')::boolean or bad->>'code'<>'request_id_conflict' then raise exception 'Request conflict not rejected: %',bad; end if;
end;
$test$;
reset role;
rollback;
