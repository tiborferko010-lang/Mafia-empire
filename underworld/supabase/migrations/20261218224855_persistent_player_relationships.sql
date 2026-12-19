create table if not exists public.player_relationships (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('friend','enemy')),
  status text not null check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,target_id,kind),
  constraint player_relationships_not_self check (owner_id <> target_id),
  constraint enemy_relationships_accepted check (kind <> 'enemy' or status = 'accepted')
);
create index if not exists player_relationships_target_idx on public.player_relationships(target_id,status);
create index if not exists player_relationships_owner_idx on public.player_relationships(owner_id,kind,status);
alter table public.player_relationships enable row level security;
revoke all on public.player_relationships from public,anon,authenticated;
grant select,insert,delete on public.player_relationships to authenticated;
grant update(status,updated_at) on public.player_relationships to authenticated;

create policy "players read their relationships"
on public.player_relationships for select to authenticated
using (owner_id = (select auth.uid()) or target_id = (select auth.uid()));

create policy "players send friend requests or mark enemies"
on public.player_relationships for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and target_id <> (select auth.uid())
  and exists (select 1 from public.profiles p where p.id = target_id)
  and ((kind = 'friend' and status = 'pending') or (kind = 'enemy' and status = 'accepted'))
);

create policy "recipients accept friend requests"
on public.player_relationships for update to authenticated
using (target_id = (select auth.uid()) and kind = 'friend' and status = 'pending')
with check (target_id = (select auth.uid()) and kind = 'friend' and status = 'accepted');

create policy "participants remove relationships"
on public.player_relationships for delete to authenticated
using (owner_id = (select auth.uid()) or target_id = (select auth.uid()));
