-- Flowing Fists (ME07, Feb 6 2027): three smaller retail products on the interest check, after the six v121
-- brought the set to. No main set here carried these formats before; these are added on request.
--
--   3-Pack Blister      three packs and a foil Wimpod promo        TCGplayer 735058, "3-Pack Blister [Wimpod]"
--   Checklane Blister   one pack, a Tynamo promo and a coin        TCGplayer 735060, "Single Pack Blister [Tynamo]"
--   Sleeved Booster     one pack in a sleeve                       TCGplayer 735047, "Sleeved Booster Pack"
--
-- Retailers list all three for Feb 6 2027 (Steel City and Miniature Market list the blisters as "3-Pack Blister"
-- and "Checklane Blister"). There's no official MSRP yet. TCGplayer also lists four Premium Checklane Blisters
-- (Bastiodon, Primarina, and Armarouge and Silvally as Target exclusives), a different product, not added here.
--
-- Images (JPEG, 200 px wide, the white margin trimmed, named by the slug rule of v8/v45/v70), from TCGplayer's
-- product images (tcgplayer-cdn.tcgplayer.com, the product ids above).
--
-- Safe to re-run: an existing product is left alone, and an image is only set where there's none.

insert into public.products (set_id, name, sort_order, image_url)
select s.id, v.product_name,
       (select coalesce(max(p.sort_order), 0) from public.products p where p.set_id = s.id) + v.step,
       '/products/' || trim(both '-' from lower(regexp_replace(s.name || ' ' || v.product_name, '[^a-zA-Z0-9]+', '-', 'g'))) || '.jpg'
  from public.sets s
  join (values
    ('3-Pack Blister',    1),
    ('Checklane Blister', 2),
    ('Sleeved Booster',   3)
  ) as v(product_name, step) on true
 where s.name = 'Flowing Fists'
on conflict (set_id, name) do nothing;

update public.products p
   set image_url = '/products/' || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g'))) || '.jpg'
  from public.sets s
 where s.id = p.set_id and s.name = 'Flowing Fists'
   and p.name in ('3-Pack Blister', 'Checklane Blister', 'Sleeved Booster')
   and p.image_url is null;
