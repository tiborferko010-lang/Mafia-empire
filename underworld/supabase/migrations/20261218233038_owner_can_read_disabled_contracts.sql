-- Allow the trusted owner role to inspect disabled definitions in the owner editor.
-- Player-facing contract reads remain restricted to enabled entries.
create policy "owner can read all contract definitions" on public.contract_catalog
for select to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');
