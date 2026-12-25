-- Members can change their character (Profile -> Your character -> Change), not just pick it once with Alex.
--
-- character_change swaps the character and colourway of a member who already has one; their pose and their
-- Discord-photo choice (v155's avatar.show) stay as they were. Colourways are still one member's each (v138's unique
-- index), so one in use by someone else is refused ('taken') and stays locked. The one they leave is free again at
-- once: characters_taken stops listing it, so others can pick it and it's an everyday trainer in the battle game again.
-- Their ghost team wears the new one straight away (ghost_teams_today reads avatar c/p as it is).
--
-- Needs v136, v138 and v141 (hs_live). Safe to re-run.

/**
 * Members: change your character to another (or another colourway of the same one). {ok: true, chosen} when it's
 * yours; {ok: false, reason: 'none'} if you haven't picked one yet (pick it with Alex, character_save);
 * {ok: false, reason: 'taken'} when another member has that colourway; {ok: false, reason: 'not_live'} while the
 * Hoenn & Sinnoh update is off.
 */
create or replace function public.character_change(p_character text, p_palette text)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v jsonb; had jsonb;
begin
  if me is null or not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
  if not public.hs_live() then return jsonb_build_object('ok', false, 'reason', 'not_live'); end if;
  if coalesce(p_character, '') !~ '^CH[0-9]{3}$' then raise exception 'Unknown character' using errcode = '22023'; end if;
  if coalesce(p_palette, '') !~ '^[a-z0-9_]{1,40}$' then raise exception 'Unknown colourway' using errcode = '22023'; end if;
  select avatar into had from public.profiles where id = me;
  if had is null then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  if had ->> 'c' = p_character and had ->> 'p' = p_palette then return jsonb_build_object('ok', true, 'chosen', had); end if;
  begin
    update public.profiles set avatar = avatar || jsonb_build_object('c', p_character, 'p', p_palette), avatar_at = now()
     where id = me and avatar is not null
    returning avatar into v;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end;
  if v is null then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  return jsonb_build_object('ok', true, 'chosen', v);
end $$;

revoke all on function public.character_change(text, text) from public, anon;
grant execute on function public.character_change(text, text) to authenticated;
