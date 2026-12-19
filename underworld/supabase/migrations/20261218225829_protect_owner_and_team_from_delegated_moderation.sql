create or replace function public.underworld_team_moderate(p_actor_id uuid,p_target_id uuid,p_mode text,p_duration_seconds integer,p_reason text default '')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_member public.team_members%rowtype;v_required text;v_default_allowed boolean:=false;v_allowed boolean:=false;
  v_before jsonb;v_after jsonb;v_until timestamptz;
begin
  if p_actor_id is null or p_target_id is null or p_actor_id=p_target_id or p_mode not in ('mute','ban','clear') or char_length(coalesce(p_reason,''))>300 then raise exception using message='Neplatný moderátorský príkaz.'; end if;
  if exists(select 1 from auth.users where id=p_target_id and raw_app_meta_data->>'role'='owner')
     or exists(select 1 from public.team_members where user_id=p_target_id) then raise exception using message='Členov tímu a majiteľa môže moderovať iba majiteľ.'; end if;
  select * into v_member from public.team_members where user_id=p_actor_id;
  if not found then raise exception using message='Nemáš oprávnenie spravovať hráčov.'; end if;
  v_required:=case when p_mode='mute' then 'chat:moderate' else 'players:manage' end;
  v_default_allowed:=case when v_member.role in ('deputy_owner','administrator') then true when v_member.role='moderator' then v_required='chat:moderate' else false end;
  if v_required=any(v_member.permission_denies) then v_allowed:=false;
  elsif v_required=any(v_member.permission_grants) then v_allowed:=true;
  else v_allowed:=v_default_allowed; end if;
  if not v_allowed then raise exception using message='Na túto moderátorskú operáciu nemáš oprávnenie.'; end if;
  if p_mode='mute' and (p_duration_seconds<60 or p_duration_seconds>2592000) then raise exception using message='Mute musí byť 1 minúta až 30 dní.';
  elsif p_mode='ban' and (p_duration_seconds<60 or p_duration_seconds>31536000) then raise exception using message='Ban musí byť 1 minúta až 365 dní.'; end if;
  select to_jsonb(m) into v_before from public.player_moderation m where m.user_id=p_target_id;
  if p_mode='mute' then
    v_until:=now()+make_interval(secs=>p_duration_seconds);
    insert into public.player_moderation(user_id,muted_until,reason,updated_by) values(p_target_id,v_until,coalesce(p_reason,''),p_actor_id)
    on conflict(user_id) do update set muted_until=excluded.muted_until,reason=excluded.reason,updated_by=excluded.updated_by,updated_at=now();
  elsif p_mode='ban' then
    v_until:=now()+make_interval(secs=>p_duration_seconds);
    insert into public.player_moderation(user_id,banned_until,reason,updated_by) values(p_target_id,v_until,coalesce(p_reason,''),p_actor_id)
    on conflict(user_id) do update set banned_until=excluded.banned_until,reason=excluded.reason,updated_by=excluded.updated_by,updated_at=now();
  else
    update public.player_moderation set muted_until=null,banned_until=null,reason=coalesce(p_reason,''),updated_by=p_actor_id,updated_at=now() where user_id=p_target_id;
  end if;
  select to_jsonb(m) into v_after from public.player_moderation m where m.user_id=p_target_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data) values(p_actor_id,p_target_id,'team_moderation:'||p_mode,coalesce(p_reason,''),v_before,v_after);
  return jsonb_build_object('ok',true,'moderation',v_after);
end;
$$;
revoke all on function public.underworld_team_moderate(uuid,uuid,text,integer,text) from public,anon,authenticated;
grant execute on function public.underworld_team_moderate(uuid,uuid,text,integer,text) to service_role;
