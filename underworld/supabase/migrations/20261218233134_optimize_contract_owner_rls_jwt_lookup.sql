-- Evaluate the JWT once per statement rather than once per contract row.
drop policy if exists "signed-in players and owner read contracts" on public.contract_catalog;
create policy "signed-in players and owner read contracts" on public.contract_catalog
for select to authenticated
using (enabled or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'owner');
