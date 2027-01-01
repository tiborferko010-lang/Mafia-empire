-- Protect account identity uniqueness regardless of letter casing.
-- Existing duplicates are checked before this migration is applied.
create unique index if not exists players_username_lower_uidx
  on public.players (lower(username));

create unique index if not exists players_email_lower_uidx
  on public.players (lower(email))
  where email is not null;
