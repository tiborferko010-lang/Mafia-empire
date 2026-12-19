# Mafia Empire: Underworld

Samostatná vývojová verzia novej Mafia Empire. Všetok kód, databáza a nasadenie sú oddelené od produkčnej hry.

## Aktuálny stav

- Webový preview: https://mafia-empire-underworld-preview.onrender.com
- Samostatný Supabase projekt: `rqmdheuxfycbwdfrtqxz`
- Vývojová vetva: `foundation/underworld-owner-panel`
- Draft PR: https://github.com/tiborferko010-lang/Mafia-empire/pull/4
- Produkčná vetva `main`, produkčná databáza a produkčný Render sa týmto projektom nemenia.

## Serverové systémy

- Účty, profil, postup postavy, peňaženka, účtovná kniha, serverové herné akcie a samostatný tréning schopností a serverové úspechy s jednorazovými odmenami.
- Mestské práce/misie, podniky a príjmy, garáž a vozidlá, nehnuteľnosti a inventár.
- Organizácie, členstvo, pozvánky, rodinný chat, globálny chat s Realtime.
- Priateľstvá, súkromie profilu, rebríček, oznámenia a moderovanie.
- Denné a týždenné kontrakty s jednorazovými odmenami.
- Živé udalosti s časovým oknom registrácie a jednorazovým vyzdvihnutím odmeny.
- Zberateľský trezor s databázovým nálezom po dokončení práce.
- Sezónny vplyv organizácií nad šiestimi štvrťami.
- Serverové checkpointové preteky s kontrolou poradia a času.
- Mestská burza a časované aukcie zberateľských predmetov.

## Panel majiteľa

Majiteľská rola sa overuje z dôveryhodných `app_metadata` na serveri. Majiteľský Edge Function endpoint overuje rolu a privilegované databázové RPC sú vykonateľné iba `service_role`.

Majiteľský panel v testovacej verzii poskytuje:
- roly tímu a individuálne povolenia/zákazy;
- opravy profilov hráčov, moderovanie, súkromné nahlásenia, darovanie meny, nastavenia energie/cooldownu a XP krivky/limitu úrovne;\n- editor schopností s cenou tréningu, XP, cooldownom a maximálnou úrovňou;\n- editor úspechov s podmienkami a jednorazovými odmenami;
- serverové pravidlá chatu: identita odosielateľa, zapnutie/vypnutie odosielania, slow mode a limit dĺžky správy;
- editory katalógov misií, podnikov, vozidiel, nehnuteľností, predmetov a schopností;
- prepínače a editory kontraktov, trezora, pretekárskych tratí, vplyvu štvrtí a burzy;
- tvorbu/publikovanie/ukončenie udalostí, globálne pozastavenie nových registrácií, oznámenia a audit.

Vypnutie katalógovej položky je preferované pred vymazaním, aby sa zachovali historické a vlastnícke väzby. Každá zmena katalógu je validovaná na serveri a auditovaná.

## Manuály

- [Kompletný herný manuál (SK)](./MANUAL_SK.md)
- [Kontrakty](./manuals/01-kontrakty.md)
- [Živé udalosti](./manuals/02-zive-udalosti.md)
- [Zberateľský trezor](./manuals/03-zberatelsky-trezor.md)
- [Vplyv štvrtí](./manuals/04-vplyv-stvrtí.md)
- [Podzemné preteky](./manuals/05-podzemne-preteky.md)
- [Mestská burza a aukcie](./manuals/06-mestska-burza.md)
- [Podpora a nahlásenia](./manuals/07-podpora-a-nahlasenia.md)
- [Schopnosti a tréning](./manuals/08-schopnosti-a-trening.md)
- [Úspechy a odmeny](./manuals/09-uspechy-a-odmeny.md)
- [Architektúra backendu](./BACKEND_ARCHITECTURE.md)
- [Matica práv majiteľa](./OWNER_CONTROL_MATRIX.md)
- [Brány vydania a regresné testy](./RELEASE_AND_REGRESSION_GATES.md)

## Zostávajúce brány pred verejným vydaním

- Plné browser E2E testy registrácie, prihlásenia, chatu, herných akcií a majiteľského panelu na desktopoch aj mobiloch.
- Záťažové a súbežné testy ekonomiky, aukcií, odmien a Realtime.
- Kompletné nastavenie Auth e-mailov/redirect allowlistu a zapnutie ochrany pred uniknutými heslami v Supabase.
- Pokročilé hromadné operácie, plánované oznámenia a priraďovanie nahlásení moderátorom.
- Overený backup/restore postup a bezpečnostná obnova; deštruktívny reset/restore nie je povolený.
- Skutočný 2.5D pohyb po meste, NPC, fyzika jazdy, prítomnosť hráčov a hlasové/video klubové funkcie.

Automatické testy syntaxe, RBAC a serverových pravidiel sú nutné, ale nenahrádzajú tieto vydávacie kontroly. Projekt sa nesmie označiť za verejne hotový, kým všetky kritické brány neprejdú.
