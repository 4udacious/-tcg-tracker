'use client'

/*
 * The card show (v128). Three views: the floor (every table that's up, dealers first, and one table open to
 * browse), your table, and the offers you've made. Your cart rides along at the bottom with its countdown.
 *
 * Reads come from the show's functions (show_floor, show_table, show_my_table, show_offers_mine), again every
 * 15 seconds while the page is in view, so holds, answers and new stock show up; a clock ticks the countdowns.
 * Anything that changes your collection (a purchase, putting things out or taking them off) also refreshes the
 * page, so the collection's lists follow.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Sheet } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { createClient } from '@/lib/supabase/client'
import { fmt, money, num } from '../vending/tokens'
import { ItemTile, collectionItems, idsOf, one, type TradeItem } from '../vending/TradesPanel'
import type { CollectionCard, OwnedBox, UnopenedPack } from '../vending/CollectionPanel'
import CardShowBanner from './CardShowBanner'
import CoinFlip, { type FlipResult } from './CoinFlip'
import MyTable from './MyTable'
import Offers from './Offers'
import TableView, { Bubble, HostFaces, OfferComposer, type OfferDraft } from './TableView'
import {
  clock, clothOf, reasonText, timeLeft, type DealerAnswer, type Floor, type Listing, type MyTableData, type ShowOffer, type TableCard, type TableDetail,
} from './types'

type View = 'floor' | 'mine' | 'offers'
type Row = { ok: boolean; reason: string } & Record<string, unknown>

export default function CardShow({ admin, initialView, initialFloor, initialMine, initialOffers, initialTable, collection, packs, boxes }: {
  admin: boolean
  initialView: View
  initialFloor: Floor
  initialMine: MyTableData
  initialOffers: ShowOffer[]
  initialTable: TableDetail | null
  collection: CollectionCard[]
  packs: UnopenedPack[]
  boxes: OwnedBox[]
}) {
  const router = useRouter()
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [view, setView] = useState<View>(initialView)
  const [floor, setFloor] = useState(initialFloor)
  const [mine, setMine] = useState(initialMine)
  const [offers, setOffers] = useState(initialOffers)
  const [table, setTable] = useState<TableDetail | null>(initialTable)
  const [busy, setBusy] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [compose, setCompose] = useState<{ listings: Listing[]; binder: TradeItem[] } | null>(null)
  const [answer, setAnswer] = useState<DealerAnswer | null>(null)
  const [flip, setFlip] = useState<{ offer: number; heads: number; tails: number; seller: string; faces: string[] } | null>(null)
  // 0 until the page is in the browser: countdowns are drawn there, so the server's render matches the first one.
  const [now, setNow] = useState(0)
  const tableId = useRef<number | null>(initialTable?.id ?? null)
  tableId.current = table?.id ?? null

  const settings = floor.settings
  const balance = num(floor.balance)
  const myItems = useMemo(() => collectionItems(collection, packs, boxes), [collection, packs, boxes])
  const cart = floor.cart.filter((l) => l.held_until && (!now || new Date(l.held_until).getTime() > now))
  const cartTotal = money(cart.reduce((s, l) => s + num(l.price), 0))
  const waitingOnYou = offers.filter((o) => o.status === 'countered' || o.status === 'flip').length
  const atMyTable = mine.offers.filter((o) => o.status === 'pending').length

  /* ── reads ── */
  const reload = useCallback(async (which: { floor?: boolean; mine?: boolean; offers?: boolean; table?: boolean } = { floor: true, mine: true, offers: true, table: true }) => {
    const sb = createClient()
    const id = tableId.current
    const [f, m, o, t] = await Promise.all([
      which.floor ? sb.rpc('show_floor') : null,
      which.mine ? sb.rpc('show_my_table') : null,
      which.offers ? sb.rpc('show_offers_mine') : null,
      which.table && id ? sb.rpc('show_table', { p_table: id }) : null,
    ])
    if (f?.data) setFloor(f.data as Floor)
    if (m?.data) setMine(m.data as MyTableData)
    if (o?.data) setOffers(o.data as ShowOffer[])
    if (t?.data && tableId.current === id) setTable(t.data as TableDetail)
  }, [])
  const refreshPage = () => startTransition(() => router.refresh())

  useEffect(() => {
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const poll = setInterval(() => { if (document.visibilityState === 'visible') reload() }, 15000)
    return () => { clearInterval(tick); clearInterval(poll) }
  }, [reload])
  // You've looked: the bell's card show news is read.
  useEffect(() => { createClient().rpc('show_mark_seen').then(() => refreshPage()) }, []) // eslint-disable-line
  // The address follows the open table and view, so Back and a shared link land in the same place.
  useEffect(() => {
    const q = new URLSearchParams()
    if (view !== 'floor') q.set('view', view)
    else if (table) q.set('t', String(table.id))
    const url = `/card-show${q.size ? `?${q}` : ''}`
    if (url !== `${location.pathname}${location.search}`) history.replaceState(history.state, '', url)
  }, [view, table])

  async function call(fn: string, args: Record<string, unknown> = {}): Promise<Row | null> {
    const { data, error } = await createClient().rpc(fn, args)
    if (error) { toast.error(reasonText(null)); return null }
    if (typeof data === 'boolean') return { ok: data, reason: data ? 'ok' : 'failed' }
    return one(data as Row | Row[] | null)
  }

  async function openTable(id: number) {
    setBusy(true)
    const { data } = await createClient().rpc('show_table', { p_table: id })
    setBusy(false)
    if (!data) { toast.error('That table has closed.'); return }
    setTable(data as TableDetail); setView('floor'); window.scrollTo({ top: 0 })
  }

  /* ── the cart ── */
  async function hold(l: Listing) {
    const r = await call('show_hold', { p_item: l.item_id })
    if (r && !r.ok) toast.error(r.reason === 'cooldown' && r.held_until ? `Your hold ran out. You can hold it again at ${new Date(String(r.held_until)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.` : reasonText(r.reason, settings))
    else if (r) toast.ok(`In your cart for ${settings.cart_minutes} minutes.`)
    reload({ floor: true, table: true })
  }
  async function unhold(l: Listing) {
    await call('show_unhold', { p_item: l.item_id })
    reload({ floor: true, table: true })
  }
  async function checkout() {
    setBusy(true)
    const r = await call('show_checkout')
    setBusy(false)
    if (r && !r.ok) toast.error(r.reason === 'unavailable' ? 'Something in your cart is no longer available, so it came out. Check the total and try again.' : reasonText(r.reason, settings))
    else if (r) { toast.ok(`Bought ${r.bought} for ${fmt(r.spent)} tokens. It's in your collection.`); setCartOpen(false); refreshPage() }
    reload()
  }

  /* ── offers ── */
  async function sendOffer(d: OfferDraft): Promise<boolean> {
    if (!table) return false
    const r = await call('show_offer', { ...d })
    if (!r) return false
    if (!r.ok) { toast.error(reasonText(r.reason, settings)); reload({ table: true }); return false }
    if (table.kind === 'npc') {
      setAnswer({
        offerId: Number(r.offer_id), status: r.status as DealerAnswer['status'], ask: num(r.ask), offered: d.p_tokens,
        flipTokens: r.flip_tokens == null ? null : num(r.flip_tokens), paid: r.paid == null ? null : num(r.paid),
        line: (r.line as [string, string] | null) ?? null, table: { name: table.name, host: table.host, faces: table.faces },
      })
      if (r.status === 'accepted') refreshPage()
    } else toast.ok(`Offer sent to ${table.host}. You'll hear in the bell.`)
    reload()
    return true
  }
  async function respond(o: ShowOffer, action: 'accept' | 'decline' | 'counter' | 'flip', tokens?: number) {
    setBusy(true)
    const r = await call('show_respond', { p_offer: o.id, p_action: action, p_tokens: tokens ?? null })
    setBusy(false)
    if (r && !r.ok) toast.error(reasonText(r.reason, settings))
    else if (r) {
      toast.ok(action === 'accept' ? 'Sold! The tokens are yours.' : action === 'decline' ? 'Declined.' : action === 'counter' ? 'Counter sent.' : 'Coin flip offered.')
      if (action === 'accept') refreshPage()
    }
    reload()
  }
  async function answerOffer(o: ShowOffer, accept: boolean) {
    setBusy(true)
    const r = await call('show_answer', { p_offer: o.id, p_accept: accept })
    setBusy(false)
    if (r && !r.ok) toast.error(reasonText(r.reason, settings))
    else if (r) { toast.ok(accept ? `Yours for ${fmt(r.paid)} tokens.` : 'Passed.'); if (accept) refreshPage() }
    reload()
  }
  async function tossFor(offer: number): Promise<FlipResult | null> {
    const r = await call('show_answer', { p_offer: offer, p_accept: true })
    if (!r) return null
    if (!r.ok) { toast.error(reasonText(r.reason, settings)); return null }
    return { sellerWon: !!r.seller_won, paid: num(r.paid), line: (r.line as [string, string] | null) ?? null }
  }
  async function cancelOffer(o: ShowOffer) {
    const r = await call('show_cancel_offer', { p_offer: o.id })
    if (r?.ok) toast.ok('Offer withdrawn.'); else toast.error('That offer has already been answered.')
    reload()
  }

  /* ── your table ── */
  async function rent() {
    setBusy(true)
    const r = await call('show_rent')
    setBusy(false)
    if (r && !r.ok) toast.error(reasonText(r.reason, settings))
    else if (r) { toast.ok(`Your table is up until ${new Date(String(r.ends_at)).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`); refreshPage() }
    reload()
  }
  async function saveTable(title: string, note: string) {
    setBusy(true)
    const r = await call('show_set_table', { p_title: title, p_note: note })
    setBusy(false)
    if (r?.ok) toast.ok('Saved.')
    reload({ mine: true, floor: true })
    return !!r?.ok
  }
  async function place(section: 'case' | 'sealed', items: TradeItem[], price: number | null) {
    const ids = idsOf(items)
    const r = await call('show_place', { p_section: section, p_card_ids: ids.cards, p_pack_ids: ids.packs, p_box_ids: ids.boxes, p_price: price })
    if (r && !r.ok) { toast.error(reasonText(r.reason, settings)); return false }
    if (!r) return false
    toast.ok(`${r.placed} out on your table.`)
    reload({ mine: true, floor: true }); refreshPage()
    return true
  }
  async function reprice(l: Listing, price: number | null) {
    const r = await call('show_set_price', { p_items: [l.item_id], p_price: price })
    if (r && !r.ok) { toast.error(reasonText(r.reason, settings)); return false }
    reload({ mine: true })
    return !!r
  }
  async function takeOff(l: Listing) {
    const r = await call('show_remove', { p_items: [l.item_id] })
    if (r && !r.ok) { toast.error(reasonText(r.reason, settings)); return false }
    toast.ok('Back in your collection.')
    reload({ mine: true, floor: true }); refreshPage()
    return !!r
  }

  const tabBtn = (k: View, label: string, badge = 0) => (
    <button key={k} type="button" onClick={() => { setView(k); if (k === 'floor') setTable(null) }} aria-pressed={view === k}
      className={`flex-1 text-xs font-semibold rounded-lg px-3 py-2 transition-colors inline-flex items-center justify-center gap-1.5 ${view === k ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
      {label}
      {badge > 0 && <span className="min-w-[1.125rem] h-[1.125rem] px-1 rounded-full bg-signal text-white font-mono text-[10px] font-bold inline-flex items-center justify-center">{badge}</span>}
    </button>
  )

  const others = floor.tables.filter((t) => !t.mine)
  return (
    <div className="space-y-4 pb-16">
      <CardShowBanner hero adminsOnly={!settings.open} />
      <div className="flex items-end justify-between gap-3">
        <p className="text-xs text-muted leading-snug">Members&apos; tables and the dealers&apos;. Buy at the marked price, haggle, or trade.{!settings.open && admin ? ' Closed to members: only admins see it.' : ''}</p>
        <div className="text-right shrink-0">
          <div className="font-mono text-lg font-semibold tabular-nums">{fmt(balance)}</div>
          <div className="text-[10px] uppercase tracking-wide text-muted">tokens</div>
        </div>
      </div>
      <nav aria-label="Card show" className="flex gap-1 p-1 rounded-xl bg-card border border-card-border">
        {tabBtn('floor', 'The floor')}
        {tabBtn('mine', 'My table', atMyTable)}
        {tabBtn('offers', 'My offers', waitingOnYou)}
      </nav>

      {view === 'floor' && (table ? (
        <TableView table={table} settings={settings} now={now} onBack={() => setTable(null)} onHold={hold} onUnhold={unhold}
          onOffer={(listings, binder) => setCompose({ listings, binder })} />
      ) : (
        <section className="space-y-2">
          {others.length === 0 && <p className="text-sm text-muted">No tables are up yet.</p>}
          <ul className="space-y-2.5">
            {others.map((t) => <li key={t.id}><Booth t={t} now={now} busy={busy} onOpen={() => openTable(t.id)} /></li>)}
          </ul>
          {floor.mine?.open && (
            <button type="button" onClick={() => openTable(floor.mine!.id)} className="w-full text-xs text-muted underline pt-1">See your own table as visitors do</button>
          )}
        </section>
      ))}

      {view === 'mine' && (
        <MyTable data={mine} settings={settings} balance={balance} mine={myItems} binderCount={floor.mine?.binder_count ?? 0} now={now} busy={busy}
          onRent={rent} onSave={saveTable} onPlace={place} onPrice={reprice} onRemove={takeOff} onRespond={respond} />
      )}

      {view === 'offers' && (
        <Offers offers={offers} busy={busy} onAnswer={answerOffer} onCancel={cancelOffer} onOpenTable={openTable}
          onFlip={(o) => setFlip({ offer: o.id, heads: num(o.flip_tokens), tails: num(o.tokens), seller: o.npc?.name ?? (o.seller ? o.seller.display_name || `@${o.seller.username}` : ''), faces: o.npc?.faces ?? [] })} />
      )}

      {/* The cart, riding along above the tabs at the bottom. */}
      {cart.length > 0 && (
        <button type="button" onClick={() => setCartOpen(true)}
          className="fixed z-40 bottom-20 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-md min-h-12 rounded-2xl bg-ink text-white shadow-xl ring-1 ring-black/30 px-4 flex items-center gap-3">
          <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.7a2 2 0 002-1.5L21 8H6.2M10 21a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z" /></svg>
          <span className="text-sm font-semibold">Cart · {cart.length}</span>
          <span className="font-mono text-sm">{fmt(cartTotal)} tk</span>
          <span className="ml-auto font-mono text-xs text-amber-300">held {clock(cart.reduce((m, l) => (l.held_until! < m ? l.held_until! : m), cart[0].held_until!), now)}</span>
        </button>
      )}
      {cartOpen && (
        <Sheet open onClose={() => setCartOpen(false)} title="Your cart" footer={(
          <div className="space-y-1.5">
            <div className="flex justify-between text-sm"><span className="text-muted">Total</span><span className="font-mono font-semibold">{fmt(cartTotal)} tokens</span></div>
            {cartTotal > balance && <p className="text-xs text-signal">You have {fmt(balance)} tokens.</p>}
            <button type="button" disabled={busy || cart.length === 0 || cartTotal > balance} onClick={checkout} className="w-full min-h-11 rounded-xl bg-signal text-white text-sm font-semibold disabled:opacity-40">
              {busy ? 'Buying…' : `Check out · ${fmt(cartTotal)} tokens`}
            </button>
          </div>
        )}>
          {cart.length === 0 ? <p className="text-sm text-muted">Your cart is empty: its holds ran out.</p> : (
            <ul className="space-y-2">
              {cart.map((l) => (
                <li key={l.item_id} className="flex items-center gap-3">
                  <span className="w-11 shrink-0"><ItemTile item={l.item} small /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm truncate">{l.item.kind === 'card' ? l.item.name + (l.item.grade != null ? ` · ${l.item.grade}` : '') : l.item.kind === 'pack' ? `${l.item.set_name} pack` : l.item.name}</span>
                    <span className="block text-[11px] text-muted truncate">{l.table_name} · held {clock(l.held_until, now)}</span>
                  </span>
                  <span className="font-mono text-sm font-semibold">{fmt(l.price)}</span>
                  <button type="button" onClick={() => unhold(l)} className="w-8 h-8 rounded-full text-muted hover:text-ink hover:bg-paper flex items-center justify-center" aria-label="Take it out of your cart">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-muted leading-snug">Each is held for you for {settings.cart_minutes} minutes from when you added it: nobody else can buy it meanwhile. Up to {settings.cart_max} at once.</p>
        </Sheet>
      )}

      {compose && table && (
        <OfferComposer table={table} initialListings={compose.listings} initialBinder={compose.binder} mine={myItems} balance={balance} settings={settings}
          onClose={() => setCompose(null)} onSend={sendOffer} />
      )}

      {answer && !flip && (
        <DealerSays a={answer} balance={balance} onClose={() => setAnswer(null)} onRetry={() => { setAnswer(null); setCompose({ listings: [], binder: [] }) }}
          onFlip={() => setFlip({ offer: answer.offerId, heads: num(answer.flipTokens), tails: answer.offered, seller: answer.table.host, faces: answer.table.faces })} />
      )}
      {flip && (
        <CoinFlip heads={flip.heads} tails={flip.tails} seller={flip.seller} faces={flip.faces} onFlip={() => tossFor(flip.offer)}
          onClose={(done) => { setFlip(null); setAnswer(null); if (done) refreshPage(); reload() }} />
      )}
    </div>
  )
}

/** A table on the floor: its cloth, its host, a few things from its case standing on it, and what's there. */
function Booth({ t, now, busy, onOpen }: { t: TableCard; now: number; busy: boolean; onOpen: () => void }) {
  const cloth = clothOf(t)
  const counts = [t.case_count ? `${t.case_count} in the case` : '', t.sealed_count ? `${t.sealed_count} sealed` : '', t.binder_count ? `${t.binder_count} in the binder` : ''].filter(Boolean)
  return (
    <button type="button" onClick={onOpen} disabled={busy} className="group w-full text-left rounded-2xl overflow-hidden bg-card border border-card-border hover:border-ink/30 transition-colors disabled:opacity-70">
      <span className="relative block h-24 overflow-hidden" style={{ background: `linear-gradient(180deg, ${cloth} 0 62%, color-mix(in srgb, ${cloth} 72%, black) 62%)` }}>
        <span className="absolute inset-0 opacity-25" style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(0,0,0,.25) 0 1px, transparent 1px 44px)' }} aria-hidden />
        <span className="absolute left-3 top-3"><HostFaces t={t} size={44} /></span>
        {/* What's on the table, standing up along its front edge. */}
        <span className="absolute right-3 bottom-[34%] flex items-end gap-1.5">
          {t.images.slice(0, 4).map((src, i) => (
            <span key={i} className="block w-9 rounded-[3px] bg-slate-100 p-[2px] shadow-md ring-1 ring-black/20 transition-transform group-hover:-translate-y-0.5" style={{ transform: `rotate(${[-4, 2, -1, 4][i]}deg)` }}>
              <img src={src} alt="" className="w-full aspect-[245/342] object-cover rounded-[2px]" loading="lazy" />
            </span>
          ))}
        </span>
        {t.kind === 'npc' && <span className="absolute left-3 bottom-2 rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-semibold text-white ring-1 ring-white/25">Dealer</span>}
        {t.kind === 'member' && t.ends_at && <span className="absolute left-3 bottom-2 rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-medium text-white/90">up {timeLeft(t.ends_at, now)}</span>}
      </span>
      <span className="block px-3 py-2.5">
        <span className="block font-display font-semibold text-[15px] leading-tight truncate">{t.name}</span>
        <span className="block text-[11px] text-muted truncate">{t.host}{t.subtitle ? ` · ${t.subtitle}` : ''}</span>
        {t.pitch && <span className="block text-xs mt-1 line-clamp-2">{t.pitch}</span>}
        {counts.length > 0 && <span className="block mt-1 font-mono text-[10px] text-muted">{counts.join(' · ')}</span>}
      </span>
    </button>
  )
}

/** A dealer's answer, there and then: a deal, a coin flip to take, or no. */
export function DealerSays({ a, balance, onClose, onRetry, onFlip }: { a: DealerAnswer; balance: number; onClose: () => void; onRetry: () => void; onFlip: () => void }) {
  const short = a.flipTokens != null && balance < a.flipTokens
  return (
    <Sheet open onClose={onClose} title={a.table.host} header={(
      <div className="flex items-center gap-2"><HostFaces t={{ faces: a.table.faces, avatar_url: null, host: a.table.host, user_id: null }} size={36} /><span className="font-display font-semibold">{a.table.host}</span></div>
    )} footer={(
      a.status === 'flip' ? (
        <div className="space-y-1.5">
          {short && <p className="text-xs text-signal">You need {fmt(a.flipTokens)} tokens to flip: if it&apos;s heads, that&apos;s what you pay.</p>}
          <div className="flex gap-2">
            <button type="button" disabled={short} onClick={onFlip} className="flex-1 min-h-11 rounded-xl bg-amber-400 text-ink text-sm font-bold disabled:opacity-40">Flip for it</button>
            <button type="button" onClick={onClose} className="min-h-11 px-4 rounded-xl border border-card-border text-sm">No thanks</button>
          </div>
        </div>
      ) : a.status === 'declined' ? (
        <div className="flex gap-2">
          <button type="button" onClick={onRetry} className="flex-1 min-h-11 rounded-xl bg-ink text-white text-sm font-semibold">Make another offer</button>
          <button type="button" onClick={onClose} className="min-h-11 px-4 rounded-xl border border-card-border text-sm">Done</button>
        </div>
      ) : (
        <button type="button" onClick={onClose} className="w-full min-h-11 rounded-xl bg-signal text-white text-sm font-semibold">Done</button>
      )
    )}>
      <div className="space-y-3">
        {a.line && <Bubble lines={a.line} />}
        {a.status === 'accepted' && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Deal: {fmt(a.paid)} tokens. It&apos;s in your collection.</p>}
        {a.status === 'declined' && <p className="text-sm">They&apos;re asking {fmt(a.ask)} tokens; you offered {fmt(a.offered)}.</p>}
        {a.status === 'flip' && (
          <p className="text-sm">A coin flip for it: <span className="font-semibold">heads</span>, you pay their {fmt(a.flipTokens)} tokens; <span className="font-semibold">tails</span>, your {fmt(a.offered)}.</p>
        )}
      </div>
    </Sheet>
  )
}
