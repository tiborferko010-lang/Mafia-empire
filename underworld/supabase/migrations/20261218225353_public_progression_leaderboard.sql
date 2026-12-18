create policy "players read public progression"
on public.player_state for select to authenticated
using (
  exists (select 1 from public.profiles p where p.id = player_state.user_id and p.visibility = 'public')
  or player_state.user_id = (select auth.uid())
  or (select public.is_underworld_owner())
);

create or replace view public.player_leaderboard
with (security_invoker = true)
as
select p.id,p.username,p.display_name,s.level,s.xp,s.respect
from public.profiles p
join public.player_state s on s.user_id=p.id
where p.visibility='public';

revoke all on public.player_leaderboard from public,anon,authenticated;
grant select on public.player_leaderboard to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.player_state;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
