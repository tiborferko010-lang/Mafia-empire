# Manuál: Schopnosti a tréning

## Hráč

1. Otvor sekciu **Schopnosti**.
2. Vyber schopnosť: Jazda, Charizma, Výdrž, Mechanika alebo Vyjednávanie.
3. Skontroluj cenu, XP za tréning, aktuálnu úroveň a čas, kedy bude ďalší tréning dostupný.
4. Stlač **Trénovať**. Hotovosť sa odpočíta a XP sa pripíšu na serveri.
5. Úroveň sa vypočíta podľa globálnej XP krivky a maximálnej úrovne konkrétnej schopnosti.

Tréning neodoberá energiu. Každá schopnosť má vlastný časový limit; zmena hodín v prehliadači ho neobíde.

## Majiteľ

V paneli majiteľa otvor **Editor schopností**.

- Vytvor alebo uprav schopnosť: ID, názov, opis, cenu, XP za tréning, prestávku a maximálnu úroveň.
- Vypni schopnosť bez vymazania existujúcich hráčskych úrovní.
- Globálnu XP krivku a celkový limit hráča nastav v **Nastaveniach sveta**.
- Každá zmena katalógu je validovaná a zapísaná do auditu.

## Serverové pravidlá

- Tréning zamyká hráčsky záznam schopnosti a peňaženku v jednej transakcii.
- Cena sa zapíše do účtovnej knihy.
- Cooldown a maximálna úroveň sa kontrolujú podľa databázového času a katalógu.
- Klient neposiela dôveryhodnú cenu, XP, úroveň ani čas posledného tréningu.
- Energia zostáva oddelená od tréningu.

## Obmedzenia

Schopnosti zatiaľ slúžia na samostatný postup. Ich bonusy ešte nie sú napojené na všetky misie, vozidlá a obchodné výpočty.
