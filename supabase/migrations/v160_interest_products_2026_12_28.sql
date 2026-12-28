-- Weekly interest-check update (2026-12-28): three new sets (one Dragon Ball,
-- two Gundam), four new Pokémon products and twelve product photos.
--
-- New sets and products (English release dates from the sources listed):
--
--   Dragon Ball Super Card Game Fusion World:
--     FB13 Super Awakening     Mar 12 2027, US$4.99 a 12-card pack, 133 card types
--       https://www.dbs-cardgame.com/fw/en/products/01_577.html (posted Dec 19 2026)
--
--   Gundam Card Game:
--     GD08 Astral Brightness   Apr 23 2027, US$4.99 a 12-card pack
--       https://www.gundam-gcg.com/en/products/gd08.html (posted Dec 21 2026)
--     GD09 Newtype Resonance   Jul 30 2027, US$4.99 a 12-card pack
--       https://www.gundam-gcg.com/en/products/gd09.html (posted Dec 21 2026)
--
--   Pokémon TCG (no new main set: nothing after Flowing Fists has been named in English):
--     Special Collections: Mega Lucario Z ex Premium Collection   Mar 6 2027, US$39.99 (reported)
--       (foil and oversize lenticular promo, tech sticker, 8 packs)
--       https://www.pokeguardian.com/3495201_mega-lucario-z-ex-premium-collection-revealed
--     Tins: Stacking Tins (Q1 2027)   Mar 6 2027, US$14.99 each (three designs: Mega
--       Charizard X, Mega Charizard Y and Mega Gardevoir with friends; 3 packs and
--       2 sticker sheets each)
--       https://www.pokeguardian.com/3495202_pokemon-tcg-stacking-tin-q1-2027-revealed
--     The two above also from the distributor PHD Games:
--       https://www.phdgames.com/2026/12/23/pokemon-tcg-mega-lucario-z-stacking-tin-wonderful-waters-mini-tin/
--     30th Celebration: ex Tin Greninja, ex Tin Sylveon   Dec 4 2026 (a foil promo and
--       4 30th Celebration packs each), added at the owner's request
--       https://www.gamestop.com/toys-games/trading-cards/products/pokemon-trading-card-game-30th-celebration-tin-styles-may-vary/448639.html
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70):
--   From www.dbs-cardgame.com (the FB13 page above, FB13_en.webp):
--     FB13 Super Awakening: Single Packs
--   From pokeguardian.com, which hosts The Pokémon Company's product renders:
--     Mega Lucario Z ex Premium Collection, Stacking Tins (the three tins' own
--       renders put side by side), from the pages above
--     Heroic Charge Tin (Pikachu), (Eevee), (M Rayquaza) (added in v135)
--       https://www.pokeguardian.com/3474913_heroic-charge-tin-revealed
--   From TCGplayer's product images (tcgplayer-cdn.tcgplayer.com, product id), the
--   US retail version of each tin:
--     30th Celebration: ex Tin Greninja (718673), ex Tin Sylveon (718674)
--   Riftbound: Legacy (Jan 29 2027, added in v71):
--     Booster Box   https://icv2.com/articles/news/view/63691/next-riftbound-league-legends-tcg-booster-set-hits-preorder
--     Single Packs  https://www.miniaturemarket.com/Riftbound-TCG-Legacy-Booster-Pack-Preorder/UVSRB06BD01-PACK
--   Riftbound: The Reckoning (Apr 30 2027, added in v106):
--     Booster Box   https://www.midwestcards.com/products/riftbound-league-of-legends-the-reckoning-booster-box
--     Single Packs  https://icv2.com/articles/news/view/63805/riftbound-league-legends-tcg-the-reckoning-hits-preorder
--                   (the pack cut out of ICv2's box-and-pack shot)
--
-- New products get image_url in their insert; existing products only get one
-- when theirs is still empty, so an image set from the admin catalog is never
-- replaced. Safe to re-run: an existing set or product is left alone.

-- New sets, below the lowest sort_order already in each game (newest first).
insert into public.sets (name, set_type, sort_order, game)
select v.name, v.set_type,
       (select coalesce(min(s.sort_order), 1) from public.sets s where s.game = v.game) - v.step,
       v.game
  from (values
    ('FB13 Super Awakening',   'standard', 'dragon_ball', 1),
    ('GD08 Astral Brightness', 'standard', 'gundam',      1),
    ('GD09 Newtype Resonance', 'standard', 'gundam',      2)
  ) as v(name, set_type, game, step)
on conflict (name) do nothing;

-- New products, after the ones already in each set.
insert into public.products (set_id, name, sort_order, image_url)
select s.id, v.product_name,
       (select coalesce(max(p.sort_order), 0) from public.products p where p.set_id = s.id) + v.step,
       case when v.has_image then
         '/products/'
         || trim(both '-' from lower(regexp_replace(s.name || ' ' || v.product_name, '[^a-zA-Z0-9]+', '-', 'g')))
         || '.jpg'
       end
  from public.sets s
  join (values
    ('FB13 Super Awakening',   'Booster Box',                          1, false),
    ('FB13 Super Awakening',   'Single Packs',                         2, true),
    ('GD08 Astral Brightness', 'Booster Box',                          1, false),
    ('GD08 Astral Brightness', 'Single Packs',                         2, false),
    ('GD09 Newtype Resonance', 'Booster Box',                          1, false),
    ('GD09 Newtype Resonance', 'Single Packs',                         2, false),
    ('Special Collections',    'Mega Lucario Z ex Premium Collection', 1, true),
    ('Tins',                   'Stacking Tins (Q1 2027)',              1, true),
    ('30th Celebration',       'ex Tin Greninja',                      1, true),
    ('30th Celebration',       'ex Tin Sylveon',                       2, true)
  ) as v(set_name, product_name, step, has_image)
    on s.name = v.set_name
on conflict (set_id, name) do nothing;

-- Photos for products already in the catalog; only fills an empty image_url.
update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s, (values
    ('Tins',                     'Heroic Charge Tin (Pikachu)'),
    ('Tins',                     'Heroic Charge Tin (Eevee)'),
    ('Tins',                     'Heroic Charge Tin (M Rayquaza)'),
    ('Riftbound: Legacy',        'Booster Box'),
    ('Riftbound: Legacy',        'Single Packs'),
    ('Riftbound: The Reckoning', 'Booster Box'),
    ('Riftbound: The Reckoning', 'Single Packs')
  ) as v(set_name, product_name)
 where s.id = p.set_id
   and s.name = v.set_name
   and p.name = v.product_name
   and p.image_url is null;
