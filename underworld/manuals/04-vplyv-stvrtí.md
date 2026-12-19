# Manuál: Vplyv nad štvrťami

## Hráč

1. Otvor **Vplyv**.
2. Prezri šesť štvrtí: Centrum, Prístav, Malá Itália, Priemyselná zóna, Kasíno a Predmestie.
3. Presuň sa do štvrte, v ktorej chceš vykonávať mestské práce. Presun funguje aj kliknutím na príslušný pin na hlavnej mape mesta.
4. Dokončená práca člena rodiny pridá body jeho organizácii v aktuálnej štvrti.
5. Rebríček zobrazuje rodiny zoradené podľa bodov v aktuálnej sezóne.

Presun používa spoločný klikací cooldown, ale neodoberá energiu. Vypnutie súťaže majiteľom vypne iba bodovanie a rebríček; cestovanie medzi štvrťami zostáva dostupné. Aktuálna štvrť sa po prihlásení načíta zo servera a zvýrazní sa aj na mape. Hráč bez rodiny môže štvrte navštevovať, no jeho práce sa do rodinného rebríčka nezapočítajú.

## Majiteľ

V paneli majiteľa otvor **Vplyv štvrtí – nastavenie sezóny**.

- Zapni alebo vypni súťaž.
- Nastav počet bodov za dokončenú mestskú prácu.
- Nastav začiatok a koniec sezóny.
- Nový začiatok sezóny vytvorí nový rebríček; staršie výsledky sa nemažú.
- Zmena nastavení sa zapisuje do auditu.

## Serverové pravidlá

- Body sa prideľujú databázovým triggerom pri dokončení misie.
- Bodovanie sa viaže na rodinu, aktuálnu štvrť a sezónu.
- Každá misia môže prispieť iba raz.
- Klient nemôže poslať vlastný počet bodov ani organizáciu.

## Obmedzenia

Vplyv je sezónny rebríček rodín. Zatiaľ neposkytuje bonusové budovy, daňové výnosy ani územné súboje.
