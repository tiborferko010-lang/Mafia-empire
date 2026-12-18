create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  constraint profiles_bio_length check (char_length(bio) <= 500)
);

create table if not exists public.player_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level integer not null default 1 check (level >= 1),
  xp bigint not null default 0 check (xp >= 0),
  energy integer not null default 100 check (energy between 0 and 100),
  respect bigint not null default 0 check (respect >= 0),
  district text not null default 'Centrum',
  inventory jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cash bigint not null default 0 check (cash >= 0),
  credits bigint not null default 0 check (credits >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room text not null check (room in ('global','family','trade','help')),
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_created_idx on public.chat_messages(room, created_at desc);

create table if not exists public.team_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('deputy_owner','administrator','moderator')),
  permission_grants text[] not null default '{}',
  permission_denies text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  target_id uuid references auth.users(id) on delete set null,
  action text not null,
  reason text not null default '',
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_created_idx on public.audit_log(created_at desc);

create or replace function public.is_underworld_owner()
returns boolean language sql stable set search_path = ''
as $$ select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'owner', false); $$;

create or replace function public.handle_new_underworld_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare chosen_username text;
begin
  chosen_username := coalesce(nullif(new.raw_user_meta_data ->> 'username',''), 'player_' || substr(replace(new.id::text,'-',''),1,12));
  chosen_username := regexp_replace(chosen_username, '[^A-Za-z0-9_]', '', 'g');
  if length(chosen_username) < 3 or length(chosen_username) > 24 then
    chosen_username := 'player_' || substr(replace(new.id::text,'-',''),1,12);
  end if;
  insert into public.profiles(id, username, display_name)
  values(new.id, chosen_username, coalesce(nullif(new.raw_user_meta_data ->> 'display_name',''), chosen_username))
  on conflict do nothing;
  if not exists (select 1 from public.profiles where id = new.id) then
    chosen_username := 'player_' || substr(replace(new.id::text,'-',''),1,12);
    insert into public.profiles(id, username, display_name)
    values(new.id, chosen_username, chosen_username)
    on conflict (id) do nothing;
  end if;
  insert into public.player_state(user_id) values(new.id) on conflict (user_id) do nothing;
  insert into public.player_wallets(user_id) values(new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_underworld_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_underworld_user();

alter table public.profiles enable row level security;
alter table public.player_state enable row level security;
alter table public.player_wallets enable row level security;
alter table public.chat_messages enable row level security;
alter table public.team_members enable row level security;
alter table public.audit_log enable row level security;

create policy "profiles readable by signed-in players" on public.profiles
for select to authenticated using (true);
create policy "players update own profile" on public.profiles
for update to authenticated using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);
create policy "players read own state" on public.player_state
for select to authenticated using ((select auth.uid()) = user_id);
create policy "players read own wallet" on public.player_wallets
for select to authenticated using ((select auth.uid()) = user_id);
create policy "signed-in players read chat" on public.chat_messages
for select to authenticated using (true);
create policy "players send own chat messages" on public.chat_messages
for insert to authenticated with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.username = username)
  and char_length(body) between 1 and 300
);
create policy "team members read own team record" on public.team_members
for select to authenticated using ((select auth.uid()) = user_id or (select public.is_underworld_owner()));
create policy "owner reads audit log" on public.audit_log
for select to authenticated using ((select public.is_underworld_owner()));

grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.player_state, public.player_wallets, public.team_members, public.audit_log to authenticated;
grant select, insert on public.chat_messages to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
