/*
 * The drawn characters members pick their picture from (Character Art Asset Library V2).
 *
 * public/characters/catalog.json is written by `npm run characters:import` from the art packages: each character's
 * colourways (slug and label) and the shape of its figure. It's in public/ because the battle game reads it too. The
 * pictures are beside it in public/characters/<id>/<palette>/: <pose>.webp, the whole figure (one crop per
 * character, so it keeps its size and footing whatever the pose or colours), and <pose>-head.webp, the head,
 * square, for the round member pictures.
 *
 * Members pick theirs with Alex in the battle game (public/rpg/game.js, LOOK): after the orientation, or after
 * his lesson for players who started before it. Each colourway is one member's (v138): the first to pick it. The choice is
 * profiles.avatar, {"c": "CH014", "p": "mint", "pose": "neutral"}, saved by character_save() (v136), which takes it
 * only once; after that they change it in Profile (character_change, v158), to any colourway no one else has. An admin
 * can also clear it so they pick again with Alex (character_reset, Admin → Roles).
 */
import catalog from '@/public/characters/catalog.json'

export const POSES = ['neutral', 'annoyed', 'challenge', 'battle_won', 'victory', 'defeated'] as const
export type Pose = (typeof POSES)[number]

export const POSE_LABELS: Record<Pose, string> = {
  neutral: 'Relaxed',
  annoyed: 'Annoyed',
  challenge: 'Challenge',
  battle_won: 'Won',
  victory: 'Victory!',
  defeated: 'Defeated',
}

export interface Palette { slug: string; label: string }
export interface Character {
  id: string
  /** A first name (Riley, Janice...). */
  name: string
  palettes: Palette[]
  /** The whole figure's width over its height. */
  aspect: number
  /** How tall they stand beside the others, 1 being a tall man: the art draws everyone the same height. */
  height: number
  /**
   * Their standing (neutral) body in the figure, as fractions of it: its height, the gap under its feet and its middle
   * across. The figure is every pose's outline together, so it can be bigger than the body (raised arms, a cane).
   */
  stand: number
  foot: number
  mid: number
}
export interface Choice { c: string; p: string; pose: Pose }

export const CHARACTERS: Character[] = (catalog as { characters: Character[] }).characters

const byId = new Map(CHARACTERS.map((c) => [c.id, c]))

export const characterById = (id: string | null | undefined) => (id ? byId.get(id) ?? null : null)

export const isPose = (p: unknown): p is Pose => typeof p === 'string' && (POSES as readonly string[]).includes(p)

/** A stored choice, if it names a character and colourway that exist (else null: their old picture is shown). */
export function readChoice(v: unknown): Choice | null {
  if (!v || typeof v !== 'object') return null
  const { c, p, pose } = v as Record<string, unknown>
  const ch = characterById(typeof c === 'string' ? c : null)
  if (!ch || !ch.palettes.some((x) => x.slug === p)) return null
  return { c: ch.id, p: p as string, pose: isPose(pose) ? pose : 'neutral' }
}

/**
 * Whether they'd rather show their Discord photo than their character (v155: profiles.avatar.show = 'discord', set in
 * Profile). Everywhere but their ghost team in the battle game, which always wears their character.
 */
export function showsDiscord(v: unknown): boolean {
  return !!v && typeof v === 'object' && (v as Record<string, unknown>).show === 'discord'
}

/** The picture of a character in a colourway and pose: `head` (square) or `full` (the whole figure, 640 px tall). */
export function characterSrc(c: string, p: string, pose: Pose, kind: 'head' | 'full' = 'head'): string {
  return `/characters/${c}/${p}/${pose}${kind === 'head' ? '-head' : ''}.webp`
}

/** A member picture's address (components/MemberPic, the Game Corner) with a pose for the moment, e.g. after a win. */
export function withPose(url: string | null | undefined, pose: Pose | null | undefined): string | null {
  if (!url) return null
  if (!pose || !url.startsWith('/api/avatar/')) return url
  return `${url}${url.includes('?') ? '&' : '?'}pose=${pose}`
}
