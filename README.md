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

## Plán rozšírenia Kriminality — evidované požiadavky

Tento zoznam je hlavný kontrolný zoznam pre dokončenie novej sekcie. Položka sa označí ako hotová až po implementácii serverovej logiky, cooldownov, ukladania dát, používateľského rozhrania a overení funkčnosti. Každý nový systém má mať nastaviteľné parametre v paneli majiteľa.

- [ ] **Zločiny:** výsledok úspech/neúspech zobraziť nad formulárom; cooldown musí byť vynucovaný serverom.
- [ ] **Skupinová lúpež:** samostatná stránka, účasť viacerých hráčov, odmeny, riziko a cooldown.
- [ ] **Strelnica:** pohyblivé terče, 30-sekundové kolo, vlastné náboje, viditeľný priebeh; strelecká úroveň ovplyvňuje obranu/boj.
- [ ] **Vražda hráča:** cooldown, ochrana 1/12/24/48 hodín; ochrana blokuje útoky oboma smermi a ceny rastú podľa hodnosti.
- [ ] **Krádež áut:** cooldown, autá od lacných po luxusné ako odmena a XP, bez priamej hotovostnej odmeny.
- [ ] **Preteky:** samostatná stránka; používanie vlastných, ukradnutých alebo kúpených áut.
- [ ] **Drogy:** samostatný herný systém s rizikom, odmenami a cooldownmi.
- [ ] **Obchodovanie s ľuďmi (iba Čína):** výhradne fiktívna herná mechanika s loďami, kapacitou, prenájmom, rizikom straty posádky, meniacim sa dopytom a odmenami v hotovosti/kreditoch.
- [ ] **Prepadnutie kamióna:** investície do výbavy, zbraní a vozidla; riziko, odmeny a cooldown.
- [ ] **Osobné ciele:** bronzová/strieborná/zlatá úroveň; hráč si môže ciele zobraziť na profile.
- [ ] **Misie:** samostatný systém úloh, postup, odmeny a cooldowny.
- [ ] **Červená štvrť:** fiktívny manažment personálu a hodinový príjem; možnosť ponechať personál alebo ho vymeniť/predať postave Pope.
- [ ] **Mafiánska práca:** cooldown, odmena podľa hodnosti, najviac 24 hodín práce v rámci 7 dní.
- [ ] **Denné úlohy:** tri úlohy denne, odmena do banky a bonus za splnenie všetkých troch.
- [ ] **Adventný kalendár:** denný darček; zmeškané odmeny možno vyzdvihnúť spätne do 27. decembra.
- [ ] **Záhadné balíčky:** samostatná stránka, náhodné odmeny a cooldown.
- [ ] **Faraón:** samostatná udalosť s odmenami, rizikom a cooldownom.
- [ ] **Starý špinavý Pope:** samostatná herná postava/systém personálu, odmien a cooldownu.

### Povinné nastavenia v paneli majiteľa

Pri každej položke sprístupniť podľa potreby prepínač zapnuté/vypnuté, cooldowny a limity, náklady, pravdepodobnosti úspechu/neúspechu, odmeny (hotovosť, banka, kredity, XP, predmety), požiadavky na hodnosť/úroveň a osobitné pravidlá. Nastavenia ukladať do konfigurácie hry, nie natvrdo do klientského JavaScriptu. Nové herné akcie musia byť kontrolované na serveri a zapisované do auditu.

### Už nastavené

- [x] Cenník ochrany: základ 30 / 180 / 300 / 480 kreditov pre 1 / 12 / 24 / 48 hodín.
- [x] Násobiteľ ceny podľa hodnosti: 1,0× / 1,2× / 1,4× / 1,7× / 2,0×.
- [x] Ochrana a jej ceny sa počítajú na serveri; klientská cena sa nesmie považovať za autoritatívnu.

