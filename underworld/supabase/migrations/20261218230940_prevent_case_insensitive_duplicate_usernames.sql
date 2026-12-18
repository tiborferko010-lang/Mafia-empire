create unique index if not exists profiles_username_ci_unique
on public.profiles (lower(btrim(username)));
