-- Showcase: plaques, a room name, moving things between slots, and more shelves.
--
--   showcase_slots.note       a short plaque under one thing on the shelf ("first pull"), up to 40 characters.
--                             It belongs to the slot's thing: it moves with it and goes when it comes off.
--   showcase_settings.title   the room's name, shown over the shelves, up to 40 characters.
--   showcase_settings.shelf   eight more finishes, for everyone: maple, cherry, ebony, marble, glass,
--                             brass, carbon and velvet (beside oak, walnut, slate and white).
--
--   set_showcase_note(slot, note)   write or clear (empty) the plaque under a slot
--   set_showcase_title(title)       name the room, or clear it (empty)
--   move_showcase_slot(from, to)    move what's in one slot to another; if the other slot is taken, the two swap.
--                                   The Champion's Emblem (v87) moves and swaps like anything else.
--
-- Moving keeps each thing's placed_at, and so does putting something back in a new slot from the picker when it
-- was already on the shelf: the home feed (v74) posts "added X to their showcase" from placed_at, so rearranging
-- no longer posts a card again. Only something new to the shelf does.
--
-- Visitors read the plaques straight from showcase_slots (signed-in members can already read it, v29), so
-- get_showcase keeps its shape and nothing here needs dropping. Needs v29, v32, v63 and v87. Safe to re-run.

alter table public.showcase_slots add column if not exists note text;
alter table public.showcase_slots drop constraint if exists showcase_slots_note_len;
alter table public.showcase_slots add constraint showcase_slots_note_len check (note is null or char_length(note) <= 40);

alter table public.showcase_settings add column if not exists title text;
alter table public.showcase_settings drop constraint if exists showcase_settings_title_len;
alter table public.showcase_settings add constraint showcase_settings_title_len check (title is null or char_length(title) <= 40);

alter table public.showcase_settings drop constraint if exists showcase_settings_shelf_check;
alter table public.showcase_settings add constraint showcase_settings_shelf_check check (shelf in (
  'oak','walnut','slate','white','maple','cherry','ebony','marble','glass','brass','carbon','velvet'));

/* ── A plaque under one slot ── */
create or replace function public.set_showcase_note(p_slot integer, p_note text)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), '');
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_slot < 0 or p_slot > 11 then raise exception 'No such shelf slot'; end if;
  if char_length(coalesce(v, '')) > 40 then raise exception 'Plaques fit 40 characters'; end if;
  update public.showcase_slots set note = v where user_id = me and slot = p_slot;
  if not found then raise exception 'Nothing on that shelf slot'; end if;
end $$;
revoke execute on function public.set_showcase_note(integer, text) from public, anon;
grant execute on function public.set_showcase_note(integer, text) to authenticated;

/* ── The room's name ── */
create or replace function public.set_showcase_title(p_title text)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v text := nullif(btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), '');
begin
  if me is null then raise exception 'Not signed in'; end if;
  if char_length(coalesce(v, '')) > 40 then raise exception 'Room names fit 40 characters'; end if;
  insert into public.showcase_settings (user_id, title, updated_at) values (me, v, now())
  on conflict (user_id) do update set title = excluded.title, updated_at = now();
end $$;
revoke execute on function public.set_showcase_title(text) from public, anon;
grant execute on function public.set_showcase_title(text) to authenticated;

/* ── Moving and swapping ── */
create or replace function public.move_showcase_slot(p_from integer, p_to integer)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  me uuid := auth.uid();
  a public.showcase_slots; b public.showcase_slots;
  v_emblem smallint;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if p_from < 0 or p_from > 11 or p_to < 0 or p_to > 11 then raise exception 'No such shelf slot'; end if;
  if p_from = p_to then return; end if;

  select * into a from public.showcase_slots where user_id = me and slot = p_from for update;
  select * into b from public.showcase_slots where user_id = me and slot = p_to for update;
  select e.showcase_slot into v_emblem from public.battle_emblems e where e.user_id = me for update;

  if a.user_id is null and v_emblem is distinct from p_from then raise exception 'Nothing on that shelf slot'; end if;

  -- Out and back in on the other's slot (the primary key on the slot can't take a swap in place). placed_at and
  -- the plaque travel with each thing. The insert trigger (v87) would take the emblem down from a slot it lands
  -- on, so the emblem's own place is set again after.
  delete from public.showcase_slots where user_id = me and slot in (p_from, p_to);
  if a.user_id is not null then
    insert into public.showcase_slots (user_id, slot, user_card_id, user_box_id, placed_at, note)
    values (me, p_to, a.user_card_id, a.user_box_id, a.placed_at, a.note);
  end if;
  if b.user_id is not null then
    insert into public.showcase_slots (user_id, slot, user_card_id, user_box_id, placed_at, note)
    values (me, p_from, b.user_card_id, b.user_box_id, b.placed_at, b.note);
  end if;

  if v_emblem = p_from then
    update public.battle_emblems set showcase_slot = p_to where user_id = me;
  elsif v_emblem = p_to then
    update public.battle_emblems set showcase_slot = p_from where user_id = me;
  end if;
end $$;
revoke execute on function public.move_showcase_slot(integer, integer) from public, anon;
grant execute on function public.move_showcase_slot(integer, integer) to authenticated;

/* ── Placing, as before (v63), keeping placed_at and the plaque when the thing was already on the shelf ── */
create or replace function public.set_showcase_slot(p_slot integer, p_user_card_id bigint)
returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); was public.showcase_slots;
begin
  if p_slot < 0 or p_slot > 11 then raise exception 'No such shelf slot'; end if;
  if not exists (select 1 from public.user_cards c where c.id = p_user_card_id and c.user_id = me) then raise exception 'That card is not yours'; end if;
  if exists (select 1 from public.user_cards c where c.id = p_user_card_id and c.market_listing_id is not null) then raise exception 'That card is listed for sale'; end if;
  if exists (select 1 from public.user_cards c where c.id = p_user_card_id and c.cleaning_started_at is not null) then raise exception 'That card is away being cleaned'; end if;
  select * into was from public.showcase_slots where user_id = me and user_card_id = p_user_card_id;
  delete from public.showcase_slots where user_id = me and user_card_id = p_user_card_id;
  delete from public.showcase_slots where user_id = me and slot = p_slot;
  insert into public.showcase_slots (user_id, slot, user_card_id, placed_at, note)
  values (me, p_slot, p_user_card_id, coalesce(was.placed_at, now()), was.note);
end $function$;

create or replace function public.set_showcase_box_slot(p_slot integer, p_user_box_id bigint)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); was public.showcase_slots;
begin
  if p_slot < 0 or p_slot > 11 then raise exception 'No such shelf slot'; end if;
  if not exists (select 1 from public.user_boxes b where b.id = p_user_box_id and b.user_id = me and b.opened_at is null) then
    raise exception 'That box is not yours';
  end if;
  if exists (select 1 from public.user_boxes b where b.id = p_user_box_id and b.market_listing_id is not null) then
    raise exception 'That box is listed for sale';
  end if;
  select * into was from public.showcase_slots where user_id = me and user_box_id = p_user_box_id;
  delete from public.showcase_slots where user_id = me and user_box_id = p_user_box_id;
  delete from public.showcase_slots where user_id = me and slot = p_slot;
  insert into public.showcase_slots (user_id, slot, user_box_id, placed_at, note)
  values (me, p_slot, p_user_box_id, coalesce(was.placed_at, now()), was.note);
end $$;
revoke execute on function public.set_showcase_box_slot(integer, bigint) from public, anon;
grant execute on function public.set_showcase_box_slot(integer, bigint) to authenticated;
