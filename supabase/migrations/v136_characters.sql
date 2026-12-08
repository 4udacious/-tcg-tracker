-- Members' characters: everyone picks their picture from the drawn characters (public/characters/catalog.json), a
-- colourway and a pose, all free. They pick once, with Alex in the battle game (public/rpg/game.js, LOOK): after the
-- orientation, or after his lesson for players who started before it. It's for keeps: members can't change it, but
-- an admin can let one pick again (character_reset, Admin -> Roles). It replaces the trainer sprite as the picture
-- shown everywhere; a member who hasn't picked yet keeps their trainer sprite or Discord photo.
--
--   profiles.avatar     {"c": "CH014", "p": "mint", "pose": "neutral"}, or null until they've picked
--   profiles.avatar_at  when it last changed: pictures are cached by it (/api/avatar/<id>.webp?v=...)
--
-- character_save() is how members set it (profiles_guard lets members change only their name and icon directly), and
-- it takes a choice only while they have none. The game offers only the catalog's choices; this checks their shape.
--
-- The Game Corner's seats and machines now show members' pictures through /api/avatar/<id>.webp (their character,
-- else their old picture), so the tables can also show a pose for the moment: a win, a loss.
--
-- Safe to re-run.

alter table public.profiles
  add column if not exists avatar jsonb,
  add column if not exists avatar_at timestamptz;

/**
 * Members: pick your character, once. {ok: true, chosen} when it's taken; {ok: false, reason: 'already_chosen',
 * chosen: the one you have} when you'd already picked (on another device, say).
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
  v := jsonb_build_object('c', p_character, 'p', p_palette, 'pose', coalesce(p_pose, 'neutral'));
  update public.profiles set avatar = v, avatar_at = now() where id = me and avatar is null;
  if found then return jsonb_build_object('ok', true, 'chosen', v); end if;
  select avatar into had from public.profiles where id = me;
  return jsonb_build_object('ok', false, 'reason', 'already_chosen', 'chosen', had);
end $$;

/** Admins: let a member pick their character again, with Alex on their next tap. Their old picture shows until then. */
create or replace function public.character_reset(p_member uuid)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'admins_only' using errcode = 'P0001'; end if;
  update public.profiles set avatar = null, avatar_at = now() where id = p_member;
end $$;

/** A member's picture, for a page that only has their id: their character, else their old picture. Internal. */
create or replace function public.member_pic(p_id uuid, p_at timestamptz)
returns text
language sql immutable as $$
  select '/api/avatar/' || p_id::text || '.webp' || coalesce('?v=' || floor(extract(epoch from p_at) * 1000)::bigint::text, '')
$$;

/** v117's view of the tables, with members' pictures. Internal. */
create or replace function public.game_corner_bj_view(p_me uuid)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'mine', (select jsonb_build_object('table', s.table_no, 'seat', s.seat) from public.game_corner_bj_seats s where s.user_id = p_me),
    'tables', coalesce(jsonb_agg(jsonb_build_object(
      'table', t.table_no,
      'high', t.high_roller,
      'phase', t.phase,
      'round', t.round,
      'bets_close_at', t.bets_close_at,
      'turn', case when t.phase = 'playing' then jsonb_build_object('seat', t.turn_seat, 'hand', t.turn_hand, 'ends_at', t.turn_ends_at) end,
      'dealer', case when t.phase = 'playing' then to_jsonb(array[t.dealer[1], -1]) else to_jsonb(t.dealer) end,
      'done_at', t.done_at,
      'next_at', t.next_at,
      'shoe_left', case when t.shoe is null then 312 else array_length(t.shoe, 1) - t.shoe_pos end,
      'seats', (select jsonb_agg(jsonb_build_object(
          'seat', s.seat,
          'player', case when s.user_id is not null and s.seen_at > now() - interval '2 minutes' then coalesce(p.display_name, p.username) end,
          'avatar', case when s.user_id is not null and s.seen_at > now() - interval '2 minutes' then public.member_pic(p.id, p.avatar_at) end,
          'mine', coalesce(s.user_id = p_me, false),
          'hands', coalesce((select jsonb_agg(jsonb_build_object(
                'hand', h.hand, 'player', coalesce(hp.display_name, hp.username), 'mine', h.user_id = p_me,
                'cards', to_jsonb(h.cards), 'bet', h.bet, 'doubled', h.doubled, 'split', h.split,
                'status', h.status, 'result', h.result, 'payout', h.payout) order by h.hand)
              from public.game_corner_bj_hands h join public.profiles hp on hp.id = h.user_id
             where h.table_no = t.table_no and h.round = t.round and h.seat = s.seat), '[]'::jsonb)) order by s.seat)
        from public.game_corner_bj_seats s left join public.profiles p on p.id = s.user_id
       where s.table_no = t.table_no)) order by t.table_no), '[]'::jsonb))
  from public.game_corner_bj_tables t
$$;

/** v119's state, with members' pictures. */
create or replace function public.game_corner_state()
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s public.game_corner_settings; v_slots jsonb; v_t smallint;
begin
  if not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
  select * into s from public.game_corner_settings where id;
  perform public.game_corner_roulette_settle();
  update public.game_corner_slots set seen_at = now() where user_id = me;
  update public.game_corner_bj_seats set seen_at = now() where user_id = me;
  for v_t in select table_no from public.game_corner_bj_tables order by table_no loop
    perform public.game_corner_bj_advance(v_t);
  end loop;

  select jsonb_agg(jsonb_build_object(
           'machine', m.machine,
           'high', m.high_roller,
           'player', case when m.user_id is not null and m.seen_at > now() - interval '2 minutes' then coalesce(p.display_name, p.username) end,
           'avatar', case when m.user_id is not null and m.seen_at > now() - interval '2 minutes' then public.member_pic(p.id, p.avatar_at) end,
           'mine', m.user_id = me,
           'reels', to_jsonb(m.last_reels), 'lines', to_jsonb(m.last_lines), 'bet', m.last_bet, 'win', m.last_win, 'at', m.last_at, 'spins', m.spins) order by m.machine)
    into v_slots
    from public.game_corner_slots m left join public.profiles p on p.id = m.user_id;

  return jsonb_build_object(
    'now', now(),
    'open', s.is_open,
    'caps', jsonb_build_object('min', s.min_bet, 'slots', s.slots_max_bet, 'roulette', s.roulette_max_bet, 'blackjack', s.blackjack_max_bet,
                               'high', jsonb_build_object('min', s.high_min_bet, 'slots', s.high_slots_max_bet, 'roulette', s.high_roulette_max_bet, 'blackjack', s.high_blackjack_max_bet)),
    'sound', jsonb_build_object('music', s.music_level, 'ambience', s.ambience_level),
    'balance', public.token_balance(me),
    'slots', v_slots,
    'roulette', public.game_corner_roulette_view(me, 1),
    'roulette_high', public.game_corner_roulette_view(me, 2),
    'blackjack', public.game_corner_bj_view(me));
end $$;

revoke all on function public.character_save(text, text, text) from public, anon;
grant execute on function public.character_save(text, text, text) to authenticated;
revoke all on function public.character_reset(uuid) from public, anon;
grant execute on function public.character_reset(uuid) to authenticated;
revoke all on function public.member_pic(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.game_corner_bj_view(uuid) from public, anon, authenticated;
revoke execute on function public.game_corner_state() from public, anon;
grant execute on function public.game_corner_state() to authenticated;
