-- The Prestige Token (the battle game, Hoenn & Sinnoh update): sold in the
-- VVM, very rarely, and one per member per day.
--
--   appearance_rate 2   rolled onto the shelf about 1 restock in 50
--   max_per_checkout 1  one in a checkout
--   daily_limit 1       one a day per member (v86's limits, Seattle's day)
--
-- The game leaves it off your shelf until you've been to Hoenn & Sinnoh with
-- the update live (supLocked), and it doesn't sell back: vvm_sell_price only
-- prices the items it lists, and this isn't one.
--
-- Safe to re-run: an admin's later edits to price or rate are kept.

insert into public.vvm_supplies (key, kind, name, description, token_price, appearance_rate, is_active, sort_order, max_per_checkout, daily_limit) values
  ('prestige_token', 'item', 'Prestige Token', 'A strong Pokémon starts again for Hoenn & Sinnoh: down to the bottom of your level range, every IV +10 to 30', 5.00, 2, true, 98, 1, 1)
on conflict (key) do nothing;
