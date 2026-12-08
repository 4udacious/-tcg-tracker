/*
 * A member's picture, round: their character (lib/characters/) once they've picked one, else what they had before: their
 * trainer sprite, else their Discord photo, else their initial.
 *
 * Everywhere a picture is shown goes through here. An avatar comes from /api/avatar/<id>.webp, which also makes
 * the whole choice on the server when the caller doesn't know whether there's an avatar (`hasAvatar` left out).
 * A caller with the profile row to hand passes `hasAvatar` (and `avatarAt`, so the picture is cached by version),
 * and the old pictures are then drawn here without a round trip.
 */

/** The sizes the server makes round pictures at; a picture is asked for at about twice its size on screen. */
const SIZES = [48, 64, 96, 128, 192, 256, 384]
const FULL_SIZES = [256, 384, 512, 768]

/** The address of a member's round picture, `px` across on screen (or, `full`, their whole figure `px` wide). */
export function memberPicUrl(id: string, px: number, opts: { v?: string | null; full?: boolean } = {}): string {
  const want = Math.round(px * 2)
  const sizes = opts.full ? FULL_SIZES : SIZES
  const q = new URLSearchParams({ s: String(sizes.find((x) => x >= want) ?? sizes[sizes.length - 1]) })
  if (opts.full) q.set('full', '1')
  if (opts.v) q.set('v', String(Date.parse(opts.v) || opts.v))
  return `/api/avatar/${id}.webp?${q}`
}

export interface MemberPicProps {
  id: string | null | undefined
  /** On screen, in px. */
  size: number
  /** Whether they've picked a character (profiles.avatar is set), when the caller knows. */
  hasAvatar?: boolean
  /** profiles.avatar_at, when known: the picture is cached by it. */
  avatarAt?: string | null
  /** Their old picture, drawn here when they've no avatar. */
  iconFile?: string | null
  photoUrl?: string | null
  /** For the initial, when there's no picture at all. */
  name?: string | null
  className?: string
  alt?: string
}

export default function MemberPic({ id, size, hasAvatar, avatarAt, iconFile, photoUrl, name, className = '', alt = '' }: MemberPicProps) {
  const box = { width: size, height: size }
  const cls = `rounded-full object-contain bg-paper shrink-0 ${className}`
  if (id && hasAvatar !== false) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={memberPicUrl(id, size, { v: hasAvatar ? avatarAt : null })} alt={alt} width={size} height={size}
      loading="lazy" decoding="async" className={cls} style={box} />
  }
  if (iconFile) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/Trainers/${iconFile}`} alt={alt} width={size} height={size} className={cls} style={box} />
  }
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photoUrl} alt={alt} width={size} height={size} className={`rounded-full object-cover shrink-0 ${className}`} style={box} />
  }
  return (
    <span className={`rounded-full bg-paper border border-card-border flex items-center justify-center font-semibold text-muted shrink-0 ${className}`}
      style={{ ...box, fontSize: Math.max(10, Math.round(size * 0.4)) }} aria-hidden>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  )
}
