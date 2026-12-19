-- Server-authoritative skill training with owner-managed costs, cooldowns and caps.
create table if not exists public.skill_catalog (
 id text primary key check(id ~ '^[a-z0-9_]{3,48}$'),
 title text not null check(char_length(title) between 2 and 80),
 description text not null default '' check(char_length(description)<=300),
 cost_cash bigint not null default 0 check(cost_cash between 0 and 1000000),
 xp_per_training integer not null default 25 check(xp_per_training between 1 and 100000),
 training_cooldown_seconds integer not null default 3600 check(training_cooldown_seconds between 0 and 86400),
 max_level integer not null default 20 check(max_level between 1 and 100),
 enabled boolean not null default true,sort_order integer not null default 100,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.player_skills (
 user_id uuid not null references auth.users(id) on delete cascade,
 skill_id text not null references public.skill_catalog(id),
 level integer not null default 1 check(level between 1 and 100),
 xp bigint not null default 0 check(xp>=0),
 last_trained_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 primary key(user_id,skill_id)
);
create index if not exists player_skills_user_idx on public.player_skills(user_id);
alter table public.skill_catalog enable row level security;
alter table public.player_skills enable row level security;
create policy "players read enabled skills and owner reads all" on public.skill_catalog for select to authenticated
 using(enabled or ((select auth.jwt())->'app_metadata'->>'role')='owner');
create policy "players read own skills and owner reads all" on public.player_skills for select to authenticated
 using(user_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='owner');
grant select on public.skill_catalog,public.player_skills to authenticated;
insert into public.skill_catalog(id,title,description,cost_cash,xp_per_training,training_cooldown_seconds,max_level,sort_order) values
 ('driving','Jazda','Lepšia orientácia a kontrola vozidiel.',100,25,1800,20,10),
 ('charisma','Charizma','Vyjednávanie a spoločenské kontakty.',100,25,1800,20,20),
 ('endurance','Výdrž','Odolnosť pri dlhších mestských aktivitách.',80,20,1800,20,30),
 ('mechanics','Mechanika','Technické znalosti a práca s vozidlami.',120,30,2400,20,40),
 ('negotiation','Vyjednávanie','Výhodnejšie obchodné a organizačné dohody.',150,30,2400,20,50)
on conflict(id) do nothing;
CREATE OR REPLACE FUNCTION public.underworld_skill_action(p_user_id uuid, p_action text, p_skill_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_skill public.skill_catalog%rowtype;v_player public.player_skills%rowtype;
 v_wallet public.player_wallets%rowtype;v_items jsonb:='[]'::jsonb;
 v_new_xp bigint;v_new_level integer;v_balance bigint;
begin
 if p_user_id is null or p_action not in('get_skills','train') then raise exception using message='Neplatná požiadavka schopností.';end if;
 if p_action='get_skills' then
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'description',c.description,
   'cost_cash',c.cost_cash,'xp_per_training',c.xp_per_training,'training_cooldown_seconds',c.training_cooldown_seconds,
   'max_level',c.max_level,'level',coalesce(ps.level,1),'xp',coalesce(ps.xp,0),'last_trained_at',ps.last_trained_at,
   'available_at',case when ps.last_trained_at is null then null else ps.last_trained_at+make_interval(secs=>c.training_cooldown_seconds) end)
   order by c.sort_order,c.id),'[]'::jsonb) into v_items
  from public.skill_catalog c left join public.player_skills ps on ps.skill_id=c.id and ps.user_id=p_user_id
  where c.enabled;
  return jsonb_build_object('skills',v_items,'xp_per_level',(select xp_per_level from public.world_settings where id=1));
 end if;
 select * into v_skill from public.skill_catalog where id=p_skill_id and enabled;
 if not found then raise exception using message='Táto schopnosť nie je dostupná.';end if;
 insert into public.player_skills(user_id,skill_id) values(p_user_id,v_skill.id) on conflict(user_id,skill_id) do nothing;
 select * into v_player from public.player_skills where user_id=p_user_id and skill_id=v_skill.id for update;
 if v_player.level>=v_skill.max_level then raise exception using message='Táto schopnosť už dosiahla maximálnu úroveň.';end if;
 if v_skill.training_cooldown_seconds>0 and v_player.last_trained_at is not null
  and now()<v_player.last_trained_at+make_interval(secs=>v_skill.training_cooldown_seconds) then
  raise exception using message='Tréning ešte nie je dostupný. Vráť sa neskôr.';
 end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found or v_wallet.cash<v_skill.cost_cash then raise exception using message='Nemáš dostatok hotovosti na tréning.';end if;
 v_balance:=v_wallet.cash-v_skill.cost_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 if v_skill.cost_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',-v_skill.cost_cash,v_balance,'Tréning schopnosti: '||v_skill.title,null);
 end if;
 v_new_xp:=v_player.xp+v_skill.xp_per_training;
 v_new_level:=least(v_skill.max_level,public.underworld_level_for_xp(v_new_xp));
 update public.player_skills set xp=v_new_xp,level=v_new_level,last_trained_at=now(),updated_at=now()
 where user_id=p_user_id and skill_id=v_skill.id;
 return jsonb_build_object('ok',true,'skill_id',v_skill.id,'xp',v_new_xp,'level',v_new_level,
  'cash',v_balance,'xp_gained',v_skill.xp_per_training);
end;
$function$
;
revoke all on function public.underworld_skill_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.underworld_skill_action(uuid,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.underworld_skill_admin_action(p_actor_id uuid, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_role text;v_id text;v_title text;v_description text;v_cost bigint;v_xp integer;v_cooldown integer;v_max integer;v_before jsonb;v_after jsonb;
begin
 select raw_app_meta_data->>'role' into v_role from auth.users where id=p_actor_id;
 if v_role is distinct from 'owner' then raise exception using message='Schopnosti môže upravovať iba majiteľ.';end if;
 v_id:=p_payload->>'id';v_title:=btrim(coalesce(p_payload->>'title',''));v_description:=btrim(coalesce(p_payload->>'description',''));
 v_cost:=coalesce((p_payload->>'cost_cash')::bigint,0);v_xp:=coalesce((p_payload->>'xp_per_training')::integer,0);
 v_cooldown:=coalesce((p_payload->>'training_cooldown_seconds')::integer,0);v_max:=coalesce((p_payload->>'max_level')::integer,0);
 if coalesce(v_id,'') !~ '^[a-z0-9_]{3,48}$' or char_length(v_title) not between 2 and 80
  or char_length(v_description)>300 or v_cost not between 0 and 1000000 or v_xp not between 1 and 100000
  or v_cooldown not between 0 and 86400 or v_max not between 1 and 100 then
  raise exception using message='Neplatné nastavenie schopnosti.';
 end if;
 select to_jsonb(c) into v_before from public.skill_catalog c where id=v_id for update;
 insert into public.skill_catalog(id,title,description,cost_cash,xp_per_training,training_cooldown_seconds,max_level,enabled,sort_order)
 values(v_id,v_title,v_description,v_cost,v_xp,v_cooldown,v_max,coalesce((p_payload->>'enabled')::boolean,true),coalesce((p_payload->>'sort_order')::integer,100))
 on conflict(id) do update set title=excluded.title,description=excluded.description,cost_cash=excluded.cost_cash,
  xp_per_training=excluded.xp_per_training,training_cooldown_seconds=excluded.training_cooldown_seconds,
  max_level=excluded.max_level,enabled=excluded.enabled,sort_order=excluded.sort_order,updated_at=now();
 select to_jsonb(c) into v_after from public.skill_catalog c where id=v_id;
 insert into public.audit_log(actor_id,action,reason,before_data,after_data)
 values(p_actor_id,'upsert_skill',coalesce(p_payload->>'reason',''),v_before,v_after);
 return jsonb_build_object('ok',true,'skill',v_after);
end;
$function$
;
revoke all on function public.underworld_skill_admin_action(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.underworld_skill_admin_action(uuid,jsonb) to service_role;
