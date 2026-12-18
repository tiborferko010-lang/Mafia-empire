-- Server-backed registration and one-time rewards for published world events.
create table if not exists public.player_event_signups (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.world_events(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 registered_at timestamptz not null default now(),
 claimed_at timestamptz,
 reward_cash bigint not null default 0,
 reward_xp integer not null default 0,
 reward_respect integer not null default 0,
 unique(event_id,user_id)
);
create index if not exists player_event_signups_user_idx on public.player_event_signups(user_id,registered_at desc);
alter table public.player_event_signups enable row level security;
create policy "players read own event signups" on public.player_event_signups
 for select to authenticated using ((select auth.uid())=user_id);
grant select on public.player_event_signups to authenticated;

create or replace function public.underworld_event_action(p_user_id uuid,p_action text,p_event_id uuid default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_event public.world_events%rowtype;
 v_signup public.player_event_signups%rowtype;
 v_state public.player_state%rowtype;
 v_wallet public.player_wallets%rowtype;
 v_items jsonb:='[]'::jsonb;
 v_cash bigint:=0;
 v_xp integer:=0;
 v_respect integer:=0;
 v_balance bigint;
 v_signup_id uuid;
begin
 if p_user_id is null or p_action not in ('get_events','register','claim') then
  raise exception using message='Neplatná požiadavka udalostí.';
 end if;
 if p_action='get_events' then
  for v_event in
   select e.* from public.world_events e
   where (e.status='published' and e.ends_at>now())
      or exists(select 1 from public.player_event_signups s where s.event_id=e.id and s.user_id=p_user_id and s.claimed_at is null)
   order by e.starts_at,e.created_at
  loop
   select * into v_signup from public.player_event_signups s where s.event_id=v_event.id and s.user_id=p_user_id;
   v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'id',v_event.id,'title',v_event.title,'description',v_event.description,
    'starts_at',v_event.starts_at,'ends_at',v_event.ends_at,'status',v_event.status,
    'signed_up',v_signup.id is not null,'claimed',v_signup.claimed_at is not null,
    'can_register',v_event.status='published' and now()>=v_event.starts_at and now()<v_event.ends_at and v_signup.id is null,
    'can_claim',v_signup.id is not null and v_signup.claimed_at is null and (v_event.status='ended' or now()>=v_event.ends_at),
    'reward_cash',coalesce(nullif(v_event.reward->>'cash','')::bigint,0),
    'reward_xp',coalesce(nullif(v_event.reward->>'xp','')::integer,0),
    'reward_respect',coalesce(nullif(v_event.reward->>'respect','')::integer,0)
   ));
  end loop;
  return jsonb_build_object('events',v_items,'timezone','UTC');
 end if;
 select * into v_event from public.world_events where id=p_event_id for update;
 if not found then raise exception using message='Udalosť sa nenašla.';end if;
 if p_action='register' then
  if v_event.status<>'published' or now()<v_event.starts_at or now()>=v_event.ends_at then
   raise exception using message='Registrácia je dostupná iba počas prebiehajúcej udalosti.';
  end if;
  insert into public.player_event_signups(event_id,user_id) values(p_event_id,p_user_id)
   on conflict(event_id,user_id) do nothing returning id into v_signup_id;
  if v_signup_id is null then raise exception using message='Na túto udalosť si už registrovaný.';end if;
  return jsonb_build_object('ok',true,'event_id',p_event_id,'registered',true);
 end if;
 select * into v_signup from public.player_event_signups where event_id=p_event_id and user_id=p_user_id for update;
 if not found then raise exception using message='Na túto udalosť nie si registrovaný.';end if;
 if v_signup.claimed_at is not null then raise exception using message='Odmena za túto udalosť už bola vyzdvihnutá.';end if;
 if v_event.status<>'ended' and now()<v_event.ends_at then raise exception using message='Odmenu možno vyzdvihnúť až po skončení udalosti.';end if;
 if (v_event.reward ? 'cash' and jsonb_typeof(v_event.reward->'cash')<>'number')
  or (v_event.reward ? 'xp' and jsonb_typeof(v_event.reward->'xp')<>'number')
  or (v_event.reward ? 'respect' and jsonb_typeof(v_event.reward->'respect')<>'number') then
  raise exception using message='Odmeny udalosti majú neplatný formát.';
 end if;
 v_cash:=coalesce((v_event.reward->>'cash')::bigint,0);
 v_xp:=coalesce((v_event.reward->>'xp')::integer,0);
 v_respect:=coalesce((v_event.reward->>'respect')::integer,0);
 if v_cash not between 0 and 1000000 or v_xp not between 0 and 100000 or v_respect not between 0 and 100000 then
  raise exception using message='Odmeny udalosti prekračujú povolené limity.';
 end if;
 select * into v_state from public.player_state where user_id=p_user_id for update;
 if not found then raise exception using message='Herná postava neexistuje.';end if;
 select * into v_wallet from public.player_wallets where user_id=p_user_id for update;
 if not found then raise exception using message='Peňaženka hráča neexistuje.';end if;
 v_balance:=v_wallet.cash+v_cash;
 update public.player_wallets set cash=v_balance,updated_at=now() where user_id=p_user_id;
 update public.player_state set xp=xp+v_xp,respect=respect+v_respect,
  level=greatest(1,floor((xp+v_xp)::numeric/500)::integer+1),updated_at=now()
  where user_id=p_user_id;
 update public.player_event_signups set claimed_at=now(),reward_cash=v_cash,reward_xp=v_xp,reward_respect=v_respect
  where id=v_signup.id;
 if v_cash>0 then
  insert into public.currency_ledger(user_id,currency,amount,balance_after,reason,reference_id)
  values(p_user_id,'cash',v_cash,v_balance,'Odmena za udalosť: '||v_event.title,v_signup.id);
 end if;
 return jsonb_build_object('ok',true,'event_id',p_event_id,'reward_cash',v_cash,'reward_xp',v_xp,'reward_respect',v_respect,'cash',v_balance);
end;
$$;
revoke all on function public.underworld_event_action(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.underworld_event_action(uuid,text,uuid) to service_role;
