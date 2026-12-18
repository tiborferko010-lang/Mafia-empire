begin;
insert into public.players(username,role,cash,bank,bank_actions,bank_actions_day,bank_actions_bonus)
values ('repair_owner','player',20000,0,20,current_date,0)
on conflict(username) do update set cash=20000;
insert into public.garage_cars(id,owner_username,model,car_name,condition,listed_price)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','repair_owner','sedan','Repair Sedan',75,null)
on conflict(id) do update set owner_username=excluded.owner_username,condition=75,listed_price=null;
set local role service_role;
do $test$
declare r jsonb; dup jsonb; bad jsonb;
begin
 r:=public.perform_garage_repair('44444444-4444-4444-8444-444444444444','repair_owner','cccccccc-cccc-4ccc-8ccc-cccccccccccc',120);
 if not (r->>'ok')::boolean or (r->>'cost')::bigint<>3000 then raise exception 'Repair failed: %',r; end if;
 if (select cash from public.players where username='repair_owner')<>17000 then raise exception 'Repair cost incorrect'; end if;
 if (select condition from public.garage_cars where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc')<>100 then raise exception 'Car condition not restored'; end if;
 dup:=public.perform_garage_repair('44444444-4444-4444-8444-444444444444','repair_owner','cccccccc-cccc-4ccc-8ccc-cccccccccccc',120);
 if not (dup->>'ok')::boolean or not (dup->>'duplicate')::boolean then raise exception 'Repair retry failed'; end if;
 if (select cash from public.players where username='repair_owner')<>17000 then raise exception 'Repair retry charged twice'; end if;
 bad:=public.perform_garage_repair('55555555-5555-4555-8555-555555555555','repair_owner','cccccccc-cccc-4ccc-8ccc-cccccccccccc',120);
 if (bad->>'ok')::boolean or bad->>'code'<>'already_repaired' then raise exception 'Already repaired state not enforced'; end if;
end;
$test$;
reset role;
rollback;
