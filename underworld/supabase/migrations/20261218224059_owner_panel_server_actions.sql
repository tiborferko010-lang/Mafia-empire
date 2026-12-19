create table if not exists public.player_moderation (
  user_id uuid primary key references auth.users(id) on delete cascade,
  muted_until timestamptz, banned_until timestamptz, reason text not null default '',
  updated_by uuid references auth.users(id) on delete set null, updated_at timestamptz not null default now()
);
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 100),
  body text not null check (char_length(body) between 1 and 2000),
  pinned boolean not null default false,
  created_by uuid not null references auth.users(id),
  published_at timestamptz, expires_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists announcements_published_idx on public.announcements(published_at desc) where published_at is not null;
create table if not exists public.world_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '',
  starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'draft' check (status in ('draft','published','ended')),
  reward jsonb not null default '{}'::jsonb,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint world_event_time_order check (ends_at > starts_at)
);
create index if not exists world_events_active_idx on public.world_events(starts_at,ends_at) where status='published';

alter table public.player_moderation enable row level security;
alter table public.announcements enable row level security;
alter table public.world_events enable row level security;
revoke all on public.player_moderation, public.announcements, public.world_events from public, anon, authenticated;
grant select on public.player_moderation, public.announcements, public.world_events to authenticated;
create policy "players read own moderation state" on public.player_moderation
for select to authenticated using (user_id = (select auth.uid()) or (select public.is_underworld_owner()));
create policy "players read published announcements" on public.announcements
for select to authenticated using (published_at is not null and (expires_at is null or expires_at > now()));
create policy "players read published events" on public.world_events
for select to authenticated using (status = 'published' and ends_at > now());

create or replace function public.underworld_owner_action(p_actor_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor_role text; v_target_id uuid; v_before jsonb; v_after jsonb;
  v_reason text := coalesce(p_payload ->> 'reason',''); v_role text;
  v_grants text[]; v_denies text[]; v_currency text; v_amount bigint; v_balance bigint;
  v_duration integer; v_mute_until timestamptz; v_ban_until timestamptz;
  v_title text; v_body text; v_event_id uuid; v_status text; v_starts timestamptz; v_ends timestamptz;
begin
  if p_actor_id is null then raise exception using message = 'Chýba identita správcu.'; end if;
  select u.raw_app_meta_data ->> 'role' into v_actor_role from auth.users u where u.id = p_actor_id;
  if v_actor_role is distinct from 'owner' then raise exception using message = 'Túto operáciu môže vykonať iba majiteľ.'; end if;

  if p_action = 'assign_team_role' then
    v_target_id := (p_payload ->> 'target_id')::uuid; v_role := p_payload ->> 'role';
    if v_target_id = p_actor_id or v_role not in ('deputy_owner','administrator','moderator') then raise exception using message = 'Neplatné pridelenie tímovej roly.'; end if;
    select to_jsonb(tm) into v_before from public.team_members tm where tm.user_id = v_target_id;
    insert into public.team_members(user_id,role) values(v_target_id,v_role)
    on conflict (user_id) do update set role = excluded.role, updated_at = now();
    select to_jsonb(tm) into v_after from public.team_members tm where tm.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data) values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'member',v_after);

  elsif p_action = 'set_member_permissions' then
    v_target_id := (p_payload ->> 'target_id')::uuid;
    if v_target_id = p_actor_id then raise exception using message = 'Oprávnenia majiteľa sa nemenia cez tímový panel.'; end if;
    if jsonb_typeof(coalesce(p_payload -> 'grants','[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_payload -> 'denies','[]'::jsonb)) <> 'array' then raise exception using message = 'Oprávnenia musia byť zoznamy.'; end if;
    v_grants := array(select jsonb_array_elements_text(coalesce(p_payload -> 'grants','[]'::jsonb)));
    v_denies := array(select jsonb_array_elements_text(coalesce(p_payload -> 'denies','[]'::jsonb)));
    if exists (select 1 from unnest(v_grants || v_denies) p where p not in ('owner_panel:view','team:view','players:manage','chat:moderate','reports:manage','events:manage','economy:manage','content:manage','announcements:manage')) then raise exception using message = 'Niektoré oprávnenie nemožno delegovať.'; end if;
    if not exists (select 1 from public.team_members where user_id = v_target_id) then raise exception using message = 'Člen tímu sa nenašiel.'; end if;
    select to_jsonb(tm) into v_before from public.team_members tm where tm.user_id = v_target_id;
    update public.team_members set permission_grants = v_grants,permission_denies = v_denies,updated_at = now() where user_id = v_target_id;
    select to_jsonb(tm) into v_after from public.team_members tm where tm.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data) values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'member',v_after);

  elsif p_action = 'set_world_settings' then
    select to_jsonb(ws) into v_before from public.world_settings ws where id = 1;
    update public.world_settings set action_cooldown_seconds = greatest(0,least(60,(p_payload ->> 'action_cooldown_seconds')::integer)),
      energy_regen_seconds = greatest(30,least(86400,(p_payload ->> 'energy_regen_seconds')::integer)),
      max_energy = greatest(1,least(500,(p_payload ->> 'max_energy')::integer)),updated_at = now(),updated_by = p_actor_id where id = 1;
    select to_jsonb(ws) into v_after from public.world_settings ws where id = 1;
    insert into public.audit_log(actor_id,action,reason,before_data,after_data) values(p_actor_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'settings',v_after);

  elsif p_action = 'grant_wallet' then
    v_target_id := (p_payload ->> 'target_id')::uuid; v_currency := p_payload ->> 'currency'; v_amount := (p_payload ->> 'amount')::bigint;
    if v_target_id = p_actor_id or v_currency not in ('cash','credits') or v_amount < 1 or v_amount > 1000000 then raise exception using message = 'Neplatný darček alebo suma.'; end if;
    select to_jsonb(w) into v_before from public.player_wallets w where w.user_id = v_target_id for update;
    if v_before is null then raise exception using message = 'Peňaženka hráča sa nenašla.'; end if;
    if v_currency = 'cash' then update public.player_wallets set cash = cash + v_amount,updated_at = now() where user_id = v_target_id returning cash into v_balance;
    else update public.player_wallets set credits = credits + v_amount,updated_at = now() where user_id = v_target_id returning credits into v_balance; end if;
    insert into public.currency_ledger(user_id,currency,amount,balance_after,reason) values(v_target_id,v_currency,v_amount,v_balance,coalesce(nullif(v_reason,''),'Darček od majiteľa'));
    select to_jsonb(w) into v_after from public.player_wallets w where w.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data) values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'wallet',v_after);

  elsif p_action = 'set_moderation' then
    v_target_id := (p_payload ->> 'target_id')::uuid; v_status := p_payload ->> 'mode'; v_duration := coalesce((p_payload ->> 'duration_seconds')::integer,0);
    if v_target_id = p_actor_id or v_status not in ('mute','ban','clear') or char_length(v_reason) > 300 then raise exception using message = 'Neplatný moderátorský príkaz.'; end if;
    select to_jsonb(m) into v_before from public.player_moderation m where m.user_id = v_target_id;
    if v_status = 'mute' then
      if v_duration < 60 or v_duration > 2592000 then raise exception using message = 'Mute musí byť 1 minúta až 30 dní.'; end if;
      v_mute_until := now() + make_interval(secs => v_duration);
      insert into public.player_moderation(user_id,muted_until,reason,updated_by) values(v_target_id,v_mute_until,v_reason,p_actor_id)
      on conflict (user_id) do update set muted_until = excluded.muted_until,reason = excluded.reason,updated_by = excluded.updated_by,updated_at = now();
    elsif v_status = 'ban' then
      if v_duration < 60 or v_duration > 31536000 then raise exception using message = 'Ban musí byť 1 minúta až 365 dní.'; end if;
      v_ban_until := now() + make_interval(secs => v_duration);
      insert into public.player_moderation(user_id,banned_until,reason,updated_by) values(v_target_id,v_ban_until,v_reason,p_actor_id)
      on conflict (user_id) do update set banned_until = excluded.banned_until,reason = excluded.reason,updated_by = excluded.updated_by,updated_at = now();
    else update public.player_moderation set muted_until = null,banned_until = null,reason = v_reason,updated_by = p_actor_id,updated_at = now() where user_id = v_target_id; end if;
    select to_jsonb(m) into v_after from public.player_moderation m where m.user_id = v_target_id;
    insert into public.audit_log(actor_id,target_id,action,reason,before_data,after_data) values(p_actor_id,v_target_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'moderation',v_after);

  elsif p_action = 'publish_announcement' then
    v_title := btrim(coalesce(p_payload ->> 'title','')); v_body := btrim(coalesce(p_payload ->> 'body',''));
    if char_length(v_title) < 3 or char_length(v_title) > 100 or char_length(v_body) < 1 or char_length(v_body) > 2000 then raise exception using message = 'Oznámenie má neplatnú dĺžku.'; end if;
    insert into public.announcements(title,body,pinned,created_by,published_at,expires_at)
      values(v_title,v_body,coalesce((p_payload ->> 'pinned')::boolean,false),p_actor_id,now(),
      case when nullif(p_payload ->> 'expires_in_hours','') is null then null else now() + make_interval(hours => greatest(1,least(720,(p_payload ->> 'expires_in_hours')::integer))) end)
      returning to_jsonb(announcements.*) into v_after;
    insert into public.audit_log(actor_id,action,reason,after_data) values(p_actor_id,p_action,v_reason,v_after);
    return jsonb_build_object('ok',true,'announcement',v_after);

  elsif p_action = 'create_event' then
    v_title := btrim(coalesce(p_payload ->> 'title','')); v_body := coalesce(p_payload ->> 'description','');
    v_starts := coalesce((p_payload ->> 'starts_at')::timestamptz,now()); v_ends := (p_payload ->> 'ends_at')::timestamptz;
    if char_length(v_title) < 3 or char_length(v_title) > 100 or char_length(v_body) > 2000 or v_ends is null or v_ends <= v_starts then raise exception using message = 'Udalosť má neplatné údaje alebo čas.'; end if;
    insert into public.world_events(title,description,starts_at,ends_at,reward,created_by) values(v_title,v_body,v_starts,v_ends,coalesce(p_payload -> 'reward','{}'::jsonb),p_actor_id) returning id into v_event_id;
    select to_jsonb(e) into v_after from public.world_events e where e.id = v_event_id;
    insert into public.audit_log(actor_id,action,reason,after_data) values(p_actor_id,p_action,v_reason,v_after);
    return jsonb_build_object('ok',true,'event',v_after);

  elsif p_action = 'update_event_status' then
    v_event_id := (p_payload ->> 'event_id')::uuid; v_status := p_payload ->> 'status';
    if v_status not in ('draft','published','ended') then raise exception using message = 'Neplatný stav udalosti.'; end if;
    select to_jsonb(e) into v_before from public.world_events e where e.id = v_event_id;
    if v_before is null then raise exception using message = 'Udalosť sa nenašla.'; end if;
    update public.world_events set status = v_status,updated_at = now() where id = v_event_id;
    select to_jsonb(e) into v_after from public.world_events e where e.id = v_event_id;
    insert into public.audit_log(actor_id,action,reason,before_data,after_data) values(p_actor_id,p_action,v_reason,v_before,v_after);
    return jsonb_build_object('ok',true,'event',v_after);
  end if;
  raise exception using message = 'Neznáma operácia majiteľa.';
end;
$$;
revoke all on function public.underworld_owner_action(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.underworld_owner_action(uuid,text,jsonb) to service_role;
