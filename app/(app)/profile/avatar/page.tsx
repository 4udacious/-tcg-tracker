import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import Studio, { type StudioState } from './Studio'
import type { ShowcaseCard } from '@/lib/avatar/slab'

export const dynamic = 'force-dynamic'

/** The avatar studio: build the character that's your picture everywhere (lib/avatar/, v129). */
export default async function AvatarPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const [{ data, error }, { data: showcase }] = await Promise.all([
    supabase.rpc('avatar_state'),
    supabase.rpc('get_showcase', { p_user: user!.id }),
  ])
  const state = data as StudioState | null

  return (
    <div className="space-y-4">
      <Link href="/profile/edit" className="inline-flex items-center gap-1 min-h-10 text-sm text-muted hover:text-ink transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Profile
      </Link>
      <div>
        <h1 className="font-display font-semibold text-xl">Your avatar</h1>
        <p className="text-sm text-muted">Build your trainer. It&rsquo;s your picture everywhere: the feed, the members list, your trainer card.</p>
      </div>
      {error || !state ? (
        <p className="bg-card border border-card-border rounded-2xl p-4 text-sm text-muted">The avatar studio isn&rsquo;t open yet.</p>
      ) : (
        <Studio initial={state} showcase={(showcase as ShowcaseCard[] | null) ?? []} />
      )}
    </div>
  )
}
