drop policy if exists "players read published events" on public.world_events;
create policy "players read published events"
on public.world_events for select to authenticated
using ((status = 'published' and ends_at > now()) or (select public.is_underworld_owner()));
