import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { readChoice } from '@/lib/characters'
import CharacterPicker from './CharacterPicker'

export const dynamic = 'force-dynamic'

/** Pick the character that's your picture everywhere (lib/characters/, v136). */
export default async function CharacterPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data, error } = await supabase.from('profiles').select('avatar').eq('id', user!.id).maybeSingle()
  // Before v136 there's no avatar column, so nothing can be saved yet.
  const ready = !error

  return (
    <div className="space-y-4">
      <Link href="/profile/edit" className="inline-flex items-center gap-1 min-h-10 text-sm text-muted hover:text-ink transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Profile
      </Link>
      <div>
        <h1 className="font-display font-semibold text-xl">Your character</h1>
        <p className="text-sm text-muted">Pick who you are, their colours and a pose. It&rsquo;s your picture everywhere: the feed, the members list, your trainer card, the Game Corner.</p>
      </div>
      <CharacterPicker initial={readChoice((data as { avatar?: unknown } | null)?.avatar)} ready={ready} />
    </div>
  )
}
