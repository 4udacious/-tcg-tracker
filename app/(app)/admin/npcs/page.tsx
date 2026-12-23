import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import NpcsClient, { type NpcEdit } from './NpcsClient'

export const dynamic = 'force-dynamic'

/**
 * The battle game's NPCs (Admin -> NPCs): pick one to see their name, pictures, title and every line they say, and
 * change any of it. The game's own words come from public/rpg/npcs.json (kept in step with game.js by its tests);
 * the edits are rows of rpg_npc_lines (v157), which the game puts in place as it opens in the app.
 */
export default async function AdminNpcsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') redirect('/admin')

  const { data, error } = await supabase.from('rpg_npc_lines').select('key, title, lines, updated_at')
  return <NpcsClient edits={(data as NpcEdit[] | null) ?? []} tableMissing={!!error} />
}
