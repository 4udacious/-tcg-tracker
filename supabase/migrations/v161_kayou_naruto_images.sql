-- Weekly interest-check update (2026-12-28, second run): product photos for
-- Kayou's Naruto set. No new sets or products: v160, earlier the same day,
-- already added everything newly announced.
--
-- Kayou NRSA03 Chapter Jin (Series 3), game 'naruto', released April 2026 and
-- added in v75 without photos because Kayou's site wasn't reachable then.
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70),
-- from retailers' product pages (Kayou's own site has no page for this set):
--   Booster Box, Single Packs
--     https://thetcgcollect.com/products/kayou-naruto-smriti-chapter-jin-003-booster-box
--   Collector Box (the 5-pack US box)
--     https://www.danireon.com/products/kayou-naruto-smritri-heaven-scroll-chapter-jin-series-3-collector-box
--
-- Only fills an empty image_url, so an image set from the admin catalog is
-- never replaced. Safe to re-run.
update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s
 where s.id = p.set_id
   and s.name = 'Kayou NRSA03 Chapter Jin (Series 3)'
   and p.name in ('Booster Box', 'Collector Box', 'Single Packs')
   and p.image_url is null;
