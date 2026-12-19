alter table public.world_settings
 add column if not exists world_info_text text not null default 'Vitaj v Lost Heaven. Buduj svoju postavu, objavuj štvrte, rozvíjaj podniky, spoznávaj hráčov a vytváraj vlastný príbeh.' check(char_length(world_info_text)<=5000),
 add column if not exists rules_text text not null default 'Rešpektuj ostatných hráčov. Zákaz obchádzania pravidiel a zneužívania chýb. Rozhodnutia tímu musia mať uvedený dôvod. Chráň svoje prihlasovacie údaje.' check(char_length(rules_text)<=5000);
