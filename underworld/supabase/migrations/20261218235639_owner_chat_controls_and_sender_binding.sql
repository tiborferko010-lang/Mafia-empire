-- Add owner-configurable chat safety controls and bind every message to the authenticated sender.
alter table public.world_settings
 add column if not exists chat_enabled boolean not null default true,
 add column if not exists chat_slow_mode_seconds integer not null default 0 check(chat_slow_mode_seconds between 0 and 60),
 add column if not exists chat_max_message_length integer not null default 300 check(chat_max_message_length between 1 and 300);
CREATE OR REPLACE FUNCTION public.enforce_chat_message_policy()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_username text;v_enabled boolean;v_slow integer;v_max integer;
begin
 if auth.uid() is null then raise exception using message='Chat vyžaduje prihlásenie.';end if;
 select username into v_username from public.profiles where id=auth.uid();
 if v_username is null then raise exception using message='Profil odosielateľa sa nenašiel.';end if;
 select chat_enabled,chat_slow_mode_seconds,chat_max_message_length into v_enabled,v_slow,v_max
 from public.world_settings where id=1;
 if not coalesce(v_enabled,false) then raise exception using message='Chat je momentálne vypnutý majiteľom.';end if;
 if new.room not in('global','family','trade','help') then raise exception using message='Neznáma chatová miestnosť.';end if;
 new.body:=btrim(coalesce(new.body,''));
 if char_length(new.body)<1 or char_length(new.body)>v_max then
  raise exception using message='Správa musí mať 1 až '||v_max||' znakov.';
 end if;
 if v_slow>0 and exists(select 1 from public.chat_messages m where m.user_id=auth.uid()
  and m.created_at>now()-make_interval(secs=>v_slow)) then
  raise exception using message='Pred ďalšou správou chvíľu počkaj.';
 end if;
 new.user_id:=auth.uid();new.username:=v_username;new.created_at:=now();
 return new;
end;
$function$
;
revoke all on function public.enforce_chat_message_policy() from public,anon,authenticated;
drop trigger if exists enforce_chat_message_policy on public.chat_messages;
create trigger enforce_chat_message_policy before insert on public.chat_messages
for each row execute function public.enforce_chat_message_policy();
drop policy if exists "players send own chat messages" on public.chat_messages;
create policy "players send own chat messages" on public.chat_messages for insert to authenticated
with check (
 (select auth.uid())=user_id
 and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.username=chat_messages.username)
 and char_length(body)>=1
 and char_length(body)<=(select chat_max_message_length from public.world_settings where id=1)
 and (select chat_enabled from public.world_settings where id=1)
 and ((room<>'family' and organization_id is null) or (room='family' and organization_id is not null
  and exists(select 1 from public.organization_members m where m.organization_id=chat_messages.organization_id and m.user_id=(select auth.uid()))))
 and not exists(select 1 from public.player_moderation pm where pm.user_id=(select auth.uid())
  and (pm.muted_until>now() or pm.banned_until>now()))
);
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
