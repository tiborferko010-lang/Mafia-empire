create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  leader_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint organizations_name_length check (char_length(name) between 3 and 40)
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('leader','member')),
  joined_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index if not exists organization_members_user_idx on public.organization_members(user_id);

alter table public.chat_messages
  add column if not exists organization_id uuid references public.organizations(id) on delete cascade;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;

drop policy if exists "signed-in players read chat" on public.chat_messages;
create policy "players read public rooms or own family chat"
  on public.chat_messages for select to authenticated
  using (
    room <> 'family'
    or exists (
      select 1 from public.organization_members m
      where m.organization_id = chat_messages.organization_id
        and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "players send own chat messages" on public.chat_messages;
create policy "players send own chat messages"
  on public.chat_messages for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.username = username
    )
    and char_length(body) between 1 and 300
    and (
      (room <> 'family' and organization_id is null)
      or
      (room = 'family' and organization_id is not null and exists (
        select 1 from public.organization_members m
        where m.organization_id = chat_messages.organization_id
          and m.user_id = (select auth.uid())
      ))
    )
  );

create policy "members read their organizations"
  on public.organizations for select to authenticated
  using (exists (
    select 1 from public.organization_members m
    where m.organization_id = organizations.id and m.user_id = (select auth.uid())
  ));

create policy "members read their membership"
  on public.organization_members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_underworld_owner()));
