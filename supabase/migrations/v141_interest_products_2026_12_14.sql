-- Weekly interest-check update (2026-12-14): two booster box photos for
-- Dragon Ball Super Card Game Fusion World. No new sets or products this week:
-- nothing new was officially named in English for any of the seven games
-- since v135 (open PR #234).
--
-- (Numbered v141: main is at v140, and open PRs already use v127, v128,
-- v135, v137 and v138.)
--
-- Images (JPEG, 200 px wide, on white, named by the slug rule of v8/v45/v70),
-- from TCGplayer's product images (tcgplayer-cdn.tcgplayer.com, product id);
-- both are Bandai's English-version box renders:
--   FB12 Reach the God (Dec 18 2026 per www.dbs-cardgame.com; TCGplayer
--   lists Dec 11; set added in v71)
--     Booster Box   707521 ("Reach the God Booster Box")
--   ST02 Story Booster 02 (Jan 15 2027, set added in v135, PR #234)
--     Booster Box   735951 ("Story Booster 02 Booster Box")
--     ST02 isn't on main yet. If this migration is applied before v135, the
--     ST02 row below simply matches nothing; apply v135 first (or re-run this
--     one after it) so the box gets its photo.
--
-- Only fills an empty image_url, so an image set from the admin catalog is
-- never replaced. Safe to re-run.

update public.products p
   set image_url = '/products/'
       || trim(both '-' from lower(regexp_replace(s.name || ' ' || p.name, '[^a-zA-Z0-9]+', '-', 'g')))
       || '.jpg'
  from public.sets s, (values
    ('FB12 Reach the God',    'Booster Box'),
    ('ST02 Story Booster 02', 'Booster Box')
  ) as v(set_name, product_name)
 where s.id = p.set_id
   and s.name = v.set_name
   and p.name = v.product_name
   and p.image_url is null;
