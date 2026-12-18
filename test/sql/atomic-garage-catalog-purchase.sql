begin;
insert into public.players(username,role,cash,bank,bank_actions,bank_actions_day,bank_actions_bonus)
values ('catalog_buyer','player',50000,0,20,current_date,0)
on conflict(username) do update set cash=50000;
set local role service_role;
do $test$
declare r jsonb; dup jsonb; bad jsonb;
begin
 r:=public.perform_garage_catalog_purchase('22222222-2222-4222-8222-222222222222','catalog_buyer','sedan','Catalog Sedan',32000,5);
 if not (r->>'ok')::boolean or (r->>'duplicate')::boolean then raise exception 'Catalog purchase failed: %',r; end if;
 if (select cash from public.players where username='catalog_buyer')<>18000 then raise exception 'Catalog buyer not charged'; end if;
 if (select count(*) from public.garage_cars where owner_username='catalog_buyer' and model='sedan')<>1 then raise exception 'Catalog car not inserted'; end if;
 dup:=public.perform_garage_catalog_purchase('22222222-2222-4222-8222-222222222222','catalog_buyer','sedan','Catalog Sedan',32000,5);
 if not (dup->>'ok')::boolean or not (dup->>'duplicate')::boolean then raise exception 'Catalog retry failed: %',dup; end if;
 if (select cash from public.players where username='catalog_buyer')<>18000 then raise exception 'Catalog retry charged twice'; end if;
 bad:=public.perform_garage_catalog_purchase('33333333-3333-4333-8333-333333333333','catalog_buyer','sport','Sport',85000,5);
 if (bad->>'ok')::boolean or bad->>'code'<>'insufficient_cash' then raise exception 'Insufficient funds not rejected'; end if;
 if (select count(*) from public.garage_cars where owner_username='catalog_buyer')<>1 then raise exception 'Failed purchase created a car'; end if;
end;
$test$;
reset role;
rollback;
