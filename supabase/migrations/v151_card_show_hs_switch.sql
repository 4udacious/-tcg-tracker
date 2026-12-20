-- The card show (v128) comes with the Hoenn & Sinnoh update: members see it only while the update's switch
-- (v141's vending_settings.hs_live, Admin -> VVM -> Game) is on. Asked by Alex, 2026-12-20.
--
-- The card show's own Open switch (Admin -> VVM -> Card show) stays, to close just the show: members see it when
-- both are on. It starts on here, so turning the update on opens the show with it. Admins always see it, to test.
--
-- show_allowed() is what every card show function checks (v128); the app reads the same two switches
-- (app/(app)/card-show/access.ts). Needs v128 and v141 first. Safe to re-run.

update public.show_settings set is_open = true, updated_at = now() where id;

create or replace function public.show_allowed()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.is_member() and (public.is_admin()
    or (coalesce((select is_open from public.show_settings where id), false)
        and coalesce((select s.hs_live from public.vending_settings s where s.id), false)))
$$;
