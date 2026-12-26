'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { checkAchievements } from '@/lib/checkAchievements'
import MemberPic from '@/components/MemberPic'
import TrainerIconPicker from '@/components/TrainerIconPicker'
import ChangeCharacter from './ChangeCharacter'
import { POSE_LABELS, characterById, readChoice, showsDiscord, type Choice } from '@/lib/characters'
import { useToast } from '@/components/ui/Toast'

interface TrainerIcon {
  id: number
  file: string
  label: string | null
}

interface Profile {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  role: string
  trainer_icon_id: number | null
  trainer_icons: TrainerIcon | TrainerIcon[] | null
  /** Their character (v136): picked once, with Alex in the battle game. */
  avatar?: unknown
}

interface Requirement {
  id: number
  action: string
  qty: number
}

interface UserAchievement {
  id: number
  completed_at: string
  granted_by: string | null
}

interface BadgeIcon {
  file: string
  label: string
}

interface Achievement {
  id: number
  name: string
  description: string
  starts_at: string | null
  ends_at: string | null
  badge_icons: BadgeIcon | BadgeIcon[] | null
  achievement_requirements: Requirement[] | null
  user_achievements: UserAchievement[] | null
}

interface ProgressRow {
  achievement_id: number
  action: string
  required_qty: number
  current_qty: number
}

interface Props {
  userId: string
  profile: Profile | null
  achievements: Achievement[]
  progress: ProgressRow[]
  tokenBalance: number
  /** Picking a character is live (the Hoenn & Sinnoh update, v141's hs_live). Until it is, the trainer sprites are the pictures. */
  charactersLive?: boolean
  trainerIcons?: TrainerIcon[]
  /** Which tab to open on: the card's "Achievement progress" button asks for achievements. */
  initialTab?: 'profile' | 'achievements'
}

function one<T>(v: T | T[] | null): T | null {
  return Array.isArray(v) ? v[0] ?? null : v
}

const ACTION_LABELS: Record<string, string> = {
  timer_report: 'Timers logged',
  stock_check: 'Stock reports',
  product_interest: 'Items tracked',
  favorite_machine: 'Machines favorited',
}

/** Circular progress ring with arbitrary centered content (badge icon or %). */
function ProgressRing({
  pct,
  size = 60,
  stroke = 4,
  children,
}: {
  pct: number
  size?: number
  stroke?: number
  children?: React.ReactNode
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (Math.min(100, Math.max(0, pct)) / 100) * circumference
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-paper"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="stroke-signal transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

function timeAgo(iso: string) {
  const d = new Date(iso)
  const diff = Date.now() - d.getTime()
  const days = Math.floor(diff / 86400000)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days}d ago`
}

export default function ProfileClient({ userId, profile, achievements, progress, tokenBalance, charactersLive = false, trainerIcons = [], initialTab = 'profile' }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<'profile' | 'achievements'>(initialTab)
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '')
  const [saving, setSaving] = useState(false)
  const toast = useToast()

  const showToast = (msg: string, ok: boolean) => toast.show(msg, ok ? 'ok' : 'info')
  // Before characters are live (and for anyone without one), the trainer sprite picker, as it was.
  // Their character, as changed here (ChangeCharacter, v158) or as the page read it.
  const [changed, setChanged] = useState<Choice | null>(null)
  const [changing, setChanging] = useState(false)
  const choice = changed ?? readChoice(profile?.avatar)
  const sprites = !charactersLive && !choice
  const initialIcon = one(profile?.trainer_icons ?? null)
  const [trainerIconFile, setTrainerIconFile] = useState<string | null>(initialIcon?.file ?? null)
  const [trainerIconId, setTrainerIconId] = useState<number | null>(profile?.trainer_icon_id ?? null)
  // Their character or their Discord photo as their picture (v155), once they've picked a character. `picAt` is set
  // when they switch, so the pictures here load again at a new address.
  const discordPhoto = profile?.avatar_url && /^https:\/\//.test(profile.avatar_url) ? profile.avatar_url : null
  const [showDiscord, setShowDiscord] = useState(showsDiscord(profile?.avatar))
  const [picAt, setPicAt] = useState<string | null>(null)
  const [switching, setSwitching] = useState(false)
  async function pickShow(discord: boolean) {
    if (discord === showDiscord || switching) return
    setSwitching(true)
    const { data, error } = await createClient().rpc('character_show_discord', { p_discord: discord })
    setSwitching(false)
    if (error || !(data as { ok?: boolean } | null)?.ok) return showToast('Couldn\u2019t change your picture.', false)
    setShowDiscord(discord)
    setPicAt(new Date().toISOString())
    router.refresh()
  }
  const pic = (size: number, alt = '') => sprites
    ? <MemberPic id={userId} size={size} hasAvatar={false} iconFile={trainerIconFile} photoUrl={profile?.avatar_url} name={profile?.display_name || profile?.username} alt={alt} />
    : <MemberPic id={userId} size={size} hasAvatar={picAt ? true : undefined} avatarAt={picAt} name={profile?.display_name || profile?.username} alt={alt} />

  // Safety net: evaluate achievements on profile open so anything already
  // qualified (e.g. via data that predates a trigger) gets granted here.
  useEffect(() => {
    checkAchievements(userId).then((earned) => {
      if (earned.length > 0) {
        const msg = earned.length === 1 ? `🏅 Badge earned: ${earned[0]}!` : `🏅 ${earned.length} new badges earned!`
        showToast(msg, true)
        router.refresh()
      }
    }).catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  async function handleSave() {
    setSaving(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() || null })
      .eq('id', userId)
    if (error) showToast('Failed to save.', false)
    else showToast('Saved.', true)
    setSaving(false)
  }

  // Split achievements into earned / in-progress / off-app
  const now = new Date()
  const earned: Achievement[] = []
  const inProgress: Achievement[] = []
  const offApp: Achievement[] = []

  for (const ach of achievements) {
    const reqs = ach.achievement_requirements ?? []
    const ua = ach.user_achievements ?? []
    const isEarned = ua.length > 0

    // Hide expired special events the user didn't earn
    if (ach.ends_at && new Date(ach.ends_at) < now && !isEarned) continue

    if (isEarned) {
      earned.push(ach)
    } else if (reqs.length === 0) {
      offApp.push(ach)
    } else {
      inProgress.push(ach)
    }
  }

  function progressFor(achId: number) {
    return progress.filter((p) => p.achievement_id === achId)
  }

  return (
    <div className="space-y-6">

      {/* Tabs */}
      <div className="flex gap-1">
        {(['profile', 'achievements'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${
              tab === t ? 'bg-ink text-white' : 'bg-card border border-card-border text-ink hover:border-ink/20'
            }`}
          >
            {t === 'achievements' ? `Achievements${earned.length > 0 ? ` (${earned.length})` : ''}` : 'Profile'}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <section className="space-y-4">
          {/* Avatar + username */}
          <div className="bg-card border border-card-border rounded-2xl p-4 flex items-center gap-4">
            {pic(56, 'Your picture')}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-sm truncate">{profile?.username}</p>
              <p className="font-mono text-xs text-muted capitalize">{profile?.role}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-mono text-lg font-semibold text-signal leading-none">{tokenBalance}</p>
              <p className="text-[10px] text-muted">{tokenBalance === 1 ? 'token' : 'tokens'}</p>
            </div>
          </div>

          {/* Display name */}
          <div className="bg-card border border-card-border rounded-2xl p-4 space-y-3">
            <label className="text-sm font-medium text-ink">Display name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={profile?.username ?? 'Your display name'}
              maxLength={40}
              className="w-full bg-paper border border-card-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/20 placeholder:text-muted"
            />
            <p className="text-xs text-muted">This name appears across the app instead of your Discord username.</p>
            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full bg-signal hover:bg-signal/90 disabled:opacity-50 text-white font-semibold rounded-xl py-2.5 text-sm transition-colors"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>

          {/* Their trainer sprite, until characters are live (charactersLive) */}
          {sprites && trainerIcons.length > 0 && (
            <div className="bg-card border border-card-border rounded-2xl p-4">
              <TrainerIconPicker
                icons={trainerIcons}
                selectedId={trainerIconId}
                userId={userId}
                onSelect={(id, file) => { setTrainerIconId(id); setTrainerIconFile(file) }}
              />
            </div>
          )}

          {/* Their character: picked with Alex at the VVM (public/rpg/game.js, LOOK), changed here (ChangeCharacter) */}
          {!sprites && (() => {
            const ch = choice ? characterById(choice.c) : null
            const colour = ch?.palettes.find((x) => x.slug === choice?.p)?.label
            return (
              <div className={`bg-card border border-card-border rounded-2xl p-4 flex gap-4 ${changing ? 'items-start' : 'items-center'}`}>
                {pic(64)}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium text-ink">Your character</p>
                  {ch && choice ? (
                    <>
                      <p className="text-sm text-ink">{ch.name} <span className="text-muted">· {colour} · {POSE_LABELS[choice.pose]}</span></p>
                      <p className="text-xs text-muted">No one else can have these colours while they&rsquo;re yours.</p>
                      {charactersLive && !changing && (
                        <button type="button" onClick={() => setChanging(true)} className="mt-1 min-h-9 px-3 rounded-lg border border-card-border text-xs font-semibold text-ink hover:bg-paper">
                          Change character
                        </button>
                      )}
                      {changing && (
                        <ChangeCharacter current={choice} say={showToast} onClose={() => setChanging(false)}
                          onChanged={(c) => { setChanged(c); setChanging(false); setPicAt(new Date().toISOString()); router.refresh() }} />
                      )}
                      {discordPhoto && (
                        <div className="pt-2 space-y-1">
                          <p className="text-xs font-medium text-ink">Your picture</p>
                          <div role="radiogroup" aria-label="Your picture" className="flex gap-1 p-1 rounded-xl bg-paper border border-card-border max-w-xs">
                            {([[false, 'Character'], [true, 'Discord photo']] as const).map(([v, label]) => (
                              <button key={label} type="button" role="radio" aria-checked={showDiscord === v} disabled={switching} onClick={() => pickShow(v)}
                                className={`flex-1 min-h-9 rounded-lg text-xs font-semibold transition-colors ${showDiscord === v ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
                                {label}
                              </button>
                            ))}
                          </div>
                          <p className="text-xs text-muted">Shown across the app. Your ghost team in battles always wears your character.</p>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-muted">
                      You&rsquo;ll pick your character with Alex at the <Link href="/vending" className="underline hover:text-ink">VVM</Link>, after his battle tutorial. It becomes your picture across the app, and you can change it here later.
                    </p>
                  )}
                </div>
              </div>
            )
          })()}
        </section>
      )}

      {tab === 'achievements' && (
        <section className="space-y-6">
          {/* Earned */}
          {earned.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display font-semibold text-base">Earned</h2>
              <div className="grid grid-cols-2 gap-3">
                {earned.map((ach) => {
                  const icon = one(ach.badge_icons)
                  const ua = (ach.user_achievements ?? [])[0]
                  return (
                    <div key={ach.id} className="bg-card border border-card-border rounded-2xl p-3 flex flex-col items-center text-center gap-2">
                      {icon ? (
                        <img
                          src={`/badges/${icon.file}`}
                          alt={icon.label}
                          className="w-14 h-14 object-contain"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-signal/10 flex items-center justify-center text-signal text-2xl">🏅</div>
                      )}
                      <div className="space-y-0.5">
                        <p className="font-semibold text-xs">{ach.name}</p>
                        <p className="text-[10px] text-muted leading-snug">{ach.description}</p>
                        {ua && (
                          <p className="font-mono text-[10px] text-ok">
                            {ua.granted_by ? 'Granted by organizer' : `Earned ${timeAgo(ua.completed_at)}`}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* In-progress */}
          {inProgress.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display font-semibold text-base">In Progress</h2>
              <div className="space-y-3">
                {inProgress.map((ach) => {
                  const icon = one(ach.badge_icons)
                  const reqs = ach.achievement_requirements ?? []
                  const achProgress = progressFor(ach.id)
                  // Drive the bars straight from the progress-view rows (one per
                  // requirement). Match to the requirement by action, which is
                  // unique within an achievement. Fall back to the requirement
                  // definitions at 0 if the view returned no rows.
                  const source = achProgress.length > 0
                    ? achProgress.map((p) => ({ action: p.action, current: p.current_qty ?? 0, required: p.required_qty }))
                    : reqs.map((r) => ({ action: r.action, current: 0, required: r.qty }))
                  const reqRows = source.map((row) => {
                    const current = Math.min(row.current, row.required)
                    const pct = row.required > 0 ? Math.min(100, Math.round((current / row.required) * 100)) : 0
                    return { action: row.action, current, required: row.required, pct }
                  })
                  const overallPct = reqRows.length
                    ? Math.round(reqRows.reduce((sum, r) => sum + r.pct, 0) / reqRows.length)
                    : 0
                  return (
                    <div key={ach.id} className="bg-card border border-card-border rounded-2xl p-4 flex gap-3">
                      <ProgressRing pct={overallPct} size={60} stroke={4}>
                        {icon ? (
                          <img
                            src={`/badges/${icon.file}`}
                            alt={icon.label}
                            className="w-9 h-9 object-contain grayscale opacity-60"
                          />
                        ) : (
                          <span className="text-xl">🏅</span>
                        )}
                      </ProgressRing>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm">{ach.name}</p>
                            <p className="text-xs text-muted leading-snug">{ach.description}</p>
                          </div>
                          <span className="font-mono text-xs font-semibold text-signal shrink-0">{overallPct}%</span>
                        </div>
                        {reqRows.map(({ action, current, required, pct }) => (
                          <div key={action} className="space-y-1">
                            <div className="flex justify-between text-xs text-muted">
                              <span>{ACTION_LABELS[action] ?? action}</span>
                              <span className="font-mono">{current}/{required}</span>
                            </div>
                            <div className="h-1.5 bg-paper rounded-full overflow-hidden">
                              <div
                                className="h-full bg-signal rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ))}
                        {ach.ends_at && (
                          <p className="font-mono text-[10px] text-muted">
                            Ends {new Date(ach.ends_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Off-app / Discord achievements */}
          {offApp.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display font-semibold text-base">Discord Challenges</h2>
              <div className="grid grid-cols-2 gap-3">
                {offApp.map((ach) => {
                  const icon = one(ach.badge_icons)
                  return (
                    <div key={ach.id} className="bg-card border border-card-border rounded-2xl p-3 flex flex-col items-center text-center gap-2 opacity-50">
                      {icon ? (
                        <img
                          src={`/badges/${icon.file}`}
                          alt={icon.label}
                          className="w-14 h-14 object-contain grayscale"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-paper border border-card-border flex items-center justify-center text-muted text-2xl">🏅</div>
                      )}
                      <div className="space-y-0.5">
                        <p className="font-semibold text-xs">{ach.name}</p>
                        <p className="text-[10px] text-muted leading-snug">{ach.description}</p>
                        <p className="font-mono text-[10px] text-muted">Awarded by an organizer</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {earned.length === 0 && inProgress.length === 0 && offApp.length === 0 && (
            <p className="text-sm text-muted">No achievements available yet.</p>
          )}
        </section>
      )}
    </div>
  )
}
