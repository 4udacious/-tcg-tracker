import type { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { characterSrc, isPose, readChoice, showsDiscord } from '@/lib/characters'

/*
 * A member's picture: /api/avatar/<member id>.webp (components/MemberPic.tsx, the Game Corner).
 *
 *   ?s=     size on screen x2, for the picture of their initial (the character pictures are one size each)
 *   ?full=1 their whole figure instead of their head
 *   ?pose=  a pose for the moment (a win, a loss) instead of the one they picked
 *   ?v=     their choice's version (profiles.avatar_at): with it, the answer is kept for good, since a new choice has
 *           a new address. Without, the browser checks back each time it shows it, so a change shows at once.
 *
 * Their character (lib/characters/) if they've picked one: a redirect to its picture in public/characters/, unless
 * they've chosen to show their Discord photo instead (v155, Profile). Else what they had before: their trainer
 * sprite, their Discord photo, or a picture of their initial.
 *
 * The address ends in .webp so the sign-in check in proxy.ts skips it, as it does other images (a page of members
 * asks for dozens). Reading the profile still needs a member's session: profiles' row security lets members read
 * profiles, and nobody else, so anyone else just gets a 404.
 */

function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? v[0] ?? null : v ?? null
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export async function GET(req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.webp$/.exec(file)
  if (!m) return new Response('Not found', { status: 404 })
  const sp = req.nextUrl.searchParams
  const full = sp.get('full') === '1'
  const size = Math.min(768, Math.max(32, Number(sp.get('s')) || 128))
  const pose = sp.get('pose')
  const cache = sp.has('v') ? 'private, max-age=31536000, immutable' : 'private, no-cache'

  const supabase = await createClient()
  const read = (cols: string) => supabase.from('profiles').select(cols).eq('id', m[1]).maybeSingle()
  let { data, error } = await read('avatar, avatar_url, display_name, username, trainer_icons(file)')
  // Before v136 there's no avatar column: everyone's old picture, as before.
  if (error?.code === '42703') ({ data, error } = await read('avatar_url, display_name, username, trainer_icons(file)'))
  const p = data as { avatar?: unknown; avatar_url: string | null; display_name: string | null; username: string | null; trainer_icons: unknown } | null
  if (!p) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })

  const choice = readChoice(p.avatar)
  const discord = p.avatar_url && /^https:\/\//.test(p.avatar_url) ? p.avatar_url : null
  // Not kept for good: Discord gives a new address when they change their photo.
  if (choice && discord && showsDiscord(p.avatar)) return redirect(discord, 'private, max-age=300')
  if (choice) {
    const src = characterSrc(choice.c, choice.p, isPose(pose) ? pose : choice.pose, full ? 'full' : 'head')
    return redirect(new URL(src, req.nextUrl).toString(), cache)
  }

  // Their old picture changes rarely, but a new character should replace it quickly.
  const fallbackCache = p.avatar ? 'private, no-store' : 'private, max-age=60'
  const icon = one(p.trainer_icons as { file: string } | { file: string }[] | null)?.file
  if (icon) return redirect(new URL(`/Trainers/${encodeURIComponent(icon)}`, req.nextUrl).toString(), fallbackCache)
  if (discord) return redirect(discord, fallbackCache)
  const initial = esc(((p.display_name || p.username || '?').trim().charAt(0) || '?').toUpperCase())
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">`
    + `<rect width="100" height="100" fill="#ECE8E1"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif"`
    + ` font-size="44" font-weight="600" fill="#6B6761">${initial}</text></svg>`
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': fallbackCache, 'X-Content-Type-Options': 'nosniff' } })
}

function redirect(to: string, cache: string) {
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': cache } })
}
