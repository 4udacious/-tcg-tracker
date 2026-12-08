'use client'

/* eslint-disable @next/next/no-img-element */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { CHARACTERS, POSES, POSE_LABELS, characterById, characterSrc, type Choice, type Pose } from '@/lib/characters'

/**
 * The character picker: who (the drawn characters, lib/characters/), their colours and a pose, all free. The pose is
 * the member's picture everywhere; the Game Corner also shows the winning and losing ones in the moment.
 */
export default function CharacterPicker({ initial, ready }: { initial: Choice | null; ready: boolean }) {
  const router = useRouter()
  const toast = useToast()
  const [c, setC] = useState(initial?.c ?? CHARACTERS[0]?.id ?? '')
  const [p, setP] = useState(initial?.p ?? 'original')
  const [pose, setPose] = useState<Pose>(initial?.pose ?? 'neutral')
  const [saved, setSaved] = useState<Choice | null>(initial)
  const [busy, setBusy] = useState(false)

  const ch = characterById(c)
  if (!ch) return <p className="bg-card border border-card-border rounded-2xl p-4 text-sm text-muted">No characters yet.</p>
  const palette = ch.palettes.find((x) => x.slug === p) ?? ch.palettes[0]
  const changed = !saved || saved.c !== ch.id || saved.p !== palette.slug || saved.pose !== pose

  const pick = (id: string) => {
    const next = characterById(id)
    if (!next) return
    setC(id)
    // Keep the colourway when the new character has one of the same name, else their original.
    if (!next.palettes.some((x) => x.slug === p)) setP(next.palettes[0].slug)
  }

  async function save(choice: Choice | null) {
    setBusy(true)
    const { error } = await createClient().rpc('character_save', choice
      ? { p_character: choice.c, p_palette: choice.p, p_pose: choice.pose }
      : { p_character: null, p_palette: null, p_pose: null })
    setBusy(false)
    if (error) { toast.error(error.message || 'Couldn’t save that'); return }
    setSaved(choice)
    toast.ok(choice ? 'Saved: that’s your picture now' : 'Back to your old picture')
    router.refresh()
  }

  return (
    <div className="space-y-4">
      {/* The choice, whole and as their round picture */}
      <div className="bg-card border border-card-border rounded-2xl p-4 flex items-end gap-4">
        <div className="shrink-0 flex items-end justify-center" style={{ width: Math.round(300 * ch.aspect), height: 300, maxWidth: '55%' }}>
          <img key={`${ch.id}/${palette.slug}/${pose}`} src={characterSrc(ch.id, palette.slug, pose, 'full')} alt={`${ch.name}, ${palette.label}, ${POSE_LABELS[pose]}`}
            className="max-h-full max-w-full object-contain" />
        </div>
        <div className="min-w-0 flex-1 space-y-3 pb-1">
          <div className="flex items-end gap-3">
            <img src={characterSrc(ch.id, palette.slug, pose)} alt="" width={80} height={80} className="w-20 h-20 rounded-full bg-paper border border-card-border" />
            <img src={characterSrc(ch.id, palette.slug, pose)} alt="" width={40} height={40} className="w-10 h-10 rounded-full bg-paper border border-card-border" />
          </div>
          <p className="text-xs text-muted">How it looks as your picture.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!ready || busy || !changed} onClick={() => save({ c: ch.id, p: palette.slug, pose })}
              className="bg-ink text-white text-sm font-semibold rounded-xl px-4 py-2 min-h-10 disabled:opacity-40">
              {busy ? 'Saving…' : saved && !changed ? 'Saved' : 'Make this my picture'}
            </button>
            {saved && (
              <button type="button" disabled={busy} onClick={() => save(null)}
                className="text-sm text-muted hover:text-ink rounded-xl px-3 py-2 min-h-10 border border-card-border disabled:opacity-40">
                Use my old picture
              </button>
            )}
          </div>
          {!ready && <p className="text-xs text-muted">Saving opens once the update is live.</p>}
        </div>
      </div>

      <section className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-medium text-ink">Character</h2>
        <div className="grid grid-cols-6 sm:grid-cols-9 gap-2">
          {CHARACTERS.map((x) => {
            const on = x.id === ch.id
            const pal = x.palettes.some((y) => y.slug === palette.slug) ? palette.slug : x.palettes[0].slug
            return (
              <button key={x.id} type="button" onClick={() => pick(x.id)} aria-pressed={on} title={x.name}
                className={`aspect-square rounded-full overflow-hidden bg-paper border-2 transition ${on ? 'border-ink' : 'border-transparent hover:border-card-border'}`}>
                <img src={characterSrc(x.id, pal, 'neutral')} alt={x.name} loading="lazy" decoding="async" className="w-full h-full" />
              </button>
            )
          })}
        </div>
      </section>

      <section className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-medium text-ink">Colours</h2>
        <div className="flex flex-wrap gap-3">
          {ch.palettes.map((x) => {
            const on = x.slug === palette.slug
            return (
              <button key={x.slug} type="button" onClick={() => setP(x.slug)} aria-pressed={on}
                className={`flex items-center gap-2 rounded-full pr-3 border-2 transition ${on ? 'border-ink' : 'border-card-border hover:border-muted'}`}>
                <img src={characterSrc(ch.id, x.slug, pose)} alt="" width={40} height={40} className="w-10 h-10 rounded-full bg-paper" />
                <span className="text-sm">{x.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
        <div>
          <h2 className="text-sm font-medium text-ink">Pose</h2>
          <p className="text-xs text-muted">The one you pick is your picture. In the Game Corner, your character also cheers a win and slumps after a loss.</p>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {POSES.map((x) => {
            const on = x === pose
            return (
              <button key={x} type="button" onClick={() => setPose(x)} aria-pressed={on}
                className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1 transition ${on ? 'border-ink' : 'border-card-border hover:border-muted'}`}>
                <img src={characterSrc(ch.id, palette.slug, x, 'full')} alt="" loading="lazy" decoding="async" className="h-24 w-auto object-contain" />
                <span className="text-xs">{POSE_LABELS[x]}</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
