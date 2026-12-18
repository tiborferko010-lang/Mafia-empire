-- Server-backed district influence by organization and season.
alter table public.world_settings
 add column if not exists district_influence_enabled boolean not null default true,
 add column if not exists influence_points_per_mission integer not null default 1 check(influence_points_per_mission between 1 and 1000),
 add column if not exists influence_season_starts_at timestamptz not null default now(),
 add column if not exists influence_season_ends_at timestamptz not null default (now()+interval '30 days');
create table if not exists public.district_influence_scores (
 season_start timestamptz not null,
 district text not null check(district in ('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie')),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 points bigint not null default 0 check(points>=0),
 updated_at timestamptz not null default now(),
 primary key(season_start,district,organization_id)
);
create table if not exists public.district_influence_contributions (
 player_mission_id uuid primary key references public.player_missions(id) on delete cascade,
 season_start timestamptz not null,
 user_id uuid not null references auth.users(id) on delete cascade,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 district text not null check(district in ('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie')),
 points integer not null check(points between 1 and 1000),
 contributed_at timestamptz not null default now()
);
create index if not exists district_influence_scores_lookup_idx on public.district_influence_scores(season_start,district,points desc);
alter table public.district_influence_scores enable row level security;
alter table public.district_influence_contributions enable row level security;
create policy "players read district influence scores" on public.district_influence_scores for select to authenticated using(true);
create policy "players and owner read own influence contributions" on public.district_influence_contributions
 for select to authenticated using((select auth.uid())=user_id or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.district_influence_scores,public.district_influence_contributions to authenticated;
CREATE OR REPLACE FUNCTION public.award_district_influence()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_enabled boolean;v_points integer;v_season_start timestamptz;v_season_end timestamptz;
 v_district text;v_org uuid;v_recorded integer;
begin
 if new.status<>'completed' or old.status='completed' then return new;end if;
 if exists(select 1 from public.district_influence_contributions where player_mission_id=new.id) then return new;end if;
 select district_influence_enabled,influence_points_per_mission,influence_season_starts_at,influence_season_ends_at
 into v_enabled,v_points,v_season_start,v_season_end from public.world_settings where id=1;
 if not coalesce(v_enabled,false) or now()<v_season_start or now()>=v_season_end then return new;end if;
 select district into v_district from public.player_state where user_id=new.user_id;
 if v_district not in ('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie') then return new;end if;
 select organization_id into v_org from public.organization_members where user_id=new.user_id limit 1;
 if v_org is null then return new;end if;
 insert into public.district_influence_contributions(player_mission_id,season_start,user_id,organization_id,district,points)
 values(new.id,v_season_start,new.user_id,v_org,v_district,v_points)
 on conflict(player_mission_id) do nothing returning points into v_recorded;
 if v_recorded is null then return new;end if;
 insert into public.district_influence_scores(season_start,district,organization_id,points)
 values(v_season_start,v_district,v_org,v_recorded)
 on conflict(season_start,district,organization_id) do update
 set points=public.district_influence_scores.points+excluded.points,updated_at=now();
 return new;
end;
$function$
;
revoke all on function public.award_district_influence() from public,anon,authenticated;
drop trigger if exists award_district_influence_after_mission_completion on public.player_missions;
create trigger award_district_influence_after_mission_completion
after update of status on public.player_missions
for each row when(old.status is distinct from 'completed' and new.status='completed')
execute function public.award_district_influence();
CREATE OR REPLACE FUNCTION public.underworld_district_influence_action(p_user_id uuid, p_action text, p_district text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_settings public.world_settings%rowtype;v_state public.player_state%rowtype;
 v_org uuid;v_org_name text;v_scores jsonb;v_now timestamptz:=now();
begin
 if p_user_id is null or p_action not in('get_board','travel') then raise exception using message='Neplatná požiadavka vplyvu štvrtí.';end if;
 select * into v_settings from public.world_settings where id=1;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.';end if;
 select om.organization_id,o.name into v_org,v_org_name from public.organization_members om
 join public.organizations o on o.id=om.organization_id where om.user_id=p_user_id limit 1;
 if p_action='travel' then
  if not v_settings.district_influence_enabled then raise exception using message='Vplyv štvrtí je momentálne vypnutý.';end if;
  if p_district not in ('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie') then
   raise exception using message='Táto mestská štvrť nie je dostupná.';
  end if;
  if v_state.district=p_district then return jsonb_build_object('ok',true,'district',p_district,'unchanged',true);end if;
  if v_settings.action_cooldown_seconds>0 and v_state.last_action_at is not null
   and v_now<v_state.last_action_at+make_interval(secs=>v_settings.action_cooldown_seconds) then
   raise exception using message='Počkaj ešte chvíľu pred ďalšou hernou akciou.';
  end if;
  update public.player_state set district=p_district,last_action_at=v_now,updated_at=v_now where user_id=p_user_id;
  return jsonb_build_object('ok',true,'district',p_district,'organization_name',v_org_name);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('district',ranked.district,'organization_id',ranked.organization_id,
  'organization_name',ranked.organization_name,'points',ranked.points,'rank',ranked.rank)
  order by ranked.district,ranked.rank),'[]'::jsonb) into v_scores
 from (
  select s.district,s.organization_id,o.name organization_name,s.points,
   row_number() over(partition by s.district order by s.points desc,o.name) rank
  from public.district_influence_scores s join public.organizations o on o.id=s.organization_id
  where s.season_start=v_settings.influence_season_starts_at
 ) ranked;
 return jsonb_build_object('enabled',v_settings.district_influence_enabled,'current_district',v_state.district,
  'organization_id',v_org,'organization_name',v_org_name,'points_per_mission',v_settings.influence_points_per_mission,
  'season_starts_at',v_settings.influence_season_starts_at,'season_ends_at',v_settings.influence_season_ends_at,
  'scores',v_scores);
end;
$function$
;
revoke all on function public.underworld_district_influence_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_district_influence_action(uuid,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_district_influence_admin_action(p_actor_id uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_role text;v_before jsonb;v_after jsonb;v_starts timestamptz;v_ends timestamptz;v_points integer;
begin
 if p_actor_id is null then raise exception using message='Chýba identita majiteľa.';end if;
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Túto operáciu môže vykonať iba majiteľ.';end if;
 v_starts:=coalesce((p_payload->>'season_starts_at')::timestamptz,(select influence_season_starts_at from public.world_settings where id=1));
 v_ends:=coalesce((p_payload->>'season_ends_at')::timestamptz,(select influence_season_ends_at from public.world_settings where id=1));
 v_points:=coalesce((p_payload->>'points_per_mission')::integer,(select influence_points_per_mission from public.world_settings where id=1));
 if v_starts is null or v_ends<=v_starts or v_points not between 1 and 1000 then
  raise exception using message='Neplatné nastavenie sezóny alebo bodov.';
 end if;
 select to_jsonb(ws) into v_before from public.world_settings ws where id=1 for update;
 update public.world_settings set district_influence_enabled=coalesce((p_payload->>'enabled')::boolean,district_influence_enabled),
  influence_points_per_mission=v_points,influence_season_starts_at=v_starts,influence_season_ends_at=v_ends,
  updated_at=now(),updated_by=p_actor_id where id=1;
 select to_jsonb(ws) into v_after from public.world_settings ws where id=1;
 insert into public.audit_log(actor_id,action,reason,before_data,after_data)
 values(p_actor_id,'set_district_influence_settings',coalesce(p_payload->>'reason',''),v_before,v_after);
 return jsonb_build_object('ok',true,'settings',v_after);
end;
$function$
;
revoke all on function public.underworld_district_influence_admin_action(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_district_influence_admin_action(uuid,jsonb) to service_role;
