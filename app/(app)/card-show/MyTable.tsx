'use client'

/*
 * Your table at the card show: rent it (and add weeks), name it, put things in its display case and on its
 * sealed shelf with a price each (or offers only), re-price or take them off, answer the offers made at it, and
 * see what's sold. Your trade binder is out on it too; what's in that is changed on the Trades page.
 */
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { fmt, money, num } from '../vending/tokens'
import { PickGrid, SideRow, ago, keyOf, type TradeItem } from '../vending/TradesPanel'
import { Showcase } from './TableView'
import { STATUS_LABEL, timeLeft, type Listing, type MyTableData, type ShowOffer, type ShowSettings } from './types'

type Place = (section: 'case' | 'sealed', items: TradeItem[], price: number | null) => Promise<boolean>

export default function MyTable({ data, settings, balance, mine, binderCount, now, busy, onRent, onAutoRenew, onSave, onPlace, onPrice, onRemove, onRespond }: {
  data: MyTableData
  settings: ShowSettings
  balance: number
  /** Your collection's free things, as trade items. */
  mine: TradeItem[]
  binderCount: number
  now: number
  busy: boolean
  onRent: () => void
  onAutoRenew: (on: boolean) => void
  onSave: (title: string, note: string) => Promise<boolean>
  onPlace: Place
  onPrice: (l: Listing, price: number | null) => Promise<boolean>
  onRemove: (l: Listing) => Promise<boolean>
  onRespond: (o: ShowOffer, action: 'accept' | 'decline' | 'counter' | 'flip', tokens?: number) => Promise<void>
}) {
  const t = data.table
  const open = !!t?.open
  const [title, setTitle] = useState(t?.title ?? '')
  const [note, setNote] = useState(t?.note ?? '')
  const [placing, setPlacing] = useState<'case' | 'sealed' | null>(null)
  const [managing, setManaging] = useState<Listing | null>(null)
  const caseItems = data.items.filter((l) => l.section === 'case')
  const sealedItems = data.items.filter((l) => l.section === 'sealed')
  const onTable = useMemo(() => new Set(data.items.map((l) => keyOf(l.item))), [data.items])
  const free = mine.filter((i) => !onTable.has(keyOf(i)))
  const paidTo = t?.ends_at ? new Date(t.ends_at) : null
  const tooFar = !!now && !!paidTo && paidTo.getTime() > now + settings.days * (settings.weeks_ahead - 1) * 86400000
  const incoming = data.offers.filter((o) => o.status === 'pending')
  const autoRenew = !!t?.auto_renew
  // Offers that ran out when the table closed, recently enough to come back when it's put up again (v162).
  const comeBack = !open && t?.ends_at && now ? data.offers.filter((o) => o.status === 'expired' && o.reason === 'closed' && o.resolved_at
    && new Date(o.resolved_at).getTime() >= new Date(t.ends_at!).getTime() && new Date(t.ends_at!).getTime() > now - settings.offer_days * 86400000).length : 0
  const answered = data.offers.filter((o) => o.status !== 'pending')
  const dirty = (title.trim() || null) !== (t?.title ?? null) || (note.trim() || null) !== (t?.note ?? null)

  return (
    <div className="space-y-5">
      {/* The rent. */}
      <section className={`rounded-2xl border p-3 space-y-2 ${open ? 'bg-card border-card-border' : 'bg-amber-50 border-amber-300 dark:bg-amber-400/10 dark:border-amber-400/40'}`}>
        {open && paidTo ? (
          <>
            <p className="text-sm"><span className="font-semibold">Your table is up</span> for {timeLeft(t!.ends_at, now)} more{now ? `, until ${paidTo.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}.</p>
            <p className="text-[11px] text-muted leading-snug">What&apos;s in your case and on your shelf is locked while it&apos;s up: it can&apos;t be opened, graded, cleaned, sold or traded elsewhere. Take a thing off to have it back. {autoRenew ? `It renews itself before it closes, for ${fmt(settings.rent)} tokens.` : 'The bell reminds you a day before it closes.'}</p>
          </>
        ) : (
          <>
            <p className="text-sm"><span className="font-semibold">Rent a table:</span> {fmt(settings.rent)} tokens for {settings.days} days.</p>
            <p className="text-[11px] text-muted leading-snug">Set it up first if you like: nothing is locked until it&apos;s up. Buyers see your display case, your sealed shelf and your trade binder. No fee on what you sell.</p>
            {comeBack > 0 && <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300 leading-snug">{comeBack === 1 ? 'An offer' : `${comeBack} offers`} that ran out when your table closed {comeBack === 1 ? 'comes' : 'come'} back when you put it up again (within {settings.offer_days} days of closing).</p>}
          </>
        )}
        <button type="button" onClick={onRent} disabled={busy || tooFar || balance < settings.rent}
          className={`w-full min-h-11 rounded-xl text-sm font-semibold disabled:opacity-40 ${open ? 'border border-card-border' : 'bg-signal text-white'}`}>
          {tooFar ? `Paid up ${settings.weeks_ahead} weeks ahead` : balance < settings.rent ? `You need ${fmt(settings.rent)} tokens` : open ? `Add ${settings.days} more days · ${fmt(settings.rent)} tokens` : `Put my table up · ${fmt(settings.rent)} tokens`}
        </button>
        <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
          <input type="checkbox" checked={autoRenew} disabled={busy} onChange={(e) => onAutoRenew(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--signal)]" aria-label="Renew my table automatically" />
          <span className="text-xs leading-snug">
            <span className="font-semibold">Renew automatically</span>
            <span className="block text-[11px] text-muted">Pays {fmt(settings.rent)} tokens for another {settings.days} days just before it closes, so it stays up and its offers stay open. If you&apos;re short of tokens, the bell says so and it closes.</span>
          </span>
        </label>
      </section>

      {/* Its name and note. */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Your table</h3>
        <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 40))} placeholder="Its name (optional), like “Vintage holos”"
          className="w-full rounded-xl border border-card-border bg-card px-3 py-2 text-sm" aria-label="Table name" />
        <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 200))} rows={2} placeholder="A note for visitors: what you're after, bundle deals…"
          className="w-full rounded-xl border border-card-border bg-card px-3 py-2 text-sm" aria-label="Table note" />
        {dirty && <button type="button" disabled={busy} onClick={() => onSave(title, note)} className="min-h-9 px-4 rounded-lg bg-ink text-white text-xs font-semibold disabled:opacity-40">Save</button>}
      </section>

      {/* The case and the shelf. */}
      {(['case', 'sealed'] as const).map((section) => {
        const list = section === 'case' ? caseItems : sealedItems
        const room = section === 'case' ? settings.case_slots : settings.sealed_slots
        if (section === 'sealed' && room === 0) return null
        return (
          <section key={section} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{section === 'case' ? 'Display case' : 'Sealed shelf'} <span className="font-normal normal-case">· {list.length} of {room}</span></h3>
              <button type="button" disabled={list.length >= room} onClick={() => setPlacing(section)} className="text-xs font-semibold text-signal disabled:opacity-40">
                {section === 'case' ? 'Put cards out' : 'Put sealed out'}
              </button>
            </div>
            <Showcase kind={section} listings={list} onOpen={(n) => setManaging(list[n])}
              empty={section === 'case' ? 'Singles and slabs go here.' : 'Packs and boxes go here.'} />
            {list.some((l) => l.ok === false) && <p className="text-[11px] text-signal">Some of these have left your hands since; they won&apos;t show. Take them off.</p>}
          </section>
        )
      })}

      <p className="text-xs text-muted leading-snug rounded-xl border border-card-border bg-card px-3 py-2">
        Your trade binder is out on your table too{binderCount ? ` (${binderCount} item${binderCount === 1 ? '' : 's'})` : ''}: visitors can propose trades for what&apos;s in it.{' '}
        <Link href="/trades" className="font-medium text-ink underline">Change what&apos;s in it</Link>
      </p>

      {/* Offers to you. */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Offers at your table {incoming.length > 0 && <span className="ml-1 rounded-full bg-signal text-white px-1.5 font-mono normal-case">{incoming.length}</span>}</h3>
        {data.offers.length === 0 ? <p className="text-sm text-muted">No offers yet.</p> : (
          <ul className="space-y-2">
            {[...incoming, ...answered].map((o) => <IncomingOffer key={o.id} o={o} busy={busy} onRespond={onRespond} />)}
          </ul>
        )}
      </section>

      {data.sales.length > 0 && (
        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Sold, the last 30 days</h3>
          <ul className="divide-y divide-card-border rounded-xl border border-card-border bg-card">
            {data.sales.map((s) => (
              <li key={s.item_id} className="flex items-center gap-2 px-3 py-2 text-xs">
                <span className="min-w-0 flex-1 truncate">{s.item.kind === 'card' ? s.item.name : s.item.kind === 'pack' ? `${s.item.set_name} pack` : s.item.name}{s.buyer ? <span className="text-muted"> to {s.buyer}</span> : null}</span>
                <span className="font-mono font-semibold">{fmt(s.price)} tk</span>
                <span className="font-mono text-[10px] text-muted w-12 text-right">{ago(s.sold_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {placing && <PlaceSheet section={placing} items={free.filter((i) => (placing === 'case') === (i.kind === 'card'))}
        room={(placing === 'case' ? settings.case_slots - caseItems.length : settings.sealed_slots - sealedItems.length)}
        onClose={() => setPlacing(null)} onPlace={async (items, price) => { const ok = await onPlace(placing, items, price); if (ok) setPlacing(null) }} />}
      {managing && <ManageSheet l={managing} busy={busy} onClose={() => setManaging(null)}
        onPrice={async (p) => { if (await onPrice(managing, p)) setManaging(null) }}
        onRemove={async () => { if (await onRemove(managing)) setManaging(null) }} />}
    </div>
  )
}

/** A price: some tokens, or offers only. */
function PriceField({ price, setPrice, offersOnly, setOffersOnly }: { price: string; setPrice: (s: string) => void; offersOnly: boolean; setOffersOnly: (b: boolean) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className={`flex items-center gap-2 text-sm ${offersOnly ? 'opacity-40' : ''}`}>
        <input inputMode="decimal" value={price} disabled={offersOnly} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="0"
          className="w-24 rounded-lg border border-card-border bg-card px-2 py-1.5 font-mono text-sm" aria-label="Price in tokens" />
        <span className="text-xs text-muted">tokens each</span>
      </label>
      <label className="flex items-center gap-1.5 text-xs">
        <input type="checkbox" checked={offersOnly} onChange={(e) => setOffersOnly(e.target.checked)} />
        Offers only
      </label>
    </div>
  )
}

function PlaceSheet({ section, items, room, onClose, onPlace }: {
  section: 'case' | 'sealed'; items: TradeItem[]; room: number; onClose: () => void; onPlace: (items: TradeItem[], price: number | null) => Promise<void>
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [price, setPrice] = useState('')
  const [offersOnly, setOffersOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const p = money(Number(price) || 0)
  const chosen = items.filter((i) => picked.has(keyOf(i)))
  const problem = chosen.length === 0 ? 'Pick what to put out.' : chosen.length > room ? `Room for ${room} more.` : !offersOnly && p <= 0 ? 'Set a price, or tick Offers only.' : null
  return (
    <Sheet open onClose={onClose} wide title={section === 'case' ? 'Into the display case' : 'Onto the sealed shelf'} footer={(
      <div className="space-y-2">
        <PriceField price={price} setPrice={setPrice} offersOnly={offersOnly} setOffersOnly={setOffersOnly} />
        {problem && <p className="text-xs text-signal">{problem}</p>}
        <button type="button" disabled={busy || !!problem} onClick={async () => { setBusy(true); await onPlace(chosen, offersOnly ? null : p); setBusy(false) }}
          className="w-full min-h-11 rounded-xl bg-signal text-white text-sm font-semibold disabled:opacity-40">
          {busy ? 'Putting it out…' : `Put ${chosen.length || ''} out${!offersOnly && p > 0 ? ` at ${fmt(p)} tk${chosen.length > 1 ? ' each' : ''}` : ''}`}
        </button>
      </div>
    )}>
      <PickGrid items={items} picked={picked} empty={section === 'case' ? 'No cards free to put out.' : 'No sealed packs or boxes free to put out.'}
        onToggle={(i) => setPicked((s) => { const n = new Set(s); if (n.has(keyOf(i))) n.delete(keyOf(i)); else if (n.size < room) n.add(keyOf(i)); return n })}
        actionLabel={(on) => (on ? 'Take it out' : 'Put this out')} initialSort={section === 'case' ? 'rarity' : 'set'} />
    </Sheet>
  )
}

function ManageSheet({ l, busy, onClose, onPrice, onRemove }: { l: Listing; busy: boolean; onClose: () => void; onPrice: (p: number | null) => void; onRemove: () => void }) {
  const [price, setPrice] = useState(l.price == null ? '' : String(num(l.price)))
  const [offersOnly, setOffersOnly] = useState(l.price == null)
  const p = money(Number(price) || 0)
  const name = l.item.kind === 'card' ? l.item.name : l.item.kind === 'pack' ? `${l.item.set_name} pack` : l.item.name
  return (
    <Sheet open onClose={onClose} title={name} footer={(
      <div className="flex gap-2">
        <button type="button" disabled={busy || (!offersOnly && p <= 0)} onClick={() => onPrice(offersOnly ? null : p)} className="flex-1 min-h-11 rounded-xl bg-ink text-white text-sm font-semibold disabled:opacity-40">Save price</button>
        <button type="button" disabled={busy} onClick={onRemove} className="min-h-11 px-4 rounded-xl border border-card-border text-sm">Take it off</button>
      </div>
    )}>
      <div className="space-y-3">
        <div className="w-28 mx-auto"><SideRow label="" items={[l.item]} tokens={0} /></div>
        {l.held && <p className="text-xs text-signal text-center">It&apos;s in {l.held === 'mine' ? 'your' : 'someone’s'} cart right now: you can change it once the hold runs out.</p>}
        {l.ok === false && <p className="text-xs text-signal text-center">This has left your hands since you put it out.</p>}
        <PriceField price={price} setPrice={setPrice} offersOnly={offersOnly} setOffersOnly={setOffersOnly} />
      </div>
    </Sheet>
  )
}

/** An offer made at your table: what they want and what they give, and your answer. */
function IncomingOffer({ o, busy, onRespond }: { o: ShowOffer; busy: boolean; onRespond: (o: ShowOffer, action: 'accept' | 'decline' | 'counter' | 'flip', tokens?: number) => Promise<void> }) {
  const [mode, setMode] = useState<'idle' | 'confirm' | 'counter' | 'flip'>('idle')
  const [amount, setAmount] = useState('')
  const who = o.buyer.display_name || `@${o.buyer.username}`
  const tokens = num(o.tokens)
  const ask = money(o.want.reduce((s, w) => s + (w.price == null ? 0 : num(w.price)), 0))
  const tokensOnly = o.give.length === 0 && tokens > 0
  const amt = money(Number(amount) || 0)
  const pending = o.status === 'pending'
  return (
    <li className={`bg-card border rounded-xl px-3 py-2.5 space-y-2.5 ${pending ? 'border-signal/60' : 'border-card-border'}`}>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm truncate"><span className="font-medium">{who}</span> offered</p>
        <span className={`text-[11px] font-medium shrink-0 ${o.status === 'accepted' ? 'text-emerald-600' : pending ? 'text-signal' : 'text-muted'}`}>{STATUS_LABEL[o.status]}</span>
        <span className="font-mono text-[10px] text-muted shrink-0">{ago(o.resolved_at ?? o.answered_at ?? o.created_at)}</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SideRow label="They want" items={o.want.map((w) => w.item)} tokens={0} />
        <SideRow label="They give" items={o.give} tokens={tokens} />
      </div>
      {ask > 0 && <p className="font-mono text-[11px] text-muted">You asked {fmt(ask)} tk{o.want.some((w) => w.price == null) ? ' for the priced ones' : ''}</p>}
      {o.note && <p className="text-xs leading-snug bg-paper rounded-lg px-2.5 py-1.5">&ldquo;{o.note}&rdquo;</p>}
      {o.status === 'countered' && <p className="text-[11px] text-muted">You countered at {fmt(o.counter_tokens)} tk. Waiting on them.</p>}
      {o.status === 'flip' && <p className="text-[11px] text-muted">You offered a coin flip: {fmt(o.flip_tokens)} tk or {fmt(tokens)} tk. Waiting on them.</p>}
      {o.status === 'accepted' && o.paid != null && (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
          Sold for {fmt(o.paid)} tk{o.flip_seller_won != null ? `: the coin came up ${o.flip_seller_won ? 'heads, your price' : 'tails, their price'}` : ''}.
        </p>
      )}
      {pending && mode === 'idle' && (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={busy} onClick={() => setMode('confirm')} className="flex-1 min-h-10 rounded-lg bg-ink text-white text-xs font-semibold">Accept</button>
          <button type="button" disabled={busy} onClick={() => { setAmount(ask > tokens ? String(ask) : ''); setMode('counter') }} className="flex-1 min-h-10 rounded-lg border border-card-border text-xs font-medium">Counter</button>
          {tokensOnly && <button type="button" disabled={busy} onClick={() => { setAmount(ask > tokens ? String(ask) : ''); setMode('flip') }} className="flex-1 min-h-10 rounded-lg border border-amber-400 text-xs font-medium">Coin flip</button>}
          <button type="button" disabled={busy} onClick={() => onRespond(o, 'decline')} className="min-h-10 px-3 rounded-lg border border-card-border text-xs text-muted">Decline</button>
        </div>
      )}
      {pending && mode === 'confirm' && (
        <div className="flex gap-1.5">
          <button type="button" disabled={busy} onClick={async () => { await onRespond(o, 'accept'); setMode('idle') }} className="flex-1 min-h-10 rounded-lg bg-signal text-white text-xs font-semibold">Yes, sell{tokens > 0 ? ` for ${fmt(tokens)} tk` : ''}</button>
          <button type="button" onClick={() => setMode('idle')} className="min-h-10 px-3 rounded-lg border border-card-border text-xs">Not yet</button>
        </div>
      )}
      {pending && (mode === 'counter' || mode === 'flip') && (
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs">
            <span className="text-muted">{mode === 'counter' ? 'You’d take' : 'Heads, your price'}</span>
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} autoFocus
              className="w-24 rounded-lg border border-card-border bg-card px-2 py-1.5 font-mono text-sm" />
            <span className="text-muted">tokens</span>
          </label>
          {mode === 'flip' && <p className="text-[11px] text-muted leading-snug">If they take it, the coin is tossed: heads they pay {amt > 0 ? fmt(amt) : 'your price'}, tails their {fmt(tokens)}. It must be more than they offered.</p>}
          <div className="flex gap-1.5">
            <button type="button" disabled={busy || amt <= 0 || (mode === 'flip' && amt <= tokens)} onClick={async () => { await onRespond(o, mode, amt); setMode('idle') }}
              className="flex-1 min-h-10 rounded-lg bg-ink text-white text-xs font-semibold disabled:opacity-40">{mode === 'counter' ? 'Send counter' : 'Offer the flip'}</button>
            <button type="button" onClick={() => setMode('idle')} className="min-h-10 px-3 rounded-lg border border-card-border text-xs">Cancel</button>
          </div>
        </div>
      )}
    </li>
  )
}
