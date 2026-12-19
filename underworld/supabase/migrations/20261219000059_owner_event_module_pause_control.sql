-- Owner can pause new event registrations without blocking existing claims.
alter table public.world_settings add column if not exists events_enabled boolean not null default true;
CREATE OR REPLACE FUNCTION public.underworld_owner_action(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor_role text;
  v_target_id uuid;
  v_before jsonb;
  v_after jsonb;
  v_reason text := coalesce(p_payload ->> 'reason','');
  v_role text;
  v_grants text[];
  v_denies text[];
  v_currency text;
  v_amount bigint;
  v_balance bigint;
  v_duration integer;
  v_mute_until timestamptz;
  v_ban_until timestamptz;
  v_title text;
  v_body text;
  v_event_id uuid;
  v_status text;
  v_starts timestamptz;
  v_ends timestamptz;
  v_event_cash numeric := 0;
  v_event_xp numeric := 0;
  v_event_respect numeric := 0;
  v_result jsonb;
begin
  if p_actor_id is null then raise exception using message = 'Chýba identita správcu.'; end if;
  select u.raw_app_meta_data ->> 'role' into v_actor_role from auth.users u where u.id = p_actor_id;
  if v_actor_role is distinct from 'owner' then raise exception using message = 'Túto operáciu môže vykonať iba majiteľ.'; end if;

  if p_action = 'assign_team_role' then
    v_target_id := (p_payload ->> 'target_id')::uuid;
    v_role := p_payload ->> 'role';
    if v_target_id is null or v_role is null or v_target_id = p_actor_id
       or v_role not in ('deputy_owner','administrator','moderator') then
      raise exception using message = 'Neplatné pridelenie tímovej roly.';
    end if;
    select to_jsonb(tm) into v_before from public.team_members tm where tm.user_id = v_target_id;
    insert into public.team_members(user_id,role) values(v_target_id,v_role)
    on conflict (user_id) do update set role = excluded.role, updated_at = now();
    select to_jsonb(tm) into v_after from public.team_members tm where tm.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
      values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'member',v_after);

  elsif p_action = 'set_member_permissions' then
    v_target_id := (p_payload ->> 'target_id')::uuid;
    if v_target_id is null or v_target_id = p_actor_id then
      raise exception using message = 'Oprávnenia majiteľa sa nemenia cez tímový panel.';
    end if;
    if jsonb_typeof(coalesce(p_payload -> 'grants','[]'::jsonb)) <> 'array'
       or jsonb_typeof(coalesce(p_payload -> 'denies','[]'::jsonb)) <> 'array' then
      raise exception using message = 'Oprávnenia musia byť zoznamy.';
    end if;
    v_grants := array(select jsonb_array_elements_text(coalesce(p_payload -> 'grants','[]'::jsonb)));
    v_denies := array(select jsonb_array_elements_text(coalesce(p_payload -> 'denies','[]'::jsonb)));
    if exists (select 1 from unnest(v_grants || v_denies) p
      where p not in ('owner_panel:view','team:view','players:manage','chat:moderate','reports:manage','events:manage','economy:manage','content:manage','announcements:manage')) then
      raise exception using message = 'Niektoré oprávnenie nemožno delegovať.';
    end if;
    if not exists (select 1 from public.team_members where user_id = v_target_id) then
      raise exception using message = 'Člen tímu sa nenašiel.';
    end if;
    select to_jsonb(tm) into v_before from public.team_members tm where tm.user_id = v_target_id;
    update public.team_members set permission_grants = v_grants, permission_denies = v_denies, updated_at = now()
      where user_id = v_target_id;
    select to_jsonb(tm) into v_after from public.team_members tm where tm.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
      values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'member',v_after);

  elsif p_action = 'set_world_settings' then
    select to_jsonb(ws) into v_before from public.world_settings ws where id = 1;
    update public.world_settings set
      action_cooldown_seconds = greatest(0,least(60,coalesce((p_payload ->> 'action_cooldown_seconds')::integer,action_cooldown_seconds))),
      energy_regen_seconds = greatest(30,least(86400,coalesce((p_payload ->> 'energy_regen_seconds')::integer,energy_regen_seconds))),
      max_energy = greatest(1,least(500,coalesce((p_payload ->> 'max_energy')::integer,max_energy))),
      xp_per_level = greatest(100,least(100000,coalesce((p_payload ->> 'xp_per_level')::integer,xp_per_level))),
      max_player_level = greatest(1,least(1000,coalesce((p_payload ->> 'max_player_level')::integer,max_player_level))),
      chat_enabled = coalesce((p_payload ->> 'chat_enabled')::boolean,chat_enabled),
      chat_slow_mode_seconds = greatest(0,least(60,coalesce((p_payload ->> 'chat_slow_mode_seconds')::integer,chat_slow_mode_seconds))),
      chat_max_message_length = greatest(1,least(300,coalesce((p_payload ->> 'chat_max_message_length')::integer,chat_max_message_length))),
      events_enabled = coalesce((p_payload ->> 'events_enabled')::boolean,events_enabled),
      updated_at = now(), updated_by = p_actor_id where id = 1;
    select to_jsonb(ws) into v_after from public.world_settings ws where id = 1;
    insert into public.audit_log(actor_id,action,reason,before_data,after_data)
      values(p_actor_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'settings',v_after);

  elsif p_action = 'grant_wallet' then
    v_target_id := (p_payload ->> 'target_id')::uuid;
    v_currency := p_payload ->> 'currency';
    v_amount := (p_payload ->> 'amount')::bigint;
    if v_target_id is null or v_currency is null or v_currency not in ('cash','credits')
       or v_amount is null or v_amount < 1 or v_amount > 1000000 or v_target_id = p_actor_id then
      raise exception using message = 'Neplatný darček alebo suma.';
    end if;
    select to_jsonb(w) into v_before from public.player_wallets w where w.user_id = v_target_id for update;
    if v_before is null then raise exception using message = 'Peňaženka hráča sa nenašla.'; end if;
    if v_currency = 'cash' then
      update public.player_wallets set cash = cash + v_amount, updated_at = now() where user_id = v_target_id returning cash into v_balance;
    else
      update public.player_wallets set credits = credits + v_amount, updated_at = now() where user_id = v_target_id returning credits into v_balance;
    end if;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason)
      values(v_target_id,v_currency,v_amount,v_balance,coalesce(nullif(v_reason,''),'Darček od majiteľa'));
    select to_jsonb(w) into v_after from public.player_wallets w where w.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
      values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'wallet',v_after);

  elsif p_action = 'set_moderation' then
    v_target_id := (p_payload ->> 'target_id')::uuid;
    v_status := p_payload ->> 'mode';
    v_duration := coalesce((p_payload ->> 'duration_seconds')::integer,0);
    if v_target_id is null or v_status is null or v_target_id = p_actor_id
       or v_status not in ('mute','ban','clear') or char_length(v_reason) > 300 then
      raise exception using message = 'Neplatný moderátorský príkaz.';
    end if;
    select to_jsonb(m) into v_before from public.player_moderation m where m.user_id = v_target_id;
    if v_status = 'mute' then
      if v_duration < 60 or v_duration > 2592000 then raise exception using message = 'Mute musí byť 1 minúta až 30 dní.'; end if;
      v_mute_until := now() + make_interval(secs => v_duration);
      insert into public.player_moderation(user_id,muted_until,reason,updated_by)
        values(v_target_id,v_mute_until,v_reason,p_actor_id)
      on conflict (user_id) do update set muted_until = excluded.muted_until, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now();
    elsif v_status = 'ban' then
      if v_duration < 60 or v_duration > 31536000 then raise exception using message = 'Ban musí byť 1 minúta až 365 dní.'; end if;
      v_ban_until := now() + make_interval(secs => v_duration);
      insert into public.player_moderation(user_id,banned_until,reason,updated_by)
        values(v_target_id,v_ban_until,v_reason,p_actor_id)
      on conflict (user_id) do update set banned_until = excluded.banned_until, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now();
    else
      update public.player_moderation set muted_until = null,banned_until = null,reason = v_reason,updated_by = p_actor_id,updated_at = now()
        where user_id = v_target_id;
    end if;
    select to_jsonb(m) into v_after from public.player_moderation m where m.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
      values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'moderation',v_after);

  elsif p_action = 'update_player_profile' then
    v_target_id := (p_payload ->> 'target_id')::uuid;
    if v_target_id is null then raise exception using message = 'Vyber hráča, ktorého profil chceš upraviť.'; end if;
    if (p_payload ? 'display_name' and char_length(btrim(coalesce(p_payload ->> 'display_name',''))) not between 2 and 40)
       or (p_payload ? 'bio' and char_length(coalesce(p_payload ->> 'bio','')) > 500)
       or (p_payload ? 'city' and char_length(coalesce(p_payload ->> 'city','')) > 80)
       or (p_payload ? 'occupation' and char_length(coalesce(p_payload ->> 'occupation','')) > 80)
       or (p_payload ? 'motto' and char_length(coalesce(p_payload ->> 'motto','')) > 120)
       or (p_payload ? 'visibility' and p_payload ->> 'visibility' not in ('public','private')) then
      raise exception using message = 'Profil obsahuje neplatné údaje alebo príliš dlhý text.';
    end if;
    select to_jsonb(pr) into v_before from public.profiles pr where pr.id = v_target_id for update;
    if v_before is null then raise exception using message = 'Profil hráča sa nenašiel.'; end if;
    update public.profiles set
      display_name = coalesce(nullif(btrim(p_payload ->> 'display_name'),''),display_name),
      bio = coalesce(p_payload ->> 'bio',bio),
      city = coalesce(p_payload ->> 'city',city),
      occupation = coalesce(p_payload ->> 'occupation',occupation),
      motto = coalesce(p_payload ->> 'motto',motto),
      visibility = coalesce(p_payload ->> 'visibility',visibility),
      updated_at = now()
    where id = v_target_id;
    select to_jsonb(pr) into v_after from public.profiles pr where pr.id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
      values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'profile',v_after);

  elsif p_action = 'publish_announcement' then
    v_title := btrim(coalesce(p_payload ->> 'title',''));
    v_body := btrim(coalesce(p_payload ->> 'body',''));
    if char_length(v_title) < 3 or char_length(v_title) > 100 or char_length(v_body) < 1 or char_length(v_body) > 2000 then
      raise exception using message = 'Oznámenie má neplatnú dĺžku.';
    end if;
    insert into public.announcements(title,body,pinned,created_by,published_at,expires_at)
      values(v_title,v_body,coalesce((p_payload ->> 'pinned')::boolean,false),p_actor_id,now(),
        case when nullif(p_payload ->> 'expires_in_hours','') is null then null
          else now() + make_interval(hours => greatest(1,least(720,(p_payload ->> 'expires_in_hours')::integer))) end)
      returning to_jsonb(announcements.*) into v_after;
    insert into public.audit_log(actor_id,action,reason,after_data) values(p_actor_id,p_action,v_reason,v_after);
    return jsonb_build_object('ok',true,'announcement',v_after);

  elsif p_action = 'create_event' then
    v_title := btrim(coalesce(p_payload ->> 'title',''));
    v_body := coalesce(p_payload ->> 'description','');
    v_starts := coalesce((p_payload ->> 'starts_at')::timestamptz,now());
    v_ends := (p_payload ->> 'ends_at')::timestamptz;
    if char_length(v_title) < 3 or char_length(v_title) > 100 or char_length(v_body) > 2000 or v_ends is null or v_ends <= v_starts then
      raise exception using message = 'Udalosť má neplatné údaje alebo čas.';
    end if;
    if jsonb_typeof(coalesce(p_payload -> 'reward','{}'::jsonb)) <> 'object'
       or exists(select 1 from (values (p_payload -> 'reward' -> 'cash'),(p_payload -> 'reward' -> 'xp'),(p_payload -> 'reward' -> 'respect')) r(value)
         where value is not null and jsonb_typeof(value) <> 'number') then
      raise exception using message = 'Odmeny udalosti musia byť číselné hodnoty.';
    end if;
    v_event_cash := coalesce((p_payload -> 'reward' ->> 'cash')::numeric,0);
    v_event_xp := coalesce((p_payload -> 'reward' ->> 'xp')::numeric,0);
    v_event_respect := coalesce((p_payload -> 'reward' ->> 'respect')::numeric,0);
    if v_event_cash not between 0 and 1000000 or v_event_xp not between 0 and 100000
       or v_event_respect not between 0 and 100000
       or trunc(v_event_cash) <> v_event_cash or trunc(v_event_xp) <> v_event_xp
       or trunc(v_event_respect) <> v_event_respect then
      raise exception using message = 'Odmeny udalosti prekračujú povolené limity.';
    end if;
    insert into public.world_events(title,description,starts_at,ends_at,reward,created_by)
      values(v_title,v_body,v_starts,v_ends,jsonb_build_object('cash',v_event_cash::bigint,'xp',v_event_xp::integer,'respect',v_event_respect::integer),p_actor_id)
      returning id into v_event_id;
    select to_jsonb(e) into v_after from public.world_events e where e.id = v_event_id;
    insert into public.audit_log(actor_id,action,reason,after_data) values(p_actor_id,p_action,v_reason,v_after);
    return jsonb_build_object('ok',true,'event',v_after);

  elsif p_action = 'update_event_status' then
    v_event_id := (p_payload ->> 'event_id')::uuid;
    v_status := p_payload ->> 'status';
    if v_event_id is null or v_status is null or v_status not in ('draft','published','ended') then
      raise exception using message = 'Neplatný stav udalosti.';
    end if;
    select to_jsonb(e) into v_before from public.world_events e where e.id = v_event_id;
    if v_before is null then raise exception using message = 'Udalosť sa nenašla.'; end if;
    update public.world_events set status = v_status,updated_at = now() where id = v_event_id;
    select to_jsonb(e) into v_after from public.world_events e where e.id = v_event_id;
    insert into public.audit_log(actor_id,action,reason,before_data,after_data)
      values(p_actor_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'event',v_after);
  end if;
  raise exception using message = 'Neznáma operácia majiteľa.';
end;
$function$
;
revoke all on function public.underworld_owner_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_owner_action(uuid,text,jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_event_action(p_user_id uuid, p_action text, p_event_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_event public.world_events%rowtype;
 v_signup public.player_event_signups%rowtype;
 v_state public.player_state%rowtype;
 v_wallet public.player_wallets%rowtype;
 v_items jsonb:='[]'::jsonb;
 v_cash bigint:=0;
 v_xp integer:=0;
 v_respect integer:=0;
 v_balance bigint;
 v_signup_id uuid;
 v_events_enabled boolean:=true;
begin
 if p_user_id is null or p_action not in ('get_events','register','claim') then
  raise exception using message='Neplatná požiadavka udalostí.';
 end if;
 select events_enabled into v_events_enabled from public.world_settings where id=1;
 v_events_enabled:=coalesce(v_events_enabled,false);
 if p_action='get_events' then
  for v_event in
   select e.* from public.world_events e
   where (v_events_enabled and e.status='published' and e.ends_at>now())
      or exists(select 1 from public.player_event_signups s where s.event_id=e.id and s.user_id=p_user_id and s.claimed_at is null)
   order by e.starts_at,e.created_at
  loop
   select * into v_signup from public.player_event_signups s where s.event_id=v_event.id and s.user_id=p_user_id;
   v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'id',v_event.id,'title',v_event.title,'description',v_event.description,
    'starts_at',v_event.starts_at,'ends_at',v_event.ends_at,'status',v_event.status,
    'signed_up',v_signup.id is not null,'claimed',v_signup.claimed_at is not null,
    'can_register',v_events_enabled and v_event.status='published' and now()>=v_event.starts_at and now()<v_event.ends_at and v_signup.id is null,
    'can_claim',v_signup.id is not null and v_signup.claimed_at is null and (v_event.status='ended' or now()>=v_event.ends_at),
    'reward_cash',coalesce(nullif(v_event.reward->>'cash','')::bigint,0),
    'reward_xp',coalesce(nullif(v_event.reward->>'xp','')::integer,0),
    'reward_respect',coalesce(nullif(v_event.reward->>'respect','')::integer,0)
   ));
  end loop;
  return jsonb_build_object('events',v_items,'timezone','UTC');
 end if;

 select * into v_event from public.world_events where id=p_event_id for update;
 if not found then raise exception using message='Udalosť sa nenašla.';end if;
 if p_action='register' then
  if not v_events_enabled then raise exception using message='Udalosti sú momentálne vypnuté majiteľom.';end if;
  if v_event.status<>'published' or now()<v_event.starts_at or now()>=v_event.ends_at then
   raise exception using message='Registrácia je dostupná iba počas prebiehajúcej udalosti.';
  end if;
  insert into public.player_event_signups(event_id,user_id) values(p_event_id,p_user_id)
   on conflict(event_id,user_id) do nothing returning id into v_signup_id;
  if v_signup_id is null then raise exception using message='Na túto udalosť si už registrovaný.';end if;
  return jsonb_build_object('ok',true,'event_id',p_event_id,'registered',true);
 end if;

 select * into v_signup from public.player_event_signups where event_id=p_event_id and user_id=p_user_id for update;
 if not found then raise exception using message='Na túto udalosť nie si registrovaný.';end if;
 if v_signup.claimed_at is not null then raise exception using message='Odmena za túto udalosť už bola vyzdvihnutá.';end if;
 if v_event.status<>'ended' and now()<v_event.ends_at then raise exception using message='Odmenu možno vyzdvihnúť až po skončení udalosti.';end if;
 if (v_event.reward ? 'cash' and jsonb_typeof(v_event.reward->'cash')<>'number')
  or (v_event.reward ? 'xp' and jsonb_typeof(v_event.reward->'xp')<>'number')
  or (v_event.reward ? 'respect' and jsonb_typeof(v_event.reward->'respect')<>'number') then
  raise exception using message='Odmeny udalosti majú neplatný formát.';
 end if;
 v_cash:=coalesce((v_event.reward->>'cash')::bigint,0);
 v_xp:=coalesce((v_event.reward->>'xp')::integer,0);
 v_respect:=coalesce((v_event.reward->>'respect')::integer,0);
 if v_cash not between 0 and 1000000 or v_xp not between 0 and 100000 or v_respect not between 0 and 100000 then
  raise exception using message='Odmeny udalosti prekračujú povolené limity.';
 end if;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.';end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found then raise exception using message='Peňaženka hráča neexistuje.';end if;
 v_balance:=v_wallet.cash+v_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_xp,respect=respect+v_respect,
  level=public.underworld_level_for_xp(xp+v_xp),updated_at=now()
  where user_id=p_user_id;
 update public.player_event_signups set claimed_at=now(),reward_cash=v_cash,reward_xp=v_xp,reward_respect=v_respect
  where id=v_signup.id;
 if v_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_cash,v_balance,'Odmena za udalosť: '||v_event.title,v_signup.id);
 end if;
 return jsonb_build_object('ok',true,'event_id',p_event_id,'reward_cash',v_cash,'reward_xp',v_xp,'reward_respect',v_respect,'cash',v_balance);
end;
$function$
;
revoke all on function public.underworld_event_action(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.underworld_event_action(uuid,text,uuid) to service_role;
