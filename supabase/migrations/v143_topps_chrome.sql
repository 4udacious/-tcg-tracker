-- Topps Chrome (2000) in the VVM: Topps's Pokemon Chrome Trading Cards, TV Animation Edition, Series 1 (tc1, the
-- first 78 Pokemon, Bulbasaur to Rapidash) and Series 2 (tc2, the other 73, Slowpoke to Mew). Not the trading card
-- game: the anime's art on chromium, one card a Pokemon, numbered by its Pokedex number as printed (#06 Charizard).
-- 151 cards, the base chrome cards only (the Spectra, Sparkle and Tekno parallels are left out).
--
-- Every card is rarity R: one chrome card is as good as the next, and R's shop price (lcs_prices) suits an old chrome
-- card better than a common's. The app calls them Chrome in a Topps set (lib/vending/games.ts), not Rare. Not a hit,
-- so a pack doesn't fanfare five times.
--
-- Packs as sold: 5 Chrome Trading Cards. vending_set_info.pack_size 5, so open_pack gives five different cards from
-- the set at random, as Southern Islands' three (v91), and never a god pack.
--
-- Cards are kind 'pokemon' with their Base Set era type, for the binder's filters (v133).
--
-- Art: photographs of each card from PriceCharting's Pokemon 2000 Topps Chrome listing, cropped to the card at
-- /cards/tc1-<number>.webp and /cards/tc2-<number>.webp (image_url is a generated column). Wrappers through
-- scripts/import-pack-art.mjs: Series 1's Pikachu, Series 2's Gengar. Sorted after EX Dragon (108).
--
-- Not stocked: the packs are active so the sets show up in /admin/vvm, and vending_set_info starts at 0 of 0 to keep
-- them out of the machine until someone sets a quantity there.
--
-- Safe to re-run.

-- set|number|name|type letter (G Grass, R Fire, W Water, L Lightning, P Psychic, F Fighting, C Colorless).
insert into public.vending_cards (set_code, number, name, rarity, kind, types)
select parts[1], parts[2], parts[3], 'R', 'pokemon',
       array[case parts[4] when 'G' then 'Grass' when 'R' then 'Fire' when 'W' then 'Water' when 'L' then 'Lightning'
                           when 'P' then 'Psychic' when 'F' then 'Fighting' when 'C' then 'Colorless' end]
  from (select string_to_array(btrim(line, E' \t\r'), '|') as parts
          from unnest(string_to_array($cards$
tc1|1|Bulbasaur|G
tc1|2|Ivysaur|G
tc1|3|Venusaur|G
tc1|4|Charmander|R
tc1|5|Charmeleon|R
tc1|6|Charizard|R
tc1|7|Squirtle|W
tc1|8|Wartortle|W
tc1|9|Blastoise|W
tc1|10|Caterpie|G
tc1|11|Metapod|G
tc1|12|Butterfree|G
tc1|13|Weedle|G
tc1|14|Kakuna|G
tc1|15|Beedrill|G
tc1|16|Pidgey|C
tc1|17|Pidgeotto|C
tc1|18|Pidgeot|C
tc1|19|Rattata|C
tc1|20|Raticate|C
tc1|21|Spearow|C
tc1|22|Fearow|C
tc1|23|Ekans|G
tc1|24|Arbok|G
tc1|25|Pikachu|L
tc1|26|Raichu|L
tc1|27|Sandshrew|F
tc1|28|Sandslash|F
tc1|29|Nidoran ♀|G
tc1|30|Nidorina|G
tc1|31|Nidoqueen|G
tc1|32|Nidoran ♂|G
tc1|33|Nidorino|G
tc1|34|Nidoking|G
tc1|35|Clefairy|C
tc1|36|Clefable|C
tc1|37|Vulpix|R
tc1|38|Ninetales|R
tc1|39|Jigglypuff|C
tc1|40|Wigglytuff|C
tc1|41|Zubat|G
tc1|42|Golbat|G
tc1|43|Oddish|G
tc1|44|Gloom|G
tc1|45|Vileplume|G
tc1|46|Paras|G
tc1|47|Parasect|G
tc1|48|Venonat|G
tc1|49|Venomoth|G
tc1|50|Diglett|F
tc1|51|Dugtrio|F
tc1|52|Meowth|C
tc1|53|Persian|C
tc1|54|Psyduck|W
tc1|55|Golduck|W
tc1|56|Mankey|F
tc1|57|Primeape|F
tc1|58|Growlithe|R
tc1|59|Arcanine|R
tc1|60|Poliwag|W
tc1|61|Poliwhirl|W
tc1|62|Poliwrath|W
tc1|63|Abra|P
tc1|64|Kadabra|P
tc1|65|Alakazam|P
tc1|66|Machop|F
tc1|67|Machoke|F
tc1|68|Machamp|F
tc1|69|Bellsprout|G
tc1|70|Weepinbell|G
tc1|71|Victreebel|G
tc1|72|Tentacool|W
tc1|73|Tentacruel|W
tc1|74|Geodude|F
tc1|75|Graveler|F
tc1|76|Golem|F
tc1|77|Ponyta|R
tc1|78|Rapidash|R
tc2|79|Slowpoke|P
tc2|80|Slowbro|P
tc2|81|Magnemite|L
tc2|82|Magneton|L
tc2|83|Farfetch'd|C
tc2|84|Doduo|C
tc2|85|Dodrio|C
tc2|86|Seel|W
tc2|87|Dewgong|W
tc2|88|Grimer|G
tc2|89|Muk|G
tc2|90|Shellder|W
tc2|91|Cloyster|W
tc2|92|Gastly|P
tc2|93|Haunter|P
tc2|94|Gengar|P
tc2|95|Onix|F
tc2|96|Drowzee|P
tc2|97|Hypno|P
tc2|98|Krabby|W
tc2|99|Kingler|W
tc2|100|Voltorb|L
tc2|101|Electrode|L
tc2|102|Exeggcute|G
tc2|103|Exeggutor|G
tc2|104|Cubone|F
tc2|105|Marowak|F
tc2|106|Hitmonlee|F
tc2|107|Hitmonchan|F
tc2|108|Lickitung|C
tc2|109|Koffing|G
tc2|110|Weezing|G
tc2|111|Rhyhorn|F
tc2|112|Rhydon|F
tc2|113|Chansey|C
tc2|114|Tangela|G
tc2|115|Kangaskhan|C
tc2|116|Horsea|W
tc2|117|Seadra|W
tc2|118|Goldeen|W
tc2|119|Seaking|W
tc2|120|Staryu|W
tc2|121|Starmie|W
tc2|122|Mr. Mime|P
tc2|123|Scyther|G
tc2|124|Jynx|P
tc2|125|Electabuzz|L
tc2|126|Magmar|R
tc2|127|Pinsir|G
tc2|128|Tauros|C
tc2|129|Magikarp|W
tc2|130|Gyarados|W
tc2|131|Lapras|W
tc2|132|Ditto|C
tc2|133|Eevee|C
tc2|134|Vaporeon|W
tc2|135|Jolteon|L
tc2|136|Flareon|R
tc2|137|Porygon|C
tc2|138|Omanyte|W
tc2|139|Omastar|W
tc2|140|Kabuto|F
tc2|141|Kabutops|F
tc2|142|Aerodactyl|F
tc2|143|Snorlax|C
tc2|144|Articuno|W
tc2|145|Zapdos|L
tc2|146|Moltres|R
tc2|147|Dratini|C
tc2|148|Dragonair|C
tc2|149|Dragonite|C
tc2|150|Mewtwo|P
tc2|151|Mew|P
$cards$, E'\n')) as line where btrim(line, E' \t\r') <> '') t
on conflict (set_code, number) do nothing;

-- Every card in.
do $$
declare r record;
begin
  for r in select * from (values ('tc1', 78), ('tc2', 73)) e(set_code, n) loop
    if (select count(*) from public.vending_cards c where c.set_code = r.set_code) <> r.n then
      raise exception 'v143: % has % cards, not %', r.set_code,
        (select count(*) from public.vending_cards c where c.set_code = r.set_code), r.n;
    end if;
  end loop;
end $$;

insert into public.vending_packs (set_name, pack_name, image_url, sort_order, is_active, set_code)
values
  ('Topps Chrome Series 1', 'Pikachu', '/packs/topps-chrome-pikachu.webp',          109, true, 'tc1'),
  ('Topps Chrome Series 2', 'Gengar',  '/packs/topps-chrome-series-2-gengar.webp', 110, true, 'tc2')
on conflict (set_name, pack_name) do update
  set image_url = excluded.image_url, sort_order = excluded.sort_order, is_active = excluded.is_active, set_code = excluded.set_code;

-- 0 of 0: nothing left to offer, so build_vending_stock skips them entirely.
insert into public.vending_set_info (set_code, description, total_quantity, claimed_quantity, pack_size)
values
('tc1',
'Chrome, straight off the TV screen.

Topps Chrome Series 1 puts the anime''s first 78 Pokemon, Bulbasaur to Rapidash, on polished chromium: Charizard, Pikachu, the Kanto starters and their evolutions. 5 cards a pack.',
  0, 0, 5),
('tc2',
'The rest of the original 151, in chrome.

Topps Chrome Series 2 finishes the Pokedex, Slowpoke to Mew: Gengar, Gyarados, the Eeveelutions, the legendary birds, Dragonite, Mewtwo and Mew. 5 cards a pack.',
  0, 0, 5)
on conflict (set_code) do update set pack_size = excluded.pack_size;
