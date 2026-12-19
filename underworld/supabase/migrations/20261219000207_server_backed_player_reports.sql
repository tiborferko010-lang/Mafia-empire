-- Server-authoritative player reports with private reporter visibility and owner-only resolution.
create table if not exists public.player_reports (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid not null references auth.users(id) on delete cascade,
 target_id uuid references auth.users(id) on delete set null,
 category text not null check(category in('player','chat','bug','account','other')),
 description text not null check(char_length(description) between 10 and 1000),
 status text not null default 'open' check(status in('open','in_review','resolved','dismissed')),
 resolution text not null default '' check(char_length(resolution)<=1000),
 assigned_to uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),resolved_at timestamptz
);
create index if not exists player_reports_status_created_idx on public.player_reports(status,created_at desc);
create index if not exists player_reports_reporter_idx on public.player_reports(reporter_id,created_at desc);
alter table public.player_reports enable row level security;
create policy "players read own reports and owner reads all" on public.player_reports for select to authenticated
 using(reporter_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.player_reports to authenticated;
CREATE OR REPLACE FUNCTION public.underworld_report_action(p_user_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_role text;v_id uuid;v_target uuid;v_category text;v_description text;v_status text;v_resolution text;
 v_report public.player_reports%rowtype;v_items jsonb:='[]'::jsonb;v_before jsonb;v_after jsonb;
begin
 if p_user_id is null or p_action not in('create','get_mine','admin_list','admin_update') then
  raise exception using message='Neplatná požiadavka podpory.';
 end if;
 if p_action='create' then
  v_target:=nullif(p_payload->>'target_id','')::uuid;
  v_category:=p_payload->>'category';v_description:=btrim(coalesce(p_payload->>'description',''));
  if v_category not in('player','chat','bug','account','other') or char_length(v_description) not between 10 and 1000 then
   raise exception using message='Vyber kategóriu a opíš problém v rozsahu 10 až 1000 znakov.';
  end if;
  if v_target=p_user_id then raise exception using message='Nemôžeš nahlásiť sám seba.';end if;
  if v_target is not null and not exists(select 1 from public.profiles where id=v_target) then
   raise exception using message='Nahlasovaný hráč sa nenašiel.';
  end if;
  insert into public.player_reports(reporter_id,target_id,category,description)
  values(p_user_id,v_target,v_category,v_description) returning * into v_report;
  return jsonb_build_object('ok',true,'report_id',v_report.id,'status',v_report.status);
 elsif p_action='get_mine' then
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'category',r.category,'description',r.description,
   'status',r.status,'resolution',r.resolution,'created_at',r.created_at,'updated_at',r.updated_at,
   'target_name',tp.username) order by r.created_at desc),'[]'::jsonb) into v_items
  from public.player_reports r left join public.profiles tp on tp.id=r.target_id where r.reporter_id=p_user_id;
  return jsonb_build_object('reports',v_items);
 end if;
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_user_id;
 if v_role is distinct from 'owner' then raise exception using message='Nahlásenia môže spravovať iba majiteľ.';end if;
 if p_action='admin_list' then
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'reporter_id',r.reporter_id,
   'reporter_name',rp.username,'target_id',r.target_id,'target_name',tp.username,
   'category',r.category,'description',r.description,'status',r.status,'resolution',r.resolution,
   'assigned_to',r.assigned_to,'created_at',r.created_at)
   order by case r.status when 'open' then 0 when 'in_review' then 1 else 2 end,r.created_at desc),'[]'::jsonb)
  into v_items from (select * from public.player_reports order by created_at desc limit 100) r
  left join public.profiles rp on rp.id=r.reporter_id left join public.profiles tp on tp.id=r.target_id;
  return jsonb_build_object('reports',v_items);
 end if;
 v_id:=nullif(p_payload->>'report_id','')::uuid;
 v_status:=p_payload->>'status';v_resolution:=btrim(coalesce(p_payload->>'resolution',''));
 if v_id is null or v_status not in('open','in_review','resolved','dismissed') or char_length(v_resolution)>1000 then
  raise exception using message='Neplatná zmena nahlásenia.';
 end if;
 select to_jsonb(r) into v_before from public.player_reports r where id=v_id for update;
 if v_before is null then raise exception using message='Nahlásenie sa nenašlo.';end if;
 update public.player_reports set status=v_status,resolution=v_resolution,
  resolved_at=case when v_status in('resolved','dismissed') then now() else null end,updated_at=now()
 where id=v_id returning * into v_report;
 select to_jsonb(r) into v_after from public.player_reports r where id=v_id;
 insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data)
 values(p_user_id,v_report.reporter_id,'update_player_report',coalesce(p_payload->>'reason',''),v_before,v_after);
 return jsonb_build_object('ok',true,'report_id',v_id,'status',v_status);
end;
$function$
;
revoke all on function public.underworld_report_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_report_action(uuid,text,jsonb) to service_role;
