# Manuál: Zberateľský trezor

## Hráč

1. Otvor **Trezor**.
2. Prehliadaj dostupné predmety, ich vzácnosť a počet kusov.
3. Dokonči mestskú prácu. Server nezávisle vykoná náhodný hod podľa nastavenia majiteľa.
4. Ak predmet padne, zobrazí sa potvrdenie a počet kusov v albume sa zvýši.
5. Duplikáty sa počítajú; nález nie je možné poslať z prehliadača.

## Majiteľ

V paneli majiteľa otvor **Zberateľský trezor – nastavenia** a **Katalóg zberateľských predmetov**.

- Zapni alebo vypni modul.
- Nastav celkovú percentuálnu šancu na nález od 0 do 100.
- Vytvor alebo uprav predmet: ID, názov, popis, vzácnosť, váhu pri náhodnom výbere a dostupnosť.
- Váha určuje pomer výberu medzi aktívnymi predmetmi, nie samostatnú percentuálnu šancu.
- Každá zmena sa zapisuje do auditu.

## Serverové pravidlá

- Predmet sa môže udeliť iba pri prechode konkrétnej misie do stavu dokončená.
- Jedna misia môže vytvoriť najviac jeden nález, aj keby sa jej stav neskôr znovu spracoval.
- Inventár sa aktualizuje v databázovom trigri, klient nemá právo pridávať predmety.
- Vypnutý predmet sa hráčom nezobrazuje a nemôže padnúť.

## Obmedzenia

Trezor je zbierka a počítanie duplikátov. Zatiaľ neobsahuje platené náhodné balíčky ani výmenu kompletných sérií za kozmetické odmeny.
