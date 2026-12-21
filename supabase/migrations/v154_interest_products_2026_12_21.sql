-- Weekly interest-check update (2026-12-21): one new Naruto Card Game product
-- and two Pokémon product photos.
--
-- New product
--   Naruto Card Game (game 'naruto'), set 'Naruto Card Game Starter Decks'
--   (added in v71):
--     Limited Starter Set (Naruto Uzumaki & Sasuke Uchiha)   Apr 9 2027
--       Both Starter Decks (ST-01 and ST-02), exclusive sleeves and a promo
--       card pack, sold before the game's June 25 2027 launch. Announced at
--       Jump Festa 2027 (Dec 19-20 2026); listed on the official site on
--       Dec 21 2026.
--       https://www.naruto-cardgame.com/en/products/decks/starter-set.php
--       https://www.naruto-cardgame.com/en/news/jumpfesta-2027-report.php
--     No image: the official site only shows a plain placeholder box render,
--     and it isn't on TCGplayer yet.
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70),
-- from TCGplayer's product images (tcgplayer-cdn.tcgplayer.com, product id);
-- both products were added in v135 without a photo:
--   Special Collections: Mega Rayquaza ex Premium Tournament Collection
--     (Feb 12 2027)   739092
--   Tins: Wonderful Waters Mini Tins (Jan 29 2027)   739414
--     ("Wonderful Waters Mini Tin [Set of 5]", all five designs)
--
-- Safe to re-run: the insert skips a product that already exists, and the
-- update only fills an empty image_url, so an image set from the admin
-- catalog is never replaced.

insert into public.products (set_id, name, sort_order, image_url)
select s.id, 'Limited Starter Set (Naruto Uzumaki & Sasuke Uchiha)',
       (select coalesce(max(p.sort_order), 0) from public.products p where p.set_id = s.id) + 1,
       null
  from public.sets s
 where s.name = 'Naruto Card Game Starter Decks'
on conflict (set_id, name) do nothing;

update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s, (values
    ('Special Collections', 'Mega Rayquaza ex Premium Tournament Collection'),
    ('Tins',                'Wonderful Waters Mini Tins')
  ) as v(set_name, product_name)
 where s.id = p.set_id
   and s.name = v.set_name
   and p.name = v.product_name
   and p.image_url is null;
