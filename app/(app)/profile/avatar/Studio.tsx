'use client'

/*
 * The avatar studio: build your character from the drawn parts, see it head to toe and as your round picture, and
 * save it. Parts you haven't unlocked can be tried on: a shop part can be bought here, an earned one says what
 * earns it, and neither can be saved until it's yours (avatar_save checks again).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { BUST, FULL, TILE, colorsUsed, type Box } from '@/lib/avatar/compose'
import { drawAvatar, drawPosed, preload } from '@/lib/avatar/compose.client'
import { POSED_FULL, POSE_TILE, RIG_ENABLED, poseReady } from '@/lib/avatar/rig'
import { cardImageOk, pickSlabCard, type ShowcaseCard } from '@/lib/avatar/slab'
import {
  CLOTH, EYES, HAIR, HAIR_SPECIAL, PARTS, SKIN, SLAB_BEST, normalize, randomConfig,
  type AvatarConfig, type ColorSlot, type Slot,
} from '@/lib/avatar/parts'

export interface StudioItem {
  key: string
  kind: 'earn' | 'shop'
  name: string
  price: number | null
  how: string | null
  on_sale: boolean
  owned: boolean
}
export interface StudioState {
  items: StudioItem[]
  balance: number
  avatar: unknown
  avatar_at: string | null
}

type Row =
  | { kind: 'part'; slot: Slot; label: string }
  | { kind: 'color'; slot: ColorSlot; label: string; palette: string[]; show?: (c: AvatarConfig) => boolean }
  | { kind: 'hairSpecial'; label: string }
  | { kind: 'slab'; label: string }

/** A colour row shows only while something on the character is drawn in it. */
const uses = (slot: Slot, color: ColorSlot) => (c: AvatarConfig) => colorsUsed(slot, c[slot]).includes(color)

/** The Pose tab, once the posable parts are in (rig.ts). */
const POSE_TAB = { id: 'pose', label: 'Pose', rows: [{ kind: 'part', slot: 'pose', label: 'Pose' } as Row, { kind: 'slab', label: 'Card in the slab' } as Row] }

const BASE_TABS: { id: string; label: string; rows: Row[] }[] = [
  { id: 'face', label: 'Face', rows: [
    { kind: 'color', slot: 'skin', label: 'Skin', palette: SKIN },
    { kind: 'part', slot: 'face', label: 'Face shape' },
    { kind: 'part', slot: 'eyes', label: 'Eyes' },
    { kind: 'color', slot: 'eyeColor', label: 'Eye colour', palette: EYES, show: (c) => c.eyes !== 'happy' },
    { kind: 'part', slot: 'brows', label: 'Brows' },
    { kind: 'part', slot: 'mouth', label: 'Mouth' },
    { kind: 'part', slot: 'cheeks', label: 'Cheeks' },
    { kind: 'part', slot: 'facial', label: 'Facial hair' },
  ] },
  { id: 'hair', label: 'Hair', rows: [
    { kind: 'part', slot: 'hair', label: 'Style' },
    { kind: 'color', slot: 'hairColor', label: 'Colour', palette: HAIR },
    { kind: 'hairSpecial', label: 'Special colours' },
  ] },
  { id: 'clothes', label: 'Clothes', rows: [
    { kind: 'part', slot: 'top', label: 'Top' },
    { kind: 'color', slot: 'topColor', label: 'Top colour', palette: CLOTH, show: uses('top', 'topColor') },
    { kind: 'color', slot: 'top2Color', label: 'Second colour', palette: CLOTH, show: uses('top', 'top2Color') },
    { kind: 'part', slot: 'bottom', label: 'Bottoms' },
    { kind: 'color', slot: 'bottomColor', label: 'Bottoms colour', palette: CLOTH, show: uses('bottom', 'bottomColor') },
    { kind: 'part', slot: 'shoes', label: 'Shoes' },
    { kind: 'color', slot: 'shoeColor', label: 'Shoe colour', palette: CLOTH, show: uses('shoes', 'shoeColor') },
  ] },
  { id: 'extras', label: 'Extras', rows: [
    { kind: 'part', slot: 'hat', label: 'Hat' },
    { kind: 'color', slot: 'hatColor', label: 'Hat colour', palette: CLOTH, show: uses('hat', 'hatColor') },
    { kind: 'part', slot: 'glasses', label: 'Glasses' },
    { kind: 'part', slot: 'acc', label: 'Accessory' },
    { kind: 'color', slot: 'accColor', label: 'Accessory colour', palette: CLOTH, show: uses('acc', 'accColor') },
    { kind: 'part', slot: 'pin', label: 'Pin' },
    { kind: 'part', slot: 'back', label: 'Cape' },
  ] },
  { id: 'bg', label: 'Background', rows: [
    { kind: 'part', slot: 'bg', label: 'Background' },
    { kind: 'color', slot: 'bgColor', label: 'Colour', palette: CLOTH, show: (c) => ['solid', 'dots', 'stripes'].includes(c.bg) },
  ] },
]
const tabsNow = () => (RIG_ENABLED ? [POSE_TAB, ...BASE_TABS] : BASE_TABS)

/** A config's identity, for comparing and for redrawing only when it changes. */
const ident = (c: AvatarConfig) => JSON.stringify(normalize(c))

/** The locked parts a config uses that you haven't unlocked, as their items. */
function lockedUsed(c: AvatarConfig, items: Map<string, StudioItem>): StudioItem[] {
  const keys = (Object.keys(PARTS) as Slot[]).map((s) => `${s}:${c[s]}`)
  if (c.hairSpecial !== 'none') keys.push(`hairSpecial:${c.hairSpecial}`)
  return keys.map((k) => items.get(k)).filter((i): i is StudioItem => !!i && !i.owned)
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString()

/** A canvas showing a character, redrawn whenever it changes. */
function AvatarCanvas({ config, box, px, bg, full, className, style, card }: {
  config: AvatarConfig; box: Box; px: [number, number]; bg?: boolean; full?: boolean; className?: string; style?: React.CSSProperties
  /** The card a slab shows, if the pose holds one. */
  card?: string | null
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const key = ident(config)
  useEffect(() => {
    if (!ref.current) return
    if (RIG_ENABLED) drawPosed(ref.current, config, box, { bg, full, pose: config.pose, card })
    else drawAvatar(ref.current, config, box, { bg, full })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, box, bg, full, card])
  return <canvas ref={ref} width={px[0]} height={px[1]} className={className} style={style} aria-hidden />
}

function LockChip({ item }: { item: StudioItem }) {
  if (item.owned) return null
  return (
    <span className="absolute top-1 right-1 rounded-full bg-ink/80 text-white text-[9px] font-mono font-semibold px-1.5 py-0.5 leading-none">
      {item.kind === 'shop' ? `${fmt(item.price ?? 0)}🪙` : '🔒'}
    </span>
  )
}

/** `only`: limit some slots to these parts (the preview of the posable pilot, which has only some clothes). */
export default function Studio({ initial, only, showcase = [] }: {
  initial: StudioState; only?: Partial<Record<Slot, string[]>>
  /** Their showcase, for the card the slab pose holds. */
  showcase?: ShowcaseCard[]
}) {
  const TABS = tabsNow()
  const router = useRouter()
  const toast = useToast()
  const hadAvatar = !!initial.avatar
  const [saved, setSaved] = useState<AvatarConfig>(() => normalize(initial.avatar))
  const [config, setConfig] = useState<AvatarConfig>(() => normalize(initial.avatar))
  const [items, setItems] = useState<StudioItem[]>(initial.items)
  const [balance, setBalance] = useState<number>(Number(initial.balance) || 0)
  const [tab, setTab] = useState(TABS[0].id)
  const [busy, setBusy] = useState(false)
  const [built, setBuilt] = useState(hadAvatar)

  const byKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items])
  const card = pickSlabCard(showcase, config.slab)?.image_url ?? null
  const shownCards = showcase.filter((x) => cardImageOk(x.image_url))
  const locked = lockedUsed(config, byKey)
  const dirty = !built || ident(config) !== ident(saved)
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]

  // Load the parts the tiles in the open tab will want, while you look at it.
  useEffect(() => {
    for (const row of current.rows) {
      if (row.kind !== 'part') continue
      for (const p of PARTS[row.slot]) preload({ ...config, [row.slot]: p.id })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const set = (patch: Partial<AvatarConfig>) => setConfig((c) => ({ ...c, ...patch }))

  async function buy(item: StudioItem) {
    if (busy || item.kind !== 'shop' || item.price == null) return
    if (!window.confirm(`Buy ${item.name} for ${fmt(item.price)} tokens? It's yours to wear for good.`)) return
    setBusy(true)
    const { data, error } = await createClient().rpc('avatar_buy', { p_key: item.key })
    setBusy(false)
    const r = (Array.isArray(data) ? data[0] : data) as { ok: boolean; reason: string; balance: number } | null
    if (error || !r) { toast.error('Couldn’t buy that just now.'); return }
    if (r.balance != null) setBalance(Number(r.balance))
    if (r.ok || r.reason === 'owned') {
      setItems((xs) => xs.map((x) => (x.key === item.key ? { ...x, owned: true } : x)))
      if (r.ok) toast.ok(`${item.name} is yours.`)
      return
    }
    toast.error(r.reason === 'insufficient_tokens' ? 'Not enough tokens.' : r.reason === 'not_for_sale' ? 'That isn’t on sale right now.' : 'Couldn’t buy that.')
  }

  async function save(next: AvatarConfig | null) {
    if (busy) return
    setBusy(true)
    const { data, error } = await createClient().rpc('avatar_save', { p_avatar: next ? normalize(next) : null })
    setBusy(false)
    const r = (Array.isArray(data) ? data[0] : data) as { ok: boolean; reason: string } | null
    if (error || !r) { toast.error('Couldn’t save just now.'); return }
    if (!r.ok) { toast.error(r.reason === 'locked' ? 'Something you’re wearing isn’t unlocked yet.' : 'Couldn’t save that.'); return }
    if (next) { setSaved(next); setBuilt(true); toast.ok('Saved. This is your picture everywhere now.') }
    else { setBuilt(false); toast.ok('Back to your old picture.') }
    router.refresh()
  }

  return (
    <div className="space-y-4 pb-44">
      {/* The character, head to toe, and as the round picture */}
      <div className="bg-card border border-card-border rounded-2xl p-3 flex gap-3 items-end">
        {RIG_ENABLED
          ? <AvatarCanvas card={card} config={config} box={POSED_FULL} px={[440, 440]} bg full className="rounded-xl w-[min(55vw,220px)] h-auto aspect-square" />
          : <AvatarCanvas card={card} config={config} box={FULL} px={[440, 660]} bg full className="rounded-xl w-[min(55vw,220px)] h-auto aspect-[2/3]" />}
        <div className="flex-1 min-w-0 space-y-3 pb-1">
          <div className="flex items-center gap-2">
            <AvatarCanvas card={card} config={config} box={BUST} px={[128, 128]} bg className="rounded-full w-16 h-16 border border-card-border" />
            <AvatarCanvas card={card} config={config} box={BUST} px={[64, 64]} bg className="rounded-full w-8 h-8 border border-card-border" />
          </div>
          <p className="text-[11px] text-muted leading-snug">Your round picture, as the feed and member list show it.</p>
          <p className="font-mono text-xs"><span className="text-signal font-semibold">{fmt(balance)}</span> <span className="text-muted">tokens</span></p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setConfig((c) => ({ ...randomConfig(), bg: c.bg, bgColor: c.bgColor }))}
              className="px-3 py-1.5 rounded-lg border border-card-border bg-paper text-xs font-medium hover:border-ink/30">🎲 Shuffle</button>
            {built && dirty && (
              <button onClick={() => setConfig(saved)} className="px-3 py-1.5 rounded-lg border border-card-border bg-paper text-xs font-medium hover:border-ink/30">Undo</button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto -mx-1 px-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`shrink-0 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t.id ? 'bg-ink text-white' : 'bg-card border border-card-border text-ink hover:border-ink/20'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* The open tab's rows */}
      <div className="space-y-4">
        {current.rows.map((row) => {
          if (row.kind === 'color') {
            if (row.show && !row.show(config)) return null
            return (
              <section key={row.slot} className="space-y-2">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">{row.label}</h3>
                <div className="flex flex-wrap gap-2">
                  {row.palette.map((hex, i) => (
                    <button key={hex} onClick={() => set({ [row.slot]: i } as Partial<AvatarConfig>)} aria-label={`${row.label} ${i + 1}`}
                      aria-pressed={config[row.slot] === i}
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${config[row.slot] === i ? 'border-ink scale-110' : 'border-card-border'}`}
                      style={{ background: hex }} />
                  ))}
                </div>
              </section>
            )
          }
          if (row.kind === 'slab') {
            if (config.pose !== 'show_slab') return null
            return (
              <section key="slab" className="space-y-2">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">{row.label}</h3>
                {shownCards.length === 0 ? (
                  <p className="text-xs text-muted">Put a card in your showcase and your trainer holds it up in a slab.</p>
                ) : (
                  <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
                    {[{ slot: SLAB_BEST, image_url: pickSlabCard(showcase, SLAB_BEST)?.image_url ?? null, name: 'Your best', grade: null }, ...shownCards].map((x) => {
                      const on = config.slab === x.slot
                      return (
                        <button key={x.slot} onClick={() => set({ slab: x.slot })} aria-pressed={on} title={x.name ?? undefined}
                          className={`relative shrink-0 w-16 rounded-xl border-2 bg-paper overflow-hidden p-1 ${on ? 'border-ink' : 'border-card-border'}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {x.image_url && <img src={x.image_url} alt="" className="w-full aspect-[63/88] object-cover rounded" loading="lazy" />}
                          <span className="block text-[10px] leading-tight pt-1 truncate">
                            {x.slot === SLAB_BEST ? 'Your best' : x.grade ? `Graded ${x.grade}` : 'Raw'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          }
          if (row.kind === 'hairSpecial') {
            return (
              <section key="hairSpecial" className="space-y-2">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">{row.label}</h3>
                <div className="flex flex-wrap gap-2">
                  {HAIR_SPECIAL.map((p) => {
                    const item = byKey.get(`hairSpecial:${p.id}`)
                    const on = config.hairSpecial === p.id
                    return (
                      <button key={p.id} onClick={() => set({ hairSpecial: p.id })} aria-pressed={on}
                        className={`relative w-[4.5rem] rounded-xl border-2 bg-paper overflow-hidden ${on ? 'border-ink' : 'border-card-border'}`}>
                        <AvatarCanvas card={card} config={{ ...config, hairSpecial: p.id }} box={TILE.hair} px={[144, 144]} className="w-full h-auto aspect-square" />
                        <span className="block text-[10px] leading-tight px-1 pb-1 truncate">{p.id === 'none' ? 'Palette' : p.name}</span>
                        {item && <LockChip item={item} />}
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          }
          const parts = PARTS[row.slot].filter((p) => (row.slot !== 'pose' || poseReady(p.id)) && (!only?.[row.slot] || only[row.slot]!.includes(p.id)))
          return (
            <section key={row.slot} className="space-y-2">
              <h3 className="text-xs font-semibold text-muted uppercase tracking-wide">{row.label}</h3>
              <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
                {parts.map((p) => {
                  const item = byKey.get(`${row.slot}:${p.id}`)
                  const on = config[row.slot] === p.id
                  return (
                    <button key={p.id} onClick={() => set({ [row.slot]: p.id } as Partial<AvatarConfig>)} aria-pressed={on} title={item && !item.owned && item.how ? item.how : p.name}
                      className={`relative shrink-0 w-[4.5rem] rounded-xl border-2 bg-paper overflow-hidden ${on ? 'border-ink' : 'border-card-border'}`}>
                      <AvatarCanvas card={card} config={{ ...config, [row.slot]: p.id }} box={row.slot === 'pose' ? POSE_TILE : TILE[row.slot] ?? BUST} px={[144, 144]} bg={row.slot === 'bg'}
                        className="w-full h-auto aspect-square" />
                      <span className="block text-[10px] leading-tight px-1 pb-1 truncate">{p.name}</span>
                      {item && <LockChip item={item} />}
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>

      {built && (
        <div className="pt-2 border-t border-card-border">
          <button onClick={() => { if (window.confirm('Go back to your trainer sprite or Discord photo? Your avatar’s parts stay unlocked.')) save(null) }}
            disabled={busy} className="text-xs text-muted underline underline-offset-2 hover:text-ink disabled:opacity-50">
            Use my old picture instead
          </button>
        </div>
      )}

      {/* What's needed to save, and Save */}
      <div className="fixed inset-x-0 bottom-0 z-40 pb-[calc(env(safe-area-inset-bottom)+4.5rem)] pointer-events-none">
        <div className="max-w-lg mx-auto px-4 pointer-events-auto">
          <div className="bg-card border border-card-border rounded-2xl shadow-lg p-3 space-y-2">
            {locked.map((item) => (
              <div key={item.key} className="flex items-center gap-2 text-xs">
                <span className="flex-1 min-w-0">
                  <span className="font-semibold">{item.name}</span>{' '}
                  <span className="text-muted">{item.kind === 'shop' ? (item.on_sale ? `${fmt(item.price ?? 0)} tokens` : 'not on sale right now') : item.how}</span>
                </span>
                {item.kind === 'shop' && item.on_sale && (
                  <button onClick={() => buy(item)} disabled={busy || balance < (item.price ?? Infinity)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-signal text-white font-semibold disabled:opacity-50">
                    {balance < (item.price ?? Infinity) ? 'Not enough' : 'Buy'}
                  </button>
                )}
              </div>
            ))}
            <div className="flex items-center gap-2">
              {/* A full load, not a client-side one: a page in the browser keeps showing a picture it has already
                  loaded at the same address, so your new avatar would wait for the next reload to appear. */}
              <a href="/profile" className="px-3 py-2.5 rounded-xl border border-card-border text-sm font-medium">Done</a>
              <button onClick={() => save(config)} disabled={busy || locked.length > 0 || !dirty}
                className="flex-1 bg-signal hover:bg-signal/90 disabled:opacity-50 text-white font-semibold rounded-xl py-2.5 text-sm transition-colors">
                {busy ? 'Saving…' : locked.length > 0 ? 'Unlock it to save' : !dirty ? 'Saved' : built ? 'Save changes' : 'Save my avatar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
