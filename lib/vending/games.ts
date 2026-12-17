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
 */

export type Game = 'pkm' | 'op'

export const GAMES: { id: Game; label: string }[] = [
  { id: 'pkm', label: 'Pokémon' },
  { id: 'op', label: 'One Piece' },
]

/** A set's game, from its code; a card's from its set code or image path (/cards/op01-001.webp, /cards/eb01-001.webp). */
export function gameOf(setCodeOrImage: string | null | undefined): Game {
  const s = setCodeOrImage ?? ''
  return /^(op|eb)\d/i.test(s) || /\/cards\/(op|eb)\d/i.test(s) ? 'op' : 'pkm'
}

const NAMES: Record<Game, Record<string, string>> = {
  pkm: { C: 'Common', U: 'Uncommon', R: 'Rare', H: 'Holo Rare', S: 'Secret Rare', V: 'Reverse Holo' },
  op: { C: 'Common', U: 'Uncommon', R: 'Rare', H: 'Super Rare', S: 'Secret Rare', L: 'Leader', P: 'Parallel' },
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
 * parallels, and SP reprints from other sets, which go last).
 */
export function compareCardNumbers(a: string, b: string): number {
  const key = (n: string) => {
    const m = /^(\d+)(.*)$/.exec(n)
    return m ? { other: 0, num: Number(m[1]), rest: m[2] } : { other: 1, num: 0, rest: n }
  }
  const x = key(a), y = key(b)
  return x.other - y.other || x.num - y.num || x.rest.localeCompare(y.rest)
}
