-- Weekly interest-check update (2026-12-07): one new Dragon Ball set, six new
-- Pokémon products and three product photos.
--
-- New sets and products (English release dates from the sources listed):
--
--   Pokémon TCG (no new main set: nothing after Flowing Fists has been named in English):
--     Tins: Heroic Charge Tin (Pikachu), (Eevee), (M Rayquaza)   Feb 12 2027, US$26.99 each
--       (a Pikachu ex, Eevee ex or Mega Rayquaza ex promo; 2 Flowing Fists, 1 Delta Reign
--       and 1 Pitch Black pack). Revealed by The Pokémon Company in early December 2026.
--       https://www.pokebeach.com/2026/12/heroic-charge-tins-revealed-for-february-featuring-pikachu-ex-eevee-ex-and-mega-rayquaza-ex
--       https://www.pokeguardian.com/3474913_heroic-charge-tin-revealed
--       (PokeGuardian first gave an unconfirmed US$21.99; the later reports say US$26.99.)
--     Tins: Wonderful Waters Mini Tins   Jan 29 2027, US$9.99 each (five designs whose art
--       joins into one scene; 2 packs, a sticker sheet and an art card each)
--       https://pokemoncard.io/article/wonderful-waters-mini-tins-revealed-featuring-five-designs
--       https://www.pokeguardian.com/3450977_wonderful-waters-mini-tin-collection-revealed
--     Special Collections: Mega Rayquaza ex Premium Tournament Collection   Feb 12 2027, US$49.99
--       (Dragon Shield sleeves and deck box, 8 packs, foil promos)
--       https://icv2.com/articles/news/view/63760/new-pokemon-tcg-premium-tournament-collection-inbound
--       https://www.wargamer.com/pokemon-trading-card-game/mega-rayquaza-premium-tournament-collection
--       (first listed for Nov 20 2026, then moved to Feb 12 2027)
--     Special Collections: Valentine's Box   Jan 15 2027, US$14.99 (20 three-card
--       Collect & Share packs, a mailbox box, stickers); TCGplayer 735297, "Valentine's Day Box"
--       https://icv2.com/articles/news/view/63755/the-pokemon-company-already-gearing-up-valentines-day
--       https://www.pokeguardian.com/3429509_pokemon-tcg-valentine-s-box-revealed
--       (ICv2 and PokeGuardian give Jan 15 2027; PokeBeach's first report, via Dexerto, said Jan 27.)
--
--   Dragon Ball Super Card Game Fusion World:
--     ST02 Story Booster 02 (special)   Jan 15 2027, US$5.99 a 12-card pack, 85 card types.
--       Official product page (posted Nov 29 2026):
--       https://www.dbs-cardgame.com/fw/en/products/01_544.html
--       TCGplayer lists a 24-pack Booster Box (735951) and the pack (735953), group "Story Booster 02".
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70):
--   From TCGplayer's product images (tcgplayer-cdn.tcgplayer.com, product id):
--     Special Collections: Valentine's Box (735297)
--     Special Collections: 2027 Pokemon Day Collection (736404; product added in v121)
--   From www.dbs-cardgame.com (the ST02 product page above, ST02.webp):
--     ST02 Story Booster 02: Single Packs
--
-- New products get image_url in their insert; the existing product only gets one
-- when its is still empty, so an image set from the admin catalog is never
-- replaced. Safe to re-run: an existing set or product is left alone.

-- New set, below the lowest sort_order already in its game.
insert into public.sets (name, set_type, sort_order, game)
select v.name, v.set_type,
       (select coalesce(min(s.sort_order), 1) from public.sets s where s.game = v.game) - v.step,
       v.game
  from (values
    ('ST02 Story Booster 02', 'special', 'dragon_ball', 1)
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
    ('Tins',                  'Heroic Charge Tin (Pikachu)',                   1, false),
    ('Tins',                  'Heroic Charge Tin (Eevee)',                     2, false),
    ('Tins',                  'Heroic Charge Tin (M Rayquaza)',                3, false),
    ('Tins',                  'Wonderful Waters Mini Tins',                    4, false),
    ('Special Collections',   'Mega Rayquaza ex Premium Tournament Collection', 1, false),
    ('Special Collections',   'Valentine''s Box',                              2, true),
    ('ST02 Story Booster 02', 'Booster Box',                                   1, false),
    ('ST02 Story Booster 02', 'Single Packs',                                  2, true)
  ) as v(set_name, product_name, step, has_image)
    on s.name = v.set_name
on conflict (set_id, name) do nothing;

-- Photo for a product already in the catalog; only fills an empty image_url.
update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s, (values
    ('Special Collections', '2027 Pokemon Day Collection')
  ) as v(set_name, product_name)
 where s.id = p.set_id
   and s.name = v.set_name
   and p.name = v.product_name
   and p.image_url is null;
