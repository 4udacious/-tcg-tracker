'use client'

/* The offers you've made at the card show: still waiting, countered (take their price?), a coin flip offered
 * (take it?), or settled. */
import { fmt, num } from '../vending/tokens'
import { SideRow, ago } from '../vending/TradesPanel'
import { HostFaces } from './TableView'
import { STATUS_LABEL, reasonText, type ShowOffer } from './types'

export default function Offers({ offers, busy, onAnswer, onFlip, onCancel, onOpenTable }: {
  offers: ShowOffer[]
  busy: boolean
  /** Take (true) or pass on (false) a counter; pass on a flip. */
  onAnswer: (o: ShowOffer, accept: boolean) => void
  /** Take a coin flip: opens the coin. */
  onFlip: (o: ShowOffer) => void
  onCancel: (o: ShowOffer) => void
  onOpenTable: (id: number) => void
}) {
  if (offers.length === 0) return <p className="text-sm text-muted">No offers yet. Open a table and make one: tap something, then Make an offer.</p>
  return (
    <ul className="space-y-2">
      {offers.map((o) => {
        const host = o.npc?.name ?? (o.seller ? o.seller.display_name || `@${o.seller.username}` : '')
        const tokens = num(o.tokens)
        const waitingOnYou = o.status === 'countered' || o.status === 'flip'
        return (
          <li key={o.id} className={`bg-card border rounded-xl px-3 py-2.5 space-y-2.5 ${waitingOnYou ? 'border-signal/60' : 'border-card-border'}`}>
            <div className="flex items-center gap-2">
              <HostFaces t={{ faces: o.npc?.faces ?? [], avatar_url: o.seller?.avatar_url ?? null, host, user_id: o.seller?.id ?? null }} size={28} />
              <button type="button" onClick={() => onOpenTable(o.table_id)} className="min-w-0 flex-1 text-left text-sm truncate hover:underline">
                At <span className="font-medium">{o.table_name}</span>
              </button>
              <span className={`text-[11px] font-medium shrink-0 ${o.status === 'accepted' ? 'text-emerald-600' : waitingOnYou || o.status === 'pending' ? 'text-signal' : 'text-muted'}`}>{STATUS_LABEL[o.status]}</span>
              <span className="font-mono text-[10px] text-muted shrink-0">{ago(o.resolved_at ?? o.answered_at ?? o.created_at)}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <SideRow label="You give" items={o.give} tokens={tokens} />
              <SideRow label="You get" items={o.want.map((w) => w.item)} tokens={0} />
            </div>
            {o.status === 'countered' && (
              <div className="space-y-1.5">
                <p className="text-xs"><span className="font-medium">{host}</span> would take <span className="font-mono font-semibold">{fmt(o.counter_tokens)} tk</span>{o.give.length ? ', plus what you offered' : ''}.</p>
                <div className="flex gap-1.5">
                  <button type="button" disabled={busy} onClick={() => onAnswer(o, true)} className="flex-1 min-h-10 rounded-lg bg-signal text-white text-xs font-semibold">Deal at {fmt(o.counter_tokens)} tk</button>
                  <button type="button" disabled={busy} onClick={() => onAnswer(o, false)} className="min-h-10 px-3 rounded-lg border border-card-border text-xs text-muted">Pass</button>
                </div>
              </div>
            )}
            {o.status === 'flip' && (
              <div className="space-y-1.5">
                <p className="text-xs"><span className="font-medium">{host}</span> offers a coin flip: heads <span className="font-mono font-semibold">{fmt(o.flip_tokens)} tk</span>, tails your <span className="font-mono font-semibold">{fmt(tokens)} tk</span>.</p>
                <div className="flex gap-1.5">
                  <button type="button" disabled={busy} onClick={() => onFlip(o)} className="flex-1 min-h-10 rounded-lg bg-amber-400 text-[#0E1726] text-xs font-bold">Flip for it</button>
                  <button type="button" disabled={busy} onClick={() => onAnswer(o, false)} className="min-h-10 px-3 rounded-lg border border-card-border text-xs text-muted">Pass</button>
                </div>
              </div>
            )}
            {o.status === 'accepted' && o.paid != null && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Yours for {fmt(o.paid)} tk{o.flip_seller_won != null ? `: the coin came up ${o.flip_seller_won ? 'heads, their price' : 'tails, your offer'}` : ''}.
              </p>
            )}
            {(o.status === 'failed' || o.status === 'expired') && (
              <p className="text-[11px] text-muted">
                {o.status === 'expired' ? (o.reason === 'closed' ? 'The table closed before it was answered. It comes back if they put the table up again soon.' : o.reason === 'restocked' ? 'The dealer packed that up for the night.' : 'It waited too long.')
                  : o.reason === 'gone' ? 'It sold, or came off the table, first.' : reasonText(o.reason)}
              </p>
            )}
            {o.status === 'pending' && <button type="button" disabled={busy} onClick={() => onCancel(o)} className="text-xs text-muted underline">Withdraw offer</button>}
          </li>
        )
      })}
    </ul>
  )
}
