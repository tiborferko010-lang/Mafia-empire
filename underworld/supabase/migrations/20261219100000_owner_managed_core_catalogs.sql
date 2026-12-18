-- Owner-managed catalogs for core Underworld systems. All writes are server-only.
do $$
declare t text;
begin
 foreach t in array array['mission_catalog','business_catalog','vehicle_catalog','property_catalog','item_catalog'] loop
  execute format('drop policy if exists %I on public.%I','owner reads disabled '||replace(t,'_catalog','s') ,t);
  execute format('create policy %I on public.%I for select to authenticated using (enabled or (((select auth.jwt())->''app_metadata''->>''role'')=''owner''))','owner reads disabled '||replace(t,'_catalog','s'),t);
 end loop;
end $$;

create or replace function public.underworld_catalog_admin_action(p_actor_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_role text; v_id text; v_title text; v_desc text; v_enabled boolean; v_reason text;
 v_before jsonb; v_after jsonb; v_n1 bigint; v_n2 bigint; v_n3 integer; v_n4 integer; v_class text; v_district text;
begin
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Katalógy môže meniť iba majiteľ.'; end if;
 if jsonb_typeof(p_payload)<>'object' or p_action not in('upsert_mission','upsert_business','upsert_vehicle','upsert_property','upsert_item') then
  raise exception using message='Neplatná požiadavka katalógu.';
 end if;
 v_id:=btrim(coalesce(p_payload->>'id','')); v_title:=btrim(coalesce(p_payload->>'title',''));
 v_desc:=btrim(coalesce(p_payload->>'description','')); v_enabled:=coalesce((p_payload->>'enabled')::boolean,true);
 v_reason:=left(btrim(coalesce(p_payload->>'reason','')),300);
 if v_id !~ '^[a-z0-9_]{3,48}$' or char_length(v_title) not between 3 and 90 or char_length(v_desc)>300 then
  raise exception using message='ID, názov alebo popis nemá platný formát.';
 end if;
 if p_action='upsert_mission' then
  v_n1:=coalesce((p_payload->>'energy_cost')::bigint,0); v_n2:=coalesce((p_payload->>'reward_cash')::bigint,0);
  v_n3:=coalesce((p_payload->>'duration_seconds')::integer,15); v_n4:=coalesce((p_payload->>'reward_xp')::integer,0);
  if v_n1 not between 0 and 100 or v_n2 not between 0 and 1000000 or v_n3 not between 0 and 86400 or v_n4 not between 0 and 100000
   or coalesce((p_payload->>'reward_respect')::integer,0) not between 0 and 100000 then raise exception using message='Parametre misie prekračujú limity.'; end if;
  select to_jsonb(x) into v_before from public.mission_catalog x where id=v_id;
  insert into public.mission_catalog(id,title,description,energy_cost,duration_seconds,reward_cash,reward_xp,reward_respect,enabled)
  values(v_id,v_title,v_desc,v_n1,v_n3,v_n2,v_n4,coalesce((p_payload->>'reward_respect')::integer,0),v_enabled)
  on conflict(id) do update set title=excluded.title,description=excluded.description,energy_cost=excluded.energy_cost,duration_seconds=excluded.duration_seconds,reward_cash=excluded.reward_cash,reward_xp=excluded.reward_xp,reward_respect=excluded.reward_respect,enabled=excluded.enabled;
  select to_jsonb(x) into v_after from public.mission_catalog x where id=v_id;
 elsif p_action='upsert_business' then
  v_n1:=coalesce((p_payload->>'cost_cash')::bigint,0);v_n2:=coalesce((p_payload->>'income_cash')::bigint,0);v_n3:=coalesce((p_payload->>'income_interval_seconds')::integer,3600);
  if v_n1 not between 0 and 10000000 or v_n2 not between 0 and 1000000 or v_n3 not between 60 and 604800 then raise exception using message='Parametre podniku prekračujú limity.';end if;
  select to_jsonb(x) into v_before from public.business_catalog x where id=v_id;
  insert into public.business_catalog(id,title,description,cost_cash,income_cash,income_interval_seconds,enabled) values(v_id,v_title,v_desc,v_n1,v_n2,v_n3,v_enabled)
  on conflict(id) do update set title=excluded.title,description=excluded.description,cost_cash=excluded.cost_cash,income_cash=excluded.income_cash,income_interval_seconds=excluded.income_interval_seconds,enabled=excluded.enabled;
  select to_jsonb(x) into v_after from public.business_catalog x where id=v_id;
 elsif p_action='upsert_vehicle' then
  v_n1:=coalesce((p_payload->>'cost_cash')::bigint,0);v_n3:=coalesce((p_payload->>'top_speed')::integer,100);v_class:=btrim(coalesce(p_payload->>'vehicle_class','Mestské'));
  if v_n1 not between 0 and 10000000 or v_n3 not between 1 and 500 or char_length(v_class) not between 2 and 32 then raise exception using message='Parametre vozidla prekračujú limity.';end if;
  select to_jsonb(x) into v_before from public.vehicle_catalog x where id=v_id;
  insert into public.vehicle_catalog(id,title,description,cost_cash,top_speed,vehicle_class,enabled) values(v_id,v_title,v_desc,v_n1,v_n3,v_class,v_enabled)
  on conflict(id) do update set title=excluded.title,description=excluded.description,cost_cash=excluded.cost_cash,top_speed=excluded.top_speed,vehicle_class=excluded.vehicle_class,enabled=excluded.enabled;
  select to_jsonb(x) into v_after from public.vehicle_catalog x where id=v_id;
 elsif p_action='upsert_property' then
  v_district:=btrim(coalesce(p_payload->>'district',''));v_n1:=coalesce((p_payload->>'cost_cash')::bigint,0);v_n2:=coalesce((p_payload->>'rent_cash')::bigint,0);v_n3:=coalesce((p_payload->>'rent_interval_seconds')::integer,3600);
  if v_district not in('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie') or v_n1 not between 0 and 10000000 or v_n2 not between 0 and 1000000 or v_n3 not between 60 and 604800 then raise exception using message='Parametre nehnuteľnosti prekračujú limity.';end if;
  select to_jsonb(x) into v_before from public.property_catalog x where id=v_id;
  insert into public.property_catalog(id,title,district,description,cost_cash,rent_cash,rent_interval_seconds,enabled) values(v_id,v_title,v_district,v_desc,v_n1,v_n2,v_n3,v_enabled)
  on conflict(id) do update set title=excluded.title,district=excluded.district,description=excluded.description,cost_cash=excluded.cost_cash,rent_cash=excluded.rent_cash,rent_interval_seconds=excluded.rent_interval_seconds,enabled=excluded.enabled;
  select to_jsonb(x) into v_after from public.property_catalog x where id=v_id;
 else
  v_n1:=coalesce((p_payload->>'cost_cash')::bigint,0);v_n3:=coalesce((p_payload->>'energy_restore')::integer,0);
  if v_n1 not between 0 and 1000000 or v_n3 not between 0 and 500 then raise exception using message='Parametre predmetu prekračujú limity.';end if;
  select to_jsonb(x) into v_before from public.item_catalog x where id=v_id;
  insert into public.item_catalog(id,title,description,cost_cash,energy_restore,enabled) values(v_id,v_title,v_desc,v_n1,v_n3,v_enabled)
  on conflict(id) do update set title=excluded.title,description=excluded.description,cost_cash=excluded.cost_cash,energy_restore=excluded.energy_restore,enabled=excluded.enabled;
  select to_jsonb(x) into v_after from public.item_catalog x where id=v_id;
 end if;
 insert into public.audit_log(actor_id,action,reason,before_data,after_data) values(p_actor_id,p_action,v_reason,v_before,v_after);
 return jsonb_build_object('ok',true,'item',v_after);
end $$;
revoke all on function public.underworld_catalog_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_catalog_admin_action(uuid,text,jsonb) to service_role;
