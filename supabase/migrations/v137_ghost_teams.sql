-- Ghost teams: every member's battle game puts up a "ghost" of its team once a
-- day, for other members to battle. The game sends the first four of your
-- party (each one's species, level, IVs, nature, shininess and equipped
-- moves) the first time it saves on a new day; the server keeps one ghost per
-- member and refuses a second the same day, so the team others face stays the
-- same all day and changes the next.
--
-- Days are America/Los_Angeles days, like the game's daily challenge.
--
-- ghost_teams_today(limit) lists other members' ghosts, with their character, from today, then from
-- yesterday for anyone who hasn't played yet today: at most `limit` (8 by
-- default), in an order that's the same all day for you. A member with "show
-- me in the feed" off is still there to battle, as TRAINER.
--
-- A ghost greets you with its member's own intro (Settings -> Battle game: up to two lines of up to 70 characters,
-- ghost_intro_get / ghost_intro_set), or with one of the game's default intros when they haven't written one.
--
-- Needs v136 (profiles.avatar): a ghost looks like its member's picked character.
--
-- The team is rebuilt here from what the game sent, field by field, and
-- anything out of range is dropped: at most 4 Pokémon, levels 1-100, IVs
-- 0-31, at most 4 moves. Safe to re-run.

create table if not exists public.ghost_teams (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  team        jsonb not null check (jsonb_typeof(team) = 'array' and jsonb_array_length(team) between 1 and 4),
  day         date not null default ((now() at time zone 'America/Los_Angeles')::date),
  updated_at  timestamptz not null default now()
);
create index if not exists ghost_teams_day on public.ghost_teams (day desc);

-- What your ghost says when someone meets it: one or two lines, or none for the game's defaults.
create table if not exists public.ghost_intros (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  lines       text[] not null check (array_length(lines, 1) between 1 and 2),
  updated_at  timestamptz not null default now()
);
alter table public.ghost_intros enable row level security;
drop policy if exists ghost_intros_select on public.ghost_intros;
create policy ghost_intros_select on public.ghost_intros
  for select to authenticated using (user_id = auth.uid() or public.is_mod());
revoke all on public.ghost_intros from anon;
revoke insert, update, delete, truncate, references, trigger on public.ghost_intros from authenticated;

alter table public.ghost_teams enable row level security;
drop policy if exists ghost_teams_select on public.ghost_teams;
create policy ghost_teams_select on public.ghost_teams
  for select to authenticated using (user_id = auth.uid() or public.is_mod());
revoke all on public.ghost_teams from anon;
revoke insert, update, delete, truncate, references, trigger on public.ghost_teams from authenticated;

/** One Pokémon from the game, rebuilt from the fields we keep; null if it isn't one. */
create or replace function public.ghost_mon_clean(p jsonb)
returns jsonb language plpgsql immutable set search_path to 'public' as $fn$
declare
  v_id int; v_lv int; v_name text; v_nature text; v_ivs jsonb := '{}'::jsonb; v_moves jsonb := '[]'::jsonb; k text; iv int; mv jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  begin
    v_id := (p->>'id')::int; v_lv := (p->>'level')::int;
  exception when others then return null;
  end;
  v_name := p->>'name';
  if v_id is null or v_id not between 1 and 1100 or v_lv is null or v_lv not between 1 and 100
     or coalesce(v_name, '') !~ '^[A-Z0-9 .''♀♂:-]{1,24}$' then return null; end if;
  v_nature := case when coalesce(p->>'nature', '') ~ '^[A-Z][a-z]{2,9}$' then p->>'nature' else 'Hardy' end;
  foreach k in array array['hp', 'atk', 'def', 'spa', 'spd', 'spe'] loop
    begin iv := (p->'ivs'->>k)::int; exception when others then iv := null; end;
    v_ivs := v_ivs || jsonb_build_object(k, least(greatest(coalesce(iv, 0), 0), 31));
  end loop;
  if jsonb_typeof(p->'moves') = 'array' then
    for mv in select * from jsonb_array_elements(p->'moves') limit 4 loop
      if jsonb_typeof(mv) = 'string' and (mv #>> '{}') ~ '^[A-Z0-9 .''-]{1,30}$' then v_moves := v_moves || jsonb_build_array(mv); end if;
    end loop;
  end if;
  return jsonb_build_object('id', v_id, 'name', v_name, 'level', v_lv, 'shiny', coalesce((p->>'shiny')::boolean, false),
    'nature', v_nature, 'ivs', v_ivs, 'moves', v_moves);
exception when others then return null;
end $fn$;

/**
 * Your ghost for today. ok with reason 'ok' when it went up; 'already_today'
 * (not ok) when today's is already up, with that team, which stays.
 */
create or replace function public.ghost_team_submit(p_team jsonb)
returns table (ok boolean, reason text, day date, team jsonb)
language plpgsql security definer set search_path to 'public' as $fn$
declare
  me    uuid := auth.uid();
  today date := (now() at time zone 'America/Los_Angeles')::date;
  clean jsonb := '[]'::jsonb;
  cur   public.ghost_teams;
  m     jsonb; c jsonb;
begin
  if me is null or not public.is_member() then
    return query select false, 'not_allowed', null::date, null::jsonb; return;
  end if;
  select * into cur from public.ghost_teams g where g.user_id = me for update;
  if found and cur.day >= today then
    return query select false, 'already_today', cur.day, cur.team; return;
  end if;
  if p_team is null or jsonb_typeof(p_team) <> 'array' then
    return query select false, 'bad_request', null::date, null::jsonb; return;
  end if;
  for m in select * from jsonb_array_elements(p_team) limit 4 loop
    c := public.ghost_mon_clean(m);
    if c is not null then clean := clean || jsonb_build_array(c); end if;
  end loop;
  if jsonb_array_length(clean) = 0 then
    return query select false, 'bad_request', null::date, null::jsonb; return;
  end if;
  insert into public.ghost_teams as g (user_id, team, day, updated_at) values (me, clean, today, now())
  on conflict (user_id) do update set team = excluded.team, day = excluded.day, updated_at = now();
  return query select true, 'ok', today, clean;
end $fn$;
revoke all on function public.ghost_team_submit(jsonb) from public, anon;
grant execute on function public.ghost_team_submit(jsonb) to authenticated;

/** Your ghost's intro: its lines, or an empty array for the game's defaults. */
create or replace function public.ghost_intro_get()
returns text[]
language sql stable security definer set search_path to 'public' as $fn$
  select coalesce((select i.lines from public.ghost_intros i where i.user_id = auth.uid()), '{}'::text[])
$fn$;
revoke all on function public.ghost_intro_get() from public, anon;
grant execute on function public.ghost_intro_get() to authenticated;

/**
 * Sets your ghost's intro: up to two lines, each trimmed, its control characters and runs of spaces tidied, and at
 * most 70 characters. Blank lines are dropped; none left (or null) goes back to the game's defaults. Returns what's
 * saved.
 */
create or replace function public.ghost_intro_set(p_lines text[])
returns text[]
language plpgsql security definer set search_path to 'public' as $fn$
declare me uuid := auth.uid(); clean text[] := '{}'; l text;
begin
  if me is null or not public.is_member() then raise exception 'members_only' using errcode = 'P0001'; end if;
  foreach l in array coalesce(p_lines, '{}'::text[]) loop
    l := btrim(regexp_replace(regexp_replace(coalesce(l, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g'));
    if l <> '' then clean := clean || left(l, 70); end if;
    exit when array_length(clean, 1) = 2;
  end loop;
  if coalesce(array_length(clean, 1), 0) = 0 then
    delete from public.ghost_intros where user_id = me;
  else
    insert into public.ghost_intros (user_id, lines, updated_at) values (me, clean, now())
    on conflict (user_id) do update set lines = excluded.lines, updated_at = now();
  end if;
  return clean;
end $fn$;
revoke all on function public.ghost_intro_set(text[]) from public, anon;
grant execute on function public.ghost_intro_set(text[]) to authenticated;

/**
 * Other members' ghosts to battle: today's first, then yesterday's. `ghost` is a key for the day, not the member's id.
 * `intro` is what they wrote for their ghost to say (null: the game's defaults). `look` is the character and colourway the member picked ({c, p}, v136's profiles.avatar), so the ghost looks like
 * them; null if they haven't picked one.
 */
drop function if exists public.ghost_teams_today(integer);
create or replace function public.ghost_teams_today(p_limit integer default 8)
returns table (ghost text, name text, day date, team jsonb, look jsonb, intro text[])
language sql stable security definer set search_path to 'public' as $fn$
  with d as (select (now() at time zone 'America/Los_Angeles')::date as today)
  select md5(g.user_id::text || ':' || g.day::text),
         case when p.show_in_feed then upper(left(coalesce(nullif(p.display_name, ''), p.username, 'TRAINER'), 12)) else 'TRAINER' end,
         g.day, g.team,
         case when p.avatar ? 'c' and p.avatar ? 'p' then jsonb_build_object('c', p.avatar->'c', 'p', p.avatar->'p') end,
         i.lines
    from public.ghost_teams g
    join public.profiles p on p.id = g.user_id
    left join public.ghost_intros i on i.user_id = g.user_id
    cross join d
   where public.is_member() and auth.uid() is not null and g.user_id <> auth.uid()
     and g.day >= d.today - 1
   order by g.day desc, md5(g.user_id::text || ':' || auth.uid()::text || ':' || d.today::text)
   limit least(greatest(coalesce(p_limit, 8), 1), 20)
$fn$;
revoke all on function public.ghost_teams_today(integer) from public, anon;
grant execute on function public.ghost_teams_today(integer) to authenticated;
