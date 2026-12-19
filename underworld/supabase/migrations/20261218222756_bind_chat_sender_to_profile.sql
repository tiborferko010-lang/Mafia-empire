drop policy if exists "players send own chat messages" on public.chat_messages;
create policy "players send own chat messages"
on public.chat_messages for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.username = username
  )
  and char_length(body) between 1 and 300
);
