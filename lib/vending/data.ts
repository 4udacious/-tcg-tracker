import type { SupabaseClient } from '@supabase/supabase-js'
import type { UnopenedPack, CollectionCard, SetTotal, OwnedTicket, OwnedItem, OwnedBox } from '@/app/(app)/vending/CollectionPanel'
import type { ShowcaseItem, Lighting } from '@/app/(app)/vending/ShowcaseRoom'
import type { BattleEmblemData } from '@/app/(app)/vending/BattleEmblem'
import type { MarketListing } from '@/app/(app)/vending/MarketPanel'

/*
 * Server-side loaders for the VVM's pages. These used to run all at once on
 * the one VVM page; now the machine, Cards, Showcase and Market each load only
 * what they show.
 */

const SET_NAMES: Record<string, string> = {
  base1: 'Base Set',
  base2: 'Jungle',
  base3: 'Fossil',
  base4: 'Base Set 2',
  base5: 'Team Rocket',
  base6: 'Legendary Collection',
  gym1: 'Gym Heroes',
  gym2: 'Gym Challenge',
  neo1: 'Neo Genesis',
  neo2: 'Neo Discovery',
  neo3: 'Neo Revelation',
  neo4: 'Neo Destiny',
  ecard1: 'Expedition',
  ecard2: 'Aquapolis',
  ecard3: 'Skyridge',
  ex1: 'EX Ruby & Sapphire',
  ex2: 'EX Sandstorm',
  ex3: 'EX Dragon',
  ex4: 'EX Team Magma vs Team Aqua',
  ex5: 'EX Hidden Legends',
  // Topps Chrome (v143).
  tc1: 'Topps Chrome Series 1',
  tc2: 'Topps Chrome Series 2',
  cd97: 'Carddass 1997',
  // One Piece Card Game (v96).
  op01: 'Romance Dawn',
  op02: 'Paramount War',
  op03: 'Pillars of Strength',
  op04: 'Kingdoms of Intrigue',
  op05: 'Awakening of the New Era',
  op06: 'Wings of the Captain',
  op07: '500 Years in the Future',
  op08: 'Two Legends',
  op09: 'Emperors in the New World',
  op10: 'Royal Blood',
  eb01: 'Memorial Collection',
  eb02: 'Anime 25th Collection',
  eb03: 'Heroines Edition',
  // My Little Pony Trading Card Game (v147).
  mlp01: 'Fantasy Wonderland',
  si1: 'Southern Islands',
}

/**
 * Every row of a query, a page at a time. Supabase returns at most 1000 rows
 * per request, so a member with more cards than that was missing their
 * newest ones. The query must have a stable order (end it on a unique column).
 */
const PAGE = 1000
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    const got = (data as T[] | null) ?? []
    rows.push(...got)
    if (got.length < PAGE) return rows
  }
}

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)

/**
 * Your things on your card show table while it's up (v128): locked there, so the collection's lists leave them
 * out, as they do what's listed on the Market. Asked once per request, however many lists want it; nothing before
 * v128.
 */
type OnShow = { cards: Set<number>; packs: Set<number>; boxes: Set<number> }
const onShowCache = new WeakMap<SupabaseClient, Promise<OnShow>>()
function onShow(supabase: SupabaseClient): Promise<OnShow> {
  let p = onShowCache.get(supabase)
  if (!p) {
    p = Promise.resolve(supabase.rpc('show_locked_ids')).then(({ data, error }) => {
      const d = (error ? null : data) as { cards?: number[]; packs?: number[]; boxes?: number[] } | null
      return { cards: new Set(d?.cards ?? []), packs: new Set(d?.packs ?? []), boxes: new Set(d?.boxes ?? []) }
    }, () => ({ cards: new Set<number>(), packs: new Set<number>(), boxes: new Set<number>() }))
    onShowCache.set(supabase, p)
  }
  return p
}

/** Your token balance and how it splits into allowance (expires) and earned (kept). */
export async function loadBalance(supabase: SupabaseClient) {
  const { data } = await supabase.rpc('token_breakdown')
  const bd = one(data as { total: number; allowance: number; earned: number } | null)
  return { total: Number(bd?.total ?? 0), allowance: Number(bd?.allowance ?? 0), earned: Number(bd?.earned ?? 0) }
}

/** Unopened packs, not listed on the market (or out on your card show table). */
export async function loadPacks(supabase: SupabaseClient, userId: string): Promise<UnopenedPack[]> {
  const [{ data }, shown] = await Promise.all([supabase
    .from('user_packs')
    .select('id, acquired_at, vending_packs(set_code, set_name, pack_name, image_url)')
    .eq('user_id', userId)
    .is('opened_at', null)
    .is('market_listing_id', null)
    .order('acquired_at'), onShow(supabase)])
  type Pack = { set_code: string | null; set_name: string; pack_name: string; image_url: string }
  type PackRow = { id: number; acquired_at: string; vending_packs: Pack | Pack[] | null }
  return ((data as PackRow[] | null) ?? []).filter((r) => !shown.packs.has(r.id)).map((r) => {
    const p = one(r.vending_packs)
    return { id: r.id, set_code: p?.set_code ?? null, set_name: p?.set_name ?? '', pack_name: p?.pack_name ?? '', image_url: p?.image_url ?? '', acquired_at: r.acquired_at }
  })
}

/** Sealed booster boxes, not listed on the market or out on your card show table (empty before v63). */
export async function loadBoxes(supabase: SupabaseClient, userId: string): Promise<OwnedBox[]> {
  const [{ data }, shown] = await Promise.all([supabase
    .from('user_boxes')
    .select('id, packs, acquired_at, vending_boxes(name, image_url, set_code)')
    .eq('user_id', userId)
    .is('opened_at', null)
    .is('market_listing_id', null)
    .order('acquired_at'), onShow(supabase)])
  type B = { name: string; image_url: string | null; set_code: string }
  type Row = { id: number; packs: number; acquired_at: string; vending_boxes: B | B[] | null }
  return ((data as Row[] | null) ?? []).filter((r) => !shown.boxes.has(r.id)).map((r) => {
    const b = one(r.vending_boxes)
    return { id: r.id, packs: r.packs, acquired_at: r.acquired_at, name: b?.name ?? 'Booster Box', image_url: b?.image_url ?? null, set_code: b?.set_code ?? '' }
  })
}

/**
 * Your cards, grouped under each card with every copy's own condition (two
 * copies of one card have different condition, so they cannot be collapsed
 * before they reach the client). Listed copies, and those out on your card show table, are left out.
 */
export async function loadCards(supabase: SupabaseClient, userId: string): Promise<CollectionCard[]> {
  const shownP = onShow(supabase)
  const rows = (cardCols: string) => allRows<unknown>((from, to) => supabase
    .from('user_cards')
    .select('id, center_x, center_y, corners, edges, surface, border_wear, wear_seed, ' +
            'crease, holes, rips, cleaning_started_at, cleaning_ready_at, times_cleaned, ' +
            'grading_started_at, grading_ready_at, graded_at, grade, ' +
            `vending_cards!inner(${cardCols})`)
    .eq('user_id', userId)
    .is('market_listing_id', null)
    .order('acquired_at')
    .order('id')
    .range(from, to))
  const CARD = 'id, set_code, number, name, rarity, image_url'
  let data: unknown[]
  try {
    // A card's kind and types (v133) are for the binder's filters.
    data = await rows(`${CARD}, kind, types`)
  } catch {
    // Before v133 there are no such columns: the binder just has no card-type filter.
    data = await rows(CARD)
  }

  type Card = {
    id: number; set_code: string; number: string; name: string; rarity: string; image_url: string
    kind?: string | null; types?: string[] | null
  }
  type CopyRow = {
    id: number
    center_x: number; center_y: number
    corners: number; edges: number; surface: number; border_wear: number; wear_seed: number
    crease: number; holes: number; rips: number
    cleaning_started_at: string | null; cleaning_ready_at: string | null; times_cleaned: number
    grading_started_at: string | null; grading_ready_at: string | null
    graded_at: string | null; grade: number | null
    vending_cards: Card | Card[] | null
  }

  const shown = await shownP
  const cardMap = new Map<number, CollectionCard>()
  for (const row of data as CopyRow[]) {
    if (shown.cards.has(row.id)) continue
    const c = one(row.vending_cards)
    if (!c) continue
    let entry = cardMap.get(c.id)
    if (!entry) {
      entry = {
        card_id: c.id, set_code: c.set_code, number: c.number, name: c.name, rarity: c.rarity, image_url: c.image_url,
        kind: c.kind ?? null, types: c.types ?? null, copies: [],
      }
      cardMap.set(c.id, entry)
    }
    const { vending_cards: _, ...copy } = row
    entry.copies.push(copy)
  }
  return [...cardMap.values()]
}

/** Totals per set, for the "12/102" completion counters. */
export async function loadSetTotals(supabase: SupabaseClient): Promise<SetTotal[]> {
  const [data, { data: info }] = await Promise.all([
    allRows<{ set_code: string }>((from, to) => supabase.from('vending_cards').select('set_code').order('id').range(from, to)),
    supabase.from('vending_set_info').select('set_code, total_quantity'),
  ])
  const counts = new Map<string, number>()
  for (const c of data) counts.set(c.set_code, (counts.get(c.set_code) ?? 0) + 1)
  // Stocked: ever given a quantity in the machine. A set with no row reads as stocked, as before.
  const stock = new Map(((info as { set_code: string; total_quantity: number | null }[] | null) ?? []).map((i) => [i.set_code, (i.total_quantity ?? 0) > 0]))
  return [...counts.entries()]
    .map(([set_code, total]) => ({ set_code, set_name: SET_NAMES[set_code] ?? set_code, total, stocked: stock.get(set_code) ?? true }))
    .sort((a, b) => a.set_code.localeCompare(b.set_code))
}

/** Raffle tickets you own, one row per ticket with a copy count. */
export async function loadOwnedTickets(supabase: SupabaseClient, userId: string): Promise<OwnedTicket[]> {
  const { data } = await supabase
    .from('user_raffle_tickets')
    .select('ticket_id, raffle_tickets(name, description, rarity, image_url)')
    .eq('user_id', userId)
  type T = { name: string; description: string | null; rarity: string; image_url: string | null }
  const map = new Map<number, OwnedTicket>()
  for (const row of (data as { ticket_id: number; raffle_tickets: T | T[] | null }[] | null) ?? []) {
    const t = one(row.raffle_tickets)
    if (!t) continue
    const existing = map.get(row.ticket_id)
    if (existing) existing.copies += 1
    else map.set(row.ticket_id, { ticket_id: row.ticket_id, name: t.name, description: t.description, rarity: t.rarity, image_url: t.image_url, copies: 1 })
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Battle items you own, already one row per item with a count. */
export async function loadOwnedItems(supabase: SupabaseClient, userId: string): Promise<OwnedItem[]> {
  const { data } = await supabase
    .from('user_items')
    .select('item_key, qty, vvm_supplies(name, description, sort_order)')
    .eq('user_id', userId)
    .gt('qty', 0)
  type S = { name: string; description: string | null; sort_order: number }
  return ((data as { item_key: string; qty: number; vvm_supplies: S | S[] | null }[] | null) ?? [])
    .map((r) => ({ r, s: one(r.vvm_supplies) }))
    .sort((a, b) => (a.s?.sort_order ?? 0) - (b.s?.sort_order ?? 0))
    .map(({ r, s }) => ({ key: r.item_key, name: s?.name ?? r.item_key, description: s?.description ?? null, qty: r.qty }))
}

/** What grading and cleaning cost, and how long they take. */
export async function loadServiceSettings(supabase: SupabaseClient) {
  const [{ data: g }, { data: c }] = await Promise.all([supabase.rpc('grading_settings'), supabase.rpc('cleaning_settings')])
  const grading = one(g as { cost: number; days: number } | null)
  const cleaning = one(c as { cost: number; days: number } | null)
  return {
    gradingCost: Number(grading?.cost ?? 3), gradingDays: Number(grading?.days ?? 7),
    cleaningCost: Number(cleaning?.cost ?? 2), cleaningDays: Number(cleaning?.days ?? 3),
  }
}

/** A member's Champion's Emblem (v87), or null: none yet, or before v87. */
export async function loadEmblem(supabase: SupabaseClient, userId: string): Promise<BattleEmblemData | null> {
  const { data } = await supabase.rpc('get_battle_emblem', { p_user: userId })
  return one(data as BattleEmblemData | BattleEmblemData[] | null)
}

/** Your showcase and its lighting, and your Champion's Emblem. */
export async function loadShowcase(supabase: SupabaseClient, userId: string) {
  const [{ data: rows }, { data: cfg }, { data: notes }, emblem] = await Promise.all([
    supabase.rpc('get_showcase', { p_user: userId }),
    // Every column, so the room name (v159) comes when it's there without breaking the room before it is.
    supabase.from('showcase_settings').select('*').eq('user_id', userId).maybeSingle(),
    // The plaques (v159). Before v159 this errors and the room simply has none.
    supabase.from('showcase_slots').select('slot, note').eq('user_id', userId).not('note', 'is', null),
    loadEmblem(supabase, userId),
  ])
  const noteOf = new Map(((notes as { slot: number; note: string | null }[] | null) ?? []).map((n) => [n.slot, n.note]))
  return {
    emblem,
    items: ((rows as ShowcaseItem[] | null) ?? []).map((i) => ({ ...i, note: noteOf.get(i.slot) ?? null })),
    lighting: (cfg as Lighting | null) ?? ({ warmth: 55, brightness: 60, shelf: 'oak' } as Lighting),
  }
}

/** Everything on the market, your own listings, and the fee. */
export async function loadMarket(supabase: SupabaseClient) {
  const [{ data: listings }, { data: mine }, { data: fee }] = await Promise.all([
    supabase.rpc('get_market_listings', { p_mine: false }),
    supabase.rpc('get_market_listings', { p_mine: true }),
    supabase.rpc('market_fee_percent'),
  ])
  return {
    listings: (listings as MarketListing[] | null) ?? [],
    myListings: (mine as MarketListing[] | null) ?? [],
    feePercent: Number(fee ?? 10),
  }
}
