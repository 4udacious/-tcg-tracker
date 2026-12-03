-- EX Ruby & Sapphire packs bought before v130 keep the eleven cards they were sold as.
--
-- v130 moved the three EX sets to nine-card packs (5 commons, 2 uncommons, the reverse holo and the rare slot). 65
-- EX Ruby & Sapphire packs were still unopened then, bought as eleven-card packs, so they open eleven: 6 commons, 3
-- uncommons, the reverse holo and the rare slot, with an eleven-holo god pack.
--
-- user_packs.eleven_cards marks them. The mark stays with the pack when it's sold on the market or traded, since
-- those change the pack's owner, not the pack. Packs bought from now on, and every other pack, open as their set
-- says.
--
-- Needs v130. Safe to re-run.

alter table public.user_packs add column if not exists eleven_cards boolean not null default false;
comment on column public.user_packs.eleven_cards is
  'Bought before its set moved to smaller packs (v131): opens the usual eleven cards, whatever the set says now.';

-- Every EX Ruby & Sapphire pack still unopened when v130 went in (2026-12-03 06:09:15 UTC).
update public.user_packs up
   set eleven_cards = true
  from public.vending_packs p
 where p.id = up.pack_id and p.set_code = 'ex1'
   and up.opened_at is null and up.acquired_at < '2026-12-03 06:09:15+00' and not up.eleven_cards;

-- open_pack as v130 left it: a marked pack ignores its set's commons and uncommons, so it gets the usual eleven.
do $$
declare d text := pg_get_functiondef('public.open_pack(bigint)'::regprocedure);
  info_a text := $q$  select si.pack_size, si.game, si.pack_commons, si.pack_uncommons into v_size, v_game, v_commons, v_uncommons
    from public.vending_set_info si where si.set_code = v_code;
$q$;
begin
  if position('eleven_cards' in d) > 0 then return; end if;   -- already done
  if position(info_a in d) = 0 then
    raise exception 'open_pack has changed: update v131 by hand';
  end if;
  d := replace(d, info_a, info_a || $q$  -- A pack bought before its set moved to smaller packs keeps the eleven it was sold as (v131).
  if v_pack.eleven_cards then v_commons := null; v_uncommons := null; end if;
$q$);
  execute d;
end $$;
