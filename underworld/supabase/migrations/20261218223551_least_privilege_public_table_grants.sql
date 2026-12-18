revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

grant select, update(username,display_name,bio,avatar_url) on public.profiles to authenticated;
grant select on public.player_state, public.player_wallets, public.team_members, public.audit_log,
  public.chat_messages, public.organizations, public.organization_members, public.world_settings,
  public.mission_catalog, public.player_missions, public.business_catalog,
  public.player_businesses, public.currency_ledger to authenticated;
grant insert on public.chat_messages to authenticated;

grant execute on function public.is_underworld_owner() to authenticated;
grant execute on function public.underworld_game_action(uuid,text,jsonb) to service_role;
revoke all on function public.handle_new_underworld_user() from public, anon, authenticated;
revoke all on function public.underworld_game_action(uuid,text,jsonb) from public, anon, authenticated;
