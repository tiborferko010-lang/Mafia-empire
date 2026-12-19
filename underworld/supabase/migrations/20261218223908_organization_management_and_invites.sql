create table if not exists public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  invite_code uuid not null unique default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses integer not null default 1 check (max_uses between 1 and 20),
  uses integer not null default 0 check (uses between 0 and max_uses),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists organization_invites_org_idx on public.organization_invites(organization_id, created_at desc);
alter table public.organization_invites enable row level security;

create or replace function public.underworld_organization_action(p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_org_id uuid;
  v_leader_id uuid;
  v_member public.organization_members%rowtype;
  v_invite public.organization_invites%rowtype;
  v_code uuid;
  v_target_id uuid;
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
    insert into public.organization_members(organization_id,user_id,role) values(v_org_id,p_user_id,'leader');
    return jsonb_build_object('ok',true,'organization_id',v_org_id,'name',v_name,'role','leader');
  elsif p_action = 'create_invite' then
    v_org_id := (p_payload ->> 'organization_id')::uuid;
    select leader_id into v_leader_id from public.organizations where id = v_org_id for update;
    if not found or v_leader_id <> p_user_id then raise exception using message = 'Pozvánku môže vytvoriť iba vodca rodiny.'; end if;
    insert into public.organization_invites(organization_id,created_by) values(v_org_id,p_user_id) returning invite_code into v_code;
    return jsonb_build_object('ok',true,'invite_code',v_code,'expires_in_days',7);
  elsif p_action = 'accept_invite' then
    v_code := (p_payload ->> 'invite_code')::uuid;
    select * into v_invite from public.organization_invites
      where invite_code = v_code and revoked_at is null and expires_at > now() and uses < max_uses for update;
    if not found then raise exception using message = 'Pozvánka je neplatná alebo vypršala.'; end if;
    if exists (select 1 from public.organization_members where user_id = p_user_id) then
      raise exception using message = 'Najprv opusti svoju súčasnú rodinu.';
    end if;
    insert into public.organization_members(organization_id,user_id,role) values(v_invite.organization_id,p_user_id,'member');
    update public.organization_invites set uses = uses + 1,
      revoked_at = case when uses + 1 >= max_uses then now() else revoked_at end where id = v_invite.id;
    return jsonb_build_object('ok',true,'organization_id',v_invite.organization_id,'role','member');
  elsif p_action = 'leave_organization' then
    select * into v_member from public.organization_members where user_id = p_user_id for update;
    if not found then raise exception using message = 'Nie si členom žiadnej rodiny.'; end if;
    if v_member.role = 'leader' then raise exception using message = 'Pred odchodom musíš odovzdať vedenie rodiny.'; end if;
    delete from public.organization_members where organization_id = v_member.organization_id and user_id = p_user_id;
    return jsonb_build_object('ok',true,'left',true);
  elsif p_action = 'transfer_leadership' then
    v_org_id := (p_payload ->> 'organization_id')::uuid;
    select leader_id into v_leader_id from public.organizations where id = v_org_id for update;
    if not found or v_leader_id <> p_user_id then raise exception using message = 'Vedenie môže odovzdať iba aktuálny vodca.'; end if;
    select id into v_target_id from public.profiles where username = btrim(p_payload ->> 'target_username');
    if not found or not exists (select 1 from public.organization_members where organization_id = v_org_id and user_id = v_target_id and role = 'member') then
      raise exception using message = 'Vybraný hráč nie je členom tvojej rodiny.';
    end if;
    update public.organization_members set role = 'member' where organization_id = v_org_id and user_id = p_user_id;
    update public.organization_members set role = 'leader' where organization_id = v_org_id and user_id = v_target_id;
    update public.organizations set leader_id = v_target_id where id = v_org_id;
    return jsonb_build_object('ok',true,'new_leader_id',v_target_id);
  end if;
  raise exception using message = 'Neznáma požiadavka rodiny.';
end;
$$;
revoke all on function public.underworld_organization_action(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.underworld_organization_action(uuid,text,jsonb) to service_role;
