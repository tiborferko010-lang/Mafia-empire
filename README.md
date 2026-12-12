# Mafia Empire

Browserová mafiánska multiplayer hra. Frontend sa servuje z `public/` a herná logika beží na Node.js + Express. Dáta sú uložené v Supabase Postgres.

## Spustenie

1. Použi Node.js 20 alebo novší.
2. Nainštaluj závislosti: `npm install`.
3. Nastav serverové premenné prostredia (nižšie).
4. Spusti: `npm start`.
5. Otvor adresu servera v prehliadači.

## Povinné premenné prostredia

Nastav ich v hostingu (napr. Render → Environment), nie v súboroch odosielaných do prehliadača:

- `SUPABASE_URL` — URL projektu Supabase.
- `SUPABASE_SECRET_KEY` — Supabase Secret key (`sb_secret_...`) iba na serveri. Alternatívne sa podporuje `SUPABASE_SERVICE_ROLE_KEY`.
- `JWT_SECRET` — náhodný tajný reťazec s minimálne 32 znakmi.

## Voliteľné premenné

- `PORT` — port servera (hosting ho zvyčajne nastaví automaticky).
- `NODE_ENV=production` — zapne Secure príznak session cookie.
- `OWNER_USERNAME` — herné meno, ktorému sa pri registrácii pridelí rola `owner`.

## Bezpečnosť

- Nikdy nevkladaj Supabase Secret/service-role key ani JWT secret do GitHubu, HTML alebo JavaScriptu v prehliadači.
- Vystavené tabuľky majú zapnuté RLS. Backend pristupuje k databáze cez serverový secret key.
- Pri produkčnom nasadení používaj HTTPS.
- Session token je uložený v HttpOnly cookie; heslá sa ukladajú ako bcrypt hash.

## Herné funkcie

- Registrácia a prihlásenie
- Profil hráča, hodnosť, hotovosť, banka, energia a skúsenosti
- Misie a regenerácia energie
- Väzenie / stav polície
- Rebríček hráčov
- Mestský chat s pravidelným obnovovaním
- Základná konfigurácia sveta a Happy Hour cez tabuľku `config`

## Štruktúra

- `server.js` — API, autentifikácia a herná logika
- `public/index.html` — herné rozhranie
- `public/style.css` — vzhľad
- `public/app.js` — klientská logika
- `package.json` — Node závislosti

