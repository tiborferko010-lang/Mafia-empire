# Manuál: Panel majiteľa a tím

## Prihlásenie majiteľa
- Majiteľská rola sa odvodzuje z dôveryhodných Supabase app_metadata, nie z formulára v prehliadači.
- Po pridelení roly sa odhlás a znovu prihlás, aby sa obnovili session claims.
- Len majiteľ môže meniť roly, individuálne oprávnenia a owner-only nastavenia.
- Delegovateľné oprávnenia sú zatiaľ správa hráčov (mute/ban) a moderovanie chatu (mute); ostatné citlivé akcie zostávajú iba majiteľské.
- V karte **Schopnosti – bonusy a vyváženie** majiteľ globálne zapína/vypína bonusy Jazdy a Vyjednávania a nastavuje rast aj strop.
- V karte **Rodiny a organizácie** môže upraviť, pozastaviť/obnoviť rodinu, odobrať člena alebo previesť vedenie; každá zmena vyžaduje dôvod a audit.

## Hlavné nástroje
- Tím, roly a individuálne povolenia/zákazy.
- Hráči, profily, moderovanie a súkromné nahlásenia.
- Peňaženky, katalógy misií/podnikov/vozidiel/nehnuteľností/predmetov.
- Schopnosti, úspechy a odmeny.
- Energia, cooldown, XP krivka, chat, udalosti a nastavenia nových modulov.
- Oznámenia, audit a manuály.

## Bezpečnosť
- UI viditeľnosť nie je autorizácia; každý zápis overuje server.
- Nebezpečné operácie, zálohy/obnova a hromadné zásahy ešte nie sú plne implementované.
