-- Serialize each player's chat insert before checking slow mode to prevent concurrent bypass.
create or replace function public.enforce_chat_message_policy()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_username text;v_enabled boolean;v_slow integer;v_max integer;
begin
 if auth.uid() is null then raise exception using message='Chat vyžaduje prihlásenie.';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,0));
 select username into v_username from public.profiles where id=auth.uid();
 if v_username is null then raise exception using message='Profil odosielateľa sa nenašiel.';end if;
 select chat_enabled,chat_slow_mode_seconds,chat_max_message_length into v_enabled,v_slow,v_max
 from public.world_settings where id=1;
 if not coalesce(v_enabled,false) then raise exception using message='Chat je momentálne vypnutý majiteľom.';end if;
 if new.room not in('global','family','trade','help') then raise exception using message='Neznáma chatová miestnosť.';end if;
 new.body:=btrim(coalesce(new.body,''));
 if char_length(new.body)<1 or char_length(new.body)>v_max then
  raise exception using message='Správa musí mať 1 až '||v_max||' znakov.';
 end if;
 if v_slow>0 and exists(select 1 from public.chat_messages m where m.user_id=auth.uid()
  and m.created_at>now()-make_interval(secs=>v_slow)) then
  raise exception using message='Pred ďalšou správou chvíľu počkaj.';
 end if;
 new.user_id:=auth.uid();new.username:=v_username;new.created_at:=now();
 return new;
end $$;
revoke all on function public.enforce_chat_message_policy() from public,anon,authenticated;
