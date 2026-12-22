'use client'

/*
 * The card show's floor, from above: the dealers along the back wall under their sign, members' booths down both
 * sides of the aisle (people walking it), and the entrance at the bottom, where you are. Each booth is its drape,
 * its host behind the table (a dealer's face, a member's trainer sprite), a few of the best things lying on the
 * table and a count of what's out, and its name plate. Your own booth is ringed. Tap a booth to walk up to it.
 */
import { clothOf, type Shown, type TableCard } from './types'
import { memberPicUrl } from '@/components/MemberPic'

const shade = (c: string, pct: number) => `color-mix(in srgb, ${c} ${100 - pct}%, black)`
const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${100 - pct}%, white)`
const TILT = [-8, 4, -3, 7]

/** One thing lying on a table: a slab (its holder's rim), a card, a pack, a box. */
function Lying({ s, h, i }: { s: Shown; h: number; i: number }) {
  return (
    <span className="block shadow-md" style={{ transform: `rotate(${TILT[i % 4]}deg) translateY(${i % 2 ? 2 : -1}px)` }}>
      <img src={s.url} alt="" loading="lazy" className={`block object-cover rounded-[2px] ${s.kind === 'slab' ? 'ring-2 ring-slate-200' : ''}`}
        style={{ height: h, width: s.kind === 'box' ? h * 1.1 : h * 245 / 342 }} />
    </span>
  )
}

/** A booth from above: drape at the back, the host's head behind the table, a few things lying on it, its name plate. */
function BoothTop({ t, n, busy, onOpen, small = false }: { t: TableCard; n: number; busy: boolean; onOpen: () => void; small?: boolean }) {
  const cloth = clothOf(t)
  const head = small ? 24 : 30
  const out = t.case_count + t.sealed_count
  return (
    <button type="button" onClick={onOpen} disabled={busy} aria-label={`${t.mine ? 'Your table' : `${t.name}, ${t.host}`}: ${out} out${t.binder_count ? `, ${t.binder_count} in the binder` : ''}`}
      className="group relative flex flex-col items-center w-full focus-visible:outline-none disabled:opacity-70">
      {/* The drape along the back. */}
      <span className="block w-full h-2 rounded-t-sm" style={{ background: shade(cloth, 35) }} aria-hidden />
      {/* The host, behind the table. */}
      <span className="relative z-10 -mb-3 mt-1 flex -space-x-2" aria-hidden>
        {t.faces.length ? t.faces.slice(0, 2).map((f) => (
          <img key={f} src={f} alt="" className="rounded-full object-cover ring-2 ring-white shadow-md" style={{ width: head, height: head }} />
        )) : (
          <span className="rounded-full bg-white ring-2 ring-white shadow-md overflow-hidden flex items-center justify-center" style={{ width: head, height: head }}>
            {/* A member's picture as they've chosen it (character or Discord photo), like everywhere else. */}
            {t.user_id ? <img src={memberPicUrl(t.user_id, head)} alt="" className="w-full h-full object-contain" />
              : t.icon ? <img src={`/Trainers/${t.icon}`} alt="" className="h-[85%] object-contain" style={{ imageRendering: 'pixelated' }} />
              : t.avatar_url ? <img src={t.avatar_url} alt="" className="w-full h-full object-cover" />
              : <span className="text-[11px] font-bold text-ink">{t.host.slice(0, 1).toUpperCase()}</span>}
          </span>
        )}
      </span>
      {/* The table, from above, with what's lying on it. */}
      <span className={`relative block w-full rounded-[4px] transition-transform group-hover:-translate-y-0.5 group-active:scale-[0.98] ${t.mine ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-[#18223a]' : ''}`}
        style={{ height: small ? 46 : 58, background: `linear-gradient(180deg, ${tint(cloth, 14)}, ${cloth})`, boxShadow: `inset 0 -5px 0 ${shade(cloth, 30)}, 0 6px 10px rgba(0,0,0,.35)` }}>
        <span className="absolute inset-0 flex items-center justify-center gap-1.5 px-2" aria-hidden>
          {t.display.slice(0, small ? 3 : 4).map((s, i) => <Lying key={i} s={s} h={small ? 30 : 38} i={i} />)}
          {t.display.length === 0 && t.binder_count > 0 && (
            <span className="block rounded-[3px] bg-slate-800 ring-1 ring-white/30 shadow-md" style={{ width: small ? 34 : 40, height: small ? 26 : 30 }} />
          )}
        </span>
        {out > 0 && (
          <span className="absolute -bottom-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#0E1726] font-mono text-[9px] font-bold flex items-center justify-center shadow ring-1 ring-black/20" aria-hidden>
            {out}
          </span>
        )}
      </span>
      {/* The name plate. */}
      <span className={`mt-1.5 max-w-full rounded-md px-1.5 py-0.5 text-center ring-1 ${t.mine ? 'bg-amber-300 text-[#0E1726] ring-amber-200' : 'bg-black/55 text-white ring-white/15'}`}>
        <span className="block text-[10px] font-semibold truncate leading-tight">{t.mine ? 'Your table' : t.name}</span>
        <span className={`block font-mono text-[8px] leading-tight truncate ${t.mine ? 'text-ink/70' : 'text-white/60'}`}>#{n} · {t.host}</span>
      </span>
    </button>
  )
}

/** The hall from above: the dealers along the back wall, members down the aisle, the way in at the bottom. */
export default function FloorPlan({ tables, busy, onOpen }: { tables: TableCard[]; busy: boolean; onOpen: (t: TableCard) => void }) {
  const dealers = tables.filter((t) => t.kind === 'npc')
  const members = tables.filter((t) => t.kind === 'member')
  return (
    <div className="relative rounded-2xl overflow-hidden ring-1 ring-black/40"
      style={{ background: 'radial-gradient(circle at 10px 10px, rgba(255,255,255,.05) 1.5px, transparent 2px) 0 0 / 20px 20px, linear-gradient(180deg,#1d2a44,#141d33)' }}>
      <style>{'@keyframes fp-walk{0%{top:100%}100%{top:-4%}}@media (prefers-reduced-motion: reduce){.fp-walk{animation:none!important;display:none}}'}</style>
      {/* The back wall, and its sign. */}
      <div className="relative h-9 flex items-center justify-center" style={{ background: 'linear-gradient(180deg,#0a0f1e,#111a2e)' }}>
        <span className="rounded-sm bg-amber-300 px-2 py-0.5 font-display font-black text-[11px] tracking-[0.2em] text-[#0E1726] shadow">DEALERS</span>
      </div>
      <div className="relative px-3 pt-3 pb-4">
        {/* The aisle down the middle, people walking it. */}
        <span className="absolute left-1/2 top-0 bottom-0 w-12 -translate-x-1/2 pointer-events-none" aria-hidden
          style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.05) 20%, rgba(255,255,255,.05) 80%, transparent)' }}>
          <span className="absolute inset-0 overflow-hidden">
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <span key={k} className="fp-walk absolute w-2.5 h-2.5 rounded-full" style={{
                left: `${[30, 62, 44, 70, 22, 55][k]}%`, top: '100%', background: ['#fca5a5', '#93c5fd', '#fde68a', '#86efac', '#c4b5fd', '#f9a8d4'][k],
                boxShadow: '0 0 0 2px rgba(0,0,0,.35)', animation: `fp-walk ${14 + k * 3}s linear ${-k * 4}s infinite`,
              }} />
            ))}
          </span>
        </span>
        <div className="relative grid grid-cols-2 gap-x-14 gap-y-4">
          {dealers.map((t, i) => <BoothTop key={t.id} t={t} n={i + 1} busy={busy} onOpen={() => onOpen(t)} />)}
        </div>
        <div className="relative my-4 flex items-center gap-2" aria-hidden>
          <span className="flex-1 h-px bg-white/15" /><span className="font-mono text-[9px] tracking-[0.25em] text-white/50">MEMBERS</span><span className="flex-1 h-px bg-white/15" />
        </div>
        {members.length > 0 ? (
          <div className="relative grid grid-cols-2 gap-x-14 gap-y-4">
            {members.map((t, i) => <BoothTop key={t.id} t={t} n={dealers.length + i + 1} busy={busy} onOpen={() => onOpen(t)} small />)}
          </div>
        ) : (
          <p className="relative mx-auto max-w-[15rem] rounded-lg bg-[#0c1428] ring-1 ring-white/10 px-3 py-2 text-center text-[11px] text-white/70">
            No members have a table up yet. Rent one under My table, and yours is the first booth here.
          </p>
        )}
      </div>
      {/* The way in, and you. */}
      <div className="relative h-12 flex items-end justify-center pb-1.5" style={{ background: 'linear-gradient(180deg,transparent,rgba(0,0,0,.35))' }} aria-hidden>
        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-24 h-1.5 rounded-t bg-sky-300/50" />
        <span className="flex flex-col items-center">
          <span className="rounded-full bg-signal text-white text-[9px] font-bold px-1.5 py-0.5 shadow">YOU</span>
          <span className="w-0 h-0 border-x-[5px] border-x-transparent border-t-[6px] border-t-signal" />
        </span>
      </div>
    </div>
  )
}
