-- The card show (v128): renewing a table brings its deals back, and a table can renew itself. Asked by Alex,
-- 2026-12-29.
--
--   · When a member's table closes, the offers waiting at it run out (expired, reason 'closed'). Put the table back
--     up within offer_days (3) of it closing and those offers come back, as they were (waiting on the seller, a
--     counter or a coin flip waiting on the buyer), each with a fresh offer_days to be answered. One comes back only
--     if what it wants from the case or shelf is still on the table, and its buyer has room (20 open offers). Its
--     buyer hears so in the bell ('revived'). Everything is checked again when the deal goes through, as ever.
--   · Auto-renew (show_set_auto_renew, a switch on My table): within the hour before the table closes, the show
--     pays the rent for another table_days by itself, so nothing closes and no offer runs out. The day-before note
--     says it will renew ('renewing', with the rent) instead of that it closes; the bell says when it has
--     ('renewed'), or that it couldn't for want of tokens ('renew_failed', once), and then it closes as before.
--     It only renews while the show is open to members.
--
-- show_rent keeps its signature; its body moves to show_rent_for (used by it and by show_tick). Needs v128 (and
-- v151's show_allowed). Safe to re-run.

alter table public.show_tables add column if not exists auto_renew boolean not null default false;
-- The closing time auto-renew last tried and failed at, so it tries (and tells you) once.
alter table public.show_tables add column if not exists renew_tried timestamptz;
-- What an offer was waiting on when its table closed, to bring it back as it was; and when it came back (its
-- offer_days count from then).
alter table public.show_offers add column if not exists closed_from text check (closed_from is null or closed_from in ('pending', 'countered', 'flip'));
alter table public.show_offers add column if not exists revived_at timestamptz;

-- Two more things the bell can say about your table, and one about your offer.
alter table public.show_notices drop constraint if exists show_notices_kind_check;
alter table public.show_notices add constraint show_notices_kind_check check (kind in (
  'offer', 'counter', 'flip', 'accepted', 'declined', 'failed', 'expired', 'sold', 'took_counter', 'flip_result', 'passed',
  'closing', 'closed', 'renewing', 'renewed', 'renew_failed', 'revived'));

-- ═══════════════════════════════════════════════ renting
/**
 * Pay p_user's rent: their table up for another table_days (from now, or from when it's paid up to). If it had
 * closed, what has left their hands since comes off it, and the offers that ran out when it closed come back.
 * p_auto: the show renewing it by itself (the ledger says so).
 */
create or replace function public.show_rent_for(p_user uuid, p_auto boolean)
returns table(ok boolean, reason text, ends_at timestamptz, balance numeric, revived integer)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare s public.show_settings; t public.show_tables; v_from timestamptz; v_closed timestamptz; v_n integer := 0; o record;
begin
  select * into s from public.show_settings where id;
  perform pg_advisory_xact_lock(hashtext('show:' || p_user::text));
  insert into public.show_tables (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into t from public.show_tables where user_id = p_user for update;
  v_from := greatest(coalesce(t.ends_at, now()), now());
  if v_from > now() + make_interval(days => s.table_days * (s.weeks_ahead - 1)) then
    return query select false, 'too_far_ahead', t.ends_at, public.token_balance(p_user)::numeric, 0; return;
  end if;
  if public.token_balance(p_user) < s.table_rent then
    return query select false, 'insufficient_tokens', t.ends_at, public.token_balance(p_user)::numeric, 0; return;
  end if;
  perform public.spend_tokens(p_user, s.table_rent, 'show_rent',
    'Card show table, ' || s.table_days || ' days' || case when p_auto then ' (renewed itself)' else '' end);
  v_closed := case when t.ends_at is not null and t.ends_at <= now() then t.ends_at end;
  -- Back after a break: whatever has left your hands since comes off the table.
  if t.ends_at is null or t.ends_at <= now() then
    update public.show_items set status = 'removed'
     where id in (select x.id from public.show_items x where x.table_id = t.id and x.status = 'listed' and not public.show_item_ok(x.id, p_user));
  end if;
  update public.show_tables set ends_at = v_from + make_interval(days => s.table_days), closing_noted = false, closed_noted = false, renew_tried = null
   where id = t.id returning * into t;
  -- The deals that ran out when it closed, back as they were, if it closed no more than offer_days ago.
  if v_closed is not null and v_closed > now() - make_interval(days => s.offer_days) then
    for o in select so.id, so.buyer_id, so.counter_tokens, so.flip_tokens, so.closed_from from public.show_offers so
              where so.table_id = t.id and so.status = 'expired' and so.reason = 'closed' and so.resolved_at >= v_closed
              order by so.created_at for update loop
      continue when exists (select 1 from public.show_offer_items oi join public.show_items i on i.id = oi.show_item_id
                             where oi.offer_id = o.id and (i.status <> 'listed' or i.table_id <> t.id));
      continue when (select count(*) from public.show_offers x where x.buyer_id = o.buyer_id and x.status in ('pending', 'countered', 'flip')) >= 20;
      update public.show_offers
         set status = coalesce(o.closed_from, case when o.flip_tokens is not null then 'flip' when o.counter_tokens is not null then 'countered' else 'pending' end),
             reason = null, resolved_at = null, revived_at = now(), closed_from = null
       where id = o.id;
      perform public.show_notify(o.buyer_id, 'revived', o.id, t.id, p_user, public.show_offer_label(o.id), null, null);
      v_n := v_n + 1;
    end loop;
  end if;
  return query select true, 'ok', t.ends_at, public.token_balance(p_user)::numeric, v_n;
end $$;

/** Pay the rent: your table up for another table_days (from now, or from when it's paid up to). */
create or replace function public.show_rent()
returns table(ok boolean, reason text, ends_at timestamptz, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid();
begin
  if me is null or not public.show_allowed() then return query select false, 'not_allowed', null::timestamptz, 0::numeric; return; end if;
  return query select r.ok, r.reason, r.ends_at, r.balance from public.show_rent_for(me, false) r;
end $$;

/** Turn your table's auto-renew on or off. */
create or replace function public.show_set_auto_renew(p_on boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.show_allowed() then return false; end if;
  insert into public.show_tables (user_id, auto_renew) values (me, coalesce(p_on, false))
  on conflict (user_id) do update set auto_renew = excluded.auto_renew, renew_tried = null;
  return true;
end $$;

-- ═══════════════════════════════════════════════ the clock (v128's, with auto-renew)
/** The show's housekeeping, at most every 20 seconds: dealers' stock, tables renewing, closing and closed, offers that ran out. */
create or replace function public.show_tick()
returns void language plpgsql security definer set search_path to 'public' as $$
declare s public.show_settings; r record; o record; v_live boolean;
begin
  update public.show_settings set ticked_at = now() where id and ticked_at < now() - interval '20 seconds' returning * into s;
  if s.id is null then return; end if;
  v_live := s.is_open and coalesce((select vs.hs_live from public.vending_settings vs where vs.id), false);
  for r in select t.id from public.show_tables t where t.npc_key is not null and t.stock_date is distinct from public.show_today() loop
    perform public.show_npc_restock(r.id);
  end loop;
  -- Auto-renew, within the hour before a table closes (or since, if nobody's been by): once per closing time.
  if v_live then
    for r in select * from public.show_tables where user_id is not null and auto_renew and not closed_noted
              and ends_at <= now() + interval '1 hour' and renew_tried is distinct from ends_at loop
      if (select x.ok from public.show_rent_for(r.user_id, true) x) then
        perform public.show_notify(r.user_id, 'renewed', null, r.id, null, null, s.table_rent, null);
      else
        update public.show_tables set renew_tried = r.ends_at where id = r.id;
        perform public.show_notify(r.user_id, 'renew_failed', null, r.id, null, null, s.table_rent, null);
      end if;
    end loop;
  end if;
  for r in select * from public.show_tables where user_id is not null and not closing_noted and ends_at > now() and ends_at <= now() + interval '1 day' loop
    if r.auto_renew and v_live and public.token_balance(r.user_id) >= s.table_rent then
      perform public.show_notify(r.user_id, 'renewing', null, r.id, null, null, s.table_rent, null);
    else
      perform public.show_notify(r.user_id, 'closing', null, r.id, null, null, null, null);
    end if;
    update public.show_tables set closing_noted = true where id = r.id;
  end loop;
  for r in select * from public.show_tables where user_id is not null and not closed_noted and ends_at <= now() loop
    perform public.show_notify(r.user_id, 'closed', null, r.id, null, null, null, null);
    update public.show_tables set closed_noted = true, closing_noted = true where id = r.id;
    update public.show_items set held_by = null, held_until = null where table_id = r.id and held_by is not null;
    for o in select id, buyer_id, status from public.show_offers where table_id = r.id and status in ('pending', 'countered', 'flip') loop
      update public.show_offers set status = 'expired', reason = 'closed', closed_from = o.status, resolved_at = now() where id = o.id;
      perform public.show_notify(o.buyer_id, 'expired', o.id, r.id, r.user_id, public.show_offer_label(o.id), null, null);
    end loop;
  end loop;
  for o in select id, buyer_id, seller_id, table_id from public.show_offers
            where status in ('pending', 'countered', 'flip') and coalesce(revived_at, created_at) < now() - make_interval(days => s.offer_days) loop
    update public.show_offers set status = 'expired', reason = 'waited', resolved_at = now() where id = o.id;
    if o.seller_id is not null then
      perform public.show_notify(o.buyer_id, 'expired', o.id, o.table_id, o.seller_id, public.show_offer_label(o.id), null, null);
    end if;
  end loop;
end $$;

-- ═══════════════════════════════════════════════ reads: auto-renew on your table, revived on an offer
/** Your table to run: its terms, what's on it (and whether each is still in hand), recent sales, and offers to you. */
create or replace function public.show_my_table()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); t public.show_tables;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return null; end if;
  select * into t from public.show_tables where user_id = me;
  return jsonb_build_object(
    'table', case when t.id is not null then jsonb_build_object('id', t.id, 'title', t.title, 'note', t.note, 'ends_at', t.ends_at,
                    'open', coalesce(t.ends_at > now(), false), 'auto_renew', t.auto_renew) end,
    'items', coalesce((select jsonb_agg(public.show_listing_json(i, me) || jsonb_build_object('ok', public.show_item_ok(i.id, me)) order by i.section, i.added_at)
                         from public.show_items i where i.table_id = t.id and i.status = 'listed'), '[]'::jsonb),
    'sales', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.id, 'price', i.sold_price, 'sold_at', i.sold_at,
                           'buyer', public.show_name(i.sold_to), 'item', public.show_item_json(i)) order by i.sold_at desc)
                         from public.show_items i where i.table_id = t.id and i.status = 'sold' and i.sold_at > now() - interval '30 days'), '[]'::jsonb),
    'offers', coalesce((select jsonb_agg(public.show_offer_json(o.id) order by (o.status = 'pending') desc, o.created_at desc)
                          from public.show_offers o where o.seller_id = me
                           and (o.status in ('pending', 'countered', 'flip') or o.created_at > now() - interval '30 days')), '[]'::jsonb));
end $$;

-- show_offer_json (v128) with revived_at, spliced in rather than rewritten.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.show_offer_json(bigint)'::regprocedure);
  if position('revived_at' in d) = 0 then
    if position('''resolved_at'', o.resolved_at' in d) = 0 then raise exception 'show_offer_json has changed: update v162''s patch to it'; end if;
    d := replace(d, '''resolved_at'', o.resolved_at', '''resolved_at'', o.resolved_at, ''revived_at'', o.revived_at');
    execute d;
  end if;
end $$;

-- ═══════════════════════════════════════════════ who can call what
revoke all on function public.show_rent_for(uuid, boolean) from public, anon, authenticated;
revoke all on function public.show_set_auto_renew(boolean) from public, anon;
grant execute on function public.show_set_auto_renew(boolean) to authenticated;
