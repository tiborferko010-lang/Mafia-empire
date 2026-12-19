-- City travel is a core world feature and must not be disabled with the optional district influence contest.
create or replace function public.underworld_district_influence_action(p_user_id uuid,p_action text,p_district text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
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
  if p_district not in('Centrum','Prístav','Malá Itália','Priemyselná zóna','Kasíno','Predmestie') then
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
end $$;
revoke all on function public.underworld_district_influence_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_district_influence_action(uuid,text,text) to service_role;
