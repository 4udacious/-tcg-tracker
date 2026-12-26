import data from '@/public/rpg/tips.json'

/** One line on a loading screen: a latest update (with its date) or a play tip. */
export interface LoadingLine { kind: 'news' | 'tip'; text: string; date?: string }

type Entry = { text: string; date?: string; hs?: boolean }

/** How long an update counts as news. */
const NEWS_DAYS = 30

/**
 * What a loading screen shows, in order (public/rpg/tips.json; game.js's loadingLines picks the same way): the latest
 * updates newest first, a play tip in random order after each, then the rest of the tips. Lines marked hs only once the
 * Hoenn & Sinnoh update is on for this member.
 */
export function loadingLines(hs: boolean, now = Date.now()): LoadingLine[] {
  const ok = (e: Entry) => hs || !e.hs
  const news = (data.news as Entry[]).filter((e) => ok(e) && !!e.date && now - Date.parse(e.date) < NEWS_DAYS * 864e5 && Date.parse(e.date) <= now)
    .sort((a, b) => b.date!.localeCompare(a.date!))
  const tips = (data.tips as Entry[]).filter(ok)
  for (let i = tips.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [tips[i], tips[j]] = [tips[j], tips[i]] }
  const out: LoadingLine[] = []
  for (let i = 0; i < Math.max(news.length, tips.length); i++) {
    if (news[i]) out.push({ kind: 'news', text: news[i].text, date: news[i].date })
    if (tips[i]) out.push({ kind: 'tip', text: tips[i].text })
  }
  return out
}

/** "Dec 22" from "2026-12-22". */
export function newsDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
