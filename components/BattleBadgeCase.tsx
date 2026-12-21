/**
 * The battle game's badge case, on a trainer card: each region's eight gym
 * badges (dimmed until won) and the Hall of Fame team, from
 * get_battle_badges (v153). It used to sit at the top of the game's Party
 * screen. Regions show as they open, as they did there: Johto always, Kanto
 * once they're Champion, Hoenn once they've travelled there, Sinnoh after
 * Hoenn's League.
 *
 * Gym numbers and badge names follow public/rpg/game.js (GYMS, HS_GYM_LIST):
 * Johto 0-7, Kanto 8-15, Hoenn 16-23, Sinnoh 24-31.
 */
export type BattleBadges = {
  badges: number[]
  champion: boolean
  hs_badges: number[]
  hoenn: boolean
  sinnoh: boolean
  fame: { id: number; name: string; level: number; shiny: boolean }[] | null
}

const REGIONS: { key: 'johto' | 'kanto' | 'hoenn' | 'sinnoh'; label: string; first: number; gyms: [string, string][] }[] = [
  { key: 'johto', label: 'Johto', first: 0, gyms: [['Zephyr', 'Falkner'], ['Hive', 'Bugsy'], ['Plain', 'Whitney'], ['Fog', 'Morty'], ['Storm', 'Chuck'], ['Mineral', 'Jasmine'], ['Glacier', 'Pryce'], ['Rising', 'Clair']] },
  { key: 'kanto', label: 'Kanto', first: 8, gyms: [['Boulder', 'Brock'], ['Cascade', 'Misty'], ['Thunder', 'Lt. Surge'], ['Rainbow', 'Erika'], ['Soul', 'Janine'], ['Marsh', 'Sabrina'], ['Volcano', 'Blaine'], ['Earth', 'Blue']] },
  { key: 'hoenn', label: 'Hoenn', first: 16, gyms: [['Stone', 'Roxanne'], ['Knuckle', 'Brawly'], ['Dynamo', 'Wattson'], ['Heat', 'Flannery'], ['Balance', 'Norman'], ['Feather', 'Winona'], ['Mind', 'Tate & Liza'], ['Rain', 'Juan']] },
  { key: 'sinnoh', label: 'Sinnoh', first: 24, gyms: [['Coal', 'Roark'], ['Forest', 'Gardenia'], ['Cobble', 'Maylene'], ['Fen', 'Crasher Wake'], ['Relic', 'Fantina'], ['Mine', 'Byron'], ['Icicle', 'Candice'], ['Beacon', 'Volkner']] },
]

export default function BattleBadgeCase({ data }: { data: BattleBadges }) {
  const won = new Set([...(data.badges ?? []), ...(data.hs_badges ?? [])])
  const open = { johto: true, kanto: data.champion, hoenn: data.hoenn, sinnoh: data.sinnoh }
  return (
    <div className="space-y-2">
      {REGIONS.filter((r) => open[r.key]).map((r) => {
        const got = r.gyms.filter((_, i) => won.has(r.first + i)).length
        return (
          <div key={r.key} className="bg-card border border-card-border rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <p className="font-mono text-[11px] uppercase tracking-wide text-muted shrink-0">
              {r.label} <span className="text-ink">{got}/8</span>
            </p>
            <div className="flex gap-1 sm:gap-1.5">
              {r.gyms.map(([badge, leader], i) => {
                const has = won.has(r.first + i)
                return (
                  <img
                    key={badge}
                    src={`/rpg/a/badges/${badge.toLowerCase()}.png`}
                    alt={`${badge} Badge${has ? '' : ' (not yet)'}`}
                    title={`${badge} Badge (${leader})${has ? '' : ' · not won yet'}`}
                    className={`w-6 h-6 sm:w-7 sm:h-7 object-contain ${has ? 'drop-shadow-[0_0_3px_rgba(255,255,255,.35)]' : 'grayscale brightness-50 opacity-40'}`}
                  />
                )
              })}
            </div>
          </div>
        )
      })}
      {data.fame && data.fame.length > 0 && (
        <div className="rounded-2xl px-4 py-3 flex items-center justify-between gap-3 bg-gradient-to-r from-[#7f1d1d] to-card border border-card-border">
          <p className="font-mono text-[11px] uppercase tracking-wide text-[#fecaca] shrink-0">Hall of Fame</p>
          <div className="flex gap-1 sm:gap-1.5">
            {data.fame.map((m, i) =>
              m.shiny ? (
                /* A shiny sprite, falling back to the usual one where there isn't one (no script needed). */
                <object key={i} data={`/rpg/a/shiny/${m.id}.gif`} type="image/gif" title={`${m.name} Lv ${m.level} (shiny)`} className="w-7 h-7 object-contain [image-rendering:pixelated] pointer-events-none">
                  <img src={`/rpg/a/${m.id}.gif`} alt={m.name} className="w-7 h-7 object-contain [image-rendering:pixelated]" />
                </object>
              ) : (
                <img key={i} src={`/rpg/a/${m.id}.gif`} alt={m.name} title={`${m.name} Lv ${m.level}`} className="w-7 h-7 object-contain [image-rendering:pixelated]" />
              ),
            )}
          </div>
        </div>
      )}
    </div>
  )
}
