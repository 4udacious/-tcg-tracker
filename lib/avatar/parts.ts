/*
 * Avatars: what a member's character is made of. A config is a handful of part ids and palette indexes, saved on
 * their profile (profiles.avatar, v132) and drawn from the artist's parts by compose.ts, the same way in the studio
 * and in every picture.
 *
 * Most parts are free. Some are earned, by something done in the battle game or with cards ('earn': the database
 * decides, avatar_inventory), and some are bought with tokens ('shop': priced in avatar_items, v132). The ids of
 * those are listed in LOCKED below, and v132 lists the same ones; a config naming one its owner doesn't have isn't
 * saved (avatar_save).
 */

export const SKIN = ['#FFE3CC', '#F9D2B3', '#EDBB92', '#D9A07A', '#C08560', '#A06A47', '#7C4E33', '#5B3826']
export const HAIR = ['#1F1A1C', '#3B2A20', '#6B4428', '#A0652E', '#D49A4F', '#E8C97A', '#B8B0A8', '#F2F0EC', '#C2413A', '#E0548C', '#4A6FD8', '#3FA37A']
export const EYES = ['#3B2A20', '#6B4428', '#2F6FB5', '#3FA37A', '#7A5CC4', '#556070', '#C2413A', '#1F1A1C']
/** Clothes, hats, accessories and backgrounds share this palette. */
export const CLOTH = ['#E04646', '#F08A3C', '#F2C94C', '#8CCB4F', '#2FA36B', '#2BB3A6', '#4FA8E8', '#3D6BD6', '#263A6B', '#7E57C2',
  '#E86AA6', '#F4F4F2', '#A7ADB7', '#3A3F4B', '#1E1F24', '#C9A77C', '#4C6EA8', '#7A5033']

export type Slot = 'face' | 'eyes' | 'brows' | 'mouth' | 'cheeks' | 'hair' | 'facial' | 'hat' | 'glasses' | 'top' | 'bottom' | 'shoes' | 'acc' | 'pin' | 'back' | 'bg' | 'pose'
export type ColorSlot = 'skin' | 'eyeColor' | 'hairColor' | 'hatColor' | 'topColor' | 'top2Color' | 'bottomColor' | 'shoeColor' | 'accColor' | 'bgColor' | 'slab'

/** The slab pose's default: the member's best card in their showcase (the highest grade, then the first slot). */
export const SLAB_BEST = 12

export interface AvatarConfig {
  v: 1
  face: string; eyes: string; brows: string; mouth: string; cheeks: string; hair: string; facial: string; hat: string; glasses: string
  top: string; bottom: string; shoes: string; acc: string; pin: string; back: string; bg: string
  /** How they stand (rig.ts): a pose id. Only drawn once the posable parts are in. */
  pose: string
  /** Which showcase slot's card the 'show a slab' pose holds (0-11), or SLAB_BEST: their best card on show. */
  slab: number
  skin: number; eyeColor: number; hairColor: number; hatColor: number; topColor: number; top2Color: number
  bottomColor: number; shoeColor: number; accColor: number; bgColor: number
  /** A shop hair colour in place of the palette's (holo, gold), or none. */
  hairSpecial: string
}

export type Unlock = { kind: 'free' } | { kind: 'earn'; how: string } | { kind: 'shop' }
export interface Part { id: string; name: string; unlock?: Unlock }

const free = (id: string, name: string): Part => ({ id, name })
const earn = (id: string, name: string, how: string): Part => ({ id, name, unlock: { kind: 'earn', how } })
const shop = (id: string, name: string): Part => ({ id, name, unlock: { kind: 'shop' } })

/** Every part, by slot, in the order the studio lists them. The first is the default. */
export const PARTS: Record<Slot, Part[]> = {
  face: [free('round', 'Round'), free('oval', 'Oval'), free('square', 'Square')],
  eyes: [free('round', 'Round'), free('sparkle', 'Sparkle'), free('happy', 'Happy'), free('sleepy', 'Sleepy'), free('sharp', 'Sharp'), free('wink', 'Wink')],
  brows: [free('soft', 'Soft'), free('thick', 'Thick'), free('angled', 'Determined'), free('raised', 'Raised')],
  mouth: [free('smile', 'Smile'), free('grin', 'Grin'), free('laugh', 'Laugh'), free('smirk', 'Smirk'), free('flat', 'Flat'), free('tongue', 'Cheeky'), free('o', 'Surprised')],
  cheeks: [free('none', 'None'), free('blush', 'Blush'), free('freckles', 'Freckles')],
  hair: [free('short', 'Short'), free('spiky', 'Spiky'), free('sidepart', 'Side part'), free('buzz', 'Buzz'), free('bob', 'Bob'), free('long', 'Long'),
    free('ponytail', 'Ponytail'), free('buns', 'Buns'), free('curly', 'Curly'), free('afro', 'Afro'), free('bald', 'Bald')],
  facial: [free('none', 'None'), free('stubble', 'Stubble'), free('mustache', 'Mustache'), free('beard', 'Beard')],
  hat: [free('none', 'None'), free('cap', 'Cap'), free('capback', 'Cap, backwards'), free('beanie', 'Beanie'), free('bucket', 'Bucket hat'), free('headband', 'Headband'),
    earn('crown', 'Gem Mint crown', 'Get a 10 on a card at the graders'), shop('party', 'Party hat'), shop('tophat', 'Top hat')],
  glasses: [free('none', 'None'), free('round', 'Round'), free('square', 'Square'), free('shades', 'Shades'), shop('stars', 'Star shades'), shop('hearts', 'Heart shades')],
  top: [free('tee', 'T-shirt'), free('hoodie', 'Hoodie'), free('jacket', 'Jacket'), free('varsity', 'Varsity jacket'), free('sweater', 'Sweater'), free('tank', 'Tank top'),
    shop('track', 'Track jacket')],
  bottom: [free('jeans', 'Jeans'), free('joggers', 'Joggers'), free('shorts', 'Shorts'), free('skirt', 'Skirt')],
  shoes: [free('sneakers', 'Sneakers'), free('hightops', 'High-tops'), shop('boots', 'Boots')],
  acc: [free('none', 'None'), free('backpack', 'Backpack'), free('scarf', 'Scarf'), free('crossbody', 'Crossbody bag'), shop('headphones', 'Headphones'), shop('chain', 'Gold chain'),
    earn('summit', 'Summit scarf', 'Beat the trainer at the summit (Red)')],
  pin: [free('none', 'None'), earn('gym', 'Gym badge pin', 'Win a gym in the battle game'), earn('elite', 'Elite Four pin', 'Beat the Johto Elite Four'),
    earn('defender', 'Machine defender pin', 'Beat Herb & Paul at the machine')],
  back: [free('none', 'None'), earn('cape', "Champion's cape", 'Beat the Champion (Lance)')],
  bg: [free('solid', 'Solid'), free('dots', 'Dots'), free('stripes', 'Stripes'), shop('stars', 'Starry night'), shop('sunset', 'Sunset'), shop('holo', 'Holo')],
  pose: [free('idle', 'Relaxed'), free('wave', 'Wave'), free('cheer', 'Cheer'), free('hips', 'Hands on hips'), free('point', 'Point'),
    free('fist_pump', 'Fist pump'), free('peace', 'Peace'), free('thumbs_up', 'Thumbs up'), free('show_slab', 'Show a slab'), free('shrug', 'Shrug'),
    free('rock', 'Rock on'), free('ok', 'OK'), free('finger_guns', 'Finger guns'), free('lean', 'Lean'), free('think', 'Think')],
}

/** Special hair colours, bought: drawn as a gradient in place of a palette colour. */
export const HAIR_SPECIAL: Part[] = [free('none', 'Palette'), shop('holo', 'Holo hair'), shop('gold', 'Gold hair')]

/** Every earned or bought part, as `slot:id` (hair colours as `hairSpecial:id`): what v132's avatar_items lists. */
export const LOCKED: string[] = [
  ...Object.entries(PARTS).flatMap(([slot, ps]) => ps.filter((p) => p.unlock).map((p) => `${slot}:${p.id}`)),
  ...HAIR_SPECIAL.filter((p) => p.unlock).map((p) => `hairSpecial:${p.id}`),
]

export const DEFAULT: AvatarConfig = {
  v: 1, face: 'round', eyes: 'round', brows: 'soft', mouth: 'smile', cheeks: 'blush', hair: 'short', facial: 'none', hat: 'none', glasses: 'none',
  top: 'hoodie', bottom: 'jeans', shoes: 'sneakers', acc: 'none', pin: 'none', back: 'none', bg: 'solid', pose: 'idle', slab: 12,
  skin: 2, eyeColor: 0, hairColor: 1, hatColor: 0, topColor: 7, top2Color: 11, bottomColor: 16, shoeColor: 11, accColor: 2, bgColor: 6, hairSpecial: 'none',
}

const COLOR_RANGE: Record<ColorSlot, number> = {
  skin: SKIN.length, eyeColor: EYES.length, hairColor: HAIR.length, hatColor: CLOTH.length, topColor: CLOTH.length, top2Color: CLOTH.length,
  bottomColor: CLOTH.length, shoeColor: CLOTH.length, accColor: CLOTH.length, bgColor: CLOTH.length, slab: 13,
}

/** Whatever was saved (or sent), as a config every part of which exists: anything unknown falls back to the default. */
export function normalize(raw: unknown): AvatarConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = { ...DEFAULT }
  for (const slot of Object.keys(PARTS) as Slot[]) {
    const v = r[slot]
    if (typeof v === 'string' && PARTS[slot].some((p) => p.id === v)) out[slot] = v
  }
  for (const c of Object.keys(COLOR_RANGE) as ColorSlot[]) {
    const v = r[c]
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < COLOR_RANGE[c]) out[c] = v
  }
  if (typeof r.hairSpecial === 'string' && HAIR_SPECIAL.some((p) => p.id === r.hairSpecial)) out.hairSpecial = r.hairSpecial
  return out
}

/** The locked parts a config uses, as `slot:id`. */
export function lockedIn(c: AvatarConfig): string[] {
  const used = (Object.keys(PARTS) as Slot[]).map((s) => `${s}:${c[s]}`)
  if (c.hairSpecial !== 'none') used.push(`hairSpecial:${c.hairSpecial}`)
  return used.filter((k) => LOCKED.includes(k))
}

/** A random character from the free parts (the studio's Shuffle). */
export function randomConfig(rand: () => number = Math.random): AvatarConfig {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const freeOf = (s: Slot) => PARTS[s].filter((p) => !p.unlock).map((p) => p.id)
  const n = (k: number) => Math.floor(rand() * k)
  const c: AvatarConfig = { ...DEFAULT }
  for (const s of Object.keys(PARTS) as Slot[]) c[s] = pick(freeOf(s))
  // Most people don't wear everything at once.
  if (rand() < 0.55) c.hat = 'none'
  if (rand() < 0.65) c.glasses = 'none'
  if (rand() < 0.7) c.facial = 'none'
  if (rand() < 0.5) c.acc = 'none'
  c.pin = 'none'; c.back = 'none'; c.pose = 'idle'
  c.skin = n(SKIN.length); c.eyeColor = n(EYES.length); c.hairColor = n(HAIR.length); c.hatColor = n(CLOTH.length)
  c.topColor = n(CLOTH.length); c.top2Color = n(CLOTH.length); c.bottomColor = n(CLOTH.length); c.shoeColor = n(CLOTH.length)
  c.accColor = n(CLOTH.length); c.bgColor = n(CLOTH.length); c.hairSpecial = 'none'
  return c
}
