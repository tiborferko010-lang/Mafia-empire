CREATE OR REPLACE FUNCTION public.underworld_race_action(p_user_id uuid, p_action text, p_track_id text DEFAULT NULL::text, p_run_id uuid DEFAULT NULL::uuid, p_checkpoint integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_settings public.world_settings%rowtype;v_track public.race_track_catalog%rowtype;
 v_run public.player_race_runs%rowtype;v_wallet public.player_wallets%rowtype;v_state public.player_state%rowtype;
 v_elapsed integer;v_segment integer;v_balance bigint;v_best jsonb;v_tracks jsonb:='[]'::jsonb;
 v_driving_level integer:=0;v_cash_reward bigint;v_xp_reward bigint;v_skill_bonus_percent numeric:=0;
begin
 if p_user_id is null or p_action not in('get_tracks','start','checkpoint','cancel') then
  raise exception using message='Neplatná požiadavka pretekov.';
 end if;
 select * into v_settings from public.world_settings where id=1;
 if not found then raise exception using message='Nastavenia pretekov sa nenašli.';end if;
 if not v_settings.races_enabled and p_action='start' then
  return jsonb_build_object('enabled',false,'tracks',v_tracks);
 end if;
 if p_action='get_tracks' then
  for v_track in select * from public.race_track_catalog t
   where t.enabled or exists(select 1 from public.player_race_runs r where r.user_id=p_user_id and r.track_id=t.id and r.status='active')
   order by t.sort_order,t.id loop
   select * into v_run from public.player_race_runs where user_id=p_user_id and track_id=v_track.id and status='active' order by started_at desc limit 1;
   select coalesce(jsonb_agg(jsonb_build_object('username',q.username,'elapsed_seconds',q.elapsed_seconds)
    order by q.elapsed_seconds),'[]'::jsonb) into v_best
   from (select coalesce(p.username,'Hráč') username,r.elapsed_seconds from public.player_race_runs r
     left join public.profiles p on p.id=r.user_id where r.track_id=v_track.id and r.status='completed'
      and r.elapsed_seconds is not null order by r.elapsed_seconds limit 5) q;
   v_tracks:=v_tracks||jsonb_build_array(jsonb_build_object(
    'id',v_track.id,'title',v_track.title,'district',v_track.district,'description',v_track.description,
    'checkpoint_count',v_track.checkpoint_count,'min_checkpoint_seconds',v_track.min_checkpoint_seconds,
    'max_run_seconds',v_track.max_run_seconds,'reward_cash',v_track.reward_cash,'reward_xp',v_track.reward_xp,
    'reward_respect',v_track.reward_respect,'best_times',v_best,
    'active_run',case when v_run.id is null then null else jsonb_build_object('id',v_run.id,'current_checkpoint',v_run.current_checkpoint,'started_at',v_run.started_at,'last_checkpoint_at',v_run.last_checkpoint_at) end
   ));
  end loop;
  return jsonb_build_object('enabled',v_settings.races_enabled,'tracks',v_tracks,'server_timing',true);
 end if;
 if p_action='start' then
  select * into v_track from public.race_track_catalog where id=p_track_id and enabled;
  if not found then raise exception using message='Táto trať nie je dostupná.';end if;
  select * into v_run from public.player_race_runs where user_id=p_user_id and status='active' for update;
  if found then
   if now()>v_run.started_at+make_interval(secs=>(select max_run_seconds from public.race_track_catalog where id=v_run.track_id)) then
    update public.player_race_runs set status='expired' where id=v_run.id;
   else raise exception using message='Najprv dokonči alebo zruš rozbehnuté preteky.';end if;
  end if;
  insert into public.player_race_runs(user_id,track_id) values(p_user_id,v_track.id) returning * into v_run;
  return jsonb_build_object('ok',true,'run_id',v_run.id,'track_id',v_track.id,'checkpoint_count',v_track.checkpoint_count,
   'min_checkpoint_seconds',v_track.min_checkpoint_seconds);
 end if;
 select * into v_run from public.player_race_runs where id=p_run_id and user_id=p_user_id for update;
 if not found or v_run.status<>'active' then raise exception using message='Aktívne preteky sa nenašli.';end if;
 select * into v_track from public.race_track_catalog where id=v_run.track_id;
 if p_action='cancel' then
  update public.player_race_runs set status='cancelled' where id=v_run.id;
  return jsonb_build_object('ok',true,'cancelled',true);
 end if;
 if now()>v_run.started_at+make_interval(secs=>v_track.max_run_seconds) then
  update public.player_race_runs set status='expired' where id=v_run.id;
  return jsonb_build_object('ok',false,'expired',true,'message','Časový limit trate vypršal.');
 end if;
 if p_checkpoint is null or p_checkpoint<>v_run.current_checkpoint+1 then
  raise exception using message='Checkpoint musíš prejsť v správnom poradí.';
 end if;
 if p_checkpoint>v_track.checkpoint_count then raise exception using message='Trať už nemá ďalší checkpoint.';end if;
 v_segment:=floor(extract(epoch from (now()-v_run.last_checkpoint_at)))::integer;
 if v_segment<v_track.min_checkpoint_seconds then
  raise exception using message='Checkpoint je prejdený príliš rýchlo. Dodrž minimálny čas trate.';
 end if;
 if p_checkpoint<v_track.checkpoint_count then
  update public.player_race_runs set current_checkpoint=p_checkpoint,last_checkpoint_at=now() where id=v_run.id;
  return jsonb_build_object('ok',true,'checkpoint',p_checkpoint,'checkpoint_count',v_track.checkpoint_count,
   'remaining',v_track.checkpoint_count-p_checkpoint);
 end if;
 v_elapsed:=greatest(1,floor(extract(epoch from (now()-v_run.started_at)))::integer);
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.';end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found then raise exception using message='Peňaženka hráča neexistuje.';end if;
 select coalesce(max(level),0) into v_driving_level from public.player_skills where user_id=p_user_id and skill_id='driving';
 v_skill_bonus_percent:=case when v_settings.skill_bonuses_enabled then least(v_settings.driving_reward_bonus_percent_per_level*v_driving_level,v_settings.driving_reward_bonus_max_percent) else 0 end;
 v_cash_reward:=floor(v_track.reward_cash::numeric*(100+v_skill_bonus_percent)/100)::bigint;
 v_xp_reward:=floor(v_track.reward_xp::numeric*(100+v_skill_bonus_percent)/100)::bigint;
 v_balance:=v_wallet.cash+v_cash_reward;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_xp_reward,respect=respect+v_track.reward_respect,
  level=public.underworld_level_for_xp(xp+v_xp_reward),updated_at=now() where user_id=p_user_id;
 update public.player_race_runs set status='completed',current_checkpoint=p_checkpoint,finished_at=now(),
  elapsed_seconds=v_elapsed,reward_cash=v_cash_reward,reward_xp=v_xp_reward,reward_respect=v_track.reward_respect
  where id=v_run.id;
 if v_track.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_cash_reward,v_balance,'Odmena za preteky: '||v_track.title,v_run.id);
 end if;
 insert into public.audit_log(actor_id,target_id,action,reason,after_data)
 values(p_user_id,p_user_id,'complete_race','Hráč dokončil trať: '||v_track.title,
  jsonb_build_object('track_id',v_track.id,'elapsed_seconds',v_elapsed,'driving_skill_level',v_driving_level,
   'skill_bonus_percent',v_skill_bonus_percent,'reward_cash',v_cash_reward,'reward_xp',v_xp_reward,
   'reward_respect',v_track.reward_respect));
 return jsonb_build_object('ok',true,'completed',true,'elapsed_seconds',v_elapsed,'reward_cash',v_cash_reward,
  'reward_xp',v_xp_reward,'reward_respect',v_track.reward_respect,'cash',v_balance,
  'driving_skill_level',v_driving_level,'skill_bonus_percent',v_skill_bonus_percent);
end;
$function$
;
revoke all on function public.underworld_race_action(uuid,text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.underworld_race_action(uuid,text,text,uuid,integer) to service_role;
