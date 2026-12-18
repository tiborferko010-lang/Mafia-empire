alter table public.player_state drop constraint if exists player_state_energy_check;
alter table public.player_state add constraint player_state_energy_check check (energy >= 0 and energy <= 500);
