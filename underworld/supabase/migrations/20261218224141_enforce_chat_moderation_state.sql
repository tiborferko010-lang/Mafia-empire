drop policy if exists "players send own chat messages" on public.chat_messages;
create policy "players send own chat messages"
on public.chat_messages for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.username = username)
  and char_length(body) between 1 and 300
  and (
    (room <> 'family' and organization_id is null)
    or
    (room = 'family' and organization_id is not null and exists (
      select 1 from public.organization_members m
      where m.organization_id = chat_messages.organization_id and m.user_id = (select auth.uid())
    ))
  )
  and not exists (
    select 1 from public.player_moderation pm
    where pm.user_id = (select auth.uid()) and (pm.muted_until > now() or pm.banned_until > now())
  )
);
