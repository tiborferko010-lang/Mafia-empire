begin;
insert into public.players(username,role,cash,bank,bank_actions,bank_actions_day,bank_actions_bonus,xp,level,wanted,next_crime_at,last_crime_at,jail_until)
values ('robber','player',1000,0,20,current_date,0,0,1,0,0,0,0),('victim','player',5000,0,20,current_date,0,0,1,0,0,0,0)
on conflict(username) do update set cash=excluded.cash,xp=0,level=1,wanted=0,next_crime_at=0,last_crime_at=0,jail_until=0;
set local role service_role;
do $test$
declare r jsonb; dup jsonb; fail_result jsonb;
begin
 r:=public.perform_player_robbery('dddddddd-dddd-4ddd-8ddd-dddddddddddd','robber','victim',500,true,false,1000,90000);
 if not (r->>'ok')::boolean or (r->>'stolen')::bigint<>500 then raise exception 'Robbery failed: %',r; end if;
 if (select cash from public.players where username='robber')<>1500 then raise exception 'Robber balance incorrect'; end if;
 if (select cash from public.players where username='victim')<>4500 then raise exception 'Victim balance incorrect'; end if;
 dup:=public.perform_player_robbery('dddddddd-dddd-4ddd-8ddd-dddddddddddd','robber','victim',500,true,false,1000,90000);
 if not (dup->>'ok')::boolean or not (dup->>'duplicate')::boolean then raise exception 'Retry failed: %',dup; end if;
 if (select cash from public.players where username='robber')<>1500 or (select cash from public.players where username='victim')<>4500 then raise exception 'Retry moved cash twice'; end if;
 fail_result:=public.perform_player_robbery('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','robber','victim',0,false,true,2000,90000);
 if not (fail_result->>'ok')::boolean or (select jail_until from public.players where username='robber')<>302000 then raise exception 'Failed robbery state incorrect'; end if;
end;
$test$;
reset role;
rollback;
