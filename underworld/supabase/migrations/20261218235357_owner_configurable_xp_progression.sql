-- Make the level curve and level cap configurable by the trusted owner.
alter table public.world_settings
 add column if not exists xp_per_level integer not null default 500 check(xp_per_level between 100 and 100000),
 add column if not exists max_player_level integer not null default 100 check(max_player_level between 1 and 1000);
create or replace function public.underworld_level_for_xp(p_xp bigint)
returns integer language sql stable security definer set search_path=''
as $$
 select least(ws.max_player_level,greatest(1,floor(greatest(0,coalesce(p_xp,0))::numeric/ws.xp_per_level)::integer+1))
 from public.world_settings ws where ws.id=1
$$;
revoke all on function public.underworld_level_for_xp(bigint) from public,anon,authenticated;
grant execute on function public.underworld_level_for_xp(bigint) to service_role;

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
CREATE OR REPLACE FUNCTION public.underworld_contract_action(p_user_id uuid, p_action text, p_contract_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_settings public.world_settings%rowtype;
 v_contract public.contract_catalog%rowtype;
 v_state public.player_state%rowtype;
 v_wallet public.player_wallets%rowtype;
 v_period_start date;
 v_period_end date;
 v_progress integer;
 v_claim_id uuid;
 v_balance bigint;
 v_items jsonb := '[]'::jsonb;
begin
 if p_user_id is null or p_action not in ('get_board','claim_contract') then
  raise exception using message='Neplatná požiadavka kontraktov.';
 end if;
 select * into v_settings from public.world_settings where id=1;
 if not found or not v_settings.contracts_enabled then
  return jsonb_build_object('enabled',false,'contracts',v_items);
 end if;
 if p_action='get_board' then
  for v_contract in select * from public.contract_catalog c
   where c.enabled and ((c.period='daily' and v_settings.daily_contracts_enabled)
     or (c.period='weekly' and v_settings.weekly_contracts_enabled))
   order by c.period,c.sort_order,c.id
  loop
   if v_contract.period='daily' then
    v_period_start:=date_trunc('day',now() at time zone 'UTC')::date;
    v_period_end:=v_period_start+1;
   else
    v_period_start:=date_trunc('week',now() at time zone 'UTC')::date;
    v_period_end:=v_period_start+7;
   end if;
   select count(*)::integer into v_progress from public.player_missions pm
    where pm.user_id=p_user_id and pm.status='completed'
     and pm.completed_at >= (v_period_start::timestamp at time zone 'UTC')
     and pm.completed_at < (v_period_end::timestamp at time zone 'UTC');
   v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'id',v_contract.id,'period',v_contract.period,'title',v_contract.title,'description',v_contract.description,
    'target_count',v_contract.target_count,'reward_cash',v_contract.reward_cash,'reward_xp',v_contract.reward_xp,
    'reward_respect',v_contract.reward_respect,'progress',v_progress,'period_start',v_period_start,
    'claimed',exists(select 1 from public.player_contract_claims pc where pc.user_id=p_user_id
      and pc.contract_id=v_contract.id and pc.period_start=v_period_start)
   ));
  end loop;
  return jsonb_build_object('enabled',true,'contracts',v_items,'timezone','UTC');
 end if;
 select * into v_contract from public.contract_catalog where id=p_contract_id and enabled;
 if not found then raise exception using message='Tento kontrakt nie je dostupný.'; end if;
 if (v_contract.period='daily' and not v_settings.daily_contracts_enabled)
  or (v_contract.period='weekly' and not v_settings.weekly_contracts_enabled) then
  raise exception using message='Tento typ kontraktov je vypnutý.';
 end if;
 if v_contract.period='daily' then
  v_period_start:=date_trunc('day',now() at time zone 'UTC')::date;
  v_period_end:=v_period_start+1;
 else
  v_period_start:=date_trunc('week',now() at time zone 'UTC')::date;
  v_period_end:=v_period_start+7;
 end if;
 select count(*)::integer into v_progress from public.player_missions pm
  where pm.user_id=p_user_id and pm.status='completed'
   and pm.completed_at >= (v_period_start::timestamp at time zone 'UTC')
   and pm.completed_at < (v_period_end::timestamp at time zone 'UTC');
 if v_progress<v_contract.target_count then
  raise exception using message='Podmienka kontraktu ešte nie je splnená.';
 end if;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.'; end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found then raise exception using message='Peňaženka hráča neexistuje.'; end if;
 insert into public.player_contract_claims(user_id,contract_id,period_start,progress_at_claim)
 values(p_user_id,v_contract.id,v_period_start,v_progress)
 on conflict(user_id,contract_id,period_start) do nothing returning id into v_claim_id;
 if v_claim_id is null then raise exception using message='Odmena za tento kontrakt už bola vyzdvihnutá.'; end if;
 v_balance:=v_wallet.cash+v_contract.reward_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_contract.reward_xp,respect=respect+v_contract.reward_respect,
  level=public.underworld_level_for_xp(xp+v_contract.reward_xp),updated_at=now()
  where user_id=p_user_id;
 if v_contract.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_contract.reward_cash,v_balance,'Odmena za kontrakt: '||v_contract.title,v_claim_id);
 end if;
 return jsonb_build_object('ok',true,'contract_id',v_contract.id,'progress',v_progress,
  'reward_cash',v_contract.reward_cash,'reward_xp',v_contract.reward_xp,
  'reward_respect',v_contract.reward_respect,'cash',v_balance);
end;
$function$
;
revoke all on function public.underworld_contract_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_contract_action(uuid,text,text) to service_role;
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
begin
 if p_user_id is null or p_action not in ('get_events','register','claim') then
  raise exception using message='Neplatná požiadavka udalostí.';
 end if;
 if p_action='get_events' then
  for v_event in
   select e.* from public.world_events e
   where (e.status='published' and e.ends_at>now())
      or exists(select 1 from public.player_event_signups s where s.event_id=e.id and s.user_id=p_user_id and s.claimed_at is null)
   order by e.starts_at,e.created_at
  loop
   select * into v_signup from public.player_event_signups s where s.event_id=v_event.id and s.user_id=p_user_id;
   v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'id',v_event.id,'title',v_event.title,'description',v_event.description,
    'starts_at',v_event.starts_at,'ends_at',v_event.ends_at,'status',v_event.status,
    'signed_up',v_signup.id is not null,'claimed',v_signup.claimed_at is not null,
    'can_register',v_event.status='published' and now()>=v_event.starts_at and now()<v_event.ends_at and v_signup.id is null,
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
CREATE OR REPLACE FUNCTION public.underworld_game_action(p_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_settings public.world_settings%rowtype;
  v_state public.player_state%rowtype;
  v_wallet public.player_wallets%rowtype;
  v_mission public.mission_catalog%rowtype;
  v_business public.business_catalog%rowtype;
  v_player_mission public.player_missions%rowtype;
  v_player_business public.player_businesses%rowtype;
  v_regen_count integer := 0;
  v_energy integer;
  v_energy_updated_at timestamptz;
  v_new_balance bigint;
  v_intervals integer;
  v_income bigint;
  v_id uuid;
begin
  if p_user_id is null or p_action not in ('start_mission','complete_mission','buy_business','collect_income') then
    raise exception using message = 'Neplatná herná požiadavka.';
  end if;

  select * into v_settings from public.world_settings where id = 1;
  select * into v_state from public.player_state where user_id = p_user_id for update;
  if not found then raise exception using message = 'Herná postava neexistuje.'; end if;
  select * into v_wallet from public.player_wallets where user_id = p_user_id for update;
  if not found then raise exception using message = 'Peňaženka hráča neexistuje.'; end if;

  v_regen_count := greatest(0, floor(extract(epoch from (now() - v_state.energy_updated_at)) / v_settings.energy_regen_seconds)::integer);
  v_energy := least(v_settings.max_energy, v_state.energy + v_regen_count);
  v_energy_updated_at := case
    when v_energy >= v_settings.max_energy then now()
    when v_regen_count > 0 then v_state.energy_updated_at + make_interval(secs => v_regen_count * v_settings.energy_regen_seconds)
    else v_state.energy_updated_at
  end;

  if v_settings.action_cooldown_seconds > 0
     and v_state.last_action_at is not null
     and now() < v_state.last_action_at + make_interval(secs => v_settings.action_cooldown_seconds) then
    raise exception using message = 'Počkaj ešte chvíľu pred ďalšou hernou akciou.';
  end if;

  if p_action = 'start_mission' then
    select * into v_mission from public.mission_catalog
      where id = p_payload ->> 'mission_id' and enabled;
    if not found then raise exception using message = 'Táto úloha nie je dostupná.'; end if;
    if exists (select 1 from public.player_missions
      where user_id = p_user_id and mission_id = v_mission.id and status = 'active') then
      raise exception using message = 'Túto úlohu už máš rozpracovanú.'; end if;
    if v_energy < v_mission.energy_cost then
      raise exception using message = 'Nemáš dostatok energie.'; end if;
    insert into public.player_missions(user_id,mission_id) values(p_user_id,v_mission.id) returning id into v_id;
    update public.player_state set energy = v_energy - v_mission.energy_cost,
      energy_updated_at = v_energy_updated_at, last_action_at = now()
      where user_id = p_user_id;
    return jsonb_build_object('ok',true,'action',p_action,'player_mission_id',v_id,'energy',v_energy-v_mission.energy_cost);
  elsif p_action = 'complete_mission' then
    select pm.* into v_player_mission
      from public.player_missions pm
      where pm.id = (p_payload ->> 'player_mission_id')::uuid and pm.user_id = p_user_id
      for update;
    if not found or v_player_mission.status <> 'active' then
      raise exception using message = 'Rozpracovaná úloha sa nenašla.'; end if;
    select * into v_mission from public.mission_catalog where id = v_player_mission.mission_id;
    if now() < v_player_mission.started_at + make_interval(secs => v_mission.duration_seconds) then
      raise exception using message = 'Úloha ešte nie je dokončená.'; end if;
    update public.player_missions set status = 'completed', completed_at = now() where id = v_player_mission.id;
    v_new_balance := v_wallet.cash + v_mission.reward_cash;
    update public.player_wallets set cash = v_new_balance, updated_at = now() where user_id = p_user_id;
    update public.player_state set xp = xp + v_mission.reward_xp,
      respect = respect + v_mission.reward_respect,
      level = public.underworld_level_for_xp(xp + v_mission.reward_xp),
      energy = v_energy, energy_updated_at = v_energy_updated_at, last_action_at = now()
      where user_id = p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
      values(p_user_id,'cash',v_mission.reward_cash,v_new_balance,'Odmena za úlohu: ' || v_mission.title,v_player_mission.id);
    return jsonb_build_object('ok',true,'action',p_action,'cash',v_new_balance,
      'reward_xp',v_mission.reward_xp,'reward_respect',v_mission.reward_respect);
  elsif p_action = 'buy_business' then
    select * into v_business from public.business_catalog
      where id = p_payload ->> 'business_id' and enabled;
    if not found then raise exception using message = 'Tento podnik nie je dostupný.'; end if;
    if exists (select 1 from public.player_businesses where user_id = p_user_id and business_id = v_business.id) then
      raise exception using message = 'Tento podnik už vlastníš.'; end if;
    if v_wallet.cash < v_business.cost_cash then raise exception using message = 'Nemáš dostatok hotovosti.'; end if;
    insert into public.player_businesses(user_id,business_id) values(p_user_id,v_business.id) returning id into v_id;
    v_new_balance := v_wallet.cash - v_business.cost_cash;
    update public.player_wallets set cash = v_new_balance, updated_at = now() where user_id = p_user_id;
    update public.player_state set energy = v_energy, energy_updated_at = v_energy_updated_at, last_action_at = now()
      where user_id = p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
      values(p_user_id,'cash',-v_business.cost_cash,v_new_balance,'Nákup podniku: ' || v_business.title,v_id);
    return jsonb_build_object('ok',true,'action',p_action,'player_business_id',v_id,'cash',v_new_balance);
  elsif p_action = 'collect_income' then
    select pb.* into v_player_business from public.player_businesses pb
      where pb.id = (p_payload ->> 'player_business_id')::uuid and pb.user_id = p_user_id
      for update;
    if not found then raise exception using message = 'Podnik sa nenašiel.'; end if;
    select * into v_business from public.business_catalog where id = v_player_business.business_id;
    v_intervals := floor(extract(epoch from (now() - v_player_business.last_collected_at)) / v_business.income_interval_seconds)::integer;
    v_intervals := least(v_intervals,10);
    if v_intervals < 1 then raise exception using message = 'Zatiaľ nie je pripravený ďalší výnos.'; end if;
    v_income := v_business.income_cash * v_intervals;
    update public.player_businesses set last_collected_at = last_collected_at + make_interval(secs => v_intervals * v_business.income_interval_seconds)
      where id = v_player_business.id;
    v_new_balance := v_wallet.cash + v_income;
    update public.player_wallets set cash = v_new_balance, updated_at = now() where user_id = p_user_id;
    update public.player_state set energy = v_energy, energy_updated_at = v_energy_updated_at, last_action_at = now()
      where user_id = p_user_id;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
      values(p_user_id,'cash',v_income,v_new_balance,'Výnos podniku: ' || v_business.title,v_player_business.id);
    return jsonb_build_object('ok',true,'action',p_action,'income',v_income,'cash',v_new_balance);
  end if;
  raise exception using message = 'Neznáma herná akcia.';
end;
$function$
;
revoke all on function public.underworld_game_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_game_action(uuid,text,jsonb) to service_role;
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
 v_balance:=v_wallet.cash+v_track.reward_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_track.reward_xp,respect=respect+v_track.reward_respect,
  level=public.underworld_level_for_xp(xp+v_track.reward_xp),updated_at=now() where user_id=p_user_id;
 update public.player_race_runs set status='completed',current_checkpoint=p_checkpoint,finished_at=now(),
  elapsed_seconds=v_elapsed,reward_cash=v_track.reward_cash,reward_xp=v_track.reward_xp,reward_respect=v_track.reward_respect
  where id=v_run.id;
 if v_track.reward_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_track.reward_cash,v_balance,'Odmena za preteky: '||v_track.title,v_run.id);
 end if;
 return jsonb_build_object('ok',true,'completed',true,'elapsed_seconds',v_elapsed,'reward_cash',v_track.reward_cash,
  'reward_xp',v_track.reward_xp,'reward_respect',v_track.reward_respect,'cash',v_balance);
end;
$function$
;
revoke all on function public.underworld_race_action(uuid,text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.underworld_race_action(uuid,text,text,uuid,integer) to service_role;
