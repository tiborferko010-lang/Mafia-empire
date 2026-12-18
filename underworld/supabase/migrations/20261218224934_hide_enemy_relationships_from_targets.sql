drop policy if exists "players read their relationships" on public.player_relationships;
create policy "players read their relationships"
on public.player_relationships for select to authenticated
using (owner_id = (select auth.uid()) or (target_id = (select auth.uid()) and kind = 'friend'));
