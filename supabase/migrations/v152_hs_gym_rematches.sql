-- Hoenn & Sinnoh Gym Leader rematch tickets (Alex, 2026-12-20): one for each of
-- the 16 Hoenn and Sinnoh Gym Leaders (gym 16 to 31), like Johto's and Kanto's
-- (v89): 1 token, one a checkout, on the shelf at random (3% each a restock),
-- one per leader at a time (v112). Change any of it in Admin -> VVM ->
-- Rematches.
--
-- Sold only on the machine in Hoenn & Sinnoh: the game leaves them off your
-- shelf in Kanto & Johto, and while the Hoenn & Sinnoh update (hs_live, v141)
-- is off it doesn't know them at all (supLocked, rematchFoes). The server
-- needs the gym's paid badge milestone (gym:16 to gym:31), as for every
-- rematch ticket: rematch_milestone below learns the new keys, and
-- rematch_needs_win (v89) refuses the checkout without it.
--
-- Safe to re-run: an admin's later edits to price, rate or switch are kept.

insert into public.vvm_supplies (key, kind, name, description, token_price, appearance_rate, is_active, sort_order, max_per_checkout) values
  ('rematch_gym_16', 'item', 'Roxanne Rematch', 'Rematch Roxanne, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 227, 1),
  ('rematch_gym_17', 'item', 'Brawly Rematch', 'Rematch Brawly, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 228, 1),
  ('rematch_gym_18', 'item', 'Wattson Rematch', 'Rematch Wattson, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 229, 1),
  ('rematch_gym_19', 'item', 'Flannery Rematch', 'Rematch Flannery, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 230, 1),
  ('rematch_gym_20', 'item', 'Norman Rematch', 'Rematch Norman, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 231, 1),
  ('rematch_gym_21', 'item', 'Winona Rematch', 'Rematch Winona, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 232, 1),
  ('rematch_gym_22', 'item', 'Tate & Liza Rematch', 'Rematch Tate & Liza, Hoenn Gym Leaders: 1v1 or 2v2', 1.00, 3, true, 233, 1),
  ('rematch_gym_23', 'item', 'Juan Rematch', 'Rematch Juan, Hoenn Gym Leader: 1v1 or 2v2', 1.00, 3, true, 234, 1),
  ('rematch_gym_24', 'item', 'Roark Rematch', 'Rematch Roark, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 235, 1),
  ('rematch_gym_25', 'item', 'Gardenia Rematch', 'Rematch Gardenia, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 236, 1),
  ('rematch_gym_26', 'item', 'Maylene Rematch', 'Rematch Maylene, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 237, 1),
  ('rematch_gym_27', 'item', 'Crasher Wake Rematch', 'Rematch Crasher Wake, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 238, 1),
  ('rematch_gym_28', 'item', 'Fantina Rematch', 'Rematch Fantina, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 239, 1),
  ('rematch_gym_29', 'item', 'Byron Rematch', 'Rematch Byron, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 240, 1),
  ('rematch_gym_30', 'item', 'Candice Rematch', 'Rematch Candice, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 241, 1),
  ('rematch_gym_31', 'item', 'Volkner Rematch', 'Rematch Volkner, Sinnoh Gym Leader: 1v1 or 2v2', 1.00, 3, true, 242, 1)
on conflict (key) do nothing;

/** The milestone a rematch ticket needs: the battle it's a rematch of. Null for any other supply. */
create or replace function public.rematch_milestone(p_key text)
returns text
language sql immutable set search_path to 'public' as $function$
  select m from (values
    ('rematch_gym_0', 'gym:0'),
    ('rematch_gym_1', 'gym:1'),
    ('rematch_gym_2', 'gym:2'),
    ('rematch_gym_3', 'gym:3'),
    ('rematch_gym_4', 'gym:4'),
    ('rematch_gym_5', 'gym:5'),
    ('rematch_gym_6', 'gym:6'),
    ('rematch_gym_7', 'gym:7'),
    ('rematch_gym_8', 'gym:8'),
    ('rematch_gym_9', 'gym:9'),
    ('rematch_gym_10', 'gym:10'),
    ('rematch_gym_11', 'gym:11'),
    ('rematch_gym_12', 'gym:12'),
    ('rematch_gym_13', 'gym:13'),
    ('rematch_gym_14', 'gym:14'),
    ('rematch_gym_15', 'gym:15'),
    ('rematch_elite_will', 'elite:WILL'),
    ('rematch_elite_koga', 'elite:KOGA'),
    ('rematch_elite_bruno', 'elite:BRUNO'),
    ('rematch_elite_karen', 'elite:KAREN'),
    ('rematch_elite_lance', 'elite:LANCE'),
    ('rematch_kanto_lorelei', 'kanto:LORELEI'),
    ('rematch_kanto_bruno', 'kanto:BRUNO'),
    ('rematch_kanto_agatha', 'kanto:AGATHA'),
    ('rematch_kanto_lance', 'kanto:LANCE'),
    ('rematch_kanto_red', 'kanto:RED'),
    ('rematch_alex', 'rival:0'),
    ('rematch_gym_16', 'gym:16'),
    ('rematch_gym_17', 'gym:17'),
    ('rematch_gym_18', 'gym:18'),
    ('rematch_gym_19', 'gym:19'),
    ('rematch_gym_20', 'gym:20'),
    ('rematch_gym_21', 'gym:21'),
    ('rematch_gym_22', 'gym:22'),
    ('rematch_gym_23', 'gym:23'),
    ('rematch_gym_24', 'gym:24'),
    ('rematch_gym_25', 'gym:25'),
    ('rematch_gym_26', 'gym:26'),
    ('rematch_gym_27', 'gym:27'),
    ('rematch_gym_28', 'gym:28'),
    ('rematch_gym_29', 'gym:29'),
    ('rematch_gym_30', 'gym:30'),
    ('rematch_gym_31', 'gym:31')
  ) t(k, m) where k = p_key;
$function$;
