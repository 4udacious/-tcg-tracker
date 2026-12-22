-- Members can show their Discord photo as their picture instead of their character (Profile -> Your character).
--
--   profiles.avatar.show  'discord' for their Discord photo (profiles.avatar_url); left out for their character
--
-- It's a key in their character choice, so it only applies once they've picked one, and admins' character_reset
-- clears it with the rest. /api/avatar/<id>.webp, which nearly every member picture goes through (the app, the Game
-- Corner's seats), shows the photo when it's set. Their ghost team in the battle game always wears their character:
-- ghost_teams_today reads only the character and colourway (c, p) from avatar.
--
-- Safe to re-run.

/**
 * Members: show your Discord photo (true) or your character (false) as your picture. {ok: false, reason: 'none'} if
 * you haven't picked a character yet.
 */
create or replace function public.character_show_discord(p_discord boolean)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v jsonb;
begin
  if me is null or not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
  update public.profiles
     set avatar = case when coalesce(p_discord, false) then avatar || jsonb_build_object('show', 'discord') else avatar - 'show' end,
         avatar_at = now()
   where id = me and avatar is not null
  returning avatar into v;
  if v is null then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  return jsonb_build_object('ok', true, 'chosen', v);
end $$;

revoke all on function public.character_show_discord(boolean) from public, anon;
grant execute on function public.character_show_discord(boolean) to authenticated;
