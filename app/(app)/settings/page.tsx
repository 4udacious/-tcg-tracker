'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useSettings, updateSettings, haptic, DEFAULT_SETTINGS, type Settings } from '@/lib/settings'
import { playPackSound, setPackSoundsMuted, usePackSoundsMuted } from '../vending/packSounds'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { createClient } from '@/lib/supabase/client'
import { START_TABS, START_TAB_COOKIE, type StartTab } from '@/lib/startTab'
import { POSES, POSE_LABELS, characterById, characterSrc, readChoice, type Choice, type Pose } from '@/lib/characters'

/*
 * Per-device settings: a phone and a laptop can each be set up their own way.
 * The exceptions are your display name, "Show my activity" and your ghost
 * team's intro, which are saved to your account (profiles.display_name, v74's
 * profiles.show_in_feed, v137's ghost_intros) since they decide what others see. Alex points members here for their
 * display name when they pick their character in the battle game. "Start on"
 * is per device too, kept in a cookie (lib/startTab.ts) so `/` can redirect.
 */
export default function SettingsPage() {
  const s = useSettings()
  const muted = usePackSoundsMuted()
  const toast = useToast()
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system')
  useEffect(() => {
    try { const t = localStorage.getItem('theme'); setTheme(t === 'dark' || t === 'light' ? t : 'system') } catch {}
  }, [])

  function pickTheme(t: 'system' | 'light' | 'dark') {
    setTheme(t)
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
    try { if (t === 'system') localStorage.removeItem('theme'); else localStorage.setItem('theme', t) } catch {}
  }

  const set = (patch: Partial<Settings>) => updateSettings(patch)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display font-bold text-lg">Settings</h1>
        <p className="text-sm text-muted">Saved on this device only, except your profile and what the feed shows.</p>
      </div>

      <Group title="Profile">
        <DisplayNameRow />
        <PoseRow />
      </Group>

      <Group title="App">
        <StartTabRow />
      </Group>

      <Group title="Feed">
        <FeedVisibilityRow />
      </Group>

      <Group title="Sound">
        <Row label="Sound effects" hint="Pack rips, card reveals, the machine.">
          <Toggle checked={!muted} onChange={(on) => setPackSoundsMuted(!on)} label="Sound effects" />
        </Row>
        <Slider label="Effects volume" value={s.effectsVolume} disabled={muted}
          onChange={(v) => set({ effectsVolume: v })}
          onRelease={() => playPackSound('chime')} />
        <Slider label="Music volume" hint="Battle music." value={s.musicVolume} onChange={(v) => set({ musicVolume: v })} />
      </Group>

      <Group title="Battles">
        <Row label="Text speed">
          <Segmented value={s.textSpeed} onChange={(v) => set({ textSpeed: v })}
            options={[['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]} />
        </Row>
        <Row label="Attack announcements" hint={s.advance === 'tap' ? 'Each move waits for a tap, so you can read it and get ready.' : 'Moves carry on by themselves after a moment.'}>
          <Segmented value={s.advance} onChange={(v) => set({ advance: v })}
            options={[['tap', 'Tap to continue'], ['auto', 'Automatic']]} />
        </Row>
        <Row label="Difficulty" hint={DIFFICULTY_HINT[s.difficulty]}>
          <Segmented value={s.difficulty} onChange={(v) => set({ difficulty: v })}
            options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]} />
        </Row>
        <BattleResetRow />
        <GhostIntroRow />
      </Group>

      <Group title="Display">
        <Row label="Night mode">
          <Segmented value={theme} onChange={pickTheme}
            options={[['system', 'Device'], ['light', 'Light'], ['dark', 'Dark']]} />
        </Row>
        <Row label="Reduce motion" hint="Cuts animations down to a minimum. Device follows your phone's own setting.">
          <Segmented value={s.reduceMotion} onChange={(v) => set({ reduceMotion: v })}
            options={[['system', 'Device'], ['on', 'On'], ['off', 'Off']]} />
        </Row>
        <Row label="Vibration" hint="A short buzz on purchases and reveals, on phones that support it.">
          <Toggle checked={s.haptics} onChange={(on) => { set({ haptics: on }); if (on) haptic([15, 40, 15]) }} label="Vibration" />
        </Row>
      </Group>

      <Group title="Privacy">
        <Row label="Location services"
          hint={s.location
            ? 'Timers can use your location to find the machine you\'re at and sort machines by distance. It\'s only used on this device and never saved.'
            : 'Off: the app won\'t ask for your location. Find machines with Search or your favorites instead.'}>
          <Toggle checked={s.location} onChange={(on) => set({ location: on })} label="Location services" />
        </Row>
      </Group>

      <Button variant="outline" full onClick={() => { updateSettings(DEFAULT_SETTINGS); setPackSoundsMuted(false); pickTheme('system'); saveStartTab('timers'); toast.ok('Settings reset to the defaults.') }}>
        Reset to defaults
      </Button>
    </div>
  )
}

/** What each battle game difficulty does (public/rpg/game.js DIFFICULTY). */
const DIFFICULTY_HINT: Record<Settings['difficulty'], string> = {
  easy: 'Trainers come a level lower and parry, feint and pick their best moves less often.',
  normal: 'The game as it\'s balanced. Trainers ease off if you keep losing to them, and step up if you keep sweeping them.',
  hard: 'Trainers come a level higher, parry and feint more and hit harder with their picks. Shiny Pokémon turn up twice as often.',
}

/**
 * Admins only: start the battle game over on this account (v78). Clears the
 * account save and the one-time payout record on the server, then this
 * browser's copy of the save (public/rpg/game.js SAVE_KEY), which would
 * otherwise upload itself back.
 */
function BattleResetRow() {
  const toast = useToast()
  const [me, setMe] = useState<{ id: string; admin: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single()
      setMe({ id: user.id, admin: (data as { role?: string } | null)?.role === 'admin' })
    })
  }, [])
  if (!me?.admin) return null

  async function reset() {
    if (!me || !confirm('Start the battle game over? Your Pokémon, badges, items and story progress on this account are deleted, and badge, League and rival wins pay again.')) return
    setBusy(true)
    const { error } = await createClient().rpc('admin_reset_my_battle_progress')
    if (error) { setBusy(false); toast.error('Could not reset. Try again.'); return }
    try { localStorage.removeItem(`vvm-save:${me.id}`) } catch {}
    setBusy(false)
    toast.ok('Done. Open the battle game to start from the beginning.')
  }

  return (
    <Row label="Start over (admin)" hint="Deletes your battle game save on this account, so you can play through from the beginning.">
      <button type="button" onClick={reset} disabled={busy}
        className="shrink-0 text-xs font-semibold text-red-600 border border-red-400/40 rounded-lg px-3 py-1.5 hover:bg-red-500/10 disabled:opacity-50">
        {busy ? 'Resetting…' : 'Start over'}
      </button>
    </Row>
  )
}

/** Saves the tab the app opens on (lib/startTab.ts): a cookie, so the server can redirect `/` to it. */
function saveStartTab(id: StartTab) {
  document.cookie = `${START_TAB_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`
}

/** Which tab the app opens on: Timers unless picked otherwise. */
function StartTabRow() {
  const [tab, setTab] = useState<StartTab>('timers')
  useEffect(() => {
    const m = document.cookie.match(new RegExp(`(?:^|; )${START_TAB_COOKIE}=([^;]*)`))
    const saved = START_TABS.find((t) => t.id === m?.[1])
    if (saved) setTab(saved.id)
  }, [])
  return (
    <Row label="Start on" hint="The tab the app opens on.">
      <Segmented value={tab} onChange={(v) => { setTab(v); saveStartTab(v) }}
        options={START_TABS.map((t) => [t.id, t.label] as [StartTab, string])} />
    </Row>
  )
}

/**
 * The name the app shows for you instead of your Discord username, beside your picture. Saved to your account
 * (members may change it directly: profiles_guard). Also on your profile's edit page.
 */
function DisplayNameRow() {
  const toast = useToast()
  const [me, setMe] = useState<{ id: string; username: string | null; saved: string } | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data } = await supabase.from('profiles').select('username, display_name').eq('id', user.id).single()
      const p = data as { username: string | null; display_name: string | null } | null
      setMe({ id: user.id, username: p?.username ?? null, saved: p?.display_name ?? '' }); setName(p?.display_name ?? '')
    })
  }, [])
  const changed = !!me && name.trim() !== me.saved

  async function save() {
    if (!me) return
    setBusy(true)
    const next = name.trim()
    const { error } = await createClient().from('profiles').update({ display_name: next || null }).eq('id', me.id)
    setBusy(false)
    if (error) { toast.error('Could not save that. Try again.'); return }
    setMe({ ...me, saved: next }); setName(next)
    toast.ok(next ? 'Display name saved.' : 'Display name cleared: your username shows instead.')
  }

  return (
    <Row label="Display name" hint="The name everyone sees beside your picture, instead of your Discord username. Saved to your account.">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (changed && !busy) save() }}>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} disabled={!me}
          placeholder={me?.username ?? 'Your display name'} aria-label="Display name"
          className="min-w-0 flex-1 bg-paper border border-card-border rounded-xl px-3 min-h-10 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/20 placeholder:text-muted" />
        <Button type="submit" disabled={!changed || busy}>{busy ? 'Saving…' : 'Save'}</Button>
      </form>
    </Row>
  )
}

/**
 * Your picture's pose (v138's character_set_pose): the character and colourway you picked with Alex are for keeps,
 * but the pose can change whenever you like. Saved to your account, so it's your picture everywhere.
 */
function PoseRow() {
  const toast = useToast()
  const router = useRouter()
  const [choice, setChoice] = useState<Choice | null | undefined>(undefined)
  const [busy, setBusy] = useState<Pose | null>(null)
  // Picking a character comes with the Hoenn & Sinnoh update (v141's hs_live; false before it, or on an error).
  const [live, setLive] = useState(false)
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const [{ data }, hs] = await Promise.all([supabase.from('profiles').select('avatar').eq('id', user.id).single(), supabase.rpc('hs_live')])
      setLive(hs.data === true)
      setChoice(readChoice((data as { avatar?: unknown } | null)?.avatar))
    })
  }, [])
  if (choice === undefined) return null
  const ch = choice && characterById(choice.c)
  if (!choice || !ch) {
    if (!live) return null   // (until the update is live, your picture is your trainer sprite: Profile)
    return <Row label="Your picture" hint="Pick your character with Alex in the battle game. Then you can change their pose here.">{null}</Row>
  }

  async function pick(pose: Pose) {
    if (!choice || pose === choice.pose || busy) return
    setBusy(pose)
    const { data, error } = await createClient().rpc('character_set_pose', { p_pose: pose })
    setBusy(null)
    if (error || !(data as { ok?: boolean } | null)?.ok) { toast.error('Could not change your pose. Try again.'); return }
    setChoice({ ...choice, pose })
    toast.ok(`Pose saved: ${POSE_LABELS[pose]}`)
    router.refresh()   // the header's picture, with the new pose
  }

  return (
    <Row label="Your picture's pose" hint={`${ch.name} stays yours for keeps, but you can change the pose whenever you like.`}>
      <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Pose">
        {POSES.map((pose) => {
          const on = pose === choice.pose
          return (
            <button key={pose} type="button" role="radio" aria-checked={on} disabled={!!busy} onClick={() => pick(pose)}
              className={`flex flex-col items-center gap-1 rounded-xl p-1 text-[10px] ${on ? 'ring-2 ring-signal bg-signal/10 font-semibold' : 'hover:bg-paper'} ${busy === pose ? 'opacity-60' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={characterSrc(choice.c, choice.p, pose)} alt="" className="w-full aspect-square rounded-full bg-paper border border-card-border" />
              <span className="leading-tight">{POSE_LABELS[pose]}</span>
            </button>
          )
        })}
      </div>
    </Row>
  )
}

/** The longest an intro line can be: the battle game's speech box (GHOST_INTRO_LEN there; ghost_intro_set cuts to it). */
const GHOST_INTRO_LEN = 70

/**
 * What your ghost team says when another player meets it in the battle game: one or two lines (v137,
 * ghost_intro_set). Left blank, the game picks one of its own intros. Saved to your account.
 */
function GhostIntroRow() {
  const toast = useToast()
  const [saved, setSaved] = useState<string[] | null>(null)
  const [lines, setLines] = useState(['', ''])
  const [busy, setBusy] = useState(false)
  // Ghost teams come with the Hoenn & Sinnoh update (v141's hs_live): the row stays hidden until it's live.
  const [live, setLive] = useState(false)
  useEffect(() => {
    const supabase = createClient()
    supabase.rpc('hs_live').then(({ data }) => setLive(data === true))
    supabase.rpc('ghost_intro_get').then(({ data, error }) => {
      if (error) return   // before v137: the row stays disabled
      const got = Array.isArray(data) ? (data as string[]).slice(0, 2) : []
      setSaved(got); setLines([got[0] ?? '', got[1] ?? ''])
    })
  }, [])
  const tidy = (l: string) => l.replace(/\s+/g, ' ').trim()
  const next = lines.map(tidy).filter(Boolean)
  const changed = !!saved && next.join('\n') !== saved.join('\n')

  async function save(clear = false) {
    setBusy(true)
    const { data, error } = await createClient().rpc('ghost_intro_set', { p_lines: clear ? [] : next })
    setBusy(false)
    if (error) { toast.error('Could not save that. Try again.'); return }
    const got = Array.isArray(data) ? (data as string[]) : []
    setSaved(got); setLines([got[0] ?? '', got[1] ?? ''])
    toast.ok(got.length ? 'Ghost team intro saved.' : 'Cleared: your ghost team uses the game\'s intros.')
  }

  if (!live) return null
  return (
    <Row label="Ghost team intro" hint="What your ghost team says when another player meets it at the machine. Leave it blank and the game picks one of its own. Saved to your account.">
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (changed && !busy) save() }}>
        {[0, 1].map((i) => (
          <div key={i} className="relative">
            <input type="text" value={lines[i]} maxLength={GHOST_INTRO_LEN} disabled={!saved}
              onChange={(e) => setLines((ls) => ls.map((l, j) => (j === i ? e.target.value : l)))}
              placeholder={i === 0 ? "I'm not here right now, but my team is." : 'Leave a message after the battle.'}
              aria-label={`Ghost team intro, line ${i + 1}`}
              className="w-full bg-paper border border-card-border rounded-xl pl-3 pr-12 min-h-10 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/20 placeholder:text-muted" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted tabular-nums">{GHOST_INTRO_LEN - lines[i].length}</span>
          </div>
        ))}
        <div className="flex gap-2 justify-end">
          {!!saved?.length && <Button type="button" variant="ghost" disabled={busy} onClick={() => save(true)}>Use the game&apos;s</Button>}
          <Button type="submit" disabled={!changed || busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Row>
  )
}

/** Whether your pulls, reports and so on appear in everyone's feed. Saved to your account. */
function FeedVisibilityRow() {
  const toast = useToast()
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data } = await supabase.from('profiles').select('show_in_feed').eq('id', user.id).single()
      setOn((data as { show_in_feed?: boolean } | null)?.show_in_feed ?? true)
    })
  }, [])

  async function change(v: boolean) {
    setOn(v)
    const { error } = await createClient().rpc('set_show_in_feed', { p_on: v })
    if (error) {
      setOn(!v)
      toast.error('Could not save that. Try again.')
    }
  }

  return (
    <Row label="Show my activity"
      hint={on === false
        ? 'Your pulls, timer reports, listings and badges stay out of the feed. Saved to your account.'
        : 'Your pulls, timer reports, listings and badges appear in the feed. Saved to your account.'}>
      <Toggle checked={on ?? true} onChange={change} label="Show my activity in the feed" />
    </Row>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="px-1 text-[11px] font-bold tracking-wide text-muted uppercase">{title}</h2>
      <Card className="divide-y divide-card-border" padded={false}>{children}</Card>
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="px-4 py-3 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{label}</p>
          {hint && <p className="text-xs text-muted">{hint}</p>}
        </div>
        {/* Short controls sit on the right; segmented ones get their own line. */}
        {isToggle(children) && children}
      </div>
      {!isToggle(children) && children}
    </div>
  )
}
const isToggle = (c: ReactNode) => (c as { type?: unknown })?.type === Toggle

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`shrink-0 w-12 h-7 rounded-full p-0.5 transition-colors ${checked ? 'bg-signal' : 'bg-ink/20'}`}>
      <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div role="radiogroup" className="flex gap-1 p-1 rounded-xl bg-paper border border-card-border">
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`flex-1 min-h-9 rounded-lg text-xs font-semibold transition-colors ${value === v ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
          {label}
        </button>
      ))}
    </div>
  )
}

function Slider({ label, hint, value, onChange, onRelease, disabled }: {
  label: string; hint?: string; value: number; onChange: (v: number) => void; onRelease?: () => void; disabled?: boolean
}) {
  return (
    <div className={`px-4 py-3 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}{hint && <span className="ml-1.5 text-xs font-normal text-muted">{hint}</span>}</p>
        <span className="font-mono text-xs text-muted">{Math.round(value * 100)}%</span>
      </div>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onRelease} onKeyUp={onRelease}
        className="mt-2 w-full h-10 accent-[var(--signal)]" />
    </div>
  )
}
