'use client'

import { useCallback, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import ConditionedCard, { RIP_CORNERS } from './ConditionedCard'
import Slab, { GRADE_LABEL, gradeInk } from './Slab'
import BattleEmblem, { type BattleEmblemData } from './BattleEmblem'
import { SET_NAMES, type ShowcaseItem } from './ShowcaseRoom'
import { rarityName } from '@/lib/vending/games'

/** Damage you can see, in words, as the collection's enlarged view says it. */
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

const rarityInk = (r: string) =>
  r === 'H' ? 'text-amber-300' : r === 'S' ? 'text-fuchsia-300' : r === 'P' ? 'text-sky-300' : r === 'V' ? 'text-slate-200' : 'text-white/60'

/**
 * One thing from a showcase, enlarged: a card (raw or slabbed), a sealed box
 * or the Champion's Emblem, with what it is and its plaque. The arrows step
 * through the room's other things in shelf order. `slot` null is closed.
 */
export default function ShowcaseInspect({
  items, emblem = null, slot, onSlot,
}: {
  items: ShowcaseItem[]
  emblem?: BattleEmblemData | null
  slot: number | null
  onSlot: (slot: number | null) => void
}) {
  // Every filled slot, in shelf order, so the arrows walk the room.
  const order = useMemo(() => {
    const s = new Set(items.map((i) => i.slot))
    if (emblem?.showcase_slot != null) s.add(emblem.showcase_slot)
    return [...s].sort((a, b) => a - b)
  }, [items, emblem])
  const at = slot == null ? -1 : order.indexOf(slot)
  const step = useCallback((d: number) => {
    const n = at + d
    if (n >= 0 && n < order.length) onSlot(order[n])
  }, [at, order, onSlot])

  useEffect(() => {
    if (slot == null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSlot(null)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [slot, step, onSlot])

  if (slot == null || at < 0 || typeof document === 'undefined') return null
  const item = items.find((i) => i.slot === slot) ?? null
  const isEmblem = !item && emblem?.showcase_slot === slot
  const name = item ? item.name : "Champion's Emblem"
  const setName = item ? SET_NAMES[item.set_code] ?? item.set_code : ''
  const box = item?.item_kind === 'box'
  const damage = item && !box && item.grade == null ? damageNotes(item) : []

  const arrow = (d: -1 | 1) => (
    <button
      onClick={(e) => { e.stopPropagation(); step(d) }}
      disabled={d < 0 ? at === 0 : at === order.length - 1}
      className={`absolute ${d < 0 ? 'left-2' : 'right-2'} top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center disabled:opacity-20 hover:bg-white/20 transition-colors`}
      aria-label={d < 0 ? 'Previous on the shelf' : 'Next on the shelf'}
    >
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d={d < 0 ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  )

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/85 flex flex-col items-center justify-center p-4 gap-3"
      onClick={() => onSlot(null)}
      role="dialog"
      aria-modal="true"
      aria-label={`${name}, enlarged`}
    >
      <button
        onClick={() => onSlot(null)}
        className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
        aria-label="Close"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {order.length > 1 && arrow(-1)}

      {/* Capped near the art's own resolution, so enlarging doesn't just
          magnify compression. */}
      <div onClick={(e) => e.stopPropagation()} className="w-[min(72vw,330px)]">
        {isEmblem ? <BattleEmblem emblem={emblem!} />
          : box ? <img src={item!.image_url} alt={name} className="w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.6)]" />
          : item!.grade != null ? (
            <Slab condition={item!} grade={item!.grade} src={item!.image_url} alt={name}
                  name={name} number={item!.number} setCode={item!.set_code} setName={setName} className="w-full" />
          ) : (
            <ConditionedCard src={item!.image_url} alt={name} condition={item!} rarity={item!.rarity}
                             detail="full" className="w-full aspect-[245/342] rounded-lg" />
          )}
      </div>

      {order.length > 1 && arrow(1)}

      <div className="text-center max-w-[min(86vw,360px)]" onClick={(e) => e.stopPropagation()}>
        <p className="text-white font-semibold text-sm">{name}</p>
        {item && !box && (
          <p className={`text-xs font-medium ${rarityInk(item.rarity)}`}>
            {rarityName(item.rarity, item.set_code)} · {setName} · #{item.number}
          </p>
        )}
        {box && <p className="text-xs text-white/60">Sealed booster box · {setName}</p>}
        {isEmblem && (
          <p className="text-xs text-amber-200/80">For finishing the battle game</p>
        )}
        {item?.grade != null && (
          <p className="font-mono text-[11px] mt-0.5" style={{ color: gradeInk(item.grade) }}>
            Graded {item.grade} · {GRADE_LABEL[item.grade] ?? ''}
          </p>
        )}
        {damage.length > 0 && (
          <p className="font-mono text-[10px] text-red-300/80 mt-0.5">{damage.join(' · ')}</p>
        )}
        {item?.note && (
          <p className="mt-2 inline-block rounded px-2 py-0.5 text-xs font-medium text-[#1c1408]"
             style={{ background: 'linear-gradient(180deg, #e7d3a8 0%, #b08d4a 100%)' }}>
            {item.note}
          </p>
        )}
        {order.length > 1 && (
          <p className="font-mono text-[10px] text-white/35 mt-2">{at + 1} of {order.length} on display</p>
        )}
      </div>
    </div>,
    document.body,
  )
}
