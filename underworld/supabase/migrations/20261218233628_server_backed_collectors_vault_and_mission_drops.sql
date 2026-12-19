-- Server-backed collection album with database-triggered drops on completed city jobs.
alter table public.world_settings
 add column if not exists collectibles_enabled boolean not null default true,
 add column if not exists collectible_drop_chance numeric(5,2) not null default 20 check (collectible_drop_chance between 0 and 100);
create table if not exists public.collectible_catalog (
 id text primary key check (id ~ '^[a-z0-9_]{3,48}$'),
 title text not null check (char_length(title) between 3 and 80),
 description text not null default '' check (char_length(description)<=300),
 rarity text not null check (rarity in ('common','rare','epic','legendary')),
 drop_weight numeric(8,2) not null default 1 check (drop_weight>0 and drop_weight<=10000),
 enabled boolean not null default true,sort_order integer not null default 100,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.player_collectibles (
 user_id uuid not null references auth.users(id) on delete cascade,
 collectible_id text not null references public.collectible_catalog(id),
 quantity integer not null default 1 check (quantity>0),
 first_obtained_at timestamptz not null default now(),last_obtained_at timestamptz not null default now(),
 primary key(user_id,collectible_id)
);
create table if not exists public.mission_collectible_drops (
 player_mission_id uuid primary key references public.player_missions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 collectible_id text not null references public.collectible_catalog(id),
 dropped_at timestamptz not null default now()
);
create index if not exists player_collectibles_user_idx on public.player_collectibles(user_id,last_obtained_at desc);
alter table public.collectible_catalog enable row level security;
alter table public.player_collectibles enable row level security;
alter table public.mission_collectible_drops enable row level security;
create policy "players and owner read collectible catalog" on public.collectible_catalog
 for select to authenticated using (enabled or ((select auth.jwt())->'app_metadata'->>'role')='owner');
create policy "players and owner read collectible inventories" on public.player_collectibles
 for select to authenticated using ((select auth.uid())=user_id or ((select auth.jwt())->'app_metadata'->>'role')='owner');
create policy "players and owner read mission collectible drops" on public.mission_collectible_drops
 for select to authenticated using ((select auth.uid())=user_id or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.collectible_catalog,public.player_collectibles,public.mission_collectible_drops to authenticated;
insert into public.collectible_catalog(id,title,description,rarity,drop_weight,sort_order) values
 ('lost_heaven_postcard','Pohľadnica Lost Heaven','Starý pohľad na mesto z čias jeho najväčšej slávy.','common',60,10),
 ('evening_newspaper','Večerné noviny','Zachovaný výtlačok s titulkom o živote v meste.','common',35,20),
 ('brass_family_badge','Mosadzný odznak','Nenápadný odznak zo súkromného klubu.','rare',20,30),
 ('vintage_casino_chip','Vintage žetón kasína','Zberateľský žetón zo starého kasína.','rare',12,40),
 ('silver_pocket_watch','Strieborné vreckové hodinky','Precízny kúsok s vyrytým venovaním.','epic',5,50),
 ('golden_city_medal','Zlatá mestská medaila','Mimoriadne vzácna pamiatka na staré Lost Heaven.','legendary',1,60)
on conflict(id) do nothing;
CREATE OR REPLACE FUNCTION public.award_mission_collectible()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_enabled boolean;
 v_chance numeric;
 v_total numeric;
 v_pick numeric;
 v_collectible_id text;
begin
 if new.status<>'completed' or old.status='completed' then return new;end if;
 select collectibles_enabled,collectible_drop_chance into v_enabled,v_chance from public.world_settings where id=1;
 if not coalesce(v_enabled,false) or coalesce(v_chance,0)<=0 or random()*100>=v_chance then return new;end if;
 select coalesce(sum(drop_weight),0) into v_total from public.collectible_catalog where enabled;
 if v_total<=0 then return new;end if;
 v_pick:=random()*v_total;
 select id into v_collectible_id from (
  select c.id,sum(c.drop_weight) over(order by c.sort_order,c.id) cumulative
  from public.collectible_catalog c where c.enabled
 ) weighted where weighted.cumulative>v_pick order by weighted.cumulative limit 1;
 if v_collectible_id is null then return new;end if;
 insert into public.player_collectibles(user_id,collectible_id,quantity)
 values(new.user_id,v_collectible_id,1)
 on conflict(user_id,collectible_id) do update set quantity=public.player_collectibles.quantity+1,last_obtained_at=now();
 insert into public.mission_collectible_drops(player_mission_id,user_id,collectible_id)
 values(new.id,new.user_id,v_collectible_id) on conflict(player_mission_id) do nothing;
 return new;
end;
$function$
;
revoke all on function public.award_mission_collectible() from public,anon,authenticated;
drop trigger if exists award_collectible_after_mission_completion on public.player_missions;
create trigger award_collectible_after_mission_completion
after update of status on public.player_missions
for each row when (old.status is distinct from 'completed' and new.status='completed')
execute function public.award_mission_collectible();
CREATE OR REPLACE FUNCTION public.underworld_collectible_action(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_items jsonb;v_found integer;v_total integer;v_enabled boolean;v_chance numeric;
begin
 if p_user_id is null then raise exception using message='Chýba identita hráča.';end if;
 select collectibles_enabled,collectible_drop_chance into v_enabled,v_chance from public.world_settings where id=1;
 select count(*) into v_total from public.collectible_catalog where enabled;
 select count(*) into v_found from public.player_collectibles pc join public.collectible_catalog c on c.id=pc.collectible_id
  where pc.user_id=p_user_id and c.enabled;
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'description',c.description,
  'rarity',c.rarity,'quantity',coalesce(pc.quantity,0),'discovered',pc.quantity is not null)
  order by c.sort_order,c.id),'[]'::jsonb) into v_items
 from public.collectible_catalog c left join public.player_collectibles pc
  on pc.collectible_id=c.id and pc.user_id=p_user_id where c.enabled;
 return jsonb_build_object('enabled',coalesce(v_enabled,false),'drop_chance',v_chance,
  'total_catalog',v_total,'total_found',v_found,'items',v_items);
end;
$function$
;
revoke all on function public.underworld_collectible_action(uuid) from public,anon,authenticated;
grant execute on function public.underworld_collectible_action(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_collectible_admin_action(p_actor_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_role text;v_before jsonb;v_after jsonb;v_id text;v_title text;v_description text;v_rarity text;v_weight numeric;
begin
 if p_actor_id is null then raise exception using message='Chýba identita majiteľa.';end if;
 select u.raw_app_meta_data->>'role' into v_role from auth.users u where u.id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Túto operáciu môže vykonať iba majiteľ.';end if;
 if p_action='set_collectible_settings' then
  if (p_payload ? 'collectible_drop_chance') and coalesce((p_payload->>'collectible_drop_chance')::numeric,-1) not between 0 and 100 then
   raise exception using message='Šanca na nález musí byť od 0 do 100 %.';
  end if;
  select to_jsonb(ws) into v_before from public.world_settings ws where id=1 for update;
  update public.world_settings set
   collectibles_enabled=coalesce((p_payload->>'collectibles_enabled')::boolean,collectibles_enabled),
   collectible_drop_chance=coalesce((p_payload->>'collectible_drop_chance')::numeric,collectible_drop_chance),
   updated_at=now(),updated_by=p_actor_id where id=1;
  select to_jsonb(ws) into v_after from public.world_settings ws where id=1;
  insert into public.audit_log(actor_id,action,reason,before_data,after_data)
   values(p_actor_id,p_action,coalesce(p_payload->>'reason',''),v_before,v_after);
  return jsonb_build_object('ok',true,'settings',v_after);
 elsif p_action='upsert_collectible' then
  v_id:=p_payload->>'id';v_title:=btrim(coalesce(p_payload->>'title',''));
  v_description:=btrim(coalesce(p_payload->>'description',''));v_rarity:=p_payload->>'rarity';
  v_weight:=coalesce((p_payload->>'drop_weight')::numeric,0);
  if not (coalesce(v_id,'') ~ '^[a-z0-9_]{3,48}$') or char_length(v_title) not between 3 and 80
   or char_length(v_description)>300 or v_rarity not in ('common','rare','epic','legendary')
   or v_weight not between 0.01 and 10000 then
   raise exception using message='Zberateľský predmet má neplatné údaje.';
  end if;
  select to_jsonb(c) into v_before from public.collectible_catalog c where id=v_id for update;
  insert into public.collectible_catalog(id,title,description,rarity,drop_weight,enabled,sort_order)
   values(v_id,v_title,v_description,v_rarity,v_weight,coalesce((p_payload->>'enabled')::boolean,true),coalesce((p_payload->>'sort_order')::integer,100))
   on conflict(id) do update set title=excluded.title,description=excluded.description,rarity=excluded.rarity,
    drop_weight=excluded.drop_weight,enabled=excluded.enabled,sort_order=excluded.sort_order,updated_at=now();
  select to_jsonb(c) into v_after from public.collectible_catalog c where id=v_id;
  insert into public.audit_log(actor_id,action,reason,before_data,after_data)
   values(p_actor_id,p_action,coalesce(p_payload->>'reason',''),v_before,v_after);
  return jsonb_build_object('ok',true,'collectible',v_after);
 end if;
 raise exception using message='Neznáma správa zberateľského trezora.';
end;
$function$
;
revoke all on function public.underworld_collectible_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_collectible_admin_action(uuid,text,jsonb) to service_role;
