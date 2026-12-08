# Mafia Empire – štartovacia multiplayer verzia

Slovenská browser hra s čierno-červeno-zlatým dizajnom. Obsahuje registráciu/prihlásenie, serverové ukladanie hráčov do SQLite, živý globálny chat cez Socket.IO, rebríček, jednoduchú akciu, banku a testovacie väzenie.

## Spustenie lokálne
1. Nainštaluj Node.js 20 alebo novší.
2. V priečinku projektu spusti `npm install`.
3. Spusti `npm start`.
4. Otvor `http://localhost:3000`.

## Nasadenie na internet
Nahraj projekt na hosting podporujúci Node.js (napr. Railway alebo VPS), nastav štartovací príkaz `npm start` a environment premenné. Ak hosting poskytuje trvalý volume pripojený napríklad na `/data`, nastav `DB_PATH=/data/mafia-empire.db`, aby sa SQLite databáza ukladala naň:
- `SESSION_SECRET` – dlhý náhodný tajný reťazec
- `NODE_ENV=production`
- `PORT` – hosting ho zvyčajne nastaví automaticky

**Dôležité:** SQLite súbor `mafia-empire.db` musí byť na trvalom disku a zálohovaný. Bez volume zostáva databáza v dočasnom úložisku a pri reštarte alebo redeployi sa môže stratiť. Pri hostingu s viacerými inštanciami treba databázu a session store presunúť na zdieľanú službu (napr. PostgreSQL + Redis). Pred verejným spustením nastav HTTPS, bezpečný session secret, rate limiting, moderovanie chatu, ochranu proti botom a pravidlá hry.

## Čo je zatiaľ prototyp
Toto je funkčný základ, nie hotová produkčná hra. Ekonomika a akcie sú zámerne jednoduché. Gangy, PvP súboje, obchod, vozidlá, inventár, admin panel, obnova hesla a pokročilá moderácia sú ďalšie moduly na dopracovanie.
