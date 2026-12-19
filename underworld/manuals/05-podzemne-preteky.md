# Manuál: Podzemné preteky

## Hráč

1. Otvor **Preteky** a vyber jednu z dostupných tratí.
2. Stlač **Odštartovať**.
3. Prechádzaj checkpointy v poradí. Po každom potvrdení musí uplynúť minimálny čas trate.
4. Po poslednom checkpointe server uzavrie pokus, vypočíta čas a pripíše odmenu.
5. Rozbehnutý pokus môžeš zrušiť. Jeden hráč môže mať naraz iba jeden aktívny pokus.

Dostupné ukážkové trate: Prístavný šprint, Priemyselný okruh a Nočný okruh kasína.

## Majiteľ

V paneli majiteľa otvor **Podzemné preteky – nastavenia** a **Editor pretekárskych tratí**.

- Zapni alebo vypni preteky.
- Nastav ID, názov, štvrť a opis trate.
- Nastav počet checkpointov, minimálny čas na checkpoint a maximálny čas celého pokusu.
- Nastav hotovosť, XP a rešpekt za dokončenie.
- Trať nemožno upraviť, kým na nej existuje aktívny pokus.
- Vypnutie modulu nezablokuje dokončenie alebo zrušenie už rozbehnutého pokusu.

## Serverové pravidlá

- Čas a poradie checkpointov kontroluje server.
- Príliš rýchly checkpoint je odmietnutý.
- Počet checkpointov a odmeny sa načítavajú z databázového katalógu.
- Odmena sa pripíše iba pri úspešnom dokončení posledného checkpointu.
- Rebríček používa serverom uložené časy.
- Schopnosť **Jazda** zvyšuje hotovostnú a XP odmenu podľa pravidiel majiteľa; predvolene je to 1 % za úroveň, najviac 20 %. Majiteľ môže bonus globálne vypnúť alebo zmeniť jeho rast a strop.

## Obmedzenia

Ide o serverovú checkpointovú časovku, nie o hotový voľný 3D jazdný simulátor s fyzikou vozidiel.
