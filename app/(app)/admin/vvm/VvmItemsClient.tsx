'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'

export interface SetItem {
  set_code: string
  set_name: string
  image_url: string
  artCount: number
  description: string | null
  /** null = unlimited, which is how every set behaved before this existed. */
  totalQuantity: number | null
  claimedQuantity: number
}

const DESCRIPTION_MAX = 500

export default function VvmItemsClient({ sets }: { sets: SetItem[] }) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const toast = useToast()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({})
  const [savingQty, setSavingQty] = useState<string | null>(null)

  async function handleSaveQuantity(setCode: string, raw: string, resetClaimed: boolean) {
    const trimmed = raw.trim()
    const total = trimmed === '' ? null : Number(trimmed)
    if (total !== null && (!Number.isInteger(total) || total < 0)) {
      showToast('Quantity must be a whole number, or blank for unlimited.')
      return
    }
    setSavingQty(setCode)
    const supabase = createClient()
    const { error } = await supabase.rpc('set_vending_set_quantity', {
      p_set_code: setCode,
      p_total: total,
      p_reset_claimed: resetClaimed,
    })
    setSavingQty(null)
    if (error) { showToast('Failed to save quantity.'); return }
    showToast(
      total === null ? 'Set to unlimited.'
      : resetClaimed ? `Restocked to ${total}.`
      : `Limit set to ${total}.`
    )
    setQtyDrafts((d) => {
      const next = { ...d }
      delete next[setCode]
      return next
    })
    startTransition(() => router.refresh())
  }

  const showToast = (msg: string) => toast.show(msg)

  async function handleSave(setCode: string, value: string) {
    setSaving(setCode)
    const supabase = createClient()
    const trimmed = value.trim()
    const { error } = await supabase
      .from('vending_set_info')
      .upsert(
        { set_code: setCode, description: trimmed || null, updated_at: new Date().toISOString() },
        { onConflict: 'set_code' }
      )
    setSaving(null)
    if (error) { showToast('Failed to save.'); return }
    showToast(trimmed ? 'Description saved.' : 'Description cleared.')
    setDrafts((d) => {
      const next = { ...d }
      delete next[setCode]
      return next
    })
    startTransition(() => router.refresh())
  }

  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {sets.map((s) => {
        const draft = drafts[s.set_code]
        const value = draft ?? s.description ?? ''
        const dirty = draft !== undefined && draft.trim() !== (s.description ?? '')
        const qDraft = qtyDrafts[s.set_code]
        const qValue = qDraft ?? (s.totalQuantity == null ? '' : String(s.totalQuantity))
        const qDirty = qDraft !== undefined &&
          qDraft.trim() !== (s.totalQuantity == null ? '' : String(s.totalQuantity))
        const left = s.totalQuantity == null ? null : Math.max(0, s.totalQuantity - s.claimedQuantity)
        const out = left === 0
        const open = draft !== undefined
        return (
          <li key={s.set_code} className={`bg-card border rounded-2xl p-3 space-y-2.5 ${out ? 'border-red-500/40' : 'border-card-border'}`}>
            <div className="flex items-start gap-3">
              <img
                src={s.image_url}
                alt=""
                className="w-10 h-14 object-contain rounded bg-paper shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm leading-tight">{s.set_name}</p>
                <p className="font-mono text-[11px] text-muted">
                  {s.set_code} · {s.artCount} wrapper{s.artCount === 1 ? '' : 's'}
                </p>
                <p className={`font-mono text-[11px] mt-0.5 ${out ? 'text-red-500 font-semibold' : left === null ? 'text-muted' : 'text-ink'}`}>
                  {left === null ? 'Unlimited' : out ? 'Sold out' : `${left} of ${s.totalQuantity} left`}
                  {s.claimedQuantity > 0 && <span className="text-muted font-normal"> · {s.claimedQuantity} sold</span>}
                </p>
              </div>
            </div>

            {/* ── Inventory ── */}
            <div className="flex gap-1.5">
              <input
                type="number"
                min={0}
                value={qValue}
                onChange={(e) => setQtyDrafts((d) => ({ ...d, [s.set_code]: e.target.value }))}
                placeholder="Unlimited"
                aria-label={`Packs of ${s.set_name} in the machine (blank for unlimited)`}
                title="Packs in the machine. Blank means unlimited."
                className="min-w-0 flex-1 bg-paper border border-card-border rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-signal placeholder:text-muted"
              />
              <button
                onClick={() => handleSaveQuantity(s.set_code, qValue, false)}
                disabled={!qDirty || savingQty === s.set_code}
                className="px-3 text-xs font-medium text-signal border border-signal/30 rounded-lg hover:bg-signal/10 transition-colors disabled:opacity-40"
              >
                {savingQty === s.set_code ? '…' : 'Save'}
              </button>
              {s.totalQuantity != null && s.claimedQuantity > 0 && (
                <button
                  onClick={() => handleSaveQuantity(s.set_code, qValue, true)}
                  disabled={savingQty === s.set_code}
                  className="shrink-0 text-xs font-medium text-muted border border-card-border rounded-lg px-2.5 hover:text-ink transition-colors disabled:opacity-40"
                  title="Set the sold counter back to zero, refilling the machine"
                >
                  Restock
                </button>
              )}
            </div>

            {/* ── Description: a line of it, opened to edit ── */}
            {open ? (
              <div className="space-y-1.5">
                <textarea
                  value={value}
                  onChange={(e) => setDrafts((d) => ({ ...d, [s.set_code]: e.target.value }))}
                  rows={3}
                  maxLength={DESCRIPTION_MAX}
                  autoFocus
                  placeholder="What a shopper sees when they tap this item…"
                  className="w-full bg-paper border border-card-border rounded-xl px-3 py-2 text-sm outline-none focus:border-signal resize-none placeholder:text-muted"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-muted">
                    {value.length}/{DESCRIPTION_MAX}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setDrafts((d) => {
                        const next = { ...d }
                        delete next[s.set_code]
                        return next
                      })}
                      className="text-xs font-medium text-muted border border-card-border rounded-lg px-2.5 py-1 hover:text-ink transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleSave(s.set_code, value)}
                      disabled={!dirty || saving === s.set_code}
                      className="text-xs font-medium text-signal border border-signal/30 rounded-lg px-3 py-1 hover:bg-signal/10 transition-colors disabled:opacity-40"
                    >
                      {saving === s.set_code ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setDrafts((d) => ({ ...d, [s.set_code]: s.description ?? '' }))}
                className="w-full text-left rounded-lg px-2.5 py-1.5 bg-paper border border-transparent hover:border-card-border transition-colors"
                title="Edit the description"
              >
                <span className={`block text-xs leading-snug line-clamp-2 ${s.description ? 'text-ink' : 'text-muted italic'}`}>
                  {s.description || 'No description yet. Tap to add one.'}
                </span>
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
