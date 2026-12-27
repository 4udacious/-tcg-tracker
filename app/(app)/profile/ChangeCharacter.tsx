'use client'

/*
 * Change your character (v158's character_change): another character, or another colourway of yours. Colourways are
 * one member's each (v138), so the ones other members have are shown locked and can't be chosen; yours counts as free.
 * Your pose and your Discord-photo choice stay as they are.
 */
import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { CHARACTERS, characterSrc, type Choice } from '@/lib/characters'

interface Props {
  current: Choice
  /** Saved: the new character and colourway (the pose is unchanged). */
  onChanged: (c: Choice) => void
  onClose: () => void
  /** A short message for the member (a toast). */
  say: (msg: string, ok: boolean) => void
}

export default function ChangeCharacter({ current, onChanged, onClose, say }: Props) {
  const [taken, setTaken] = useState<Set<string> | null>(null)
  const [ci, setCi] = useState(() => Math.max(0, CHARACTERS.findIndex((c) => c.id === current.c)))
  const [slug, setSlug] = useState(current.p)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let live = true
    createClient().rpc('characters_taken').then(({ data, error }) => {
      if (!live) return
      const list = !error && Array.isArray(data) ? (data as { c?: unknown; p?: unknown }[]) : []
      setTaken(new Set(list.filter((x) => typeof x?.c === 'string' && typeof x?.p === 'string').map((x) => `${x.c}/${x.p}`)))
    })
    return () => { live = false }
  }, [])

  const mine = (c: string, p: string) => c === current.c && p === current.p
  const free = (c: string, p: string) => mine(c, p) || !taken?.has(`${c}/${p}`)
  const ch = CHARACTERS[ci]
  const pal = ch.palettes.find((x) => x.slug === slug) ?? ch.palettes[0]
  const anyFree = useMemo(() => new Map(CHARACTERS.map((c) => [c.id, c.palettes.some((y) => free(c.id, y.slug))])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [taken])

  /** Another character keeps the colour picked, if they have it free, else their first free one. */
  function pickCharacter(i: number) {
    const c = CHARACTERS[i]
    setCi(i)
    const same = c.palettes.find((y) => y.slug === slug && free(c.id, y.slug))
    setSlug((same ?? c.palettes.find((y) => free(c.id, y.slug)) ?? c.palettes[0]).slug)
  }

  async function save() {
    if (saving || !free(ch.id, pal.slug)) return
    if (mine(ch.id, pal.slug)) return onClose()
    setSaving(true)
    const { data, error } = await createClient().rpc('character_change', { p_character: ch.id, p_palette: pal.slug })
    setSaving(false)
    const r = data as { ok?: boolean; reason?: string } | null
    if (r?.ok) { say(`You're ${ch.name} in ${pal.label} now.`, true); return onChanged({ c: ch.id, p: pal.slug, pose: current.pose }) }
    if (r?.reason === 'taken') {
      setTaken((t) => new Set(t ?? []).add(`${ch.id}/${pal.slug}`))
      return say('Someone just picked those colours. Pick another.', false)
    }
    say('Couldn\u2019t change your character.', false)
    if (error) console.error(error)
  }

  const chosenFree = free(ch.id, pal.slug)
  return (
    <div className="space-y-3 pt-3 mt-3 border-t border-card-border" data-testid="change-character">
      <div className="flex items-center gap-3">
        <img src={characterSrc(ch.id, pal.slug, 'neutral', 'full')} alt={`${ch.name}, ${pal.label}`}
          className={`h-36 w-auto shrink-0 ${chosenFree ? '' : 'opacity-40 grayscale'}`} />
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-ink">{ch.name} <span className="text-muted">· {pal.label}</span></p>
          <div role="radiogroup" aria-label="Colours" className="flex flex-wrap gap-2">
            {ch.palettes.map((y) => {
              const ok = free(ch.id, y.slug)
              return (
                <button key={y.slug} type="button" role="radio" aria-checked={y.slug === pal.slug} disabled={!ok}
                  aria-label={`${y.label}${mine(ch.id, y.slug) ? ', yours' : ok ? '' : ', in use'}`} title={ok ? y.label : `${y.label} (in use)`}
                  onClick={() => setSlug(y.slug)}
                  className={`relative w-11 h-11 rounded-full overflow-hidden border-2 bg-paper ${y.slug === pal.slug ? 'border-ink' : 'border-card-border'} ${ok ? '' : 'opacity-40 cursor-not-allowed'}`}>
                  <img src={characterSrc(ch.id, y.slug, 'neutral')} alt="" className="block w-full h-full object-cover" />
                  {!ok && <Lock />}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-muted">
            {!taken ? 'Checking which colours are free\u2026'
              : mine(ch.id, pal.slug) ? 'That\u2019s you now.'
              : chosenFree ? 'Your old one will be free for others to pick.'
              : 'Another member has these colours. They\u2019re locked.'}
          </p>
        </div>
      </div>

      {/* The faces scroll in their own box; the grid inside keeps its rows full size. */}
      <div className="max-h-72 overflow-y-auto rounded-xl border border-card-border p-2">
      <div role="radiogroup" aria-label="Characters" className="grid grid-cols-5 sm:grid-cols-7 gap-3">
        {CHARACTERS.map((c, i) => {
          const ok = anyFree.get(c.id) ?? true
          const face = c.palettes.find((y) => y.slug === pal.slug && free(c.id, y.slug)) ?? c.palettes.find((y) => free(c.id, y.slug)) ?? c.palettes[0]
          return (
            <button key={c.id} type="button" role="radio" aria-checked={i === ci} aria-label={`${c.name}${ok ? '' : ', all colours in use'}`} title={c.name}
              disabled={!ok} onClick={() => pickCharacter(i)}
              className={`relative w-full aspect-square shrink-0 rounded-full overflow-hidden border-2 bg-paper ${i === ci ? 'border-ink' : 'border-card-border'} ${ok ? '' : 'opacity-40 cursor-not-allowed'}`}>
              <img src={characterSrc(c.id, face.slug, 'neutral')} alt="" className="block w-full h-full object-cover" loading="lazy" />
              {!ok && <Lock />}
            </button>
          )
        })}
      </div>
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={saving || !taken || !chosenFree || mine(ch.id, pal.slug)}
          className="flex-1 min-h-10 rounded-xl bg-signal hover:bg-signal/90 text-white text-sm font-semibold disabled:opacity-40">
          {saving ? 'Saving\u2026' : 'Choose this character'}
        </button>
        <button type="button" onClick={onClose} className="min-h-10 px-4 rounded-xl border border-card-border text-sm font-semibold text-muted hover:text-ink">
          Cancel
        </button>
      </div>
    </div>
  )
}

/** A padlock over a locked (in use) face or colour. */
function Lock() {
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-black/30" aria-hidden>
      <svg viewBox="0 0 24 24" className="w-1/2 h-1/2 max-w-5 max-h-5 fill-white"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1Zm2 0h6V7a3 3 0 0 0-6 0v3Z" /></svg>
    </span>
  )
}
