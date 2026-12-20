-- Fixes the home feed and ledger words for the Hoenn & Sinnoh battles after v149.
--
-- v146 (Ethan), v148 (Silver) and v149 (Unc) were each written on their own
-- branch, so each one's battle_feed_label and battle_award_milestone only knew
-- its own battle: run last, v149 dropped Ethan's and Silver's feed posts and
-- ledger names, and labelled Alex's friendly battles "of 4" with four faces
-- (there are seven, v139). Amounts are unchanged (v149's
-- battle_milestone_amount already pays every key).
--
-- Run after v149. Safe to re-run.

-- The feed's words and picture: v149's (Unc), with Ethan and Silver (v146, v148) and all seven of Alex's Hoenn &
-- Sinnoh battles (v139).
create or replace function public.battle_feed_label(p_key text)
returns table (title text, detail text, image_url text, big boolean)
language sql immutable as $$
  with g(i, leader, face, badge) as (values
    (0, 'Falkner', 'falkner', 'zephyr'), (1, 'Bugsy', 'bugsy', 'hive'), (2, 'Whitney', 'whitney', 'plain'), (3, 'Morty', 'morty', 'fog'),
    (4, 'Chuck', 'chuck', 'storm'), (5, 'Jasmine', 'jasmine', 'mineral'), (6, 'Pryce', 'pryce', 'glacier'), (7, 'Clair', 'clair', 'rising'),
    (8, 'Brock', 'brock', 'boulder'), (9, 'Misty', 'misty', 'cascade'), (10, 'Lt. Surge', 'lt_surge', 'thunder'), (11, 'Erika', 'erika', 'rainbow'),
    (12, 'Janine', 'janine', 'soul'), (13, 'Sabrina', 'sabrina', 'marsh'), (14, 'Blaine', 'blaine', 'volcano'), (15, 'Blue', 'blue', 'earth'),
    (16, 'Roxanne', 'roxanne', 'stone'), (17, 'Brawly', 'brawly', 'knuckle'), (18, 'Wattson', 'wattson', 'dynamo'), (19, 'Flannery', 'flannery', 'heat'),
    (20, 'Norman', 'norman', 'balance'), (21, 'Winona', 'winona', 'feather'), (22, 'Tate & Liza', 'tateliza', 'mind'), (23, 'Juan', 'juan', 'rain'),
    (24, 'Roark', 'roark', 'coal'), (25, 'Gardenia', 'gardenia', 'forest'), (26, 'Maylene', 'maylene', 'cobble'), (27, 'Crasher Wake', 'crasherwake', 'fen'),
    (28, 'Fantina', 'fantina', 'relic'), (29, 'Byron', 'byron', 'mine'), (30, 'Candice', 'candice', 'icicle'), (31, 'Volkner', 'volkner', 'beacon')
  ), k as (select split_part(p_key, ':', 1) as kind, split_part(p_key, ':', 2) as arg)
  select
    case
      when k.kind = 'gym' then 'won the ' || upper(g.badge) || ' BADGE'
      when p_key = 'elite:LANCE' then 'became Johto Champion!'
      when k.kind = 'elite' then 'beat Elite Four ' || initcap(k.arg)
      when p_key = 'kanto:RED' then 'beat Red on Mt. Silver!'
      when k.kind = 'kanto' then 'beat Kanto Elite Four ' || initcap(k.arg)
      when p_key = 'hoenn:WALLACE' then 'became Hoenn Champion!'
      when k.kind = 'hoenn' then 'beat Hoenn Elite Four ' || initcap(k.arg)
      when p_key = 'hoenn:SILVER' then 'beat Silver, the Johto rival!'
      when p_key = 'sinnoh:CYNTHIA' then 'became Sinnoh Champion!'
      when p_key = 'sinnoh:ETHAN' then 'beat Ethan, the Johto legend!'
      when k.kind = 'sinnoh' then 'beat Sinnoh Elite Four ' || initcap(k.arg)
      when p_key = 'rival:6' then 'beat Alex and entered the Hall of Fame!'
      when k.kind = 'rival' then 'beat their rival Alex'
      when k.kind = 'hsrival' then 'beat Alex in a friendly rival battle'
      when k.kind in ('herb', 'paul', 'unc') then 'stopped ' || initcap(k.kind) || '''s glitch racket'
    end,
    case
      when k.kind = 'gym' then 'Gym Leader ' || g.leader || ' · ' || (array['Johto', 'Kanto', 'Hoenn', 'Sinnoh'])[g.i / 8 + 1] || ' badge ' || (g.i % 8 + 1) || ' of 8'
      when p_key = 'elite:LANCE' then 'The Elite Four and Champion Lance'
      when k.kind = 'elite' then 'Johto League'
      when p_key = 'kanto:RED' then 'The legend himself'
      when k.kind = 'kanto' then 'Kanto League'
      when p_key = 'hoenn:WALLACE' then 'The Elite Four and Champion Wallace'
      when k.kind = 'hoenn' then 'Hoenn League'
      when p_key = 'hoenn:SILVER' then 'After the Champion'
      when p_key = 'sinnoh:CYNTHIA' then 'The Elite Four and Champion Cynthia'
      when p_key = 'sinnoh:ETHAN' then 'After the Champion'
      when k.kind = 'sinnoh' then 'Sinnoh League'
      when p_key = 'rival:6' then 'The last battle, and Mewtwo'
      when k.kind = 'rival' then 'Rival battle ' || (k.arg::int + 1) || ' of 7'
      when k.kind = 'hsrival' then 'Friendly rival battle ' || (k.arg::int + 1) || ' of 7 · ' || case when k.arg::int >= 3 then 'Sinnoh' else 'Hoenn' end
      when k.kind in ('herb', 'paul') then 'Glitcher battle ' || (k.arg::int + 1) || ' of 4'
      when k.kind = 'unc' then 'Glitcher battle ' || (k.arg::int + 1) || ' of 6 · ' || case when k.arg::int >= 3 then 'Sinnoh' else 'Hoenn' end
    end,
    case
      when k.kind = 'gym' then '/rpg/a/badges/' || g.badge || '.png'
      when k.kind in ('elite', 'kanto', 'hoenn', 'sinnoh') then '/rpg/a/gym-' || lower(k.arg) || '-face.jpg'
      when k.kind = 'rival' then '/rpg/a/rival-' || (array[1, 1, 1, 2, 2, 3, 3])[k.arg::int + 1] || '-face.jpg'
      when k.kind in ('herb', 'paul') then '/rpg/a/' || k.kind || '-face.jpg'
      when k.kind = 'unc' then '/rpg/a/crew-unc-face.jpg'
      when k.kind = 'hsrival' then (array['/rpg/a/alex-hs-face.jpg', '/rpg/a/alex-hs2-face.jpg', '/rpg/a/alex-hs3-face.jpg', '/rpg/a/alex-hs4-face.jpg', '/rpg/a/alex-hs5-face.jpg', '/rpg/a/alex-hs6-face.jpg', '/rpg/a/alex-hs7-face.jpg'])[k.arg::int + 1]
    end,
    p_key in ('elite:LANCE', 'kanto:RED', 'rival:6', 'hoenn:WALLACE', 'hoenn:SILVER', 'sinnoh:CYNTHIA', 'sinnoh:ETHAN')
  from k left join g on k.kind = 'gym' and g.i::text = k.arg
$$;

revoke all on function public.battle_feed_label(text) from public, anon;

-- The ledger note: Ethan, Silver and Unc by name (v146, v148) or kind (v149).
create or replace function public.battle_award_milestone(p_key text)
returns table(ok boolean, reason text, awarded numeric, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
declare
  me     uuid := auth.uid();
  v_pay  numeric(12,2) := public.battle_milestone_amount(p_key);
  v_name text;
begin
  if not public.battle_rewards_allowed() then
    return query select false, 'not_allowed', 0::numeric, coalesce(public.token_balance(me), 0); return;
  end if;
  if v_pay is null then
    return query select false, 'bad_key', 0::numeric, public.token_balance(me); return;
  end if;

  perform pg_advisory_xact_lock(hashtext('battle_award:' || me::text));
  insert into public.battle_milestones (user_id, key, amount) values (me, p_key, v_pay)
  on conflict (user_id, key) do nothing;
  if not found then
    return query select false, 'already_paid', 0::numeric, public.token_balance(me); return;
  end if;

  v_name := case when p_key like 'gym:%' then 'Gym badge' when p_key = 'kanto:RED' then 'Beat Red' when p_key = 'sinnoh:ETHAN' then 'Beat Ethan' when p_key = 'hoenn:SILVER' then 'Beat Silver'
                 when p_key like 'rival:%' or p_key like 'hsrival:%' then 'Rival battle' when p_key like 'herb:%' or p_key like 'paul:%' or p_key like 'unc:%' then 'Glitcher battle'
                 else 'League win' end;
  insert into public.token_ledger (user_id, delta, reason, period, note, bucket)
  values (me, v_pay, 'battle_reward', public.current_token_period(), left(v_name || ' — ' || p_key, 200), 'earned');

  return query select true, 'ok', v_pay, public.token_balance(me);
end $$;
revoke all on function public.battle_award_milestone(text) from public, anon;
grant execute on function public.battle_award_milestone(text) to authenticated;
