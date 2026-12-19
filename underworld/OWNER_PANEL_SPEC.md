# Panel majiteľa – implementovaný rozsah a zostávajúce práce

Panel je určený iba účtu s dôveryhodnou rolou `owner`. Skrytie tlačidla v prehliadači nie je bezpečnostná hranica: každá zmena prechádza cez Edge Function, serverové overenie roly a RPC s právami iba pre `service_role`.

## Aktuálne serverové ovládanie

- **Tím a oprávnenia:** pridelenie roly zástupcu/administrátora/moderátora a individuálne povolenia/zákazy. Owner-only práva sa nedajú delegovať; zákaz má prednosť.
- **Hráči a ekonomika:** oprava zobrazovaných profilových údajov, dočasný mute/ban, zrušenie obmedzení a pripísanie hotovosti/kreditov s dôvodom, účtovnou položkou a auditom.
- **Hlásenia:** súkromný zoznam posledných nahlásení, zmena stavu a riešenia s auditom; autor vidí iba vlastné hlásenia.
- **Rodiny a organizácie:** prehľad členov, úprava názvu/opisu/limitu, pozastavenie/obnovenie, odobratie člena a prevod vedenia s dôvodom a auditom.
- **Úspechy:** editor podmienok, cieľov, poradia a jednorazových odmien v hotovosti, XP a rešpekte; vyzdvihnutie je serverové a auditované.
- **Svet a postup:** maximálna energia, interval regenerácie, klikací cooldown, XP krivka a limit úrovne; globálne zapnutie/vypnutie bonusov schopností a nastavenie rastu/stropu Jazdy a Vyjednávania.
- **Chat:** vypnutie odosielania, slow mode 0–60 sekúnd a maximálna dĺžka správy 1–300 znakov; trigger viaže odosielateľa na autentifikovaného používateľa a serializuje kontrolu slow mode.
- **Katalógy:** vytváranie a úprava misií, podnikov, vozidiel, nehnuteľností, predmetov a schopností vrátane cien, odmien, XP, cooldownov, rýchlosti a intervalov príjmu/nájmu. Položky sa vypínajú, nie mažú.
- **Kontrakty:** globálny, denný a týždenný prepínač a editor cieľov, odmien a dostupnosti.
- **Trezor:** prepínač, percentuálna šanca nálezu a editor predmetov, vzácnosti, váhy a dostupnosti.
- **Vplyv štvrtí:** prepínač súťaže, body za prácu a hranice sezóny.
- **Preteky:** prepínač, editor tratí, checkpointov, časových limitov a odmien; bonus Jazdy sa vypočíta podľa majiteľských pravidiel.
- **Burza:** prepínač, poplatok, limit aktívnych ponúk a minimálny príhoz; Vyjednávanie znižuje poplatok predávajúceho podľa majiteľských pravidiel.
- **Udalosti a komunikácia:** vytvorenie udalosti, publikovanie/ukončenie, globálne pozastavenie nových registrácií bez zablokovania platných odmien a publikovanie oznámení.
- **Audit:** posledné citlivé operácie s dôvodom, cieľom a časom.

## Delegované oprávnenia

Serverovo vynútené individuálne granty/zákazy sú momentálne:
- `players:manage` – mute/ban/clear bežných hráčov;
- `chat:moderate` – mute bežných hráčov v chate.

Zákazy majú prednosť pred grantmi a predvolenou rolou. Zástupca a administrátor majú tieto dve oprávnenia predvolene; moderátor má predvolene iba `chat:moderate`. Majiteľa ani člena tímu nemožno moderovať cez tímovú operáciu. Ostatné citlivé akcie ostávajú výhradne majiteľské, kým pre ne nebude dokončená samostatná serverová delegácia a používateľské rozhranie.

## Bezpečnostné pravidlá

- Identita majiteľa pochádza z `auth.users.raw_app_meta_data`, nie z používateľských metadát ani klientského payloadu.
- Majiteľský Edge Function endpoint overuje identitu pred volaním privilegovaného RPC.
- Privilegované RPC sú odobraté od `PUBLIC`, `anon` a `authenticated`; spúšťa ich iba serverová `service_role`.
- Katalógové hodnoty majú serverové limity a zmeny sa zapisujú do auditu.
- RLS povoľuje hráčom čítať aktívne položky; majiteľ môže čítať aj vypnuté položky na účely správy.
- Vlastníctvo a história sa zachovávajú vypnutím položky namiesto jej odstránenia.

## Ešte nie je dokončené

- Kompletná história jednotlivého hráča, priraďovanie nahlásení moderátorom, SLA a pokročilý prípadový systém podpory.
- Hromadné operácie s náhľadom, idempotenciou a potvrdením.
- Plánované a cielené oznámenia s históriou doručenia.
- Rozšírená konfigurácia NPC, území, príbehových vetiev, skill stromu a sezón.
- Overené zálohy, obnova, obnova po havárii a bezpečný reset sveta.
- Plné browser E2E, mobilné, záťažové a súbežné testy.

Deštruktívne operácie reset/restore nie sú dostupné, kým neprejdú zálohovacie a obnovovacie skúšky. Tento dokument nepredstiera, že panel už ovláda každú plánovanú funkciu hry.
