import type { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { avatarKey } from '@/lib/avatar/compose'
import { avatarPicture, posedPicture } from '@/lib/avatar/compose.server'
import { RIG_ENABLED } from '@/lib/avatar/rig'
import { normalize } from '@/lib/avatar/parts'
import { pickSlabCard, type ShowcaseCard } from '@/lib/avatar/slab'

/*
 * A member's picture: /api/avatar/<member id>.webp (components/MemberPic.tsx).
 *
 *   ?s=     size: a round picture 48-384 px across (default 128), or with full=1, the whole figure 256-768 px wide
 *   ?full=1 head to toe instead of head and shoulders
 *   ?v=     the avatar's version (profiles.avatar_at): with it, the picture is kept for good, since a new avatar has a
 *           new address. Without, the browser checks back each time it shows it (a quick "not changed" when it
 *           hasn't), so a new avatar shows everywhere at once.
 *
 * Their avatar if they've built one, drawn from the parts (lib/avatar/compose.server.ts); else a redirect to what
 * they had before: their trainer sprite, their Discord photo, or a picture of their initial.
 *
 * The address ends in .webp so the sign-in check in proxy.ts skips it, as it does other images (a page of members
 * asks for dozens). Reading the profile still needs a member's session: profiles' row security lets members read
 * profiles, and nobody else, so anyone else just gets a 404.
 */

const BUST = [48, 64, 96, 128, 192, 256, 384]
const FULL = [256, 384, 512, 768]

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
  const sizes = full ? FULL : BUST
  const want = Number(sp.get('s')) || (full ? 512 : 128)
  const size = sizes.find((s) => s >= want) ?? sizes[sizes.length - 1]
  const cache = sp.has('v') ? 'private, max-age=31536000, immutable' : 'private, no-cache'

  const supabase = await createClient()
  const read = (cols: string) => supabase.from('profiles').select(cols).eq('id', m[1]).maybeSingle()
  let { data, error } = await read('avatar, avatar_url, display_name, username, trainer_icons(file)')
  // Before v132 there's no avatar column: everyone's old picture, as before.
  if (error?.code === '42703') ({ data, error } = await read('avatar_url, display_name, username, trainer_icons(file)'))
  const p = data as { avatar?: unknown; avatar_url: string | null; display_name: string | null; username: string | null; trainer_icons: unknown } | null
  if (!p) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })

  if (p.avatar) {
    const key = avatarKey(p.avatar)
    const c = normalize(p.avatar)
    // Holding a slab: the card in it is from their showcase, which can change without the avatar changing. So the
    // picture is checked each time (never kept for good), and its tag names the card.
    const slab = RIG_ENABLED && c.pose === 'show_slab'
    const card = slab ? pickSlabCard((await supabase.rpc('get_showcase', { p_user: m[1] })).data as ShowcaseCard[] | null, c.slab) : null
    const etag = `"${key}-${full ? 'f' : 'b'}${size}${card ? `-${card.image_url}` : ''}"`
    const picCache = slab ? 'private, no-cache' : cache
    if (req.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': picCache } })
    }
    try {
      let img: Buffer
      if (RIG_ENABLED) {
        let cardImg: { id: string; image: Buffer } | null = null
        if (card?.image_url) {
          const r = await fetch(new URL(card.image_url, req.nextUrl.origin))
          if (r.ok) cardImg = { id: card.image_url, image: Buffer.from(await r.arrayBuffer()) }
        }
        // Posed; if that fails, the same character standing as in V3 rather than a hole.
        img = await posedPicture(p.avatar, { crop: full ? 'full' : 'bust', size, key, card: cardImg })
          .catch((e) => { console.error('avatar: could not pose', m[1], e); return avatarPicture(p.avatar, { crop: full ? 'full' : 'bust', size, key }) })
      } else {
        img = await avatarPicture(p.avatar, { crop: full ? 'full' : 'bust', size, key })
      }
      return new Response(new Uint8Array(img), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': picCache, ETag: etag } })
    } catch (e) {
      // A part that won't load shouldn't leave a hole: their old picture instead, and not kept for long.
      console.error('avatar: could not draw', m[1], e)
    }
  }

  // Their old picture changes rarely, but a new avatar should replace it quickly.
  const fallbackCache = p.avatar ? 'private, no-store' : 'private, max-age=60'
  const icon = one(p.trainer_icons as { file: string } | { file: string }[] | null)?.file
  if (icon) return redirect(new URL(`/Trainers/${encodeURIComponent(icon)}`, req.nextUrl).toString(), fallbackCache)
  if (p.avatar_url && /^https:\/\//.test(p.avatar_url)) return redirect(p.avatar_url, fallbackCache)
  const initial = esc(((p.display_name || p.username || '?').trim().charAt(0) || '?').toUpperCase())
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">`
    + `<rect width="100" height="100" fill="#ECE8E1"/><text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif"`
    + ` font-size="44" font-weight="600" fill="#6B6761">${initial}</text></svg>`
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': fallbackCache, 'X-Content-Type-Options': 'nosniff' } })
}

function redirect(to: string, cache: string) {
  return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': cache } })
}
