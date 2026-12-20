-- One switch for the Hoenn & Sinnoh update, like v59's for wild and trainer
-- battles: everything that came with it goes live for members together, when
-- an admin turns it on (Admin -> VVM -> Game). Admins always have it, to test.
--
--   vending_settings.hs_live   the Hoenn & Sinnoh region (Travel, its gyms,
--                              Elite Fours, Champions and Alex's friendly
--                              battles there), the battle tactics (guard,
--                              heavy blows, stun) and Alex's lesson, the new
--                              everyday trainers, the Gen 3 and 4 Pokemon and
--                              moves, and picking your character with Alex
--
-- It starts off. The game reads it from battle_modes() (its new `hs` column),
-- the app's profile and settings pages from hs_live() below, and
-- character_save refuses a member's pick while it's off.
--
-- Needs v136 and v138 (characters) and v105 (battle_modes' last shape) first.
-- Safe to re-run.

alter table public.vending_settings
  add column if not exists hs_live boolean not null default false;

comment on column public.vending_settings.hs_live is
  'The Hoenn & Sinnoh update (region, battle tactics, new trainers, Pokemon and moves, character picking) is live for members. Admins always have it.';

-- Is the update live for the caller? (Admins: always.)
create or replace function public.hs_live()
returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce(public.is_admin() or (select s.hs_live from public.vending_settings s where s.id), false)
$$;

-- What the caller may meet in the game right now: v105's, and the update.
drop function if exists public.battle_modes();
create function public.battle_modes()
returns table (wild boolean, trainers boolean, heal_price numeric, find_chance numeric, pool_days integer, hs boolean)
language sql stable security definer set search_path to 'public' as $$
  select coalesce(public.is_admin() or s.wild_live, false),
         coalesce(public.is_admin() or s.battle_rewards_open, false),
         s.battle_heal_price,
         s.battle_find_chance,
         s.wild_pool_days,
         coalesce(public.is_admin() or s.hs_live, false)
    from public.vending_settings s
   where s.id and auth.uid() is not null and public.is_member()
$$;

-- Admins: switch one kind on or off for members (v59's, and 'hs').
create or replace function public.set_battle_mode(p_kind text, p_on boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can switch battles on or off';
  end if;
  if p_kind = 'wild' then
    update public.vending_settings set wild_live = coalesce(p_on, false), updated_at = now(), updated_by = auth.uid() where id;
  elsif p_kind = 'trainers' then
    update public.vending_settings set battle_rewards_open = coalesce(p_on, false), updated_at = now(), updated_by = auth.uid() where id;
  elsif p_kind = 'hs' then
    update public.vending_settings set hs_live = coalesce(p_on, false), updated_at = now(), updated_by = auth.uid() where id;
  else
    raise exception 'Unknown battle kind: %', p_kind using errcode = '22023';
  end if;
  return coalesce(p_on, false);
end $$;

/*
 * v138's character_save, refusing a member's pick while the update is off:
 * {ok: false, reason: 'not_live'}. Otherwise the same.
 */
create or replace function public.character_save(p_character text, p_palette text, p_pose text default 'neutral')
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v jsonb; had jsonb;
begin
  if me is null or not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
  if not public.hs_live() then return jsonb_build_object('ok', false, 'reason', 'not_live'); end if;
  if coalesce(p_character, '') !~ '^CH[0-9]{3}$' then raise exception 'Unknown character' using errcode = '22023'; end if;
  if coalesce(p_palette, '') !~ '^[a-z0-9_]{1,40}$' then raise exception 'Unknown colourway' using errcode = '22023'; end if;
  if coalesce(p_pose, 'neutral') not in ('neutral', 'annoyed', 'challenge', 'battle_won', 'victory', 'defeated') then
    raise exception 'Unknown pose' using errcode = '22023';
  end if;
  select avatar into had from public.profiles where id = me;
  if had is not null then return jsonb_build_object('ok', false, 'reason', 'already_chosen', 'chosen', had); end if;
  v := jsonb_build_object('c', p_character, 'p', p_palette, 'pose', coalesce(p_pose, 'neutral'));
  begin
    update public.profiles set avatar = v, avatar_at = now() where id = me and avatar is null;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end;
  if found then return jsonb_build_object('ok', true, 'chosen', v); end if;
  select avatar into had from public.profiles where id = me;
  return jsonb_build_object('ok', false, 'reason', 'already_chosen', 'chosen', had);
end $$;

revoke execute on function public.hs_live() from public, anon;
revoke execute on function public.battle_modes() from public, anon;
revoke execute on function public.set_battle_mode(text, boolean) from public, anon;
revoke execute on function public.character_save(text, text, text) from public, anon;
grant execute on function public.hs_live() to authenticated;
grant execute on function public.battle_modes() to authenticated;
grant execute on function public.set_battle_mode(text, boolean) to authenticated;
grant execute on function public.character_save(text, text, text) to authenticated;
