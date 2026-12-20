'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** The admin pages' links, the one you're on filled in (Approvals only on /admin itself, the rest on their pages beneath too). */
export default function AdminNav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname()
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1 border-b border-card-border">
      {links.map((link) => {
        const on = link.href === '/admin' ? path === '/admin' : path === link.href || path.startsWith(`${link.href}/`)
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={on ? 'page' : undefined}
            className={`shrink-0 px-3 py-2 -mb-px text-sm font-medium border-b-2 transition-colors ${
              on ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
