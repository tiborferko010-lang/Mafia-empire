do $$
begin
  alter publication supabase_realtime add table public.announcements;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.world_events;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.player_moderation;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
