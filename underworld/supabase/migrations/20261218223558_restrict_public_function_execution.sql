revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_underworld_owner() to authenticated;
grant execute on function public.underworld_game_action(uuid,text,jsonb) to service_role;
