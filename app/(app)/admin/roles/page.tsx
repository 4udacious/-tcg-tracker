import { createClient } from '@/lib/supabase/server'
import RolesClient from './RolesClient'
import type { ComponentProps } from 'react'

export const dynamic = 'force-dynamic'

export default async function RolesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // Members' characters too (v136); before v136 there's no such column, so without them.
  const readMembers = (cols: string) => supabase.from('profiles').select(cols).in('role', ['contributor', 'member', 'mod', 'admin']).order('username')
  const [{ data: profile }, { data: members }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user!.id).single(),
    readMembers('id, username, display_name, role, name_color, title, avatar')
      .then((r) => (r.error?.code === '42703' ? readMembers('id, username, display_name, role, name_color, title') : r)),
  ])

  return <RolesClient members={(members ?? []) as unknown as ComponentProps<typeof RolesClient>['members']} userRole={profile?.role ?? 'mod'} />
}
