import type { Binder, TradeItem } from '../vending/TradesPanel'

/* The card show (v128): the shapes its functions return. Amounts from a table-returning function can arrive as
 * strings ("5.00"); anything compared or added goes through num() first. */

export interface ShowSettings {
  open: boolean
  rent: number
  days: number
  weeks_ahead: number
  cart_minutes: number
  cart_max: number
  case_slots: number
  sealed_slots: number
  offer_days: number
  npc_accept_pct: number
  npc_flip_pct: number
}

/** One thing on a table: its item, its price (null: offers only), and whether it's in a cart. */
export interface Listing {
  item_id: number
  section: 'case' | 'sealed'
  price: number | null
  added_at: string
  held: 'mine' | 'other' | null
  held_until: string | null
  item: TradeItem
  /** Your own table: still yours and in hand (a closed table's things can be used, sold or opened meanwhile). */
  ok?: boolean
  /** In your cart: whose table it's on. */
  table_id?: number
  table_name?: string
}

/** Something out on a table, as the floor plan draws it lying there: a slab, a card, a pack or a box. */
export type Shown = { url: string; kind: 'card' | 'slab' | 'pack' | 'box'; grade: number | null }

/** A table as the floor shows it. */
export interface TableCard {
  id: number
  kind: 'npc' | 'member'
  npc_key: string | null
  user_id: string | null
  mine: boolean
  name: string
  host: string
  subtitle: string | null
  pitch: string | null
  faces: string[]
  avatar_url: string | null
  /** A member's trainer sprite (public/Trainers). */
  icon: string | null
  ends_at: string | null
  open: boolean
  case_count: number
  sealed_count: number
  binder_count: number
  /** A few of the best things out on it. */
  display: Shown[]
}

/** One table, to browse. */
export interface TableDetail extends TableCard {
  note: string | null
  /** A dealer's hello: two lines. */
  hello: [string, string] | null
  items: Listing[]
  binder: Binder | null
}

export interface Floor {
  settings: ShowSettings
  balance: number
  cart: Listing[]
  mine: TableCard | null
  tables: TableCard[]
}

export interface Person { id: string; username: string; display_name: string | null; avatar_url: string | null }

export type OfferStatus = 'pending' | 'countered' | 'flip' | 'accepted' | 'declined' | 'cancelled' | 'failed' | 'expired'

export interface ShowOffer {
  id: number
  status: OfferStatus
  tokens: number
  counter_tokens: number | null
  flip_tokens: number | null
  flip_seller_won: boolean | null
  paid: number | null
  reason: string | null
  note: string | null
  created_at: string
  answered_at: string | null
  resolved_at: string | null
  /** When it came back after its table closed and was put up again (v162); its days to be answered count from then. */
  revived_at?: string | null
  table_id: number
  table_name: string
  npc: { key: string; name: string; faces: string[] } | null
  buyer: Person
  seller: Person | null
  /** What the buyer wants: from the case or shelf (with its price), or from the binder. */
  want: { item_id?: number; price?: number | null; item: TradeItem }[]
  give: TradeItem[]
}

export interface MyTableData {
  table: { id: number; title: string | null; note: string | null; ends_at: string | null; open: boolean; auto_renew?: boolean } | null
  items: Listing[]
  sales: { item_id: number; price: number; sold_at: string; buyer: string | null; item: TradeItem }[]
  offers: ShowOffer[]
}

/** What a dealer's offer came to, there and then. */
export interface DealerAnswer {
  offerId: number
  status: 'accepted' | 'flip' | 'declined' | 'failed'
  ask: number
  offered: number
  flipTokens: number | null
  paid: number | null
  line: [string, string] | null
  table: { name: string; host: string; faces: string[] }
}

export const STATUS_LABEL: Record<OfferStatus, string> = {
  pending: 'Waiting', countered: 'Countered', flip: 'Coin flip offered', accepted: 'Done', declined: 'Declined',
  cancelled: 'Withdrawn', failed: 'Fell through', expired: 'Ran out',
}

/** Why something didn't go, in words. */
export function reasonText(reason: string | null | undefined, s?: ShowSettings | null): string {
  switch (reason) {
    case 'not_allowed': return 'The card show is closed right now.'
    case 'insufficient_tokens': return 'You don’t have enough tokens for that.'
    case 'too_far_ahead': return `Your table is paid up ${s?.weeks_ahead ?? 4} weeks ahead already.`
    case 'held': return 'That’s in someone else’s cart right now. Try again in a few minutes.'
    case 'gone': return 'That’s no longer on the table.'
    case 'own_table': return 'That’s your own table.'
    case 'offers_only': return 'That one is offers only: make an offer instead.'
    case 'cooldown': return 'Your hold on that ran out. You can hold it again in a few minutes.'
    case 'cart_full': return `Your cart is full (${s?.cart_max ?? 10} at a time).`
    case 'unavailable': return 'Something in it is no longer available.'
    case 'empty_cart': return 'Your cart is empty.'
    case 'closed_table': return 'That table has closed.'
    case 'nothing_wanted': return 'Pick something from the table first.'
    case 'tokens_only': return 'Dealers sell for tokens only.'
    case 'bad_tokens': return 'That amount doesn’t work there.'
    case 'nothing_offered': return 'Offer some tokens, or something of yours.'
    case 'too_many': return 'Up to 25 things on each side.'
    case 'too_many_offers': return 'You have 20 offers waiting already. Withdraw one first.'
    case 'bad_want': return 'Something you picked has left the table.'
    case 'bad_give': return 'Something you offered is no longer free to trade.'
    case 'not_pending': return 'That offer has already been answered.'
    case 'not_waiting': return 'That’s no longer waiting on you.'
    case 'no_flip': return 'A coin flip is only for an offer of tokens alone.'
    case 'wrong_section': return 'Cards go in the case; packs and boxes on the sealed shelf.'
    case 'full': return 'No room left there.'
    case 'already_on_table': return 'That’s already on your table.'
    case 'bad_items': return 'Some of those can’t go out: away being graded or cleaned, on the Market, or gone.'
    case 'bad_price': return 'Prices run from 0.01 to 10,000 tokens.'
    case 'nothing_picked': return 'Pick something first.'
    case 'not_yours': return 'That isn’t yours to answer.'
    default: return 'That didn’t go through. Try again in a moment.'
  }
}

/** A table's colour: a dealer's own, or one of these for a member, by who they are. */
const CLOTHS = ['#1d4ed8', '#b91c1c', '#047857', '#7c3aed', '#c2410c', '#0f766e', '#be185d', '#334155']
const DEALER_CLOTH: Record<string, string> = { herb_paul: '#7f1d1d', brian: '#1e3a8a', mika: '#9d174d', grant: '#14532d' }
export function clothOf(t: { npc_key: string | null; user_id: string | null; id: number }): string {
  if (t.npc_key) return DEALER_CLOTH[t.npc_key] ?? '#334155'
  let h = 0
  for (const ch of t.user_id ?? String(t.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return CLOTHS[h % CLOTHS.length]
}

/** "6 days", "5 hours", "20 min": how long until then. */
export function timeLeft(iso: string | null, now: number): string {
  if (!iso || !now) return ''
  const ms = new Date(iso).getTime() - now
  if (ms <= 0) return 'closed'
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24)
  return d >= 1 ? `${d} day${d === 1 ? '' : 's'}` : h >= 1 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.max(1, m)} min`
}

/** "4:07": a cart hold's countdown. */
export function clock(iso: string | null, now: number): string {
  if (!iso || !now) return ''
  const s = Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
