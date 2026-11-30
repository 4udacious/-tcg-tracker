-- v129: avatars. A member builds a character from drawn parts (lib/avatar/parts.ts, public/avatar/parts/), and it
-- replaces their picture everywhere. Until they build one, their trainer sprite or Discord photo shows as before.
--
--   · profiles.avatar: the character, as the studio saves it: a part id per slot and a palette index per colour
--     (null: none built). profiles.avatar_at: when it was last saved, so pictures can be cached by version.
--     Only avatar_save writes them: profiles_guard (v51) already stops members changing anything on their own row
--     but their display name and trainer icon.
--   · avatar_items: the parts that aren't free. 'earn' parts come from something done in the battle game or at the
--     graders (avatar_earned); 'shop' parts are bought with tokens at the item's price (an admin can change prices,
--     or take an item off sale, with set_avatar_item; anyone who owns it keeps it).
--   · user_avatar_items: what each member has unlocked, for good: bought, or earned and noted the first time the
--     studio looked (avatar_state), so an earned part stays theirs even if what earned it later goes.
--   · avatar_state, avatar_buy, avatar_save: the studio's three calls.
--   · token_ledger: one more reason, 'avatar_item', added to whatever the constraint lists now.
--
-- Safe to re-run.

-- ═══════════════════════════════════════════════ 1. the character on the profile
alter table public.profiles add column if not exists avatar jsonb;
alter table public.profiles add column if not exists avatar_at timestamptz;

-- ═══════════════════════════════════════════════ 2. the parts that aren't free
create table if not exists public.avatar_items (
  key        text primary key,                       -- 'slot:id', as lib/avatar/parts.ts's LOCKED lists them
  kind       text not null check (kind in ('earn', 'shop')),
  name       text not null,
  price      numeric(12,2) check (price is null or price > 0),   -- shop parts only
  how        text,                                    -- earned parts: what earns it
  is_active  boolean not null default true,           -- shop parts: on sale
  sort_order integer not null default 0
);

-- Names, kinds and how they're earned follow the catalogue; prices are only set the first time, so an admin's
-- later change stays.
insert into public.avatar_items (key, kind, name, price, how, sort_order) values
  ('pin:gym',            'earn', 'Gym badge pin',        null, 'Win a gym in the battle game',            10),
  ('pin:elite',          'earn', 'Elite Four pin',       null, 'Beat all four of the Johto Elite Four',   11),
  ('pin:defender',       'earn', 'Machine defender pin', null, 'Beat Herb and Paul at the machine',       12),
  ('back:cape',          'earn', 'Champion''s cape',     null, 'Beat the Champion (Lance)',               13),
  ('acc:summit',         'earn', 'Summit scarf',         null, 'Beat the trainer at the summit (Red)',    14),
  ('hat:crown',          'earn', 'Gem Mint crown',       null, 'Get a 10 on a card at the graders',       15),
  ('hat:party',          'shop', 'Party hat',            3,    null, 20),
  ('hat:tophat',         'shop', 'Top hat',              6,    null, 21),
  ('glasses:stars',      'shop', 'Star shades',          4,    null, 22),
  ('glasses:hearts',     'shop', 'Heart shades',         4,    null, 23),
  ('top:track',          'shop', 'Track jacket',         5,    null, 24),
  ('shoes:boots',        'shop', 'Boots',                5,    null, 25),
  ('acc:headphones',     'shop', 'Headphones',           6,    null, 26),
  ('acc:chain',          'shop', 'Gold chain',           10,   null, 27),
  ('bg:stars',           'shop', 'Starry night',         3,    null, 28),
  ('bg:sunset',          'shop', 'Sunset',               3,    null, 29),
  ('bg:holo',            'shop', 'Holo',                 8,    null, 30),
  ('hairSpecial:gold',   'shop', 'Gold hair',            10,   null, 31),
  ('hairSpecial:holo',   'shop', 'Holo hair',            12,   null, 32)
on conflict (key) do update set kind = excluded.kind, name = excluded.name, how = excluded.how, sort_order = excluded.sort_order;

alter table public.avatar_items enable row level security;
drop policy if exists avatar_items_select on public.avatar_items;
create policy avatar_items_select on public.avatar_items for select to authenticated using (public.is_member());
revoke insert, update, delete, truncate, references, trigger on public.avatar_items from authenticated;
revoke all on public.avatar_items from anon;

create table if not exists public.user_avatar_items (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item_key   text not null references public.avatar_items(key) on update cascade on delete cascade,
  source     text not null check (source in ('earn', 'shop', 'gift')),
  price      numeric(12,2),
  created_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

alter table public.user_avatar_items enable row level security;
drop policy if exists user_avatar_items_select_own on public.user_avatar_items;
create policy user_avatar_items_select_own on public.user_avatar_items for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete, truncate, references, trigger on public.user_avatar_items from authenticated;
revoke all on public.user_avatar_items from anon;

-- ═══════════════════════════════════════════════ 3. tokens
-- One more reason a ledger row can have, added to whatever the constraint lists now (the card show, v128, adds
-- its own the same way, so the two can go in either order).
do $$
declare v text[];
begin
  -- The list reads ARRAY['a'::text, ...] as first written, '{a,...}'::text[] once rewritten like this: the words either way.
  select array(select distinct m[1] from pg_constraint c,
                 regexp_matches(replace(replace(split_part(pg_get_constraintdef(c.oid), 'ANY', 2), '::text[]', ''), '::text', ''), '([a-z][a-z_]*)', 'g') m
                where c.conname = 'token_ledger_reason_check' and c.conrelid = 'public.token_ledger'::regclass) into v;
  if cardinality(v) < 10 then raise exception 'token_ledger_reason_check: could not read its reasons (%)', v; end if;
  v := array(select distinct x from unnest(v || array['avatar_item']) x order by 1);
  alter table public.token_ledger drop constraint if exists token_ledger_reason_check;
  execute format('alter table public.token_ledger add constraint token_ledger_reason_check check (reason = any (%L::text[]))', v);
end $$;

-- ═══════════════════════════════════════════════ 4. what's been earned
/**
 * The earned parts a member qualifies for now, from their battle wins (battle_milestones, v77: each key once per
 * account, ever) and their cards:
 *   pin:gym       any Gym Leader (gym:0 … gym:15)
 *   pin:elite     all four of the Johto Elite Four
 *   back:cape     the Champion, Lance (elite:LANCE)
 *   acc:summit    Red (kanto:RED)
 *   pin:defender  Herb and Paul, at least once each
 *   hat:crown     a card of theirs the graders gave a 10. A dealer's slab bought at the card show (v128) arrives
 *                 graded and doesn't count: its graded_at is its show_graded_at. The column only exists once v128
 *                 is in, so it's looked for.
 */
create or replace function public.avatar_earned(p_user uuid)
returns text[] language plpgsql stable security definer set search_path to 'public' as $$
declare v text[]; v_ten boolean;
begin
  select array_remove(array[
    case when exists (select 1 from battle_milestones m where m.user_id = p_user and m.key like 'gym:%') then 'pin:gym' end,
    case when (select count(distinct m.key) from battle_milestones m where m.user_id = p_user
                and m.key in ('elite:WILL', 'elite:KOGA', 'elite:BRUNO', 'elite:KAREN')) = 4 then 'pin:elite' end,
    case when exists (select 1 from battle_milestones m where m.user_id = p_user and m.key = 'elite:LANCE') then 'back:cape' end,
    case when exists (select 1 from battle_milestones m where m.user_id = p_user and m.key = 'kanto:RED') then 'acc:summit' end,
    case when exists (select 1 from battle_milestones m where m.user_id = p_user and m.key like 'herb:%')
          and exists (select 1 from battle_milestones m where m.user_id = p_user and m.key like 'paul:%') then 'pin:defender' end
  ], null) into v;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'user_cards' and column_name = 'show_graded_at') then
    execute 'select exists (select 1 from public.user_cards c where c.user_id = $1 and c.grade = 10
               and c.grading_started_at is not null and c.graded_at is distinct from c.show_graded_at)' into v_ten using p_user;
  else
    select exists (select 1 from user_cards c where c.user_id = p_user and c.grade = 10 and c.grading_started_at is not null) into v_ten;
  end if;
  if v_ten then v := v || 'hat:crown'::text; end if;
  return v;
end $$;

/** Notes any part a member has newly earned, for good. */
create or replace function public.avatar_sync_earned(p_user uuid)
returns void language sql security definer set search_path to 'public' as $$
  insert into user_avatar_items (user_id, item_key, source)
  select p_user, k, 'earn' from unnest(public.avatar_earned(p_user)) k
   where exists (select 1 from avatar_items i where i.key = k and i.kind = 'earn')
  on conflict (user_id, item_key) do nothing;
$$;

-- ═══════════════════════════════════════════════ 5. the studio
/**
 * Everything the studio needs: every part that isn't free, whether you have it, your balance and your saved
 * character. Notes anything newly earned first.
 */
create or replace function public.avatar_state()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.is_member() then return null; end if;
  perform public.avatar_sync_earned(me);
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                 'key', i.key, 'kind', i.kind, 'name', i.name, 'price', i.price, 'how', i.how,
                 'on_sale', i.is_active, 'owned', u.item_key is not null) order by i.sort_order, i.key)
               from avatar_items i left join user_avatar_items u on u.item_key = i.key and u.user_id = me), '[]'::jsonb),
    'balance', public.token_balance(me),
    'avatar', (select p.avatar from profiles p where p.id = me),
    'avatar_at', (select p.avatar_at from profiles p where p.id = me));
end $$;

/** Buy a shop part with tokens, at its price. */
create or replace function public.avatar_buy(p_key text)
returns table(ok boolean, reason text, balance numeric)
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); i public.avatar_items;
begin
  if me is null or not public.is_member() then return query select false, 'not_allowed', 0::numeric; return; end if;
  perform pg_advisory_xact_lock(hashtext('avatar:' || me::text));
  select * into i from avatar_items where key = p_key;
  if i.key is null or i.kind <> 'shop' then return query select false, 'not_for_sale', public.token_balance(me); return; end if;
  if exists (select 1 from user_avatar_items u where u.user_id = me and u.item_key = i.key) then
    return query select false, 'owned', public.token_balance(me); return;
  end if;
  if not i.is_active or i.price is null then return query select false, 'not_for_sale', public.token_balance(me); return; end if;
  if public.token_balance(me) < i.price then return query select false, 'insufficient_tokens', public.token_balance(me); return; end if;
  perform public.spend_tokens(me, i.price, 'avatar_item', 'Avatar: ' || i.name);
  insert into user_avatar_items (user_id, item_key, source, price) values (me, i.key, 'shop', i.price);
  return query select true, 'ok', public.token_balance(me);
end $$;

/**
 * Save your character (null: go back to your old picture). It's checked here, not trusted: only the studio's keys,
 * part ids (and the pose) as short words, colours as small whole numbers, and nothing locked that you haven't
 * unlocked (a pose can be sold or earned too, as `pose:<id>` in avatar_items). Which
 * part ids exist is the app's business (lib/avatar/parts.ts): anything it doesn't know is drawn as the default.
 */
create or replace function public.avatar_save(p_avatar jsonb)
returns table(ok boolean, reason text, saved_at timestamptz)
language plpgsql security definer set search_path to 'public' as $$
declare
  me uuid := auth.uid();
  v_parts constant text[] := array['face', 'eyes', 'brows', 'mouth', 'cheeks', 'hair', 'facial', 'hat', 'glasses', 'top', 'bottom',
                                   'shoes', 'acc', 'pin', 'back', 'bg', 'hairSpecial', 'pose'];
  -- Colours (palette indexes), and the showcase slot the 'show a slab' pose holds: small whole numbers.
  v_colors constant text[] := array['skin', 'eyeColor', 'hairColor', 'hatColor', 'topColor', 'top2Color', 'bottomColor', 'shoeColor',
                                    'accColor', 'bgColor', 'slab'];
  e record; v_now timestamptz := now();
begin
  if me is null or not public.is_member() then return query select false, 'not_allowed', null::timestamptz; return; end if;
  if p_avatar is not null then
    if jsonb_typeof(p_avatar) <> 'object' or octet_length(p_avatar::text) > 2000 then
      return query select false, 'bad_avatar', null::timestamptz; return;
    end if;
    for e in select key, value from jsonb_each(p_avatar) loop
      if e.key = 'v' then
        if e.value <> '1'::jsonb then return query select false, 'bad_avatar', null::timestamptz; return; end if;
      elsif e.key = any (v_parts) then
        if jsonb_typeof(e.value) <> 'string' or (e.value #>> '{}') !~ '^[a-z0-9_]{1,24}$' then
          return query select false, 'bad_avatar', null::timestamptz; return;
        end if;
      elsif e.key = any (v_colors) then
        if jsonb_typeof(e.value) <> 'number' or (e.value #>> '{}') !~ '^[0-9]{1,2}$' then
          return query select false, 'bad_avatar', null::timestamptz; return;
        end if;
      else
        return query select false, 'bad_avatar', null::timestamptz; return;
      end if;
    end loop;
    perform public.avatar_sync_earned(me);
    if exists (select 1 from jsonb_each_text(p_avatar) x
                join avatar_items i on i.key = x.key || ':' || x.value
               where x.key = any (v_parts)
                 and not exists (select 1 from user_avatar_items u where u.user_id = me and u.item_key = i.key)) then
      return query select false, 'locked', null::timestamptz; return;
    end if;
  end if;
  update profiles set avatar = p_avatar, avatar_at = v_now where id = me;
  return query select true, 'ok', v_now;
end $$;

/** Admins: a shop part's price, and whether it's on sale. */
create or replace function public.set_avatar_item(p_key text, p_price numeric, p_on_sale boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_price is null or p_price <= 0 or p_price > 1000 then raise exception 'A price is more than 0, up to 1000'; end if;
  update avatar_items set price = round(p_price, 2), is_active = coalesce(p_on_sale, true) where key = p_key and kind = 'shop';
  return found;
end $$;

revoke all on function public.avatar_earned(uuid), public.avatar_sync_earned(uuid) from public, anon, authenticated;
revoke all on function public.avatar_state(), public.avatar_buy(text), public.avatar_save(jsonb),
  public.set_avatar_item(text, numeric, boolean) from public, anon;
grant execute on function public.avatar_state(), public.avatar_buy(text), public.avatar_save(jsonb),
  public.set_avatar_item(text, numeric, boolean) to authenticated;
