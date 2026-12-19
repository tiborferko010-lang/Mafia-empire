-- Include live unlock state alongside server-computed achievement progress.
CREATE OR REPLACE FUNCTION public.underworld_achievement_action(p_user_id uuid, p_action text, p_achievement_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_a public.achievement_catalog%rowtype;v_progress integer;v_claim public.player_achievements%rowtype;
 v_wallet public.player_wallets%rowtype;v_state public.player_state%rowtype;v_cash bigint;
 v_items jsonb:='[]'::jsonb;v_new_xp bigint;
begin
 if p_user_id is null or p_action not in('get_board','claim') then raise exception using message='Neplatná požiadavka úspechov.';end if;
 if p_action='get_board' then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'description',a.description,'metric',a.metric,
   'threshold',a.threshold,'progress',coalesce(pa.progress,0),'unlocked',coalesce(pa.progress,0)>=a.threshold,
   'claimed_at',pa.claimed_at,'reward_cash',a.reward_cash,'reward_xp',a.reward_xp,'reward_respect',a.reward_respect)
   order by a.sort_order,a.id),'[]'::jsonb) into v_items
  from public.achievement_catalog a left join public.player_achievements pa on pa.achievement_id=a.id and pa.user_id=p_user_id
  where a.enabled;
  -- Progress is calculated from authoritative game records, not client values.
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'description',a.description,'metric',a.metric,
   'threshold',a.threshold,'progress',case a.metric
    when 'missions_completed' then (select count(*) from public.player_missions m where m.user_id=p_user_id and m.status='completed')
    when 'businesses_owned' then (select count(*) from public.player_businesses b where b.user_id=p_user_id)
    when 'collectibles_found' then (select coalesce(sum(c.quantity),0) from public.player_collectibles c where c.user_id=p_user_id)
    when 'races_completed' then (select count(*) from public.player_race_runs r where r.user_id=p_user_id and r.status='completed')
    when 'events_claimed' then (select count(*) from public.player_event_signups e where e.user_id=p_user_id and e.claimed_at is not null)
    when 'skills_total_level' then (select coalesce(sum(s.level),0) from public.player_skills s where s.user_id=p_user_id)
    when 'player_level' then (select coalesce(ps.level,1) from public.player_state ps where ps.user_id=p_user_id)
    else 0 end,
   'unlocked',(case a.metric
    when 'missions_completed' then (select count(*)::integer from public.player_missions m where m.user_id=p_user_id and m.status='completed')
    when 'businesses_owned' then (select count(*)::integer from public.player_businesses b where b.user_id=p_user_id)
    when 'collectibles_found' then (select coalesce(sum(c.quantity),0)::integer from public.player_collectibles c where c.user_id=p_user_id)
    when 'races_completed' then (select count(*)::integer from public.player_race_runs r where r.user_id=p_user_id and r.status='completed')
    when 'events_claimed' then (select count(*)::integer from public.player_event_signups e where e.user_id=p_user_id and e.claimed_at is not null)
    when 'skills_total_level' then (select coalesce(sum(s.level),0)::integer from public.player_skills s where s.user_id=p_user_id)
    when 'player_level' then (select coalesce(ps.level,1) from public.player_state ps where ps.user_id=p_user_id)
    else 0 end)>=a.threshold,'claimed_at',pa.claimed_at,'reward_cash',a.reward_cash,'reward_xp',a.reward_xp,'reward_respect',a.reward_respect)
   order by a.sort_order,a.id),'[]'::jsonb) into v_items
  from public.achievement_catalog a left join public.player_achievements pa on pa.achievement_id=a.id and pa.user_id=p_user_id
  where a.enabled;
  return jsonb_build_object('achievements',v_items);
 end if;
 select * into v_a from public.achievement_catalog where id=p_achievement_id and enabled for update;
 if not found then raise exception using message='Tento úspech nie je dostupný.';end if;
 insert into public.player_achievements(user_id,achievement_id,progress)
 values(p_user_id,v_a.id,0) on conflict(user_id,achievement_id) do nothing;
 select * into v_claim from public.player_achievements where user_id=p_user_id and achievement_id=v_a.id for update;
 if v_claim.claimed_at is not null then raise exception using message='Odmena za tento úspech už bola vyzdvihnutá.';end if;
 v_progress:=case v_a.metric
  when 'missions_completed' then (select count(*) from public.player_missions m where m.user_id=p_user_id and m.status='completed')
  when 'businesses_owned' then (select count(*) from public.player_businesses b where b.user_id=p_user_id)
  when 'collectibles_found' then (select coalesce(sum(c.quantity),0) from public.player_collectibles c where c.user_id=p_user_id)
  when 'races_completed' then (select count(*) from public.player_race_runs r where r.user_id=p_user_id and r.status='completed')
  when 'events_claimed' then (select count(*) from public.player_event_signups e where e.user_id=p_user_id and e.claimed_at is not null)
  when 'skills_total_level' then (select coalesce(sum(s.level),0) from public.player_skills s where s.user_id=p_user_id)
  when 'player_level' then (select coalesce(ps.level,1) from public.player_state ps where ps.user_id=p_user_id)
  else 0 end;
 if v_progress<v_a.threshold then raise exception using message='Podmienky úspechu ešte nie sú splnené.';end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Stav hráča sa nenašiel.';end if;
 v_cash:=v_wallet.cash+v_a.reward_cash;
 update public.player_wallets set cash=v_cash,updated_at=now() where user_id=p_user_id;
 if v_a.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason)
  values(p_user_id,'cash',v_a.reward_cash,v_cash,'Úspech: '||v_a.title);
 end if;
 v_new_xp:=v_state.xp+v_a.reward_xp;
 update public.player_state set xp=v_new_xp,level=public.underworld_level_for_xp(v_new_xp),
  respect=respect+v_a.reward_respect,updated_at=now() where user_id=p_user_id;
 update public.player_achievements set progress=v_progress,unlocked_at=coalesce(unlocked_at,now()),claimed_at=now()
 where user_id=p_user_id and achievement_id=v_a.id;
 insert into public.audit_log(actor_id,target_id,action,reason,after_data)
 values(p_user_id,p_user_id,'claim_achievement','Hráč vyzdvihol úspech: '||v_a.title,
  jsonb_build_object('achievement_id',v_a.id,'progress',v_progress,'reward_cash',v_a.reward_cash,
   'reward_xp',v_a.reward_xp,'reward_respect',v_a.reward_respect));
 return jsonb_build_object('ok',true,'achievement_id',v_a.id,'reward_cash',v_a.reward_cash,'reward_xp',v_a.reward_xp,
  'reward_respect',v_a.reward_respect,'progress',v_progress);
end;
$function$
;
revoke all on function public.underworld_achievement_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_achievement_action(uuid,text,text) to service_role;
