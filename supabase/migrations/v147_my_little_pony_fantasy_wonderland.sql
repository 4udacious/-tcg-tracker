-- My Little Pony in the VVM: Kayou's My Little Pony Trading Card Game, its first booster set, Fantasy Wonderland
-- (BP01, 2026). A third game beside Pokemon and One Piece: vending_set_info.game 'mlp', set code mlp01. 191 cards.
--
-- Cards: Fantasy Wonderland's list as MLP Merch's Kayou database has it, numbered by their printed codes (BP01-C01
-- is 'C01'); the twelve Shining scene cards come as a Day and a Night of six places, 'XER01-day' and 'XER01-night'.
-- The ※ Shining foils are numbered with an X ('XGR02' is ※BP01-GR02). Kind and types stay null, as One Piece's.
--
-- Rarity letters (lib/vending/games.ts has the names): C Common (48), U Uncommon (18), B Sapphire Rare (SPR, 28),
-- E Emerald Rare (ER, the scene cards, 6), R Silver Rare (SR, 14), G Gold Rare (GR, 12), K Colorful Rare (CR, 12),
-- H Ruby Rare (RR, 6), P a Shining card (※ER 12, ※GR 6, ※SPR 11, ※CR 12) and S the Shining Ruby Rare (※RR, 6).
-- B, E, G and K are new; H, P and S keep their meaning as the pulls worth a fanfare.
--
-- A pack (open_pack), as Kayou's published odds run: 5 cards. 2 Commons, an Uncommon or Sapphire Rare, a scene card
-- (a Shining one 1 in 20, else an Emerald Rare) and a hit slot turned over last: a Shining Ruby Rare 1 in 640, a
-- Shining Colorful 1 in 160, a Shining Sapphire 1 in 80, a Shining Gold 1 in 20, a Ruby Rare 1 in 20, a Colorful
-- Rare 1 in 10, a Gold Rare 1 in 10, a Silver Rare 7 in 20, else a second Uncommon or Sapphire Rare. No god packs.
--
-- Art: Kayou's card images at /cards/mlp01-<number>.webp (image_url is generated), 600x838 with the corners cut
-- round. The 24 landscape episode cards (C25-C48) are turned upright. The wrapper is the booster pack's product shot.
-- The card shop prices the new letters (lcs_prices): a Sapphire as an Uncommon, an Emerald a little over a Common,
-- Gold and Colorful between a Rare and a Ruby Rare (H).
--
-- The home feed names a My Little Pony pull by its own rarity (Ruby rare, Shining rare, Shining ruby rare).
--
-- Not stocked: the pack is active so the set shows up in /admin/vvm, and vending_set_info starts at 0 of 0 to keep it
-- out of the machine until someone sets a quantity there. Sorted after the 1997 Carddass (111). Safe to re-run.

alter table public.vending_cards drop constraint if exists vending_cards_rarity_check;
alter table public.vending_cards add constraint vending_cards_rarity_check
  check (rarity in ('C', 'U', 'R', 'H', 'S', 'L', 'P', 'V', 'B', 'E', 'G', 'K'));

alter table public.vending_set_info drop constraint if exists vending_set_info_game_check;
alter table public.vending_set_info add constraint vending_set_info_game_check check (game in ('pkm', 'op', 'mlp'));

-- set|number|rarity|name, one card per line.
insert into public.vending_cards (set_code, number, name, rarity)
select parts[1], parts[2], parts[4], parts[3]::char(1)
  from (select string_to_array(btrim(line, E' \t\r'), '|') as parts
          from unnest(string_to_array($cards$
mlp01|C01|C|Twilight Sparkle
mlp01|C02|C|Twilight Sparkle
mlp01|C03|C|Twilight Sparkle
mlp01|C04|C|Fluttershy
mlp01|C05|C|Fluttershy
mlp01|C06|C|Pinkie Pie
mlp01|C07|C|Pinkie Pie
mlp01|C08|C|Applejack
mlp01|C09|C|Applejack
mlp01|C10|C|Rainbow Dash
mlp01|C11|C|Rainbow Dash
mlp01|C12|C|Rarity
mlp01|C13|C|Rarity
mlp01|C14|C|Spike
mlp01|C15|C|Apple Bloom
mlp01|C16|C|Sweetie Belle
mlp01|C17|C|Scootaloo
mlp01|C18|C|Big McIntosh
mlp01|C19|C|Granny Smith
mlp01|C20|C|Trixie
mlp01|C21|C|Gilda
mlp01|C22|C|Diamond Tiara
mlp01|C23|C|Silver Spoon
mlp01|C24|C|Mayor Mare
mlp01|C25|C|The Ticket Master — Two Tickets to the Gala
mlp01|C26|C|The Ticket Master — Friends Frenzy
mlp01|C27|C|The Ticket Master — All or None
mlp01|C28|C|The Ticket Master — Wish Granted
mlp01|C29|C|Curing Philomena — A Very Sick Patient
mlp01|C30|C|Curing Philomena — Intensive Care
mlp01|C31|C|Curing Philomena — Turning to Ash
mlp01|C32|C|Curing Philomena — Rebirth
mlp01|C33|C|Party of One — Invitation Declined
mlp01|C34|C|Party of One — Something Fishy
mlp01|C35|C|Party of One — Sad & Lonely Pinkie
mlp01|C36|C|Party of One — Surprise Birthday Party
mlp01|C37|C|Over a Barrel — Bedtime Story
mlp01|C38|C|Over a Barrel — Train Heist
mlp01|C39|C|Over a Barrel — Tit for Tat
mlp01|C40|C|Over a Barrel — Bury the Hatchet
mlp01|C41|C|Griffon the Brush Off — Old Pal Here
mlp01|C42|C|Griffon the Brush Off — Welcome Party
mlp01|C43|C|Griffon the Brush Off — Losing her temper
mlp01|C44|C|Griffon the Brush Off — The Party Goes On
mlp01|C45|C|Suited For Success — Too Much Advice
mlp01|C46|C|Suited For Success — Fashion Flops
mlp01|C47|C|Suited For Success — First Edition
mlp01|C48|C|Suited For Success — Suited Up!
mlp01|U01|U|Twilight Sparkle
mlp01|U02|U|Twilight Sparkle
mlp01|U03|U|Fluttershy
mlp01|U04|U|Fluttershy
mlp01|U05|U|Pinkie Pie
mlp01|U06|U|Pinkie Pie
mlp01|U07|U|Applejack
mlp01|U08|U|Applejack
mlp01|U09|U|Rainbow Dash
mlp01|U10|U|Rainbow Dash
mlp01|U11|U|Rarity
mlp01|U12|U|Rarity
mlp01|U13|U|Spike
mlp01|U14|U|Spike
mlp01|U15|U|Apple Bloom
mlp01|U16|U|Sweetie Belle
mlp01|U17|U|Scootaloo
mlp01|U18|U|Trixie
mlp01|SPR01|B|Sunlight in the Rain
mlp01|SPR02|B|Time for Clean-up!
mlp01|SPR03|B|Deliver letters
mlp01|SPR04|B|Award Ceremony
mlp01|SPR05|B|Prepared to Go
mlp01|SPR06|B|Overspeed Warning!
mlp01|SPR07|B|Hair Curling
mlp01|SPR08|B|Pillow Fight
mlp01|SPR09|B|Rain Under the Roof
mlp01|SPR10|B|Wire Accident
mlp01|SPR11|B|Make a Cake
mlp01|SPR12|B|Hoof Power Test
mlp01|SPR13|B|Tense Competition
mlp01|SPR14|B|Messy Henhouse
mlp01|SPR15|B|Washing Day
mlp01|SPR16|B|Dig for Gems
mlp01|SPR17|B|Attend to Cure
mlp01|SPR18|B|Accidentally Burnt Book
mlp01|SPR19|B|Cycling for Friends
mlp01|SPR20|B|Head Up to the Night Sky
mlp01|SPR21|B|Found Scroll
mlp01|SPR22|B|Super Spicy Sauce
mlp01|SPR23|B|Soda
mlp01|SPR24|B|Horseshoe
mlp01|SPR25|B|Pinkie Pie's Flying Device
mlp01|SPR26|B|Thimble Pack
mlp01|SPR27|B|Fluttershy's Bell
mlp01|SPR28|B|Recorder
mlp01|ER07|E|Canterlot Tower
mlp01|ER08|E|Ponyville Suburb
mlp01|ER09|E|Ponyville Street
mlp01|ER10|E|Road at Sweet Apple Acres
mlp01|ER11|E|Stairs of Cloudsdale
mlp01|ER12|E|Manehattan Streets
mlp01|SR01|R|Twilight Sparkle
mlp01|SR02|R|Fluttershy
mlp01|SR03|R|Pinkie Pie
mlp01|SR04|R|Applejack
mlp01|SR05|R|Rainbow Dash
mlp01|SR06|R|Rarity
mlp01|SR07|R|Owlowiscious
mlp01|SR08|R|Angel
mlp01|SR09|R|Gummy
mlp01|SR10|R|Winona
mlp01|SR11|R|Tank
mlp01|SR12|R|Opal
mlp01|SR13|R|Zecora
mlp01|SR14|R|Trixie
mlp01|CR01|K|Twilight Sparkle
mlp01|CR02|K|Fluttershy
mlp01|CR03|K|Pinkie Pie
mlp01|CR04|K|Applejack
mlp01|CR05|K|Rainbow Dash
mlp01|CR06|K|Rarity
mlp01|CR07|K|Twilight Sparkle
mlp01|CR08|K|Fluttershy
mlp01|CR09|K|Pinkie Pie
mlp01|CR10|K|Applejack
mlp01|CR11|K|Rainbow Dash
mlp01|CR12|K|Rarity
mlp01|GR01|G|Twilight Sparkle
mlp01|GR02|G|Fluttershy
mlp01|GR03|G|Pinkie Pie
mlp01|GR04|G|Applejack
mlp01|GR05|G|Rainbow Dash
mlp01|GR06|G|Rarity
mlp01|GR07|G|Twilight Sparkle
mlp01|GR08|G|Fluttershy
mlp01|GR09|G|Pinkie Pie
mlp01|GR10|G|Applejack
mlp01|GR11|G|Rainbow Dash
mlp01|GR12|G|Rarity
mlp01|RR01|H|Twilight Sparkle
mlp01|RR02|H|Fluttershy
mlp01|RR03|H|Pinkie Pie
mlp01|RR04|H|Applejack
mlp01|RR05|H|Rainbow Dash
mlp01|RR06|H|Rarity
mlp01|XSPR01|P|Sunlight in the Rain
mlp01|XSPR02|P|Time for Clean-up!
mlp01|XSPR03|P|Deliver letters
mlp01|XSPR05|P|Prepared to Go
mlp01|XSPR07|P|Hair Curling
mlp01|XSPR08|P|Pillow Fight
mlp01|XSPR09|P|Rain Under the Roof
mlp01|XSPR12|P|Hoof Power Test
mlp01|XSPR13|P|Tense Competition
mlp01|XSPR18|P|Accidentally Burnt Book
mlp01|XSPR21|P|Found Scroll
mlp01|XER01-day|P|Golden Oak Library (Day)
mlp01|XER01-night|P|Golden Oak Library (Night)
mlp01|XER02-day|P|Fluttershy's Cottage (Day)
mlp01|XER02-night|P|Fluttershy's Cottage (Night)
mlp01|XER03-day|P|Sugarcube Corner (Day)
mlp01|XER03-night|P|Sugarcube Corner (Night)
mlp01|XER04-day|P|Sweet Apple Acres (Day)
mlp01|XER04-night|P|Sweet Apple Acres (Night)
mlp01|XER05-day|P|Cloudominium (Day)
mlp01|XER05-night|P|Cloudominium (Night)
mlp01|XER06-day|P|Carousel Boutique (Day)
mlp01|XER06-night|P|Carousel Boutique (Night)
mlp01|XCR01|P|Twilight Sparkle
mlp01|XCR02|P|Fluttershy
mlp01|XCR03|P|Pinkie Pie
mlp01|XCR04|P|Applejack
mlp01|XCR05|P|Rainbow Dash
mlp01|XCR06|P|Rarity
mlp01|XCR07|P|Twilight Sparkle
mlp01|XCR08|P|Fluttershy
mlp01|XCR09|P|Pinkie Pie
mlp01|XCR10|P|Applejack
mlp01|XCR11|P|Rainbow Dash
mlp01|XCR12|P|Rarity
mlp01|XGR01|P|Twilight Sparkle
mlp01|XGR02|P|Fluttershy
mlp01|XGR03|P|Pinkie Pie
mlp01|XGR04|P|Applejack
mlp01|XGR05|P|Rainbow Dash
mlp01|XGR06|P|Rarity
mlp01|XRR01|S|Twilight Sparkle
mlp01|XRR02|S|Fluttershy
mlp01|XRR03|S|Pinkie Pie
mlp01|XRR04|S|Applejack
mlp01|XRR05|S|Rainbow Dash
mlp01|XRR06|S|Rarity
$cards$, E'\n')) as line where btrim(line, E' \t\r') <> '') t
on conflict (set_code, number) do nothing;

-- Every card in.
do $$
begin
  if (select count(*) from public.vending_cards c where c.set_code = 'mlp01') <> 191 then
    raise exception 'v147: mlp01 has % cards, not 191', (select count(*) from public.vending_cards c where c.set_code = 'mlp01');
  end if;
end $$;

insert into public.lcs_prices (rarity, price) values ('B', 0.0300), ('E', 0.0200), ('G', 0.2500), ('K', 0.2500)
on conflict (rarity) do nothing;

insert into public.vending_packs (set_name, pack_name, image_url, sort_order, is_active, set_code)
values ('Fantasy Wonderland', 'BP01', '/packs/my-little-pony-fantasy-wonderland.webp', 112, true, 'mlp01')
on conflict (set_name, pack_name) do update
  set image_url = excluded.image_url, sort_order = excluded.sort_order, is_active = excluded.is_active, set_code = excluded.set_code;

-- 0 of 0: nothing left to offer, so build_vending_stock skips it entirely.
insert into public.vending_set_info (set_code, description, total_quantity, claimed_quantity, game)
values ('mlp01', 'Friendship is a card game now.

Fantasy Wonderland opens the My Little Pony Trading Card Game with Twilight Sparkle, Rainbow Dash, Pinkie Pie, Fluttershy, Applejack and Rarity, their pets and friends, and episode cards from the first season. Ruby Rares of the Mane Six, Shining scenes of Ponyville by day and by night, and a Shining Ruby Rare at the top. 5 cards a pack: a scene card in every one, and a Silver Rare or better in most.', 0, 0, 'mlp')
on conflict (set_code) do update set game = excluded.game;

-- open_pack as v130 left it, with a My Little Pony branch (vending_set_info.game = 'mlp') ahead of One Piece's.
do $$
declare d text := pg_get_functiondef('public.open_pack(bigint)'::regprocedure);
  decl_a text := $q$v_commons int; v_uncommons int; v_cards int;$q$;
  op_a text := $q$  if v_game = 'op' then$q$;
begin
  if position('v_mlp_hit' in d) > 0 then return; end if;   -- already done
  if position(decl_a in d) = 0 or position(op_a in d) = 0 then raise exception 'open_pack has changed: update v147 by hand'; end if;
  d := replace(d, decl_a, $q$v_commons int; v_uncommons int; v_cards int; v_mlp_roll float8; v_mlp_hit char(1); v_mlp_like text; v_mlp_shining boolean;$q$);
  d := replace(d, op_a, $q$  -- A My Little Pony pack (v147): 2 Commons, an Uncommon or Sapphire Rare, a scene card (Shining 1 in 20) and a hit
  -- slot, turned over last. A hit of 'U' is no hit: a second Uncommon or Sapphire Rare. A Shining hit (P) is one kind
  -- of Shining card, by its number (XCR..., XSPR..., XGR...).
  if v_game = 'mlp' then
    v_mlp_roll := random();
    v_mlp_hit := case when v_mlp_roll < 1.0 / 640 then 'S'
                      when v_mlp_roll < 1.0 / 640 + 1.0 / 160 + 1.0 / 80 + 1.0 / 20 then 'P'
                      when v_mlp_roll < 1.0 / 640 + 1.0 / 160 + 1.0 / 80 + 2.0 / 20 then 'H'
                      when v_mlp_roll < 1.0 / 640 + 1.0 / 160 + 1.0 / 80 + 2.0 / 20 + 0.1 then 'K'
                      when v_mlp_roll < 1.0 / 640 + 1.0 / 160 + 1.0 / 80 + 2.0 / 20 + 0.2 then 'G'
                      when v_mlp_roll < 1.0 / 640 + 1.0 / 160 + 1.0 / 80 + 2.0 / 20 + 0.55 then 'R'
                      else 'U' end;
    v_mlp_like := case when v_mlp_hit <> 'P' then '%'
                       when v_mlp_roll < 1.0 / 640 + 1.0 / 160 then 'XCR%'
                       when v_mlp_roll < 1.0 / 640 + 1.0 / 160 + 1.0 / 80 then 'XSPR%'
                       else 'XGR%' end;
    v_mlp_shining := random() < 1.0 / 20;
    return query
    with picks as (
      select id, 1 as grp from (select c.id from public.vending_cards c where c.set_code = v_code and c.rarity = 'C' order by random() limit 2) a
      union all select id, 2 from (select c.id from public.vending_cards c where c.set_code = v_code and c.rarity in ('U', 'B')
                                    order by random() limit case when v_mlp_hit = 'U' then 2 else 1 end) b
      union all select id, 3 from (select c.id from public.vending_cards c where c.set_code = v_code
                                      and case when v_mlp_shining then c.rarity = 'P' and c.number like 'XER%' else c.rarity = 'E' end
                                    order by random() limit 1) d
      union all select id, 4 from (select c.id from public.vending_cards c where c.set_code = v_code and v_mlp_hit <> 'U'
                                      and c.rarity = v_mlp_hit and c.number like v_mlp_like order by random() limit 1) e),
    rolled as (select p.id, p.grp, r.center_x, r.center_y, r.corners, r.edges, r.surface, r.border_wear, r.wear_seed, r.crease, r.holes, r.rips
                 from picks p cross join lateral public.roll_card_condition(p.id) r),
    inserted as (insert into public.user_cards (user_id, card_id, user_pack_id, center_x, center_y, corners, edges, surface, border_wear, wear_seed, crease, holes, rips)
                 select me, x.id, p_user_pack_id, x.center_x, x.center_y, x.corners, x.edges, x.surface, x.border_wear, x.wear_seed, x.crease, x.holes, x.rips from rolled x
                 returning user_cards.card_id),
    marked as (update public.user_packs set opened_at = now() where id = p_user_pack_id returning 1)
    select c.id, c.name, c.rarity, c.number, c.image_url, row_number() over (order by x.grp, random())::int,
           x.center_x, x.center_y, x.corners, x.edges, x.surface, x.border_wear, x.wear_seed, x.crease, x.holes, x.rips
      from rolled x join public.vending_cards c on c.id = x.id
     where (select count(*) from inserted) > 0 and (select count(*) from marked) > 0;
    return;
  end if;
  if v_game = 'op' then$q$);
  execute d;
end $$;

-- The home feed: a My Little Pony pull by its own rarity's name (its H, P and S are the pulls worth posting already).
do $$
declare d text := pg_get_functiondef('public.home_feed(timestamptz, integer)'::regprocedure);
  a text := $q$case when vc.rarity = 'S' then 'Secret rare'$q$;
begin
  if position('Shining rare' in d) > 0 then return; end if;   -- already done
  if position(a in d) = 0 then raise exception 'home_feed has changed: update v147 by hand'; end if;
  d := replace(d, a, $q$case when vc.set_code ~ '^mlp[0-9]' then (case vc.rarity when 'S' then 'Shining ruby rare' when 'P' then 'Shining rare' else 'Ruby rare' end)
                when vc.rarity = 'S' then 'Secret rare'$q$);
  execute d;
end $$;
