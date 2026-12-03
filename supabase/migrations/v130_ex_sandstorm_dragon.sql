-- EX Sandstorm (ex2, September 2003) and EX Dragon (ex3, November 2003): the next two EX sets after EX Ruby &
-- Sapphire (v106).
--
-- EX Sandstorm: 100 cards. 14 holo rares (1-14), 13 rares, 33 uncommons, 33 commons (the three Fossils, 90-92,
-- among them), Multi Energy (93, a rare) and seven Pokemon-ex (94-100: Aerodactyl ex, Aggron ex, Gardevoir ex,
-- Kabutops ex, Raichu ex, Typhlosion ex, Wailord ex). No secret rares.
-- EX Dragon: 97 cards and three secret rares. 12 holo rares (1-12), 10 rares, 33 uncommons, 33 commons, nine
-- Pokemon-ex (89-97: Rayquaza ex, Latias ex, Latios ex, Dragonite ex, Kingdra ex...), and Charmander, Charmeleon and
-- Charizard past the printed number (98-100) as secret rares: S, so open_pack gives one its 2% chance, as in
-- Aquapolis and Skyridge.
--
-- Both open as EX Ruby & Sapphire does: the ex are holos (H, named '... ex'), so a holo pull is a Pokemon-ex one
-- time in four (v106), and every pack holds a reverse holo (v125). Rarities are pokemontcg.io's.
--
-- Nine-card packs: all three EX sets (EX Ruby & Sapphire too) now open nine cards, as their packs were sold: 5
-- commons, 2 uncommons, the reverse holo and the rare slot, from two new columns, vending_set_info.pack_commons and
-- pack_uncommons. Their god packs are nine holos. Every other set still opens eleven.
--
-- Reverse holos (rarity V, numbered '<number>_rh', as v125): every card but the Pokemon-ex and the secret rares, from
-- TCGplayer's reverse-holo printings: EX Sandstorm 1-93; EX Dragon 1-87, and TV Reporter (88), which TCGplayer
-- leaves out and PriceCharting lists. Names come from the cards they reverse.
--
-- Art from pokemontcg.io at /cards/ex2-<number>.webp and /cards/ex3-<number>.webp (image_url is a generated
-- column); the reverses are the card's art with EX Ruby & Sapphire's silver prism foil laid around the picture
-- window (/cards/ex2-1_rh.webp). Wrappers through scripts/import-pack-art.mjs: EX Sandstorm's Seviper and Shiftry,
-- EX Dragon's Rayquaza, the ones I could find photos of. Sorted after Skyridge (106-108).
--
-- Not stocked: the packs are active so the sets show up in /admin/vvm, and vending_set_info starts at 0 of 0 to keep
-- them out of the machine until someone sets a quantity there.
--
-- Needs v125 (reverse holos). Safe to re-run.

-- number|rarity|name, one card per line.
insert into public.vending_cards (set_code, number, name, rarity)
select 'ex2', parts[1], parts[3], parts[2]::char(1)
  from (
    select string_to_array(btrim(line, E' \t\r'), '|') as parts
      from unnest(string_to_array($cards$
1|H|Armaldo
2|H|Cacturne
3|H|Cradily
4|H|Dusclops
5|H|Flareon
6|H|Jolteon
7|H|Ludicolo
8|H|Lunatone
9|H|Mawile
10|H|Sableye
11|H|Seviper
12|H|Shiftry
13|H|Solrock
14|H|Zangoose
15|R|Arcanine
16|R|Espeon
17|R|Golduck
18|R|Kecleon
19|R|Omastar
20|R|Pichu
21|R|Sandslash
22|R|Shiftry
23|R|Steelix
24|R|Umbreon
25|R|Vaporeon
26|R|Wobbuffet
27|U|Anorith
28|U|Anorith
29|U|Arbok
30|U|Azumarill
31|U|Azurill
32|U|Baltoy
33|U|Breloom
34|U|Delcatty
35|U|Electabuzz
36|U|Elekid
37|U|Fearow
38|U|Illumise
39|U|Kabuto
40|U|Kirlia
41|U|Lairon
42|U|Lileep
43|U|Lileep
44|U|Linoone
45|U|Lombre
46|U|Lombre
47|U|Murkrow
48|U|Nuzleaf
49|U|Nuzleaf
50|U|Pelipper
51|U|Quilava
52|U|Vigoroth
53|U|Volbeat
54|U|Wynaut
55|U|Xatu
56|C|Aron
57|C|Cacnea
58|C|Cacnea
59|C|Cyndaquil
60|C|Dunsparce
61|C|Duskull
62|C|Duskull
63|C|Eevee
64|C|Ekans
65|C|Growlithe
66|C|Lotad
67|C|Lotad
68|C|Marill
69|C|Natu
70|C|Omanyte
71|C|Onix
72|C|Pikachu
73|C|Psyduck
74|C|Ralts
75|C|Sandshrew
76|C|Seedot
77|C|Seedot
78|C|Shroomish
79|C|Skitty
80|C|Slakoth
81|C|Spearow
82|C|Trapinch
83|C|Wailmer
84|C|Wingull
85|C|Zigzagoon
86|U|Double Full Heal
87|U|Lanette's Net Search
88|U|Rare Candy
89|U|Wally's Training
90|C|Claw Fossil
91|C|Mysterious Fossil
92|C|Root Fossil
93|R|Multi Energy
94|H|Aerodactyl ex
95|H|Aggron ex
96|H|Gardevoir ex
97|H|Kabutops ex
98|H|Raichu ex
99|H|Typhlosion ex
100|H|Wailord ex
$cards$, E'\n')) as line
     where btrim(line, E' \t\r') <> ''
  ) t
on conflict (set_code, number) do nothing;

insert into public.vending_cards (set_code, number, name, rarity)
select 'ex3', parts[1], parts[3], parts[2]::char(1)
  from (
    select string_to_array(btrim(line, E' \t\r'), '|') as parts
      from unnest(string_to_array($cards$
1|H|Absol
2|H|Altaria
3|H|Crawdaunt
4|H|Flygon
5|H|Golem
6|H|Grumpig
7|H|Minun
8|H|Plusle
9|H|Roselia
10|H|Salamence
11|H|Shedinja
12|H|Torkoal
13|R|Crawdaunt
14|R|Dragonair
15|R|Flygon
16|R|Girafarig
17|R|Magneton
18|R|Ninjask
19|R|Salamence
20|R|Shelgon
21|R|Skarmory
22|R|Vibrava
23|U|Bagon
24|U|Camerupt
25|U|Combusken
26|U|Dratini
27|U|Flaaffy
28|U|Forretress
29|U|Graveler
30|U|Graveler
31|U|Grovyle
32|U|Gyarados
33|U|Horsea
34|U|Houndoom
35|U|Magneton
36|U|Marshtomp
37|U|Meditite
38|U|Ninjask
39|U|Seadra
40|U|Seadra
41|U|Shelgon
42|U|Shelgon
43|U|Shuppet
44|U|Snorunt
45|U|Swellow
46|U|Vibrava
47|U|Vibrava
48|U|Whiscash
49|C|Bagon
50|C|Bagon
51|C|Barboach
52|C|Corphish
53|C|Corphish
54|C|Corphish
55|C|Geodude
56|C|Geodude
57|C|Grimer
58|C|Horsea
59|C|Houndour
60|C|Magikarp
61|C|Magnemite
62|C|Magnemite
63|C|Magnemite
64|C|Mareep
65|C|Mudkip
66|C|Nincada
67|C|Nincada
68|C|Nincada
69|C|Numel
70|C|Numel
71|C|Pineco
72|C|Slugma
73|C|Spoink
74|C|Spoink
75|C|Swablu
76|C|Taillow
77|C|Torchic
78|C|Trapinch
79|C|Trapinch
80|C|Treecko
81|C|Wurmple
82|U|Balloon Berry
83|U|Buffer Piece
84|U|Energy Recycle System
85|U|High Pressure System
86|U|Low Pressure System
87|U|Mr. Briney's Compassion
88|U|TV Reporter
89|H|Ampharos ex
90|H|Dragonite ex
91|H|Golem ex
92|H|Kingdra ex
93|H|Latias ex
94|H|Latios ex
95|H|Magcargo ex
96|H|Muk ex
97|H|Rayquaza ex
98|S|Charmander
99|S|Charmeleon
100|S|Charizard
$cards$, E'\n')) as line
     where btrim(line, E' \t\r') <> ''
  ) t
on conflict (set_code, number) do nothing;

-- set|numbers, the cards with a reverse holo.
insert into public.vending_cards (set_code, number, name, rarity)
select b.set_code, b.number || '_rh', b.name, 'V'
  from (
    select parts[1] as set_code, unnest(string_to_array(parts[2], ',')) as number
      from (select string_to_array(btrim(line, E' \t\r'), '|') as parts
              from unnest(string_to_array($rh$
ex2|1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93
ex3|1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88
$rh$, E'\n')) as line where btrim(line, E' \t\r') <> '') t
  ) v
  join public.vending_cards b on b.set_code = v.set_code and b.number = v.number
on conflict (set_code, number) do nothing;

-- Every card in, and every reverse found its card.
do $$
declare r record;
begin
  for r in select * from (values ('ex2', 100, 93), ('ex3', 100, 88)) e(set_code, n, rh) loop
    if (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity <> 'V') <> r.n
       or (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity = 'V') <> r.rh then
      raise exception 'v130: % has % cards and % reverse holos, not % and %', r.set_code,
        (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity <> 'V'),
        (select count(*) from public.vending_cards c where c.set_code = r.set_code and c.rarity = 'V'), r.n, r.rh;
    end if;
  end loop;
end $$;

insert into public.vending_packs (set_name, pack_name, image_url, sort_order, is_active, set_code)
values
  ('EX Sandstorm', 'Seviper',  '/packs/sandstorm-seviper.webp', 106, true, 'ex2'),
  ('EX Sandstorm', 'Shiftry',  '/packs/sandstorm-shiftry.webp', 107, true, 'ex2'),
  ('EX Dragon',    'Rayquaza', '/packs/dragon-rayquaza.webp',   108, true, 'ex3')
on conflict (set_name, pack_name) do update
  set image_url = excluded.image_url, sort_order = excluded.sort_order, is_active = excluded.is_active, set_code = excluded.set_code;

-- 0 of 0: nothing left to offer, so build_vending_stock skips them entirely.
insert into public.vending_set_info (set_code, description, total_quantity, claimed_quantity)
values
('ex2',
'The desert wind is picking up.

EX Sandstorm digs up Hoenn''s ancient Pokemon, Lileep and Anorith, from the Claw and Root Fossils, and sets Zangoose against its rival Seviper. Fourteen holos lead it, Cacturne, Shiftry, Ludicolo and Armaldo among them, with seven Pokemon-ex, Typhlosion, Gardevoir, Aerodactyl, Raichu and more, worth two Prize cards when they fall. 9 cards a pack: a reverse holo in every one, and a holo or a Pokemon-ex in some.',
  0, 0),
('ex3',
'Dragons take to the skies.

EX Dragon brings Salamence, Flygon and Altaria with twelve holos, and nine Pokemon-ex led by Rayquaza, Latias, Latios and Dragonite. Past the printed number hide three secret rares: Charmander, Charmeleon and Charizard. 9 cards a pack: a reverse holo in every one, and a holo, a Pokemon-ex or a secret rare in some.',
  0, 0)
on conflict (set_code) do nothing;

-- Nine-card packs for the EX sets, as they were sold: 5 commons, 2 uncommons, the reverse holo and the rare slot.
-- vending_set_info.pack_commons and pack_uncommons set a Pokemon pack's commons and uncommons; null keeps the usual
-- 7 commons (6 beside a reverse holo) and 3 uncommons, so every other set still opens eleven. A god pack is as many
-- holos as the set's pack has cards: nine here, eleven elsewhere.
alter table public.vending_set_info add column if not exists pack_commons smallint check (pack_commons between 0 and 10);
alter table public.vending_set_info add column if not exists pack_uncommons smallint check (pack_uncommons between 0 and 10);
comment on column public.vending_set_info.pack_commons is
  'Commons in a Pokemon pack (v130). Null: 7, or 6 when the set has reverse holos.';
comment on column public.vending_set_info.pack_uncommons is
  'Uncommons in a Pokemon pack (v130). Null: 3.';

update public.vending_set_info set pack_commons = 5, pack_uncommons = 2 where set_code in ('ex1', 'ex2', 'ex3');

-- EX Ruby & Sapphire's description says so too, as EX Sandstorm's and EX Dragon's do (and One Piece's give theirs).
update public.vending_set_info
   set description = description || ' 9 cards a pack: a reverse holo in every one, and a holo or a Pokemon-ex in some.'
 where set_code = 'ex1' and description not like '%cards a pack%';

-- open_pack as v125 left it, with the pack's commons and uncommons from the set and the god pack sized to match.
do $$
declare d text := pg_get_functiondef('public.open_pack(bigint)'::regprocedure);
  decl_a text := $q$v_mid char(1); v_rev boolean;$q$;
  info_a text := $q$  select si.pack_size, si.game into v_size, v_game from public.vending_set_info si where si.set_code = v_code;$q$;
  rev_a text := $q$  -- A set with reverse holos (v125): one in every pack, in place of a common.
  v_rev := exists (select 1 from public.vending_cards vc where vc.set_code = v_code and vc.rarity = 'V');
$q$;
  god_a text := $q$  select coalesce(s.god_pack_odds, 500) into v_odds from public.vending_settings s where s.id;$q$;
  god_n_a text := $q$vc.rarity = 'H') >= 11 then$q$;
  god_pick_a text := $q$c.rarity = 'H' order by random() limit 11),$q$;
  commons_a text := $q$c.rarity = 'C' order by random() limit case when v_rev then 6 else 7 end) a$q$;
  uncommons_a text := $q$c.rarity = 'U' order by random() limit 3) b$q$;
begin
  if position('v_commons' in d) > 0 then return; end if;   -- already done
  if position(decl_a in d) = 0 or position(info_a in d) = 0 or position(rev_a in d) = 0 or position(god_a in d) = 0
     or position(god_n_a in d) = 0 or position(god_pick_a in d) = 0 or position(commons_a in d) = 0 or position(uncommons_a in d) = 0 then
    raise exception 'open_pack has changed: update v130 by hand';
  end if;
  d := replace(d, decl_a, $q$v_mid char(1); v_rev boolean; v_commons int; v_uncommons int; v_cards int;$q$);
  d := replace(d, info_a, $q$  select si.pack_size, si.game, si.pack_commons, si.pack_uncommons into v_size, v_game, v_commons, v_uncommons
    from public.vending_set_info si where si.set_code = v_code;$q$);
  -- The reverse-holo check moves up, ahead of the god pack, which needs the pack's size.
  d := replace(d, rev_a, '');
  d := replace(d, god_a, $q$  -- A set with reverse holos (v125): one in every pack, in place of a common.
  v_rev := exists (select 1 from public.vending_cards vc where vc.set_code = v_code and vc.rarity = 'V');
  -- The pack's commons and uncommons (v130): the set's own (the EX sets' nine-card packs: 5 and 2), else 7, 6 beside
  -- a reverse holo, and 3. A god pack is as many holos as the pack has cards.
  v_commons := coalesce(v_commons, case when v_rev then 6 else 7 end);
  v_uncommons := coalesce(v_uncommons, 3);
  v_cards := v_commons + v_uncommons + case when v_rev then 1 else 0 end + 1;
  select coalesce(s.god_pack_odds, 500) into v_odds from public.vending_settings s where s.id;$q$);
  d := replace(d, god_n_a, $q$vc.rarity = 'H') >= v_cards then$q$);
  d := replace(d, god_pick_a, $q$c.rarity = 'H' order by random() limit v_cards),$q$);
  d := replace(d, commons_a, $q$c.rarity = 'C' order by random() limit v_commons) a$q$);
  d := replace(d, uncommons_a, $q$c.rarity = 'U' order by random() limit v_uncommons) b$q$);
  execute d;
end $$;
