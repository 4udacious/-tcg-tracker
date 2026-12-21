import { SubTabs } from '@/components/ui/SubTabs'

/** The Community tab: the members and what they're hunting for. */
export default function CommunityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <SubTabs label="Community" tabs={[
        { href: '/members', label: 'Members' },
        { href: '/interest', label: 'Interest' },
      ]} />
      {children}
    </div>
  )
}
