'use client'

import { useEffect, useState } from 'react'
import { loadingLines, newsDate, type LoadingLine } from '@/app/(app)/vending/loadingTips'

/** How long each latest update or play tip stays up. */
const LINE_MS = 4500
/** It never stays up longer than this, whatever is still loading. */
const MAX_MS = 20000

/**
 * The load screen when the app opens: the app's icon, a turning Poké Ball and the latest updates and play tips
 * (public/rpg/tips.json; the Hoenn & Sinnoh lines aren't known here, so they're left out). It's in the root layout's
 * first bytes, so it shows at once, before the page's data is read on the server (app/loading.tsx lets the page
 * stream in behind it). It stays up while anything on the page is still a loading placeholder (marked
 * data-launch-pending: app/loading.tsx, the pages' skeletons, the VVM's own cover until the game is on screen), then
 * fades and is gone for good: moving between tabs never brings it back. Without its script it fades by itself.
 */
export default function LaunchSplash() {
  const [phase, setPhase] = useState<'up' | 'fading' | 'gone'>('up')
  const [lines, setLines] = useState<LoadingLine[]>([])
  const [at, setAt] = useState(0)

  useEffect(() => {
    setLines(loadingLines(false))
    const start = Date.now()
    let raf = 0
    const check = () => {
      if (!document.querySelector('[data-launch-pending]') || Date.now() - start > MAX_MS) { setPhase('fading'); return }
      raf = requestAnimationFrame(check)
    }
    // A frame first, so the page has a moment to put its placeholders in.
    raf = requestAnimationFrame(check)
    return () => cancelAnimationFrame(raf)
  }, [])
  useEffect(() => {
    if (phase !== 'fading') return
    const t = setTimeout(() => setPhase('gone'), 350)
    return () => clearTimeout(t)
  }, [phase])
  useEffect(() => {
    if (lines.length < 2 || phase !== 'up') return
    const t = setInterval(() => setAt((i) => (i + 1) % lines.length), LINE_MS)
    return () => clearInterval(t)
  }, [lines, phase])

  if (phase === 'gone') return null
  const line = lines[at]
  return (
    <div role="status" aria-live="polite" aria-label="Loading WAPC Tracker" data-launch-splash
      className={`launch-splash fixed inset-0 z-[100] grid place-items-center bg-paper transition-opacity duration-300 ${phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
      <style>{`
        @keyframes launch-spin{to{transform:rotate(360deg)}}
        @keyframes launch-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
        @keyframes launch-line{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
        @keyframes launch-out{to{opacity:0;visibility:hidden}}
        .launch-splash{animation:launch-out .3s ${MAX_MS + 2000}ms forwards}
        :root[data-motion='reduce'] .launch-motion{animation:none!important}
        @media (prefers-reduced-motion: reduce){.launch-motion{animation:none!important}}
      `}</style>
      <div className="flex flex-col items-center gap-5 px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/apple-icon.png" alt="" width={96} height={96} className="launch-motion h-24 w-24 rounded-[22%] shadow-lg"
          style={{ animation: 'launch-bob 1.8s ease-in-out infinite' }} />
        <div className="text-center">
          <p className="font-display text-lg font-bold tracking-tight text-ink">WAPC Tracker</p>
          <div className="mt-3 flex justify-center">
            <svg viewBox="0 0 40 40" className="launch-motion h-7 w-7" style={{ animation: 'launch-spin 1.2s linear infinite' }} aria-hidden>
              <circle cx="20" cy="20" r="17" fill="#fff" stroke="#111827" strokeWidth="3" />
              <path d="M3 20a17 17 0 0 1 34 0z" fill="#ef4444" stroke="#111827" strokeWidth="3" />
              <line x1="3" y1="20" x2="37" y2="20" stroke="#111827" strokeWidth="3" />
              <circle cx="20" cy="20" r="5" fill="#fff" stroke="#111827" strokeWidth="3" />
            </svg>
          </div>
        </div>
        {/* A latest update or a play tip. Fixed height, so nothing above it moves. */}
        <div className="h-16 w-72 max-w-[85vw] text-center">
          {line && (
            <p key={at} className="launch-motion text-xs leading-snug text-muted" style={{ animation: 'launch-line .3s ease-out both' }}>
              <span className={`mr-1.5 inline-block rounded px-1.5 py-px font-mono text-[10px] font-bold tracking-wider align-[1px] ${line.kind === 'news' ? 'bg-[#ef4444] text-white' : 'bg-[#fde047] text-[#422006]'}`}>
                {line.kind === 'news' ? `NEW · ${newsDate(line.date!).toUpperCase()}` : 'TIP'}
              </span>
              {line.text}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
