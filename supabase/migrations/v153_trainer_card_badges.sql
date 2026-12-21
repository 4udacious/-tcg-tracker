-- The battle game's badge case on the trainer card (Alex, 2026-12-21): the
-- badges a member has won in the battle game, region by region, and their
-- Hall of Fame team, for their trainer card (components/TrainerCard.tsx),
-- where it moved from the game's Party screen.
--
--   get_battle_badges(user)   that member's badge case, or null if they have
--                             no save
--
-- Read from their save (game_saves, v60), which only its owner can read, so
-- this hands out just the badge case: the Johto and Kanto badges (gym 0 to
-- 15), the Hoenn and Sinnoh badges (gym 16 to 31), whether Kanto, Hoenn and
-- Sinnoh are open to them, and their Hall of Fame team kept to what the
-- emblem shows (battle_emblem_team, v87). Hoenn and Sinnoh stay out while
-- the update is off for the caller (hs_live, v141).
--
-- Safe to re-run.

create or replace function public.get_battle_badges(p_user uuid)
returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with s as (
    select g.data from public.game_saves g
     where g.user_id = p_user and auth.uid() is not null and public.is_member()
  ), hs as (select public.hs_live() as live)
  select jsonb_build_object(
    'badges', coalesce((select jsonb_agg(distinct (b #>> '{}')::int)
                          from jsonb_array_elements(case when jsonb_typeof(s.data->'badges') = 'array' then s.data->'badges' else '[]' end) b
                         where (b #>> '{}') ~ '^[0-9]{1,2}$' and (b #>> '{}')::int between 0 and 15), '[]'::jsonb),
    'champion', coalesce(s.data->'champion' = 'true'::jsonb, false),
    'hs_badges', case when hs.live then coalesce((select jsonb_agg(distinct (b #>> '{}')::int)
                          from jsonb_array_elements(case when jsonb_typeof(s.data->'hsBadges') = 'array' then s.data->'hsBadges' else '[]' end) b
                         where (b #>> '{}') ~ '^[0-9]{1,2}$' and (b #>> '{}')::int between 16 and 31), '[]'::jsonb) else '[]'::jsonb end,
    'hoenn', hs.live and coalesce(s.data->'hsStarted' = 'true'::jsonb, false),
    'sinnoh', hs.live and coalesce(s.data->'hs'->'hoenn' = 'true'::jsonb, false),
    'fame', public.battle_emblem_team(s.data->'fame'->'team')
  )
  from s, hs;
$function$;

revoke all on function public.get_battle_badges(uuid) from public, anon;
grant execute on function public.get_battle_badges(uuid) to authenticated;
