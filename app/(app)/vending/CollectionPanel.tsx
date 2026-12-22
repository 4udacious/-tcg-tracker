'use client'

import { useCallback, useEffect, useMemo, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Sheet } from '@/components/ui/Sheet'
import { createClient } from '@/lib/supabase/client'
import CardCelebration from './CardCelebration'
import ConditionedCard from './ConditionedCard'
import Slab from './Slab'
import MysteryPackReveal from './MysteryPackReveal'
import CrackSlab, { type CrackOutcome } from './CrackSlab'
import CleaningResult from './CleaningResult'
import { RIP_CORNERS } from './ConditionedCard'
import SoundToggle from './SoundToggle'
import { playPackSound } from './packSounds'
import { fmt } from './tokens'
import HoloMark, { rarityLabel } from './HoloMark'
import { compareCardNumbers, GAMES, gameOf, isHit, rarityName, type Game } from '@/lib/vending/games'
import { compareSets, eraOf, shelvesOf } from '@/lib/vending/eras'
import SupplyIcon from '@/components/SupplyIcon'
import EmblemInventory from './EmblemInventory'
import LcsSheet from './LcsSheet'
import type { BattleEmblemData } from './BattleEmblem'

export interface UnopenedPack {
  id: number
  /** Its set (vending_packs.set_code): how the Unopened list groups packs. */
  set_code?: string | null
  set_name: string
  pack_name: string
  image_url: string
  acquired_at: string
}

/** A sealed booster box the member holds (v63): opened into its packs, sold, or shown. */
export interface OwnedBox {
  id: number
  name: string
  image_url: string | null
  set_code: string
  packs: number
  acquired_at: string
}

/** One pulled copy, with its own condition. */
export interface CardCopy {
  id: number
  center_x: number
  center_y: number
  corners: number
  edges: number
  surface: number
  border_wear: number
  wear_seed: number
  /** null until sent for grading. */
  grading_started_at: string | null
  grading_ready_at: string | null
  /** null until the grade has been collected. */
  graded_at: string | null
  grade: number | null
  /** Structural damage; see Condition in ConditionedCard. */
  crease: number
  holes: number
  rips: number
  /** null unless away at the cleaners. */
  cleaning_started_at: string | null
  cleaning_ready_at: string | null
  /** A copy can be cleaned once, ever - this follows it to new owners. */
  times_cleaned: number
}

type GradeState = 'ungraded' | 'waiting' | 'ready' | 'graded'

function gradeState(c: CardCopy): GradeState {
  if (c.graded_at) return 'graded'
  if (!c.grading_started_at) return 'ungraded'
  if (c.grading_ready_at && new Date(c.grading_ready_at).getTime() <= Date.now()) return 'ready'
  return 'waiting'
}

/** "6 days", "4 hours", "12 min" - whichever unit still reads as a wait. */
function waitLabel(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'any moment'
  const mins = Math.round(ms / 60000)
  if (mins < 60) return `${mins} min`
  const hours = Math.round(mins / 60)
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`
  return `${Math.round(hours / 24)} days`
}

/** "just now", "4h", "6d" - how long a sealed pack has been sitting there. */
function heldFor(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 60) return 'just now'
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.floor(hours / 24)}d`
}

/** Mounts its children after a delay, so a celebration can wait for a flip. */
function Delayed({ ms, children }: { ms: number; children: React.ReactNode }) {
  const [on, setOn] = useState(ms <= 0)
  useEffect(() => {
    if (ms <= 0) return
    const t = setTimeout(() => setOn(true), ms)
    return () => clearTimeout(t)
  }, [ms])
  return on ? <>{children}</> : null
}

/**
 * The face-down side of the last card in a pack. This app's own design, not
 * the printed card back - the real one is somebody else's artwork. Neutral
 * on purpose: nothing about it hints at what is underneath.
 */
function CardBack() {
  return (
    <div
      className="absolute inset-0 rounded-lg overflow-hidden vm-back-glow"
      style={{
        background: 'radial-gradient(circle at 50% 42%, #1e3a8a 0%, #172554 38%, #0b1020 100%)',
        boxShadow: 'inset 0 0 0 3px #cbd5e1, inset 0 0 0 6px #1e293b, inset 0 0 0 7px rgba(203,213,225,0.5)',
        containerType: 'inline-size',
      }}
    >
      <div className="absolute inset-0"
           style={{ background: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0 6px, transparent 6px 12px)' }} />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-[4%]">
        <div className="rounded-full flex items-center justify-center"
             style={{
               width: '46%', aspectRatio: '1',
               background: 'radial-gradient(circle at 40% 35%, #fef3c7 0%, #fbbf24 45%, #b45309 100%)',
               boxShadow: '0 0 0 4px #0b1020, 0 0 0 6px #fbbf24, 0 0 28px rgba(251,191,36,0.45)',
             }}>
          <span className="font-display font-black text-[#0b1020]" style={{ fontSize: '26cqw', lineHeight: 1 }}>?</span>
        </div>
        <span className="font-mono font-bold tracking-[0.35em] text-amber-200/90" style={{ fontSize: '6cqw' }}>
          VVM
        </span>
      </div>
      {/* A sheen passing across it while it waits to be turned. */}
      <div className="absolute inset-0 vm-back-sheen"
           style={{ background: 'linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.22) 50%, transparent 65%)' }} />
    </div>
  )
}

/** How far through its wait a card at the graders is, 0 to 1. */
function gradingProgress(c: CardCopy, now: number): number {
  if (!c.grading_started_at || !c.grading_ready_at) return 0
  const a = new Date(c.grading_started_at).getTime()
  const b = new Date(c.grading_ready_at).getTime()
  return b <= a ? 1 : Math.min(1, Math.max(0, (now - a) / (b - a)))
}

/** Gem mint down to played, for the badge. */
function gradeTone(g: number): string {
  if (g >= 10) return 'bg-amber-400 text-ink'
  if (g >= 9) return 'bg-emerald-400 text-ink'
  if (g >= 8) return 'bg-sky-400 text-ink'
  if (g >= 6) return 'bg-slate-300 text-ink'
  return 'bg-stone-500 text-white'
}

const GRADE_LABEL: Record<number, string> = {
  10: 'Gem Mint', 9: 'Mint', 8: 'Near Mint-Mint', 7: 'Near Mint',
  6: 'Excellent-Mint', 5: 'Excellent', 4: 'Very Good-Excellent',
  3: 'Very Good', 2: 'Good', 1: 'Poor',
}

/** At the cleaners, and whether it is back. */
function cleanState(c: CardCopy): 'none' | 'away' | 'back' {
  if (!c.cleaning_started_at) return 'none'
  if (c.cleaning_ready_at && new Date(c.cleaning_ready_at).getTime() <= Date.now()) return 'back'
  return 'away'
}

/**
 * The open binder's view filters. Within a group any chip will do (Fire or Water); across groups a card has to
 * match them all (a Fire holo). Nothing chosen in a group is no filter.
 */
type BinderFilter = {
  /** 'cleaned': a copy back from the cleaners and picked up. 'not': a copy never sent, so one that still can be. */
  cleaned: 'any' | 'cleaned' | 'not'
  rarity: string[]
  type: string[]
}
const NO_FILTER: BinderFilter = { cleaned: 'any', rarity: [], type: [] }

const isFiltering = (f: BinderFilter) => f.cleaned !== 'any' || f.rarity.length > 0 || f.type.length > 0

/** A copy the cleaning filter wants. A copy away at the cleaners is neither cleaned yet nor still cleanable. */
function copyMatches(c: CardCopy, f: BinderFilter): boolean {
  if (f.cleaned === 'cleaned') return (c.times_cleaned ?? 0) > 0 && cleanState(c) === 'none'
  if (f.cleaned === 'not') return (c.times_cleaned ?? 0) === 0
  return true
}

/** A card's type chips: a Pokemon's types, or Trainer, or Energy. None for One Piece, or before v133. */
function typeKeys(c: CollectionCard): string[] {
  if (c.kind === 'trainer') return ['Trainer']
  if (c.kind === 'energy') return ['Energy']
  if (c.kind === 'pokemon') return c.types ?? []
  return []
}

// The chips in the card game's own order, each with its energy colour; Trainer and Energy last.
const TYPE_DOTS: Record<string, string> = {
  Grass: '#22c55e', Fire: '#ef4444', Water: '#3b82f6', Lightning: '#eab308', Psychic: '#a855f7',
  Fighting: '#b45309', Darkness: '#374151', Metal: '#94a3b8', Colorless: '#d4d4d8', Dragon: '#ca8a04', Fairy: '#ec4899',
  // Energy comes in every type, so its dot is several (and a plain yellow would read as Lightning).
  Trainer: '#0f766e', Energy: 'conic-gradient(#22c55e 0 33%, #ef4444 0 67%, #3b82f6 0)',
}
const TYPE_ORDER = Object.keys(TYPE_DOTS)

// Rarities in the order a binder runs: common up to secret, with One Piece's Leaders and parallels after. My Little
// Pony's own (v147) sit among them: Sapphire (B) and Emerald (E) after the Uncommon, Gold (G) and Colorful (K) after
// the Silver Rare (its R).
const RARITY_ORDER = 'CUBERGKHVSLP'

function cardMatches(c: CollectionCard & { raw: CardCopy[] }, f: BinderFilter): boolean {
  if (f.rarity.length > 0 && !f.rarity.includes(c.rarity)) return false
  if (f.type.length > 0 && !typeKeys(c).some((t) => f.type.includes(t))) return false
  // Cleaning is a copy's, not a card's: a card is in if one of its copies in the binder is.
  if (f.cleaned !== 'any' && !c.raw.some((x) => copyMatches(x, f))) return false
  return true
}

/** How far through its wait a card at the cleaners is, 0 to 1. */
function cleaningProgress(c: CardCopy, now: number): number {
  if (!c.cleaning_started_at || !c.cleaning_ready_at) return 0
  const a = new Date(c.cleaning_started_at).getTime()
  const b = new Date(c.cleaning_ready_at).getTime()
  return b <= a ? 1 : Math.min(1, Math.max(0, (now - a) / (b - a)))
}

/** The structural damage on a copy, in words, worst first. */
function damageNotes(c: { crease?: number; holes?: number; rips?: number }): string[] {
  const out: string[] = []
  const holes = c.holes ?? 0
  if (holes > 0) out.push(holes === 1 ? 'Hole' : `${holes} holes`)
  const torn = RIP_CORNERS.filter((_, i) => ((c.rips ?? 0) & (1 << i)) !== 0)
  if (torn.length > 0) out.push(`Torn ${torn.join(', ')} corner${torn.length === 1 ? '' : 's'}`)
  const crease = c.crease ?? 0
  if (crease > 0) out.push(crease === 1 ? 'Light crease' : crease === 2 ? 'Crease' : 'Heavy crease')
  return out
}

export interface CollectionCard {
  card_id: number
  set_code: string
  number: string
  name: string
  rarity: string
  image_url: string
  /** A Pokemon card's kind, 'pokemon', 'trainer' or 'energy' (v133); null for One Piece, or before v133. */
  kind?: string | null
  /** A Pokemon's types, as pokemontcg.io names them ('Fire'); null for a Trainer, an Energy or One Piece. */
  types?: string[] | null
  /** Every copy owned, oldest first. Never empty. */
  copies: CardCopy[]
}

export interface SetTotal {
  set_code: string
  set_name: string
  total: number
  /** Ever stocked in the machine (vending_set_info.total_quantity > 0). A set that hasn't been gets no binder until you own one of its cards. */
  stocked?: boolean
}

interface RevealCard {
  card_id: number
  name: string
  rarity: string
  number: string
  image_url: string
  slot: number
  center_x: number
  center_y: number
  corners: number
  edges: number
  surface: number
  border_wear: number
  wear_seed: number
  crease?: number
  holes?: number
  rips?: number
}

export interface OwnedTicket {
  ticket_id: number
  name: string
  description: string | null
  rarity: string
  image_url: string | null
  copies: number
}

/** A battle item the member holds, bought from the machine (v56). */
export interface OwnedItem {
  key: string
  name: string
  description: string | null
  qty: number
}

interface Props {
  packs: UnopenedPack[]
  boxes: OwnedBox[]
  collection: CollectionCard[]
  setTotals: SetTotal[]
  tickets: OwnedTicket[]
  items: OwnedItem[]
  gradingCost: number
  gradingDays: number
  cleaningCost: number
  cleaningDays: number
  /** The Champion's Emblem (v87), once earned: it lives here until it's put on a shelf. */
  emblem?: BattleEmblemData | null
}

const TICKET_RARITY_COLOR: Record<string, string> = {
  common: '#6B7280',
  uncommon: '#16A34A',
  rare: '#0EA5E9',
  ultra: '#A855F7',
  legendary: '#F6A609',
}

/** Rarities from least to most special (the reveal's best pull), across both games; a reverse holo (V) above an uncommon. */
const RANK = 'CUVRLHPS'

/**
 * Binder styling per set.
 *
 * `fit: 'cover'` is for real cover artwork, which should fill the window
 * edge to edge like an actual binder face. `fit: 'contain'` is for the pack
 * wrappers standing in until artwork exists - those are tall and narrow, so
 * cropping them would cut the design apart.
 *
 * The shelf's cover window is far narrower than any cover, so `cover` art
 * loses its sides; `pos` (an object-position) says which part to keep when
 * the middle is not the part that matters.
 */
/** `label`: for a binder with no cover art, set in large type in its window instead (One Piece's set numbers). */
/**
 * `pockets`: a binder laid out in fixed pockets instead of only the cards you
 * own, `cols` across, every card in its own pocket by number (an empty one
 * where you don't have it yet), in pages of `page` pockets.
 */
type Binder = { cover: string; spine: string; body: string; foil: string; fit: 'cover' | 'contain'; pos?: string; label?: string
  pockets?: { count: number; cols: number; page: number } }

const BINDERS: Record<string, Binder> = {
  base1: { cover: '/binders/base-set.webp',           spine: '#1e3a8a', body: '#1d4ed8', foil: '#93c5fd', fit: 'cover' },
  base2: { cover: '/binders/jungle.webp',             spine: '#14532d', body: '#166534', foil: '#86efac', fit: 'cover' },
  // Amber, chosen when Base Set took blue, happens to match the kraft-paper
  // artwork exactly.
  base3: { cover: '/binders/fossil.webp',             spine: '#78350f', body: '#92400e', foil: '#fcd34d', fit: 'cover' },
  // The real Base Set 2 binder: Mewtwo on periwinkle, with the set's Poke Ball "2". Its periwinkle body is lighter
  // than Base Set's royal blue; the foil takes the Poke Ball's red. Held left of centre so the "2" and Mewtwo stay in
  // the narrow window.
  base4: { cover: '/binders/base-set-2.webp',         spine: '#2c4a86', body: '#5b86cc', foil: '#f87171', fit: 'cover', pos: '20% 50%' },
  base5: { cover: '/binders/team-rocket.webp',        spine: '#1c1917', body: '#292524', foil: '#f87171', fit: 'cover' },
  // Legendary Collection: its cover, Pikachu, Charizard and Blastoise against the set's fireworks. Indigo, for the
  // fireworks' purple-blue, kept clear of Neo Genesis's navy and Gym Challenge's violet; the logo's gold for the foil.
  // Held a little right so the Pokemon logo stays whole.
  base6: { cover: '/binders/legendary-collection.webp', spine: '#312e81', body: '#4338ca', foil: '#fcd34d', fit: 'cover', pos: '60% 50%' },
  // Vivid orange rather than Fossil's brown-amber: the two covers are both
  // warm, and the binder bodies are what tells them apart down the shelf.
  gym1:  { cover: '/binders/gym-heroes.webp',         spine: '#c2410c', body: '#ea580c', foil: '#fde68a', fit: 'cover' },
  // The real Gym Challenge binder is purple, so the violet body stays; the
  // foil takes the orange of the cover's spotlight rays.
  gym2:  { cover: '/binders/gym-challenge.webp',      spine: '#4c1d95', body: '#5b21b6', foil: '#fdba74', fit: 'cover' },
  // The real Neo Genesis binder: a silver Lugia cover on deep navy, much
  // darker than Base Set's royal blue. Held left of centre so the logo and
  // Lugia's head survive the narrow window.
  neo1:  { cover: '/binders/neo-genesis.webp',        spine: '#141b4d', body: '#1e2a74', foil: '#e2e8f0', fit: 'cover', pos: '20% 50%' },
  // Neo Discovery: its cover, Umbreon on the ruins at sunset. The deep teal stays (kept clear of Jungle's green), and
  // the foil takes the sunset's orange. Centred a little left so Umbreon and the logo fill the narrow window.
  neo2:  { cover: '/binders/neo-discovery.webp',        spine: '#134e4a', body: '#0f766e', foil: '#fb923c', fit: 'cover', pos: '45% 50%' },
  // Neo Revelation: its cover, Entei before the burned tower's stone. The burgundy stays (kept clear of Base Set 2),
  // and the foil takes the neo logo's orange. Held a little right so the Pokemon logo stays whole.
  neo3:  { cover: '/binders/neo-revelation.webp',       spine: '#4c0519', body: '#881337', foil: '#fdba74', fit: 'cover', pos: '70% 50%' },
  // The real Neo Destiny binder: Celebi bursting out of magenta and gold rays.
  // Fuchsia body, kept clear of Neo Revelation's burgundy, with the rays' gold
  // for the foil. Held a little left of centre so the logo stays in frame.
  neo4:  { cover: '/binders/neo-destiny.webp',         spine: '#4a044e', body: '#86198f', foil: '#fde047', fit: 'cover', pos: '30% 50%' },
  // e-Card (v102). Expedition: its logo on the orange of its wrappers' lower
  // band (a redder orange than Gym Heroes'), shaped to the cover window so the
  // logo isn't cropped. Aquapolis: its binder, Lugia, Umbreon and Octillery
  // under the logo, on the silver-blue of its sea-city tiles.
  ecard1: { cover: '/binders/expedition.webp', spine: '#7c2d12', body: '#dc4a14', foil: '#fde68a', fit: 'cover', pos: '50% 0%' },
  ecard2: { cover: '/binders/aquapolis.webp',  spine: '#1e3a5f', body: '#3b6ea5', foil: '#e0f2fe', fit: 'cover', pos: '50% 50%' },
  // Skyridge: its cover, Celebi in a night forest above the Skyridge logo. Emerald, kept clear of Jungle's green and
  // Neo Discovery's teal, with mint for the foil. The cover is wider than the window: held a little right so the
  // Skyridge logo reads whole and the Pokemon logo nearly so.
  ecard3: { cover: '/binders/skyridge.webp',     spine: '#022c22', body: '#065f46', foil: '#6ee7b7', fit: 'cover', pos: '65% 50%' },
  // EX Ruby & Sapphire (v106): its binder, Blaziken and Swampert on the
  // cover's split of ruby red and sapphire blue: a ruby spine, a sapphire
  // body, and the EX logo's gold for the foil.
  ex1:   { cover: '/binders/ruby-sapphire.webp', spine: '#7f1d1d', body: '#1e3a8a', foil: '#fcd34d', fit: 'cover', pos: '50% 50%' },
  // EX Sandstorm (v130): its cover, Cradily and Armaldo drawn in black and white under the logo, cut from a picture
  // of the binder. A graphite body rather than that binder's white, because the open binder's header puts the set
  // name in white on it; lighter than Team Rocket's near-black, with the drawing's silver for the foil.
  ex2:   { cover: '/binders/sandstorm.webp', spine: '#27272a', body: '#52525b', foil: '#e4e4e7', fit: 'cover', pos: '50% 50%' },
  // EX Dragon (v130): its poster, Salamence, Flygon, Latias and Latios round the diagonal DRAGON logo. The poster is
  // wider than the window and the logo runs corner to corner, so instead of cropping it the cover is the whole
  // poster, less its legal line, on a strip of the poster's own frame green at the bottom (under the nameplate),
  // shaped to the window as Expedition's is. That frame green for the body, kept clear of Skyridge's emerald, with
  // the logo's lime for the foil.
  ex3:   { cover: '/binders/dragon.webp', spine: '#1c2e27', body: '#2f4a3f', foil: '#d9f99d', fit: 'cover', pos: '50% 0%' },
  // EX Team Magma vs Team Aqua (v156): no binder art yet, so its Sharpedo wrapper stands in. Magma's red down the
  // spine and Aqua's sea teal for the body, kept clear of EX Ruby & Sapphire's ruby and sapphire, with the logo's gold.
  ex4:   { cover: '/packs/magma-aqua-sharpedo.webp', spine: '#991b1b', body: '#0f766e', foil: '#fcd34d', fit: 'contain' },
  // EX Hidden Legends (v156): no binder art yet, so its Metagross wrapper stands in. The wrapper's steel blue, kept
  // clear of Aquapolis's lighter blue, with the logo's red for the foil.
  ex5:   { cover: '/packs/hidden-legends-metagross.webp', spine: '#1e293b', body: '#475569', foil: '#fca5a5', fit: 'contain' },
  // The real Southern Islands collection box, which was its binder: the island
  // in a deep-blue sea, framed in orange ferns. Ocean-teal body (kept clear of
  // the Base Set and Neo Genesis blues) with the ferns' orange for the foil.
  // Held left of centre so the logo and island stay in frame, not the sticker.
  // One Piece (v96): plain binders in each pack's colour, with the set's number, until there's binder art.
  op01:  { cover: '', label: 'OP-01', spine: '#172554', body: '#1e3a8a', foil: '#fcd34d', fit: 'contain' },   // Romance Dawn: navy and gold
  op02:  { cover: '', label: 'OP-02', spine: '#451a03', body: '#7c2d12', foil: '#fdba74', fit: 'contain' },   // Paramount War: burnt brown
  op03:  { cover: '', label: 'OP-03', spine: '#083344', body: '#155e75', foil: '#fde68a', fit: 'contain' },   // Pillars of Strength: teal blue
  op04:  { cover: '', label: 'OP-04', spine: '#a16207', body: '#ca8a04', foil: '#fef3c7', fit: 'contain' },   // Kingdoms of Intrigue: yellow
  op05:  { cover: '', label: 'OP-05', spine: '#1e3a5f', body: '#5b8fc7', foil: '#f8fafc', fit: 'contain' },   // Awakening of the New Era: Gear 5 white and sky blue
  op06:  { cover: '', label: 'OP-06', spine: '#0a0a0a', body: '#262626', foil: '#ef4444', fit: 'contain' },   // Wings of the Captain: black, with its title's red
  op07:  { cover: '', label: 'OP-07', spine: '#991b1b', body: '#facc15', foil: '#b91c1c', fit: 'contain' },   // 500 Years in the Future: the map's yellow, Luffy's red suit
  op08:  { cover: '', label: 'OP-08', spine: '#134e4a', body: '#0f766e', foil: '#bae6fd', fit: 'contain' },   // Two Legends: sea green, Whitebeard's lightning
  op09:  { cover: '', label: 'OP-09', spine: '#7f1d1d', body: '#1c1917', foil: '#fbbf24', fit: 'contain' },   // Emperors in the New World: the Emperors' black, Shanks's red hair, gold
  op10:  { cover: '', label: 'OP-10', spine: '#1e1b4b', body: '#4338ca', foil: '#facc15', fit: 'contain' },   // Royal Blood: the wrapper's royal indigo and its gold lettering
  eb01:  { cover: '', label: 'EB-01', spine: '#9d174d', body: '#f9a8d4', foil: '#38bdf8', fit: 'contain' },   // Memorial Collection: cherry-blossom pink, Chopper's blue hat
  eb02:  { cover: '', label: 'EB-02', spine: '#1e3a8a', body: '#e7dcc4', foil: '#1d4ed8', fit: 'contain' },   // Anime 25th Collection: sketch-paper cream, its navy edge
  // My Little Pony (v147): its wrapper for a cover, on the wrapper's spring green, with Twilight's purple foil.
  mlp01: { cover: '/packs/my-little-pony-fantasy-wonderland.webp', spine: '#3f6212', body: '#84cc16', foil: '#c084fc', fit: 'contain' },
  eb03:  { cover: '', label: 'EB-03', spine: '#7f1d1d', body: '#b91c1c', foil: '#fcd34d', fit: 'contain' },   // Heroines Edition: the stage's red curtain, its gold title
  si1:   { cover: '/binders/southern-islands.webp',     spine: '#164e63', body: '#0e7490', foil: '#fb923c', fit: 'cover', pos: '35% 50%',
           // A 3×6 binder: the 18 cards as two 9-pocket pages (1-9, 10-18), every card in its own pocket.
           pockets: { count: 18, cols: 3, page: 9 } },
  // Topps Chrome (v143): its wrappers stand in for a cover, with chrome-silver foil. Series 1 on Pikachu's swirl of
  // gold, Series 2 on Gengar's deep teal.
  tc1:   { cover: '/packs/topps-chrome-pikachu.webp',        spine: '#713f12', body: '#a16207', foil: '#e5e7eb', fit: 'contain' },
  tc2:   { cover: '/packs/topps-chrome-series-2-gengar.webp', spine: '#042f2e', body: '#115e59', foil: '#e5e7eb', fit: 'contain' },
  // Carddass 1997 (v144): a cover made from the set's prism Pikachu under its name, in the purple of the cards'
  // POCKET MONSTERS lettering, with the prism's gold for the foil.
  cd97:  { cover: '/binders/carddass-1997.webp', spine: '#2e1065', body: '#4c1d95', foil: '#facc15', fit: 'cover', pos: '50% 0%' },
}

const DEFAULT_BINDER: Binder = { cover: '', spine: '#334155', body: '#475569', foil: '#cbd5e1', fit: 'contain' }

/**
 * A binder on the shelf. Drawn in CSS rather than shipped as artwork: a
 * spine with rings, a foil nameplate, and a cover window showing one of the
 * set's own pack wrappers. Empty binders sit closed and desaturated.
 */
function BinderCover({
  setCode, setName, owned, total, onOpen,
}: {
  setCode: string
  setName: string
  owned: number
  total: number
  onOpen: () => void
}) {
  const t = BINDERS[setCode] ?? DEFAULT_BINDER
  const empty = owned === 0
  const pct = total > 0 ? Math.round((owned / total) * 100) : 0

  return (
    <button
      onClick={onOpen}
      className={`group relative block w-full aspect-[3/4] rounded-lg overflow-hidden shadow-md transition-transform ${
        empty ? 'opacity-55' : 'hover:-translate-y-0.5 hover:shadow-lg'
      }`}
      style={{ background: t.body }}
      aria-label={`Open the ${setName} binder, ${owned} of ${total} cards`}
    >
      {/* Spine with rings */}
      <div className="absolute inset-y-0 left-0 w-5" style={{ background: t.spine }}>
        <div className="h-full flex flex-col items-center justify-center gap-3">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="block w-2.5 h-2.5 rounded-full border"
              style={{ borderColor: t.foil, background: 'rgba(0,0,0,0.25)' }}
            />
          ))}
        </div>
      </div>

      {/* Cover window */}
      <div className="absolute inset-y-3 left-8 right-3 rounded-sm overflow-hidden"
           style={{ background: 'rgba(0,0,0,0.22)', boxShadow: `inset 0 0 0 1px ${t.foil}55` }}>
        {t.cover ? (
          <img
            src={t.cover}
            alt=""
            className={`w-full h-full ${
              t.fit === 'cover' ? 'object-cover' : 'object-contain p-1.5'
            } ${empty ? 'grayscale' : ''}`}
            style={t.pos ? { objectPosition: t.pos } : undefined}
            loading="lazy"
          />
        ) : t.label ? (
          <div className="w-full h-full flex items-center justify-center">
            <span className="font-display font-black tracking-wider text-2xl" style={{ color: t.foil }}>{t.label}</span>
          </div>
        ) : null}
      </div>

      {/* Nameplate */}
      <div className="absolute inset-x-8 bottom-2 rounded-sm px-1.5 py-1 text-center"
           style={{ background: 'rgba(0,0,0,0.55)' }}>
        <p className="text-[10px] font-semibold leading-tight truncate text-white">{setName}</p>
        <p className="font-mono text-[10px] leading-tight" style={{ color: t.foil }}>
          {owned}/{total}
        </p>
        <div className="mt-1 h-0.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.18)' }}>
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: t.foil }} />
        </div>
      </div>
    </button>
  )
}

/**
 * One era's binders (lib/vending/eras: Wizards of the Coast, EX; One Piece's
 * Booster Packs and Extra Boosters) on a shelf: each set's binder standing
 * spine-out on a plank in release order, in its own colours, the empty ones
 * faded. A tap opens the shelf, to choose a binder.
 */
function EraShelf({ name, sub, sets, owned, onOpen }: {
  name: string
  sub: string
  sets: SetTotal[]
  owned: (setCode: string) => number
  onOpen: () => void
}) {
  const have = sets.reduce((n, s) => n + owned(s.set_code), 0)
  const total = sets.reduce((n, s) => n + s.total, 0)
  const pct = total > 0 ? Math.round((have / total) * 100) : 0
  const binders = `${sets.length} binder${sets.length === 1 ? '' : 's'}`
  return (
    <button
      onClick={onOpen}
      className="group w-full text-left bg-card border border-card-border rounded-2xl p-3 space-y-2 transition-colors hover:border-ink/20"
      aria-label={`${name}: ${binders}, ${have} of ${total} cards. Opens the shelf.`}
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-display font-semibold text-sm leading-tight truncate">{name}</p>
          <p className="font-mono text-[10px] text-muted">{sub} · {binders}</p>
        </div>
        <span className="font-mono text-[10px] text-muted shrink-0">{have}/{total}</span>
        <svg className="w-4 h-4 shrink-0 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </div>
      <div aria-hidden>
        <div className="flex items-end gap-[3px] h-[72px] px-2">
          {sets.map((s, i) => {
            const t = BINDERS[s.set_code] ?? DEFAULT_BINDER
            return (
              <span
                key={s.set_code}
                className={`relative flex-1 max-w-[26px] rounded-t-[3px] shadow-sm transition-transform group-hover:-translate-y-0.5 ${owned(s.set_code) ? '' : 'opacity-45 saturate-50'}`}
                style={{ height: `${86 + (i % 3) * 7}%`, background: `linear-gradient(90deg, ${t.spine} 0 28%, ${t.body} 28% 100%)` }}
              >
                <span className="absolute inset-x-[3px] top-2 h-[3px] rounded-full" style={{ background: t.foil }} />
                <span className="absolute left-1/2 -translate-x-1/2 top-[40%] w-[5px] h-[5px] rounded-full border" style={{ borderColor: t.foil }} />
                <span className="absolute inset-x-[3px] bottom-2.5 h-[3px] rounded-full" style={{ background: t.foil }} />
              </span>
            )
          })}
        </div>
        <div className="h-2.5 rounded-[3px] shadow-[0_2px_4px_rgba(0,0,0,0.2)]" style={{ background: 'linear-gradient(#a16207, #713f12)' }} />
      </div>
      <div className="h-1 rounded-full bg-ink/10 overflow-hidden">
        <div className="h-full rounded-full bg-signal" style={{ width: `${pct}%` }} />
      </div>
    </button>
  )
}

/** Border treatment per rarity. Holo and secret get the loud ones. */
function rarityRing(r: string): string {
  switch (r) {
    case 'S': return 'ring-2 ring-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.6)]'
    case 'H': return 'ring-2 ring-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
    case 'P': return 'ring-2 ring-sky-300 shadow-[0_0_10px_rgba(125,211,252,0.6)]'   // a One Piece parallel
    case 'L': return 'ring-1 ring-amber-300'   // a One Piece Leader
    case 'R': return 'ring-1 ring-sky-400'
    case 'U': return 'ring-1 ring-emerald-400'
    case 'B': return 'ring-1 ring-blue-500'      // a My Little Pony Sapphire Rare
    case 'E': return 'ring-1 ring-emerald-500'   // a My Little Pony Emerald Rare (a scene)
    case 'G': return 'ring-1 ring-yellow-400 shadow-[0_0_6px_rgba(250,204,21,0.5)]'   // a My Little Pony Gold Rare
    case 'K': return 'ring-1 ring-pink-400 shadow-[0_0_6px_rgba(244,114,182,0.5)]'    // a My Little Pony Colorful Rare
    case 'V': return 'ring-1 ring-slate-300 shadow-[0_0_6px_rgba(203,213,225,0.55)]'   // a Pokémon reverse holo
    default: return 'ring-1 ring-black/10'
  }
}

export default function CollectionPanel({
  packs, boxes, collection, setTotals, tickets, items, gradingCost, gradingDays, cleaningCost, cleaningDays, emblem = null,
}: Props) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [opening, setOpening] = useState(false)
  const [reveal, setReveal] = useState<RevealCard[] | null>(null)
  const [revealed, setRevealed] = useState(0)
  // The last card lands face down and has to be turned over. A tap turns it;
  // if nobody taps, it turns itself rather than leaving the pack stalled.
  const [lastFlipped, setLastFlipped] = useState(false)
  const onLastCard = reveal != null && revealed === reveal.length - 1
  // A god pack is a pack of nothing but holos (v55): eleven, or nine from an
  // EX set's nine-card pack (v130). An ordinary pack has one rare slot, so a
  // full pack of them can only be one; Southern Islands' three-holo packs
  // (pack_size) are too small to count.
  const godPack = reveal != null && reveal.length >= 9 && reveal.every((c) => c.rarity === 'H')
  useEffect(() => {
    if (!onLastCard || lastFlipped) return
    const t = setTimeout(() => setLastFlipped(true), 2600)
    return () => clearTimeout(t)
  }, [onLastCard, lastFlipped])

  // Sound follows the cards. Each one deals in a little higher than the
  // last, climbing with the camera; a hit lands with its sparkle on top. The
  // first waits for the rip to finish.
  useEffect(() => {
    if (!reveal || revealed >= reveal.length) return
    const card = reveal[revealed]
    const step = reveal.length > 1 ? revealed / (reveal.length - 1) : 1
    const delayMs = revealed === 0 ? 380 : 0
    playPackSound('deal', { step, delayMs })
    const lastOne = revealed === reveal.length - 1
    // The first card of a god pack gets the full fanfare: it is the moment
    // the pack gives itself away.
    const fanfare = godPack && revealed === 0
    if (!lastOne && isHit(card.rarity)) {
      playPackSound(card.rarity === 'S' || fanfare ? 'secret' : 'holo', { delayMs: delayMs + 60 })
    }
  }, [reveal, revealed, godPack])
  // The last card: the turn, then what it turned out to be, timed to the
  // flip finishing and the celebration starting.
  useEffect(() => {
    if (!lastFlipped || !reveal) return
    const card = reveal[reveal.length - 1]
    playPackSound('flip')
    playPackSound(card.rarity === 'S' ? 'secret' : isHit(card.rarity) ? 'holo' : 'chime', { delayMs: 560 })
  }, [lastFlipped, reveal])

  /** One tap on the reveal: turn the last card over first, otherwise move on. */
  function advanceReveal() {
    if (onLastCard && !lastFlipped) { setLastFlipped(true); return }
    setRevealed((k) => k + 1)
  }
  const [error, setError] = useState<string | null>(null)
  // null = the shelf; a set_code = that binder is open.
  const [openBinder, setOpenBinder] = useState<string | null>(null)
  // Index into the open binder's cards, for the enlarged view.
  const [zoomIndex, setZoomIndex] = useState<number | null>(null)
  // Which copy of the zoomed card is showing. Duplicates are not the same
  // object any more, so they get their own page rather than a ×N badge alone.
  const [copyIndex, setCopyIndex] = useState(0)
  // Packs opened in this session drop out immediately, rather than lingering
  // until the server props catch up and inviting a second tap that would be
  // refused with "already open".
  const [openedIds, setOpenedIds] = useState<Set<number>>(new Set())

  // Sealed boxes opened here drop out at once, as packs do; the first tap on
  // Open asks again, since a box opened is a box that can't be sold sealed.
  const [openedBoxIds, setOpenedBoxIds] = useState<Set<number>>(new Set())
  const [confirmBox, setConfirmBox] = useState<number | null>(null)
  const [boxNote, setBoxNote] = useState<string | null>(null)
  const visibleBoxes = useMemo(() => boxes.filter((b) => !openedBoxIds.has(b.id)), [boxes, openedBoxIds])

  const visiblePacks = useMemo(
    () => packs.filter((p) => !openedIds.has(p.id)),
    [packs, openedIds]
  )

  /**
   * Sealed packs collapse to one tile per wrapper with a count on it. Twelve
   * Jungle packs are twelve identical pictures otherwise, and the shelf
   * scrolls for a screen before you reach anything you own only one of.
   *
   * Keyed on the art, which is what the tile shows and what the grouping is
   * meant to read as. Packs stay in acquisition order inside their stack.
   */
  const packStacks = useMemo(() => {
    const map = new Map<string, { art: string; set_code: string | null; set_name: string; pack_name: string; packs: UnopenedPack[] }>()
    for (const p of visiblePacks) {
      const got = map.get(p.image_url)
      if (got) got.packs.push(p)
      else map.set(p.image_url, {
        art: p.image_url, set_code: p.set_code ?? null, set_name: p.set_name, pack_name: p.pack_name, packs: [p],
      })
    }
    return [...map.values()].sort((a, b) =>
      a.set_name.localeCompare(b.set_name) || a.pack_name.localeCompare(b.pack_name))
  }, [visiblePacks])

  // The stacks by set: one expandable category each, in shelf order (eras, then release order).
  const packSets = useMemo(() => {
    const map = new Map<string, { key: string; set_code: string | null; set_name: string; stacks: typeof packStacks; count: number }>()
    for (const s of packStacks) {
      const key = s.set_code ?? s.set_name
      const got = map.get(key)
      if (got) { got.stacks.push(s); got.count += s.packs.length }
      else map.set(key, { key, set_code: s.set_code, set_name: s.set_name, stacks: [s], count: s.packs.length })
    }
    return [...map.values()].sort((a, b) =>
      (a.set_code && b.set_code ? compareSets(a.set_code, b.set_code) : 0) || a.set_name.localeCompare(b.set_name))
  }, [packStacks])
  // Which sets' packs are showing. With only one set there's nothing to choose between, so it's open.
  const [packSetsOpen, setPackSetsOpen] = useState<Set<string>>(() => new Set())
  const packSetOpen = (key: string) => packSets.length === 1 || packSetsOpen.has(key)
  const togglePackSet = (key: string) => setPackSetsOpen((prev) => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key); else next.add(key)
    return next
  })

  // Which stack is open in the picker, by art. Held as the key rather than
  // the stack so it survives a pack being opened out from under it.
  const [openStack, setOpenStack] = useState<string | null>(null)
  const pickingFrom = packStacks.find((s) => s.art === openStack) ?? null

  const [grading, setGrading] = useState<number | null>(null)
  const [gradeNote, setGradeNote] = useState<string | null>(null)
  const [patch, setPatch] = useState<Record<number, Partial<CardCopy>>>({})
  // The vault is a peer of the shelf, not a binder inside it.
  const [shelf, setShelf] = useState<'binders' | 'vault'>('binders')
  // An era's shelf, open to choose one of its binders (by era id).
  const [eraOpen, setEraOpen] = useState<string | null>(null)
  const [lcsOpen, setLcsOpen] = useState(false)
  // Which game's binders and vault are showing: Pokémon or One Piece (v96).
  const [game, setGame] = useState<Game>('pkm')
  const [slabIndex, setSlabIndex] = useState<number | null>(null)
  // A grade being ripped out of its mystery pack. Opens before the server has
  // answered, so grade starts null and the pack waits on it.
  const [mystery, setMystery] = useState<{
    card: CollectionCard; copy: CardCopy; grade: number | null; error: string | null
  } | null>(null)
  // A card still at the graders, opened from the graders shelf to check on.
  const [checkOn, setCheckOn] = useState<{ card: CollectionCard; copy: CardCopy } | null>(null)
  // Submitting is posting the card away: it costs tokens, leaves the binder,
  // and cannot be recalled. Worth a beat before it happens.
  const [confirmGrading, setConfirmGrading] = useState<{ card: CollectionCard; copy: CardCopy } | null>(null)
  // Cleaning mirrors grading: confirm, post it off, pick it up when it is back.
  const [cleaning, setCleaning] = useState<number | null>(null)
  const [confirmCleaning, setConfirmCleaning] = useState<{ card: CollectionCard; copy: CardCopy } | null>(null)
  const [cleanResult, setCleanResult] = useState<{
    card: CollectionCard; before: CardCopy; after: CardCopy | null
    outcome: 'cleaned' | 'damaged' | null; improved: number; error: string | null
  } | null>(null)
  // Cracking a slab: a confirm, because the grade and its fee go with it,
  // then the game itself.
  const [confirmCrack, setConfirmCrack] = useState<{ card: CollectionCard; copy: CardCopy } | null>(null)
  const [cracking, setCracking] = useState<{ card: CollectionCard; copy: CardCopy } | null>(null)
  const withPatch = useCallback(
    (c: CardCopy): CardCopy => ({ ...c, ...(patch[c.id] ?? {}) }),
    [patch]
  )

  /**
   * Graded copies leave the binder for the vault, the way a slabbed card
   * leaves the page it was in. Derived rather than stored: a copy's grade
   * already says where it lives.
   */
  const slabs = useMemo(() => {
    const out: { card: CollectionCard; copy: CardCopy }[] = []
    for (const card of collection) {
      for (const raw of card.copies) {
        const copy = withPatch(raw)
        if (copy.graded_at && copy.grade != null) out.push({ card, copy })
      }
    }
    // Best first - a shelf of slabs is a trophy case.
    return out.sort((a, b) =>
      (b.copy.grade ?? 0) - (a.copy.grade ?? 0) || a.card.name.localeCompare(b.card.name))
  }, [collection, withPatch])

  /**
   * The binder holds raw copies only. A card whose every copy has been
   * slabbed keeps its slot rather than leaving a hole in the set - grading
   * your only Charizard should not look like losing it.
   */
  const bySet = useMemo(() => {
    const map = new Map<string, (CollectionCard & { raw: CardCopy[]; slabbed: number })[]>()
    for (const c of collection) {
      const copies = c.copies.map(withPatch)
      const raw = copies.filter((x) => !x.graded_at)
      const slabbed = copies.length - raw.length
      if (!map.has(c.set_code)) map.set(c.set_code, [])
      map.get(c.set_code)!.push({ ...c, raw, slabbed })
    }
    for (const list of map.values()) {
      list.sort((a, b) => compareCardNumbers(a.number, b.number))
    }
    return map
  }, [collection, withPatch])

  // A grade becomes ready on the clock, not on a server event, so the shelf
  // re-reads the time while it is open. A minute is plenty: grading takes days.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  /**
   * Everything currently away at WAPC. These used to be findable only by
   * opening the right binder and paging to the right card, which is a lot to
   * ask of someone who just wants to know if their Charizard is back.
   * Ready ones first, then whatever is due soonest.
   */
  const atGraders = useMemo(() => {
    const out: { card: CollectionCard; copy: CardCopy; ready: boolean; due: number }[] = []
    for (const card of collection) {
      for (const raw of card.copies) {
        const copy = withPatch(raw)
        if (!copy.grading_started_at || copy.graded_at) continue
        const due = copy.grading_ready_at ? new Date(copy.grading_ready_at).getTime() : Infinity
        out.push({ card, copy, ready: due <= now, due })
      }
    }
    return out.sort((a, b) => Number(b.ready) - Number(a.ready) || a.due - b.due)
  }, [collection, withPatch, now])
  const readyCount = atGraders.filter((g) => g.ready).length

  /** Everything away at the cleaners, back ones first. */
  const atCleaners = useMemo(() => {
    const out: { card: CollectionCard; copy: CardCopy; ready: boolean; due: number }[] = []
    for (const card of collection) {
      for (const raw of card.copies) {
        const copy = withPatch(raw)
        if (!copy.cleaning_started_at) continue
        const due = copy.cleaning_ready_at ? new Date(copy.cleaning_ready_at).getTime() : Infinity
        out.push({ card, copy, ready: due <= now, due })
      }
    }
    return out.sort((a, b) => Number(b.ready) - Number(a.ready) || a.due - b.due)
  }, [collection, withPatch, now])
  const cleanReadyCount = atCleaners.filter((c) => c.ready).length

  // A set gets a binder once it's been stocked in the machine, or once you own one of its cards:
  // a set added ahead of its release (One Piece OP-02 to OP-04, waiting on art) stays off the shelf.
  const shownSets = setTotals.filter((s) => s.stocked !== false || bySet.has(s.set_code))
  // The Collection shows one game at a time; the switch only appears once there's a second game's sets.
  const games = GAMES.filter((g) => shownSets.some((s) => gameOf(s.set_code) === g.id))
  const gameSets = shownSets.filter((s) => gameOf(s.set_code) === game)
  // The binders as shelves, one per era (Wizards of the Coast, EX; One Piece's Booster Packs, Extra Boosters).
  const shelves = shelvesOf(gameSets)
  const openShelf = shelves.find((x) => x.era.id === eraOpen) ?? null
  const gameCards = collection.filter((c) => gameOf(c.set_code) === game)
  const gameSlabs = slabs.map((x, i) => ({ ...x, i })).filter((x) => gameOf(x.card.set_code) === game)
  const totalCards = gameCards.reduce((n, c) => n + c.copies.length, 0)
  const uniqueCards = gameCards.length
  const allTotal = gameSets.reduce((n, s) => n + s.total, 0)

  async function openPack(id: number) {
    // Before anything is awaited: browsers only start audio inside the tap.
    playPackSound('rip')
    setOpening(true); setError(null)
    const supabase = createClient()
    const { data, error: err } = await supabase.rpc('open_pack', { p_user_pack_id: id })
    setOpening(false)
    if (err) { setError(err.message.replace(/^.*?:\s*/, '')); return }
    setOpenedIds((prev) => new Set(prev).add(id))
    const cards = ((data as RevealCard[]) ?? []).sort((a, b) => a.slot - b.slot)
    setReveal(cards)
    setRevealed(0)
    setLastFlipped(false)
  }

  async function openBox(b: OwnedBox) {
    if (confirmBox !== b.id) { setConfirmBox(b.id); setBoxNote(null); return }
    setConfirmBox(null); setOpening(true); setError(null)
    playPackSound('rip')
    const { data, error: err } = await createClient().rpc('open_box', { p_user_box_id: b.id })
    setOpening(false)
    if (err) { setError(err.message.replace(/^.*?:\s*/, '')); return }
    setOpenedBoxIds((prev) => new Set(prev).add(b.id))
    setBoxNote(`${Number(data ?? b.packs)} sealed packs from your ${b.name} are in Unopened below.`)
    startTransition(() => router.refresh())
  }

  function closeReveal() {
    setReveal(null)
    setRevealed(0)
    router.refresh()
  }

  const binderCards = useMemo(() => (openBinder ? bySet.get(openBinder) ?? [] : []), [openBinder, bySet])

  // The open binder's view filters, and whether their panel is showing.
  const [filter, setFilter] = useState<BinderFilter>(NO_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const filtering = isFiltering(filter)
  const shownCards = useMemo(
    () => (filtering ? binderCards.filter((c) => cardMatches(c, filter)) : binderCards),
    [binderCards, filter, filtering]
  )

  // The cards the enlarged view pages through, fixed when it opens: with "Not cleaned" on, sending a card to the
  // cleaners shouldn't swap it for the next one under your thumb. The binder behind catches up when it closes.
  const [zoomIds, setZoomIds] = useState<number[]>([])
  const zoomCards = useMemo(() => {
    const byId = new Map(binderCards.map((c) => [c.card_id, c]))
    return zoomIds.flatMap((id) => byId.get(id) ?? [])
  }, [binderCards, zoomIds])

  // With the cleaning filter on, a card opens on the copy that matched it rather than its first.
  const firstCopy = useCallback(
    (c: { raw: CardCopy[] }) => Math.max(0, c.raw.findIndex((x) => copyMatches(x, filter))),
    [filter]
  )

  function openZoom(c: (typeof shownCards)[number]) {
    setZoomIds(shownCards.map((x) => x.card_id))
    setZoomIndex(shownCards.indexOf(c))
    setCopyIndex(firstCopy(c))
  }

  const stepZoom = useCallback((delta: number) => {
    setZoomIndex((i) => {
      if (i === null) return i
      // Skip past cards that are entirely in the vault - their binder slot is
      // a marker, not something that can be enlarged.
      let next = i + delta
      while (next >= 0 && next < zoomCards.length && zoomCards[next].raw.length === 0) {
        next += delta
      }
      if (next < 0 || next >= zoomCards.length) return i
      setCopyIndex(firstCopy(zoomCards[next]))
      return next
    })
  }, [zoomCards, firstCopy])

  // Keyboard: escape closes, arrows page through the binder.
  useEffect(() => {
    if (zoomIndex === null) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setZoomIndex(null)
      else if (e.key === 'ArrowRight') stepZoom(1)
      else if (e.key === 'ArrowLeft') stepZoom(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomIndex, stepZoom])

  // Leaving a binder should not leave a card floating over the shelf, or its filters on the next binder.
  useEffect(() => { setZoomIndex(null); setFilter(NO_FILTER); setFilterOpen(false) }, [openBinder])

  // Grading. Copies are server props, so an accepted action is reflected
  // locally first and the refresh catches up behind it - otherwise the button
  // sits dead for a beat and invites a second tap.

  async function sendForGrading(copy: CardCopy) {
    setGrading(copy.id); setGradeNote(null)
    const supabase = createClient()
    const { data, error: err } = await supabase.rpc('submit_for_grading', {
      p_user_card_id: copy.id,
    })
    setGrading(null)
    const row = (Array.isArray(data) ? data[0] : data) as
      { ok: boolean; reason: string; ready_at: string | null } | null
    if (err || !row?.ok) {
      setGradeNote(
        row?.reason === 'insufficient_tokens' ? `Not enough tokens — grading costs ${gradingCost}.`
        : row?.reason === 'already_submitted' ? 'That copy is already with the graders.'
        : 'Could not send that card for grading.'
      )
      return
    }
    setPatch((p) => ({
      ...p,
      [copy.id]: { grading_started_at: new Date().toISOString(), grading_ready_at: row.ready_at },
    }))
    setGradeNote('Sent for grading.')
    startTransition(() => router.refresh())
  }

  /**
   * The pack goes up the moment the tap lands and the grade is fetched behind
   * it, so the first thing anyone sees is the thing they tapped for rather
   * than a dead button. The pack cannot be ripped into a number it does not
   * have yet - it holds on "?" until the grade arrives.
   */
  async function collectGrade(card: CollectionCard, copy: CardCopy) {
    setGrading(copy.id); setGradeNote(null); setCheckOn(null)
    setMystery({ card, copy, grade: null, error: null })
    const supabase = createClient()
    const { data, error: err } = await supabase.rpc('collect_grade', { p_user_card_id: copy.id })
    setGrading(null)
    const row = (Array.isArray(data) ? data[0] : data) as
      { ok: boolean; reason: string; grade: number | null } | null
    if (err || !row?.ok || row.grade == null) {
      setMystery((m) => m && {
        ...m,
        error: row?.reason === 'not_ready' ? 'Still with the graders.' : 'Could not fetch that grade.',
      })
      return
    }
    const graded: CardCopy = { ...copy, graded_at: new Date().toISOString(), grade: row.grade }
    // The copy leaves the binder the moment it is graded; patching it now
    // means it is already in the vault behind the pack when the pack closes.
    setPatch((p) => ({ ...p, [copy.id]: graded }))
    setMystery((m) => m && { ...m, copy: graded, grade: row.grade })
    startTransition(() => router.refresh())
  }

  async function sendForCleaning(copy: CardCopy) {
    setCleaning(copy.id); setGradeNote(null)
    const { data, error: err } = await createClient().rpc('submit_for_cleaning', {
      p_user_card_id: copy.id,
    })
    setCleaning(null)
    const row = (Array.isArray(data) ? data[0] : data) as
      { ok: boolean; reason: string; ready_at: string | null } | null
    if (err || !row?.ok) {
      setGradeNote(
        row?.reason === 'insufficient_tokens' ? `Not enough tokens — cleaning costs ${cleaningCost}.`
        : row?.reason === 'already_cleaning' ? 'That copy is already at the cleaners.'
        : row?.reason === 'already_cleaned' ? 'That copy has already been cleaned — each card gets one.'
        : row?.reason === 'not_raw' ? 'Only raw cards can be cleaned.'
        : 'Could not send that card to be cleaned.'
      )
      return
    }
    setPatch((p) => ({
      ...p,
      [copy.id]: {
        cleaning_started_at: new Date().toISOString(), cleaning_ready_at: row.ready_at,
        times_cleaned: (copy.times_cleaned ?? 0) + 1,
      },
    }))
    setGradeNote('Sent to the cleaners.')
    startTransition(() => router.refresh())
  }

  /** Picks a cleaned card up. The result is rolled now, server side. */
  async function collectCleaning(card: CollectionCard, copy: CardCopy) {
    setCleaning(copy.id)
    setCleanResult({ card, before: copy, after: null, outcome: null, improved: 0, error: null })
    const { data, error: err } = await createClient().rpc('collect_cleaning', {
      p_user_card_id: copy.id,
    })
    setCleaning(null)
    const row = (Array.isArray(data) ? data[0] : data) as {
      ok: boolean; reason: string; outcome: 'cleaned' | 'damaged'; improved: number
      corners: number; edges: number; surface: number; border_wear: number
      crease: number; holes: number; rips: number
    } | null
    if (err || !row?.ok) {
      setCleanResult((r) => r && {
        ...r,
        error: row?.reason === 'not_ready' ? 'Still at the cleaners.' : 'Could not pick that card up.',
      })
      return
    }
    const after: CardCopy = {
      ...copy,
      corners: row.corners, edges: row.edges, surface: row.surface, border_wear: row.border_wear,
      crease: row.crease, holes: row.holes, rips: row.rips,
      cleaning_started_at: null, cleaning_ready_at: null,
    }
    setPatch((p) => ({ ...p, [copy.id]: after }))
    setCleanResult((r) => r && { ...r, after, outcome: row.outcome, improved: row.improved })
    startTransition(() => router.refresh())
  }

  /** Sends the four pries; the server says what the slips cost. */
  async function sendCrack(copy: CardCopy, slips: boolean[]): Promise<CrackOutcome | string> {
    const { data, error: err } = await createClient().rpc('crack_slab', {
      p_user_card_id: copy.id, p_slips: slips,
    })
    const row = (Array.isArray(data) ? data[0] : data) as
      (CrackOutcome & { ok: boolean; reason: string }) | null
    if (err || !row?.ok) {
      return row?.reason === 'listed' ? 'That slab is listed for sale.'
        : row?.reason === 'not_graded' ? 'That card is not in a slab any more.'
        : 'Could not crack that slab.'
    }
    return {
      results: row.results, corners: row.corners, edges: row.edges, surface: row.surface,
      border_wear: row.border_wear, crease: row.crease, holes: row.holes, rips: row.rips,
    }
  }

  /** Out of the case and back into its binder, raw. */
  function finishCrack(copy: CardCopy, o: CrackOutcome) {
    const { results: _results, ...condition } = o
    setPatch((p) => ({
      ...p,
      [copy.id]: { ...condition, graded_at: null, grade: null, grading_started_at: null, grading_ready_at: null },
    }))
    setCracking(null)
    setSlabIndex(null)
    startTransition(() => router.refresh())
  }

  return (
    <div className="space-y-5">
      {/* ── The Champion's Emblem, until it's on a shelf ── */}
      {emblem && <EmblemInventory emblem={emblem} />}

      {/* ── Sealed booster boxes ── */}
      {(visibleBoxes.length > 0 || boxNote) && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-semibold text-base">Sealed boxes</h2>
            <span className="font-mono text-[10px] text-muted">
              {visibleBoxes.length} box{visibleBoxes.length === 1 ? '' : 'es'}
            </span>
          </div>
          {boxNote && (
            <p className="text-sm text-signal bg-signal/10 border border-signal/30 rounded-xl px-3 py-2">{boxNote}</p>
          )}
          {visibleBoxes.length > 0 && (
            <ul className="grid grid-cols-2 gap-2">
              {visibleBoxes.map((b) => (
                <li key={b.id} className="bg-card border border-card-border rounded-xl p-2 flex flex-col gap-1.5">
                  <div className="w-full aspect-[541/480] rounded-lg bg-paper overflow-hidden flex items-center justify-center">
                    {b.image_url
                      ? <img src={b.image_url} alt="" loading="lazy" className="w-full h-full object-contain" />
                      : <span className="text-xs text-muted">{b.name}</span>}
                  </div>
                  <p className="text-xs font-semibold leading-tight truncate">{b.name}</p>
                  <p className="text-[10px] text-muted leading-tight">
                    {b.packs} packs, sealed · sell it or put it on your shelf
                  </p>
                  <button
                    onClick={() => openBox(b)}
                    disabled={opening}
                    className={`min-h-9 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${
                      confirmBox === b.id ? 'bg-red-600 text-white' : 'border border-card-border text-ink hover:bg-paper'
                    }`}
                  >
                    {confirmBox === b.id ? `Open it? ${b.packs} packs, can't reseal` : 'Open box'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ── Unopened packs ── */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display font-semibold text-base">Unopened</h2>
          <span className="font-mono text-[10px] text-muted">
            {visiblePacks.length} pack{visiblePacks.length === 1 ? '' : 's'}
          </span>
        </div>

        {error && (
          <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">{error}</p>
        )}

        {visiblePacks.length === 0 ? (
          <p className="text-sm text-muted">
            No unopened packs. Buy some from the machine.
          </p>
        ) : (
          <ul className="space-y-2">
            {packSets.map((g) => {
              const open = packSetOpen(g.key)
              const era = g.set_code ? eraOf(g.set_code) : null
              return (
                <li key={g.key} className="bg-card border border-card-border rounded-xl">
                  <button
                    onClick={() => togglePackSet(g.key)}
                    aria-expanded={open}
                    className="w-full flex items-center gap-3 p-2.5 text-left"
                  >
                    {/* A little fan of the set's wrappers. */}
                    <span className="relative w-12 h-14 shrink-0" aria-hidden>
                      {g.stacks.slice(0, 3).map((s, i, all) => (
                        <img key={s.art} src={s.art} alt="" loading="lazy"
                          className="absolute inset-y-0 left-1/2 w-8 h-full object-contain drop-shadow-sm"
                          style={{ transform: `translateX(-50%) rotate(${(i - (all.length - 1) / 2) * 12}deg)`, zIndex: i === Math.floor(all.length / 2) ? 2 : 1 }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug truncate">{g.set_name}</span>
                      <span className="block font-mono text-[10px] text-muted truncate">
                        {era ? `${era.name} · ` : ''}{g.stacks.length > 1 ? `${g.stacks.length} wrappers` : g.stacks[0].pack_name}
                      </span>
                    </span>
                    <span className="shrink-0 min-w-[1.5rem] rounded-full bg-signal text-white text-[11px] font-bold text-center px-1.5 py-0.5">{g.count}</span>
                    <svg className={`w-4 h-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {open && (
          <ul className="grid grid-cols-3 gap-2 px-2.5 pb-2.5">
            {g.stacks.map((s) => (
              <li key={s.art}>
                <button
                  onClick={() => setOpenStack(s.art)}
                  className="w-full bg-card border border-card-border rounded-xl p-2 flex flex-col gap-1.5 transition-transform hover:-translate-y-0.5"
                  aria-label={`${s.set_name} ${s.pack_name}, ${s.packs.length} sealed pack${
                    s.packs.length === 1 ? '' : 's'}. Opens the stack.`}
                >
                  {/* The pile is drawn inside one fixed box: the leaves peek
                      down and right, and the top pack is inset by exactly as
                      much, so nothing escapes the tile and lands on the label
                      underneath. A lone pack uses the whole box. */}
                  <div className="relative w-full aspect-[2/3]">
                    {s.packs.length > 2 && (
                      <div className="absolute left-2 top-2 right-0 bottom-0 rounded bg-paper border border-card-border" />
                    )}
                    {s.packs.length > 1 && (
                      <div className="absolute left-1 top-1 right-1 bottom-1 rounded bg-paper border border-card-border" />
                    )}
                    {/* The inset goes on a wrapper, not the image. An img is
                        a replaced element with height:auto from preflight, so
                        insetting it directly sizes it from its own ratio and
                        it runs past the box onto the label. */}
                    <div className={`absolute inset-0 ${s.packs.length > 1 ? 'pr-2 pb-2' : ''}`}>
                      <img
                        src={s.art} alt="" loading="lazy"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    {s.packs.length > 1 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[1.25rem] rounded-full bg-signal text-white text-[10px] font-bold text-center px-1 py-0.5 shadow">
                        {s.packs.length}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-muted text-center truncate">{s.pack_name}</p>
                </button>
              </li>
            ))}
          </ul>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ── At the graders ── */}
      {atGraders.length > 0 && (
        <section id="graders" className="space-y-2 scroll-mt-16">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-semibold text-base">At the graders</h2>
            <span className="font-mono text-[10px] text-muted">
              {readyCount > 0
                ? <span className="text-amber-600 font-semibold">{readyCount} ready to reveal</span>
                : `${atGraders.length} with WAPC`}
            </span>
          </div>

          <ul className="space-y-1.5">
            {atGraders.map(({ card, copy, ready }) => {
              const busy = grading === copy.id
              const pct = Math.round(gradingProgress(copy, now) * 100)
              return (
                <li key={copy.id}>
                  <button
                    onClick={() => (ready ? collectGrade(card, copy) : setCheckOn({ card, copy }))}
                    disabled={busy}
                    className={`w-full flex items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                      ready
                        ? 'border-amber-400/70 bg-amber-400/10 hover:bg-amber-400/15 shadow-[0_0_0_1px_rgba(251,191,36,0.25),0_0_18px_rgba(251,191,36,0.25)]'
                        : 'border-card-border bg-card hover:border-ink/20'
                    }`}
                    aria-label={ready
                      ? `${card.name} is back from grading. Reveal the grade.`
                      : `${card.name}, at the graders, back in ${copy.grading_ready_at ? waitLabel(copy.grading_ready_at) : 'a while'}.`}
                  >
                    <div className="relative w-11 shrink-0">
                      <ConditionedCard
                        src={card.image_url} alt="" condition={copy} rarity={card.rarity}
                        className={`w-full aspect-[245/342] rounded ${ready ? '' : 'opacity-80'}`}
                      />
                      {/* Sealed until it is back: the grade is the surprise. */}
                      <span className={`absolute -bottom-1 -right-1 rounded-full text-[10px] font-bold px-1.5 py-0.5 shadow ${
                        ready ? 'bg-amber-400 text-ink gr-ready-pip' : 'bg-ink text-white'
                      }`}>?</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{card.name}</p>
                      {ready ? (
                        <p className="text-xs text-amber-600 font-medium">Back from WAPC — ready to reveal</p>
                      ) : (
                        <>
                          <p className="font-mono text-[10px] text-muted">
                            Back in {copy.grading_ready_at ? waitLabel(copy.grading_ready_at) : '…'}
                          </p>
                          <div className="mt-1 h-1 rounded-full bg-card-border overflow-hidden">
                            <div className="h-full rounded-full bg-signal/70" style={{ width: `${pct}%` }} />
                          </div>
                        </>
                      )}
                    </div>

                    {ready ? (
                      <span className="shrink-0 rounded-lg bg-amber-400 text-ink text-xs font-bold px-3 py-1.5 gr-ready-cta">
                        {busy ? '…' : 'Reveal'}
                      </span>
                    ) : (
                      <svg className="w-4 h-4 text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>

          <style>{`
            @keyframes grPip { 0%,100% { transform: scale(1) } 50% { transform: scale(1.25) } }
            @keyframes grCta { 0%,100% { box-shadow: 0 0 0 0 rgba(251,191,36,0.6) } 70% { box-shadow: 0 0 0 7px rgba(251,191,36,0) } }
            .gr-ready-pip { animation: grPip 1.1s ease-in-out infinite; }
            .gr-ready-cta { animation: grCta 1.6s ease-out infinite; }
            @media (prefers-reduced-motion: reduce) { .gr-ready-pip, .gr-ready-cta { animation: none; } }
          `}</style>
        </section>
      )}

      {/* ── At the cleaners ── */}
      {atCleaners.length > 0 && (
        <section id="cleaners" className="space-y-2 scroll-mt-16">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-semibold text-base">At the cleaners</h2>
            <span className="font-mono text-[10px] text-muted">
              {cleanReadyCount > 0
                ? <span className="text-sky-600 font-semibold">{cleanReadyCount} ready to pick up</span>
                : `${atCleaners.length} away`}
            </span>
          </div>

          <ul className="space-y-1.5">
            {atCleaners.map(({ card, copy, ready }) => {
              const busy = cleaning === copy.id
              const pct = Math.round(cleaningProgress(copy, now) * 100)
              const body = (
                <>
                  <div className="relative w-11 shrink-0">
                    <ConditionedCard
                      src={card.image_url} alt="" condition={copy} rarity={card.rarity}
                      className={`w-full aspect-[245/342] rounded ${ready ? '' : 'opacity-70'}`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{card.name}</p>
                    {ready ? (
                      <p className="text-xs text-sky-600 font-medium">Back from the cleaners</p>
                    ) : (
                      <>
                        <p className="font-mono text-[10px] text-muted">
                          Back in {copy.cleaning_ready_at ? waitLabel(copy.cleaning_ready_at) : '…'}
                        </p>
                        <div className="mt-1 h-1 rounded-full bg-card-border overflow-hidden">
                          <div className="h-full rounded-full bg-sky-400/80" style={{ width: `${pct}%` }} />
                        </div>
                      </>
                    )}
                  </div>
                  {ready && (
                    <span className="shrink-0 rounded-lg bg-sky-400 text-ink text-xs font-bold px-3 py-1.5">
                      {busy ? '…' : 'Pick up'}
                    </span>
                  )}
                </>
              )
              return (
                <li key={copy.id}>
                  {ready ? (
                    <button
                      onClick={() => collectCleaning(card, copy)}
                      disabled={busy}
                      className="w-full flex items-center gap-3 rounded-xl border border-sky-400/60 bg-sky-400/10 hover:bg-sky-400/15 p-2 text-left transition-colors"
                      aria-label={`${card.name} is back from the cleaners. See how it came out.`}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl border border-card-border bg-card p-2">
                      {body}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* ── Raffle tickets ── */}
      {tickets.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-semibold text-base">Raffle Tickets</h2>
            <span className="font-mono text-[10px] text-muted">
              {tickets.reduce((n, t) => n + t.copies, 0)} held
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {tickets.map((t) => {
              const colour = TICKET_RARITY_COLOR[t.rarity] ?? TICKET_RARITY_COLOR.common
              return (
                <li
                  key={t.ticket_id}
                  className="relative bg-card rounded-xl p-2 flex gap-2 items-center"
                  style={{ border: `2px solid ${colour}` }}
                >
                  {t.image_url ? (
                    <img src={t.image_url} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0"
                      style={{ backgroundColor: `${colour}22` }}
                    >
                      🎟️
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{t.name}</p>
                    <p className="font-mono text-[10px] uppercase tracking-wide" style={{ color: colour }}>
                      {t.rarity}
                    </p>
                  </div>
                  {t.copies > 1 && (
                    <span
                      className="shrink-0 rounded-full text-white text-[10px] font-bold px-1.5"
                      style={{ backgroundColor: colour }}
                    >
                      ×{t.copies}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* ── Battle bag ── Held for the battle game; nothing uses them yet. */}
      {items.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-semibold text-base">Battle Bag</h2>
            <span className="font-mono text-[10px] text-muted">
              {items.reduce((n, i) => n + i.qty, 0)} items
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-2">
            {items.map((i) => (
              <li key={i.key} className="bg-card border border-card-border rounded-xl p-2 flex gap-2 items-center">
                <SupplyIcon supplyKey={i.key} className="w-9 h-9 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{i.name}</p>
                  {i.description && <p className="text-[10px] text-muted truncate">{i.description}</p>}
                </div>
                <span className="shrink-0 font-mono text-xs font-bold">×{i.qty}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-muted">For battles, coming soon. Bundles land here as their separate items.</p>
        </section>
      )}

      {/* ── Collection ── */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display font-semibold text-base">Collection</h2>
          <span className="font-mono text-[10px] text-muted">
            {uniqueCards}/{allTotal} unique · {totalCards} cards
          </span>
        </div>

        {/* Pokémon or One Piece: each game's binders and vault on their own. */}
        {openBinder === null && games.length > 1 && (
          <div className="flex rounded-xl border border-card-border p-0.5 bg-card" role="tablist" aria-label="Card game">
            {games.map((g) => (
              <button
                key={g.id}
                role="tab"
                aria-selected={game === g.id}
                onClick={() => setGame(g.id)}
                className={`flex-1 text-sm font-semibold rounded-[10px] px-3 py-1.5 transition-colors ${
                  game === g.id ? 'bg-ink text-white' : 'text-muted hover:text-ink'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}

        {/* Raw cards live in binders, graded ones in the vault - the two do
            not mix, so they get their own shelves rather than a filter. */}
        {openBinder === null && (
          <div className="flex gap-1.5">
            {([['binders', 'Binders'], ['vault', 'Vault']] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setShelf(k)}
                className={`text-xs font-medium rounded-lg px-3 py-1.5 transition-colors ${
                  shelf === k
                    ? 'bg-ink text-white'
                    : 'border border-card-border text-muted hover:text-ink'
                }`}
                aria-pressed={shelf === k}
              >
                {label}
                {k === 'vault' && gameSlabs.length > 0 && (
                  <span className={shelf === k ? 'text-white/60' : 'text-muted'}> · {gameSlabs.length}</span>
                )}
              </button>
            ))}
            {/* The LCS buys your unwanted raw cards for a little token each. */}
            {totalCards > 0 && (
              <button
                onClick={() => setLcsOpen(true)}
                className="ml-auto text-xs font-medium rounded-lg px-3 py-1.5 border border-card-border text-muted hover:text-ink transition-colors"
              >
                🏪 Sell to LCS
              </button>
            )}
          </div>
        )}

        {openBinder === null && shelf === 'vault' ? (
          /* ── The vault ── */
          gameSlabs.length === 0 ? (
            <p className="text-sm text-muted">
              Nothing graded yet. Open a card in a binder and send it off.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              {gameSlabs.map(({ card, copy, i }) => (
                <button
                  key={copy.id}
                  onClick={() => setSlabIndex(i)}
                  className="block w-full transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded-[6%]"
                  aria-label={`${card.name}, graded ${copy.grade}`}
                >
                  <Slab
                    condition={copy}
                    grade={copy.grade!}
                    src={card.image_url}
                    alt={card.name}
                    name={card.name}
                    number={card.number}
                    setCode={card.set_code}
                    setName={setTotals.find((s) => s.set_code === card.set_code)?.set_name ?? card.set_code}
                  />
                </button>
              ))}
            </div>
          )
        ) : openBinder === null ? (
          /* ── The shelf ── */
          uniqueCards === 0 && visiblePacks.length === 0 ? (
            <p className="text-sm text-muted">Nothing collected yet. Open a pack to start.</p>
          ) : (
            <div className="space-y-3 pt-1">
              {shelves.map(({ era, sets }) => (
                <EraShelf key={era.id} name={era.name} sub={era.sub} sets={sets}
                  owned={(code) => bySet.get(code)?.length ?? 0} onOpen={() => setEraOpen(era.id)} />
              ))}
            </div>
          )
        ) : (
          /* ── An open binder ── */
          (() => {
            const s = setTotals.find((t) => t.set_code === openBinder)
            const cards = binderCards
            const theme = BINDERS[openBinder] ?? DEFAULT_BINDER
            // Filtered, a pocket binder lays out what matched, without its empty pockets and pages.
            const pockets = filtering ? undefined : theme.pockets
            // The chips offer only what this binder holds, each with how many of its cards it has.
            const rarities = [...new Set(cards.map((c) => c.rarity))]
              .sort((a, b) => RARITY_ORDER.indexOf(a) - RARITY_ORDER.indexOf(b))
            const typeRank = (t: string) => { const i = TYPE_ORDER.indexOf(t); return i < 0 ? TYPE_ORDER.length : i }
            const types = [...new Set(cards.flatMap(typeKeys))].sort((a, b) => typeRank(a) - typeRank(b) || a.localeCompare(b))
            const count = (f: Partial<BinderFilter>) => cards.filter((c) => cardMatches(c, { ...NO_FILTER, ...f })).length
            const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
            const active = (filter.cleaned === 'any' ? 0 : 1) + filter.rarity.length + filter.type.length
            const chip = (key: string, on: boolean, n: number, onClick: () => void, label: ReactNode) => (
              <button
                key={key}
                onClick={onClick}
                disabled={!on && n === 0}
                aria-pressed={on}
                className={`flex items-center gap-1.5 text-xs font-medium rounded-full border px-2.5 py-1 transition-colors disabled:opacity-40 ${
                  on ? 'bg-ink border-ink text-white' : 'border-card-border text-muted enabled:hover:text-ink'
                }`}
              >
                {label}
                <span className={`font-mono text-[10px] ${on ? 'text-white/60' : 'text-muted/70'}`}>{n}</span>
              </button>
            )
            const group = (label: string, chips: ReactNode) => (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted mb-1.5">{label}</p>
                <div className="flex flex-wrap gap-1.5">{chips}</div>
              </div>
            )
            return (
              <div className="space-y-2">
                <button
                  // Back to its era's shelf, open, to choose another binder there (or close it for every shelf).
                  onClick={() => { const era = eraOf(openBinder).id; setOpenBinder(null); setEraOpen(era) }}
                  className="flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                  Back to shelf
                </button>

                <div
                  className="rounded-xl px-3 py-2 flex items-baseline justify-between gap-2"
                  style={{ background: theme.body }}
                >
                  <p className="font-display font-semibold text-sm text-white">{s?.set_name ?? openBinder}</p>
                  <p className="font-mono text-[10px]" style={{ color: theme.foil }}>
                    {cards.length}/{s?.total ?? 0}
                  </p>
                </div>

                {cards.length > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => setFilterOpen((o) => !o)}
                      aria-expanded={filterOpen}
                      className={`flex items-center gap-1.5 text-xs font-medium rounded-lg border px-3 py-1.5 transition-colors ${
                        filterOpen ? 'border-ink text-ink' : 'border-card-border text-muted hover:text-ink'
                      }`}
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M7 12h10M10 18h4" />
                      </svg>
                      Filter
                      {active > 0 && (
                        <span className="rounded-full bg-ink text-white font-mono text-[10px] leading-none px-1.5 py-0.5">{active}</span>
                      )}
                    </button>
                    {filtering && (
                      <p className="text-[11px] text-muted">
                        Showing {shownCards.length} of {cards.length}
                        <span aria-hidden> · </span>
                        <button onClick={() => setFilter(NO_FILTER)} className="font-medium text-ink underline underline-offset-2">
                          Clear
                        </button>
                      </p>
                    )}
                  </div>
                )}

                {cards.length > 0 && filterOpen && (
                  <div className="rounded-xl border border-card-border bg-paper/60 p-3 space-y-3">
                    {group('Cleaning', [
                      chip('cleaned', filter.cleaned === 'cleaned', count({ cleaned: 'cleaned' }),
                        () => setFilter((f) => ({ ...f, cleaned: f.cleaned === 'cleaned' ? 'any' : 'cleaned' })), 'Cleaned'),
                      chip('not', filter.cleaned === 'not', count({ cleaned: 'not' }),
                        () => setFilter((f) => ({ ...f, cleaned: f.cleaned === 'not' ? 'any' : 'not' })), 'Not cleaned'),
                    ])}
                    {group('Rarity', rarities.map((r) =>
                      chip(r, filter.rarity.includes(r), count({ rarity: [r] }),
                        () => setFilter((f) => ({ ...f, rarity: toggle(f.rarity, r) })), rarityName(r, openBinder))))}
                    {/* One Piece cards have no Pokemon types; nor does any card before v133. */}
                    {types.length > 0 && group('Card type', types.map((t) =>
                      chip(t, filter.type.includes(t), count({ type: [t] }),
                        () => setFilter((f) => ({ ...f, type: toggle(f.type, t) })), (
                          <>
                            <span className="w-2 h-2 rounded-full ring-1 ring-zinc-400/60" style={{ background: TYPE_DOTS[t] ?? '#a1a1aa' }} aria-hidden />
                            {t}
                          </>
                        ))))}
                  </div>
                )}

                {cards.length === 0 && !theme.pockets ? (
                  <p className="text-sm text-muted py-4 text-center">
                    This binder is empty. Open a {s?.set_name} pack to fill it.
                  </p>
                ) : filtering && shownCards.length === 0 ? (
                  <p className="text-sm text-muted py-4 text-center">
                    No cards here match.{' '}
                    <button onClick={() => setFilter(NO_FILTER)} className="font-medium text-ink underline underline-offset-2">
                      Clear the filters
                    </button>
                  </p>
                ) : (
                  <div className={`grid gap-1.5 ${theme.pockets ? 'grid-cols-3' : 'grid-cols-4'}`}>
                    {(pockets
                      ? Array.from({ length: pockets.count }, (_, n) => cards.find((x) => x.number === String(n + 1)) ?? n + 1)
                      : shownCards
                    ).map((c, slot) => {
                      // A pocket binder starts a new page every `page` pockets.
                      const pageBreak = pockets && slot > 0 && slot % pockets.page === 0
                        ? <div key={`page-${slot}`} className="col-span-3 h-px my-1.5" style={{ background: `${theme.foil}66` }} aria-hidden /> : null
                      if (typeof c === 'number') return [pageBreak, (
                        <div key={`empty-${c}`} className="w-full aspect-[245/342] rounded border border-dashed border-card-border bg-paper/60 flex items-center justify-center"
                             aria-label={`Pocket ${c}: not collected yet`}>
                          <span className="font-mono text-[10px] text-muted">#{c}</span>
                        </div>
                      )]
                      return [pageBreak, (
                      <div key={c.card_id} className="relative">
                        <button
                          onClick={() => openZoom(c)}
                          disabled={c.raw.length === 0}
                          className="block w-full rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-default"
                          aria-label={c.raw.length === 0
                            ? `${c.name}${rarityLabel(c.rarity, c.set_code)}, in the vault`
                            : `Enlarge ${c.name}${rarityLabel(c.rarity, c.set_code)}`}
                        >
                          {c.raw.length > 0 ? (
                            /* The first copy stands in for the stack, so the
                               slot shows a card actually owned rather than
                               pristine catalogue art. Filtered by cleaning,
                               the first copy that matched. */
                            <ConditionedCard
                              src={c.image_url}
                              alt={c.name}
                              condition={c.raw[firstCopy(c)]}
                              rarity={c.rarity}
                              className={`w-full aspect-[245/342] rounded ${rarityRing(c.rarity)}`}
                            />
                          ) : (
                            /* Every copy slabbed: the slot stays filled so the
                               set still reads as complete, and says where the
                               card went. */
                            <div className="w-full aspect-[245/342] rounded border border-dashed border-card-border bg-paper flex flex-col items-center justify-center gap-1 px-1">
                              <svg className="w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24"
                                   stroke="currentColor" strokeWidth={1.5}>
                                <rect x="5" y="3" width="14" height="18" rx="2" />
                                <path d="M8 7h8" strokeLinecap="round" />
                              </svg>
                              <span className="font-mono text-[10px] text-muted text-center leading-tight">
                                in vault
                              </span>
                            </div>
                          )}
                        </button>
                        {/* Also on an "in vault" slot: that placeholder shows
                            no art and no name, so holo and plain prints of the
                            same card would otherwise be identical boxes. */}
                        <HoloMark rarity={c.rarity} setCode={c.set_code} />
                        {c.raw.length > 1 && (
                          <span className="pointer-events-none absolute -top-1 -right-1 rounded-full bg-ink text-white text-[10px] font-bold px-1.5 py-0.5 shadow">
                            ×{c.raw.length}
                          </span>
                        )}
                        {c.slabbed > 0 && c.raw.length > 0 && (
                          <span className="pointer-events-none absolute -bottom-1 -right-1 rounded-full bg-amber-400 text-ink text-[10px] font-bold px-1.5 py-0.5 shadow">
                            {c.slabbed}★
                          </span>
                        )}
                      </div>
                      )]
                    })}
                  </div>
                )}
              </div>
            )
          })()
        )}
      </section>

      {/* ── Enlarged card ── */}
      {zoomIndex !== null && zoomCards[zoomIndex]?.raw.length > 0 && (() => {
        const c = zoomCards[zoomIndex]
        const first = zoomIndex === 0
        const last = zoomIndex === zoomCards.length - 1
        // copyIndex can outrun the stack when the arrows move to a card with
        // fewer copies, so clamp rather than trusting it.
        const ci = Math.min(copyIndex, c.raw.length - 1)
        const copy = c.raw[ci]
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4 gap-3"
            onClick={() => setZoomIndex(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`${c.name}, enlarged`}
          >
            <button
              onClick={() => setZoomIndex(null)}
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
              aria-label="Close"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {/* Arrows sit at the overlay edges rather than inline, so they do
                not squeeze the card on a narrow screen. */}
            <button
              onClick={(e) => { e.stopPropagation(); stepZoom(-1) }}
              disabled={first}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center disabled:opacity-20 hover:bg-white/20 transition-colors"
              aria-label="Previous card"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            {/* Capped near the source resolution (245px wide), so enlarging
                does not just magnify compression artefacts. */}
            <div onClick={(e) => e.stopPropagation()}>
              <ConditionedCard
                src={c.image_url}
                alt={c.name}
                condition={copy}
                rarity={c.rarity}
                detail="full"
                className={`w-[min(72vw,330px)] aspect-[245/342] rounded-lg ${rarityRing(c.rarity)}`}
              />
            </div>

            <button
              onClick={(e) => { e.stopPropagation(); stepZoom(1) }}
              disabled={last}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center disabled:opacity-20 hover:bg-white/20 transition-colors"
              aria-label="Next card"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>

            <div className="text-center" onClick={(e) => e.stopPropagation()}>
              <p className="text-white font-semibold text-sm">{c.name}</p>
              <p className={`text-xs font-medium ${
                c.rarity === 'H' ? 'text-amber-300' : c.rarity === 'S' ? 'text-fuchsia-300' : c.rarity === 'P' ? 'text-sky-300' : c.rarity === 'V' ? 'text-slate-200' : 'text-white/50'
              }`}>
                {rarityName(c.rarity, c.set_code)} · #{c.number}
              </p>
              {/* Damage you can see is said in words - the numbers behind
                  ordinary wear stay sealed until grading. */}
              {damageNotes(copy).length > 0 && (
                <p className="font-mono text-[10px] text-red-300/80 mt-0.5">{damageNotes(copy).join(' · ')}</p>
              )}

              {/* Each copy is its own object, so switching between them is
                  switching card, not just incrementing a counter. */}
              {c.raw.length > 1 && (
                <div className="flex items-center justify-center flex-wrap gap-2 mt-2.5">
                  {c.raw.map((cp, i) => {
                    const g = gradeState(cp)
                    return (
                      <button
                        key={cp.id}
                        onClick={() => setCopyIndex(i)}
                        className={`font-mono text-xs rounded-md px-2.5 py-1 min-w-[30px] transition-colors ${
                          i === ci
                            ? 'bg-white text-ink font-bold'
                            : 'bg-white/10 text-white/60 hover:bg-white/20'
                        }`}
                        aria-label={`View copy ${i + 1} of ${c.raw.length}${
                          g === 'graded' ? `, graded ${cp.grade}` : g === 'ready' ? ', grade ready' : ''
                        }`}
                        aria-pressed={i === ci}
                      >
                        {i + 1}
                        {/* A dot so a graded or waiting copy is findable
                            without opening each one in turn. */}
                        {g !== 'ungraded' ? (
                          <span className={`ml-1 inline-block w-1.5 h-1.5 rounded-full align-middle ${
                            // Amber and signal orange are near-identical at
                            // 4px; ready needs action, so it gets its own hue.
                            g === 'graded' ? 'bg-amber-400'
                            : g === 'ready' ? 'bg-emerald-400'
                            : 'bg-white/40'
                          }`} />
                        ) : cleanState(cp) !== 'none' && (
                          <span className={`ml-1 inline-block w-1.5 h-1.5 rounded-full align-middle ${
                            cleanState(cp) === 'back' ? 'bg-sky-300' : 'bg-sky-300/40'
                          }`} />
                        )}
                      </button>
                    )
                  })}
                  <span className="font-mono text-[10px] text-white/35 ml-0.5">
                    {c.raw.length} copies
                  </span>
                </div>
              )}

              {/* Condition is visible on the card itself from the moment it
                  is pulled; the numbers behind it stay sealed until grading
                  comes back. */}
              {(() => {
                const st = gradeState(copy)
                const busy = grading === copy.id
                return (
                  <div className="mt-5">
                    {st === 'graded' && copy.grade != null && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-center gap-2">
                          <span className={`rounded-md px-2 py-0.5 font-display font-bold text-sm ${gradeTone(copy.grade)}`}>
                            {copy.grade}
                          </span>
                          <span className="text-white/80 text-xs font-medium">
                            {GRADE_LABEL[copy.grade] ?? 'Graded'}
                          </span>
                        </div>
                        {/* Unsealed: the numbers behind the wear. */}
                        <div className="grid grid-cols-4 gap-x-2 font-mono text-[10px] text-white/45">
                          <span>CEN {100 - Math.max(Math.abs(copy.center_x), Math.abs(copy.center_y))}</span>
                          <span>COR {copy.corners}</span>
                          <span>EDG {copy.edges}</span>
                          <span>SUR {copy.surface}</span>
                        </div>
                        <div className="font-mono text-[10px] text-white/45">
                          BORDER {copy.border_wear}
                        </div>
                      </div>
                    )}

                    {st === 'ungraded' && cleanState(copy) === 'none' && (
                      <div className="flex flex-col items-center gap-1.5">
                        <button
                          onClick={() => setConfirmGrading({ card: c, copy })}
                          disabled={busy || cleaning === copy.id}
                          className="rounded-lg border border-white/25 text-white/85 text-sm font-medium px-4 py-2 hover:bg-white/10 transition-colors disabled:opacity-40"
                        >
                          {busy ? 'Sending…' : `Send for grading · ${fmt(gradingCost)} token${gradingCost === 1 ? '' : 's'}`}
                        </button>
                        {(copy.times_cleaned ?? 0) > 0 ? (
                          <p className="font-mono text-[10px] text-sky-200/50">Cleaned once already</p>
                        ) : (
                          <button
                            onClick={() => setConfirmCleaning({ card: c, copy })}
                            disabled={busy || cleaning === copy.id}
                            className="rounded-lg border border-sky-300/30 text-sky-100/85 text-xs font-medium px-3.5 py-1.5 hover:bg-sky-300/10 transition-colors disabled:opacity-40"
                          >
                            {cleaning === copy.id ? 'Sending…' : `Get it cleaned · ${fmt(cleaningCost)} token${cleaningCost === 1 ? '' : 's'}`}
                          </button>
                        )}
                      </div>
                    )}

                    {cleanState(copy) === 'away' && copy.cleaning_ready_at && (
                      <p className="font-mono text-[10px] text-sky-200/60">
                        At the cleaners · back in {waitLabel(copy.cleaning_ready_at)}
                      </p>
                    )}

                    {cleanState(copy) === 'back' && (
                      <button
                        onClick={() => collectCleaning(c, copy)}
                        disabled={cleaning === copy.id}
                        className="rounded-lg bg-sky-400 text-ink text-sm font-semibold px-4 py-2 hover:bg-sky-300 transition-colors disabled:opacity-40"
                      >
                        {cleaning === copy.id ? 'Unwrapping…' : 'Back from the cleaners — see it'}
                      </button>
                    )}

                    {st === 'waiting' && copy.grading_ready_at && (
                      <p className="font-mono text-[10px] text-white/45">
                        At the graders · back in {waitLabel(copy.grading_ready_at)}
                      </p>
                    )}

                    {st === 'ready' && (
                      <button
                        onClick={() => collectGrade(c, copy)}
                        disabled={busy}
                        className="rounded-lg bg-signal text-white text-sm font-semibold px-4 py-2 hover:bg-signal/90 transition-colors disabled:opacity-40"
                      >
                        {busy ? 'Opening…' : 'Grade is back — reveal'}
                      </button>
                    )}

                    {st === 'ungraded' && cleanState(copy) === 'none' && (
                      <p className="font-mono text-[10px] text-white/30 mt-1">
                        Grading takes {gradingDays} day{gradingDays === 1 ? '' : 's'} · cleaning {cleaningDays}
                      </p>
                    )}

                    {gradeNote && (
                      <p className="text-[10px] text-amber-300/90 mt-1.5">{gradeNote}</p>
                    )}
                  </div>
                )
              })()}

              <p className="font-mono text-[10px] text-white/35 mt-1.5">
                {zoomIndex + 1} of {zoomCards.length}
              </p>
            </div>
          </div>
        )
      })()}

      {/* ── Enlarged slab ── */}
      {slabIndex !== null && slabs[slabIndex] && (() => {
        const { card, copy } = slabs[slabIndex]
        const setName = setTotals.find((s) => s.set_code === card.set_code)?.set_name ?? card.set_code
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4 gap-3"
            onClick={() => setSlabIndex(null)}
            role="dialog" aria-modal="true" aria-label={`${card.name}, graded ${copy.grade}`}
          >
            <button
              onClick={() => setSlabIndex(null)}
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
              aria-label="Close"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div onClick={(e) => e.stopPropagation()} className="w-[min(78vw,320px)]">
              <Slab
                condition={copy} grade={copy.grade!} src={card.image_url} alt={card.name}
                name={card.name} number={card.number} setCode={card.set_code} setName={setName}
              />
            </div>

            <div className="text-center" onClick={(e) => e.stopPropagation()}>
              <div className="grid grid-cols-4 gap-x-2 font-mono text-[10px] text-white/45">
                <span>CEN {100 - Math.max(Math.abs(copy.center_x), Math.abs(copy.center_y))}</span>
                <span>COR {copy.corners}</span>
                <span>EDG {copy.edges}</span>
                <span>SUR {copy.surface}</span>
              </div>
              <p className="font-mono text-[10px] text-white/45 mt-0.5">BORDER {copy.border_wear}</p>
              {damageNotes(copy).length > 0 && (
                <p className="font-mono text-[10px] text-red-300/80 mt-0.5 uppercase">{damageNotes(copy).join(' · ')}</p>
              )}
              <button
                onClick={() => setConfirmCrack({ card, copy })}
                className="mt-3 rounded-lg border border-white/20 text-white/70 text-xs font-medium px-3.5 py-1.5 hover:bg-white/10 hover:text-white transition-colors"
              >
                Crack the slab
              </button>
              <p className="font-mono text-[10px] text-white/35 mt-1.5">
                {slabIndex + 1} of {slabs.length}
              </p>
            </div>
          </div>
        )
      })()}

      {/* ── An era's shelf, open: choose a binder ── */}
      <Sheet open={!!openShelf && openBinder === null} onClose={() => setEraOpen(null)} title={openShelf?.era.name ?? ''} wide>
        {openShelf && (() => {
          const have = openShelf.sets.reduce((n, s) => n + (bySet.get(s.set_code)?.length ?? 0), 0)
          const total = openShelf.sets.reduce((n, s) => n + s.total, 0)
          return (
            <div className="space-y-3">
              <p className="font-mono text-[10px] text-muted">
                {openShelf.era.sub} · {openShelf.sets.length} binder{openShelf.sets.length === 1 ? '' : 's'} · {have}/{total} cards
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {openShelf.sets.map((s) => (
                  <BinderCover
                    key={s.set_code}
                    setCode={s.set_code}
                    setName={s.set_name}
                    owned={bySet.get(s.set_code)?.length ?? 0}
                    total={s.total}
                    onOpen={() => { setEraOpen(null); setOpenBinder(s.set_code) }}
                  />
                ))}
              </div>
            </div>
          )
        })()}
      </Sheet>

      {/* ── Pick a pack out of the stack ──
          The packs in a stack are interchangeable, so the thing that makes
          choosing one meaningful is how long it has been sitting sealed.
          Oldest first, which is the order they were bought in. */}
      {/* Stands down while a pack is being revealed - it sits above the
          reveal, and coming back to the stack afterwards is what you want
          when you are opening several. */}
      <LcsSheet open={lcsOpen} onClose={() => setLcsOpen(false)} cards={gameCards}
        setNames={Object.fromEntries(setTotals.map((s) => [s.set_code, s.set_name]))} />

      <Sheet open={!!pickingFrom && !reveal} onClose={() => setOpenStack(null)} title={pickingFrom?.set_name ?? ''}
        header={pickingFrom && (
          <div className="min-w-0">
            <p className="font-display font-bold text-base truncate">{pickingFrom.set_name}</p>
            <p className="font-mono text-[11px] text-muted">{pickingFrom.pack_name} · {pickingFrom.packs.length} sealed</p>
          </div>
        )}
        footer={<p className="text-xs text-muted leading-snug">{opening ? 'Opening…' : 'Tap a pack to open it. Sealed packs can be sold; opened ones cannot.'}</p>}>
        {pickingFrom && (
            <div>
              <ul className="grid grid-cols-3 gap-2">
                {pickingFrom.packs.map((p, i) => (
                  <li key={p.id}>
                    <button
                      onClick={() => openPack(p.id)}
                      disabled={opening}
                      className="w-full rounded-lg border border-card-border p-1.5 space-y-1 transition-transform hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                      aria-label={`Open pack ${i + 1} of ${pickingFrom.packs.length}, held ${heldFor(p.acquired_at)}`}
                    >
                      <img
                        src={p.image_url} alt="" loading="lazy"
                        className="w-full aspect-[2/3] object-contain"
                      />
                      <p className="font-mono text-[10px] text-muted text-center truncate">
                        {heldFor(p.acquired_at)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
        )}
      </Sheet>

      {/* ── Confirm before posting a card off ── */}
      {confirmGrading && (() => {
        const { card, copy } = confirmGrading
        const busy = grading === copy.id
        return (
          <Sheet open onClose={() => { if (!busy) setConfirmGrading(null) }} title={`Send ${card.name} for grading?`}>
            <div className="space-y-3">

              <p className="text-sm text-muted leading-snug">
                This is like dropping the card in a mailbox. Once it is posted you cannot cancel,
                recall it, or change your mind.
              </p>

              <ul className="text-sm text-muted space-y-1.5">
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">{fmt(gradingCost)}</span>
                  <span>token{gradingCost === 1 ? '' : 's'} charged now, and not refunded.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">{gradingDays}</span>
                  <span>
                    day{gradingDays === 1 ? '' : 's'} away. It leaves your binder for the whole
                    wait and you cannot open or trade it.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">★</span>
                  <span>
                    The grade is whatever the card already is — grading reveals its condition, it
                    does not improve it.
                  </span>
                </li>
              </ul>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setConfirmGrading(null)}
                  disabled={busy}
                  className="flex-1 rounded-xl border border-card-border text-sm font-medium py-2.5 text-muted hover:text-ink transition-colors disabled:opacity-40"
                >
                  Keep it
                </button>
                <button
                  onClick={async () => {
                    const target = confirmGrading
                    setConfirmGrading(null)
                    await sendForGrading(target.copy)
                  }}
                  disabled={busy}
                  className="flex-1 rounded-xl bg-signal text-white text-sm font-semibold py-2.5 hover:bg-signal/90 transition-colors disabled:opacity-40"
                >
                  {busy ? 'Posting…' : 'Post it'}
                </button>
              </div>
            </div>
          </Sheet>
        )
      })()}

      {/* ── Confirm before sending a card to be cleaned ── */}
      {confirmCleaning && (() => {
        const { card, copy } = confirmCleaning
        const busy = cleaning === copy.id
        return (
          <Sheet open onClose={() => { if (!busy) setConfirmCleaning(null) }} title={`Get ${card.name} cleaned?`}>
            <div className="space-y-3">
              <ul className="text-sm text-muted space-y-1.5">
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">{fmt(cleaningCost)}</span>
                  <span>token{cleaningCost === 1 ? '' : 's'} charged now, and not refunded.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">{cleaningDays}</span>
                  <span>
                    day{cleaningDays === 1 ? '' : 's'} away. You cannot trade, list, grade or
                    shelve it until it is back.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">✦</span>
                  <span>
                    Takes 10–30% of the wear off its corners, edges, surface and border, and may
                    press out a light crease or flatten a bad one. Centering, holes and tears stay
                    as they are.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">1</span>
                  <span>clean per card, ever. It stays with the card if you sell or trade it.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-red-500 font-semibold shrink-0">!</span>
                  <span>About one clean in 33 goes wrong and scratches the card up instead.</span>
                </li>
              </ul>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setConfirmCleaning(null)}
                  disabled={busy}
                  className="flex-1 rounded-xl border border-card-border text-sm font-medium py-2.5 text-muted hover:text-ink transition-colors disabled:opacity-40"
                >
                  Keep it
                </button>
                <button
                  onClick={async () => {
                    const target = confirmCleaning
                    setConfirmCleaning(null)
                    await sendForCleaning(target.copy)
                  }}
                  disabled={busy}
                  className="flex-1 rounded-xl bg-sky-500 text-white text-sm font-semibold py-2.5 hover:bg-sky-500/90 transition-colors disabled:opacity-40"
                >
                  {busy ? 'Sending…' : 'Send it'}
                </button>
              </div>
            </div>
          </Sheet>
        )
      })()}

      {/* ── Confirm before cracking a slab ── */}
      {confirmCrack && (() => {
        const { card, copy } = confirmCrack
        return (
          <Sheet open onClose={() => setConfirmCrack(null)} title={`Crack open the ${copy.grade} ${card.name}?`}>
            <div className="space-y-3">
              <ul className="text-sm text-muted space-y-1.5">
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">★</span>
                  <span>The grade is gone for good, and so is the grading fee. It goes back in the binder raw.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-ink font-semibold shrink-0">4</span>
                  <span>corners to pry, one at a time. Tap when the needle is in the green.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-red-500 font-semibold shrink-0">!</span>
                  <span>
                    A slip can ding a corner, tear it off, or put the tool through the card.
                    Often it does nothing at all.
                  </span>
                </li>
              </ul>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setConfirmCrack(null)}
                  className="flex-1 rounded-xl border border-card-border text-sm font-medium py-2.5 text-muted hover:text-ink transition-colors"
                >
                  Leave it slabbed
                </button>
                <button
                  onClick={() => { setCracking(confirmCrack); setConfirmCrack(null) }}
                  className="flex-1 rounded-xl bg-amber-400 text-ink text-sm font-bold py-2.5 hover:bg-amber-300 transition-colors"
                >
                  Crack it
                </button>
              </div>
            </div>
          </Sheet>
        )
      })()}

      {cracking && (
        <CrackSlab
          card={cracking.card}
          condition={cracking.copy}
          grade={cracking.copy.grade ?? 0}
          setName={setTotals.find((s) => s.set_code === cracking.card.set_code)?.set_name ?? cracking.card.set_code}
          onCrack={(slips) => sendCrack(cracking.copy, slips)}
          onDone={(o) => finishCrack(cracking.copy, o)}
          onClose={() => setCracking(null)}
        />
      )}

      {cleanResult && (
        <CleaningResult
          card={cleanResult.card}
          before={cleanResult.before}
          after={cleanResult.after}
          outcome={cleanResult.outcome}
          improved={cleanResult.improved}
          pending={cleaning === cleanResult.before.id}
          error={cleanResult.error}
          onDone={() => setCleanResult(null)}
        />
      )}

      {/* ── A grade coming back ── */}
      {/* ── Checking on a card that is not back yet ── */}
      {checkOn && (() => {
        const { card, copy } = checkOn
        const pct = Math.round(gradingProgress(copy, now) * 100)
        const due = copy.grading_ready_at ? new Date(copy.grading_ready_at) : null
        return (
          <Sheet open onClose={() => setCheckOn(null)} title={card.name}
            header={(
              <div className="min-w-0">
                <p className="font-display font-bold text-base truncate">{card.name}</p>
                <p className="font-mono text-[11px] text-muted">With WAPC Authentication</p>
              </div>
            )}>
            <div className="space-y-3">

              <div className="w-[min(46vw,170px)] mx-auto">
                <ConditionedCard
                  src={card.image_url} alt={card.name} condition={copy} rarity={card.rarity}
                  detail="full" className="w-full aspect-[245/342] rounded-lg"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between font-mono text-[10px] text-muted">
                  <span>Sent {copy.grading_started_at
                    ? new Date(copy.grading_started_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                    : ''}</span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-card-border overflow-hidden">
                  <div className="h-full rounded-full bg-signal" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-sm">
                  Back in <span className="font-semibold">{copy.grading_ready_at ? waitLabel(copy.grading_ready_at) : '…'}</span>
                  {due && (
                    <span className="text-muted">
                      {' '}· {due.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                      {' '}{due.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted leading-snug">
                  It comes back sealed. The bell lights up when it is ready to rip open.
                </p>
              </div>
            </div>
          </Sheet>
        )
      })()}

      {mystery && (
        <MysteryPackReveal
          card={mystery.card}
          condition={mystery.copy}
          grade={mystery.grade}
          error={mystery.error}
          setName={setTotals.find((s) => s.set_code === mystery.card.set_code)?.set_name
            ?? mystery.card.set_code}
          onDone={() => {
            setMystery(null); setZoomIndex(null); setOpenBinder(null); setShelf('vault')
          }}
          onClose={() => setMystery(null)}
        />
      )}

      {/* ── Reveal overlay ── */}
      {/* An opaque stage with a spotlight on it. At 85% black the collection
          showed through behind the first few cards, and the counter sat on
          top of text from the page underneath. The vignette below closes in
          around this spotlight as the camera pushes. */}
      {reveal && (
        <div
          className="fixed inset-0 z-50 overflow-hidden flex flex-col items-center justify-center p-4 gap-4"
          // A god pack opens in gold rather than the usual night blue.
          style={{
            background: godPack
              ? 'radial-gradient(circle at 50% 44%, #4a3407 0%, #1c1404 40%, #060401 72%)'
              : 'radial-gradient(circle at 50% 44%, #1e293b 0%, #0b1220 38%, #03050a 70%)',
          }}
        >
          {godPack && (
            <style>{`
              @keyframes vmGod { 0% { background-position: 0% 50% } 100% { background-position: 200% 50% } }
              .vm-god {
                background: linear-gradient(90deg, #fde68a, #fff7d6, #f59e0b, #fde68a, #fff7d6);
                background-size: 200% 100%;
                -webkit-background-clip: text; background-clip: text; color: transparent;
                animation: vmGod 2.4s linear infinite;
              }
              @media (prefers-reduced-motion: reduce) { .vm-god { animation: none; } }
            `}</style>
          )}
          {(() => {
            const idx = Math.min(revealed, reveal.length - 1)
            const card = reveal[idx]
            const done = revealed >= reveal.length
            if (done) {
              const best = [...reveal].sort((a, b) => RANK.indexOf(b.rarity) - RANK.indexOf(a.rarity))[0]
              return (
                <>
                  {godPack ? (
                    <div className="text-center">
                      <p className="font-display font-black tracking-[0.3em] text-2xl vm-god">GOD PACK</p>
                      <p className="text-amber-100/70 text-xs mt-1">{reveal.length === 9 ? 'Nine' : 'Eleven'} holos, every one of them sharp.</p>
                    </div>
                  ) : (
                    <p className="text-white font-display font-semibold">Pack opened</p>
                  )}
                  {/* w-full: the cards have no size of their own (the art is
                      absolutely placed), so in this centred column the grid
                      would otherwise shrink to nothing. */}
                  <div className="grid grid-cols-4 gap-1.5 w-full max-w-sm">
                    {reveal.map((c, i) => (
                      <ConditionedCard
                        key={i}
                        src={c.image_url}
                        alt={c.name}
                        condition={c}
                        rarity={c.rarity}
                        className={`w-full aspect-[245/342] rounded ${rarityRing(c.rarity)}`}
                      />
                    ))}
                  </div>
                  {/* Every card is the best pull in a god pack. */}
                  {!godPack && (
                    <p className="text-white/70 text-xs">
                      Best pull: <span className="font-semibold text-white">{best.name}</span> · {rarityName(best.rarity, best.image_url)}
                    </p>
                  )}
                  <button onClick={closeReveal} className="bg-signal text-white font-semibold rounded-xl px-6 py-2.5 text-sm">
                    Add to collection
                  </button>
                </>
              )
            }
            const special = isHit(card.rarity)
            const n = reveal.length
            const last = idx === n - 1
            // The camera pushes in with every card, so the pack builds toward
            // its last slot - which is where the rare sits. The first card is
            // a quarter size, far off in the dark; each one after is the same
            // ratio closer (about ×1.14 a card in an eleven-card pack, ×1.18 in
            // a nine), so the approach feels steady rather than all happening
            // at the end, and the last card arrives filling the screen. The frame stays the
            // size of that final card; only the subject grows inside it, so
            // nothing below it ever gets shoved down the screen.
            const t = n > 1 ? idx / (n - 1) : 1
            const FAR = 0.26
            // A god pack has nothing to build up to - every card is the hit -
            // so each one arrives at full size from the first.
            const zoom = godPack ? 1 : FAR * Math.pow(1 / FAR, t)
            return (
              <>
                {/* A spotlight that tracks the card: a tight pool of light
                    round the small far-off one, widening as it comes
                    closer, so the dark is always just past its corners.
                    It covers the whole screen and only its radius moves
                    (--vm-r, in final-card heights), because a scaled
                    square stops covering the edges once it is small.
                    The card sits 30px above centre: there is more under it
                    (caption, button) than over it (the counter). */}
                <div
                  className="absolute inset-0 pointer-events-none vm-vig"
                  style={{
                    '--vm-r': `calc(min(128.5vw, 100dvh - 11rem) * ${(1.6 * zoom).toFixed(3)})`,
                    background: 'radial-gradient(circle at 50% calc(50% - 30px), transparent calc(var(--vm-r) * 0.44), rgba(0,0,0,0.92) var(--vm-r))',
                  } as React.CSSProperties}
                />
                <SoundToggle className="absolute top-3 right-3 z-10" />

                {/* Keyed by position so the animation restarts on every hit,
                    including two copies of the same holo in one pack. The
                    last card's waits for it to be turned over and for the
                    turn to finish - confetti over a face-down card would give
                    the game away. */}
                {special && (!last || lastFlipped) && (
                  <Delayed key={`c${idx}`} ms={last ? 620 : 0}>
                    <CardCelebration rarity={card.rarity === 'S' ? 'S' : 'H'} />
                  </Delayed>
                )}

                {/* One line either way, so a god pack does not take room the
                    card's size was worked out without. */}
                <p className={`relative font-mono text-[10px] ${
                  godPack ? 'font-bold tracking-[0.25em] vm-god'
                  : last ? 'text-amber-300 tracking-[0.25em]' : 'text-white/50'
                }`}>
                  {godPack && 'GOD PACK · '}{last ? 'LAST CARD' : `${idx + 1} of ${n}`}
                </p>

                {/* Sized so the last card nearly fills the screen: as tall as
                    the viewport allows after the counter, caption and button
                    (about 11rem between them), and never wider than the
                    phone. */}
                <button
                  onClick={advanceReveal}
                  className="relative block aspect-[245/342]"
                  style={{ width: 'min(92vw, calc((100dvh - 11rem) * 0.716))' }}
                  aria-label={last && !lastFlipped ? 'Turn the last card over' : `${card.name}. Next card.`}
                >
                  <div className="absolute inset-0 vm-cam" style={{ transform: `scale(${zoom})` }}>
                    {last ? (
                      // Lands face down, then turns over. The flip is the
                      // entry, so the face carries only its glow, not the
                      // pop-in the other hits get.
                      <div key={`f${idx}`} className="absolute inset-0 vm-card-deal" style={{ perspective: '1400px' }}>
                        <div
                          className="relative w-full h-full vm-flip"
                          style={{
                            transformStyle: 'preserve-3d',
                            transform: lastFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                          }}
                        >
                          <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                            <CardBack />
                          </div>
                          <div className="absolute inset-0"
                               style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                            <ConditionedCard
                              src={card.image_url}
                              alt={lastFlipped ? card.name : ''}
                              condition={card}
                              rarity={card.rarity}
                              detail="full"
                              className={`w-full h-full rounded-lg ${rarityRing(card.rarity)} ${
                                lastFlipped && card.rarity === 'S' ? 'vm-glow-secret'
                                  : lastFlipped && (card.rarity === 'H' || card.rarity === 'P') ? 'vm-glow-holo' : ''
                              }`}
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      // Condition lands with the card, so the first look
                      // already tells you whether the cut was kind to it.
                      // Keyed by position so every card deals in, not just
                      // the hits.
                      <ConditionedCard
                        key={idx}
                        src={card.image_url}
                        alt={card.name}
                        condition={card}
                        rarity={card.rarity}
                        detail="full"
                        className={`w-full h-full rounded-lg ${rarityRing(card.rarity)} ${
                          special ? (card.rarity === 'S' ? 'vm-card-hit vm-card-secret' : 'vm-card-hit vm-card-holo')
                            : 'vm-card-deal'
                        }`}
                      />
                    )}
                  </div>
                </button>
                {/* The caption stays blank until the last card is turned:
                    its name and rarity are the whole point of the wait. */}
                <div className="relative text-center min-h-[2.5rem]">
                  {last && !lastFlipped ? (
                    <p className="text-sm text-white/45 tracking-[0.3em] font-mono vm-pulse-text">? ? ?</p>
                  ) : (
                    <div key={`cap${idx}`} className={last ? 'vm-caption-in' : undefined}>
                      <p className={`font-semibold ${special ? 'text-base' : 'text-sm'} text-white`}>{card.name}</p>
                      <p className={`text-xs font-medium ${
                        card.rarity === 'H' ? 'text-amber-300' : card.rarity === 'S' ? 'text-fuchsia-300' : card.rarity === 'P' ? 'text-sky-300' : card.rarity === 'V' ? 'text-slate-200' : 'text-white/50'
                      }`}>
                        {card.rarity === 'S' ? `★ ${rarityName('S', card.image_url).toUpperCase()} ★` : card.rarity === 'H' ? `✦ ${rarityName('H', card.image_url).toUpperCase()} ✦` : card.rarity === 'P' ? `◆ ${rarityName('P', card.image_url).toUpperCase()} ◆` : card.rarity === 'V' ? '◇ REVERSE HOLO ◇' : rarityName(card.rarity, card.image_url)}
                      </p>
                    </div>
                  )}
                </div>
                <button
                  onClick={advanceReveal}
                  className={`relative text-xs ${
                    last && !lastFlipped
                      ? 'rounded-xl bg-amber-400 text-ink font-bold px-5 py-2 no-underline'
                      : 'text-white/60 underline underline-offset-2'
                  }`}
                >
                  {last && !lastFlipped ? 'Flip it' : last ? 'Finish' : 'Next card'}
                </button>

                <style>{`
                  @keyframes vmCardIn {
                    0%   { transform: scale(0.72) rotate(-6deg); opacity: 0; }
                    55%  { transform: scale(1.06) rotate(1.5deg); opacity: 1; }
                    100% { transform: scale(1) rotate(0deg); opacity: 1; }
                  }
                  /* Every card deals in, quickly - the hits keep their bigger
                     pop on top of this. */
                  @keyframes vmDeal {
                    0%   { transform: translateY(14%) rotate(-3deg); opacity: 0; }
                    100% { transform: none; opacity: 1; }
                  }
                  .vm-card-deal { animation: vmDeal 340ms cubic-bezier(.2,.8,.3,1) both; }
                  .vm-glow-holo   { animation: vmGlowHolo 1.9s ease-in-out infinite; }
                  .vm-glow-secret { animation: vmGlowSecret 2.4s linear infinite; }
                  @keyframes vmBackGlow {
                    0%, 100% { box-shadow: 0 0 16px 2px rgba(255,255,255,0.18); }
                    50%      { box-shadow: 0 0 34px 8px rgba(255,255,255,0.38); }
                  }
                  .vm-back-glow { animation: vmBackGlow 1.2s ease-in-out infinite; }
                  @keyframes vmBackSheen { 0% { transform: translateX(-120%) } 60%, 100% { transform: translateX(120%) } }
                  .vm-back-sheen { animation: vmBackSheen 1.8s ease-in-out infinite; }
                  @keyframes vmPulseText { 0%, 100% { opacity: 0.35 } 50% { opacity: 0.9 } }
                  .vm-pulse-text { animation: vmPulseText 1s ease-in-out infinite; }
                  @keyframes vmCaptionIn {
                    0%   { opacity: 0; transform: scale(1.4); letter-spacing: 0.2em; }
                    100% { opacity: 1; transform: none; letter-spacing: normal; }
                  }
                  .vm-caption-in { animation: vmCaptionIn 480ms cubic-bezier(.2,.8,.3,1) 520ms both; }
                  .vm-cam  { transition: transform 750ms cubic-bezier(.2,.8,.25,1.04); }
                  /* Registered so the radius animates; where @property is
                     unsupported it simply jumps. */
                  @property --vm-r { syntax: '<length>'; inherits: false; initial-value: 0px; }
                  .vm-vig  { transition: --vm-r 800ms cubic-bezier(.2,.8,.2,1); }
                  .vm-flip { transition: transform 620ms cubic-bezier(.3,.7,.25,1.05); }
                  @keyframes vmGlowHolo {
                    0%, 100% { box-shadow: 0 0 18px 2px rgba(251,191,36,0.55); }
                    50%      { box-shadow: 0 0 40px 10px rgba(251,191,36,0.85); }
                  }
                  @keyframes vmGlowSecret {
                    0%   { box-shadow: 0 0 22px 4px rgba(232,121,249,0.7); }
                    33%  { box-shadow: 0 0 34px 8px rgba(34,211,238,0.7); }
                    66%  { box-shadow: 0 0 34px 8px rgba(167,139,250,0.7); }
                    100% { box-shadow: 0 0 22px 4px rgba(232,121,249,0.7); }
                  }
                  .vm-card-hit    { animation: vmCardIn 620ms cubic-bezier(.2,.8,.3,1.1) both; }
                  .vm-card-holo   { animation: vmCardIn 620ms cubic-bezier(.2,.8,.3,1.1) both, vmGlowHolo 1.9s ease-in-out 620ms infinite; }
                  .vm-card-secret { animation: vmCardIn 620ms cubic-bezier(.2,.8,.3,1.1) both, vmGlowSecret 2.4s linear 620ms infinite; }
                  @media (prefers-reduced-motion: reduce) {
                    .vm-card-hit, .vm-card-holo, .vm-card-secret, .vm-card-deal,
                    .vm-glow-holo, .vm-glow-secret, .vm-back-glow, .vm-back-sheen,
                    .vm-pulse-text, .vm-caption-in { animation: none; }
                    .vm-cam, .vm-vig, .vm-flip { transition: none; }
                    .vm-card-holo, .vm-glow-holo     { box-shadow: 0 0 20px 4px rgba(251,191,36,0.6); }
                    .vm-card-secret, .vm-glow-secret { box-shadow: 0 0 20px 4px rgba(232,121,249,0.6); }
                  }
                `}</style>
              </>
            )
          })()}
        </div>
      )}
    </div>
  )
}
