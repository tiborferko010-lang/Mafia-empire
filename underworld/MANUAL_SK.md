# Underworld – kompletný herný manuál

> Stav: pracovný manuál pre samostatný projekt Underworld. Rozlišuje serverové funkcie, lokálne prototypy a navrhnuté rozšírenia. Nič v tomto dokumente nemení produkčnú hru Mafia-empire.

## Samostatné manuály všetkých hlavných systémov a modulov

- [Účet, postava a profil](manuals/10-ucet-postava-a-profil.md)
- [Mesto a štvrte](manuals/11-mesto-a-stvrte.md)
- [Misie a postup](manuals/12-misie-a-postup.md)
- [Podniky a ekonomika](manuals/13-podniky-a-ekonomika.md)
- [Garáž a vozidlá](manuals/14-garaz-a-vozidla.md)
- [Inventár a nehnuteľnosti](manuals/15-inventar-a-nehnutelnosti.md)
- [Rodiny a organizácie](manuals/16-rodiny-a-organizacie.md)
- [Chat a komunita](manuals/17-chat-a-komunita.md)
- [Panel majiteľa a tím](manuals/18-panel-majitela-a-tim.md)
- [Rebríčky a sezóny](manuals/19-rebricky-a-sezony.md)
- [Energia a časovače](manuals/20-energia-a-casovace.md)
- [Denné a týždenné kontrakty](manuals/01-kontrakty.md)
- [Živé udalosti a klubové večery](manuals/02-zive-udalosti.md)
- [Zberateľský trezor](manuals/03-zberatelsky-trezor.md)
- [Vplyv nad štvrťami](manuals/04-vplyv-stvrtí.md)
- [Podzemné preteky](manuals/05-podzemne-preteky.md)
- [Mestská burza a aukcie](manuals/06-mestska-burza.md)
- [Podpora a nahlásenia hráčov](manuals/07-podpora-a-nahlasenia.md)
- [Schopnosti a tréning](manuals/08-schopnosti-a-trening.md)
- [Úspechy a odmeny](manuals/09-uspechy-a-odmeny.md)

## 1. Začiatok a účet
1. Vytvor účet herným menom, e-mailom a heslom alebo sa prihlás.
2. Herné meno má 3–24 znakov: písmená, čísla a podčiarkovník.
3. Ak je potvrdenie e-mailu zapnuté, registrácia čaká na potvrdenie. Zabudnuté heslo sa obnovuje cez odkaz na e-mail.
4. Po prihlásení sa načíta profil, peňaženka, stav postavy a nastavenia sveta.
5. Rola majiteľa sa načíta z dôveryhodných serverových metadát; po zmene roly sa odhlás a znovu prihlás.

## 2. Postava, úroveň a energia
- Postup postavy tvorí úroveň, skúsenosti (XP), rešpekt a energia.
- Energia sa regeneruje samostatne. Akcia má navyše krátky klikací cooldown; tieto mechaniky sa nesmú zamieňať.
- Čísla v hernom rozhraní používajú bodku ako oddeľovač tisícov.
- Profil obsahuje herné meno, motto, životopis a verejné údaje; citlivé údaje nezverejňuj.

## 3. Mapa a mestské štvrte
Mesto Lost Heaven má šesť oblastí:
- **Centrum** – obchod, kontakty a mestské úlohy.
- **Prístav** – logistika, zásielky a pracovné úlohy.
- **Malá Itália** – príbehové kontakty a rodinné zázemie.
- **Priemyselná zóna** – podniky a pracovné príležitosti.
- **Kasíno** – spoločenské a eventové miesto v hernom svete.
- **Predmestie** – bývanie a pokojnejšie aktivity.

Mapa je ilustrovaná 2D vizualizácia, nie plne simulované 2.5D mesto. Kliknutie na bod štvrte však vykoná serverový presun a aktuálna štvrť sa zvýrazní. Presun používa herný cooldown, ale neodoberá energiu. Vypnutie súťaže o vplyv štvrtí neblokuje cestovanie.

## 4. Príbehové misie a mestské práce
- Misie sú príbehová línia; mestské práce sú opakované úlohy.
- Vyber úlohu, skontroluj požiadavky a odmenu, potom ju prijmi.
- Dokončenie musí potvrdiť server, aby sa odmena pripísala do účtu.
- Akcia, ktorá ešte používa lokálny demo stav, nie je skutočným serverovým postupom.

## 5. Podniky a ekonomika
- Podniky predstavujú dlhodobú investíciu a zdroj príjmu.
- Pred nákupom skontroluj cenu a dostupný zostatok.
- Hotovosť a kredity sú oddelené meny.
- Serverové transakcie zapisujú zmeny do účtovnej knihy; lokálne ukážkové zostatky nepovažuj za reálne.

## 6. Garáž a vozidlá
- Garáž slúži na prehľad vozidiel a výber aktívneho vozidla.
- Vlastníctvo a aktívne vozidlo musia byť potvrdené serverom.
- Zatiaľ sa nesmie predpokladať plnohodnotná jazda v otvorenom meste.

## 7. Nehnuteľnosti
- Nehnuteľnosti predstavujú bývanie a potenciálny pasívny príjem.
- Pred nákupom skontroluj cenu a výnos.
- Vlastníctvo a výplaty majú byť serverové; ukážkové prvky označené ako demo nie sú produkčné transakcie.

## 8. Inventár
- Inventár zhromažďuje predmety postavy.
- Katalóg predmetov určuje dostupné položky; vlastné množstvá sa musia načítavať z účtu.
- Predmety nepoužívaj ani nepredávaj, ak rozhranie výslovne nepotvrdzuje serverovú operáciu.

## 9. Rodina / organizácia
- Hráč môže vytvoriť organizáciu alebo sa pridať cez pozvánku.
- Členstvo a roly sú uložené na serveri.
- Vedúci organizácie spravuje členov v rámci svojich oprávnení.
- Pozvánky a zmeny členstva majú byť auditované a chránené proti prevzatiu cudzieho účtu.

## 10. Chat
- Miestnosti: globálna, rodinná, obchodná a pomoc.
- Správy sa odosielajú pod identitou prihláseného profilu; meno odosielateľa určuje server.
- Rešpektuj pravidlá komunity. Server určuje identitu odosielateľa, čas správy, limit dĺžky a prípadný slow mode. Majiteľ môže vypnúť odosielanie bez skrytia histórie.

## 11. Rebríček, profil a vzťahy
- Rebríček porovnáva rešpekt, úroveň a XP.
- Profil umožňuje predstaviť postavu.
- Priateľstvá a súperstvá sú herné vzťahy; posielaj žiadosti korektne a rešpektuj súkromie hráčov.

## 12. Časovače a väzenie
- Časovače zobrazujú regeneráciu energie, príjem podnikov a prípadné väzenské obmedzenia.
- Väzenský čas musí byť autoritatívne vypočítaný serverom.
- Nulový klikací cooldown neznamená odstránenie energie.

## 13. Oznámenia a svetové udalosti
- Oznámenia informujú hráčov o zmenách a novinkách.
- Svetové udalosti majú názov, popis, začiatok, koniec a stav koncept/publikované/ukončené.
- Majiteľ vytvára koncept, skontroluje čas a obsah a následne ho publikuje.

## 14. Panel majiteľa
Panel je dostupný iba účtu s rolou owner. Každý privilegovaný príkaz sa overuje na serveri.
- **Tím a roly:** priraď zástupcu majiteľa, administrátora alebo moderátora. Rolu owner nemožno delegovať.
- **Individuálne oprávnenia:** povoľ alebo zakáž správu hráčov (mute/ban) a moderovanie chatu (mute). Zákaz má prednosť; ostatné citlivé akcie zostávajú iba majiteľské.
- **Ekonomika:** pripíš hráčovi hotovosť alebo kredity s dôvodom; transakcia sa zapíše do účtovnej knihy a auditu.
- **Správa hráčov a profilov:** vyhľadaj hráča, oprav zobrazované meno, životopis, mesto, povolanie, motto alebo súkromie profilu. Používateľské meno a prihlasovacie údaje sa nemenia.
- **Moderovanie:** mute alebo ban s dôvodom a časovým limitom; zrušenie obmedzení.
- **Chat – pravidlá:** zapni/vypni odosielanie, nastav slow mode 0–60 sekúnd a maximálnu dĺžku správy 1–300 znakov. Server kontroluje limity aj pri súbežných požiadavkách.
- **Nastavenia sveta:** nastav klikací cooldown 0–60 sekúnd, regeneráciu a maximum energie, XP potrebné na úroveň a maximálnu úroveň hráča. Zmena XP krivky sa používa pri odmenách z misií, kontraktov, udalostí a pretekov. Energia zostáva zachovaná.
- **Oznámenia:** publikuj správu, pripni ju alebo nastav expiraciu.
- **Udalosti:** vytvor koncept, publikuj ho alebo ukonči. Globálnym prepínačom môžeš pozastaviť nové registrácie; hráči, ktorí sa už prihlásili, si môžu vyzdvihnúť platné odmeny.
- **Katalógy hry:** upravuj misie, podniky, vozidlá, nehnuteľnosti, predmety a schopnosti. ID existujúcej položky sa nemení; položku vypni namiesto vymazania, aby sa zachovali vlastnícke a historické väzby.
- **Nové moduly:** nastavuj kontrakty, zberateľský trezor, trate, vplyv štvrtí, burzu a udalosti v príslušných kartách majiteľského panelu. Pri každej zmene sa kontroluje rozsah hodnôt a zapisuje audit.
- **Audit:** skontroluj posledné citlivé operácie.

Majiteľské práva nikdy nevkladaj do používateľských metadát, lokálneho úložiska ani klientského prepínača. Oprávnenie sa overuje na serveri.

## 15. Nové moduly

### A. Denné a týždenné kontrakty
**Stav: implementovaný serverový modul v testovacej verzii.**

- V hre je samostatná položka **Kontrakty** s dennými a týždennými cieľmi.
- Aktuálne ciele sledujú počet skutočne dokončených mestských prác: 1, 3 alebo 5 denne; 10 alebo 25 týždenne.
- Denné obdobie sa obnovuje o 00:00 UTC, týždenné v pondelok o 00:00 UTC.
- Progres sa počíta zo serverových záznamov dokončených misií, nie z údajov poslaných prehliadačom.
- Odmena zahŕňa hotovosť, XP a rešpekt. Vyzdvihnutie je transakčné a unikátny záznam bráni opakovanému získaniu tej istej odmeny v období.
- Majiteľ v paneli nastavuje globálne zapnutie modulu, denné/týždenné vetvy, názvy, popisy, ciele, odmeny a dostupnosť jednotlivých kontraktov.
- Každá zmena majiteľa sa zapisuje do auditu. Zmeny konfigurácie platia okamžite; už vyzdvihnuté odmeny sa spätne nemenia.
- Časové pásmo je zatiaľ pevne UTC. Vlastné časové pásmo a iné typy cieľov budú ďalšie rozšírenie.


### B. Podzemné preteky
**Stav: serverové checkpointové časovky sú implementované v testovacej verzii.**

- V hre je položka **Preteky** s tromi traťami: Prístavný šprint, Priemyselný okruh a Nočný okruh kasína.
- Hráč odštartuje pokus a postupne prechádza checkpointy v správnom poradí.
- Čas meria databázový server. Každý checkpoint má minimálny čas a celý pokus má maximálny časový limit; klient neposiela dôveryhodný výsledný čas.
- Po dokončení posledného checkpointu server vyplatí hotovosť, XP a rešpekt a uloží čas do rebríčka.
- Rozbehnutý pokus možno zrušiť. Jeden hráč môže mať naraz iba jeden aktívny pokus.
- Majiteľ zapína/vypína preteky, upravuje trate, počet checkpointov, minimálne časy, limit pokusu a odmeny. Trať nemožno meniť, kým na nej niekto preteká.
- **Toto je checkpointová časovka, nie hotový voľný 3D jazdný simulátor.** Otvorené jazdenie a fyzikálny model vozidiel zostávajú ďalšou etapou.


### C. Zberateľský trezor
**Stav: serverový album a náhodné nálezy pri dokončení mestských prác sú implementované v testovacej verzii.**

- V hre je samostatná položka **Trezor** so zoznamom šiestich zberateľských predmetov a stavom objavenia.
- Po úspešnom dokončení mestskej práce server vykoná náhodný hod podľa percentuálnej šance nastavenej majiteľom.
- Ak padne nález, databázový trigger vyberie jeden aktívny predmet podľa jeho váhy. Klient nemôže poslať vlastný výsledok ani si predmet pridať.
- Duplikáty zvyšujú počet kusov v zbierke. Každý nález je naviazaný na konkrétnu dokončenú misiu, takže opakované spracovanie tej istej misie nevytvorí ďalší predmet.
- Majiteľ zapína/vypína trezor, nastavuje celkovú šancu na nález a upravuje katalóg: názov, popis, vzácnosť, váhu a dostupnosť.
- Zmeny katalógu a nastavení sa zapisujú do auditu. Neexistujú platené náhodné balíčky.


### D. Mestská burza a aukcie
**Stav: serverový trh s pevnou cenou a časovanými aukciami je implementovaný v testovacej verzii.**

- Hráči môžu vystaviť zberateľské predmety z vlastného Trezora za pevnú cenu alebo ako aukciu.
- Pri vystavení sa predmet presunie do úschovy ponuky. Predávajúci ho nemôže medzitým použiť ani predať inde.
- Pri pevnej cene sa nákup, prevod hotovosti, poplatok a doručenie predmetu vykonajú v jednej serverovej transakcii.
- Aukčné príhozy sú serverovo kontrolované; hotovosť najvyššieho príjemcu je rezervovaná. Pri prebití sa predchádzajúca suma vráti.
- Po skončení aukcie môže ktorýkoľvek hráč vyhodnotiť výsledok. Víťaz dostane predmet, predávajúci výnos po poplatku; aukcia bez príhozu vráti predmet predávajúcemu.
- Ponuku možno zrušiť, ak na aukciu ešte nikto neprihodil. Vlastné ponuky nemožno kupovať ani prebíjať.
- Majiteľ nastavuje zapnutie burzy, percentuálny poplatok, limit aktívnych ponúk na hráča a minimálny aukčný príhoz.
- Burza obchoduje iba herné zberateľské predmety. Nepracuje s reálnymi peniazmi ani s hazardnými vkladmi.


### E. Vplyv nad štvrťami
**Stav: serverový sezónny rebríček a bodovanie rodín sú implementované v testovacej verzii.**

- Hra zobrazuje šesť štvrtí: Centrum, Prístav, Malá Itália, Priemyselná zóna, Kasíno a Predmestie.
- Hráč si môže zmeniť aktuálnu štvrť priamo na mape alebo v prehľade štvrtí. Presun rešpektuje spoločný klikací cooldown, ale neodoberá energiu a funguje aj vtedy, keď majiteľ vypne bodovaciu súťaž.
- Keď člen rodiny dokončí mestskú prácu, server pripočíta nastavený počet bodov jeho rodine v aktuálnej štvrti.
- Bodovanie sa zapisuje k sezóne a ku konkrétnej misii; opakované spracovanie tej istej misie body nepridá druhýkrát.
- Rebríček zobrazuje rodiny zoradené podľa bodov v každej štvrti. Hráč bez rodiny môže štvrte navštevovať, ale jeho práce sa do rodinného rebríčka nezapočítajú.
- Majiteľ zapína/vypína súťaž, nastavuje body za prácu a začiatok/koniec sezóny. Nová sezóna vytvorí nový rebríček bez vymazania starej histórie.
- Zmeny nastavení sa zapisujú do auditu.


### F. Klubové večery a živé udalosti
**Stav: serverový kalendár, registrácia a jednorazové odmeny sú implementované v testovacej verzii.**

- Hra má položku **Udalosti**, ktorá zobrazuje publikované udalosti a tvoju registráciu.
- Registrácia je otvorená počas časového okna udalosti. Pred začiatkom a po skončení sa už nemožno registrovať.
- Odmenu možno vyzdvihnúť až po skončení udalosti a iba vtedy, ak sa hráč počas nej registroval.
- Odmeny sú hotovosť, XP a rešpekt; server kontroluje povolené limity a vyplatí ich len raz.
- Majiteľ vytvára koncept, nastavuje začiatok, koniec a odmeny, následne udalosť publikuje alebo ukončí.
- Registrácie a vyzdvihnutia sú uložené v databáze; zostatok hotovosti sa zapisuje aj do účtovnej knihy.
- Zatiaľ nejde o hlasový/video klub ani automatické turnajové minihry. Tie budú samostatné rozšírenia.


## 16. Bezpečnosť a férovosť
- Nikdy nezdieľaj heslo ani prihlasovacie odkazy.
- Majiteľské operácie musia byť serverovo overené a auditované.
- Ekonomika, XP, predmety, preteky a odmeny sa nesmú dôverovať klientovi.
- Každý nový modul potrebuje testy RLS, oprávnení, opakovaných požiadaviek, súbežných transakcií a hraničných hodnôt.
- Zmeny nového Underworld projektu sa držia oddelene od produkčnej hry.

## Podrobné manuály jednotlivých modulov

- [01 – Kontrakty](manuals/01-kontrakty.md)
- [02 – Živé udalosti](manuals/02-zive-udalosti.md)
- [03 – Zberateľský trezor](manuals/03-zberatelsky-trezor.md)
- [04 – Vplyv štvrtí a cestovanie](manuals/04-vplyv-stvrtí.md)
- [05 – Podzemné preteky](manuals/05-podzemne-preteky.md)
- [06 – Mestská burza a aukcie](manuals/06-mestska-burza.md)
- [07 – Podpora a nahlásenia](manuals/07-podpora-a-nahlasenia.md)
- [08 – Schopnosti a tréning](manuals/08-schopnosti-a-trening.md)
- [09 – Úspechy a odmeny](manuals/09-uspechy-a-odmeny.md)
- [10 – Účet, postava a profil](manuals/10-ucet-postava-a-profil.md)
- [11 – Mesto a štvrte](manuals/11-mesto-a-stvrte.md)
- [12 – Misie a postup](manuals/12-misie-a-postup.md)
- [13 – Podniky a ekonomika](manuals/13-podniky-a-ekonomika.md)
- [14 – Garáž a vozidlá](manuals/14-garaz-a-vozidla.md)
- [15 – Inventár a nehnuteľnosti](manuals/15-inventar-a-nehnutelnosti.md)
- [16 – Rodiny a organizácie](manuals/16-rodiny-a-organizacie.md)
- [17 – Chat a komunita](manuals/17-chat-a-komunita.md)
- [18 – Panel majiteľa a tím](manuals/18-panel-majitela-a-tim.md)
- [19 – Rebríčky a sezóny](manuals/19-rebricky-a-sezony.md)
- [20 – Energia a časovače](manuals/20-energia-a-casovace.md)

## 17. Stav implementácie
- **Serverové základy:** autentifikácia, profily, peňaženka, stav hráča, misie/ekonomické akcie, organizácie, garážové/majetkové/inventárové akcie a majiteľské operácie – podľa konkrétneho modulu.
- **Serverové moduly v testovacej verzii:** denné/týždenné kontrakty, živé udalosti, zberateľský trezor, mestská burza a aukcie, sezónny vplyv rodín, cestovanie medzi štvrťami, checkpointové preteky, hlásenia hráčov, tréning schopností a úspechy.
- **Ekonomika a férovosť:** preteky počítajú bonus Jazdy; burza počíta zľavu Vyjednávania a blokuje vlastné nákupy/príhozy. Odmeny úspechov sú jednorazové a auditované. Hlásenia majú serverové limity a audit.
- **Chat:** server overuje odosielateľa, čas a slow mode. Automatický browser smoke test overuje písanie a zobrazenie správy na desktope aj mobile; plný test prihlásenia a reálneho multiplayer chatu ešte treba doplniť.
- **Panel majiteľa:** spravuje aktuálne serverové katalógy, odmeny, udalosti, ekonomické limity, chatové pravidlá, hlásenia, XP a cooldown. Delegované oprávnenia sú zatiaľ iba správa hráčov a moderovanie chatu; ostatné citlivé akcie sú majiteľské.
- **Prototyp / treba ďalej overiť:** mapa je ilustrovaná 2D vizualizácia so serverovým presunom, nie plne simulované 2.5D mesto. Záznam volaní nie je reálne audio/video. Niektoré vizuálne stránky a lokálne ukážkové prvky ešte potrebujú plné browser E2E.
- **Mestská burza a aukcie:** serverový modul s úschovou predmetov, rezerváciou príhozov, vysporiadaním aukcie a majiteľskými limitmi; pred verejným spustením potrebuje záťažové a súbežné transakčné testy.
- Automatické unit/syntax/RBAC a chat browser smoke testy nenahrádzajú kompletné login/owner E2E, multiplayer, záťažové a nezávislé bezpečnostné testy.
