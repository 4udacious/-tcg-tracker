-- The card show: a hall of tables, members' and NPC dealers', to browse, buy from, haggle at and trade with.
-- It's to take over from the Market and Trades in time; for now it runs beside them.
--
-- A member's table:
--   · Rent: 7 tokens (show_settings.table_rent) puts it up for 7 days from paying (table_days); paying again adds
--     another 7, up to 4 weeks ahead (weeks_ahead). A day before it closes, the bell says so; when it closes, it
--     says that too, and everything on it is yours to use again.
--   · A display case for singles and slabs (case_slots, 12), and a sealed shelf for packs and boxes (sealed_slots,
--     8). Each thing on the table has its own price, or none: offers only. You can set the table up before you pay.
--   · Your trade binder (v100) is out on the table too, for trades.
--   · While the table is up, what's in its case and on its shelf is locked: it can't be opened, graded, cleaned,
--     sold to the LCS, listed on the Market, traded or slabbed off, here or anywhere (show_item_frozen), and it
--     leaves your collection's lists. It's yours again the moment you take it off or the table closes.
--   · No fee on a sale: the rent is what the show takes. A sale is paid into your earned tokens.
--
-- Buying:
--   · A priced item can go in your cart: held for you for 5 minutes (cart_minutes), up to 10 at once (cart_max),
--     so nobody else can buy it, have an offer for it accepted, or (the seller) take it off or re-price it. Check
--     out and you pay for the lot at once. When a hold runs out, the same buyer waits 5 minutes before holding that
--     item again, so nobody can keep something in a cart for good.
--   · Or make an offer, on one thing or several from one table: tokens, your own cards, packs and boxes, or both;
--     for things in the case, on the shelf, or in the binder. The seller accepts, declines, counters with a price,
--     or (for an offer of tokens only) offers a coin flip at their price: heads you pay theirs, tails yours. Take
--     the flip and the coin is tossed there and then (you must have their price to take it). An offer waits up to
--     3 days (offer_days), or until the table closes or what it's for has gone.
--   · Nothing is held for an offer. When a deal goes through, everything is checked again (still there, still
--     theirs and yours, nobody else's cart, the tokens) and moves at once, or not at all.
--
-- The NPC dealers (show_npcs), from the battle game's cast: Herb & Paul (sealed product, at two and a half to four
-- times the machine's price), Reseller Brian (slabs, priced a little high), Collector Mika (singles) and Professor
-- Grant (vintage singles). Each lays out fresh stock every morning, Los Angeles time (show_npc_restock): cards drawn
-- from the sets the machine sells, singles in their rolled condition and slabs graded as WAPC would grade them,
-- priced from show_npc_prices by rarity and grade. They sell for tokens only and answer an offer on the spot:
-- within 10% of the ask they take it (npc_accept_pct), within 30% they offer a coin flip (npc_flip_pct), below that
-- they turn it down. What a dealer sells is made new for its buyer; the tokens leave circulation.
--
-- The bell (show_updates): an offer at your table, a sale from it, an answer to your offer (accepted, declined,
-- countered, a coin flip offered), a flip's result, an offer that failed or ran out, and your table closing.
--
-- The feed: every slab bought at the card show gets a post (kind 'show', the Feed's Card show tab), while it's open.
-- A dealer's slab as bought isn't counted as its buyer's grading result.
--
-- Like the vending machine and the Market, nothing runs on a timer: show_tick, called by the show's reads and
-- writes (and the bell), restocks the dealers, closes tables and lapses offers, at most every 20 seconds.
--
-- Everything goes through the functions below (security definer); the tables have no policies, bar the settings
-- and the dealers, which members can read. The show opens to members when an admin opens it (Admin -> VVM ->
-- Card show); until then only admins see it. Safe to re-run.

-- ═══════════════════════════════════════════════ 1. settings
create table if not exists public.show_settings (
  id                boolean primary key default true check (id),
  is_open           boolean not null default false,   -- closed (admins only) until an admin opens it
  table_rent        numeric(12,2) not null default 7 check (table_rent >= 0),
  table_days        integer not null default 7 check (table_days between 1 and 31),
  weeks_ahead       integer not null default 4 check (weeks_ahead between 1 and 12),
  cart_minutes      integer not null default 5 check (cart_minutes between 1 and 60),
  cart_max          integer not null default 10 check (cart_max between 1 and 50),
  case_slots        integer not null default 12 check (case_slots between 1 and 60),
  sealed_slots      integer not null default 8 check (sealed_slots between 0 and 60),
  offer_days        integer not null default 3 check (offer_days between 1 and 30),
  npc_accept_pct    integer not null default 90 check (npc_accept_pct between 50 and 100),
  npc_flip_pct      integer not null default 70 check (npc_flip_pct between 10 and 100),
  sealed_markup_min numeric(5,2) not null default 2.50 check (sealed_markup_min >= 1),
  sealed_markup_max numeric(5,2) not null default 4.00,
  ticked_at         timestamptz not null default '2000-01-01',
  updated_at        timestamptz not null default now(),
  updated_by        uuid references public.profiles(id),
  constraint show_flip_below_accept check (npc_flip_pct <= npc_accept_pct),
  constraint show_markup_order check (sealed_markup_max >= sealed_markup_min)
);
insert into public.show_settings (id) values (true) on conflict (id) do nothing;
alter table public.show_settings enable row level security;
drop policy if exists show_settings_read on public.show_settings;
create policy show_settings_read on public.show_settings for select using (public.is_member());
revoke insert, update, delete, truncate on public.show_settings from anon, authenticated;

-- ═══════════════════════════════════════════════ 2. the dealers
create table if not exists public.show_npcs (
  key        text primary key,
  name       text not null,
  title      text not null,
  faces      text[] not null,
  table_name text not null,
  pitch      text not null,
  -- What they say, each a list of [line, line] pairs: hello, accept, flip, decline, won (a flip), lost (a flip).
  lines      jsonb not null,
  -- What they lay out each day: singles, slabs, packs, boxes (how many), sets ('all' the machine sells, or
  -- 'vintage': the WOTC-era ones), markup (on show_npc_prices; the sealed shelf's is show_settings').
  stock      jsonb not null,
  sort_order integer not null default 0,
  is_active  boolean not null default true
);
alter table public.show_npcs enable row level security;
drop policy if exists show_npcs_read on public.show_npcs;
create policy show_npcs_read on public.show_npcs for select using (public.is_member());
revoke insert, update, delete, truncate on public.show_npcs from anon, authenticated;

insert into public.show_npcs (key, name, title, faces, table_name, pitch, lines, stock, sort_order) values
  ('herb_paul', 'Herb & Paul', 'Scalpers · here since 6 AM', array['/rpg/a/herb-face.jpg', '/rpg/a/paul-face.jpg'],
   'Herb & Paul''s Resale Corner', 'Sealed, straight off the machine. Prices are firm. Mostly.',
   '{"hello": [["Retail''s for people with patience.", "This table is for people with tokens."],
               ["Box is 36 at the machine? Machine''s empty, chief.", "Supply and demand. We''re the supply."],
               ["Don''t ask where we got ''em.", "We waited in line. Several lines. With several phones."]],
     "accept": [["Pleasure doing business.", "No refunds. No receipts. No questions."], ["Sold.", "Paul, bag it up."]],
     "flip": [["Tell you what. Coin flip.", "Heads, sticker price. Tails, your lowball. Feeling lucky?"]],
     "decline": [["Lol. No.", "That''s not an offer, that''s a cry for help."], ["Paul, did you hear that?", "He wants a discount. On sealed."]],
     "won": [["Heads! Sticker price.", "Thank you for your business."]],
     "lost": [["...Tails.", "Paul, write that down. Never again."]]}',
   '{"packs": 8, "boxes": 3, "slabs": 2, "sets": "all", "markup": 1}', 1),
  ('brian', 'Reseller Brian', 'Reseller · "for my kid"', array['/rpg/a/brian-face.jpg'],
   'Brian''s Graded Gems', 'Every one of these is graded. That means they''re worth more.',
   '{"hello": [["These are all graded, so they''re worth more.", "That''s how it works. I looked it up."],
               ["My kid picked every one of these.", "Personally. With me. In the car."]],
     "accept": [["Deal! That''s going in the college fund.", "My kid''s gonna be so proud."]],
     "flip": [["A coin flip? My kid loves those.", "Heads, my price. Tails, yours. Call it."]],
     "decline": [["Pal, I saw one go for way more online.", "It says the grade right there on the plastic."],
                 ["No way.", "My kid would never forgive me."]],
     "won": [["Heads! Ha!", "Wait till I tell my kid."]],
     "lost": [["Tails.", "Don''t tell my kid."]]}',
   '{"slabs": 8, "singles": 2, "sets": "all", "markup": 1.2}', 2),
  ('mika', 'Collector Mika', 'Collector · doubles from the haul', array['/rpg/a/crew-mika-face.jpg'],
   'Mika''s Doubles', 'Doubles from this month''s pulls. All sleeved, all real.',
   '{"hello": [["Doubles from this month''s pulls.", "All sleeved, all real. Ask me about anything."],
               ["Looking for anything in particular?", "If it''s not here, it''s probably in my other binder."]],
     "accept": [["Done! Treat it nicely.", "It''s a good one."]],
     "flip": [["So close. Flip you for the difference?", "Heads, my price. Tails, yours."]],
     "decline": [["Hmm, that''s a bit low for me.", "I''d rather keep it in the binder at that price."]],
     "won": [["Heads!", "Sorry, not sorry."]],
     "lost": [["Tails, you win!", "Enjoy it."]]}',
   '{"singles": 14, "slabs": 2, "sets": "all", "markup": 1}', 3),
  ('grant', 'Professor Grant', 'Professor · "for research"', array['/rpg/a/crew-grant-face.jpg'],
   'The Grant Collection', 'Vintage specimens, catalogued and priced. For research.',
   '{"hello": [["Vintage specimens, catalogued and priced.", "For research, you understand. Please don''t touch the glass."],
               ["Every card here is a primary source.", "Some of them are even holographic."]],
     "accept": [["A fair price, by my calculations.", "The research continues."]],
     "flip": [["An experiment, then.", "Heads, my figure. Tails, yours. Let probability decide."]],
     "decline": [["That figure isn''t statistically significant.", "My research budget says no."]],
     "won": [["Heads.", "The data was always on my side."]],
     "lost": [["Tails. Fascinating.", "And expensive."]]}',
   '{"singles": 10, "slabs": 3, "sets": "vintage", "markup": 1.1}', 4)
on conflict (key) do update set name = excluded.name, title = excluded.title, faces = excluded.faces, table_name = excluded.table_name,
  pitch = excluded.pitch, lines = excluded.lines, stock = excluded.stock, sort_order = excluded.sort_order;

-- What a dealer asks for a single in top raw condition, by rarity; slabs and worse condition scale it (show_npc_value).
create table if not exists public.show_npc_prices (
  rarity char(1) primary key,
  raw    numeric(8,2) not null check (raw > 0)
);
alter table public.show_npc_prices enable row level security;
drop policy if exists show_npc_prices_read on public.show_npc_prices;
create policy show_npc_prices_read on public.show_npc_prices for select using (public.is_member());
revoke insert, update, delete, truncate on public.show_npc_prices from anon, authenticated;
insert into public.show_npc_prices (rarity, raw) values
  ('C', 0.10), ('U', 0.15), ('R', 0.40), ('V', 0.60), ('L', 0.50), ('H', 1.50), ('P', 2.50), ('S', 4.00)
on conflict (rarity) do nothing;

-- ═══════════════════════════════════════════════ 3. tables, what's on them, offers, notices
create table if not exists public.show_tables (
  id            bigint generated always as identity primary key,
  user_id       uuid unique references public.profiles(id) on delete cascade,
  npc_key       text unique references public.show_npcs(key) on delete cascade,
  title         text check (title is null or char_length(title) <= 40),
  note          text check (note is null or char_length(note) <= 200),
  ends_at       timestamptz,          -- a member's: paid up to; a dealer's: never closes (null)
  stock_date    date,                 -- a dealer's: the day its stock was laid out
  closing_noted boolean not null default false,
  closed_noted  boolean not null default false,
  created_at    timestamptz not null default now(),
  check (num_nonnulls(user_id, npc_key) = 1)
);
alter table public.show_tables enable row level security;

create table if not exists public.show_items (
  id            bigint generated always as identity primary key,
  table_id      bigint not null references public.show_tables(id) on delete cascade,
  section       text not null check (section in ('case', 'sealed')),
  -- A member's own card, pack or box...
  user_card_id  bigint references public.user_cards(id) on delete cascade,
  user_pack_id  bigint references public.user_packs(id) on delete cascade,
  user_box_id   bigint references public.user_boxes(id) on delete cascade,
  -- ...or a dealer's stock, made for its buyer when it sells: a card (in this condition, slabbed at npc_grade
  -- or raw), a pack or a box.
  npc_card_id   bigint references public.vending_cards(id) on delete cascade,
  npc_pack_id   bigint references public.vending_packs(id) on delete cascade,
  npc_box_id    bigint references public.vending_boxes(id) on delete cascade,
  npc_condition jsonb,
  npc_grade     smallint check (npc_grade is null or npc_grade between 1 and 10),
  price         numeric(12,2) check (price is null or (price >= 0.01 and price <= 10000)),   -- null: offers only
  status        text not null default 'listed' check (status in ('listed', 'sold', 'removed')),
  held_by       uuid references public.profiles(id) on delete set null,   -- in this member's cart...
  held_until    timestamptz,                                              -- ...until then
  added_at      timestamptz not null default now(),
  sold_to       uuid references public.profiles(id) on delete set null,
  sold_price    numeric(12,2),
  sold_at       timestamptz,
  check (num_nonnulls(user_card_id, user_pack_id, user_box_id, npc_card_id, npc_pack_id, npc_box_id) = 1),
  check (section = 'sealed' or (user_pack_id is null and user_box_id is null and npc_pack_id is null and npc_box_id is null)),
  check (section = 'case' or (user_card_id is null and npc_card_id is null))
);
create unique index if not exists show_items_card on public.show_items (user_card_id) where status = 'listed' and user_card_id is not null;
create unique index if not exists show_items_pack on public.show_items (user_pack_id) where status = 'listed' and user_pack_id is not null;
create unique index if not exists show_items_box on public.show_items (user_box_id) where status = 'listed' and user_box_id is not null;
create index if not exists show_items_table on public.show_items (table_id, status);
create index if not exists show_items_holder on public.show_items (held_by) where held_by is not null;
alter table public.show_items enable row level security;

create table if not exists public.show_offers (
  id              bigint generated always as identity primary key,
  table_id        bigint not null references public.show_tables(id) on delete cascade,
  buyer_id        uuid not null references public.profiles(id) on delete cascade,
  seller_id       uuid references public.profiles(id) on delete cascade,   -- null: a dealer's table
  tokens          numeric(12,2) not null default 0 check (tokens >= 0 and tokens <= 10000),   -- what the buyer offers
  note            text check (note is null or char_length(note) <= 200),
  status          text not null default 'pending'
                  check (status in ('pending', 'countered', 'flip', 'accepted', 'declined', 'cancelled', 'failed', 'expired')),
  counter_tokens  numeric(12,2),   -- the seller's counter: what they'd take
  flip_tokens     numeric(12,2),   -- the seller's side of a coin flip
  flip_seller_won boolean,         -- how the coin came down
  paid            numeric(12,2),   -- what the deal went through at
  reason          text,            -- why it failed or ran out
  created_at      timestamptz not null default now(),
  answered_at     timestamptz,
  resolved_at     timestamptz,
  check (buyer_id is distinct from seller_id)
);
create index if not exists show_offers_buyer on public.show_offers (buyer_id, created_at desc);
create index if not exists show_offers_seller on public.show_offers (seller_id, created_at desc);
create index if not exists show_offers_open on public.show_offers (table_id) where status in ('pending', 'countered', 'flip');
alter table public.show_offers enable row level security;

create table if not exists public.show_offer_items (
  id           bigint generated always as identity primary key,
  offer_id     bigint not null references public.show_offers(id) on delete cascade,
  side         text not null check (side in ('want', 'give')),
  show_item_id bigint references public.show_items(id) on delete cascade,   -- wanted: in the case or on the shelf
  user_card_id bigint references public.user_cards(id) on delete cascade,   -- wanted: in their binder; given: yours
  user_pack_id bigint references public.user_packs(id) on delete cascade,
  user_box_id  bigint references public.user_boxes(id) on delete cascade,
  check (num_nonnulls(show_item_id, user_card_id, user_pack_id, user_box_id) = 1),
  check (side = 'want' or show_item_id is null)
);
create index if not exists show_offer_items_offer on public.show_offer_items (offer_id);
create index if not exists show_offer_items_item on public.show_offer_items (show_item_id) where show_item_id is not null;
alter table public.show_offer_items enable row level security;

create table if not exists public.show_notices (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('offer', 'counter', 'flip', 'accepted', 'declined', 'failed', 'expired', 'sold',
                                           'took_counter', 'flip_result', 'passed', 'closing', 'closed')),
  offer_id   bigint references public.show_offers(id) on delete set null,
  table_id   bigint references public.show_tables(id) on delete set null,
  other_id   uuid references public.profiles(id) on delete set null,
  item       text,             -- what it was about, in words
  amount     numeric(12,2),
  won        boolean,          -- a coin flip: did this member win it
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists show_notices_unread on public.show_notices (user_id, created_at desc) where read_at is null;
alter table public.show_notices enable row level security;

-- A dealer's slab as bought: graded when the dealer had it slabbed, not by its new owner (the feed's grading
-- results leave it out; regrade it after a crack and that one counts).
alter table public.user_cards add column if not exists show_graded_at timestamptz;

-- The dealers' tables.
insert into public.show_tables (npc_key) select key from public.show_npcs on conflict (npc_key) do nothing;

-- ═══════════════════════════════════════════════ 4. on show = locked
/** Is this card (pack, box) in the case (on the shelf) of a member's table that's up? */
create or replace function public.show_card_on(p_id bigint)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.show_items i join public.show_tables t on t.id = i.table_id
                  where i.user_card_id = p_id and i.status = 'listed' and t.ends_at > now())
$$;
create or replace function public.show_pack_on(p_id bigint)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.show_items i join public.show_tables t on t.id = i.table_id
                  where i.user_pack_id = p_id and i.status = 'listed' and t.ends_at > now())
$$;
create or replace function public.show_box_on(p_id bigint)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.show_items i join public.show_tables t on t.id = i.table_id
                  where i.user_box_id = p_id and i.status = 'listed' and t.ends_at > now())
$$;

/** Nothing changes a thing on show (opening, grading, cleaning, the LCS, the Market, a trade), bar the show itself. */
create or replace function public.show_item_frozen()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_on boolean;
begin
  if coalesce(current_setting('show.moving', true), '') = 'on' then return new; end if;
  v_on := case tg_table_name when 'user_cards' then public.show_card_on(old.id)
                             when 'user_packs' then public.show_pack_on(old.id)
                             else public.show_box_on(old.id) end;
  if v_on then
    raise exception 'on_show: that''s on your card show table. Take it off the table first.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists show_item_frozen on public.user_cards;
create trigger show_item_frozen before update on public.user_cards for each row execute function public.show_item_frozen();
drop trigger if exists show_item_frozen on public.user_packs;
create trigger show_item_frozen before update on public.user_packs for each row execute function public.show_item_frozen();
drop trigger if exists show_item_frozen on public.user_boxes;
create trigger show_item_frozen before update on public.user_boxes for each row execute function public.show_item_frozen();

-- Trades (v100) see them as not free, so a binder doesn't offer them and a trade with one fails cleanly.
create or replace function public.trade_card_free(p_id bigint, p_owner uuid)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.user_cards c where c.id = p_id and c.user_id = p_owner and c.lcs_sold_at is null
    and c.market_listing_id is null and c.cleaning_started_at is null and (c.grading_started_at is null or c.graded_at is not null))
    and not public.show_card_on(p_id)
$function$;
create or replace function public.trade_pack_free(p_id bigint, p_owner uuid)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.user_packs p where p.id = p_id and p.user_id = p_owner and p.opened_at is null and p.market_listing_id is null)
    and not public.show_pack_on(p_id)
$function$;
create or replace function public.trade_box_free(p_id bigint, p_owner uuid)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.user_boxes b where b.id = p_id and b.user_id = p_owner and b.opened_at is null and b.market_listing_id is null)
    and not public.show_box_on(p_id)
$function$;
revoke all on function public.trade_card_free(bigint, uuid), public.trade_pack_free(bigint, uuid), public.trade_box_free(bigint, uuid) from public, anon, authenticated;

-- ═══════════════════════════════════════════════ 5. helpers
create or replace function public.show_today()
returns date language sql stable as $$ select (now() at time zone 'America/Los_Angeles')::date $$;

/** A dealer's price: to the nearest 0.05 token, at least 0.05. */
create or replace function public.show_round(p numeric)
returns numeric language sql immutable as $$ select greatest(0.05, round(p * 20) / 20)::numeric(12,2) $$;

create or replace function public.show_name(p_user uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(nullif(display_name, ''), username) from public.profiles where id = p_user
$$;

/** One thing on a table as the trade screens show it (trade_item_json); a dealer's has id -(its show item id). */
create or replace function public.show_item_json(p public.show_items)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case
    when p.user_card_id is not null or p.user_pack_id is not null or p.user_box_id is not null
      then public.trade_item_json(p.user_card_id, p.user_pack_id, p.user_box_id)
    when p.npc_card_id is not null then (
      select jsonb_build_object('kind', 'card', 'id', -p.id, 'card_id', v.id, 'name', v.name, 'set_code', v.set_code, 'number', v.number,
        'rarity', v.rarity, 'image_url', v.image_url, 'grade', p.npc_grade, 'condition', p.npc_condition)
      from public.vending_cards v where v.id = p.npc_card_id)
    when p.npc_pack_id is not null then (
      select jsonb_build_object('kind', 'pack', 'id', -p.id, 'name', vp.pack_name, 'set_name', vp.set_name, 'image_url', vp.image_url)
      from public.vending_packs vp where vp.id = p.npc_pack_id)
    else (
      select jsonb_build_object('kind', 'box', 'id', -p.id, 'name', vb.name, 'set_code', vb.set_code, 'image_url', vb.image_url, 'packs', vb.packs)
      from public.vending_boxes vb where vb.id = p.npc_box_id)
  end
$$;

/** An item, in words: "Charizard (9)", "Base Set pack", "Fossil Booster Box". */
create or replace function public.show_json_label(j jsonb)
returns text language sql immutable as $$
  select case j->>'kind'
    when 'card' then (j->>'name') || coalesce(' (' || (j->>'grade') || ')', '')
    when 'pack' then (j->>'set_name') || ' pack'
    else j->>'name' end
$$;

/** What an offer is for, in words: its first wanted item, "and 2 more". */
create or replace function public.show_offer_label(p_offer bigint)
returns text language sql stable security definer set search_path to 'public' as $$
  select case when n = 0 then 'something' when n = 1 then first else first || ' and ' || (n - 1) || ' more' end
  from (
    select count(*) n, (array_agg(lbl order by id))[1] first from (
      select oi.id, public.show_json_label(case when oi.show_item_id is not null then public.show_item_json(si)
                                               else public.trade_item_json(oi.user_card_id, oi.user_pack_id, oi.user_box_id) end) lbl
        from public.show_offer_items oi left join public.show_items si on si.id = oi.show_item_id
       where oi.offer_id = p_offer and oi.side = 'want') a) b
$$;

create or replace function public.show_notify(p_user uuid, p_kind text, p_offer bigint, p_table bigint, p_other uuid, p_item text, p_amount numeric, p_won boolean)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.show_notices (user_id, kind, offer_id, table_id, other_id, item, amount, won)
  values (p_user, p_kind, p_offer, p_table, p_other, left(p_item, 200), p_amount, p_won)
$$;

/** Is this member's item on a table still theirs and in hand (not sold, opened, listed, away)? A dealer's always is. */
create or replace function public.show_item_ok(p_item bigint, p_owner uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case
      when i.user_card_id is not null then exists (select 1 from public.user_cards c where c.id = i.user_card_id and c.user_id = p_owner
        and c.lcs_sold_at is null and c.market_listing_id is null and c.cleaning_started_at is null and (c.grading_started_at is null or c.graded_at is not null))
      when i.user_pack_id is not null then exists (select 1 from public.user_packs p where p.id = i.user_pack_id and p.user_id = p_owner
        and p.opened_at is null and p.market_listing_id is null)
      when i.user_box_id is not null then exists (select 1 from public.user_boxes b where b.id = i.user_box_id and b.user_id = p_owner
        and b.opened_at is null and b.market_listing_id is null)
      else true end
    from public.show_items i where i.id = p_item), false)
$$;

/** A dealer's line of the given kind, at random: ["line", "line"]. */
create or replace function public.show_npc_line(p_key text, p_kind text)
returns jsonb language sql volatile security definer set search_path to 'public' as $$
  select l -> floor(random() * jsonb_array_length(l))::int
  from (select n.lines -> p_kind l from public.show_npcs n where n.key = p_key) x
  where jsonb_typeof(l) = 'array' and jsonb_array_length(l) > 0
$$;

/**
 * Hand one thing on a table to p_buyer and mark it sold at p_price: a member's leaves them (off any showcase,
 * out of their binder); a dealer's is made new. Anyone else's open offer for it fails. Payment is the caller's.
 */
create or replace function public.show_move(p_item bigint, p_buyer uuid, p_price numeric, p_offer bigint default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare i public.show_items; c jsonb; v_cycle bigint; o record;
begin
  select * into i from public.show_items where id = p_item for update;
  select cycle_no into v_cycle from public.vending_state where id;
  perform set_config('show.moving', 'on', true);
  if i.user_card_id is not null then
    delete from public.showcase_slots where user_card_id = i.user_card_id;
    delete from public.trade_binder_items where user_card_id = i.user_card_id;
    update public.user_cards set user_id = p_buyer where id = i.user_card_id;
  elsif i.user_pack_id is not null then
    delete from public.trade_binder_items where user_pack_id = i.user_pack_id;
    update public.user_packs set user_id = p_buyer where id = i.user_pack_id;
  elsif i.user_box_id is not null then
    delete from public.showcase_slots where user_box_id = i.user_box_id;
    delete from public.trade_binder_items where user_box_id = i.user_box_id;
    update public.user_boxes set user_id = p_buyer where id = i.user_box_id;
  elsif i.npc_card_id is not null then
    c := i.npc_condition;
    insert into public.user_cards (user_id, card_id, center_x, center_y, corners, edges, surface, border_wear, wear_seed, crease, holes, rips,
                                   grading_started_at, grading_ready_at, graded_at, grade, show_graded_at)
    values (p_buyer, i.npc_card_id, (c->>'center_x')::smallint, (c->>'center_y')::smallint, (c->>'corners')::smallint, (c->>'edges')::smallint,
            (c->>'surface')::smallint, (c->>'border_wear')::smallint, (c->>'wear_seed')::int, (c->>'crease')::smallint, (c->>'holes')::smallint,
            (c->>'rips')::smallint, case when i.npc_grade is not null then i.added_at end, case when i.npc_grade is not null then i.added_at end,
            case when i.npc_grade is not null then i.added_at end, i.npc_grade, case when i.npc_grade is not null then i.added_at end);
  elsif i.npc_pack_id is not null then
    insert into public.user_packs (user_id, pack_id, cycle_no) values (p_buyer, i.npc_pack_id, coalesce(v_cycle, 0));
  else
    insert into public.user_boxes (user_id, box_id, packs, cycle_no)
    select p_buyer, vb.id, vb.packs, v_cycle from public.vending_boxes vb where vb.id = i.npc_box_id;
  end if;
  perform set_config('show.moving', 'off', true);
  update public.show_items set status = 'sold', sold_to = p_buyer, sold_price = p_price, sold_at = now(), held_by = null, held_until = null
   where id = i.id;
  for o in select distinct so.id, so.buyer_id from public.show_offers so join public.show_offer_items oi on oi.offer_id = so.id
            where oi.show_item_id = i.id and so.status in ('pending', 'countered', 'flip') and so.id is distinct from p_offer loop
    update public.show_offers set status = 'failed', reason = 'gone', resolved_at = now() where id = o.id;
    perform public.show_notify(o.buyer_id, 'failed', o.id, i.table_id, null, public.show_offer_label(o.id), null, null);
  end loop;
end $$;

-- ═══════════════════════════════════════════════ 6. the dealers' stock
/** What a dealer asks for a card of this rarity, in this (raw) grade or slabbed at it, before its markup. */
create or replace function public.show_npc_value(p_rarity text, p_grade integer, p_slab boolean)
returns numeric language sql stable set search_path to 'public' as $$
  select coalesce((select raw from public.show_npc_prices where rarity = p_rarity), 0.10) *
    case when p_slab then
      case greatest(1, least(10, p_grade)) when 10 then 8 when 9 then 4 when 8 then 2.5 when 7 then 1.75 when 6 then 1.4 when 5 then 1.2 else 1 end
    else
      case when p_grade >= 9 then 1 when p_grade = 8 then 0.85 when p_grade = 7 then 0.7 when p_grade = 6 then 0.55 when p_grade = 5 then 0.4 else 0.3 end
    end
$$;

/** A card from these sets, its rarity drawn by weight ({"H": 30, ...}) among those the sets have. */
create or replace function public.show_npc_pick(p_sets text[], p_weights jsonb)
returns bigint language plpgsql volatile set search_path to 'public' as $$
declare total numeric := 0; x numeric; r record; pick text; v_id bigint;
begin
  for r in select distinct c.rarity::text rar from public.vending_cards c where c.set_code = any (p_sets) and p_weights ? c.rarity::text loop
    total := total + (p_weights ->> r.rar)::numeric;
  end loop;
  if total <= 0 then return null; end if;
  x := random() * total;
  for r in select distinct c.rarity::text rar from public.vending_cards c where c.set_code = any (p_sets) and p_weights ? c.rarity::text order by 1 loop
    pick := r.rar; x := x - (p_weights ->> r.rar)::numeric;
    exit when x <= 0;
  end loop;
  select c.id into v_id from public.vending_cards c where c.set_code = any (p_sets) and c.rarity::text = pick order by random() limit 1;
  return v_id;
end $$;

/** A card's condition, the best (by WAPC grade) of p_tries rolls of the pack-opening roll; its grade as 'grade'. */
create or replace function public.show_npc_condition(p_card bigint, p_tries integer)
returns jsonb language plpgsql volatile set search_path to 'public' as $$
declare best jsonb; bg integer := -1; g integer; c record;
begin
  for k in 1..greatest(1, p_tries) loop
    select * into c from public.roll_card_condition(p_card);
    g := public.card_grade(c.center_x, c.center_y, c.corners, c.edges, c.surface, c.border_wear, c.crease, c.holes, c.rips);
    if g > bg then
      bg := g;
      best := jsonb_build_object('center_x', c.center_x, 'center_y', c.center_y, 'corners', c.corners, 'edges', c.edges, 'surface', c.surface,
        'border_wear', c.border_wear, 'wear_seed', c.wear_seed, 'crease', c.crease, 'holes', c.holes, 'rips', c.rips);
    end if;
  end loop;
  return best || jsonb_build_object('grade', bg);
end $$;

/**
 * A dealer's stock for today: yesterday's goes back in the van (bar anything in a cart right now), open offers
 * for it lapse, and fresh singles, slabs, packs and boxes go out, each priced with a little give either way.
 */
create or replace function public.show_npc_restock(p_table bigint)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  t public.show_tables; n public.show_npcs; s public.show_settings; v_sets text[]; v_mk numeric; v_card bigint; v_cond jsonb;
  v_g integer; v_r text; v_id bigint; v_price numeric; v_made integer := 0;
begin
  select * into t from public.show_tables where id = p_table for update;
  if t.npc_key is null then return 0; end if;
  select * into n from public.show_npcs where key = t.npc_key;
  select * into s from public.show_settings where id;
  update public.show_items set status = 'removed', held_by = null, held_until = null
   where table_id = t.id and status = 'listed' and not coalesce(held_until > now(), false);
  update public.show_offers so set status = 'expired', reason = 'restocked', resolved_at = now()
   where so.table_id = t.id and so.status in ('pending', 'countered', 'flip')
     and exists (select 1 from public.show_offer_items oi join public.show_items si on si.id = oi.show_item_id
                  where oi.offer_id = so.id and si.status <> 'listed');
  if n.is_active then
    v_sets := array(select distinct vp.set_code from public.vending_packs vp where vp.is_active and vp.set_code is not null
                     and (coalesce(n.stock ->> 'sets', 'all') <> 'vintage' or vp.set_code ~ '^(base|gym|neo|si|ecard)'));
    v_mk := coalesce((n.stock ->> 'markup')::numeric, 1);
    for k in 1..coalesce((n.stock ->> 'singles')::int, 0) loop
      v_card := public.show_npc_pick(v_sets, '{"R": 30, "V": 12, "L": 8, "H": 30, "P": 8, "S": 6}');
      exit when v_card is null;
      v_cond := public.show_npc_condition(v_card, 2); v_g := (v_cond ->> 'grade')::int;
      select rarity::text into v_r from public.vending_cards where id = v_card;
      insert into public.show_items (table_id, section, npc_card_id, npc_condition, price)
      values (t.id, 'case', v_card, v_cond - 'grade', public.show_round(public.show_npc_value(v_r, v_g, false) * v_mk * (0.85 + random()::numeric * 0.3)));
      v_made := v_made + 1;
    end loop;
    for k in 1..coalesce((n.stock ->> 'slabs')::int, 0) loop
      v_card := public.show_npc_pick(v_sets, '{"H": 60, "S": 12, "P": 10, "R": 10, "L": 8}');
      exit when v_card is null;
      v_cond := public.show_npc_condition(v_card, 4); v_g := (v_cond ->> 'grade')::int;
      select rarity::text into v_r from public.vending_cards where id = v_card;
      insert into public.show_items (table_id, section, npc_card_id, npc_condition, npc_grade, price)
      values (t.id, 'case', v_card, v_cond - 'grade', v_g, public.show_round(public.show_npc_value(v_r, v_g, true) * v_mk * (0.85 + random()::numeric * 0.3)));
      v_made := v_made + 1;
    end loop;
    for k in 1..coalesce((n.stock ->> 'packs')::int, 0) loop
      select vp.id into v_id from public.vending_packs vp where vp.is_active and vp.set_code = any (v_sets) order by random() limit 1;
      exit when v_id is null;
      insert into public.show_items (table_id, section, npc_pack_id, price)
      values (t.id, 'sealed', v_id, public.show_round((s.sealed_markup_min + random()::numeric * (s.sealed_markup_max - s.sealed_markup_min)) * v_mk));
      v_made := v_made + 1;
    end loop;
    for k in 1..coalesce((n.stock ->> 'boxes')::int, 0) loop
      v_id := null;
      select vb.id, vb.token_price into v_id, v_price from public.vending_boxes vb where vb.is_active and vb.set_code = any (v_sets) order by random() limit 1;
      exit when v_id is null;
      insert into public.show_items (table_id, section, npc_box_id, price)
      values (t.id, 'sealed', v_id, public.show_round(greatest(v_price, 1) * (s.sealed_markup_min + random()::numeric * (s.sealed_markup_max - s.sealed_markup_min)) * v_mk));
      v_made := v_made + 1;
    end loop;
  end if;
  update public.show_tables set stock_date = public.show_today() where id = t.id;
  return v_made;
end $$;

-- ═══════════════════════════════════════════════ 7. the clock
/** The show's housekeeping, at most every 20 seconds: dealers' stock, tables closing and closed, offers that ran out. */
create or replace function public.show_tick()
returns void language plpgsql security definer set search_path to 'public' as $$
declare s public.show_settings; r record; o record;
begin
  update public.show_settings set ticked_at = now() where id and ticked_at < now() - interval '20 seconds' returning * into s;
  if s.id is null then return; end if;
  for r in select t.id from public.show_tables t where t.npc_key is not null and t.stock_date is distinct from public.show_today() loop
    perform public.show_npc_restock(r.id);
  end loop;
  for r in select * from public.show_tables where user_id is not null and not closing_noted and ends_at > now() and ends_at <= now() + interval '1 day' loop
    perform public.show_notify(r.user_id, 'closing', null, r.id, null, null, null, null);
    update public.show_tables set closing_noted = true where id = r.id;
  end loop;
  for r in select * from public.show_tables where user_id is not null and not closed_noted and ends_at <= now() loop
    perform public.show_notify(r.user_id, 'closed', null, r.id, null, null, null, null);
    update public.show_tables set closed_noted = true, closing_noted = true where id = r.id;
    update public.show_items set held_by = null, held_until = null where table_id = r.id and held_by is not null;
    for o in select id, buyer_id from public.show_offers where table_id = r.id and status in ('pending', 'countered', 'flip') loop
      update public.show_offers set status = 'expired', reason = 'closed', resolved_at = now() where id = o.id;
      perform public.show_notify(o.buyer_id, 'expired', o.id, r.id, r.user_id, public.show_offer_label(o.id), null, null);
    end loop;
  end loop;
  for o in select id, buyer_id, seller_id, table_id from public.show_offers
            where status in ('pending', 'countered', 'flip') and created_at < now() - make_interval(days => s.offer_days) loop
    update public.show_offers set status = 'expired', reason = 'waited', resolved_at = now() where id = o.id;
    if o.seller_id is not null then
      perform public.show_notify(o.buyer_id, 'expired', o.id, o.table_id, o.seller_id, public.show_offer_label(o.id), null, null);
    end if;
  end loop;
end $$;

/** Whether the show is open to this member: once an admin opens it, or to admins any time. */
create or replace function public.show_allowed()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.is_member() and ((select is_open from public.show_settings where id) or public.is_admin())
$$;

-- ═══════════════════════════════════════════════ 8. your table
/** Pay the rent: your table up for another table_days (from now, or from when it's paid up to). */
create or replace function public.show_rent()
returns table(ok boolean, reason text, ends_at timestamptz, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); s public.show_settings; t public.show_tables; v_from timestamptz;
begin
  if me is null or not public.show_allowed() then return query select false, 'not_allowed', null::timestamptz, 0::numeric; return; end if;
  select * into s from public.show_settings where id;
  perform pg_advisory_xact_lock(hashtext('show:' || me::text));
  insert into public.show_tables (user_id) values (me) on conflict (user_id) do nothing;
  select * into t from public.show_tables where user_id = me for update;
  v_from := greatest(coalesce(t.ends_at, now()), now());
  if v_from > now() + make_interval(days => s.table_days * (s.weeks_ahead - 1)) then
    return query select false, 'too_far_ahead', t.ends_at, public.token_balance(me); return;
  end if;
  if public.token_balance(me) < s.table_rent then return query select false, 'insufficient_tokens', t.ends_at, public.token_balance(me); return; end if;
  perform public.spend_tokens(me, s.table_rent, 'show_rent', 'Card show table, ' || s.table_days || ' days');
  -- Back after a break: whatever has left your hands since comes off the table.
  if t.ends_at is null or t.ends_at <= now() then
    update public.show_items set status = 'removed'
     where id in (select x.id from public.show_items x where x.table_id = t.id and x.status = 'listed' and not public.show_item_ok(x.id, me));
  end if;
  update public.show_tables set ends_at = v_from + make_interval(days => s.table_days), closing_noted = false, closed_noted = false
   where id = t.id returning * into t;
  return query select true, 'ok', t.ends_at, public.token_balance(me);
end $$;

/** Your table's name (up to 40) and note (up to 200); empty clears them. */
create or replace function public.show_set_table(p_title text, p_note text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.show_allowed() then return false; end if;
  insert into public.show_tables (user_id, title, note)
  values (me, nullif(btrim(left(coalesce(p_title, ''), 40)), ''), nullif(btrim(left(coalesce(p_note, ''), 200)), ''))
  on conflict (user_id) do update set title = excluded.title, note = excluded.note;
  return true;
end $$;

/**
 * Put your things on your table: cards in the case, packs and boxes on the sealed shelf, at p_price each (null:
 * offers only). Only your own, in hand, not on the Market or away being graded or cleaned. Up to the case's or the
 * shelf's room. You can set up before you pay; it's locked once the table's up.
 */
create or replace function public.show_place(p_section text, p_card_ids bigint[], p_pack_ids bigint[], p_box_ids bigint[], p_price numeric)
returns table(ok boolean, reason text, placed integer)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid(); s public.show_settings; t public.show_tables; v_c bigint[]; v_p bigint[]; v_b bigint[];
  v_price numeric(12,2) := round(p_price, 2); v_n integer; v_have integer; x bigint;
begin
  if me is null or not public.show_allowed() then return query select false, 'not_allowed', 0; return; end if;
  select * into s from public.show_settings where id;
  select coalesce(array_agg(distinct v), '{}') into v_c from unnest(coalesce(p_card_ids, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into v_p from unnest(coalesce(p_pack_ids, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into v_b from unnest(coalesce(p_box_ids, '{}')) v;
  v_n := cardinality(v_c) + cardinality(v_p) + cardinality(v_b);
  if v_n = 0 then return query select false, 'nothing_picked', 0; return; end if;
  if p_section not in ('case', 'sealed') or (p_section = 'case' and cardinality(v_p) + cardinality(v_b) > 0)
     or (p_section = 'sealed' and cardinality(v_c) > 0) then
    return query select false, 'wrong_section', 0; return;
  end if;
  if v_price is not null and (v_price < 0.01 or v_price > 10000) then return query select false, 'bad_price', 0; return; end if;
  perform pg_advisory_xact_lock(hashtext('show:' || me::text));
  insert into public.show_tables (user_id) values (me) on conflict (user_id) do nothing;
  select * into t from public.show_tables where user_id = me for update;
  select count(*) into v_have from public.show_items i where i.table_id = t.id and i.status = 'listed' and i.section = p_section;
  if v_have + v_n > (case p_section when 'case' then s.case_slots else s.sealed_slots end) then
    return query select false, 'full', 0; return;
  end if;
  -- Already on your table, or not yours and free.
  if exists (select 1 from public.show_items i where i.table_id = t.id and i.status = 'listed'
              and (i.user_card_id = any (v_c) or i.user_pack_id = any (v_p) or i.user_box_id = any (v_b))) then
    return query select false, 'already_on_table', 0; return;
  end if;
  foreach x in array v_c loop if not public.trade_card_free(x, me) then return query select false, 'bad_items', 0; return; end if; end loop;
  foreach x in array v_p loop if not public.trade_pack_free(x, me) then return query select false, 'bad_items', 0; return; end if; end loop;
  foreach x in array v_b loop if not public.trade_box_free(x, me) then return query select false, 'bad_items', 0; return; end if; end loop;
  -- A row left on someone else's (closed) table by an item's last owner would block it.
  update public.show_items set status = 'removed'
   where status = 'listed' and table_id <> t.id and (user_card_id = any (v_c) or user_pack_id = any (v_p) or user_box_id = any (v_b));
  insert into public.show_items (table_id, section, user_card_id, price) select t.id, 'case', unnest(v_c), v_price;
  insert into public.show_items (table_id, section, user_pack_id, price) select t.id, 'sealed', unnest(v_p), v_price;
  insert into public.show_items (table_id, section, user_box_id, price) select t.id, 'sealed', unnest(v_b), v_price;
  return query select true, 'ok', v_n;
end $$;

/** Re-price things on your table (null: offers only). Not while one's in someone's cart. */
create or replace function public.show_set_price(p_items bigint[], p_price numeric)
returns table(ok boolean, reason text)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); v_price numeric(12,2) := round(p_price, 2);
begin
  if me is null or not public.show_allowed() then return query select false, 'not_allowed'; return; end if;
  if v_price is not null and (v_price < 0.01 or v_price > 10000) then return query select false, 'bad_price'; return; end if;
  perform 1 from public.show_items i join public.show_tables t on t.id = i.table_id
   where i.id = any (coalesce(p_items, '{}')) and t.user_id = me and i.status = 'listed' order by i.id for update of i;
  if exists (select 1 from public.show_items i join public.show_tables t on t.id = i.table_id
              where i.id = any (coalesce(p_items, '{}')) and t.user_id = me and i.held_until > now() and i.held_by <> me) then
    return query select false, 'held'; return;
  end if;
  update public.show_items i set price = v_price from public.show_tables t
   where t.id = i.table_id and t.user_id = me and i.id = any (coalesce(p_items, '{}')) and i.status = 'listed';
  return query select true, 'ok';
end $$;

/** Take things off your table (back in your collection). Not while one's in someone's cart. Offers for them fail. */
create or replace function public.show_remove(p_items bigint[])
returns table(ok boolean, reason text, removed integer)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); v_ids bigint[]; o record;
begin
  if me is null or not public.is_member() then return query select false, 'not_allowed', 0; return; end if;
  select coalesce(array_agg(i.id), '{}') into v_ids from public.show_items i join public.show_tables t on t.id = i.table_id
   where i.id = any (coalesce(p_items, '{}')) and t.user_id = me and i.status = 'listed';
  perform 1 from public.show_items where id = any (v_ids) order by id for update;
  if exists (select 1 from public.show_items where id = any (v_ids) and held_until > now() and held_by <> me) then
    return query select false, 'held', 0; return;
  end if;
  update public.show_items set status = 'removed', held_by = null, held_until = null where id = any (v_ids);
  for o in select distinct so.id, so.buyer_id, so.table_id from public.show_offers so join public.show_offer_items oi on oi.offer_id = so.id
            where oi.show_item_id = any (v_ids) and so.status in ('pending', 'countered', 'flip') loop
    update public.show_offers set status = 'failed', reason = 'gone', resolved_at = now() where id = o.id;
    perform public.show_notify(o.buyer_id, 'failed', o.id, o.table_id, me, public.show_offer_label(o.id), null, null);
  end loop;
  return query select true, 'ok', cardinality(v_ids);
end $$;

-- ═══════════════════════════════════════════════ 9. buying: the cart
/** Put a priced thing in your cart: held for you for cart_minutes. */
create or replace function public.show_hold(p_item bigint)
returns table(ok boolean, reason text, held_until timestamptz)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); s public.show_settings; i public.show_items; t public.show_tables; v_until timestamptz;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return query select false, 'not_allowed', null::timestamptz; return; end if;
  select * into s from public.show_settings where id;
  select * into i from public.show_items where id = p_item for update;
  if i.id is null or i.status <> 'listed' then return query select false, 'gone', null::timestamptz; return; end if;
  select * into t from public.show_tables where id = i.table_id;
  if t.user_id = me then return query select false, 'own_table', null::timestamptz; return; end if;
  if t.user_id is not null and (t.ends_at is null or t.ends_at <= now() or not public.show_item_ok(i.id, t.user_id)) then
    return query select false, 'gone', null::timestamptz; return;
  end if;
  if i.price is null then return query select false, 'offers_only', null::timestamptz; return; end if;
  if i.held_until > now() then
    if i.held_by = me then return query select true, 'ok', i.held_until; return; end if;
    return query select false, 'held', i.held_until; return;
  end if;
  if i.held_by = me and i.held_until > now() - make_interval(mins => s.cart_minutes) then
    return query select false, 'cooldown', i.held_until + make_interval(mins => s.cart_minutes); return;
  end if;
  if (select count(*) from public.show_items x where x.held_by = me and x.held_until > now()) >= s.cart_max then
    return query select false, 'cart_full', null::timestamptz; return;
  end if;
  update public.show_items set held_by = me, held_until = now() + make_interval(mins => s.cart_minutes) where id = i.id returning held_until into v_until;
  return query select true, 'ok', v_until;
end $$;

/** Take a thing out of your cart (no wait to hold it again). */
create or replace function public.show_unhold(p_item bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  update public.show_items set held_by = null, held_until = null where id = p_item and held_by = auth.uid();
  return found;
end $$;

/**
 * Buy everything in your cart at its price, all at once. If anything in it can't be had any more, it drops out of
 * the cart and nothing is bought ('unavailable'), so you see the new total first.
 */
create or replace function public.show_checkout()
returns table(ok boolean, reason text, bought integer, spent numeric, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); r record; v_total numeric(12,2) := 0; v_n integer := 0; v_bad integer := 0;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return query select false, 'not_allowed', 0, 0::numeric, 0::numeric; return; end if;
  perform pg_advisory_xact_lock(hashtext('show:' || me::text));
  for r in select i.id, i.status, i.price, t.user_id owner, t.ends_at from public.show_items i join public.show_tables t on t.id = i.table_id
            where i.held_by = me and i.held_until > now() order by i.id for update of i loop
    if r.status <> 'listed' or r.price is null
       or (r.owner is not null and (r.ends_at is null or r.ends_at <= now() or not public.show_item_ok(r.id, r.owner))) then
      update public.show_items set held_by = null, held_until = null where id = r.id;
      v_bad := v_bad + 1;
    else
      v_total := v_total + r.price; v_n := v_n + 1;
    end if;
  end loop;
  if v_bad > 0 then return query select false, 'unavailable', 0, 0::numeric, public.token_balance(me); return; end if;
  if v_n = 0 then return query select false, 'empty_cart', 0, 0::numeric, public.token_balance(me); return; end if;
  if public.token_balance(me) < v_total then return query select false, 'insufficient_tokens', 0, 0::numeric, public.token_balance(me); return; end if;
  perform public.spend_tokens(me, v_total, 'show_buy', format('Card show: %s item%s', v_n, case when v_n = 1 then '' else 's' end));
  -- Each member selling gets their share and a note in the bell.
  for r in select t.user_id owner, t.id table_id, sum(i.price) amt, count(*) n, min(i.id) first_id
             from public.show_items i join public.show_tables t on t.id = i.table_id
            where i.held_by = me and i.held_until > now() and t.user_id is not null group by t.user_id, t.id loop
    insert into public.token_ledger (user_id, delta, reason, period, note, bucket)
    values (r.owner, r.amt, 'show_sale', public.current_token_period(), format('Card show sale: %s item%s', r.n, case when r.n = 1 then '' else 's' end), 'earned');
    perform public.show_notify(r.owner, 'sold', null, r.table_id, me,
      (select public.show_json_label(public.show_item_json(i)) from public.show_items i where i.id = r.first_id)
        || case when r.n > 1 then ' and ' || (r.n - 1) || ' more' else '' end, r.amt, null);
  end loop;
  for r in select i.id, i.price from public.show_items i where i.held_by = me and i.held_until > now() order by i.id loop
    perform public.show_move(r.id, me, r.price, null);
  end loop;
  return query select true, 'ok', v_n, v_total::numeric, public.token_balance(me);
end $$;

-- ═══════════════════════════════════════════════ 10. offers and coin flips
/**
 * Make a deal go through at p_price: check everything again (the table's things still there and nobody else's
 * cart, the binder's still theirs and free, yours still yours and free, the tokens), then move it all. 'ok', or why
 * not; 'held' leaves the offer as it was (try again in a few minutes), anything else fails it.
 */
create or replace function public.show_execute(p_offer bigint, p_price numeric)
returns text language plpgsql security definer set search_path to 'public' as $$
declare o public.show_offers; t public.show_tables; v_res text; x record; v_sum numeric; v_cnt integer; v_priced boolean;
begin
  select * into o from public.show_offers where id = p_offer for update;
  select * into t from public.show_tables where id = o.table_id;
  perform pg_advisory_xact_lock(hashtext('show:' || least(o.buyer_id::text, coalesce(o.seller_id::text, o.buyer_id::text))));
  if o.seller_id is not null then perform pg_advisory_xact_lock(hashtext('show:' || greatest(o.buyer_id::text, o.seller_id::text))); end if;
  perform 1 from public.show_items i join public.show_offer_items oi on oi.show_item_id = i.id where oi.offer_id = o.id order by i.id for update of i;
  perform 1 from public.user_cards c join public.show_offer_items oi on oi.user_card_id = c.id where oi.offer_id = o.id order by c.id for update of c;
  perform 1 from public.user_packs p join public.show_offer_items oi on oi.user_pack_id = p.id where oi.offer_id = o.id order by p.id for update of p;
  perform 1 from public.user_boxes b join public.show_offer_items oi on oi.user_box_id = b.id where oi.offer_id = o.id order by b.id for update of b;

  if t.npc_key is null and (t.ends_at is null or t.ends_at <= now()) then v_res := 'closed_table';
  elsif exists (select 1 from public.show_offer_items oi join public.show_items i on i.id = oi.show_item_id
                 where oi.offer_id = o.id and (i.status <> 'listed' or i.table_id <> t.id or (t.user_id is not null and not public.show_item_ok(i.id, t.user_id)))) then
    v_res := 'unavailable';
  elsif exists (select 1 from public.show_offer_items oi join public.show_items i on i.id = oi.show_item_id
                 where oi.offer_id = o.id and i.held_until > now() and i.held_by <> o.buyer_id) then
    v_res := 'held';
  elsif exists (select 1 from public.show_offer_items oi where oi.offer_id = o.id and oi.show_item_id is null and not (
                  case oi.side
                    when 'want' then
                      (oi.user_card_id is not null and public.trade_card_free(oi.user_card_id, o.seller_id)
                        and exists (select 1 from public.trade_binder_items b where b.user_id = o.seller_id and b.user_card_id = oi.user_card_id))
                      or (oi.user_pack_id is not null and public.trade_pack_free(oi.user_pack_id, o.seller_id)
                        and exists (select 1 from public.trade_binder_items b where b.user_id = o.seller_id and b.user_pack_id = oi.user_pack_id))
                      or (oi.user_box_id is not null and public.trade_box_free(oi.user_box_id, o.seller_id)
                        and exists (select 1 from public.trade_binder_items b where b.user_id = o.seller_id and b.user_box_id = oi.user_box_id))
                    else
                      (oi.user_card_id is not null and public.trade_card_free(oi.user_card_id, o.buyer_id))
                      or (oi.user_pack_id is not null and public.trade_pack_free(oi.user_pack_id, o.buyer_id))
                      or (oi.user_box_id is not null and public.trade_box_free(oi.user_box_id, o.buyer_id))
                  end)) then
    v_res := 'unavailable';
  elsif public.token_balance(o.buyer_id) < p_price then v_res := 'insufficient_tokens';
  end if;
  if v_res is not null then
    if v_res <> 'held' then update public.show_offers set status = 'failed', reason = v_res, resolved_at = now() where id = o.id; end if;
    return v_res;
  end if;

  if p_price > 0 then
    perform public.spend_tokens(o.buyer_id, p_price, 'show_buy', 'Card show offer #' || o.id);
    if o.seller_id is not null then
      insert into public.token_ledger (user_id, delta, reason, period, note, bucket)
      values (o.seller_id, p_price, 'show_sale', public.current_token_period(), 'Card show offer #' || o.id, 'earned');
    end if;
  end if;
  -- The table's things to the buyer, each marked sold at its share of the price (by asking price, or evenly).
  select coalesce(sum(i.price), 0), count(*), bool_and(i.price is not null) into v_sum, v_cnt, v_priced
    from public.show_offer_items oi join public.show_items i on i.id = oi.show_item_id where oi.offer_id = o.id;
  for x in select i.id, i.price from public.show_offer_items oi join public.show_items i on i.id = oi.show_item_id where oi.offer_id = o.id loop
    perform public.show_move(x.id, o.buyer_id,
      round(case when v_priced and v_sum > 0 then p_price * x.price / v_sum else p_price / greatest(v_cnt, 1) end, 2), o.id);
  end loop;
  -- The binder's things to the buyer, and the buyer's to the seller.
  delete from public.showcase_slots s using public.show_offer_items oi
   where oi.offer_id = o.id and oi.show_item_id is null and (s.user_card_id = oi.user_card_id or s.user_box_id = oi.user_box_id);
  delete from public.trade_binder_items b using public.show_offer_items oi
   where oi.offer_id = o.id and oi.show_item_id is null
     and (b.user_card_id = oi.user_card_id or b.user_pack_id = oi.user_pack_id or b.user_box_id = oi.user_box_id);
  update public.show_items i set status = 'removed' from public.show_offer_items oi
   where oi.offer_id = o.id and oi.show_item_id is null and i.status = 'listed'
     and (i.user_card_id = oi.user_card_id or i.user_pack_id = oi.user_pack_id or i.user_box_id = oi.user_box_id);
  update public.user_cards c set user_id = case oi.side when 'want' then o.buyer_id else o.seller_id end
    from public.show_offer_items oi where oi.offer_id = o.id and oi.show_item_id is null and c.id = oi.user_card_id;
  update public.user_packs p set user_id = case oi.side when 'want' then o.buyer_id else o.seller_id end
    from public.show_offer_items oi where oi.offer_id = o.id and oi.show_item_id is null and p.id = oi.user_pack_id;
  update public.user_boxes b set user_id = case oi.side when 'want' then o.buyer_id else o.seller_id end
    from public.show_offer_items oi where oi.offer_id = o.id and oi.show_item_id is null and b.id = oi.user_box_id;
  update public.show_offers set status = 'accepted', paid = p_price, resolved_at = now() where id = o.id;
  return 'ok';
end $$;

/**
 * Make an offer at a table: for things in its case or on its shelf (p_items) and, a member's, in their binder
 * (p_want_*); you give p_tokens and, at a member's table, your own things (p_give_*). A dealer answers there and
 * then: accepted (paid: what you paid, never more than the ask), a coin flip (flip_tokens: their side), or
 * declined, with what they say (line).
 */
create or replace function public.show_offer(
  p_table bigint, p_items bigint[], p_want_cards bigint[], p_want_packs bigint[], p_want_boxes bigint[],
  p_give_cards bigint[], p_give_packs bigint[], p_give_boxes bigint[], p_tokens numeric, p_note text default null)
returns table(ok boolean, reason text, offer_id bigint, status text, ask numeric, flip_tokens numeric, paid numeric, line jsonb, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid(); s public.show_settings; t public.show_tables; v_id bigint; x bigint; v_npc boolean;
  vi bigint[]; wc bigint[]; wp bigint[]; wb bigint[]; gc bigint[]; gp bigint[]; gb bigint[];
  v_tok numeric(12,2) := round(coalesce(p_tokens, 0), 2); v_ask numeric(12,2); v_pay numeric(12,2); v_res text; n_want integer; n_give integer;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then
    return query select false, 'not_allowed', null::bigint, null::text, null::numeric, null::numeric, null::numeric, null::jsonb, 0::numeric; return;
  end if;
  select * into s from public.show_settings where id;
  select * into t from public.show_tables where id = p_table;
  v_npc := t.npc_key is not null;
  select coalesce(array_agg(distinct v), '{}') into vi from unnest(coalesce(p_items, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into wc from unnest(coalesce(p_want_cards, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into wp from unnest(coalesce(p_want_packs, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into wb from unnest(coalesce(p_want_boxes, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into gc from unnest(coalesce(p_give_cards, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into gp from unnest(coalesce(p_give_packs, '{}')) v;
  select coalesce(array_agg(distinct v), '{}') into gb from unnest(coalesce(p_give_boxes, '{}')) v;
  n_want := cardinality(vi) + cardinality(wc) + cardinality(wp) + cardinality(wb);
  n_give := cardinality(gc) + cardinality(gp) + cardinality(gb);
  v_res := case
    when t.id is null then 'no_table'
    when t.user_id = me then 'own_table'
    when not v_npc and (t.ends_at is null or t.ends_at <= now()) then 'closed_table'
    when n_want = 0 then 'nothing_wanted'
    when v_npc and (n_give > 0 or n_want > cardinality(vi)) then 'tokens_only'
    when v_tok < 0 or v_tok > 10000 then 'bad_tokens'
    when v_tok = 0 and n_give = 0 then 'nothing_offered'
    when n_want > 25 or n_give > 25 then 'too_many'
    when char_length(coalesce(p_note, '')) > 200 then 'bad_note'
    when (select count(*) from public.show_offers o where o.buyer_id = me and o.status in ('pending', 'countered', 'flip')) >= 20 then 'too_many_offers'
    when v_tok > public.token_balance(me) then 'insufficient_tokens'
  end;
  if v_res is null then
    foreach x in array vi loop
      if not exists (select 1 from public.show_items i where i.id = x and i.table_id = t.id and i.status = 'listed'
                      and (v_npc or public.show_item_ok(i.id, t.user_id))) then v_res := 'bad_want'; end if;
    end loop;
    foreach x in array wc loop
      if not public.trade_card_free(x, t.user_id) or not exists (select 1 from public.trade_binder_items b where b.user_id = t.user_id and b.user_card_id = x) then v_res := 'bad_want'; end if;
    end loop;
    foreach x in array wp loop
      if not public.trade_pack_free(x, t.user_id) or not exists (select 1 from public.trade_binder_items b where b.user_id = t.user_id and b.user_pack_id = x) then v_res := 'bad_want'; end if;
    end loop;
    foreach x in array wb loop
      if not public.trade_box_free(x, t.user_id) or not exists (select 1 from public.trade_binder_items b where b.user_id = t.user_id and b.user_box_id = x) then v_res := 'bad_want'; end if;
    end loop;
    foreach x in array gc loop if not public.trade_card_free(x, me) then v_res := 'bad_give'; end if; end loop;
    foreach x in array gp loop if not public.trade_pack_free(x, me) then v_res := 'bad_give'; end if; end loop;
    foreach x in array gb loop if not public.trade_box_free(x, me) then v_res := 'bad_give'; end if; end loop;
  end if;
  if v_res is not null then
    return query select false, v_res, null::bigint, null::text, null::numeric, null::numeric, null::numeric, null::jsonb, public.token_balance(me); return;
  end if;

  insert into public.show_offers (table_id, buyer_id, seller_id, tokens, note)
  values (t.id, me, t.user_id, v_tok, nullif(btrim(coalesce(p_note, '')), '')) returning id into v_id;
  insert into public.show_offer_items (offer_id, side, show_item_id) select v_id, 'want', unnest(vi);
  insert into public.show_offer_items (offer_id, side, user_card_id) select v_id, 'want', unnest(wc);
  insert into public.show_offer_items (offer_id, side, user_pack_id) select v_id, 'want', unnest(wp);
  insert into public.show_offer_items (offer_id, side, user_box_id) select v_id, 'want', unnest(wb);
  insert into public.show_offer_items (offer_id, side, user_card_id) select v_id, 'give', unnest(gc);
  insert into public.show_offer_items (offer_id, side, user_pack_id) select v_id, 'give', unnest(gp);
  insert into public.show_offer_items (offer_id, side, user_box_id) select v_id, 'give', unnest(gb);

  if not v_npc then
    perform public.show_notify(t.user_id, 'offer', v_id, t.id, me, public.show_offer_label(v_id), v_tok, null);
    return query select true, 'ok', v_id, 'pending'::text, null::numeric, null::numeric, null::numeric, null::jsonb, public.token_balance(me); return;
  end if;

  -- A dealer answers on the spot.
  select sum(i.price) into v_ask from public.show_items i where i.id = any (vi);
  update public.show_offers set answered_at = now() where id = v_id;
  if v_tok >= v_ask * s.npc_accept_pct / 100.0 then
    v_pay := least(v_tok, v_ask);
    v_res := public.show_execute(v_id, v_pay);
    if v_res <> 'ok' then
      if v_res = 'held' then update public.show_offers set status = 'failed', reason = 'held', resolved_at = now() where id = v_id; end if;
      return query select false, v_res, v_id, 'failed'::text, v_ask::numeric, null::numeric, null::numeric, null::jsonb, public.token_balance(me); return;
    end if;
    return query select true, 'ok', v_id, 'accepted'::text, v_ask::numeric, null::numeric, v_pay::numeric, public.show_npc_line(t.npc_key, 'accept'), public.token_balance(me); return;
  elsif v_tok >= v_ask * s.npc_flip_pct / 100.0 then
    update public.show_offers set status = 'flip', flip_tokens = v_ask where id = v_id;
    return query select true, 'ok', v_id, 'flip'::text, v_ask::numeric, v_ask::numeric, null::numeric, public.show_npc_line(t.npc_key, 'flip'), public.token_balance(me); return;
  end if;
  update public.show_offers set status = 'declined', resolved_at = now() where id = v_id;
  return query select true, 'ok', v_id, 'declined'::text, v_ask::numeric, null::numeric, null::numeric, public.show_npc_line(t.npc_key, 'decline'), public.token_balance(me);
end $$;

/** The seller answers an offer at their table: accept, decline, counter (p_tokens: their price), or flip (p_tokens: their side). */
create or replace function public.show_respond(p_offer bigint, p_action text, p_tokens numeric default null)
returns table(ok boolean, reason text, status text, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); o public.show_offers; v_res text; v_tok numeric(12,2) := round(coalesce(p_tokens, 0), 2);
begin
  perform public.show_tick();
  select * into o from public.show_offers where id = p_offer for update;
  if me is null or o.id is null or o.seller_id is distinct from me then return query select false, 'not_yours', null::text, public.token_balance(me); return; end if;
  if o.status <> 'pending' then return query select false, 'not_pending', o.status, public.token_balance(me); return; end if;
  if p_action = 'accept' then
    v_res := public.show_execute(o.id, o.tokens);
    if v_res = 'ok' then
      perform public.show_notify(o.buyer_id, 'accepted', o.id, o.table_id, me, public.show_offer_label(o.id), o.tokens, null);
      return query select true, 'ok', 'accepted'::text, public.token_balance(me); return;
    end if;
    if v_res <> 'held' then perform public.show_notify(o.buyer_id, 'failed', o.id, o.table_id, me, public.show_offer_label(o.id), null, null); end if;
    return query select false, v_res, case when v_res = 'held' then 'pending' else 'failed' end, public.token_balance(me); return;
  elsif p_action = 'decline' then
    update public.show_offers set status = 'declined', answered_at = now(), resolved_at = now() where id = o.id;
    perform public.show_notify(o.buyer_id, 'declined', o.id, o.table_id, me, public.show_offer_label(o.id), o.tokens, null);
    return query select true, 'ok', 'declined'::text, public.token_balance(me); return;
  elsif p_action = 'counter' then
    if v_tok <= 0 or v_tok > 10000 or v_tok = o.tokens then return query select false, 'bad_tokens', o.status, public.token_balance(me); return; end if;
    update public.show_offers set status = 'countered', counter_tokens = v_tok, answered_at = now() where id = o.id;
    perform public.show_notify(o.buyer_id, 'counter', o.id, o.table_id, me, public.show_offer_label(o.id), v_tok, null);
    return query select true, 'ok', 'countered'::text, public.token_balance(me); return;
  elsif p_action = 'flip' then
    if o.tokens <= 0 or exists (select 1 from public.show_offer_items oi where oi.offer_id = o.id and oi.side = 'give') then
      return query select false, 'no_flip', o.status, public.token_balance(me); return;
    end if;
    if v_tok <= o.tokens or v_tok > 10000 then return query select false, 'bad_tokens', o.status, public.token_balance(me); return; end if;
    update public.show_offers set status = 'flip', flip_tokens = v_tok, answered_at = now() where id = o.id;
    perform public.show_notify(o.buyer_id, 'flip', o.id, o.table_id, me, public.show_offer_label(o.id), v_tok, null);
    return query select true, 'ok', 'flip'::text, public.token_balance(me); return;
  end if;
  return query select false, 'bad_action', o.status, public.token_balance(me);
end $$;

/**
 * The buyer answers the seller's answer: take their counter, or take the coin flip (tossed now: seller_won says
 * whose price you paid; you need their price in hand to take it), or pass.
 */
create or replace function public.show_answer(p_offer bigint, p_accept boolean)
returns table(ok boolean, reason text, status text, paid numeric, seller_won boolean, line jsonb, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); o public.show_offers; t public.show_tables; v_res text; v_won boolean; v_price numeric(12,2);
begin
  perform public.show_tick();
  select * into o from public.show_offers where id = p_offer for update;
  if me is null or o.id is null or o.buyer_id <> me then
    return query select false, 'not_yours', null::text, null::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
  end if;
  if o.status not in ('countered', 'flip') then
    return query select false, 'not_waiting', o.status, null::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
  end if;
  select * into t from public.show_tables where id = o.table_id;
  if not p_accept then
    update public.show_offers set status = 'declined', resolved_at = now() where id = o.id;
    if o.seller_id is not null then perform public.show_notify(o.seller_id, 'passed', o.id, o.table_id, me, public.show_offer_label(o.id), null, null); end if;
    return query select true, 'ok', 'declined'::text, null::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
  end if;
  if o.status = 'countered' then
    v_res := public.show_execute(o.id, o.counter_tokens);
    if v_res <> 'ok' then
      return query select false, v_res, case when v_res = 'held' then 'countered' else 'failed' end, null::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
    end if;
    perform public.show_notify(o.seller_id, 'took_counter', o.id, o.table_id, me, public.show_offer_label(o.id), o.counter_tokens, null);
    return query select true, 'ok', 'accepted'::text, o.counter_tokens::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
  end if;
  if public.token_balance(me) < o.flip_tokens then
    return query select false, 'insufficient_tokens', 'flip'::text, null::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
  end if;
  v_won := random() < 0.5;
  v_price := case when v_won then o.flip_tokens else o.tokens end;
  v_res := public.show_execute(o.id, v_price);
  if v_res <> 'ok' then
    return query select false, v_res, case when v_res = 'held' then 'flip' else 'failed' end, null::numeric, null::boolean, null::jsonb, public.token_balance(me); return;
  end if;
  update public.show_offers set flip_seller_won = v_won where id = o.id;
  if o.seller_id is not null then
    perform public.show_notify(o.seller_id, 'flip_result', o.id, o.table_id, me, public.show_offer_label(o.id), v_price, v_won);
  end if;
  return query select true, 'ok', 'accepted'::text, v_price::numeric, v_won,
    case when t.npc_key is not null then public.show_npc_line(t.npc_key, case when v_won then 'won' else 'lost' end) end, public.token_balance(me);
end $$;

/** Withdraw an offer of yours that's still waiting (on the seller, or on you). */
create or replace function public.show_cancel_offer(p_offer bigint)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  update public.show_offers set status = 'cancelled', resolved_at = now()
   where id = p_offer and buyer_id = auth.uid() and status in ('pending', 'countered', 'flip');
  if not found then return false; end if;
  -- Its seller's note about it is no longer news.
  update public.show_notices set read_at = now() where offer_id = p_offer and kind = 'offer' and read_at is null;
  return true;
end $$;

-- ═══════════════════════════════════════════════ 11. reads
/** One thing on a table, for a viewer: its item, price, and whether it's in a cart (yours, or someone's). */
create or replace function public.show_listing_json(p public.show_items, p_me uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('item_id', p.id, 'section', p.section, 'price', p.price, 'added_at', p.added_at,
    'held', case when p.held_until > now() then case when p.held_by = p_me then 'mine' else 'other' end end,
    'held_until', case when p.held_by = p_me and p.held_until > now() then p.held_until end,
    'item', public.show_item_json(p))
$$;

/** A table as the floor plan shows it: who (a member's trainer sprite), what kind, how much is on it, and the best few things out (display). */
create or replace function public.show_table_card(p_table bigint, p_me uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', t.id, 'kind', case when t.npc_key is not null then 'npc' else 'member' end, 'npc_key', t.npc_key, 'user_id', t.user_id,
    'mine', coalesce(t.user_id = p_me, false),
    'name', coalesce(n.table_name, t.title, public.show_name(t.user_id) || '''s table'),
    'host', coalesce(n.name, public.show_name(t.user_id)),
    'subtitle', coalesce(n.title, case when p.username is not null then '@' || p.username end),
    'pitch', coalesce(n.pitch, t.note),
    'faces', coalesce(to_jsonb(n.faces), '[]'::jsonb), 'avatar_url', p.avatar_url,
    'icon', (select ti.file from public.trainer_icons ti where ti.id = p.trainer_icon_id),
    'ends_at', t.ends_at, 'open', coalesce(t.npc_key is not null or t.ends_at > now(), false),
    'case_count', (select count(*) from public.show_items i where i.table_id = t.id and i.status = 'listed' and i.section = 'case'
                    and (t.npc_key is not null or public.show_item_ok(i.id, t.user_id))),
    'sealed_count', (select count(*) from public.show_items i where i.table_id = t.id and i.status = 'listed' and i.section = 'sealed'
                    and (t.npc_key is not null or public.show_item_ok(i.id, t.user_id))),
    'binder_count', case when t.user_id is not null then (select count(*) from public.trade_binder_free_items(t.user_id)) else 0 end,
    'display', coalesce((select jsonb_agg(jsonb_build_object('url', j ->> 'image_url',
          'kind', case when j ->> 'kind' <> 'card' then j ->> 'kind' when j ->> 'grade' is not null then 'slab' else 'card' end,
          'grade', (j ->> 'grade')::int) order by z.rank) from (
        select public.show_item_json(i) j, row_number() over (
                 order by coalesce(i.npc_grade, (select c.grade from public.user_cards c where c.id = i.user_card_id and c.graded_at is not null), -1) desc,
                          i.price desc nulls last, i.id) rank
          from public.show_items i
         where i.table_id = t.id and i.status = 'listed' and (t.npc_key is not null or public.show_item_ok(i.id, t.user_id))
         order by rank limit 4) z where j ->> 'image_url' is not null), '[]'::jsonb))
  from public.show_tables t
  left join public.show_npcs n on n.key = t.npc_key
  left join public.profiles p on p.id = t.user_id
  where t.id = p_table
$$;

/** Your cart: what's held for you, with its table. */
create or replace function public.show_cart_json(p_me uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(public.show_listing_json(i, p_me) || jsonb_build_object('table_id', t.id,
           'table_name', coalesce(n.table_name, t.title, public.show_name(t.user_id) || '''s table')) order by i.held_until), '[]'::jsonb)
  from public.show_items i join public.show_tables t on t.id = i.table_id left join public.show_npcs n on n.key = t.npc_key
  where i.held_by = p_me and i.held_until > now() and i.status = 'listed'
$$;

/** The floor: the show's terms, your balance and cart, your table, and every table that's up (dealers first). */
create or replace function public.show_floor()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s public.show_settings;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return null; end if;
  select * into s from public.show_settings where id;
  return jsonb_build_object(
    'settings', jsonb_build_object('open', s.is_open, 'rent', s.table_rent, 'days', s.table_days, 'weeks_ahead', s.weeks_ahead,
      'cart_minutes', s.cart_minutes, 'cart_max', s.cart_max, 'case_slots', s.case_slots, 'sealed_slots', s.sealed_slots,
      'offer_days', s.offer_days, 'npc_accept_pct', s.npc_accept_pct, 'npc_flip_pct', s.npc_flip_pct),
    'balance', public.token_balance(me),
    'cart', public.show_cart_json(me),
    'mine', (select public.show_table_card(t.id, me) from public.show_tables t where t.user_id = me),
    'tables', coalesce((
      select jsonb_agg(public.show_table_card(t.id, me) order by (t.npc_key is null), n.sort_order, t.ends_at desc)
        from public.show_tables t left join public.show_npcs n on n.key = t.npc_key
       where (t.npc_key is not null and n.is_active)
          or (t.user_id is not null and t.ends_at > now() and (
                exists (select 1 from public.show_items i where i.table_id = t.id and i.status = 'listed')
                or exists (select 1 from public.trade_binder_items b where b.user_id = t.user_id)))), '[]'::jsonb));
end $$;

/** One table, to browse: its case, its shelf, and (a member's) their binder. A dealer says hello. */
create or replace function public.show_table(p_table bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); t public.show_tables; v_open boolean;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return null; end if;
  select * into t from public.show_tables where id = p_table;
  if t.id is null then return null; end if;
  v_open := t.npc_key is not null or t.ends_at > now();
  return public.show_table_card(t.id, me) || jsonb_build_object(
    'note', t.note,
    'hello', case when t.npc_key is not null then public.show_npc_line(t.npc_key, 'hello') end,
    'items', case when v_open or t.user_id = me then coalesce((
        select jsonb_agg(public.show_listing_json(i, me) order by i.section, coalesce(i.npc_grade, -1) desc, i.price desc nulls last, i.id)
          from public.show_items i where i.table_id = t.id and i.status = 'listed'
           and (t.npc_key is not null or public.show_item_ok(i.id, t.user_id))), '[]'::jsonb) else '[]'::jsonb end,
    'binder', case when t.user_id is not null and (v_open or t.user_id = me) then public.trade_binder(t.user_id) end);
end $$;

/** An offer, for either side: its terms and status, the table, who, and what's in it. */
create or replace function public.show_offer_json(p_offer bigint)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', o.id, 'status', o.status, 'tokens', o.tokens, 'counter_tokens', o.counter_tokens, 'flip_tokens', o.flip_tokens,
    'flip_seller_won', o.flip_seller_won, 'paid', o.paid, 'reason', o.reason, 'note', o.note,
    'created_at', o.created_at, 'answered_at', o.answered_at, 'resolved_at', o.resolved_at,
    'table_id', o.table_id, 'table_name', coalesce(n.table_name, t.title, public.show_name(t.user_id) || '''s table'),
    'npc', case when n.key is not null then jsonb_build_object('key', n.key, 'name', n.name, 'faces', to_jsonb(n.faces)) end,
    'buyer', (select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
                from public.profiles p where p.id = o.buyer_id),
    'seller', (select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
                from public.profiles p where p.id = o.seller_id),
    'want', coalesce((select jsonb_agg(case when oi.show_item_id is not null
                         then jsonb_build_object('item_id', si.id, 'price', si.price, 'item', public.show_item_json(si))
                         else jsonb_build_object('item', public.trade_item_json(oi.user_card_id, oi.user_pack_id, oi.user_box_id)) end order by oi.id)
                       from public.show_offer_items oi left join public.show_items si on si.id = oi.show_item_id
                      where oi.offer_id = o.id and oi.side = 'want'), '[]'::jsonb),
    'give', coalesce((select jsonb_agg(public.trade_item_json(oi.user_card_id, oi.user_pack_id, oi.user_box_id) order by oi.id)
                       from public.show_offer_items oi where oi.offer_id = o.id and oi.side = 'give'), '[]'::jsonb))
  from public.show_offers o
  join public.show_tables t on t.id = o.table_id
  left join public.show_npcs n on n.key = t.npc_key
  where o.id = p_offer
$$;

/** Your table to run: its terms, what's on it (and whether each is still in hand), recent sales, and offers to you. */
create or replace function public.show_my_table()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); t public.show_tables;
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return null; end if;
  select * into t from public.show_tables where user_id = me;
  return jsonb_build_object(
    'table', case when t.id is not null then jsonb_build_object('id', t.id, 'title', t.title, 'note', t.note, 'ends_at', t.ends_at, 'open', coalesce(t.ends_at > now(), false)) end,
    'items', coalesce((select jsonb_agg(public.show_listing_json(i, me) || jsonb_build_object('ok', public.show_item_ok(i.id, me)) order by i.section, i.added_at)
                         from public.show_items i where i.table_id = t.id and i.status = 'listed'), '[]'::jsonb),
    'sales', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.id, 'price', i.sold_price, 'sold_at', i.sold_at,
                           'buyer', public.show_name(i.sold_to), 'item', public.show_item_json(i)) order by i.sold_at desc)
                         from public.show_items i where i.table_id = t.id and i.status = 'sold' and i.sold_at > now() - interval '30 days'), '[]'::jsonb),
    'offers', coalesce((select jsonb_agg(public.show_offer_json(o.id) order by (o.status = 'pending') desc, o.created_at desc)
                          from public.show_offers o where o.seller_id = me
                           and (o.status in ('pending', 'countered', 'flip') or o.created_at > now() - interval '30 days')), '[]'::jsonb));
end $$;

/** Offers you've made, the last 30 days and any still open, newest first. */
create or replace function public.show_offers_mine()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  perform public.show_tick();
  if me is null or not public.show_allowed() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.show_offer_json(o.id) order by (o.status in ('countered', 'flip', 'pending')) desc, o.created_at desc)
                     from public.show_offers o where o.buyer_id = me
                      and (o.status in ('pending', 'countered', 'flip') or o.created_at > now() - interval '30 days')), '[]'::jsonb);
end $$;

/** Your things on your table while it's up: your collection leaves them out of its lists. */
create or replace function public.show_locked_ids()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'cards', coalesce(jsonb_agg(i.user_card_id) filter (where i.user_card_id is not null), '[]'::jsonb),
    'packs', coalesce(jsonb_agg(i.user_pack_id) filter (where i.user_pack_id is not null), '[]'::jsonb),
    'boxes', coalesce(jsonb_agg(i.user_box_id) filter (where i.user_box_id is not null), '[]'::jsonb))
  from public.show_items i join public.show_tables t on t.id = i.table_id
  where t.user_id = auth.uid() and t.ends_at > now() and i.status = 'listed'
$$;

-- ═══════════════════════════════════════════════ 12. the bell
/** Your card show news not yet seen, newest first (and the clock run, so a table's closing makes it in). */
create or replace function public.show_updates()
returns table(id bigint, kind text, other_name text, item text, amount numeric, won boolean, at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
begin
  perform public.show_tick();
  return query
  select n.id, n.kind, public.show_name(n.other_id), n.item, n.amount, n.won, n.created_at
    from public.show_notices n where n.user_id = auth.uid() and n.read_at is null
   order by n.created_at desc limit 30;
end $$;

/** You've looked: the bell's card show news is read. */
create or replace function public.show_mark_seen()
returns void language sql security definer set search_path to 'public' as $$
  update public.show_notices set read_at = now() where user_id = auth.uid() and read_at is null
$$;

-- ═══════════════════════════════════════════════ 13. admin
/** Admins: open or close the show, and set its terms. */
create or replace function public.set_show_settings(
  p_open boolean, p_rent numeric, p_days integer, p_cart_minutes integer, p_case_slots integer, p_sealed_slots integer,
  p_accept_pct integer, p_flip_pct integer, p_markup_min numeric, p_markup_max numeric)
returns public.show_settings language plpgsql security definer set search_path to 'public' as $$
declare s public.show_settings;
begin
  if not public.is_admin() then raise exception 'Only admins can change the card show'; end if;
  update public.show_settings
     set is_open = p_open, table_rent = round(p_rent, 2), table_days = p_days, cart_minutes = p_cart_minutes,
         case_slots = p_case_slots, sealed_slots = p_sealed_slots, npc_accept_pct = p_accept_pct, npc_flip_pct = p_flip_pct,
         sealed_markup_min = round(p_markup_min, 2), sealed_markup_max = round(p_markup_max, 2), updated_at = now(), updated_by = auth.uid()
   where id returning * into s;
  return s;
end $$;

/** Admins: every dealer lays out fresh stock now. */
create or replace function public.show_admin_restock()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0;
begin
  if not public.is_admin() then raise exception 'Only admins can restock the card show'; end if;
  for r in select id from public.show_tables where npc_key is not null loop n := n + public.show_npc_restock(r.id); end loop;
  return n;
end $$;

-- ═══════════════════════════════════════════════ 14. who can call what
revoke all on function public.show_card_on(bigint), public.show_pack_on(bigint), public.show_box_on(bigint), public.show_item_frozen(),
  public.show_name(uuid), public.show_item_json(public.show_items), public.show_offer_label(bigint),
  public.show_notify(uuid, text, bigint, bigint, uuid, text, numeric, boolean), public.show_item_ok(bigint, uuid), public.show_npc_line(text, text),
  public.show_move(bigint, uuid, numeric, bigint), public.show_npc_restock(bigint), public.show_tick(), public.show_allowed(),
  public.show_execute(bigint, numeric), public.show_listing_json(public.show_items, uuid), public.show_table_card(bigint, uuid),
  public.show_cart_json(uuid), public.show_offer_json(bigint), public.show_today(), public.show_round(numeric), public.show_json_label(jsonb),
  public.show_npc_value(text, integer, boolean), public.show_npc_pick(text[], jsonb), public.show_npc_condition(bigint, integer)
  from public, anon, authenticated;
revoke all on function public.show_rent(), public.show_set_table(text, text), public.show_place(text, bigint[], bigint[], bigint[], numeric),
  public.show_set_price(bigint[], numeric), public.show_remove(bigint[]), public.show_hold(bigint), public.show_unhold(bigint),
  public.show_checkout(), public.show_offer(bigint, bigint[], bigint[], bigint[], bigint[], bigint[], bigint[], bigint[], numeric, text),
  public.show_respond(bigint, text, numeric), public.show_answer(bigint, boolean), public.show_cancel_offer(bigint),
  public.show_floor(), public.show_table(bigint), public.show_my_table(), public.show_offers_mine(), public.show_locked_ids(),
  public.show_updates(), public.show_mark_seen(),
  public.set_show_settings(boolean, numeric, integer, integer, integer, integer, integer, integer, numeric, numeric), public.show_admin_restock()
  from public, anon;
grant execute on function public.show_rent(), public.show_set_table(text, text), public.show_place(text, bigint[], bigint[], bigint[], numeric),
  public.show_set_price(bigint[], numeric), public.show_remove(bigint[]), public.show_hold(bigint), public.show_unhold(bigint),
  public.show_checkout(), public.show_offer(bigint, bigint[], bigint[], bigint[], bigint[], bigint[], bigint[], bigint[], numeric, text),
  public.show_respond(bigint, text, numeric), public.show_answer(bigint, boolean), public.show_cancel_offer(bigint),
  public.show_floor(), public.show_table(bigint), public.show_my_table(), public.show_offers_mine(), public.show_locked_ids(),
  public.show_updates(), public.show_mark_seen(),
  public.set_show_settings(boolean, numeric, integer, integer, integer, integer, integer, integer, numeric, numeric), public.show_admin_restock()
  to authenticated;

-- ═══════════════════════════════════════════════ 15. tokens and the feed
-- Three more reasons a ledger row can have, added to whatever the constraint lists now.
do $$
declare v text[];
begin
  -- The list reads ARRAY['a'::text, ...] as first written, '{a,...}'::text[] once rewritten like this: the words either way.
  select array(select distinct m[1] from pg_constraint c,
                 regexp_matches(replace(replace(split_part(pg_get_constraintdef(c.oid), 'ANY', 2), '::text[]', ''), '::text', ''), '([a-z][a-z_]*)', 'g') m
                where c.conname = 'token_ledger_reason_check' and c.conrelid = 'public.token_ledger'::regclass) into v;
  if cardinality(v) < 10 then raise exception 'token_ledger_reason_check: could not read its reasons (%)', v; end if;
  v := array(select distinct x from unnest(v || array['show_rent', 'show_buy', 'show_sale']) x order by 1);
  alter table public.token_ledger drop constraint if exists token_ledger_reason_check;
  execute format('alter table public.token_ledger add constraint token_ledger_reason_check check (reason = any (%L::text[]))', v);
end $$;

-- The feed (home_feed, as v81 and later left it), two changes spliced in rather than the whole function rewritten:
--   · its grading results leave out a dealer's slab as it was bought (show_graded_at);
--   · every slab bought at the card show gets a post of its own (kind 'show', the Feed's Card show tab): who bought
--     what, at what grade, from whom, for how much. Only while the show is open, so admins trying it out before
--     then don't post.
do $$
declare
  d text;
  was text := 'where uc.grade >= 9 and uc.graded_at > v_since';
  anchor text := E'\n    union all\n    -- Achievements.';
  branch text := $branch$
    union all
    -- Slabs bought at the card show (v128), while it's open: who, what, at what grade, from whom, for how much.
    select 'showbuy:' || si.id, 'show', si.sold_at, si.sold_to,
           'bought ' || vc.name || ', graded ' || coalesce(si.npc_grade, uc.grade) || ', at the card show',
           'From ' || coalesce(sn.name, nullif(sp.display_name, ''), sp.username) || ' · ' || trim_scale(si.sold_price) || ' tokens',
           vc.image_url, '/card-show?t=' || si.table_id, coalesce(si.npc_grade, uc.grade) >= 10, false
      from show_items si
      join show_tables st on st.id = si.table_id
      left join show_npcs sn on sn.key = st.npc_key
      left join profiles sp on sp.id = st.user_id
      left join user_cards uc on uc.id = si.user_card_id
      join vending_cards vc on vc.id = coalesce(si.npc_card_id, uc.card_id)
     where si.status = 'sold' and si.sold_at > v_since and si.sold_at < v_until
       and coalesce(si.npc_grade, case when uc.graded_at is not null then uc.grade end) is not null
       and (select ss.is_open from show_settings ss where ss.id)
$branch$;
begin
  d := pg_get_functiondef('public.home_feed(timestamptz, integer)'::regprocedure);
  if position('show_graded_at' in d) = 0 then
    if position(was in d) = 0 then raise exception 'home_feed has changed: update the card show''s patch to it (v128)'; end if;
    d := replace(d, was, was || ' and uc.graded_at is distinct from uc.show_graded_at');
  end if;
  if position('showbuy:' in d) = 0 then
    if position(anchor in d) = 0 then raise exception 'home_feed has changed: update the card show''s patch to it (v128)'; end if;
    d := replace(d, anchor, rtrim(branch, E'\n') || anchor);
  end if;
  execute d;
end $$;
