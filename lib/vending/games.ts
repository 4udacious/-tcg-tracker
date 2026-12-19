/*
 * The card games the machine sells: Pokémon, and the One Piece Card Game (v96).
 * A set's game follows from its code (One Piece sets are op01, op02, ..., and
 * the Extra Boosters eb01, eb02, ...), so
 * nothing else needs to carry it. A plain module, not a client one, so server
 * pages and client components can both call it.
 *
 * Rarity letters (vending_cards.rarity) are shared: C, U and R mean the same in
 * both games, H is Pokémon's holo rare and One Piece's Super Rare (SR), S the
 * secret rare (SEC). One Piece adds L (a Leader) and P (a Parallel: an
 * alternate art, or an SP card).
 *
 * My Little Pony (v147, Kayou's trading card game, sets mlp01...) has its own
 * ladder, on letters of its own where the others' don't fit: C and U as they
 * are, B a Sapphire Rare (SPR), E an Emerald Rare (ER, a scene card), R a
 * Silver Rare (SR), G a Gold Rare (GR), K a Colorful Rare (CR), H a Ruby Rare
 * (RR), P a Shining card (the ※ foil of an ER, GR, SPR or CR, numbered X...)
 * and S the Shining Ruby Rare (※RR), its rarest.
 */

export type Game = 'pkm' | 'op' | 'mlp'

export const GAMES: { id: Game; label: string }[] = [
  { id: 'pkm', label: 'Pokémon' },
  { id: 'op', label: 'One Piece' },
  { id: 'mlp', label: 'My Little Pony' },
]

/**
 * A set's game, from its code; a card's from its set code or image path (/cards/op01-001.webp, /cards/eb01-001.webp,
 * /cards/mlp01-C01.webp).
 */
export function gameOf(setCodeOrImage: string | null | undefined): Game {
  const s = setCodeOrImage ?? ''
  if (/^(op|eb)\d/i.test(s) || /\/cards\/(op|eb)\d/i.test(s)) return 'op'
  if (/^mlp\d/i.test(s) || /\/cards\/mlp\d/i.test(s)) return 'mlp'
  return 'pkm'
}

const NAMES: Record<Game, Record<string, string>> = {
  pkm: { C: 'Common', U: 'Uncommon', R: 'Rare', H: 'Holo Rare', S: 'Secret Rare', V: 'Reverse Holo' },
  op: { C: 'Common', U: 'Uncommon', R: 'Rare', H: 'Super Rare', S: 'Secret Rare', L: 'Leader', P: 'Parallel' },
  mlp: {
    C: 'Common', U: 'Uncommon', B: 'Sapphire Rare', E: 'Emerald Rare', R: 'Silver Rare', G: 'Gold Rare', K: 'Colorful Rare',
    H: 'Ruby Rare', P: 'Shining Rare', S: 'Shining Ruby Rare',
  },
}

/**
 * Topps Chrome (v143): Topps's chrome cards of the anime, not the card game. Every card is R, for a rare's shop
 * price, but they have no rarities, so R reads "Chrome". Sets tc1, tc2; cards /cards/tc1-6.webp.
 */
export const isTopps = (setCodeOrImage: string | null | undefined) =>
  /^tc\d/i.test(setCodeOrImage ?? '') || /\/cards\/tc\d/i.test(setCodeOrImage ?? '')

/** A rarity's name in its game ("Holo Rare" for Pokémon's H, "Super Rare" for One Piece's, "Chrome" for Topps's R). */
export function rarityName(rarity: string, setCodeOrImage?: string | null): string {
  if (rarity === 'R' && isTopps(setCodeOrImage)) return 'Chrome'
  return NAMES[gameOf(setCodeOrImage)][rarity] ?? rarity
}

/**
 * The pulls worth a fanfare: a holo or Super Rare, a secret rare, or a One Piece parallel. Not a reverse holo (V,
 * v125): one comes in every pack of the sets that have them.
 */
export const isHit = (rarity: string) => rarity === 'H' || rarity === 'S' || rarity === 'P'

/** A Pokémon reverse holo (v125): its own card, '<number>_rh', the card's art with a foil around the picture. */
export const isReverse = (rarity: string) => rarity === 'V'

/**
 * Card numbers in binder order: 1, 2 ... 10, then a card's parallels after it
 * (001, 001_p1, 002). Numbers aren't always plain digits (One Piece's
 * parallels, and SP reprints from other sets, which go last). My Little Pony's
 * are printed codes (C01, SPR12, XER01-day): they run up its rarities, each in
 * number order, and its Shining cards (X...) after them in the same order.
 */
const MLP_ORDER = ['C', 'U', 'SPR', 'ER', 'SR', 'GR', 'CR', 'RR']

export function compareCardNumbers(a: string, b: string): number {
  const key = (n: string) => {
    const m = /^(\d+)(.*)$/.exec(n)
    if (m) return { other: 0, num: Number(m[1]), rest: m[2] }
    const p = /^(X?)([A-Z]+)(\d+)(.*)$/.exec(n)
    const tier = p ? MLP_ORDER.indexOf(p[2]) : -1
    if (p && tier >= 0) return { other: 1, num: (p[1] ? 100 : 0) + tier + Number(p[3]) / 1000, rest: p[4] }
    return { other: 2, num: 0, rest: n }
  }
  const x = key(a), y = key(b)
  return x.other - y.other || x.num - y.num || x.rest.localeCompare(y.rest)
}
