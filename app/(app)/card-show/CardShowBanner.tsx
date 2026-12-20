'use client'

/*
 * The card show's banner: a convention hall at night. Truss lights warm the ceiling, a string of bunting sags
 * across it, a vinyl CARD SHOW banner hangs on two ropes, and along the bottom a row of booths: tablecloths with
 * slabs, toploaders and a box on top, a dealer behind each. On the VVM page it's the way in (a link); at the top
 * of the show it's the show's own header. While the show is closed only admins see it, and it says so.
 */
import Link from 'next/link'

const BUNTING = ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7', '#f472b6']
const CSS = `
@keyframes csb-sway{0%,100%{transform:rotate(-1.2deg)}50%{transform:rotate(1.2deg)}}
@keyframes csb-glow{0%,100%{opacity:.55}50%{opacity:.85}}
@media (prefers-reduced-motion: reduce){.csb-motion{animation:none!important}}
`

/** The booths along the bottom: [x, width, cloth colour, what's on top]. */
const BOOTHS: [number, number, string, 'slabs' | 'sealed' | 'binder'][] = [
  [-6, 92, '#1d4ed8', 'slabs'], [96, 96, '#b91c1c', 'sealed'], [206, 92, '#047857', 'binder'], [310, 96, '#7c3aed', 'slabs'],
]

function Booth({ x, w, cloth, top }: { x: number; w: number; cloth: string; top: 'slabs' | 'sealed' | 'binder' }) {
  const ty = 86   // the table top
  return (
    <g>
      {/* The dealer behind the table. */}
      <circle cx={x + w * 0.62} cy={ty - 17} r={5.5} fill="#0b1324" />
      <rect x={x + w * 0.62 - 8} y={ty - 12} width={16} height={14} rx={5} fill="#0b1324" />
      {/* The table and its cloth, with a fold or two. */}
      <rect x={x} y={ty} width={w} height={5} rx={1} fill={cloth} />
      <rect x={x + 1} y={ty + 5} width={w - 2} height={30} fill={cloth} opacity={0.86} />
      <rect x={x + w * 0.33} y={ty + 5} width={1.2} height={30} fill="#000" opacity={0.12} />
      <rect x={x + w * 0.66} y={ty + 5} width={1.2} height={30} fill="#000" opacity={0.12} />
      <rect x={x} y={ty} width={w} height={1.2} fill="#fff" opacity={0.18} />
      {top === 'slabs' && [0, 1, 2, 3].map((k) => (
        <g key={k} transform={`translate(${x + 10 + k * 14} ${ty - 15})`}>
          <rect width={11} height={15} rx={1.2} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={0.6} />
          <rect x={1.5} y={1.4} width={8} height={2.4} rx={0.5} fill={k % 2 ? '#dc2626' : '#2563eb'} />
          <rect x={1.8} y={4.6} width={7.4} height={9} rx={0.6} fill={['#fbbf24', '#60a5fa', '#f472b6', '#34d399'][k]} />
        </g>
      ))}
      {top === 'sealed' && (
        <g>
          <rect x={x + 10} y={ty - 20} width={26} height={20} rx={1.5} fill="#facc15" stroke="#a16207" strokeWidth={0.6} />
          <rect x={x + 13} y={ty - 17} width={20} height={6} rx={1} fill="#1d4ed8" />
          {[0, 1, 2].map((k) => (
            <path key={k} d={`M${x + 42 + k * 12} ${ty} l1.5 -17 h7 l1.5 17 z`} fill={['#38bdf8', '#f97316', '#a3e635'][k]} stroke="#0f172a" strokeOpacity={0.25} strokeWidth={0.6} />
          ))}
        </g>
      )}
      {top === 'binder' && (
        <g>
          <rect x={x + 10} y={ty - 6} width={30} height={6} rx={1} fill="#1e293b" />
          <rect x={x + 11} y={ty - 22} width={14} height={17} rx={1} fill="#f8fafc" />
          <rect x={x + 25} y={ty - 22} width={14} height={17} rx={1} fill="#f1f5f9" />
          {[0, 1, 2, 3].map((k) => <rect key={k} x={x + 12.5 + (k % 2) * 6 + (k > 1 ? 14 : 0)} y={ty - 20.5} width={4.6} height={6.4} rx={0.5} fill={['#f87171', '#60a5fa', '#fbbf24', '#a78bfa'][k]} />)}
          {[0, 1].map((k) => (
            <rect key={k} x={x + 50 + k * 10} y={ty - 14} width={8} height={11} rx={0.8} fill="#e0f2fe" stroke="#7dd3fc" strokeWidth={0.6} transform={`rotate(${k ? 8 : -6} ${x + 54 + k * 10} ${ty - 8})`} />
          ))}
        </g>
      )}
    </g>
  )
}

export default function CardShowBanner({ adminsOnly = false, hero = false }: { adminsOnly?: boolean; hero?: boolean }) {
  const scene = (
    <>
      <style>{CSS}</style>
      {/* The hall: truss across the ceiling, three warm lights, booths along the floor. */}
      <svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full" aria-hidden>
        <defs>
          <radialGradient id="csb-light" cx="50%" cy="0%" r="80%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="csb-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        {[60, 200, 340].map((cx, i) => (
          <ellipse key={i} cx={cx} cy={0} rx={90} ry={95} fill="url(#csb-light)" className="csb-motion" style={{ animation: `csb-glow ${5 + i}s ease-in-out ${i * 0.8}s infinite` }} />
        ))}
        {/* The truss: two rails and their zig-zag. */}
        <rect x={0} y={3} width={400} height={1.4} fill="#94a3b8" opacity={0.35} />
        <rect x={0} y={9} width={400} height={1.4} fill="#94a3b8" opacity={0.35} />
        <path d={Array.from({ length: 41 }, (_, k) => `${k ? 'L' : 'M'}${k * 10} ${k % 2 ? 9.7 : 3.7}`).join(' ')} stroke="#94a3b8" strokeOpacity={0.3} strokeWidth={0.8} fill="none" />
        {/* Bunting, sagging between the truss's two ends. */}
        <path d="M0 12 Q200 34 400 12" stroke="#e2e8f0" strokeOpacity={0.5} strokeWidth={0.8} fill="none" />
        {Array.from({ length: 21 }, (_, k) => {
          const x = 8 + k * 19.2, t = x / 400, y = 12 + 4 * t * (1 - t) * 22   // on the curve
          return <path key={k} d={`M${x - 5} ${y} L${x + 5} ${y} L${x} ${y + 9} Z`} fill={BUNTING[k % BUNTING.length]} opacity={0.85} />
        })}
        {/* Pipe and drape behind the booths. */}
        <rect x={0} y={58} width={400} height={30} fill="#1e293b" opacity={0.55} />
        {[0, 100, 200, 300, 400].map((x) => <rect key={x} x={x - 1} y={56} width={2} height={32} fill="#64748b" opacity={0.6} />)}
        {BOOTHS.map(([x, w, c, top]) => <Booth key={x} x={x} w={w} cloth={c} top={top} />)}
        <rect x={0} y={86} width={400} height={34} fill="url(#csb-floor)" />
      </svg>
      {/* The banner itself, on its two ropes. */}
      <span className="absolute left-1/2 top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none csb-motion" style={{ animation: 'csb-sway 6s ease-in-out infinite', transformOrigin: '50% 0' }} aria-hidden={!hero}>
        <span className="flex w-full justify-between px-4" aria-hidden>
          <span className="block w-px h-[12px] bg-slate-300/70" />
          <span className="block w-px h-[12px] bg-slate-300/70" />
        </span>
        <span className="relative whitespace-nowrap rounded-[3px] px-5 pt-0.5 pb-1 text-center shadow-[0_6px_14px_rgba(0,0,0,.45)]"
          style={{ background: 'linear-gradient(180deg,#fffdf5,#f3ead2)', border: '1px solid #d6c9a6' }}>
          {/* Grommets in the corners. */}
          {['left-1 top-1', 'right-1 top-1', 'left-1 bottom-1', 'right-1 bottom-1'].map((p) => (
            <span key={p} className={`absolute ${p} w-1.5 h-1.5 rounded-full bg-slate-400 ring-1 ring-slate-500/50`} aria-hidden />
          ))}
          <span className="block text-[8px] font-black tracking-[0.5em] pl-[0.5em] text-[#1e3a8a]">WAPC</span>
          <span className="block font-display font-black text-[20px] sm:text-[22px] leading-none tracking-wide text-[#b91c1c]"
            style={{ textShadow: '0 1px 0 #7f1d1d33' }}>CARD SHOW</span>
        </span>
      </span>
      {adminsOnly && (
        <span className="absolute left-2.5 top-4 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-amber-100 ring-1 ring-amber-300/40">Admins only</span>
      )}
    </>
  )
  const cls = `relative block w-full overflow-hidden rounded-2xl text-white shadow-lg ring-1 ring-black/40 ${hero ? 'h-32' : 'h-28'}`
  const bg = { background: 'radial-gradient(ellipse at 50% -20%, #1e3a8a, #0b1530 70%)' }
  if (hero) return <div className={cls} style={bg} role="img" aria-label="WAPC Card Show">{scene}</div>
  return (
    <Link href="/card-show" aria-label="WAPC Card Show" style={bg}
      className={`group ${cls} transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal`}>
      {scene}
    </Link>
  )
}
