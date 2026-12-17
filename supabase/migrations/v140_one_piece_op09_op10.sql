-- The One Piece Card Game in the VVM, continued: Emperors in the New World
-- (OP-09) and Royal Blood (OP-10), 310 cards with their parallels (159 and
-- 151), one wrapper each. As v123: cards from the official English card list,
-- art at /cards/<set>-<number>.webp, a reprint from another set keeping its
-- whole id ('op08-052_p2', the Treasure Rare Ace in OP-10), rarities C, U, R,
-- H (SR), S (SEC), L (Leader) and P (any Parallel: alternate art, Special card
-- and Treasure Rare). Packs open as the other One Piece main sets' do.
--
-- Not stocked: the packs are active so the sets show up in /admin/vvm, and
-- vending_set_info starts at 0 of 0 to keep them out of the machine until
-- someone sets a quantity there. Safe to re-run.

-- set|number|rarity|name, one card per line.
insert into public.vending_cards (set_code, number, name, rarity)
select parts[1], parts[2], parts[4], parts[3]::char(1)
  from (
    select string_to_array(btrim(line, E' \t\r'), '|') as parts
      from unnest(string_to_array($cards$
op09|001|L|Shanks
op09|001_p1|P|Shanks
op09|002|R|Uta
op09|002_p1|P|Uta
op09|003|C|Shachi & Penguin
op09|004|H|Shanks
op09|004_p1|P|Shanks
op09|004_p2|P|Shanks
op09|005|R|Silvers Rayleigh
op09|006|C|Howling Gab
op09|007|C|Heat
op09|008|U|Building Snake
op09|009|H|Benn.Beckman
op09|009_p1|P|Benn.Beckman
op09|010|C|Bonk Punch
op09|011|U|Hongo
op09|012|C|Monster
op09|013|R|Yasopp
op09|014|U|Limejuice
op09|015|R|Lucky.Roux
op09|016|C|Rockstar
op09|017|U|Wire
op09|018|U|Get Out of Here!
op09|019|C|Nobody Hurts a Friend of Mine!!!!
op09|020|R|Come On!! We'll Fight You!!
op09|021|C|Red Force
op09|022|L|Lim
op09|022_p1|P|Lim
op09|023|H|Adio
op09|023_p1|P|Adio
op09|024|C|Usopp
op09|025|U|Crocodile
op09|026|R|Sakazuki
op09|027|U|Sabo
op09|028|C|Sanji
op09|029|C|Tony Tony.Chopper
op09|030|U|Trafalgar Law
op09|031|R|Donquixote Doflamingo
op09|032|U|Donquixote Rosinante
op09|033|C|Nico Robin
op09|034|R|Perona
op09|034_p1|P|Perona
op09|035|U|Portgas.D.Ace
op09|036|C|Monkey.D.Luffy
op09|037|H|Lim
op09|037_p1|P|Lim
op09|038|C|Rob Lucci
op09|039|R|Gum-Gum Cuatro Jet Cross Shock Bazooka
op09|040|U|Thunder Lance Flip Caliber Phoenix Shot
op09|041|C|Soul Franky Swing Arm Boxing Solid
op09|042|L|Buggy
op09|042_p1|P|Buggy
op09|043|U|Alvida
op09|044|U|Izo
op09|045|U|Cabaji
op09|046|H|Crocodile
op09|046_p1|P|Crocodile
op09|047|C|Kouzuki Oden
op09|048|H|Dracule Mihawk
op09|048_p1|P|Dracule Mihawk
op09|049|C|Jozu
op09|050|R|Nami
op09|050_p1|P|Nami
op09|051|R|Buggy
op09|051_p1|P|Buggy
op09|051_p2|P|Buggy
op09|052|C|Marco
op09|053|U|Mohji
op09|054|C|Richie
op09|055|C|Mr.1(Daz.Bonez)
op09|056|R|Mr.3(Galdino)
op09|057|R|Cross Guild
op09|058|C|Special Muggy Ball
op09|059|U|Murder at the Steam Bath
op09|060|C|Emptee Bluffs Island
op09|061|L|Monkey.D.Luffy
op09|061_p1|P|Monkey.D.Luffy
op09|062|L|Nico Robin
op09|062_p1|P|Nico Robin
op09|063|C|Usopp
op09|064|U|Killer
op09|065|H|Sanji
op09|065_p1|P|Sanji
op09|066|U|Jean Bart
op09|067|C|Jinbe
op09|068|U|Tony Tony.Chopper
op09|069|R|Trafalgar Law
op09|069_p1|P|Trafalgar Law
op09|070|U|Nami
op09|071|C|Nico Robin
op09|072|H|Franky
op09|072_p1|P|Franky
op09|073|C|Brook
op09|074|C|Bepo
op09|075|U|Eustass"Captain"Kid
op09|076|R|Roronoa Zoro
op09|077|U|Gum-Gum Lightning
op09|078|R|Gum-Gum Giant
op09|079|C|Gum-Gum Jump Rope
op09|080|C|Thousand Sunny
op09|081|L|Marshall.D.Teach
op09|081_p1|P|Marshall.D.Teach
op09|082|C|Avalo Pizarro
op09|083|R|Van Augur
op09|084|U|Catarina Devon
op09|085|C|Gecko Moria
op09|086|R|Jesus Burgess
op09|087|C|Charlotte Pudding
op09|088|U|Shiryu
op09|089|U|Stronger
op09|090|R|Doc Q
op09|091|C|Vasco Shot
op09|092|C|Marshall.D.Teach
op09|093|H|Marshall.D.Teach
op09|093_p1|P|Marshall.D.Teach
op09|093_p2|P|Marshall.D.Teach
op09|094|C|Peachbeard
op09|095|R|Laffitte
op09|096|R|My Era...Begins!!
op09|097|C|Black Vortex
op09|098|U|Black Hole
op09|099|C|Fullalead
op09|100|U|Karasu
op09|101|R|Kuzan
op09|102|R|Professor Clover
op09|103|H|Koala
op09|103_p1|P|Koala
op09|104|R|Sabo
op09|105|C|Sanji
op09|106|C|Nico Olvia
op09|107|R|Nico Robin
op09|107_p1|P|Nico Robin
op09|108|U|Bartholomew Kuma
op09|109|U|Jaguar.D.Saul
op09|110|C|Pierre
op09|111|C|Brook
op09|112|C|Belo Betty
op09|113|C|Morley
op09|114|C|Lindbergh
op09|115|U|Ice Block Partisan
op09|116|C|Never Underestimate the Power of Miracles!!
op09|117|R|Dereshi!
op09|118|S|Gol.D.Roger
op09|118_p1|P|Gol.D.Roger
op09|118_p2|P|Gol.D.Roger
op09|119|S|Monkey.D.Luffy
op09|119_p1|P|Monkey.D.Luffy
op09|119_p2|P|Monkey.D.Luffy
op09|st18-004_p1|P|Zoro-Juurou
op09|op04-119_p2|P|Donquixote Rosinante
op09|op05-067_p4|P|Zoro-Juurou
op09|op05-093_p2|P|Rob Lucci
op09|op05-119_p6|P|Monkey.D.Luffy
op09|op07-015_p2|P|Monkey.D.Dragon
op09|op07-051_p3|P|Boa Hancock
op09|op08-106_p2|P|Nami
op09|004_p3|P|Shanks
op09|051_p3|P|Buggy
op09|093_p3|P|Marshall.D.Teach
op10|op08-052_p2|P|Portgas.D.Ace
op10|001|L|Smoker
op10|001_p1|P|Smoker
op10|002|L|Caesar Clown
op10|002_p1|P|Caesar Clown
op10|003|L|Sugar
op10|003_p1|P|Sugar
op10|004|R|Vergo
op10|005|H|Sanji
op10|005_p1|P|Sanji
op10|006|U|Caesar Clown
op10|007|U|Ceaser Soldier
op10|008|C|Scotch
op10|009|R|Smiley
op10|010|C|Chadros.Higelyges (Brownbeard)
op10|011|R|Tony Tony.Chopper
op10|012|C|Dragon Number Thirteen
op10|013|C|Nami
op10|014|C|Franky
op10|015|U|Mocha
op10|016|H|Monet
op10|016_p1|P|Monet
op10|017|C|Rock
op10|018|C|Ten-Layer Igloo
op10|019|R|Divine Departure
op10|019_p1|P|Divine Departure
op10|020|U|Gum-Gum UFO
op10|021|C|Punk Hazard
op10|022|L|Trafalgar Law
op10|022_p1|P|Trafalgar Law
op10|023|C|Issho
op10|024|C|Edward.Newgate
op10|025|R|Enel
op10|026|C|Kin'emon
op10|027|U|Kin'emon
op10|028|U|Kouzuki Momonosuke
op10|029|R|Dracule Mihawk
op10|030|H|Smoker
op10|030_p1|P|Smoker
op10|031|C|Sengoku
op10|032|H|Tashigi
op10|032_p1|P|Tashigi
op10|033|U|Nami
op10|034|C|Franky
op10|035|C|Brook
op10|036|C|Perona
op10|037|R|Lim
op10|037_p1|P|Lim
op10|038|C|Roronoa Zoro
op10|039|U|Gum-Gum Dragon Fire Pistol Twister Star
op10|040|C|The Weak Do Not Have the Right to Choose How They Die
op10|041|R|Radio Knife
op10|042|L|Usopp
op10|042_p1|P|Usopp
op10|043|C|Moocy
op10|044|U|Cub
op10|045|R|Cavendish
op10|045_p1|P|Cavendish
op10|046|H|Kyros
op10|046_p1|P|Kyros
op10|047|U|Koala
op10|048|C|Sai
op10|049|R|Sabo
op10|050|C|Hajrudin
op10|051|U|Hack
op10|052|C|Bartolomeo
op10|053|C|Bian
op10|054|C|Blue Gilly
op10|055|R|Marco
op10|056|U|Mansherry
op10|057|R|Leo
op10|058|H|Rebecca
op10|058_p1|P|Rebecca
op10|059|R|Fo...llow...Me...and...I...Will...Gui...de...You
op10|060|C|Barrier-Barrier Pistol
op10|061|U|Special Long-Range Attack!! Bagworm
op10|062|R|Violet
op10|063|R|Vinsmoke Sanji
op10|064|C|Clone Soldier
op10|065|R|Sugar
op10|066|U|Giolla
op10|067|R|Senor Pink
op10|067_p1|P|Senor Pink
op10|068|C|Diamante
op10|069|C|Fighting Fish
op10|070|C|Trebol
op10|071|H|Donquixote Doflamingo
op10|071_p1|P|Donquixote Doflamingo
op10|072|H|Donquixote Rosinante
op10|072_p1|P|Donquixote Rosinante
op10|073|C|Buffalo
op10|074|U|Pica
op10|075|U|Foxy
op10|076|U|Baby 5
op10|077|C|Bellamy
op10|078|R|I Do Not Forgive Those Who Laugh at My Family!!!
op10|079|U|God Thread
op10|080|C|Little Black Bears
op10|081|C|Usopp
op10|082|H|Kuzan
op10|082_p1|P|Kuzan
op10|083|U|Kouzuki Momonosuke
op10|084|C|Sanjuan.Wolf
op10|085|U|Jesus Burgess
op10|086|R|Shiryu
op10|087|U|Tony Tony.Chopper
op10|088|U|Nami
op10|089|C|Nico Robin
op10|090|R|Franky
op10|090_p1|P|Franky
op10|091|C|Brook
op10|092|C|Perona
op10|093|C|Saint Homing
op10|094|U|Ryuma
op10|095|R|Roronoa Zoro
op10|096|U|There’s No Longer Any Need for the Seven Warlords of the Sea!!!
op10|097|C|Gum-Gum Rhino Schneider
op10|098|R|Liberation
op10|099|L|Eustass"Captain"Kid
op10|099_p1|P|Eustass"Captain"Kid
op10|100|C|Inazuma
op10|101|C|Urouge
op10|102|C|Emporio.Ivankov
op10|103|R|Capone"Gang"Bege
op10|104|U|Caribou
op10|105|C|Cavendish
op10|106|U|Killer
op10|107|U|Jewelry Bonney
op10|108|C|Scratchmen Apoo
op10|109|R|Basil Hawkins
op10|110|C|Heat & Wire
op10|111|R|Monkey.D.Luffy
op10|111_p1|P|Monkey.D.Luffy
op10|112|H|Eustass"Captain"Kid
op10|112_p1|P|Eustass"Captain"Kid
op10|113|U|Roronoa Zoro
op10|114|U|X.Drake
op10|115|C|Let's Meet Again in the New World
op10|116|R|Damned Punk
op10|117|U|ROOM
op10|118|S|Monkey.D.Luffy
op10|118_p1|P|Monkey.D.Luffy
op10|119|S|Trafalgar Law
op10|119_p1|P|Trafalgar Law
op10|119_p2|P|Trafalgar Law
op10|eb01-056_p2|P|Charlotte Flampe
op10|op07-021_p2|P|Urouge
op10|st12-012_p1|P|Charlotte Pudding
op10|st14-003_p1|P|Sanji
op10|st15-002_p1|P|Edward.Newgate
op10|st18-001_p1|P|Uso-Hachi
$cards$, E'\n')) as line
     where btrim(line, E' \t\r') <> ''
  ) t
on conflict (set_code, number) do nothing;

insert into public.vending_packs (set_name, pack_name, image_url, sort_order, is_active, set_code)
values
  ('Emperors in the New World', 'OP-09', '/packs/one-piece-emperors-in-the-new-world.webp', 109, true, 'op09'),
  ('Royal Blood',               'OP-10', '/packs/one-piece-royal-blood.webp',               110, true, 'op10')
on conflict (set_name, pack_name) do update
  set image_url = excluded.image_url, sort_order = excluded.sort_order, is_active = excluded.is_active, set_code = excluded.set_code;

insert into public.vending_set_info (set_code, description, total_quantity, claimed_quantity, game)
values
('op09', 'The Four Emperors take the sea.

Emperors in the New World brings Shanks, Lim, Buggy, Luffy, Nico Robin and Marshall.D.Teach as Leaders, Shanks, Benn.Beckman, Mihawk and Teach among the Super Rares, and Gol.D.Roger and Luffy as the Secret Rares. 12 cards a pack: a Rare or better in every one, and a Leader, a Parallel art or a Special card in some.', 0, 0, 'op'),
('op10', 'Dressrosa''s crown is up for grabs.

Royal Blood brings Smoker, Caesar Clown, Sugar, Law, Usopp and Eustass"Captain"Kid as Leaders, Doflamingo, Rosinante, Rebecca and Kuzan among the Super Rares, and Luffy and Law as the Secret Rares. 12 cards a pack: a Rare or better in every one, and a Leader, a Parallel art or a Special card in some.', 0, 0, 'op')
on conflict (set_code) do update set game = excluded.game;
