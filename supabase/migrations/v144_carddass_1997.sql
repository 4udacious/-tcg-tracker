-- Pokémon Carddass Parts 3 & 4 (cd97): Bandai's 1997 Japanese vending-machine
-- cards, all 151 original Pokémon in Masaya Shiozaki's watercolours, each
-- using a move. Sold from Carddass machines at ¥20 a card or ¥100 for a stack
-- of five, so a pack here is five cards (vending_set_info.pack_size, as
-- Southern Islands' three, v91): five different cards from the whole set at
-- random, no god packs.
--
-- Numbers are the FILE No. printed on each card (the Pokédex number), not the
-- two checklist orders of Parts 3 and 4. The 16 prism holos and the
-- rainbow-foil Mew are H; every other card is C. The two promo checklist cards
-- (No.000 and the CARDDASS card) are left out: they were giveaways, not in the
-- machines.
--
-- Art at /cards/cd97-<number>.webp like every set (image_url is generated),
-- from Bulbapedia's scans (about 1400x2050), at 600x838 as One Piece's:
-- Carddass cards are a little narrower than a TCG card.
-- One wrapper, /packs/carddass-1997-pikachu.webp, made from the set's own
-- Pikachu (there was no wrapper: the cards came out of the machine bare).
--
-- Not stocked: the pack is active so the set shows up in /admin/vvm, and
-- vending_set_info starts at 0 of 0 to keep it out of the machine until
-- someone sets a quantity there. Safe to re-run.

-- number|rarity|name, one card per line.
insert into public.vending_cards (set_code, number, name, rarity)
select 'cd97', parts[1], parts[3], parts[2]::char(1)
  from (
    select string_to_array(btrim(line, E' \t\r'), '|') as parts
      from unnest(string_to_array($cards$
1|C|Bulbasaur
2|C|Ivysaur
3|H|Venusaur
4|C|Charmander
5|C|Charmeleon
6|H|Charizard
7|C|Squirtle
8|C|Wartortle
9|H|Blastoise
10|C|Caterpie
11|C|Metapod
12|C|Butterfree
13|C|Weedle
14|C|Kakuna
15|C|Beedrill
16|C|Pidgey
17|C|Pidgeotto
18|C|Pidgeot
19|C|Rattata
20|C|Raticate
21|C|Spearow
22|C|Fearow
23|C|Ekans
24|C|Arbok
25|H|Pikachu
26|C|Raichu
27|C|Sandshrew
28|C|Sandslash
29|C|Nidoran♀
30|C|Nidorina
31|C|Nidoqueen
32|C|Nidoran♂
33|C|Nidorino
34|C|Nidoking
35|H|Clefairy
36|C|Clefable
37|C|Vulpix
38|C|Ninetales
39|C|Jigglypuff
40|C|Wigglytuff
41|C|Zubat
42|C|Golbat
43|C|Oddish
44|C|Gloom
45|C|Vileplume
46|C|Paras
47|C|Parasect
48|C|Venonat
49|C|Venomoth
50|C|Diglett
51|C|Dugtrio
52|C|Meowth
53|C|Persian
54|C|Psyduck
55|C|Golduck
56|C|Mankey
57|C|Primeape
58|C|Growlithe
59|C|Arcanine
60|C|Poliwag
61|C|Poliwhirl
62|C|Poliwrath
63|C|Abra
64|C|Kadabra
65|C|Alakazam
66|C|Machop
67|C|Machoke
68|C|Machamp
69|C|Bellsprout
70|C|Weepinbell
71|C|Victreebel
72|C|Tentacool
73|C|Tentacruel
74|C|Geodude
75|C|Graveler
76|C|Golem
77|C|Ponyta
78|C|Rapidash
79|C|Slowpoke
80|C|Slowbro
81|C|Magnemite
82|C|Magneton
83|C|Farfetch'd
84|C|Doduo
85|C|Dodrio
86|C|Seel
87|C|Dewgong
88|C|Grimer
89|C|Muk
90|C|Shellder
91|C|Cloyster
92|C|Gastly
93|C|Haunter
94|C|Gengar
95|C|Onix
96|C|Drowzee
97|C|Hypno
98|C|Krabby
99|C|Kingler
100|C|Voltorb
101|C|Electrode
102|C|Exeggcute
103|C|Exeggutor
104|C|Cubone
105|C|Marowak
106|C|Hitmonlee
107|C|Hitmonchan
108|C|Lickitung
109|C|Koffing
110|C|Weezing
111|C|Rhyhorn
112|C|Rhydon
113|C|Chansey
114|C|Tangela
115|C|Kangaskhan
116|C|Horsea
117|C|Seadra
118|C|Goldeen
119|C|Seaking
120|C|Staryu
121|C|Starmie
122|C|Mr. Mime
123|H|Scyther
124|C|Jynx
125|C|Electabuzz
126|C|Magmar
127|C|Pinsir
128|C|Tauros
129|C|Magikarp
130|H|Gyarados
131|C|Lapras
132|C|Ditto
133|H|Eevee
134|C|Vaporeon
135|C|Jolteon
136|C|Flareon
137|C|Porygon
138|C|Omanyte
139|H|Omastar
140|C|Kabuto
141|H|Kabutops
142|H|Aerodactyl
143|C|Snorlax
144|H|Articuno
145|H|Zapdos
146|H|Moltres
147|C|Dratini
148|C|Dragonair
149|H|Dragonite
150|H|Mewtwo
151|H|Mew
$cards$, E'\n')) as line
     where btrim(line, E' \t\r') <> ''
  ) t
on conflict (set_code, number) do nothing;

insert into public.vending_packs (set_name, pack_name, image_url, sort_order, is_active, set_code)
values ('Carddass 1997', 'Pikachu', '/packs/carddass-1997-pikachu.webp', 111, true, 'cd97')
on conflict (set_name, pack_name) do update
  set image_url = excluded.image_url, sort_order = excluded.sort_order, is_active = excluded.is_active, set_code = excluded.set_code;

insert into public.vending_set_info (set_code, description, total_quantity, claimed_quantity, pack_size)
values
('cd97',
'Five cards from the machine.

Bandai''s 1997 Carddass cards, from the vending machines of Japan: all 151 Pokémon painted in watercolour, each one mid-move. Charizard with one horn, Pikachu with a white belly, Dratini wrapping up a Charmander. Five cards a stack, with 16 prism holos and a rainbow-foil Mew to find.',
  0, 0, 5)
on conflict (set_code) do update set pack_size = excluded.pack_size;
