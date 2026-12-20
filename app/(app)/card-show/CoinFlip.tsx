'use client'

/*
 * A coin flip to settle a deal: heads, you pay the seller's price; tails, your own. The server tosses it
 * (show_answer); the coin spins, slows, and lands on whichever side came up. A dealer has a word to say after.
 */
import { useEffect, useRef, useState } from 'react'
import { fmt } from '../vending/tokens'

const CSS = `
.cf-coin{transform-style:preserve-3d;transition:transform 2.1s cubic-bezier(.15,.65,.2,1)}
.cf-face{backface-visibility:hidden;-webkit-backface-visibility:hidden}
@keyframes cf-hop{0%{transform:translateY(0)}35%{transform:translateY(-70px)}70%{transform:translateY(0)}84%{transform:translateY(-10px)}100%{transform:translateY(0)}}
@keyframes cf-pop{from{opacity:0;transform:translateY(6px) scale(.96)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.cf-coin{transition-duration:.01s}.cf-hop{animation:none!important}}
`

export interface FlipResult { sellerWon: boolean; paid: number; line?: [string, string] | null }

export default function CoinFlip({ heads, tails, seller, faces = [], onFlip, onClose }: {
  /** The seller's price, and yours. */
  heads: number
  tails: number
  seller: string
  faces?: string[]
  /** Toss it (the server's call): what came up, or null if the deal couldn't go through (and why is shown elsewhere). */
  onFlip: () => Promise<FlipResult | null>
  onClose: (done: boolean) => void
}) {
  const [phase, setPhase] = useState<'ready' | 'flipping' | 'landed'>('ready')
  const [turn, setTurn] = useState(0)
  const [result, setResult] = useState<FlipResult | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  async function flip() {
    setPhase('flipping')
    // Spin while the server tosses it; then land on the side that came up.
    setTurn(720)
    const r = await onFlip()
    if (!r) { setTurn(0); setPhase('ready'); return }
    setResult(r)
    setTurn(360 * 6 + (r.sellerWon ? 0 : 180))
    timer.current = setTimeout(() => setPhase('landed'), 2150)
  }

  const face = (side: 'H' | 'T') => (
    <span className={`cf-face absolute inset-0 rounded-full flex flex-col items-center justify-center ${side === 'T' ? '[transform:rotateY(180deg)]' : ''}`}
      style={{
        background: side === 'H' ? 'radial-gradient(circle at 35% 30%, #fff7cc, #f5c542 45%, #b7791f)' : 'radial-gradient(circle at 35% 30%, #f8fafc, #cbd5e1 45%, #64748b)',
        boxShadow: 'inset 0 0 0 5px rgba(0,0,0,.14), inset 0 0 0 9px rgba(255,255,255,.25), 0 8px 20px rgba(0,0,0,.45)',
      }}>
      <span className="font-display font-black text-4xl" style={{ color: side === 'H' ? '#7c4a03' : '#334155', textShadow: '0 1px 0 rgba(255,255,255,.5)' }}>{side}</span>
      <span className="font-mono text-[11px] font-bold" style={{ color: side === 'H' ? '#7c4a03' : '#334155' }}>{fmt(side === 'H' ? heads : tails)} tk</span>
    </span>
  )

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4" role="dialog" aria-modal aria-label="Coin flip">
      <style>{CSS}</style>
      <div className="w-full max-w-xs rounded-2xl bg-[#0f172a] text-white ring-1 ring-white/10 p-5 space-y-4 text-center">
        <div>
          <p className="font-display font-semibold text-lg">Coin flip</p>
          <p className="text-xs text-white/60">with {seller}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-left">
          <div className={`rounded-xl px-3 py-2 ring-1 ${phase === 'landed' && result?.sellerWon ? 'bg-amber-400/20 ring-amber-300' : 'bg-white/5 ring-white/10'}`}>
            <p className="text-[11px] text-white/60">Heads: their price</p>
            <p className="font-mono font-semibold">{fmt(heads)} tk</p>
          </div>
          <div className={`rounded-xl px-3 py-2 ring-1 ${phase === 'landed' && result && !result.sellerWon ? 'bg-emerald-400/20 ring-emerald-300' : 'bg-white/5 ring-white/10'}`}>
            <p className="text-[11px] text-white/60">Tails: your offer</p>
            <p className="font-mono font-semibold">{fmt(tails)} tk</p>
          </div>
        </div>
        <div className="relative h-40 flex items-end justify-center [perspective:600px]">
          <span className={`block w-24 h-24 mb-4 ${phase === 'flipping' ? 'cf-hop' : ''}`} style={phase === 'flipping' ? { animation: 'cf-hop 2.1s ease-out' } : undefined}>
            <span className="cf-coin relative block w-24 h-24" style={{ transform: `rotateY(${turn}deg)` }}>
              {face('H')}{face('T')}
            </span>
          </span>
          <span className="absolute bottom-1 w-20 h-2 rounded-full bg-black/50 blur-[3px]" aria-hidden />
        </div>
        {phase === 'landed' && result ? (
          <div className="space-y-3" style={{ animation: 'cf-pop .35s ease-out' }}>
            <p className="font-display font-bold text-xl">{result.sellerWon ? 'Heads!' : 'Tails!'}</p>
            <p className="text-sm">{result.sellerWon ? `You pay their price: ${fmt(result.paid)} tokens.` : `You pay your offer: ${fmt(result.paid)} tokens.`} It&apos;s yours.</p>
            {result.line && (
              <div className="flex items-start gap-2 text-left">
                {faces.slice(0, 1).map((f) => <img key={f} src={f} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />)}
                <p className="rounded-xl rounded-tl-sm bg-white text-[#0E1726] text-xs leading-snug px-2.5 py-1.5">{result.line[0]} {result.line[1]}</p>
              </div>
            )}
            <button type="button" onClick={() => onClose(true)} className="w-full min-h-11 rounded-xl bg-signal text-white text-sm font-semibold">Done</button>
          </div>
        ) : (
          <div className="space-y-2">
            <button type="button" onClick={flip} disabled={phase !== 'ready'} className="w-full min-h-11 rounded-xl bg-amber-400 text-[#0E1726] text-sm font-bold disabled:opacity-60">
              {phase === 'flipping' ? 'Flipping…' : 'Flip the coin'}
            </button>
            {phase === 'ready' && <button type="button" onClick={() => onClose(false)} className="w-full min-h-10 rounded-xl text-sm text-white/70">Not now</button>}
            <p className="text-[11px] text-white/45 leading-snug">You need {fmt(heads)} tokens to flip: if it&apos;s heads, that&apos;s what you pay. Once it&apos;s tossed, it&apos;s a deal.</p>
          </div>
        )}
      </div>
    </div>
  )
}
