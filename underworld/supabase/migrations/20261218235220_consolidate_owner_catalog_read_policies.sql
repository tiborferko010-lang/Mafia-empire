-- Consolidate owner visibility into each existing catalog policy.
drop policy if exists "owner reads disabled missions" on public.mission_catalog;
drop policy if exists "signed-in players read mission catalog" on public.mission_catalog;
create policy "signed-in players read mission catalog" on public.mission_catalog
 for select to authenticated using (enabled or (((select auth.jwt())->'app_metadata'->>'role')='owner'));

drop policy if exists "owner reads disabled businesss" on public.business_catalog;
drop policy if exists "signed-in players read business catalog" on public.business_catalog;
create policy "signed-in players read business catalog" on public.business_catalog
 for select to authenticated using (enabled or (((select auth.jwt())->'app_metadata'->>'role')='owner'));

drop policy if exists "owner reads disabled vehicles" on public.vehicle_catalog;
drop policy if exists "players read enabled vehicle catalog" on public.vehicle_catalog;
create policy "players read enabled vehicle catalog" on public.vehicle_catalog
 for select to authenticated using (enabled or (((select auth.jwt())->'app_metadata'->>'role')='owner'));

drop policy if exists "owner reads disabled propertys" on public.property_catalog;
drop policy if exists "players read enabled property catalog" on public.property_catalog;
create policy "players read enabled property catalog" on public.property_catalog
 for select to authenticated using (enabled or (((select auth.jwt())->'app_metadata'->>'role')='owner'));

drop policy if exists "owner reads disabled items" on public.item_catalog;
drop policy if exists "players read enabled items" on public.item_catalog;
create policy "players read enabled items" on public.item_catalog
 for select to authenticated using (enabled or (((select auth.jwt())->'app_metadata'->>'role')='owner'));
