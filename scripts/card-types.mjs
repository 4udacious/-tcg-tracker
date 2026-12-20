// Prints a Pokemon set's card types from pokemontcg.io as the lines v133's data
// takes, for a new set's migration to fill vending_cards.kind and .types:
//
//   node scripts/card-types.mjs ex4            ->  ex4||GRWL...TTTEEE
//
// One line for the plain numbers 1, 2, 3 and up, and one per lettered run (H1,
// H2... as 'set|H|...'). A letter for each card: G Grass, R Fire, W Water,
// L Lightning, P Psychic, F Fighting, C Colorless, D Darkness, M Metal; T a
// Trainer, E an Energy. A card with two types is printed as '?' with a note,
// since one letter can't hold it: set that card's types by hand.
//
// pokemontcg.io answers 500 now and then, so it retries. Keep the request
// plain (no pageSize or select): those are the ones it refuses.

const SET = process.argv[2]
if (!SET) throw new Error('usage: node scripts/card-types.mjs <set id>')

const CODE = { Grass: 'G', Fire: 'R', Water: 'W', Lightning: 'L', Psychic: 'P', Fighting: 'F', Colorless: 'C', Darkness: 'D', Metal: 'M' }

async function cards() {
  for (let i = 0; i < 15; i++) {
    try {
      const r = await fetch(`https://api.pokemontcg.io/v2/cards?q=set.id:${SET}`)
      if (r.ok) {
        const { data } = await r.json()
        if (data?.length) return data
      }
    } catch { /* retry */ }
    await new Promise((res) => setTimeout(res, 2000 * Math.min(i + 1, 3)))
  }
  throw new Error(`pokemontcg.io gave nothing for ${SET}`)
}

const notes = []
const runs = new Map()   // prefix -> number -> letter
for (const c of await cards()) {
  const m = /^([A-Za-z]*)(\d+)$/.exec(c.number)
  if (!m) { notes.push(`${c.number} ${c.name}: not a plain number, set by hand`); continue }
  let letter
  if (c.supertype === 'Trainer') letter = 'T'
  else if (c.supertype === 'Energy') letter = 'E'
  else if ((c.types ?? []).length === 1 && CODE[c.types[0]]) letter = CODE[c.types[0]]
  else { letter = '?'; notes.push(`${c.number} ${c.name}: types ${JSON.stringify(c.types)}, set by hand`) }
  if (!runs.has(m[1])) runs.set(m[1], new Map())
  runs.get(m[1]).set(Number(m[2]), letter)
}
for (const [prefix, nums] of [...runs].sort(([a], [b]) => a.localeCompare(b))) {
  const max = Math.max(...nums.keys())
  let line = ''
  for (let n = 1; n <= max; n++) {
    if (!nums.has(n)) notes.push(`${prefix}${n}: missing from pokemontcg.io`)
    line += nums.get(n) ?? '?'
  }
  console.log(`${SET}|${prefix}|${line}`)
}
for (const n of notes) console.error(n)
