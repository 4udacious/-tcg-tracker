-- Weekly interest-check update (2026-11-30): three product photos for the
-- Gundam Card Game. No new sets or products this week: nothing new was
-- officially named in English for any of the seven games since v121.
--
-- (Numbered v129, not v127: open PRs already use v127_defence_usage and
-- v128_card_show.)
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70),
-- all from Bandai's official site, www.gundam-gcg.com:
--   GD07 Blazing Fist (Jan 29 2027, set added in v71)
--     Booster Box   /gcg/bccard/en/news/2026/11/27/rJwGZLHvqz6IVGTZ/GD07_thumbnail_box_en.webp
--     Single Packs  /gcg/bccard/en/news/2026/11/25/Np0n3UjzjvXXyUpE/GD07_thumbnail_en.webp
--                   (both shown on https://www.gundam-gcg.com/en/products/gd07.html;
--                   the box shot carries Bandai's "SAMPLE" watermark)
--   EB02 Cosmic Crisis (Feb 26 2027, set added in v71)
--     Single Packs  /gcg/bccard/en/news/2026/11/30/hjkoCOch7bSUisq1/GD07_thumbnail_en.webp
--                   (the English EB02 pack, despite the file name; shown on
--                   https://www.gundam-gcg.com/en/products/eb02.html, "SAMPLE" watermark)
--
-- Only fills an empty image_url, so an image set from the admin catalog is
-- never replaced. Safe to re-run.

update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s, (values
    ('GD07 Blazing Fist',  'Booster Box'),
    ('GD07 Blazing Fist',  'Single Packs'),
    ('EB02 Cosmic Crisis', 'Single Packs')
  ) as v(set_name, product_name)
 where s.id = p.set_id
   and s.name = v.set_name
   and p.name = v.product_name
   and p.image_url is null;
