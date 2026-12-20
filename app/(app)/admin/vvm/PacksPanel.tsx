'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { GAMES, gameOf, type Game } from '@/lib/vending/games'
import { eraOf, shelvesOf } from '@/lib/vending/eras'
import VvmItemsClient, { type SetItem } from './VvmItemsClient'
import VvmBoxesClient, { type BoxRow } from './VvmBoxesClient'

/**
 * The Packs tab: the machine's sets, one tab per card game (Pokémon, One Piece,
 * My Little Pony), then a row of its eras (Wizards of the Coast, EX, Topps
 * Chrome...; One Piece's Booster Packs and Extra Boosters) to narrow it to one,
 * and a search. The game's booster boxes follow its sets. The game and era are
 * kept in the address (?game=op&era=eb), so a refresh or a shared link lands on
 * the same shelf.
 */
export default function PacksPanel({
  sets, boxes, initialGame, initialEra,
}: {
  sets: SetItem[]; boxes: BoxRow[]; initialGame?: string; initialEra?: string
}) {
  // Only the games that have something in the machine get a tab.
  const games = GAMES.filter((g) => sets.some((s) => gameOf(s.set_code) === g.id) || boxes.some((b) => gameOf(b.set_code) === g.id))
  const [game, setGame] = useState<Game>(games.find((g) => g.id === initialGame)?.id ?? games[0]?.id ?? 'pkm')
  const [era, setEra] = useState<string>(initialEra ?? 'all')
  const [query, setQuery] = useState('')

  const inGame = useMemo(() => sets.filter((s) => gameOf(s.set_code) === game), [sets, game])
  const shelves = useMemo(() => shelvesOf(inGame), [inGame])
  const eraId = shelves.some((s) => s.era.id === era) ? era : 'all'

  const q = query.trim().toLowerCase()
  const shown = shelves
    .filter((s) => eraId === 'all' || s.era.id === eraId)
    .map((s) => ({ ...s, sets: q ? s.sets.filter((x) => x.set_name.toLowerCase().includes(q) || x.set_code.toLowerCase().includes(q)) : s.sets }))
    .filter((s) => s.sets.length > 0)
  const gameBoxes = boxes
    .filter((b) => gameOf(b.set_code) === game)
    .filter((b) => eraId === 'all' || eraOf(b.set_code).id === eraId)
    .filter((b) => !q || b.name.toLowerCase().includes(q) || b.set_code.toLowerCase().includes(q))

  // Keeps the shelf in the address without a reload, beside ?tab=packs.
  function remember(g: Game, e: string) {
    const url = new URL(window.location.href)
    url.searchParams.set('tab', 'packs')
    url.searchParams.set('game', g)
    if (e === 'all') url.searchParams.delete('era')
    else url.searchParams.set('era', e)
    window.history.replaceState(null, '', url)
  }
  function pickGame(g: Game) { setGame(g); setEra('all'); remember(g, 'all') }
  function pickEra(e: string) { setEra(e); remember(game, e) }

  const soldOut = (list: SetItem[]) => list.filter((s) => s.totalQuantity != null && s.claimedQuantity >= s.totalQuantity).length

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-display font-semibold text-base">Machine Items</h2>
        <p className="text-xs text-muted leading-snug">
          Each set&apos;s stock and the description shown when a member taps it in the machine. Raffle ticket
          descriptions live on the{' '}
          <Link href="/admin/raffle" className="text-signal font-medium hover:underline">Raffle</Link> page.
        </p>
      </div>

      {games.length === 0 ? (
        <p className="text-sm text-muted">No active packs in the machine.</p>
      ) : (
        <>
          {/* ── One tab per game ── */}
          <div role="tablist" aria-label="Card game" className="grid gap-1 p-1 rounded-2xl bg-paper border border-card-border"
            style={{ gridTemplateColumns: `repeat(${games.length}, minmax(0, 1fr))` }}>
            {games.map((g) => {
              const list = sets.filter((s) => gameOf(s.set_code) === g.id)
              const out = soldOut(list)
              const on = g.id === game
              return (
                <button key={g.id} role="tab" aria-selected={on} onClick={() => pickGame(g.id)}
                  className={`min-w-0 rounded-xl px-2 py-2 text-sm font-semibold transition-colors ${
                    on ? 'bg-card shadow-sm text-ink' : 'text-muted hover:text-ink'
                  }`}>
                  <span className="block truncate">{g.label}</span>
                  <span className="block font-mono text-[10px] font-normal text-muted">
                    {list.length} set{list.length === 1 ? '' : 's'}
                    {out > 0 && <span className="text-red-500"> · {out}<span className="hidden sm:inline"> sold</span> out</span>}
                  </span>
                </button>
              )
            })}
          </div>

          {/* ── Its eras, and a search ── */}
          <div className="flex flex-wrap items-center gap-2">
            {shelves.length > 1 && (
              <div role="tablist" aria-label="Era" className="flex gap-1 overflow-x-auto -mx-1 px-1 pb-0.5 min-w-0 flex-1">
                {[{ id: 'all', name: 'All', count: inGame.length }, ...shelves.map((s) => ({ id: s.era.id, name: s.era.name, count: s.sets.length }))].map((e) => (
                  <button key={e.id} role="tab" aria-selected={eraId === e.id} onClick={() => pickEra(e.id)}
                    className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                      eraId === e.id ? 'bg-ink text-white border-ink' : 'bg-card border-card-border text-ink hover:border-ink/20'
                    }`}>
                    {e.name}
                    <span className={`ml-1 ${eraId === e.id ? 'opacity-70' : 'text-muted'}`}>{e.count}</span>
                  </button>
                ))}
              </div>
            )}
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a set…"
              aria-label="Find a set"
              className={`${shelves.length > 1 ? 'w-full sm:w-44' : 'w-full'} bg-card border border-card-border rounded-full px-3 py-1.5 text-xs outline-none focus:border-signal placeholder:text-muted`} />
          </div>

          {shown.length === 0 ? (
            <p className="text-sm text-muted">{q ? `No ${GAMES.find((g) => g.id === game)?.label} set matches “${query.trim()}”.` : 'No active packs for this game.'}</p>
          ) : (
            <div className="space-y-5">
              {shown.map((s) => (
                <section key={s.era.id} className="space-y-2">
                  <div className="flex items-baseline gap-2">
                    <h3 className="font-semibold text-sm">{s.era.name}</h3>
                    <span className="text-[11px] text-muted">{s.era.sub}</span>
                    <span className="ml-auto font-mono text-[11px] text-muted">{s.sets.length}</span>
                  </div>
                  <VvmItemsClient sets={s.sets} />
                </section>
              ))}
            </div>
          )}

          <VvmBoxesClient boxes={gameBoxes} />
        </>
      )}
    </div>
  )
}
