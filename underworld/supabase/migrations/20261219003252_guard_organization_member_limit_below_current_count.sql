CREATE OR REPLACE FUNCTION public.underworld_organization_admin_action(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if v_member_limit < (select count(*) from public.organization_members where organization_id=v_org_id) then raise exception using message='Limit nemôže byť nižší ako aktuálny počet členov.';end if;
  v_before:=to_jsonb(v_org);
  update public.organizations set name=v_name,description=v_description,member_limit=v_member_limit,updated_at=now() where id=v_org_id;
  select to_jsonb(o) into v_after from public.organizations o where o.id=v_org_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org.leader_id,'update_organization',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'organization',v_after);
 elsif p_action='organization_suspend' then
  v_before:=to_jsonb(v_org);
  update public.organizations set status='suspended',suspended_reason=v_reason,updated_at=now() where id=v_org_id;
  select to_jsonb(o) into v_after from public.organizations o where o.id=v_org_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org.leader_id,'suspend_organization',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'organization',v_after);
 elsif p_action='organization_restore' then
  v_before:=to_jsonb(v_org);
  update public.organizations set status='active',suspended_reason=null,updated_at=now() where id=v_org_id;
  select to_jsonb(o) into v_after from public.organizations o where o.id=v_org_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_org.leader_id,'restore_organization',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'organization',v_after);
 elsif p_action='organization_remove_member' then
  v_target_id:=(p_payload->>'target_user_id')::uuid;
  select * into v_member from public.organization_members where organization_id=v_org_id and user_id=v_target_id for update;
  if not found then raise exception using message='Člen rodiny neexistuje.';end if;
  if v_target_id=v_org.leader_id or v_member.role='leader' then raise exception using message='Vodcu musíš najprv previesť na iného člena.';end if;
  delete from public.organization_members where organization_id=v_org_id and user_id=v_target_id;
  insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
   values(p_actor_id,v_target_id,'remove_organization_member',v_reason,to_jsonb(v_member),jsonb_build_object('removed_user_id',v_target_id));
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
   values(p_actor_id,v_target_id,'transfer_organization_leadership',v_reason,v_before,v_after);
  return jsonb_build_object('ok',true,'new_leader_id',v_target_id);
 end if;
 raise exception using message='Neznáma operácia správy rodiny.';
end;
$function$
;
revoke all on function public.underworld_organization_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_organization_admin_action(uuid,text,jsonb) to service_role;
