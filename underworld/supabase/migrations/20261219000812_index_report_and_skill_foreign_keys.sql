-- Cover new report/skill foreign keys and remove a redundant player_skills index.
drop index if exists public.player_skills_user_idx;
create index if not exists idx_player_reports_assigned_to on public.player_reports(assigned_to);
create index if not exists idx_player_reports_target_id on public.player_reports(target_id);
create index if not exists idx_player_skills_skill_id on public.player_skills(skill_id);
