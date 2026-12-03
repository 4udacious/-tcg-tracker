/*
 * The card in the 'show a slab' pose (rig.ts): one from the member's showcase (get_showcase). Their config's `slab`
 * names a showcase slot (0-11); SLAB_BEST, the default, or a slot that's empty now, means their best card on show:
 * the highest grade, then the first slot.
 */
import { SLAB_BEST } from './parts'

export interface ShowcaseCard { slot: number; image_url: string | null; name: string | null; grade: number | null }

/** Only our own card pictures go in a slab: the server fetches it from the site. */
export const cardImageOk = (url: string | null | undefined): url is string => !!url && /^\/cards\/[A-Za-z0-9._-]+$/.test(url)

export function pickSlabCard(showcase: ShowcaseCard[] | null | undefined, slot: number): ShowcaseCard | null {
  const cards = (showcase ?? []).filter((c) => cardImageOk(c.image_url))
  if (slot !== SLAB_BEST) {
    const chosen = cards.find((c) => c.slot === slot)
    if (chosen) return chosen
  }
  return [...cards].sort((a, b) => (b.grade ?? 0) - (a.grade ?? 0) || a.slot - b.slot)[0] ?? null
}
