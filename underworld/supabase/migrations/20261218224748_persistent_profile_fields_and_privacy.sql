alter table public.profiles
  add column if not exists city text not null default '',
  add column if not exists occupation text not null default '',
  add column if not exists motto text not null default '',
  add column if not exists visibility text not null default 'public';

do $$
begin
  if not exists (select 1 from pg_constraint where conname='profiles_city_length') then
    alter table public.profiles add constraint profiles_city_length check (char_length(city) <= 60);
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_occupation_length') then
    alter table public.profiles add constraint profiles_occupation_length check (char_length(occupation) <= 60);
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_motto_length') then
    alter table public.profiles add constraint profiles_motto_length check (char_length(motto) <= 120);
  end if;
  if not exists (select 1 from pg_constraint where conname='profiles_visibility_check') then
    alter table public.profiles add constraint profiles_visibility_check check (visibility in ('public','private'));
  end if;
end $$;

drop policy if exists "profiles readable by signed-in players" on public.profiles;
create policy "profiles visible by privacy setting"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or visibility = 'public' or (select public.is_underworld_owner()));

revoke update on public.profiles from authenticated;
grant update(username,display_name,bio,avatar_url,city,occupation,motto,visibility) on public.profiles to authenticated;
