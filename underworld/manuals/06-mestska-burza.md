# Manuál: Mestská burza a aukcie

## Hráč

1. Otvor **Burza**.
2. V časti Vystaviť predmet vyber predmet z Trezora, počet kusov, typ ponuky, cenu a trvanie.
3. Pri pevnej cene môže iný hráč predmet okamžite kúpiť.
4. Pri aukcii hráči prihadzujú. Nový príhoz musí prekročiť aktuálny príhoz o minimálny krok.
5. Po skončení aukcie môže ktorýkoľvek hráč stlačiť **Vyhodnotiť aukciu**.
6. Ponuku bez príhozu možno zrušiť; predmet sa vráti predávajúcemu.

## Majiteľ

V paneli majiteľa otvor **Mestská burza – nastavenia**.

- Zapni alebo vypni burzu.
- Nastav percentuálny poplatok (0–20 %).
- Nastav limit aktívnych ponúk na hráča.
- Nastav minimálny aukčný príhoz.
- Schopnosť **Vyjednávanie** znižuje poplatok predávajúceho podľa pravidiel majiteľa; predvolene o 0,1 percentuálneho bodu za úroveň, najviac o 2 body. Majiteľ môže bonus globálne vypnúť alebo zmeniť jeho rast a strop; efektívny poplatok sa zobrazuje pri ponuke.
- Zmeny sa zapisujú do auditu.

## Serverové pravidlá

- Pri vystavení sa predmet presunie do úschovy ponuky a odpočíta z inventára predávajúceho.
- Pri pevnom nákupe sa peniaze a predmet prevedú v jednej transakcii.
- Aukčný príhoz sa odpočíta z peňaženky. Pri prebití sa predchádzajúca suma vráti.
- Po skončení aukcie víťaz dostane predmet a predávajúci dostane výnos po poplatku.
- Vlastnú ponuku nemožno kúpiť ani prebiť.
- Predávajúci nemôže zrušiť aukciu, na ktorú už niekto prihodil.
- Aukcia bez príhozu vráti predmet predávajúcemu.

## Obmedzenia

Burza obchoduje iba zberateľské predmety. Nepracuje s reálnymi peniazmi. Vyhodnotenie aukcie je momentálne manuálne tlačidlom po skončení, nie automatickým plánovačom.
