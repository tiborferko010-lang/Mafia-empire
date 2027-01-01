# NOČNÉ PODSVETIE

Browserová mafiánska multiplayer hra v slovenčine. Frontend sa servuje z `public/`, herná logika beží na Node.js + Express a herné dáta sú uložené v Supabase Postgres.

## Spustenie

1. Node.js 20 alebo novší.
2. `npm install`
3. Nastav serverové premenné prostredia.
4. `npm start` — pred štartom sa automaticky skontroluje syntax servera a klienta.
5. Otvor adresu servera v prehliadači.

## Premenné prostredia

Povinné, iba na serveri:
- `SUPABASE_URL` — URL databázového projektu.
- `SUPABASE_SECRET_KEY` — Supabase secret key. Alternatívne `SUPABASE_SERVICE_ROLE_KEY`.
- `JWT_SECRET` — náhodný tajný reťazec s minimálne 32 znakmi.

Voliteľné:
- `PORT` — port servera.
- `NODE_ENV=production` — Secure príznak session cookie.
- `OWNER_USERNAME` — meno účtu, ktorému registrácia pridelí rolu majiteľa.

Tajné kľúče nikdy nepatria do HTML, klientského JavaScriptu ani Git repozitára.

## Herné systémy

- Registrácia a prihlásenie, hráčske profily, hodnosti, XP, energia, zdravie a rešpekt.
- Hotovosť, banka, kredity, zmenáreň a obchod.
- Zločiny, misie, väzenie, hľadanosť a ochrana hráča.
- Útoky na hráčov, lúpeže hráčov a krádeže áut.
- Skupinové lúpeže s miestnosťami a rolami účastníkov.
- Strelnica, box, preteky, garáž, opravy a trh s autami.
- Cestovanie medzi krajinami a krajinné obmedzenia aktivít.
- Čierny trh, prístavné udalosti a lúpeže kamiónov.
- Osobné ciele, denné úlohy, adventný kalendár a záhadné balíčky.
- Nočný podnik, práca pre mafiu, Faraón a Pope.
- Rodiny a klany: založenie, verejný zoznam, žiadosti, pozvánky, členovia, hodnosti, vedenie, pokladnica a súkromný rodinný chat.
- Rebríček, vyhľadávanie hráčov a verejné profily.
- Mestský chat s okamžitým doručovaním cez Server-Sent Events a záložným pollingom.
- Majiteľský panel: hráči, tím, nastavenia, audit, moderovanie a správa sveta.

Herné akcie, odmeny, limity a cooldowny sa vyhodnocujú na serveri. Klientské zobrazenie nie je autoritatívne.

## Databáza

Supabase tabuľky:
- `players` — účty a stav hráčov
- `config` — nastavenia hry
- `chat_messages` — mestský chat
- `player_cars`, `garage_cars` — autá a trh
- `group_robbery_rooms` — skupinové lúpeže
- `player_fights` — súboje
- `game_audit_logs` — audit udalostí
- `families`, `family_members`, `family_applications`, `family_invites`, `family_chat_messages` — rodiny, členstvo, nábor, pozvánky a súkromný chat

SQL migrácie sú v `supabase/migrations/`. Migrácia `20270101000000_account_uniqueness.sql` zabezpečuje jedinečnosť mena a e-mailu bez ohľadu na veľkosť písmen a vytvorenie základného riadku konfigurácie. Migrácia `20270101010000_families_and_gameplay_integrity.sql` pridáva rodiny, transakčné operácie pokladnice, nábor, pozvánky, rodinný chat a opravuje bezpečnosť vybraných databázových funkcií.

## Kontrola kódu

- `npm run check` — syntax servera a klienta.
- `npm start` spúšťa rovnakú kontrolu automaticky pred štartom.
- Produkčné herné scenáre treba overovať aj integračnými testami s reálnym prihláseným účtom.

## Štruktúra

- `server.js` — API, autentifikácia a herná logika
- `public/index.html` — herné rozhranie
- `public/style.css` — vzhľad
- `public/app.js` — klientská logika
- `supabase/migrations/` — databázové migrácie
