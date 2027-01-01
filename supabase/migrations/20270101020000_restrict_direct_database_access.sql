-- This game uses Supabase only through the server-side secret key.
-- Browser roles must not access player records, chat or configuration directly.
revoke all on table public.players, public.chat_messages, public.config from public, anon, authenticated;
grant all on table public.players, public.chat_messages, public.config to service_role;
revoke all on sequence public.game_audit_logs_id_seq, public.group_robbery_rooms_id_seq, public.player_fights_id_seq from public, anon, authenticated;
grant usage, select on sequence public.game_audit_logs_id_seq, public.group_robbery_rooms_id_seq, public.player_fights_id_seq to service_role;
