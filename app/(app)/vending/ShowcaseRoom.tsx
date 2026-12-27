'use client'

import { useMemo, useState } from 'react'
import ConditionedCard, { type Condition } from './ConditionedCard'
import Slab from './Slab'
import BattleEmblem, { type BattleEmblemData } from './BattleEmblem'
import ShowcaseInspect from './ShowcaseInspect'

export interface ShowcaseItem extends Condition {
  slot: number
  /** null when the slot holds a sealed box. */
  user_card_id: number | null
  card_id: number | null
  name: string
  number: string
  rarity: string
  image_url: string
  set_code: string
  /** null when the card is raw rather than slabbed. */
  grade: number | null
  /** The plaque under it (v159), up to 40 characters. */
  note?: string | null
  /** A card, or a sealed booster box (v63; absent before means a card). */
  item_kind?: 'card' | 'box'
  user_box_id?: number | null
}

export interface Lighting {
  warmth: number
  brightness: number
  shelf: string
  /** white = the warmth slider, colour = a fixed hue, rgb = cycling. */
  light_mode?: 'white' | 'colour' | 'rgb'
  hue?: number
  /** The room's name (v159), shown over the shelves. */
  title?: string | null
}

export const SHELVES = 4
export const PER_SHELF = 3
export const SLOTS = SHELVES * PER_SHELF

export const SET_NAMES: Record<string, string> = {
  base1: 'Base Set', base2: 'Jungle', base3: 'Fossil', base4: 'Base Set 2', base5: 'Team Rocket', base6: 'Legendary Collection',
  gym1: 'Gym Heroes', gym2: 'Gym Challenge', neo1: 'Neo Genesis', neo2: 'Neo Discovery', neo3: 'Neo Revelation', neo4: 'Neo Destiny',
  op01: 'Romance Dawn', op02: 'Paramount War', op03: 'Pillars of Strength', op04: 'Kingdoms of Intrigue', op05: 'Awakening of the New Era', op06: 'Wings of the Captain',
  op07: '500 Years in the Future', op08: 'Two Legends',
  op09: 'Emperors in the New World', op10: 'Royal Blood',
  eb01: 'Memorial Collection', eb02: 'Anime 25th Collection', eb03: 'Heroines Edition',
  mlp01: 'Fantasy Wonderland',
  si1: 'Southern Islands',
  ecard1: 'Expedition', ecard2: 'Aquapolis', ecard3: 'Skyridge', ex1: 'EX Ruby & Sapphire', ex2: 'EX Sandstorm', ex3: 'EX Dragon',
  ex4: 'EX Team Magma vs Team Aqua', ex5: 'EX Hidden Legends',
  tc1: 'Topps Chrome Series 1', tc2: 'Topps Chrome Series 2',
  cd97: 'Carddass 1997',
}

/**
 * Plank face, its lit edge, and the back wall the shelf hangs on. Every finish
 * is open to every member (the first four from v29, the rest v159).
 * `wallArt` paints over the plain wall colour; `glass` makes the planks clear
 * and puts a pane over the front of the cabinet.
 */
export const SHELF_STYLES: Record<string, { label: string; face: string; edge: string; wall: string; wallArt?: string; glass?: boolean; plaque?: string }> = {
  oak:    { label: 'Oak', face: '#a9762f', edge: '#d8a257', wall: '#2a1f16' },
  walnut: { label: 'Walnut', face: '#5a3824', edge: '#8a5a38', wall: '#241812' },
  maple:  { label: 'Maple', face: '#d4b07a', edge: '#f0d6a6', wall: '#3a2e22' },
  cherry: { label: 'Cherry', face: '#8a3b22', edge: '#c0603c', wall: '#2a1410' },
  ebony:  { label: 'Ebony', face: '#1c1917', edge: '#57534e', wall: '#0c0a09' },
  slate:  { label: 'Slate', face: '#3d434d', edge: '#656d79', wall: '#171a1f' },
  white:  { label: 'White', face: '#ddd8cf', edge: '#f6f2ea', wall: '#2b2a28' },
  marble: {
    label: 'Marble', face: '#e7e5e4', edge: '#fafaf9', wall: '#3f3c3a',
    wallArt: 'linear-gradient(118deg, transparent 0 22%, rgba(255,255,255,0.07) 23%, transparent 25% 58%, rgba(255,255,255,0.05) 59%, transparent 61%), ' +
             'linear-gradient(64deg, transparent 0 40%, rgba(255,255,255,0.06) 41%, transparent 43%), ' +
             'radial-gradient(120% 80% at 30% 20%, #57534e 0%, #3f3c3a 60%, #292524 100%)',
  },
  glass:  { label: 'Glass cabinet', face: 'rgba(186,230,253,0.35)', edge: 'rgba(240,249,255,0.9)', wall: '#0f1a24', glass: true },
  brass:  { label: 'Brass', face: '#a16207', edge: '#fde68a', wall: '#1c1408', plaque: '#fde68a' },
  carbon: {
    label: 'Carbon', face: '#27272a', edge: '#71717a', wall: '#111113',
    wallArt: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0 4px, transparent 4px 8px), ' +
             'repeating-linear-gradient(-45deg, rgba(0,0,0,0.25) 0 4px, transparent 4px 8px)',
  },
  velvet: {
    label: 'Velvet', face: '#6b4a1f', edge: '#d4a24c', wall: '#3b0a14',
    wallArt: 'radial-gradient(90% 70% at 50% 35%, #5c1020 0%, #3b0a14 55%, #22050b 100%)',
  },
}

/** The finishes in the order the picker lists them. */
export const SHELF_OPTIONS = Object.entries(SHELF_STYLES).map(([value, s]) => ({ value, label: s.label }))

/**
 * The lamp colour, cold white through warm amber.
 *
 * Returned as an "r, g, b" string so callers can set their own alpha, which
 * they need constantly - the same colour appears as a bulb, a wash and a
 * bounce off the plank at three different strengths.
 */
export function lightRgb(warmth: number): string {
  const t = Math.max(0, Math.min(100, warmth)) / 100
  const r = Math.round(186 + (255 - 186) * t)
  const g = Math.round(214 + (198 - 214) * t)
  const b = Math.round(255 + (118 - 255) * t)
  return `${r}, ${g}, ${b}`
}

/** Saturated lamp colour for a hue, in the same "r, g, b" form. */
export function hueRgb(hue: number, sat = 0.82, light = 0.62): string {
  const h = ((hue % 360) + 360) % 360 / 60
  const c = (1 - Math.abs(2 * light - 1)) * sat
  const x = c * (1 - Math.abs((h % 2) - 1))
  const m = light - c / 2
  const [r, g, b] =
    h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x]
    : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x]
  return [r, g, b].map((v) => Math.round((v + m) * 255)).join(', ')
}

/**
 * The lamp colour for a room, whichever mode it is in.
 *
 * `rgb` starts at red and is cycled by a CSS hue-rotate on the light layers
 * only - rotating the whole room would drag the card art round with it.
 */
export function lightColor(l: Lighting): string {
  if (l.light_mode === 'rgb') return hueRgb(0)
  if (l.light_mode === 'colour') return hueRgb(l.hue ?? 280)
  return lightRgb(l.warmth)
}

export function ShowcaseItemArt({ item }: { item: ShowcaseItem }) {
  // A sealed box stands on the shelf as itself: wider than a card, so it
  // sits on the plank at its own height rather than squeezed into a card's.
  if (item.item_kind === 'box') {
    return (
      <img src={item.image_url} alt={item.name}
           className="w-full object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.55)]" />
    )
  }
  const setName = SET_NAMES[item.set_code] ?? item.set_code
  if (item.grade != null) {
    return (
      <Slab
        condition={item} grade={item.grade} src={item.image_url} alt={item.name}
        name={item.name} number={item.number} setCode={item.set_code} setName={setName}
        className="w-full"
      />
    )
  }
  return (
    <ConditionedCard
      src={item.image_url} alt={item.name} condition={item} rarity={item.rarity}
      detail="full" className="w-full aspect-[245/342] rounded-[3%] shadow-lg"
    />
  )
}

/**
 * A trainer's display room.
 *
 * The owner's own view passes `onSlotClick` to make the slots open their
 * picker. Everyone else can tap a thing on the shelf to see it up close.
 * `moving` marks the slot whose thing is being moved, while its owner picks
 * where it goes.
 */
export default function ShowcaseRoom({
  items, lighting, onSlotClick, emblem = null, moving = null,
}: {
  items: ShowcaseItem[]
  lighting: Lighting
  onSlotClick?: (slot: number) => void
  /** The Champion's Emblem (v87), drawn in its slot when it's on display. */
  emblem?: BattleEmblemData | null
  moving?: number | null
}) {
  const bySlot = useMemo(() => {
    const m = new Map<number, ShowcaseItem>()
    for (const it of items) m.set(it.slot, it)
    return m
  }, [items])
  const [inspecting, setInspecting] = useState<number | null>(null)

  const rgb = lightColor(lighting)
  // Applied to the light layers only. Rotating the whole room would spin the
  // hue of every card as well, which is the one thing that must stay true.
  const cycling = lighting.light_mode === 'rgb' ? 'sc-rgb' : ''
  // Never fully dark: at zero the room is dim, not off, or an empty showcase
  // would look broken rather than unlit.
  const b = 0.18 + (Math.max(0, Math.min(100, lighting.brightness)) / 100) * 0.82
  const style = SHELF_STYLES[lighting.shelf] ?? SHELF_STYLES.oak
  const plaqueInk = style.plaque ?? '#e7d3a8'
  const title = lighting.title?.trim()

  return (
    <div className="relative rounded-2xl overflow-hidden" style={{ background: style.wallArt ? `${style.wallArt}, ${style.wall}` : style.wall }}>
      {/* The wall picks up a little of the lamp, which is what stops a warm
          room and a cold one from looking like the same room. Its own layer,
          so the cycle can rotate it without touching the cards. */}
      <div
        className={`absolute inset-0 pointer-events-none ${cycling}`}
        style={{
          background:
            `linear-gradient(180deg, rgba(${rgb},${(b * 0.13).toFixed(3)}) 0%, ` +
            `rgba(${rgb},0) 55%)`,
        }}
      />

      {/* The room's name, on a small sign over the top shelf. */}
      {title && (
        <div className="relative flex justify-center pt-3 -mb-1">
          <p
            className="max-w-[85%] truncate rounded-md px-3 py-1 font-display text-[13px] font-semibold tracking-wide"
            style={{
              color: plaqueInk,
              background: 'linear-gradient(180deg, rgba(0,0,0,0.45), rgba(0,0,0,0.25))',
              boxShadow: `inset 0 0 0 1px ${plaqueInk}55, 0 2px 6px rgba(0,0,0,0.4)`,
              textShadow: `0 0 ${(4 + b * 6).toFixed(0)}px rgba(${rgb},${(b * 0.5).toFixed(3)})`,
            }}
          >
            {title}
          </p>
        </div>
      )}

      <div className="relative px-3 pt-4 pb-3 space-y-5">
        {Array.from({ length: SHELVES }, (_, shelfIndex) => (
          <div key={shelfIndex} className="relative">
            {/* The strip light above this shelf. */}
            <div
              className={`absolute left-[8%] right-[8%] -top-1 h-[2px] rounded-full pointer-events-none ${cycling}`}
              style={{
                background: `rgba(${rgb},${(b * 0.95).toFixed(3)})`,
                boxShadow: `0 0 ${(10 + b * 20).toFixed(0)}px ${(3 + b * 7).toFixed(0)}px rgba(${rgb},${(b * 0.45).toFixed(3)})`,
              }}
            />
            {/* Its wash falling over whatever is on the shelf. */}
            <div
              className={`absolute inset-x-0 top-0 bottom-2 pointer-events-none ${cycling}`}
              style={{
                background: `linear-gradient(180deg, rgba(${rgb},${(b * 0.3).toFixed(3)}) 0%, rgba(${rgb},0) 72%)`,
              }}
            />

            <div className="relative grid gap-2.5 items-end px-2 pt-3"
                 style={{ gridTemplateColumns: `repeat(${PER_SHELF}, minmax(0,1fr))` }}>
              {Array.from({ length: PER_SHELF }, (_, col) => {
                const slot = shelfIndex * PER_SHELF + col
                const item = bySlot.get(slot)
                const shown = !item && emblem?.showcase_slot === slot
                const owner = !!onSlotClick
                const isMoving = moving === slot
                const target = moving != null && !isMoving

                const content = item
                  ? <ShowcaseItemArt item={item} />
                  : shown ? <BattleEmblem emblem={emblem!} />
                  : (
                    <div
                      className="w-full aspect-[100/161] rounded-lg flex items-center justify-center"
                      style={{
                        border: `1px dashed rgba(${rgb},${(b * (target ? 0.75 : 0.3)).toFixed(3)})`,
                        background: target ? `rgba(${rgb},0.08)` : `rgba(255,255,255,0.03)`,
                      }}
                    >
                      {owner && (
                        <span className="text-lg leading-none" style={{ color: `rgba(${rgb},${(b * 0.7).toFixed(3)})` }}>
                          {target ? '↓' : '+'}
                        </span>
                      )}
                    </div>
                  )

                const label = owner
                  ? moving != null
                    ? (isMoving ? 'Keep it where it is' : item ? `Swap with ${item.name}` : shown ? "Swap with the Champion's Emblem" : `Move it to slot ${slot + 1}`)
                    : item ? `Change ${item.name} on shelf` : shown ? "Change the Champion's Emblem on the shelf" : `Add a card to slot ${slot + 1}`
                  : item ? `Look at ${item.name} up close` : shown ? "Look at the Champion's Emblem up close" : ''

                return (
                  <div key={slot} className="relative">
                    {owner || item || shown ? (
                      <button
                        onClick={() => (owner ? onSlotClick(slot) : setInspecting(slot))}
                        className={`block w-full transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded-lg ${
                          isMoving ? '-translate-y-1.5 ring-2 ring-signal ring-offset-2 ring-offset-transparent' : ''}`}
                        aria-label={label}
                      >
                        {content}
                      </button>
                    ) : content}

                    {/* What the plank throws back up under the item. */}
                    {(item || shown) && (
                      <div
                        className="absolute inset-x-1 -bottom-0.5 h-2 rounded-[50%] pointer-events-none blur-[2px]"
                        style={{ background: `rgba(0,0,0,${(0.55 - b * 0.2).toFixed(3)})` }}
                      />
                    )}
                  </div>
                )
              })}
            </div>

            {/* The plank itself: a lit front edge over a shadowed face. Glass
                is clear, with a bright line where the light catches it. */}
            <div className="relative mt-1">
              <div className="h-[3px] rounded-t-sm"
                   style={{ background: style.edge, opacity: 0.35 + b * 0.65 }} />
              <div className="h-[9px] rounded-b-sm"
                   style={style.glass ? {
                     background: `linear-gradient(180deg, ${style.face} 0%, rgba(186,230,253,0.08) 100%)`,
                     boxShadow: `0 6px 14px rgba(${rgb},${(b * 0.18).toFixed(3)})`,
                   } : {
                     background: `linear-gradient(180deg, ${style.face} 0%, rgba(0,0,0,0.55) 100%)`,
                     boxShadow: '0 6px 12px rgba(0,0,0,0.55)',
                   }} />
            </div>

            {/* Plaques, one under each thing that has one. */}
            {Array.from({ length: PER_SHELF }, (_, col) => bySlot.get(shelfIndex * PER_SHELF + col)?.note).some(Boolean) && (
              <div className="grid gap-2.5 px-2 mt-1"
                   style={{ gridTemplateColumns: `repeat(${PER_SHELF}, minmax(0,1fr))` }}>
                {Array.from({ length: PER_SHELF }, (_, col) => {
                  const note = bySlot.get(shelfIndex * PER_SHELF + col)?.note
                  return (
                    <div key={col} className="flex justify-center min-w-0">
                      {note && (
                        <span
                          className="max-w-full rounded-[3px] px-1.5 py-[1px] text-[9px] leading-tight font-medium text-center line-clamp-2 break-words"
                          style={{
                            color: '#1c1408',
                            background: `linear-gradient(180deg, ${plaqueInk} 0%, #b08d4a 100%)`,
                            boxShadow: '0 1px 2px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.5)',
                          }}
                        >
                          {note}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* The front pane of a glass cabinet: a couple of soft reflections. */}
      {style.glass && (
        <div
          className="absolute inset-0 pointer-events-none rounded-2xl"
          style={{
            background:
              'linear-gradient(115deg, rgba(255,255,255,0.07) 0 14%, transparent 14% 62%, rgba(255,255,255,0.045) 62% 66%, transparent 66%)',
            boxShadow: 'inset 0 0 0 2px rgba(226,232,240,0.25), inset 0 0 24px rgba(186,230,253,0.08)',
          }}
          aria-hidden
        />
      )}

      {lighting.light_mode === 'rgb' && (
        <style>{`
          @keyframes scRgb { to { filter: hue-rotate(360deg); } }
          .sc-rgb { animation: scRgb 8s linear infinite; }
          @media (prefers-reduced-motion: reduce) {
            /* Still coloured, just not moving. */
            .sc-rgb { animation: none; filter: hue-rotate(265deg); }
          }
        `}</style>
      )}

      {!onSlotClick && (
        <ShowcaseInspect items={items} emblem={emblem} slot={inspecting} onSlot={setInspecting} />
      )}
    </div>
  )
}
