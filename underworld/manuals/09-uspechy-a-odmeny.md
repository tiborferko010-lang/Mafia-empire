# Manuál: Úspechy a odmeny

## Hráč

1. Otvor sekciu **Úspechy**.
2. Každý úspech zobrazuje cieľ, tvoj aktuálny postup a odmenu.
3. Postup sa počíta zo serverových záznamov: dokončené práce, vlastnené podniky, nájdené predmety, dokončené preteky, vyzdvihnuté udalosti, súčet úrovní schopností alebo hráčska úroveň.
4. Keď dosiahneš cieľ, tlačidlo **Vyzdvihnúť odmenu** sa sprístupní.
5. Odmenu môžeš vyzdvihnúť iba raz. Hotovosť sa zapíše do účtovnej knihy a XP/rešpekt sa pripíšu na profil.

## Majiteľ

V paneli majiteľa otvor **Editor úspechov**.

- Vytvor alebo uprav ID, názov a opis úspechu.
- Vyber jednu zo serverových podmienok a nastav cieľ.
- Nastav hotovosť, XP a rešpekt za splnenie.
- Úspech môžeš vypnúť bez vymazania už vyzdvihnutých odmien.
- Zmeny katalógu sa validujú a zapisujú do auditu.

## Serverové pravidlá

- Klient neposiela dôveryhodný postup ani výsledok.
- Každá podmienka sa prepočíta z databázových záznamov pri načítaní aj pri vyzdvihnutí.
- Odmena a záznam o vyzdvihnutí sa uložia v jednej transakcii.
- Opakované alebo súbežné vyzdvihnutie nevytvorí druhú odmenu.

## Obmedzenia

Katalóg aktuálne podporuje uvedených sedem typov podmienok. Ďalšie príbehové, sociálne a sezónne úspechy možno doplniť cez rozšírenie serverového výpočtu.
