import { notFound } from 'next/navigation'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { createClient } from '@/lib/supabase/server'
import ShowcaseRoom, { type ShowcaseItem } from '@/app/(app)/vending/ShowcaseRoom'
import { loadEmblem } from '@/lib/vending/data'
import MemberPic from '@/components/MemberPic'
import BattleBadgeCase, { type BattleBadges } from '@/components/BattleBadgeCase'

function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? v[0] ?? null : v ?? null
}

/**
 * A trainer's card: who they are, their badge case, what they're hunting
 * for, and their showcase. The same card on a member's page and on your own
 * profile (`self`), where it also has the buttons to edit it.
 */
export default async function TrainerCard({ id, self = false }: { id: string; self?: boolean }) {
  const supabase = await createClient()

  const [{ data: showcaseRows }, { data: showcaseCfgRow }, emblem, { data: battleBadgeRow }] = await Promise.all([
    supabase.rpc('get_showcase', { p_user: id }),
    supabase.from('showcase_settings')
      .select('warmth, brightness, shelf, light_mode, hue').eq('user_id', id).maybeSingle(),
    loadEmblem(supabase, id),
    // The battle game's badge case (v153); null without a save (or before v153 is run).
    supabase.rpc('get_battle_badges', { p_user: id }),
  ])
  const battleBadges = (battleBadgeRow as BattleBadges | null) ?? null
  const showcase = (showcaseRows as ShowcaseItem[] | null) ?? []
  const showcaseCfg = showcaseCfgRow

  const [{ data: profile }, { data: earned }, { data: interests }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, display_name, role, name_color, title')
      .eq('id', id)
      .single(),
    supabase
      .from('user_achievements')
      .select('id, completed_at, granted_by, achievements(id, name, description, is_active, badge_icons(file, label))')
      .eq('user_id', id)
      .order('completed_at', { ascending: false }),
    // Lapsed entries stay in the table for their owner to re-add, but they
    // shouldn't show on someone else's profile.
    supabase
      .from('product_interest')
      .select('id, note, created_at, products(name, sets(name))')
      .eq('user_id', id)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('created_at', { ascending: false }),
  ])

  if (!profile) notFound()

  const name = profile.display_name ?? profile.username

  type EarnedRow = {
    id: number
    completed_at: string
    granted_by: string | null
    achievements: {
      id: number
      name: string
      description: string
      is_active: boolean
      badge_icons: { file: string; label: string } | { file: string; label: string }[] | null
    } | { id: number; name: string; description: string; is_active: boolean; badge_icons: { file: string; label: string } | { file: string; label: string }[] | null }[] | null
  }

  const badges = ((earned as EarnedRow[] | null) ?? [])
    .map((row) => {
      const ach = one(row.achievements)
      return ach ? { ...ach, icon: one(ach.badge_icons), grantedBy: row.granted_by, completedAt: row.completed_at } : null
    })
    .filter((b): b is NonNullable<typeof b> => b !== null)

  type InterestRow = {
    id: number
    note: string | null
    products: { name: string; sets: { name: string } | { name: string }[] | null } | { name: string; sets: { name: string } | { name: string }[] | null }[] | null
  }

  // Group interests by set name.
  const interestGroups = new Map<string, { productName: string; note: string | null }[]>()
  for (const row of (interests as InterestRow[] | null) ?? []) {
    const product = one(row.products)
    const set = one(product?.sets ?? null)
    const setName = set?.name ?? 'Other'
    if (!interestGroups.has(setName)) interestGroups.set(setName, [])
    interestGroups.get(setName)!.push({ productName: product?.name ?? 'Unknown', note: row.note })
  }
  const interestList = [...interestGroups.entries()]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card border border-card-border rounded-2xl p-4 flex items-center gap-4">
        <MemberPic id={profile.id} size={64} name={name} />
        <div className="min-w-0">
          <p
            className="font-display font-bold text-lg truncate"
            style={profile.name_color ? { color: profile.name_color as string } : undefined}
          >
            {name}
          </p>
          {profile.title ? (
            <p className="text-sm text-muted truncate">{profile.title as string}</p>
          ) : null}
        </div>
      </div>

      {self && (
        <div className="flex gap-2">
          <ButtonLink href="/profile/edit" variant="outline" size="sm" full>Edit profile</ButtonLink>
          <ButtonLink href="/profile/edit?tab=achievements" variant="outline" size="sm" full>Achievement progress</ButtonLink>
        </div>
      )}

      {/* Achievements */}
      <section className="space-y-3">
        <h2 className="font-display font-semibold text-base">Achievements ({badges.length})</h2>
        {badges.length === 0 ? (
          <EmptyState title="No badges yet" icon="🏅">{self ? 'Earn achievements and they land here.' : 'Nothing earned yet.'}</EmptyState>
        ) : (
          /* Icons only, four across. The names and descriptions were taking
             six rows to say what the sprites already say, and a trainer's
             badge case reads better as a case than as a list. The name rides
             along in alt and title so it is still reachable. */
          <div className="bg-card border border-card-border rounded-2xl p-4">
            <div className="grid grid-cols-4 gap-x-3 gap-y-4 justify-items-center">
              {badges.map((b) => (
                <div key={b.id} title={b.description ? `${b.name} — ${b.description}` : b.name}>
                  {b.icon ? (
                    <img
                      src={`/badges/${b.icon.file}`}
                      alt={b.name}
                      className="w-12 h-12 object-contain"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-signal/10 flex items-center justify-center text-signal text-xl">
                      🏅
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* The battle game's gym badges, region by region, and Hall of Fame team. */}
      {battleBadges && (
        <section className="space-y-3">
          <h2 className="font-display font-semibold text-base">Gym badges</h2>
          <BattleBadgeCase data={battleBadges} />
        </section>
      )}

      {/* Interest checklist */}
      <section className="space-y-3">
        <h2 className="font-display font-semibold text-base">Interest list</h2>
        {interestList.length === 0 ? (
          <p className="text-sm text-muted">{self ? 'Nothing on your interest list.' : 'No items on their interest list.'}</p>
        ) : (
          <div className="space-y-3">
            {interestList.map(([setName, items]) => (
              <div key={setName} className="bg-card border border-card-border rounded-2xl p-4 space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-wide text-muted">{setName}</p>
                <ul className="space-y-1.5">
                  {items.map((item, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <svg className="w-4 h-4 text-signal shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      </svg>
                      <span className="min-w-0">
                        {item.productName}
                        {item.note && <span className="text-muted"> — {item.note}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Their display room. Read-only: arrangement and lighting are theirs. */}
      {(showcase.length > 0 || emblem?.showcase_slot != null) && (
        <section className="space-y-3">
          <h2 className="font-display font-semibold text-base">Showcase</h2>
          <ShowcaseRoom
            items={showcase}
            emblem={emblem}
            lighting={showcaseCfg ?? { warmth: 55, brightness: 60, shelf: 'oak' }}
          />
        </section>
      )}
    </div>
  )
}
