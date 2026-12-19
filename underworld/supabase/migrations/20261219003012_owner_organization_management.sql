alter table public.organizations
 add column if not exists description text not null default '' check(char_length(description)<=280),
 add column if not exists status text not null default 'active' check(status in('active','suspended')),
 add column if not exists member_limit integer not null default 25 check(member_limit between 2 and 100),
 add column if not exists suspended_reason text,
 add column if not exists updated_at timestamptz not null default now();
create index if not exists organizations_status_idx on public.organizations(status);
CREATE OR REPLACE FUNCTION public.underworld_organization_action(p_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text;
  v_org_id uuid;
  v_leader_id uuid;
  v_member public.organization_members%rowtype;
  v_invite public.organization_invites%rowtype;
  v_code uuid;
  v_target_id uuid;
  v_status text;
  v_member_limit integer;
  v_member_count integer;
begin
  if p_user_id is null or p_action not in ('create_organization','create_invite','accept_invite','leave_organization','transfer_leadership') then
    raise exception using message = 'Neplatná požiadavka rodiny.';
  end if;

  perform 1 from public.player_state where user_id = p_user_id for update;
  if not found then raise exception using message = 'Herná postava neexistuje.'; end if;

  if p_action = 'create_organization' then
    v_name := btrim(coalesce(p_payload ->> 'name',''));
    if char_length(v_name) < 3 or char_length(v_name) > 40 then
      raise exception using message = 'Názov rodiny musí mať 3 až 40 znakov.';
    end if;
    if exists (select 1 from public.organization_members where user_id = p_user_id) then
      raise exception using message = 'Už si členom rodiny.';
    end if;
    insert into public.organizations(name,leader_id) values(v_name,p_user_id) returning id into v_org_id;
    insert into public.organization_members(organization_id,user_id,role)
      values(v_org_id,p_user_id,'leader');
    return jsonb_build_object('ok',true,'organization_id',v_org_id,'name',v_name,'role','leader');

  elsif p_action = 'create_invite' then
    v_org_id := (p_payload ->> 'organization_id')::uuid;
    select leader_id,status,member_limit into v_leader_id,v_status,v_member_limit from public.organizations where id = v_org_id for update;
    if not found or v_leader_id <> p_user_id then
      raise exception using message = 'Pozvánku môže vytvoriť iba vodca rodiny.';
    end if;
    if v_status <> 'active' then raise exception using message = 'Rodina je pozastavená majiteľom.'; end if;
    select count(*) into v_member_count from public.organization_members where organization_id=v_org_id;
    if v_member_count >= v_member_limit then raise exception using message = 'Rodina dosiahla maximálny počet členov.'; end if;
    insert into public.organization_invites(organization_id,created_by)
      values(v_org_id,p_user_id) returning invite_code into v_code;
    return jsonb_build_object('ok',true,'invite_code',v_code,'expires_in_days',7);

  elsif p_action = 'accept_invite' then
    v_code := (p_payload ->> 'invite_code')::uuid;
    select * into v_invite from public.organization_invites
      where invite_code = v_code and revoked_at is null
        and expires_at > now() and uses < max_uses
      for update;
    if not found then raise exception using message = 'Pozvánka je neplatná alebo vypršala.'; end if;
    select status,member_limit into v_status,v_member_limit from public.organizations where id=v_invite.organization_id for update;
    if not found or v_status <> 'active' then raise exception using message = 'Rodina je pozastavená majiteľom.'; end if;
    select count(*) into v_member_count from public.organization_members where organization_id=v_invite.organization_id;
    if v_member_count >= v_member_limit then raise exception using message = 'Rodina dosiahla maximálny počet členov.'; end if;
    if exists (select 1 from public.organization_members where user_id = p_user_id) then
      raise exception using message = 'Najprv opusti svoju súčasnú rodinu.';
    end if;
    insert into public.organization_members(organization_id,user_id,role)
      values(v_invite.organization_id,p_user_id,'member');
    update public.organization_invites set uses = uses + 1,
      revoked_at = case when uses + 1 >= max_uses then now() else revoked_at end
      where id = v_invite.id;
    return jsonb_build_object('ok',true,'organization_id',v_invite.organization_id,'role','member');

  elsif p_action = 'leave_organization' then
    select * into v_member from public.organization_members where user_id = p_user_id for update;
    if not found then raise exception using message = 'Nie si členom žiadnej rodiny.'; end if;
    if v_member.role = 'leader' then
      raise exception using message = 'Pred odchodom musíš odovzdať vedenie rodiny.';
    end if;
    delete from public.organization_members where organization_id = v_member.organization_id and user_id = p_user_id;
    return jsonb_build_object('ok',true,'left',true);

  elsif p_action = 'transfer_leadership' then
    v_org_id := (p_payload ->> 'organization_id')::uuid;
    select leader_id into v_leader_id from public.organizations where id = v_org_id for update;
    if not found or v_leader_id <> p_user_id then
      raise exception using message = 'Vedenie môže odovzdať iba aktuálny vodca.';
    end if;
    select id into v_target_id from public.profiles where username = btrim(p_payload ->> 'target_username');
    if not found or not exists (
      select 1 from public.organization_members
      where organization_id = v_org_id and user_id = v_target_id and role = 'member'
    ) then
      raise exception using message = 'Vybraný hráč nie je členom tvojej rodiny.';
    end if;
    update public.organization_members set role = 'member'
      where organization_id = v_org_id and user_id = p_user_id;
    update public.organization_members set role = 'leader'
      where organization_id = v_org_id and user_id = v_target_id;
    update public.organizations set leader_id = v_target_id where id = v_org_id;
    return jsonb_build_object('ok',true,'new_leader_id',v_target_id);
  end if;

  raise exception using message = 'Neznáma požiadavka rodiny.';
end;
$function$
;
revoke all on function public.underworld_organization_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_organization_action(uuid,text,jsonb) to service_role;
create or replace function public.underworld_organization_admin_action(p_actor_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
 v_org_id uuid;
 v_target_id uuid;
 v_org public.organizations%rowtype;
 v_member public.organization_members%rowtype;
 v_orgs jsonb;
 v_reason text;
 v_name text;
 v_description text;
 v_member_limit integer;
 v_before jsonb;
 v_after jsonb;
begin
 if p_actor_id is null or not exists(select 1 from auth.users where id=p_actor_id and coalesce(raw_app_meta_data->>'role','')='owner') then
  raise exception using message='Na túto operáciu nemáš oprávnenie.';
 end if;
 if p_action='organization_list' then
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',o.id,'name',o.name,'leader_id',o.leader_id,'leader_name',coalesce(lp.username,'Neznámy hráč'),
   'description',o.description,'status',o.status,'member_limit',o.member_limit,'suspended_reason',o.suspended_reason,
   'member_count',(select count(*) from public.organization_members m where m.organization_id=o.id),
   'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'username',coalesce(mp.username,'Hráč'),'role',m.role,'joined_at',m.joined_at) order by m.joined_at)
     from public.organization_members m left join public.profiles mp on mp.id=m.user_id where m.organization_id=o.id),'[]'::jsonb)
  ) order by o.created_at desc),'[]'::jsonb)
  into v_orgs from public.organizations o left join public.profiles lp on lp.id=o.leader_id;
  return jsonb_build_object('ok',true,'organizations',v_orgs);
 end if;
 v_org_id:=(p_payload->>'organization_id')::uuid;
 select * into v_org from public.organizations where id=v_org_id for update;
 if not found then raise exception using message='Rodina neexistuje.';end if;
 v_reason:=btrim(coalesce(p_payload->>'reason',''));
 if char_length(v_reason)<3 or char_length(v_reason)>280 then raise exception using message='Uveď dôvod zmeny (3 až 280 znakov).';end if;
 if p_action='organization_update' then
  v_name:=btrim(coalesce(p_payload->>'name',v_org.name));
  v_description:=btrim(coalesce(p_payload->>'description',v_org.description));
  v_member_limit:=coalesce((p_payload->>'member_limit')::integer,v_org.member_limit);
  if char_length(v_name)<3 or char_length(v_name)>40 then raise exception using message='Názov rodiny musí mať 3 až 40 znakov.';end if;
  if char_length(v_description)>280 then raise exception using message='Opis môže mať najviac 280 znakov.';end if;
  if v_member_limit<2 or v_member_limit>100 then raise exception using message='Limit členov musí byť 2 až 100.';end if;
  v_before:=to_jsonb(v_org);
  update public.organizations set name=v_name,description=v_description,member_limit=v_member_limit,updated_at=now() where id=v_org_id;
  select to_jsonb(o) into v_after from public.organizations o where o.id=v_org_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org_id,'update_organization',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'organization',v_after);
 elsif p_action='organization_suspend' then
  v_before:=to_jsonb(v_org);
  update public.organizations set status='suspended',suspended_reason=v_reason,updated_at=now() where id=v_org_id;
  select to_jsonb(o) into v_after from public.organizations o where o.id=v_org_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org_id,'suspend_organization',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'organization',v_after);
 elsif p_action='organization_restore' then
  v_before:=to_jsonb(v_org);
  update public.organizations set status='active',suspended_reason=null,updated_at=now() where id=v_org_id;
  select to_jsonb(o) into v_after from public.organizations o where o.id=v_org_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org_id,'restore_organization',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'organization',v_after);
 elsif p_action='organization_remove_member' then
  v_target_id:=(p_payload->>'target_user_id')::uuid;
  select * into v_member from public.organization_members where organization_id=v_org_id and user_id=v_target_id for update;
  if not found then raise exception using message='Člen rodiny neexistuje.';end if;
  if v_target_id=v_org.leader_id or v_member.role='leader' then raise exception using message='Vodcu musíš najprv previesť na iného člena.';end if;
  delete from public.organization_members where organization_id=v_org_id and user_id=v_target_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org_id,'remove_organization_member',v_reason,to_jsonb(v_member),jsonb_build_object('removed_user_id',v_target_id));
  return jsonb_build_object('ok',true,'removed_user_id',v_target_id);
 elsif p_action='organization_transfer_leadership' then
  v_target_id:=(p_payload->>'target_user_id')::uuid;
  select * into v_member from public.organization_members where organization_id=v_org_id and user_id=v_target_id for update;
  if not found or v_member.role<>'member' then raise exception using message='Nový vodca musí byť členom rodiny.';end if;
  v_before:=jsonb_build_object('old_leader_id',v_org.leader_id,'new_leader_id',v_target_id);
  update public.organization_members set role='member' where organization_id=v_org_id and user_id=v_org.leader_id;
  update public.organization_members set role='leader' where organization_id=v_org_id and user_id=v_target_id;
  update public.organizations set leader_id=v_target_id,updated_at=now() where id=v_org_id;
  v_after:=jsonb_build_object('old_leader_id',v_org.leader_id,'new_leader_id',v_target_id);
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org_id,'transfer_organization_leadership',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'new_leader_id',v_target_id);
 end if;
 raise exception using message='Neznáma operácia správy rodiny.';
end;
$function$;
revoke all on function public.underworld_organization_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_organization_admin_action(uuid,text,jsonb) to service_role;
