do $$
begin
  alter publication supabase_realtime add table public.player_relationships;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
