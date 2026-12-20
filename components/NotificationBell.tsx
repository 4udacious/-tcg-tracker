'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Menu, MenuLink, MenuDivider } from '@/components/ui/Menu'
import { NOTICES_READ_EVENT } from '@/lib/events'

/**
 * Everything waiting on you, in one place: grades back from WAPC, cards back
 * from the cleaners, market activity, trade offers and answers, the card show's news, the latest market announcement, token
 * bonuses from the admins, and this fortnight's interest check bonus (a new
 * period to update your list for, or tokens ready to claim).
 * Replaces the count on the VVM tab and the announcement banner.
 */
export type MemberNotice = { id: number; kind: string; amount: number | null; message: string | null; created_at: string }
/** This fortnight's interest check bonus, while it's still to be had: `updated` once your list has been touched this period. */
export type InterestNotice = { amount: number; period: string; ends: string; updated: boolean }
/** A trade that needs a look (trade_updates, v126): an offer or counter to you, or an answer to yours. */
export type TradeUpdate = { offer_id: number; kind: 'offer' | 'counter' | 'accepted' | 'declined' | 'failed' | 'countered'; other_name: string | null; at: string }

/** What happened, in words, and what to do about it. */
function tradeLine(t: TradeUpdate): [string, string] {
  const who = t.other_name ?? 'A member'
  switch (t.kind) {
    case 'offer': return [`${who} sent you a trade offer`, 'Have a look and accept, counter or decline']
    case 'counter': return [`${who} countered your trade offer`, 'Their new offer is waiting for you']
    case 'countered': return [`${who} countered your trade offer`, 'See what they came back with']
    case 'accepted': return [`${who} accepted your trade`, 'The swap is done: check your collection']
    case 'declined': return [`${who} declined your trade offer`, 'Nothing changed hands']
    case 'failed': return [`Your trade with ${who} couldn't go through`, 'Something in it was no longer available']
  }
}

/** The card show's news (show_updates, v128): at your table (an offer, a sale, an answer to yours) or at someone else's. */
export type ShowUpdate = {
  id: number
  kind: 'offer' | 'counter' | 'flip' | 'accepted' | 'declined' | 'failed' | 'expired' | 'sold' | 'took_counter' | 'flip_result' | 'passed' | 'closing' | 'closed'
  other_name: string | null; item: string | null; amount: number | string | null; won: boolean | null; at: string
}
const tk = (v: number | string | null) => { const n = Number(v ?? 0); return Number.isInteger(n) ? String(n) : n.toFixed(2) }
/** What happened at the card show, in words, and where to look: your table, or your offers. */
function showLine(u: ShowUpdate): [string, string, 'mine' | 'offers'] {
  const who = u.other_name ?? 'A member', what = u.item ?? 'something'
  switch (u.kind) {
    case 'offer': return [`${who} made an offer at your table`, `${Number(u.amount) > 0 ? `${tk(u.amount)} tk for ` : 'A trade for '}${what}`, 'mine']
    case 'sold': return [`${who} bought ${what}`, `+${tk(u.amount)} tokens, from your card show table`, 'mine']
    case 'took_counter': return [`${who} took your counter-offer`, `+${tk(u.amount)} tokens for ${what}`, 'mine']
    case 'flip_result': return [`${who} took your coin flip: ${u.won ? 'heads, you won' : 'tails, they won'}`, `+${tk(u.amount)} tokens for ${what}`, 'mine']
    case 'passed': return [`${who} passed on your answer`, `For ${what}`, 'mine']
    case 'closing': return ['Your card show table closes tomorrow', 'Add another week to keep it up', 'mine']
    case 'closed': return ['Your card show table has closed', 'Everything on it is back in your collection', 'mine']
    case 'counter': return [`${who} countered your offer`, `They'd take ${tk(u.amount)} tk for ${what}`, 'offers']
    case 'flip': return [`${who} offered you a coin flip`, `${what}: heads ${tk(u.amount)} tk, tails your offer`, 'offers']
    case 'accepted': return [`${who} accepted your offer`, `${what} is yours`, 'offers']
    case 'declined': return [`${who} turned down your offer`, `For ${what}`, 'offers']
    case 'failed': return [`Your offer for ${what} fell through`, 'It sold or came off the table first', 'offers']
    case 'expired': return [`Your offer for ${what} ran out`, 'The table closed, or it waited too long', 'offers']
  }
}

/** "Ends Nov 14" for a period's last day (period_ends is the day after it). */
function endsLabel(iso: string) {
  const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - 1)
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}
const dismissKey = (period: string) => `interest-notice-dismissed:${period}`

export default function NotificationBell({ grades, cleans, marketUnread, announcement, notices, interest, trades = [], show = [] }: {
  grades: number
  cleans: number
  marketUnread: number
  announcement: { id: number; message: string } | null
  notices: MemberNotice[]
  interest: InterestNotice | null
  trades?: TradeUpdate[]
  show?: ShowUpdate[]
}) {
  const router = useRouter()
  const [news, setNews] = useState(announcement)
  const [unread, setUnread] = useState(marketUnread)
  useEffect(() => { setNews(announcement) }, [announcement])
  useEffect(() => { setUnread(marketUnread) }, [marketUnread])
  // Bonuses are marked read as soon as the bell opens, but stay on screen
  // until it closes; the refresh then drops them.
  const marked = useRef(false)
  function onOpenChange(open: boolean) {
    if (open && notices.length && !marked.current) {
      marked.current = true
      createClient().from('member_notices').update({ read_at: new Date().toISOString() })
        .in('id', notices.map((n) => n.id))
        .then(() => {})
    } else if (!open && marked.current) {
      marked.current = false
      router.refresh()
    }
  }
  // The market panel marks notices read when it's opened.
  useEffect(() => {
    const read = () => { setUnread(0); setNews(null) }
    window.addEventListener(NOTICES_READ_EVENT, read)
    return () => window.removeEventListener(NOTICES_READ_EVENT, read)
  }, [])

  // The "update your list" nudge can be dismissed for the fortnight (on this
  // device); tokens ready to claim can't, they're yours.
  const [dismissed, setDismissed] = useState(false)
  useEffect(() => {
    try { setDismissed(!!interest && localStorage.getItem(dismissKey(interest.period)) === '1') } catch { setDismissed(false) }
  }, [interest])
  const showInterest = !!interest && (interest.updated || !dismissed)
  function dismissInterest() {
    if (!interest) return
    try { localStorage.setItem(dismissKey(interest.period), '1') } catch {}
    setDismissed(true)
  }

  const total = grades + cleans + unread + (news ? 1 : 0) + notices.length + (showInterest ? 1 : 0) + trades.length + show.length

  function markNewsRead() {
    if (!news) return
    const id = news.id
    setNews(null)
    createClient().from('market_notices').update({ read_at: new Date().toISOString() }).eq('id', id)
      .then(() => router.refresh())
  }

  return (
    <Menu label={total ? `Notifications, ${total} new` : 'Notifications'} onOpenChange={onOpenChange}
      trigger={() => (
        <>
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
          </svg>
          {total > 0 && (
            <span className="absolute top-1 right-1 min-w-[1.05rem] h-[1.05rem] px-1 rounded-full bg-signal text-white font-mono text-[10px] font-bold leading-[1.05rem] text-center ring-2 ring-[var(--surface-strong)]">
              {total > 9 ? '9+' : total}
            </span>
          )}
        </>
      )}>
      {(close) => (
        <>
          <p className="px-3 pt-2 pb-1 font-display font-semibold text-sm">Notifications</p>
          {total === 0 && <p className="px-3 pb-3 pt-1 text-sm text-muted">You&apos;re all caught up.</p>}
          {news && (
            <div className="mx-1.5 my-1 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm">
              <p className="text-[10px] font-bold tracking-wide text-signal">MARKET NEWS</p>
              <p className="mt-1 leading-snug">{news.message}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => { markNewsRead(); close(); router.push('/market') }}
                  className="min-h-9 px-3 rounded-lg bg-signal text-white text-xs font-semibold">Open the market</button>
                <button type="button" onClick={markNewsRead} className="min-h-9 px-3 rounded-lg text-xs font-medium text-muted hover:text-ink">Dismiss</button>
              </div>
            </div>
          )}
          {showInterest && interest && (interest.updated ? (
            <MenuLink href="/interest" onSelect={close} icon={<span className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-200 to-amber-500 ring-1 ring-amber-600/50" />}>
              {`${interest.amount} interest check token${interest.amount === 1 ? '' : 's'} to claim`}
              <span className="block text-xs text-muted">Your list is up to date: collect them before {endsLabel(interest.ends)}</span>
            </MenuLink>
          ) : (
            <div className="mx-1.5 my-1 rounded-xl border border-card-border p-3 text-sm">
              <p className="text-[10px] font-bold tracking-wide text-signal">INTEREST CHECK</p>
              <p className="mt-1 leading-snug">A new fortnight is open. Update your interest list for {interest.amount} bonus token{interest.amount === 1 ? '' : 's'}.</p>
              <p className="text-xs text-muted">Ends {endsLabel(interest.ends)}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => { close(); router.push('/interest') }}
                  className="min-h-9 px-3 rounded-lg bg-signal text-white text-xs font-semibold">Update my list</button>
                <button type="button" onClick={dismissInterest} className="min-h-9 px-3 rounded-lg text-xs font-medium text-muted hover:text-ink">Not this time</button>
              </div>
            </div>
          ))}
          {notices.map((n) => {
            const amt = n.amount ?? 0
            const shown = Number.isInteger(amt) ? amt : amt.toFixed(2)
            return (
              <MenuLink key={n.id} href="/vending" onSelect={close} icon={<span className="w-5 h-5 rounded-full bg-gradient-to-br from-amber-200 to-amber-500 ring-1 ring-amber-600/50" />}>
                {`You got ${shown} bonus token${amt === 1 ? '' : 's'}`}
                <span className="block text-xs text-muted">{n.message ?? 'From the admins'}</span>
              </MenuLink>
            )
          })}
          {grades > 0 && (
            <MenuLink href="/collection#graders" onSelect={close} icon={<span className="w-5 h-5 rounded-full bg-amber-400 text-[#0E1726] text-[11px] font-black flex items-center justify-center">?</span>}>
              {grades === 1 ? 'A grade is back from WAPC' : `${grades} grades are back from WAPC`}
              <span className="block text-xs text-muted">Sealed and waiting to be ripped open</span>
            </MenuLink>
          )}
          {cleans > 0 && (
            <MenuLink href="/collection#cleaners" onSelect={close} icon={<span className="w-5 h-5 rounded-full bg-sky-400 text-[#0E1726] text-[11px] font-bold flex items-center justify-center">✦</span>}>
              {cleans === 1 ? 'A card is back from the cleaners' : `${cleans} cards are back from the cleaners`}
              <span className="block text-xs text-muted">See how they came out</span>
            </MenuLink>
          )}
          {trades.slice(0, 5).map((t) => {
            const [line, sub] = tradeLine(t)
            return (
              <MenuLink key={`trade-${t.offer_id}-${t.kind}`} href="/trades" onSelect={close}
                icon={<span className="w-5 h-5 rounded-full bg-violet-500 text-white text-[11px] font-bold flex items-center justify-center" aria-hidden>⇄</span>}>
                {line}
                <span className="block text-xs text-muted">{sub}</span>
              </MenuLink>
            )
          })}
          {trades.length > 5 && (
            <MenuLink href="/trades" onSelect={close}
              icon={<span className="w-5 h-5 rounded-full bg-violet-500 text-white text-[10px] font-bold flex items-center justify-center" aria-hidden>+{trades.length - 5}</span>}>
              {`${trades.length - 5} more trade update${trades.length - 5 === 1 ? '' : 's'}`}
            </MenuLink>
          )}
          {show.slice(0, 5).map((u) => {
            const [line, sub, view] = showLine(u)
            return (
              <MenuLink key={`show-${u.id}`} href={`/card-show?view=${view}`} onSelect={close}
                icon={<span className={`w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center ${u.kind === 'sold' || u.kind === 'took_counter' || u.kind === 'flip_result' ? 'bg-emerald-600' : 'bg-blue-700'}`} aria-hidden>{u.kind === 'flip' || u.kind === 'flip_result' ? '¢' : '$'}</span>}>
                {line}
                <span className="block text-xs text-muted">{sub}</span>
              </MenuLink>
            )
          })}
          {show.length > 5 && (
            <MenuLink href="/card-show?view=mine" onSelect={close}
              icon={<span className="w-5 h-5 rounded-full bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center" aria-hidden>+{show.length - 5}</span>}>
              {`${show.length - 5} more from the card show`}
            </MenuLink>
          )}
          {unread > 0 && (
            <MenuLink href="/market" onSelect={close} icon={<span className="w-5 h-5 rounded-full bg-signal text-white text-[10px] font-bold flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}>
              {unread === 1 ? 'A market update' : `${unread} market updates`}
              <span className="block text-xs text-muted">Sales, bids on your listings and outbids</span>
            </MenuLink>
          )}
          {total > 0 && <MenuDivider />}
          <p className="px-3 pb-2 pt-1 text-[11px] text-muted">Grades, cleaning, the market, trades, the card show, bonuses and the interest check post here as they happen.</p>
        </>
      )}
    </Menu>
  )
}
