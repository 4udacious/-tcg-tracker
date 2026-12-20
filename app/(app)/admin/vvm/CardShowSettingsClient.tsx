'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { fmt, num } from '../../vending/tokens'

export type CardShowSettings = {
  is_open: boolean; table_rent: number | string; table_days: number; cart_minutes: number; case_slots: number; sealed_slots: number
  npc_accept_pct: number; npc_flip_pct: number; sealed_markup_min: number | string; sealed_markup_max: number | string
}

/**
 * The card show (v128): open or closed, what a member's table costs and for how long, how long a cart holds,
 * how much a table takes, and how the dealers haggle and mark up sealed product (set_show_settings). And a fresh
 * day's stock for every dealer, now (show_admin_restock).
 */
export default function CardShowSettingsClient({ settings }: { settings: CardShowSettings }) {
  const toast = useToast()
  const [open, setOpen] = useState(settings.is_open)
  const [rent, setRent] = useState(fmt(settings.table_rent))
  const [days, setDays] = useState(String(settings.table_days))
  const [cart, setCart] = useState(String(settings.cart_minutes))
  const [caseSlots, setCaseSlots] = useState(String(settings.case_slots))
  const [sealedSlots, setSealedSlots] = useState(String(settings.sealed_slots))
  const [accept, setAccept] = useState(String(settings.npc_accept_pct))
  const [flip, setFlip] = useState(String(settings.npc_flip_pct))
  const [mkMin, setMkMin] = useState(fmt(settings.sealed_markup_min))
  const [mkMax, setMkMax] = useState(fmt(settings.sealed_markup_max))
  const [saving, setSaving] = useState(false)

  async function save(nextOpen = open) {
    const toggled = nextOpen !== open
    const v = { rent: num(rent), days: Math.round(num(days)), cart: Math.round(num(cart)), cs: Math.round(num(caseSlots)), ss: Math.round(num(sealedSlots)),
      acc: Math.round(num(accept)), fl: Math.round(num(flip)), mn: num(mkMin), mx: num(mkMax) }
    if (v.rent < 0 || v.days < 1 || v.days > 31) { toast.show('Rent is 0 or more, for 1 to 31 days.'); return }
    if (v.cart < 1 || v.cart > 60) { toast.show('A cart holds for 1 to 60 minutes.'); return }
    if (v.cs < 1 || v.cs > 60 || v.ss < 0 || v.ss > 60) { toast.show('The case holds 1 to 60; the sealed shelf 0 to 60.'); return }
    if (v.acc < 50 || v.acc > 100 || v.fl < 10 || v.fl > v.acc) { toast.show('Dealers take 50% to 100% of the ask, and flip from 10% up to that.'); return }
    if (v.mn < 1 || v.mx < v.mn) { toast.show('The sealed markup is at least 1×, its top no lower than its bottom.'); return }
    setSaving(true)
    const { error } = await createClient().rpc('set_show_settings', {
      p_open: nextOpen, p_rent: v.rent, p_days: v.days, p_cart_minutes: v.cart, p_case_slots: v.cs, p_sealed_slots: v.ss,
      p_accept_pct: v.acc, p_flip_pct: v.fl, p_markup_min: v.mn, p_markup_max: v.mx,
    })
    setSaving(false)
    if (error) { toast.show(`Couldn't save: ${error.message}`); return }
    setOpen(nextOpen)
    toast.show(!toggled ? 'Card show saved.' : nextOpen ? 'The card show is open to members.' : 'The card show is closed: hidden from members.')
  }

  async function restock() {
    setSaving(true)
    const { data, error } = await createClient().rpc('show_admin_restock')
    setSaving(false)
    toast.show(error ? `Couldn't restock: ${error.message}` : `The dealers laid out ${data} things.`)
  }

  const field = (label: string, value: string, set: (v: string) => void, hint: string, unit = '') => (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <span className="block text-xs text-muted">{hint}</span>
      <span className="mt-1 flex items-center gap-2">
        <input type="number" inputMode="decimal" value={value} onChange={(e) => set(e.target.value)}
          className="w-28 h-10 px-3 rounded-lg border border-card-border bg-card font-mono" />
        {unit && <span className="text-xs text-muted">{unit}</span>}
      </span>
    </label>
  )

  return (
    <section className="space-y-4 rounded-2xl border border-card-border bg-card p-4 max-w-lg">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold">Card show</h2>
          <p className="text-xs text-muted">Members rent a table for a week and sell singles, slabs and sealed product from it, or trade from their binder. Four dealers (Herb &amp; Paul, Brian, Mika, Grant) lay out fresh stock each morning.</p>
          <p className="text-xs text-muted mt-1">{open ? 'Open: members see it on the VVM page once the Hoenn & Sinnoh update is on (Game).' : 'Closed: hidden from members. Admins still see it, and can rent a table and buy to try it out.'}</p>
        </div>
        <button type="button" onClick={() => save(!open)} disabled={saving}
          className={`shrink-0 h-9 px-3 rounded-lg text-sm font-medium ${open ? 'bg-emerald-600 text-white' : 'border border-card-border'}`}>
          {open ? 'Open' : 'Closed'}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {field('Table rent', rent, setRent, 'What a table costs.', 'tokens')}
        {field('For', days, setDays, 'How long it stays up.', 'days')}
        {field('Cart hold', cart, setCart, 'How long a cart keeps a thing.', 'minutes')}
        {field('Display case', caseSlots, setCaseSlots, 'Singles and slabs a table holds.', 'slots')}
        {field('Sealed shelf', sealedSlots, setSealedSlots, 'Packs and boxes a table holds.', 'slots')}
      </div>
      <div className="space-y-3 border-t border-card-border pt-4">
        <h3 className="font-display font-semibold">The dealers</h3>
        <div className="grid grid-cols-2 gap-4">
          {field('Take an offer at', accept, setAccept, 'Of their asking price, or more.', '%')}
          {field('Flip a coin from', flip, setFlip, 'Up to the line above.', '%')}
          {field('Sealed markup from', mkMin, setMkMin, 'Times the machine’s price.', '×')}
          {field('to', mkMax, setMkMax, 'Each item picks a price in between.', '×')}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => save()} disabled={saving} className="h-10 px-4 rounded-lg bg-ink text-white text-sm font-medium disabled:opacity-50">
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={restock} disabled={saving} className="h-10 px-4 rounded-lg border border-card-border text-sm font-medium disabled:opacity-50">
          Restock the dealers now
        </button>
      </div>
    </section>
  )
}
