-- Characters (v136), one member per colourway: a character's colourway (Malik in Plum & Rose, say) belongs to whoever
-- picks it first, and no one else can have it. Their pose is still their own: two members can't both be Plum & Rose
-- Malik, whatever the pose. An admin's character_reset (v136) frees it again.
--
-- Colourways nobody has picked are the battle game's everyday trainers (public/rpg/game.js, drawn trainers), so it
-- reads the taken ones (characters_taken) to leave those out.
--
-- Members can also change their pose whenever they like (character_set_pose, Settings → Profile): the character and
-- colourway stay theirs for keeps, the pose is just how their picture looks.
--
-- Needs v136. If members already share a colourway (v136 let them), the unique index below fails: reset all but the
-- first of them (character_reset) and run it again.
--
-- Safe to re-run.

create unique index if not exists profiles_avatar_colourway
  on public.profiles ((avatar ->> 'c'), (avatar ->> 'p')) where avatar is not null;

/**
 * Members: pick your character, once, in a colourway no one else has. {ok: true, chosen} when it's yours;
 * {ok: false, reason: 'already_chosen', chosen} when you'd already picked (on another device, say);
 * {ok: false, reason: 'taken'} when another member has that colourway.
 */
create or replace function public.character_save(p_character text, p_palette text, p_pose text default 'neutral')
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v jsonb; had jsonb;
begin
  if me is null or not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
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

/** Members: the colourways members have picked, [{"c": "CH031", "p": "plum_rose"}, ...]. Not who has them. */
create or replace function public.characters_taken()
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(distinct jsonb_build_object('c', avatar ->> 'c', 'p', avatar ->> 'p')), '[]'::jsonb)
    from public.profiles where avatar is not null and public.is_member()
$$;

/**
 * Members: show your character in another pose (Settings). Only the pose changes; {ok: false, reason: 'none'} if you
 * haven't picked a character yet.
 */
create or replace function public.character_set_pose(p_pose text)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v jsonb;
begin
  if me is null or not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
  if coalesce(p_pose, '') not in ('neutral', 'annoyed', 'challenge', 'battle_won', 'victory', 'defeated') then
    raise exception 'Unknown pose' using errcode = '22023';
  end if;
  update public.profiles set avatar = jsonb_set(avatar, '{pose}', to_jsonb(p_pose)), avatar_at = now()
   where id = me and avatar is not null
  returning avatar into v;
  if v is null then return jsonb_build_object('ok', false, 'reason', 'none'); end if;
  return jsonb_build_object('ok', true, 'chosen', v);
end $$;

revoke all on function public.character_save(text, text, text) from public, anon;
grant execute on function public.character_save(text, text, text) to authenticated;
revoke all on function public.characters_taken() from public, anon;
grant execute on function public.characters_taken() to authenticated;
revoke all on function public.character_set_pose(text) from public, anon;
grant execute on function public.character_set_pose(text) to authenticated;
