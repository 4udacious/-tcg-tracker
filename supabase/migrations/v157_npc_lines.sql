-- What the battle game's NPCs say, edited in Admin -> NPCs (Alex, 2026-12-23):
-- one row per NPC an admin has changed, keyed as the game keys them
-- (public/rpg/npcs.json: 'crew:HERB', 'gym_0', 'hoenn_wallace',
-- 'pair:brock_misty'...), with their title (null: the game's own) and the
-- sets of lines that differ from the game's, by id ({"intro": [...]}).
--
-- The game reads every row as it opens in the app (lib/vending/gameBridge.ts,
-- npcLines) and puts each edit in place over its defaults (applyNpcEdits in
-- public/rpg/game.js), skipping anything that doesn't fit: a line 110
-- characters or longer, or a set of lines in another shape. A row deleted
-- (Reset in the admin page) puts that NPC back to the game's own words.
--
-- Members can read it (the game needs it); only admins can write.
-- Safe to re-run.

create table if not exists public.rpg_npc_lines (
  key text primary key check (key ~ '^[a-z_:A-Z0-9.&-]{1,60}$'),
  title text check (title is null or char_length(title) between 1 and 60),
  lines jsonb not null default '{}'::jsonb check (jsonb_typeof(lines) = 'object' and pg_column_size(lines) < 65536),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
alter table public.rpg_npc_lines enable row level security;

drop policy if exists rpg_npc_lines_read on public.rpg_npc_lines;
create policy rpg_npc_lines_read on public.rpg_npc_lines for select to authenticated using (true);
drop policy if exists rpg_npc_lines_write on public.rpg_npc_lines;
create policy rpg_npc_lines_write on public.rpg_npc_lines for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on table public.rpg_npc_lines from anon;
grant select, insert, update, delete on table public.rpg_npc_lines to authenticated;
