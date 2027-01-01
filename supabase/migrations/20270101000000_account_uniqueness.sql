-- Protect account identity uniqueness regardless of letter casing.
-- Existing duplicates are checked before this migration is applied.
create unique index if not exists players_username_lower_uidx
  on public.players (lower(username));

create unique index if not exists players_email_lower_uidx
  on public.players (lower(email))
  where email is not null;

-- Ensure the owner settings endpoint has a row to update on fresh projects.
insert into public.config (id, happy_hour_multiplier, announcement, settings)
values (1, 1, 'Vitajte v Nočnom podsvetí! Vybuduj si meno a ovládni mesto.', '{}'::jsonb)
on conflict (id) do nothing;
