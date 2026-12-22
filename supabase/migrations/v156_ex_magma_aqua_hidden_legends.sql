-- EX Team Magma vs Team Aqua (ex4, March 2004) and EX Hidden Legends (ex5, June 2004): the next two EX sets after
-- EX Dragon (v130).
--
-- EX Team Magma vs Team Aqua: 95 cards and two secret rares. 12 holo rares (1-12, the Team Aqua and Team Magma
-- Pokemon, Kyogre and Groudon among them), 11 rares, 32 uncommons, 32 commons, Double Rainbow Energy (88, a rare),
-- seven Pokemon-ex (89-95: Blaziken ex, Cradily ex, Entei ex, Raikou ex, Sceptile ex, Suicune ex, Swampert ex), and
-- Absol and Jirachi past the printed number (96-97) as secret rares.
-- EX Hidden Legends: 101 cards and one secret rare. 15 holo rares (1-15), 12 rares, 33 uncommons, 32 commons, nine
-- Pokemon-ex (93-101: Groudon ex, Kyogre ex, Metagross ex, the three Regis ex...), and Groudon past the printed
-- number (102) as a secret rare.
--
-- Both open as EX Dragon does: nine cards a pack (5 commons, 2 uncommons, the reverse holo and the rare slot), the ex
-- are holos (H, named '... ex') so a holo pull is a Pokemon-ex one time in four (v106), a reverse holo in every pack
-- (v125), and a secret rare (S) its 2% chance. No open_pack change. Rarities are pokemontcg.io's.
--
-- Reverse holos (rarity V, numbered '<number>_rh', as v125): every card but the Pokemon-ex and the secret rares, as
-- TCGplayer lists them: EX Team Magma vs Team Aqua 1-88, EX Hidden Legends 1-92. (TCGplayer has no reverse for
-- Team Magma vs Team Aqua's Squirtle, 46; it was printed, as every other card 1-88 was, so it's in.) Names come from
-- the cards they reverse.
--
-- Card types for the binder's filters (v133) are set here, from pokemontcg.io: these two sets print dual types (the
-- Team Aqua and Team Magma holos are Darkness and their own type; Hidden Legends' Jirachi and Metagross are Psychic and
-- Metal, Dark Celebi Grass and Darkness). A reverse holo takes its card's.
--
-- Art from pokemontcg.io at /cards/ex4-<number>.webp and /cards/ex5-<number>.webp (image_url is a generated
-- column); the reverses are the card's art with a silver prism foil laid around the picture window, as EX Dragon's.
-- Wrappers through scripts/import-pack-art.mjs: Team Magma vs Team Aqua's Sharpedo, Hidden Legends' Metagross. Sorted
-- after Fantasy Wonderland (112).
--
-- Not stocked: the packs are active so the sets show up in /admin/vvm, and vending_set_info starts at 0 of 0 to keep
-- them out of the machine until someone sets a quantity there.
--
-- Needs v125 (reverse holos), v130 (nine-card packs) and v133 (card types). Safe to re-run.

-- set|number|rarity|name|types: a letter a type (G Grass, R Fire, W Water, L Lightning, P Psychic, F Fighting,
-- C Colorless, D Darkness, M Metal), two for a dual-type Pokemon; T a Trainer, E an Energy.
insert into public.vending_cards (set_code, number, name, rarity, kind, types)
select parts[1], parts[2], parts[4], parts[3]::char(1),
       case parts[5] when 'T' then 'trainer' when 'E' then 'energy' else 'pokemon' end,
       case when parts[5] in ('T', 'E') then null else
         array(select case substr(parts[5], i, 1) when 'G' then 'Grass' when 'R' then 'Fire' when 'W' then 'Water'
                        when 'L' then 'Lightning' when 'P' then 'Psychic' when 'F' then 'Fighting'
                        when 'C' then 'Colorless' when 'D' then 'Darkness' when 'M' then 'Metal' end
                 from generate_series(1, length(parts[5])) as i order by i) end
  from (select string_to_array(btrim(line, E' \t\r'), '|') as parts
          from unnest(string_to_array($cards$
ex4|1|H|Team Aqua's Cacturne|GD
ex4|2|H|Team Aqua's Crawdaunt|WD
ex4|3|H|Team Aqua's Kyogre|WD
ex4|4|H|Team Aqua's Manectric|LD
ex4|5|H|Team Aqua's Sharpedo|WD
ex4|6|H|Team Aqua's Walrein|WD
ex4|7|H|Team Magma's Aggron|FD
ex4|8|H|Team Magma's Claydol|PD
ex4|9|H|Team Magma's Groudon|FD
ex4|10|H|Team Magma's Houndoom|RD
ex4|11|H|Team Magma's Rhydon|FD
ex4|12|H|Team Magma's Torkoal|RD
ex4|13|R|Raichu|L
ex4|14|R|Team Aqua's Crawdaunt|W
ex4|15|R|Team Aqua's Mightyena|D
ex4|16|R|Team Aqua's Sealeo|W
ex4|17|R|Team Aqua's Seviper|G
ex4|18|R|Team Aqua's Sharpedo|W
ex4|19|R|Team Magma's Camerupt|R
ex4|20|R|Team Magma's Lairon|F
ex4|21|R|Team Magma's Mightyena|D
ex4|22|R|Team Magma's Rhydon|F
ex4|23|R|Team Magma's Zangoose|C
ex4|24|U|Team Aqua's Cacnea|GD
ex4|25|U|Team Aqua's Carvanha|W
ex4|26|U|Team Aqua's Corphish|W
ex4|27|U|Team Aqua's Electrike|L
ex4|28|U|Team Aqua's Lanturn|L
ex4|29|U|Team Aqua's Manectric|L
ex4|30|U|Team Aqua's Mightyena|D
ex4|31|U|Team Aqua's Sealeo|W
ex4|32|U|Team Magma's Baltoy|P
ex4|33|U|Team Magma's Claydol|F
ex4|34|U|Team Magma's Houndoom|R
ex4|35|U|Team Magma's Houndour|R
ex4|36|U|Team Magma's Lairon|F
ex4|37|U|Team Magma's Mightyena|D
ex4|38|U|Team Magma's Rhyhorn|F
ex4|39|C|Bulbasaur|G
ex4|40|C|Cubone|F
ex4|41|C|Jigglypuff|C
ex4|42|C|Meowth|C
ex4|43|C|Pikachu|L
ex4|44|C|Psyduck|W
ex4|45|C|Slowpoke|P
ex4|46|C|Squirtle|W
ex4|47|C|Team Aqua's Carvanha|W
ex4|48|C|Team Aqua's Carvanha|W
ex4|49|C|Team Aqua's Chinchou|L
ex4|50|C|Team Aqua's Corphish|W
ex4|51|C|Team Aqua's Corphish|W
ex4|52|C|Team Aqua's Electrike|L
ex4|53|C|Team Aqua's Electrike|L
ex4|54|C|Team Aqua's Poochyena|D
ex4|55|C|Team Aqua's Poochyena|D
ex4|56|C|Team Aqua's Spheal|W
ex4|57|C|Team Aqua's Spheal|W
ex4|58|C|Team Magma's Aron|F
ex4|59|C|Team Magma's Aron|F
ex4|60|C|Team Magma's Baltoy|F
ex4|61|C|Team Magma's Baltoy|F
ex4|62|C|Team Magma's Houndour|R
ex4|63|C|Team Magma's Houndour|R
ex4|64|C|Team Magma's Numel|R
ex4|65|C|Team Magma's Poochyena|D
ex4|66|C|Team Magma's Poochyena|D
ex4|67|C|Team Magma's Rhyhorn|F
ex4|68|C|Team Magma's Rhyhorn|F
ex4|69|C|Team Aqua Schemer|T
ex4|70|C|Team Magma Schemer|T
ex4|71|U|Archie|T
ex4|72|U|Dual Ball|T
ex4|73|U|Maxie|T
ex4|74|U|Strength Charm|T
ex4|75|U|Team Aqua Ball|T
ex4|76|U|Team Aqua Belt|T
ex4|77|U|Team Aqua Conspirator|T
ex4|78|U|Team Aqua Hideout|T
ex4|79|U|Team Aqua Technical Machine 01|T
ex4|80|U|Team Magma Ball|T
ex4|81|U|Team Magma Belt|T
ex4|82|U|Team Magma Conspirator|T
ex4|83|U|Team Magma Hideout|T
ex4|84|U|Team Magma Technical Machine 01|T
ex4|85|U|Warp Point|T
ex4|86|U|Aqua Energy|E
ex4|87|U|Magma Energy|E
ex4|88|R|Double Rainbow Energy|E
ex4|89|H|Blaziken ex|R
ex4|90|H|Cradily ex|G
ex4|91|H|Entei ex|R
ex4|92|H|Raikou ex|L
ex4|93|H|Sceptile ex|G
ex4|94|H|Suicune ex|W
ex4|95|H|Swampert ex|F
ex4|96|S|Absol|D
ex4|97|S|Jirachi|P
ex5|1|H|Banette|P
ex5|2|H|Claydol|P
ex5|3|H|Crobat|G
ex5|4|H|Dark Celebi|GD
ex5|5|H|Electrode|L
ex5|6|H|Exploud|C
ex5|7|H|Heracross|G
ex5|8|H|Jirachi|PM
ex5|9|H|Machamp|F
ex5|10|H|Medicham|F
ex5|11|H|Metagross|PM
ex5|12|H|Milotic|W
ex5|13|H|Pinsir|G
ex5|14|H|Shiftry|D
ex5|15|H|Walrein|W
ex5|16|R|Bellossom|G
ex5|17|R|Chimecho|P
ex5|18|R|Gorebyss|W
ex5|19|R|Huntail|W
ex5|20|R|Masquerain|G
ex5|21|R|Metang|M
ex5|22|R|Ninetales|R
ex5|23|R|Rain Castform|W
ex5|24|R|Relicanth|W
ex5|25|R|Snow-cloud Castform|W
ex5|26|R|Sunny Castform|R
ex5|27|R|Tropius|G
ex5|28|U|Beldum|M
ex5|29|U|Beldum|M
ex5|30|U|Castform|C
ex5|31|U|Claydol|F
ex5|32|U|Corsola|W
ex5|33|U|Dodrio|C
ex5|34|U|Glalie|W
ex5|35|U|Gloom|G
ex5|36|U|Golbat|G
ex5|37|U|Igglybuff|C
ex5|38|U|Lanturn|L
ex5|39|U|Loudred|C
ex5|40|U|Luvdisc|W
ex5|41|U|Machoke|F
ex5|42|U|Medicham|F
ex5|43|U|Metang|P
ex5|44|U|Metang|M
ex5|45|U|Nuzleaf|D
ex5|46|U|Rhydon|F
ex5|47|U|Sealeo|W
ex5|48|U|Spinda|C
ex5|49|U|Starmie|P
ex5|50|U|Swalot|G
ex5|51|U|Tentacruel|W
ex5|52|C|Baltoy|P
ex5|53|C|Baltoy|F
ex5|54|C|Beldum|P
ex5|55|C|Chikorita|G
ex5|56|C|Chinchou|L
ex5|57|C|Chinchou|L
ex5|58|C|Clamperl|W
ex5|59|C|Cyndaquil|R
ex5|60|C|Doduo|C
ex5|61|C|Feebas|W
ex5|62|C|Gulpin|G
ex5|63|C|Jigglypuff|C
ex5|64|C|Machop|F
ex5|65|C|Meditite|P
ex5|66|C|Meditite|F
ex5|67|C|Minun|L
ex5|68|C|Oddish|G
ex5|69|C|Plusle|L
ex5|70|C|Rhyhorn|F
ex5|71|C|Seedot|G
ex5|72|C|Shuppet|P
ex5|73|C|Snorunt|W
ex5|74|C|Spheal|W
ex5|75|C|Staryu|W
ex5|76|C|Surskit|G
ex5|77|C|Tentacool|W
ex5|78|C|Togepi|C
ex5|79|C|Totodile|W
ex5|80|C|Voltorb|L
ex5|81|C|Vulpix|R
ex5|82|C|Whismur|C
ex5|83|C|Zubat|G
ex5|84|U|Ancient Technical Machine [Ice]|T
ex5|85|U|Ancient Technical Machine [Rock]|T
ex5|86|U|Ancient Technical Machine [Steel]|T
ex5|87|U|Ancient Tomb|T
ex5|88|U|Desert Ruins|T
ex5|89|U|Island Cave|T
ex5|90|U|Life Herb|T
ex5|91|U|Magnetic Storm|T
ex5|92|U|Steven's Advice|T
ex5|93|H|Groudon ex|F
ex5|94|H|Kyogre ex|W
ex5|95|H|Metagross ex|M
ex5|96|H|Ninetales ex|R
ex5|97|H|Regice ex|W
ex5|98|H|Regirock ex|F
ex5|99|H|Registeel ex|M
ex5|100|H|Vileplume ex|G
ex5|101|H|Wigglytuff ex|C
ex5|102|S|Groudon|F
$cards$, E'\n')) as line where btrim(line, E' \t\r') <> '') t
on conflict (set_code, number) do nothing;

-- set|numbers, the cards with a reverse holo.
insert into public.vending_cards (set_code, number, name, rarity, kind, types)
select b.set_code, b.number || '_rh', b.name, 'V', b.kind, b.types
  from (
    select parts[1] as set_code, unnest(string_to_array(parts[2], ',')) as number
      from (select string_to_array(btrim(line, E' \t\r'), '|') as parts
              from unnest(string_to_array($rh$
ex4|1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88
ex5|1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92
$rh$, E'\n')) as line where btrim(line, E' \t\r') <> '') t
  ) v
  join public.vending_cards b on b.set_code = v.set_code and b.number = v.number
on conflict (set_code, number) do nothing;

-- Every card in, every reverse found its card, and every Pokemon has a type.
do $$
declare r record;
begin
  for r in select * from (values ('ex4', 97, 88), ('ex5', 102, 92)) e(set_code, n, rh) loop
    if (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity <> 'V') <> r.n
       or (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity = 'V') <> r.rh then
      raise exception 'v156: % has % cards and % reverse holos, not % and %', r.set_code,
        (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity <> 'V'),
        (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity = 'V'), r.n, r.rh;
    end if;
  end loop;
  if exists (select 1 from public.vending_cards c where c.set_code in ('ex4', 'ex5')
              and (c.kind is null or (c.kind = 'pokemon' and (c.types is null or array_position(c.types, null) is not null)))) then
    raise exception 'v156: a card has no kind or type';
  end if;
end $$;

insert into public.vending_packs (set_name, pack_name, image_url, sort_order, is_active, set_code)
values
  ('EX Team Magma vs Team Aqua', 'Sharpedo',  '/packs/magma-aqua-sharpedo.webp',       113, true, 'ex4'),
  ('EX Hidden Legends',          'Metagross', '/packs/hidden-legends-metagross.webp',  114, true, 'ex5')
on conflict (set_name, pack_name) do update
  set image_url = excluded.image_url, sort_order = excluded.sort_order, is_active = excluded.is_active, set_code = excluded.set_code;

-- 0 of 0: nothing left to offer, so build_vending_stock skips them entirely. Nine-card packs, as EX Dragon's.
insert into public.vending_set_info (set_code, description, total_quantity, claimed_quantity, pack_commons, pack_uncommons)
values
('ex4',
'Two teams, one region.

EX Team Magma vs Team Aqua sets Maxie''s and Archie''s Pokemon against each other: Team Magma''s Groudon, Houndoom and Aggron, Team Aqua''s Kyogre, Sharpedo and Walrein, twelve dual-type holos led by the two legendaries. Seven Pokemon-ex join them, Blaziken, Sceptile and Swampert with Entei, Raikou and Suicune, and past the printed number hide two secret rares: Absol and Jirachi. 9 cards a pack: a reverse holo in every one, and a holo, a Pokemon-ex or a secret rare in some.',
  0, 0, 5, 2),
('ex5',
'Legends long hidden, awake.

EX Hidden Legends opens the ancient tombs of Hoenn: Regirock, Regice and Registeel as Pokemon-ex, with Groudon, Kyogre, Metagross, Ninetales, Vileplume and Wigglytuff. Fifteen holos lead it, Jirachi, Dark Celebi, Milotic and Metagross among them, and past the printed number hides one secret rare: Groudon. 9 cards a pack: a reverse holo in every one, and a holo, a Pokemon-ex or a secret rare in some.',
  0, 0, 5, 2)
on conflict (set_code) do update set pack_commons = excluded.pack_commons, pack_uncommons = excluded.pack_uncommons;
