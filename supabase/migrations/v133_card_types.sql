-- Card types, for the binder's filters: what kind of card each Pokemon card is (a Pokemon, a Trainer or an Energy)
-- and, for a Pokemon, its type (Grass, Fire, Water, Lightning, Psychic, Fighting, Colorless, Darkness, Metal).
--
--   · vending_cards.kind: 'pokemon', 'trainer' or 'energy'. Null for One Piece cards, which have neither.
--   · vending_cards.types: a Pokemon's types ({Fire}); an array, since later sets print dual types. Null for a
--     Trainer or an Energy.
--
-- From pokemontcg.io (supertype and types), for all 19 Pokemon sets in the machine: 2,036 cards, checked against
-- vending_cards set by set (the same count, and the same names in number order). A reverse holo takes its card's.
--
-- The data: one line a set, set|prefix|a letter for each card from number 1 up (prefix H: Aquapolis's and Skyridge's
-- H1-H32 holos). The letters: G Grass, R Fire, W Water, L Lightning, P Psychic, F Fighting, C Colorless,
-- D Darkness, M Metal; T a Trainer, E an Energy. scripts/card-types.mjs prints these lines for a new set.
--
-- Safe to re-run.

alter table public.vending_cards add column if not exists kind text check (kind in ('pokemon', 'trainer', 'energy'));
alter table public.vending_cards add column if not exists types text[];
comment on column public.vending_cards.kind is
  'A Pokemon card''s kind (v133): pokemon, trainer or energy. Null for One Piece.';
comment on column public.vending_cards.types is
  'A Pokemon''s types (v133), as pokemontcg.io names them: {Fire}. Null for a Trainer, an Energy or One Piece.';

with data as (
  select parts[1] as set_code, parts[2] as prefix, parts[3] as letters
    from (select string_to_array(btrim(line, E' \t\r'), '|') as parts
            from unnest(string_to_array($types$
base1||PWCRCWFFLPGRWLGLGCFLLCRRWCCRPGPPGFWRGWCCWWPGGRFCPPGFLGGFCLWRCFWWWGLRGTTTTTTTTTTTTTTTTTTTTTTTTTTEEEEEEE
base2||CLRLCPGCGGCWGGGCCLRLCPGCGGCWGGGCGCGCGCFGGCFRFWCGGFCGWCFCGGGLFCGT
base3||FWCCPPFPFWLRGLLFWCCPPFPFWLRGLLGWPGWFFWRWFWPWGGFGWFWWWWPWGTTTTT
base4||PWCRCCWFLPGGRCWLGGCLGCFLLCPCGCGGRGRWCCGCCRPGPPGCFWRFGGGCWCFWWCWGPGGGRFFCPGPWCFLCGGGFGCLWCFFCWWWGGLRGTTTTTTTTTTTTTTTTTTTTTTTEEEEEEE
base5||PGWRCFGWPFLPGGTTEPGWRCFGWPFLPGGRCLRGWLPFGCFRWWWCPRCFCPCGGGFLFCGRWCPWLGTTTTTTTTTEEEL
base6||PWRWCCLPWRPWFLFGRGLGGLGFPPFLPRGGCCFRRCWWCCWFRPGFPGFWCGGGWWFRCFWCCWPGGRCCPCGPFGFLFGGFCLRWCFFWPCWWLRGEETTTTTTTTT
gym1||RFCCGLCLWWFRGPTTTTTFFFFGCGLLWWWWCGRCRFGFCCGGGGGGGLCCWWWWWPPPRRRCRFFFFFFFRGGGGGGLLCCLWWWWWWPPPPPGTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTEEEEEE
gym2||RRRGWFGCGCLWWPLPTTTTRFGGGGCLPWRCRFFFRGGCGFCGGGGGCGCLCWPPPPPRCRFRFRFFCGGFWCGGGGGCGGGLCLWWWWWWPPPPPCWTTTTTTTTTTTTTTTTTTTTTTTTTTTEEEEEE
neo1||LWGWWGGWCGGLMPMCRRECFLRDDCGGGCWWLLCGCLGRCCFWWRRWGGCPGGLRRPFCGWGWLWPGFLCGPCGCFGWWWWTTTTTTTTTTTTTTTTTTTTTEEEEEEEE
neo2||PMFDRWMWFMCDDPCPGGGPMFDRWMWFMCDDPCPGWCDCGGFWFGPPPPPPGCGWFLPFGWCGCFPPPGWTTTT
neo3||LCPGCRRDGMPCLWFGRCWPLLMDPFWLGFWLRWGFWCPPCLCFWDGWWWFGRPCWFPGTTTTTWW
neo4||LGFPWPRCMRFRWCCEGRWPCCLGFWPPPPCWPLGPWFRCGFDCWRWLFRPWGCGCPPPPRWCPPCFRFFGGFWLFGCWWWRGWWPPPPGRTTTTTTTTTTTTTTGRFPCLMD
si1||PCFCGCGCGWWWGPWCGF
ecard1||PLGWGRCWCFCWPFWFRGPPRLCWLRMRDGGGPLGWWGRRCWCFCWWPFWFRGGPPRLCWLRMRRDGGGGGCRWCLLGFPFGWPFRGCWFRWPGGGRRGGCWFRRFCGPFWGDGWFFWLWCGCLWRWCWCWWCWWRTTTTTTTTTTTTTTTTTTTTTEEEEEEEE
ecard2||LRGWGCFLLRPGPRDPGPWWLMGFRWGCFWRMWPMFWWCDDGGLGCLCGWRMWFGFGWWGPGFLGWCGCWLFCPCGPWGRFFGWWRDCFCLFLCPGGFGFGRCWWGCWCDGGWCLRWTTTTTTTTTTTTTTTTTTTTTTTTEEEEEECCC
ecard2|H|LRGWGCLRPGDPGWLMGFRWMPMFWWCDDGGL
ecard3||FPRWGGWRMPWDLFGFRFLMRGWWWFLLFPMDWCPLFFPCWCFWPPCCWFCFCCCGPPFGCRPGCRCCPGWGGFWLWCDPGGGLGGWWCCFFFWWGMRRCCCWWGGWFCCGGLGGGGGTTTTTTTTTTTTTTTTTTTTTTTEEECCCCCC
ecard3|H|PRWGGWRMPWDLFGFRFLMRGWWFLLFPMDWP
ex1||MGRRCGPFLDGCWWRGFFWGWWWGMGRRCLGGFPPMMCLWWDGCCCCWMMWLLGWFFFWWRFDDDPPPGCCCRRGGWGCTTTTTTTTTTTTTEEECLFWRPGDEEEEEE
ex2||FGGPRLWPMDGGFCRPWCWLFGMDWPFFGWCFGCLLCGWPMGGCWWDGGWRCGPPMGGRCPPCGRWWWPWFLWPFGGGCCCFWWCTTTTTTTECMPWLRW
ex3||DCWCFPLLGCGRWCCPLGCCMCCRRCLMFFGWWDLWFGWWCCPWCCCWCCWWWWFFGWDWLLLLWGGGRRGRPPCCRFFGGTTTTTTTLCFWCCRGCRRR
$types$, E'\n')) as line
           where btrim(line, E' \t\r') <> '') t
),
cards as (
  select d.set_code, d.prefix || i as number, substr(d.letters, i, 1) as code
    from data d cross join lateral generate_series(1, length(d.letters)) as i
)
update public.vending_cards c
   set kind  = case x.code when 'T' then 'trainer' when 'E' then 'energy' else 'pokemon' end,
       types = case x.code when 'G' then '{Grass}'::text[] when 'R' then '{Fire}' when 'W' then '{Water}'
                           when 'L' then '{Lightning}' when 'P' then '{Psychic}' when 'F' then '{Fighting}'
                           when 'C' then '{Colorless}' when 'D' then '{Darkness}' when 'M' then '{Metal}' end
  from cards x
 where c.set_code = x.set_code and c.number = x.number;

-- A reverse holo ('3_rh') is its card's kind and type.
update public.vending_cards r
   set kind = b.kind, types = b.types
  from public.vending_cards b
 where r.rarity = 'V' and b.set_code = r.set_code and b.number = left(r.number, -3)
   and (r.kind is distinct from b.kind or r.types is distinct from b.types);

-- Every Pokemon card has a kind now, and every Pokemon a type: a set missing here means a number moved.
do $$
declare missing text;
begin
  select string_agg(c.set_code || '-' || c.number, ', ' order by c.set_code, c.number) into missing
    from public.vending_cards c join public.vending_set_info si on si.set_code = c.set_code
   where si.game = 'pkm' and (c.kind is null or (c.kind = 'pokemon' and c.types is null));
  if missing is not null then
    raise exception 'v133: no card type for %', missing;
  end if;
end $$;
