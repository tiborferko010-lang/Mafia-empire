-- Keep one efficient SELECT policy for players and the trusted owner.
drop policy if exists "owner can read all contract definitions" on public.contract_catalog;
drop policy if exists "signed-in players read active contracts" on public.contract_catalog;
create policy "signed-in players and owner read contracts" on public.contract_catalog
for select to authenticated
using (enabled or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');
