# PODSVETIE — Mafiánska Online Hra

Multiplayerová webová hra postavená na Node.js, Express a Supabase s tímovými rolami (Majiteľ, Administrátor, Moderátor, Hráč).

## Štruktúra súborov
- `server.js` — Backend API, herná logika, prihlasovanie, PvP a správa rolí
- `package.json` — Závislosti projektu
- `public/index.html` — Rozhranie hry a Admin Dashboard
- `public/style.css` — Vzhľad a farebné odznaky tímu
- `public/app.js` — Klientska logika a živé odpočty

## Premenné prostredia (napr. na Render.com)
- `SUPABASE_URL` — URL projektu zo Supabase
- `SUPABASE_KEY` — `anon public` kľúč zo Supabase
- `OWNER_USERNAME` — tvoje herné meno pre automatickú rolu Majiteľa
- `OWNER_PASSWORD` — heslo Majiteľa pre Admin panel
- `ADMIN_PASSWORD` — heslo Administrátora
- `MOD_PASSWORD` — heslo Moderátora
