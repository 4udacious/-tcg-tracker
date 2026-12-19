-- Alex's five friendly battles in Hoenn & Sinnoh pay tokens like his other rival
-- battles: outside the daily battle-token limit (battle_tokens_per_day) and
-- the monthly earning cap, once per account each (battle_award_milestone, v77).
--
--   hsrival:0   after Roxanne's badge    4 tokens
--   hsrival:1   after Flannery's badge   6 tokens
--   hsrival:2   after Juan's badge       8 tokens
--   hsrival:3   after beating Wallace   10 tokens
--   hsrival:4   after 4 Sinnoh badges   12 tokens
--   hsrival:5   after 8 Sinnoh badges   14 tokens
--   hsrival:6   after beating Cynthia   16 tokens
-- (the game's own numbers: public/rpg/game.js, HS_RIVALS)
--
-- Their win also posts to the home feed (battle_feed_label, v81), with the
-- look Alex wears in that battle.
--
-- Needs v107 (Hoenn & Sinnoh League) first: this repeats its amounts and
-- labels with the two new keys added. Safe to re-run.

create or replace function public.battle_milestone_amount(p_key text)
returns numeric
language sql immutable as $$
  select case
    when p_key in ('gym:0','gym:1','gym:2','gym:3','gym:4','gym:5','gym:6','gym:7') then 8
    when p_key in ('gym:8','gym:9','gym:10','gym:11','gym:12','gym:13','gym:14') then 10
    when p_key = 'gym:15' then 20
    when p_key in ('gym:16','gym:17','gym:18','gym:19','gym:20','gym:21','gym:22','gym:23') then 8
    when p_key in ('gym:24','gym:25','gym:26','gym:27','gym:28','gym:29','gym:30') then 10
    when p_key = 'gym:31' then 20
    when p_key in ('elite:WILL','elite:KOGA','elite:BRUNO','elite:KAREN') then 6
    when p_key = 'elite:LANCE' then 20
    when p_key in ('kanto:LORELEI','kanto:BRUNO','kanto:AGATHA','kanto:LANCE') then 10
    when p_key = 'kanto:RED' then 30
    when p_key in ('hoenn:SIDNEY','hoenn:PHOEBE','hoenn:GLACIA','hoenn:DRAKE') then 6
    when p_key = 'hoenn:WALLACE' then 20
    when p_key in ('sinnoh:AARON','sinnoh:BERTHA','sinnoh:FLINT','sinnoh:LUCIAN') then 10
    when p_key = 'sinnoh:CYNTHIA' then 30
    when p_key = 'rival:0' then 3
    when p_key = 'rival:1' then 4
    when p_key = 'rival:2' then 5
    when p_key = 'rival:3' then 6
    when p_key = 'rival:4' then 8
    when p_key = 'rival:5' then 12
    when p_key = 'rival:6' then 20
    when p_key = 'hsrival:0' then 4
    when p_key = 'hsrival:1' then 6
    when p_key = 'hsrival:2' then 8
    when p_key = 'hsrival:3' then 10
    when p_key = 'hsrival:4' then 12
    when p_key = 'hsrival:5' then 14
    when p_key = 'hsrival:6' then 16
    when p_key = 'herb:0' then 2.5
    when p_key = 'herb:1' then 4
    when p_key = 'herb:2' then 7
    when p_key = 'herb:3' then 10
    when p_key = 'paul:0' then 3
    when p_key = 'paul:1' then 6
    when p_key = 'paul:2' then 8
    when p_key = 'paul:3' then 12
  end::numeric;
$$;
revoke all on function public.battle_milestone_amount(text) from public, anon, authenticated;

-- The feed's words and picture, with the two new battles.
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
      when p_key = 'sinnoh:CYNTHIA' then 'became Sinnoh Champion!'
      when k.kind = 'sinnoh' then 'beat Sinnoh Elite Four ' || initcap(k.arg)
      when p_key = 'rival:6' then 'beat Alex and entered the Hall of Fame!'
      when k.kind = 'rival' then 'beat their rival Alex'
      when k.kind = 'hsrival' then 'beat Alex in a friendly rival battle'
      when k.kind in ('herb', 'paul') then 'stopped ' || initcap(k.kind) || '''s glitch racket'
    end,
    case
      when k.kind = 'gym' then 'Gym Leader ' || g.leader || ' · ' || (array['Johto', 'Kanto', 'Hoenn', 'Sinnoh'])[g.i / 8 + 1] || ' badge ' || (g.i % 8 + 1) || ' of 8'
      when p_key = 'elite:LANCE' then 'The Elite Four and Champion Lance'
      when k.kind = 'elite' then 'Johto League'
      when p_key = 'kanto:RED' then 'The legend himself'
      when k.kind = 'kanto' then 'Kanto League'
      when p_key = 'hoenn:WALLACE' then 'The Elite Four and Champion Wallace'
      when k.kind = 'hoenn' then 'Hoenn League'
      when p_key = 'sinnoh:CYNTHIA' then 'The Elite Four and Champion Cynthia'
      when k.kind = 'sinnoh' then 'Sinnoh League'
      when p_key = 'rival:6' then 'The last battle, and Mewtwo'
      when k.kind = 'rival' then 'Rival battle ' || (k.arg::int + 1) || ' of 7'
      when k.kind = 'hsrival' then 'Friendly rival battle ' || (k.arg::int + 1) || ' of 7 · ' || case when k.arg::int >= 3 then 'Sinnoh' else 'Hoenn' end
      when k.kind in ('herb', 'paul') then 'Glitcher battle ' || (k.arg::int + 1) || ' of 4'
    end,
    case
      when k.kind = 'gym' then '/rpg/a/badges/' || g.badge || '.png'
      when k.kind in ('elite', 'kanto', 'hoenn', 'sinnoh') then '/rpg/a/gym-' || lower(k.arg) || '-face.jpg'
      when k.kind = 'rival' then '/rpg/a/rival-' || (array[1, 1, 1, 2, 2, 3, 3])[k.arg::int + 1] || '-face.jpg'
      when k.kind in ('herb', 'paul') then '/rpg/a/' || k.kind || '-face.jpg'
      when k.kind = 'hsrival' then (array['/rpg/a/alex-hs-face.jpg', '/rpg/a/alex-hs2-face.jpg', '/rpg/a/alex-hs3-face.jpg', '/rpg/a/alex-hs4-face.jpg', '/rpg/a/alex-hs5-face.jpg', '/rpg/a/alex-hs6-face.jpg', '/rpg/a/alex-hs7-face.jpg'])[k.arg::int + 1]
    end,
    p_key in ('elite:LANCE', 'kanto:RED', 'rival:6', 'hoenn:WALLACE', 'sinnoh:CYNTHIA')
  from k left join g on k.kind = 'gym' and g.i::text = k.arg
$$;

revoke all on function public.battle_feed_label(text) from public, anon;

-- The ledger note names them as rival battles.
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

  v_name := case when p_key like 'gym:%' then 'Gym badge' when p_key = 'kanto:RED' then 'Beat Red'
                 when p_key like 'rival:%' or p_key like 'hsrival:%' then 'Rival battle' when p_key like 'herb:%' or p_key like 'paul:%' then 'Glitcher battle'
                 else 'League win' end;
  insert into public.token_ledger (user_id, delta, reason, period, note, bucket)
  values (me, v_pay, 'battle_reward', public.current_token_period(), left(v_name || ' — ' || p_key, 200), 'earned');

  return query select true, 'ok', v_pay, public.token_balance(me);
end $$;

-- Everyday battles: pay up to what's left of today, instead of turning down anything over 5.
create or replace function public.battle_award_tokens(p_amount numeric, p_source text default null)
returns table(ok boolean, reason text, awarded numeric, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
declare
  me      uuid := auth.uid();
  v_cap   numeric(12,2);
  v_used  numeric(12,2);
  v_pay   numeric(12,2);
begin
  if not public.battle_rewards_allowed() then
    return query select false, 'not_allowed', 0::numeric, coalesce(public.token_balance(me), 0); return;
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 50 then
    return query select false, 'bad_amount', 0::numeric, public.token_balance(me); return;
  end if;

  perform pg_advisory_xact_lock(hashtext('battle_award:' || me::text));
  select battle_tokens_per_day into v_cap from public.vending_settings where id;
  select coalesce(sum(a.amount), 0) into v_used from public.battle_awards a
   where a.user_id = me and a.kind = 'tokens' and a.created_at >= public.battle_day_start();
  v_pay := least(round(p_amount, 2), greatest(0, coalesce(v_cap, 0) - v_used));
  if v_pay <= 0 then
    return query select false, 'daily_cap', 0::numeric, public.token_balance(me); return;
  end if;

  insert into public.token_ledger (user_id, delta, reason, period, note, bucket)
  values (me, v_pay, 'battle_reward', public.current_token_period(), left('Battle' || coalesce(' — ' || p_source, ''), 200), 'earned');
  insert into public.battle_awards (user_id, kind, amount, source) values (me, 'tokens', v_pay, left(p_source, 40));

  return query select true, 'ok', v_pay, public.token_balance(me);
end $$;

revoke all on function public.battle_milestone_amount(text) from public, anon, authenticated;
revoke all on function public.battle_award_milestone(text) from public, anon;
grant execute on function public.battle_award_milestone(text) to authenticated;
