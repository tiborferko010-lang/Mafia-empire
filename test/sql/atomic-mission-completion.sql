begin;
insert into public.players(username,role,cash,bank,bank_actions,bank_actions_day,bank_actions_bonus,xp,level,wanted,next_mission_at,last_mission_at,jail_until,respect)
values ('mission_player','player',1000,0,20,current_date,0,0,1,0,0,0,0,0)
on conflict(username) do update set cash=1000,xp=0,level=1,wanted=0,next_mission_at=0,last_mission_at=0,jail_until=0,respect=0;
set local role service_role;
do $test$
declare r jsonb; dup jsonb; conflict_result jsonb; blocked jsonb;
begin
 r:=public.perform_mission_completion('ffffffff-ffff-4fff-8fff-ffffffffffff','mission_player','courier',1000,1800000,1,250,12,true,false,0,2,5);
 if not (r->>'ok')::boolean or (r->>'duplicate')::boolean then raise exception 'Mission failed: %',r; end if;
 if (select cash from public.players where username='mission_player')<>1250 then raise exception 'Mission reward not applied'; end if;
 dup:=public.perform_mission_completion('ffffffff-ffff-4fff-8fff-ffffffffffff','mission_player','courier',1000,1800000,1,250,12,true,false,0,2,5);
 if not (dup->>'ok')::boolean or not (dup->>'duplicate')::boolean then raise exception 'Retry failed: %',dup; end if;
 if (select cash from public.players where username='mission_player')<>1250 then raise exception 'Duplicate mission paid twice'; end if;
 conflict_result:=public.perform_mission_completion('ffffffff-ffff-4fff-8fff-ffffffffffff','mission_player','other',1000,1800000,1,250,12,true,false,0,2,5);
 if (conflict_result->>'ok')::boolean or conflict_result->>'code'<>'request_id_conflict' then raise exception 'Request conflict not rejected'; end if;
 blocked:=public.perform_mission_completion('11111111-1111-4111-8111-111111111111','mission_player','courier',2000,1800000,1,250,12,true,false,0,2,5);
 if (blocked->>'ok')::boolean or blocked->>'code'<>'cooldown' then raise exception 'Mission cooldown race not blocked: %',blocked; end if;
end;
$test$;
reset role;
rollback;
