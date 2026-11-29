'use client'

/*
 * One table at the card show: who's behind it (a dealer says hello), its display case of singles and slabs, its
 * sealed shelf, and a member's trade binder. Tap a thing to see it large, with its price: into your cart, or make
 * an offer. The offer composer picks what you want from the table (more than one, if you like) and what you give:
 * tokens, and at a member's table your own cards and sealed product too.
 */
import { useMemo, useState } from 'react'
import ConditionedCard from '../vending/ConditionedCard'
import { gradeInk } from '../vending/Slab'
import { Sheet } from '@/components/ui/Sheet'
import { fmt, money, num } from '../vending/tokens'
import {
  Avatar, BinderCover, CardView, ItemTile, PickGrid, SideRow, idsOf, itemLabel, keyOf, styleOf, MAX_SIDE, type TradeItem,
} from '../vending/TradesPanel'
import { clock, clothOf, timeLeft, type Listing, type ShowSettings, type TableDetail } from './types'

/** The host: a dealer's face (or two), a member's avatar. */
export function HostFaces({ t, size = 48 }: { t: { faces: string[]; avatar_url: string | null; host: string; user_id: string | null }; size?: number }) {
  if (t.faces.length > 0) {
    return (
      <span className="flex -space-x-3 shrink-0">
        {t.faces.slice(0, 2).map((f, i) => (
          <img key={f} src={f} alt="" width={size} height={size} className="rounded-xl object-cover ring-2 ring-white/80 shadow"
            style={{ width: size, height: size, zIndex: 2 - i }} />
        ))}
      </span>
    )
  }
  return <Avatar m={{ username: t.host, display_name: t.host, avatar_url: t.avatar_url }} size={size} />
}

/** A price tag under a thing on a table. */
function PriceTag({ price, held }: { price: number | null; held: Listing['held'] }) {
  return (
    <span className={`mt-1 block text-center font-mono text-[11px] font-semibold rounded-md px-1 py-0.5 ${
      held === 'mine' ? 'bg-emerald-500 text-white' : price == null ? 'bg-white/85 text-ink/70 italic' : 'bg-amber-300 text-ink'}`}>
      {held === 'mine' ? 'In your cart' : price == null ? 'Offers' : `${fmt(price)} tk`}
    </span>
  )
}

/** A slab in the case: the card in its holder, under a label with its grade. Same footprint as a raw card. */
function SlabTile({ item, onOpen }: { item: Extract<TradeItem, { kind: 'card' }>; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={`View ${item.name}, graded ${item.grade}`}
      className="relative flex flex-col w-full aspect-[245/342] rounded-[4px] p-[3px] bg-gradient-to-b from-slate-50 to-slate-300 shadow ring-1 ring-black/25">
      <span className="flex items-center justify-between rounded-[2px] px-1 h-[11%] text-white" style={{ background: 'linear-gradient(180deg,#1e293b,#0f172a)' }}>
        <span className="text-[7px] font-black tracking-wider text-white/80">WAPC</span>
        <span className="text-[11px] font-black leading-none" style={{ color: gradeInk(item.grade ?? 0) }}>{item.grade}</span>
      </span>
      <span className="flex-1 flex items-center justify-center pt-[3px]">
        <ConditionedCard src={item.image_url} alt={item.name} condition={item.condition} rarity={item.rarity} className="h-full aspect-[245/342] rounded-[2px]" />
      </span>
      <span className="absolute inset-[3px] rounded-[3px] pointer-events-none" style={{ background: 'linear-gradient(120deg, rgba(255,255,255,.35), transparent 30%, transparent 70%, rgba(255,255,255,.15))' }} aria-hidden />
    </button>
  )
}

/** One thing on a table: its tile (a slab in its holder), its tag, and a veil while it's in someone else's cart. */
export function ListingTile({ l, onOpen }: { l: Listing; onOpen: () => void }) {
  return (
    <div className="relative">
      {l.item.kind === 'card' && l.item.grade != null ? <SlabTile item={l.item} onOpen={onOpen} /> : <ItemTile item={l.item} onOpen={onOpen} />}
      {l.held === 'other' && (
        <span className="absolute inset-x-0 top-0 aspect-[245/342] rounded bg-black/55 flex items-center justify-center pointer-events-none">
          <span className="rounded-full bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white">In a cart</span>
        </span>
      )}
      <PriceTag price={l.price == null ? null : num(l.price)} held={l.held} />
    </div>
  )
}

/** The display case (glass over dark felt) or the sealed shelf (wood), with its things. */
export function Showcase({ kind, listings, onOpen, empty, children }: {
  kind: 'case' | 'sealed'; listings: Listing[]; onOpen: (n: number) => void; empty: string; children?: React.ReactNode
}) {
  const glass = kind === 'case'
  return (
    <div className="relative rounded-2xl p-2.5 pb-3 overflow-hidden shadow-inner"
      style={glass
        ? { background: 'linear-gradient(180deg,#1e293b,#0f172a)', boxShadow: 'inset 0 0 0 1px rgba(148,163,184,.35), inset 0 2px 0 rgba(255,255,255,.12)' }
        : { background: 'linear-gradient(180deg,#a16207,#713f12)', boxShadow: 'inset 0 -6px 0 rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.18)' }}>
      {glass && <span className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(115deg, rgba(255,255,255,.09) 0 18%, transparent 18% 60%, rgba(255,255,255,.05) 60% 64%, transparent 64%)' }} aria-hidden />}
      {glass && <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-sky-200/50 to-transparent" aria-hidden />}
      {listings.length === 0 ? <p className={`relative text-xs py-4 text-center ${glass ? 'text-white/50' : 'text-amber-50/70'}`}>{empty}</p> : (
        <ul className="relative grid grid-cols-3 gap-2.5">
          {listings.map((l, n) => <li key={l.item_id}><ListingTile l={l} onOpen={() => onOpen(n)} /></li>)}
        </ul>
      )}
      {children}
    </div>
  )
}

/** A dealer's or member's words, in a bubble beside them. */
export function Bubble({ lines, dark = false }: { lines: string[]; dark?: boolean }) {
  return (
    <p className={`relative rounded-2xl rounded-tl-sm px-3 py-2 text-xs leading-snug shadow-sm ${dark ? 'bg-white text-ink' : 'bg-card border border-card-border'}`}>
      {lines.filter(Boolean).join(' ')}
    </p>
  )
}

export default function TableView({ table, settings, now, onBack, onHold, onUnhold, onOffer }: {
  table: TableDetail
  settings: ShowSettings
  now: number
  onBack: () => void
  onHold: (l: Listing) => void
  onUnhold: (l: Listing) => void
  /** Open the offer composer: these things from the case or shelf, these from the binder. */
  onOffer: (listings: Listing[], binder: TradeItem[]) => void
}) {
  const [view, setView] = useState<{ section: 'case' | 'sealed'; at: number } | null>(null)
  const [binderOpen, setBinderOpen] = useState(false)
  const [binderPick, setBinderPick] = useState<Set<string>>(new Set())
  const caseItems = table.items.filter((l) => l.section === 'case')
  const sealedItems = table.items.filter((l) => l.section === 'sealed')
  const binderItems = table.binder?.items ?? []
  const shown = view ? (view.section === 'case' ? caseItems : sealedItems) : []
  const cloth = clothOf(table)
  const dealer = table.kind === 'npc'
  const words = dealer ? (table.hello ?? [table.pitch ?? '']) : [table.note ?? table.pitch ?? '']

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
        The floor
      </button>

      {/* The table's front: its cloth, its host and what they say. */}
      <header className="relative rounded-2xl overflow-hidden text-white" style={{ background: `linear-gradient(180deg, ${cloth}, color-mix(in srgb, ${cloth} 70%, black))` }}>
        <span className="absolute inset-0 opacity-25 pointer-events-none" style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(0,0,0,.25) 0 1px, transparent 1px 48px)' }} aria-hidden />
        <div className="relative p-3 flex items-start gap-3">
          <HostFaces t={table} size={52} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div>
              <h2 className="font-display font-semibold text-lg leading-tight">{table.name}</h2>
              <p className="text-[11px] text-white/75">{table.host}{table.subtitle ? ` · ${table.subtitle}` : ''}</p>
            </div>
            {words.some(Boolean) && <Bubble lines={words} dark />}
          </div>
        </div>
        <div className="relative px-3 pb-2 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-white/70">
          {dealer ? <span>Fresh stock every morning</span> : table.ends_at && <span>Up for {timeLeft(table.ends_at, now)} more</span>}
          {dealer && <span>Within {100 - settings.npc_accept_pct}% of the ask, it&apos;s a deal; within {100 - settings.npc_flip_pct}%, a coin flip</span>}
        </div>
      </header>

      {!table.open && !table.mine ? <p className="text-sm text-muted">This table has closed.</p> : (
        <>
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Display case <span className="font-normal normal-case">· {caseItems.length}</span></h3>
            <Showcase kind="case" listings={caseItems} onOpen={(n) => setView({ section: 'case', at: n })} empty="Nothing in the case right now." />
          </section>
          {(sealedItems.length > 0 || dealer) && (
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Sealed <span className="font-normal normal-case">· {sealedItems.length}</span></h3>
              <Showcase kind="sealed" listings={sealedItems} onOpen={(n) => setView({ section: 'sealed', at: n })} empty="No sealed product today." />
            </section>
          )}
          {table.binder && binderItems.length > 0 && (
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Trade binder <span className="font-normal normal-case">· {binderItems.length}</span></h3>
              <button type="button" onClick={() => setBinderOpen(true)} className="block w-full text-left">
                <BinderCover style={styleOf(table.binder.style)} owner={table.binder} count={binderItems.length} />
              </button>
              {table.binder.note && <p className="text-[11px] text-muted">Looking for: {table.binder.note}</p>}
            </section>
          )}
          {!table.mine && table.items.length + binderItems.length > 1 && (
            <button type="button" onClick={() => onOffer([], [])} className="w-full min-h-11 rounded-xl border border-card-border bg-card text-sm font-medium hover:border-ink/30">
              Make an offer on several
            </button>
          )}
        </>
      )}

      {view && shown[view.at] && (
        <CardView items={shown.map((l) => l.item)} index={view.at} onIndex={(i) => setView({ ...view, at: i })} onClose={() => setView(null)}
          footer={(_, i) => {
            const l = shown[i]
            const price = l.price == null ? null : num(l.price)
            return (
              <div className="flex flex-col items-center gap-2 text-center">
                <p className="font-mono text-lg font-semibold text-amber-300">{price == null ? 'Offers only' : `${fmt(price)} tokens`}</p>
                {l.held === 'other' && <p className="text-xs text-white/60">In someone&apos;s cart right now: it may come free in a few minutes.</p>}
                {l.held === 'mine' && <p className="text-xs text-emerald-300">In your cart for {clock(l.held_until, now)}</p>}
                {!table.mine && (
                  <div className="flex gap-2 w-full justify-center">
                    {price != null && l.held !== 'mine' && (
                      <button type="button" disabled={l.held === 'other'} onClick={() => onHold(l)} className="min-h-11 px-5 rounded-xl bg-signal text-white text-sm font-semibold disabled:opacity-40">Add to cart</button>
                    )}
                    {l.held === 'mine' && (
                      <button type="button" onClick={() => onUnhold(l)} className="min-h-11 px-5 rounded-xl bg-white/10 text-white border border-white/20 text-sm font-semibold">Take out of cart</button>
                    )}
                    <button type="button" onClick={() => { setView(null); onOffer([l], []) }} className="min-h-11 px-5 rounded-xl bg-white text-ink text-sm font-semibold">Make an offer</button>
                  </div>
                )}
              </div>
            )
          }} />
      )}

      {binderOpen && table.binder && (
        <Sheet open onClose={() => setBinderOpen(false)} wide title={styleOf(table.binder.style).title || `${table.host}'s binder`} footer={!table.mine ? (
          <button type="button" disabled={binderPick.size === 0} onClick={() => {
            const picked = binderItems.filter((i) => binderPick.has(keyOf(i)))
            setBinderOpen(false); setBinderPick(new Set()); onOffer([], picked)
          }} className="w-full min-h-11 rounded-xl bg-signal text-white text-sm font-semibold disabled:opacity-40">
            {binderPick.size > 0 ? `Propose a trade for ${binderPick.size}` : 'Pick what you’d like'}
          </button>
        ) : undefined}>
          <PickGrid items={binderItems} picked={binderPick} layout={styleOf(table.binder.style).layout} style={styleOf(table.binder.style)}
            initialSort={styleOf(table.binder.style).sort} empty="The binder is empty."
            onToggle={(i) => !table.mine && setBinderPick((s) => { const n = new Set(s); if (n.has(keyOf(i))) n.delete(keyOf(i)); else if (n.size < MAX_SIDE) n.add(keyOf(i)); return n })}
            actionLabel={table.mine ? undefined : (on) => (on ? 'Take it out' : 'Ask for this')} />
        </Sheet>
      )}
    </div>
  )
}

/* ───────────── the offer composer ───────────── */

export interface OfferDraft {
  p_table: number; p_items: number[]; p_want_cards: number[]; p_want_packs: number[]; p_want_boxes: number[]
  p_give_cards: number[]; p_give_packs: number[]; p_give_boxes: number[]; p_tokens: number; p_note: string | null
}

export function OfferComposer({ table, initialListings, initialBinder, mine, balance, settings, onClose, onSend }: {
  table: TableDetail
  initialListings: Listing[]
  initialBinder: TradeItem[]
  /** Your own things, to offer in a trade (a member's table only). */
  mine: TradeItem[]
  balance: number
  settings: ShowSettings
  onClose: () => void
  onSend: (draft: OfferDraft) => Promise<boolean>
}) {
  const dealer = table.kind === 'npc'
  const listingByKey = useMemo(() => new Map(table.items.map((l) => [keyOf(l.item), l])), [table.items])
  const binderItems = table.binder?.items ?? []
  const pickable = useMemo(() => [...table.items.map((l) => l.item), ...(dealer ? [] : binderItems)], [table.items, binderItems, dealer])
  const [want, setWant] = useState<Set<string>>(new Set([...initialListings.map((l) => keyOf(l.item)), ...initialBinder.map(keyOf)]))
  const [give, setGive] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<'want' | 'give' | null>(initialListings.length + initialBinder.length === 0 ? 'want' : null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const wantItems = pickable.filter((i) => want.has(keyOf(i)))
  const wantListings = wantItems.map((i) => listingByKey.get(keyOf(i))).filter((l): l is Listing => !!l)
  const wantBinder = wantItems.filter((i) => !listingByKey.has(keyOf(i)))
  const giveItems = mine.filter((i) => give.has(keyOf(i)))
  const ask = money(wantListings.reduce((s, l) => s + (l.price == null ? 0 : num(l.price)), 0))
  const allPriced = wantListings.length > 0 && wantBinder.length === 0 && wantListings.every((l) => l.price != null)
  const [tokens, setTokens] = useState(() => (allPriced && ask > 0 ? String(dealer ? money(ask * settings.npc_accept_pct / 100) : ask) : ''))
  const tk = money(Number(tokens) || 0)
  const toggle = (set: typeof setWant) => (i: TradeItem) => set((s) => { const n = new Set(s); if (n.has(keyOf(i))) n.delete(keyOf(i)); else if (n.size < MAX_SIDE) n.add(keyOf(i)); return n })

  const problem = wantItems.length === 0 ? 'Pick something from the table.'
    : tk <= 0 && giveItems.length === 0 ? 'Offer some tokens, or something of yours.'
    : tk > balance ? `You only have ${fmt(balance)} tokens.`
    : tk > 10000 ? 'Up to 10,000 tokens.'
    : null

  async function send() {
    setBusy(true)
    const w = idsOf(wantBinder), g = idsOf(giveItems)
    const ok = await onSend({
      p_table: table.id, p_items: wantListings.map((l) => l.item_id), p_want_cards: w.cards, p_want_packs: w.packs, p_want_boxes: w.boxes,
      p_give_cards: g.cards, p_give_packs: g.packs, p_give_boxes: g.boxes, p_tokens: tk, p_note: dealer ? null : note.trim() || null,
    })
    setBusy(false)
    if (ok) onClose()
  }

  if (editing) {
    const isGive = editing === 'give'
    return (
      <Sheet open onClose={() => (wantItems.length || isGive ? setEditing(null) : onClose())} wide title={isGive ? 'What you give' : `What you’d like from ${table.host}`} footer={(
        <button type="button" onClick={() => setEditing(null)} disabled={!isGive && want.size === 0} className="w-full min-h-11 rounded-xl bg-ink text-white text-sm font-semibold disabled:opacity-40">Done</button>
      )}>
        <PickGrid items={isGive ? mine : pickable} picked={isGive ? give : want} onToggle={toggle(isGive ? setGive : setWant)}
          empty={isGive ? 'You have nothing free to trade.' : 'Nothing on the table.'}
          actionLabel={(on) => (on ? 'Take it out' : isGive ? 'Offer this' : 'Add to the offer')} />
      </Sheet>
    )
  }

  const chip = (label: string, v: number) => (
    <button key={label} type="button" onClick={() => setTokens(String(money(v)))}
      className={`rounded-lg px-2 py-1 text-[11px] font-medium border ${tk === money(v) ? 'bg-ink text-white border-ink' : 'border-card-border text-muted hover:text-ink'}`}>
      {label} · {fmt(money(v))}
    </button>
  )
  return (
    <Sheet open onClose={onClose} wide title={`Offer at ${table.name}`} footer={(
      <div className="space-y-1.5">
        {problem && <p className="text-xs text-signal">{problem}</p>}
        <button type="button" disabled={busy || !!problem} onClick={send} className="w-full min-h-11 rounded-xl bg-signal text-white text-sm font-semibold disabled:opacity-40">
          {busy ? 'Sending…' : dealer ? `Offer ${table.host} ${fmt(tk)} tokens` : 'Send offer'}
        </button>
      </div>
    )}>
      <div className="space-y-4">
        <div className="space-y-2 rounded-xl border border-card-border p-3">
          <SideRow label={`You get from ${table.host}`} items={wantItems} tokens={0} />
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setEditing('want')} className="text-xs font-medium underline">Change</button>
            {ask > 0 && <span className="font-mono text-[11px] text-muted">Asking {fmt(ask)} tk{wantListings.some((l) => l.price == null) || wantBinder.length ? ' (and the rest by offer)' : ''}</span>}
          </div>
        </div>
        <div className="space-y-2 rounded-xl border border-card-border p-3">
          <p className="text-[11px] font-medium text-muted">You give</p>
          <label className="flex items-center gap-2 text-sm">
            <input inputMode="decimal" value={tokens} onChange={(e) => setTokens(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="0"
              className="w-28 rounded-lg border border-card-border bg-card px-2 py-1.5 font-mono text-sm" aria-label="Tokens" />
            <span className="text-muted text-xs">tokens · you have {fmt(balance)}</span>
          </label>
          {dealer && ask > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {chip('Full price', ask)}
              {chip(`−${100 - settings.npc_accept_pct}%`, ask * settings.npc_accept_pct / 100)}
              {chip(`−${100 - settings.npc_flip_pct}%`, ask * settings.npc_flip_pct / 100)}
            </div>
          )}
          {!dealer && (
            <>
              {giveItems.length > 0 && <SideRow label="and" items={giveItems} tokens={0} />}
              <button type="button" onClick={() => setEditing('give')} className="text-xs font-medium underline">{giveItems.length ? 'Change what you give' : 'Add your cards or sealed product'}</button>
            </>
          )}
        </div>
        {!dealer && (
          <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} rows={2} placeholder="A note (optional)"
            className="w-full rounded-xl border border-card-border bg-card px-3 py-2 text-sm" />
        )}
        <p className="text-[11px] text-muted leading-snug">
          {dealer
            ? `${table.host} answers on the spot: within ${100 - settings.npc_accept_pct}% of the asking price it's a deal, within ${100 - settings.npc_flip_pct}% they'll offer a coin flip (heads, their price; tails, yours), and any lower is a no.`
            : `${table.host} can accept, decline, counter with a price, or (for tokens alone) offer a coin flip at their price. Nothing is held while they decide; it waits up to ${settings.offer_days} days. No fee.`}
        </p>
        {wantItems.length > 0 && <p className="sr-only">{wantItems.map(itemLabel).join(', ')}</p>}
      </div>
    </Sheet>
  )
}
