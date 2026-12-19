drop policy if exists "players read public progression" on public.player_state;
do $$
begin
  alter publication supabase_realtime drop table public.player_state;
exception when undefined_object then null;
end $$;
drop view if exists public.player_leaderboard;

create table public.player_leaderboard (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  username text not null,
  display_name text not null default '',
  level integer not null default 1,
  xp bigint not null default 0,
  respect bigint not null default 0,
  visibility text not null default 'public' check (visibility in ('public','private')),
  updated_at timestamptz not null default now()
);
create index player_leaderboard_rank_idx on public.player_leaderboard(respect desc,level desc,xp desc);
alter table public.player_leaderboard enable row level security;
revoke all on public.player_leaderboard from public,anon,authenticated;
grant select on public.player_leaderboard to authenticated;
create policy "read public leaderboard rows" on public.player_leaderboard for select to authenticated
using (visibility='public' or user_id=(select auth.uid()) or (select public.is_underworld_owner()));

create or replace function public.sync_player_leaderboard_profile()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  insert into public.player_leaderboard(user_id,username,display_name,level,xp,respect,visibility,updated_at)
  select new.id,new.username,new.display_name,coalesce(s.level,1),coalesce(s.xp,0),coalesce(s.respect,0),new.visibility,now()
  from (select 1) seed left join public.player_state s on s.user_id=new.id
  on conflict(user_id) do update set username=excluded.username,display_name=excluded.display_name,
    level=excluded.level,xp=excluded.xp,respect=excluded.respect,visibility=excluded.visibility,updated_at=now();
  return new;
end $$;

create or replace function public.sync_player_leaderboard_state()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  insert into public.player_leaderboard(user_id,username,display_name,level,xp,respect,visibility,updated_at)
  select p.id,p.username,p.display_name,new.level,new.xp,new.respect,p.visibility,now()
  from public.profiles p where p.id=new.user_id
  on conflict(user_id) do update set username=excluded.username,display_name=excluded.display_name,
    level=excluded.level,xp=excluded.xp,respect=excluded.respect,visibility=excluded.visibility,updated_at=now();
  return new;
end $$;

revoke all on function public.sync_player_leaderboard_profile() from public,anon,authenticated;
revoke all on function public.sync_player_leaderboard_state() from public,anon,authenticated;
drop trigger if exists sync_leaderboard_profile on public.profiles;
create trigger sync_leaderboard_profile after insert or update of username,display_name,visibility
on public.profiles for each row execute function public.sync_player_leaderboard_profile();
drop trigger if exists sync_leaderboard_state on public.player_state;
create trigger sync_leaderboard_state after insert or update of level,xp,respect
on public.player_state for each row execute function public.sync_player_leaderboard_state();

insert into public.player_leaderboard(user_id,username,display_name,level,xp,respect,visibility,updated_at)
select p.id,p.username,p.display_name,coalesce(s.level,1),coalesce(s.xp,0),coalesce(s.respect,0),p.visibility,now()
from public.profiles p left join public.player_state s on s.user_id=p.id
on conflict(user_id) do update set username=excluded.username,display_name=excluded.display_name,
  level=excluded.level,xp=excluded.xp,respect=excluded.respect,visibility=excluded.visibility,updated_at=now();

do $$
begin
  alter publication supabase_realtime add table public.player_leaderboard;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
