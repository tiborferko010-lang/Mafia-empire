drop function if exists public.get_organization_members(uuid);

create table public.organization_member_directory (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  role text not null check (role in ('leader','member')),
  joined_at timestamptz not null,
  primary key(organization_id,user_id)
);
alter table public.organization_member_directory enable row level security;
revoke all on public.organization_member_directory from public,anon,authenticated;
grant select on public.organization_member_directory to authenticated;
create policy "family members can read their directory"
on public.organization_member_directory for select to authenticated
using (exists(
  select 1 from public.organization_members own
  where own.organization_id=organization_member_directory.organization_id
    and own.user_id=(select auth.uid())
));

create or replace function public.sync_organization_member_directory()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_username text;
begin
  if tg_op='DELETE' then
    delete from public.organization_member_directory where organization_id=old.organization_id and user_id=old.user_id;
    return old;
  end if;
  select p.username into v_username from public.profiles p where p.id=new.user_id;
  if v_username is null then raise exception using message='Profil člena rodiny sa nenašiel.'; end if;
  insert into public.organization_member_directory(organization_id,user_id,username,role,joined_at)
  values(new.organization_id,new.user_id,v_username,new.role,new.joined_at)
  on conflict(organization_id,user_id) do update set username=excluded.username,role=excluded.role,joined_at=excluded.joined_at;
  return new;
end $$;

create or replace function public.sync_organization_member_directory_username()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  update public.organization_member_directory set username=new.username where user_id=new.id;
  return new;
end $$;

revoke all on function public.sync_organization_member_directory() from public,anon,authenticated;
revoke all on function public.sync_organization_member_directory_username() from public,anon,authenticated;
drop trigger if exists sync_organization_member_directory on public.organization_members;
create trigger sync_organization_member_directory after insert or update or delete on public.organization_members
for each row execute function public.sync_organization_member_directory();
drop trigger if exists sync_organization_member_directory_username on public.profiles;
create trigger sync_organization_member_directory_username after update of username on public.profiles
for each row execute function public.sync_organization_member_directory_username();

insert into public.organization_member_directory(organization_id,user_id,username,role,joined_at)
select m.organization_id,m.user_id,p.username,m.role,m.joined_at
from public.organization_members m join public.profiles p on p.id=m.user_id
on conflict(organization_id,user_id) do update set username=excluded.username,role=excluded.role,joined_at=excluded.joined_at;

do $$
begin
  alter publication supabase_realtime add table public.organization_member_directory;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
