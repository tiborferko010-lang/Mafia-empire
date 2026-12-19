create or replace function public.get_organization_members(p_organization_id uuid)
returns table(user_id uuid,username text,role text,joined_at timestamptz)
language sql stable security definer set search_path=''
as $$
  select m.user_id,p.username,m.role,m.joined_at
  from public.organization_members m
  join public.profiles p on p.id=m.user_id
  where m.organization_id=p_organization_id
    and exists (
      select 1 from public.organization_members own
      where own.organization_id=p_organization_id and own.user_id=auth.uid()
    )
  order by case when m.role='leader' then 0 else 1 end,p.username
$$;
revoke all on function public.get_organization_members(uuid) from public,anon,authenticated;
grant execute on function public.get_organization_members(uuid) to authenticated;
