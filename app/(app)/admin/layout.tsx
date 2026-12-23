import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AdminNav from './AdminNav'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const role = profile?.role
  if (role !== 'mod' && role !== 'admin') redirect('/')

  const adminLinks =
    role === 'admin'
      ? [
          { href: '/admin', label: 'Approvals' },
          { href: '/admin/catalog', label: 'Catalog' },
          { href: '/admin/machines', label: 'Machines' },
          { href: '/admin/roles', label: 'Roles' },
          { href: '/admin/achievements', label: 'Achievements' },
          { href: '/admin/tokens', label: 'Tokens' },
          { href: '/admin/raffle', label: 'Raffle' },
          { href: '/admin/vvm', label: 'VVM' },
          { href: '/admin/npcs', label: 'NPCs' },
        ]
      : [
          { href: '/admin', label: 'Approvals' },
          { href: '/admin/roles', label: 'Roles' },
          { href: '/admin/achievements', label: 'Achievements' },
        ]

  return (
    <div className="space-y-4">
      <AdminNav links={adminLinks} />
      {children}
    </div>
  )
}
