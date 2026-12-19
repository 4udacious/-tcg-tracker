'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'

type Kind = 'wild' | 'trainers' | 'hs'

const LABEL: Record<Kind, { title: string; on: string; off: string }> = {
  wild: {
    title: 'Wild Pokémon live for members',
    on: 'On: wild Pokémon can jump out when members tap.',
    off: 'Off: no wild Pokémon for members.',
  },
  trainers: {
    title: 'Trainer battles live for members',
    on: 'On: scalpers, 2v2s, gyms and the Elite Four, with their pack and token rewards.',
    off: 'Off: no trainer battles, and no battle packs or tokens, for members.',
  },
  hs: {
    title: 'Hoenn & Sinnoh update live for members',
    on: 'On: the Hoenn & Sinnoh region, the battle tactics (guard, heavy blows, stun), the new trainers, Pokémon and moves, and picking a character.',
    off: 'Off: members play without any of the Hoenn & Sinnoh update, and keep their trainer sprite as their picture.',
  },
}
const TOAST: Record<Kind, string> = { wild: 'Wild Pokémon', trainers: 'Trainer battles', hs: 'The Hoenn & Sinnoh update' }

/**
 * The battle game's switches (set_battle_mode, v59): wild Pokémon and trainer
 * battles go live for members separately. With both off, members get the game
 * as the vending machine only. The Hoenn & Sinnoh update (v141) has its own switch.
 * Admins always have everything, for testing.
 */
/** How the find chance reads, by how often. */
const findWord = (pct: number) => (pct === 0 ? 'Never' : pct <= 10 ? 'Very rare' : pct <= 25 ? 'Rare' : pct <= 45 ? 'Sometimes' : pct <= 70 ? 'Often' : 'Almost always')

export default function BattlesLiveClient({ wild, trainers, hs, healPrice, findChance, poolDays }: { wild: boolean; trainers: boolean; hs: boolean | null; healPrice: number | string | null; findChance: number | string | null; poolDays: number | null }) {
  const toast = useToast()
  // `hs` is null before v141 (the Hoenn & Sinnoh update's switch): its row is hidden until then.
  const [live, setLive] = useState<Record<Kind, boolean>>({ wild, trainers, hs: !!hs })
  const kinds: Kind[] = hs == null ? ['wild', 'trainers'] : ['wild', 'trainers', 'hs']
  const [busy, setBusy] = useState<Kind | null>(null)
  // The Pokémon Center's price after the 3 free heals a day (v79; null before it).
  const [price, setPrice] = useState(healPrice == null ? '' : Number(healPrice).toFixed(2))
  const [saved, setSaved] = useState(price)
  const [savingPrice, setSavingPrice] = useState(false)

  // How often an empty tap turns up a spare item, as a percentage (v80; null before it).
  const [find, setFind] = useState(findChance == null ? 35 : Math.round(Number(findChance) * 100))
  const [findSaved, setFindSaved] = useState(find)
  const [savingFind, setSavingFind] = useState(false)

  // How many days a wild pool lasts before every machine's changes, 1-7 (v105; null before it).
  const [days, setDays] = useState(poolDays ?? 7)
  const [daysSaved, setDaysSaved] = useState(days)
  const [savingDays, setSavingDays] = useState(false)
  async function saveDays() {
    setSavingDays(true)
    const { data, error } = await createClient().rpc('set_wild_pool_days', { p_days: days })
    setSavingDays(false)
    if (error) { toast.show(`Couldn't change it: ${error.message}`); return }
    const next = Number(data ?? days)
    setDays(next); setDaysSaved(next)
    toast.show(next === 7 ? 'Wild pools now change every Monday.' : `Wild pools now change every ${next === 1 ? 'day' : `${next} days`}.`)
  }

  async function saveFind() {
    setSavingFind(true)
    const { data, error } = await createClient().rpc('set_battle_find_chance', { p_chance: find / 100 })
    setSavingFind(false)
    if (error) { toast.show(`Couldn't change it: ${error.message}`); return }
    const next = Math.round(Number(data ?? find / 100) * 100)
    setFind(next); setFindSaved(next)
    toast.show(`Spare items now turn up on ${next}% of empty taps.`)
  }

  async function savePrice() {
    const p = Number(price)
    if (!Number.isFinite(p) || p < 0 || p > 10) { toast.show('The heal price must be between 0 and 10 tokens.'); return }
    setSavingPrice(true)
    const { data, error } = await createClient().rpc('set_battle_heal_price', { p_price: p })
    setSavingPrice(false)
    if (error) { toast.show(`Couldn't change it: ${error.message}`); return }
    const next = Number(data ?? p).toFixed(2)
    setPrice(next); setSaved(next)
    toast.show(`A Pokémon Center heal after the free ones now costs ${next} tokens.`)
  }

  async function flip(kind: Kind, next: boolean) {
    setBusy(kind)
    const { error } = await createClient().rpc('set_battle_mode', { p_kind: kind, p_on: next })
    setBusy(null)
    if (error) { toast.show(`Couldn't change it: ${error.message}`); return }
    setLive((l) => ({ ...l, [kind]: next }))
    toast.show(`${TOAST[kind]} ${kind === 'hs' ? (next ? 'is live' : 'is off') : next ? 'are live' : 'are off'} for members.`)
  }

  return (
    <section className="space-y-2">
      <div className="space-y-1">
        <h2 className="font-display font-semibold text-base">Battle game</h2>
        <p className="text-xs text-muted leading-snug">
          With wild and trainer battles off, members who use the game get only the vending machine.
          Each one on lets members meet that kind of battle (and turn it off for themselves in the
          game). The Hoenn &amp; Sinnoh update goes live all at once. Admins always have everything,
          for testing.
        </p>
      </div>
      <ul className="space-y-2">
        {kinds.map((k) => (
          <li key={k} className={`bg-card border rounded-2xl p-4 flex items-center justify-between gap-3 ${live[k] ? 'border-signal/50' : 'border-card-border'}`}>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{LABEL[k].title}</p>
              <p className="text-xs text-muted">{live[k] ? LABEL[k].on : LABEL[k].off}</p>
            </div>
            <label className="shrink-0 flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={live[k]}
                disabled={busy === k}
                onChange={(e) => flip(k, e.target.checked)}
                className="w-4 h-4 accent-signal"
                aria-label={LABEL[k].title}
              />
              {live[k] ? 'Live' : 'Off'}
            </label>
          </li>
        ))}
        {healPrice != null && (
          <li className="bg-card border border-card-border rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Pokémon Center heal price</p>
              <p className="text-xs text-muted">3 free heals a day per member, then this many tokens a heal.</p>
            </div>
            <form className="shrink-0 flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); savePrice() }}>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={10}
                step={0.05}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-20 bg-card border border-card-border rounded-lg px-2 py-1 text-sm text-right font-mono outline-none focus:border-signal"
                aria-label="Pokémon Center heal price in tokens"
              />
              <span className="text-xs text-muted">tokens</span>
              <button
                type="submit"
                disabled={savingPrice || price === saved}
                className="text-xs font-medium text-signal border border-signal/30 rounded-lg px-3 py-1 hover:bg-signal/10 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </form>
          </li>
        )}
        {findChance != null && (
          <li className="bg-card border border-card-border rounded-2xl p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold">Spare item finds</p>
              <p className="text-xs font-mono text-muted shrink-0">{findWord(find)} · {find}%</p>
            </div>
            <p className="text-xs text-muted">
              How often an empty tap turns up a stray Poké Ball, Potion or a few cents of tokens. Found tokens still count towards the daily battle limit.
            </p>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-muted">Rarer</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={find}
                onChange={(e) => setFind(Number(e.target.value))}
                className="flex-1 accent-signal"
                aria-label="How often spare items turn up, in percent of empty taps"
              />
              <span className="text-[11px] text-muted">More often</span>
              <button
                type="button"
                onClick={saveFind}
                disabled={savingFind || find === findSaved}
                className="text-xs font-medium text-signal border border-signal/30 rounded-lg px-3 py-1 hover:bg-signal/10 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </li>
        )}
        {poolDays != null && (
          <li className="bg-card border border-card-border rounded-2xl p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold">Wild pool reset</p>
              <p className="text-xs font-mono text-muted shrink-0">every {days === 1 ? 'day' : `${days} days`}{days === 7 ? ' (Mondays)' : ''}</p>
            </div>
            <p className="text-xs text-muted">
              How long each machine&apos;s six wild Pokémon last before every machine&apos;s pool changes. Resets fall at midnight Seattle time, counted from a Monday. Changing it changes every pool straight away.
            </p>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-muted">1 day</span>
              <input
                type="range"
                min={1}
                max={7}
                step={1}
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="flex-1 accent-signal"
                aria-label="How many days a wild pool lasts"
              />
              <span className="text-[11px] text-muted">7 days</span>
              <button
                type="button"
                onClick={saveDays}
                disabled={savingDays || days === daysSaved}
                className="text-xs font-medium text-signal border border-signal/30 rounded-lg px-3 py-1 hover:bg-signal/10 transition-colors disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </li>
        )}
      </ul>
    </section>
  )
}
