-- Weekly interest-check update (2026-12-28, second run): Dragon Ball's two
-- Anniversary Sets, and product photos for Kayou's Naruto set.
--
-- New set 'Fusion World Anniversary Sets' (Dragon Ball Super Card Game Fusion
-- World), added at the owner's request. Each product is a boxed set of 10
-- alt-art foil cards, energy markers, a card case and a storage box, with no
-- booster packs, so they share a set of their own:
--   3rd Anniversary Set   January 2027, price TBA (posted Dec 19 2026)
--     https://www.dbs-cardgame.com/fw/en/products/01_580.html
--   2nd Anniversary Set   Sep 18 2026, US$89
--     https://www.dbs-cardgame.com/fw/en/products/01_348.html
--
-- Kayou NRSA03 Chapter Jin (Series 3), game 'naruto', released April 2026, was
-- added in v75 without photos because Kayou's site wasn't reachable then.
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70):
--   Both Anniversary Sets: the official pages above
--   Kayou, from retailers' pages (Kayou's own site has no page for this set):
--     Booster Box, Single Packs
--       https://thetcgcollect.com/products/kayou-naruto-smriti-chapter-jin-003-booster-box
--     Collector Box (the 5-pack US box)
--       https://www.danireon.com/products/kayou-naruto-smritri-heaven-scroll-chapter-jin-series-3-collector-box
--
-- Safe to re-run: an existing set or product is left alone, and an image set
-- from the admin catalog is never replaced.

insert into public.sets (name, set_type, sort_order, game)
select 'Fusion World Anniversary Sets', 'special',
       (select coalesce(min(s.sort_order), 1) from public.sets s where s.game = 'dragon_ball') - 1,
       'dragon_ball'
on conflict (name) do nothing;

insert into public.products (set_id, name, sort_order, image_url)
select s.id, v.name, v.sort_order,
       '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || v.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s
  cross join (values ('3rd Anniversary Set', 1), ('2nd Anniversary Set', 2)) as v(name, sort_order)
 where s.name = 'Fusion World Anniversary Sets'
on conflict (set_id, name) do nothing;

-- Photos for products already in the catalog; only fills an empty image_url.
update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s
 where s.id = p.set_id
   and s.name = 'Kayou NRSA03 Chapter Jin (Series 3)'
   and p.name in ('Booster Box', 'Collector Box', 'Single Packs')
   and p.image_url is null;
