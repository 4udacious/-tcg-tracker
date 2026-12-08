'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import MemberPic from '@/components/MemberPic'
import { characterById, readChoice } from '@/lib/characters'

interface Member {
  id: string
  username: string | null
  display_name: string | null
  role: string
  name_color: string | null
  title: string | null
  /** Their character (v136), picked once with Alex in the battle game; undefined before v136. */
  avatar?: unknown
}

const TITLE_MAX = 40

interface Props {
  members: Member[]
  userRole: string
}

const ROLES = ['contributor', 'member', 'mod', 'admin']
const MOD_ROLES = ['contributor', 'member', 'mod']
const ROLE_COLORS: Record<string, string> = {
  contributor: 'text-sky-500 border-sky-400/40 bg-sky-50',
  member: 'text-ok border-ok/40 bg-ok/5',
  mod: 'text-[#818cf8] border-[#818cf8]/40 bg-[#818cf8]/5',
  admin: 'text-signal border-signal/40 bg-signal/5',
}

// Curated palette — mid-tone, readable on light cards and the dark header.
const NAME_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#22c55e', '#14b8a6',
  '#0ea5e9', '#3b82f6', '#6366f1', '#a855f7', '#ec4899',
]

export default function RolesClient({ members, userRole }: Props) {
  const assignableRoles = userRole === 'admin' ? ROLES : MOD_ROLES
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [query, setQuery] = useState('')
  const toast = useToast()
  // Per-member unsaved title edits, keyed by member id.
  const [titleDrafts, setTitleDrafts] = useState<Record<string, string>>({})

  const filtered = query
    ? members.filter((m) =>
        (m.username ?? '').toLowerCase().includes(query.toLowerCase()) ||
        (m.display_name ?? '').toLowerCase().includes(query.toLowerCase())
      )
    : members

  const showToast = (msg: string) => toast.show(msg)

  async function handleSetRole(id: string, newRole: string) {
    const supabase = createClient()
    const { error } = await supabase.rpc('set_role', { target: id, new_role: newRole })
    if (error) { showToast('Failed.'); return }
    showToast(`Role updated to ${newRole}.`)
    startTransition(() => router.refresh())
  }

  async function handleRemove(id: string, name: string) {
    if (!window.confirm(`Remove ${name}'s access? They'll be sent back to the pending queue.`)) return
    const supabase = createClient()
    const { error } = await supabase.rpc('set_role', { target: id, new_role: 'pending' })
    if (error) { showToast('Failed to remove access.'); return }
    showToast(`${name} removed.`)
    startTransition(() => router.refresh())
  }

  async function handleSaveTitle(id: string, value: string) {
    const supabase = createClient()
    const trimmed = value.trim()
    const { error } = await supabase.rpc('set_user_title', {
      target: id,
      new_title: trimmed || null,
    })
    if (error) { showToast('Failed to set title.'); return }
    showToast(trimmed ? 'Title updated.' : 'Title cleared.')
    setTitleDrafts((d) => {
      const next = { ...d }
      delete next[id]
      return next
    })
    startTransition(() => router.refresh())
  }

  /** Admins: a member picks their character again, with Alex on their next tap at the VVM (v136). */
  async function handleResetCharacter(id: string, name: string) {
    if (!window.confirm(`Let ${name} pick their character again? Their old picture shows until they do, next time they're at the VVM.`)) return
    const { error } = await createClient().rpc('character_reset', { p_member: id })
    if (error) { showToast('Failed to reset.'); return }
    showToast(`${name} can pick their character again.`)
    startTransition(() => router.refresh())
  }

  async function handleSetColor(id: string, color: string | null) {
    const supabase = createClient()
    const { error } = await supabase.rpc('set_name_color', { target: id, color })
    if (error) { showToast('Failed to set color.'); return }
    showToast(color ? 'Name color updated.' : 'Name color reset.')
    startTransition(() => router.refresh())
  }

  return (
    <div className="space-y-4">

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search members…"
        className="w-full bg-card border border-card-border rounded-xl px-3 py-2.5 text-sm outline-none focus:border-signal focus:ring-2 focus:ring-signal/20 placeholder:text-muted"
      />

      <ul className="space-y-2">
        {filtered.map((member) => (
          <li
            key={member.id}
            className="bg-card border border-card-border rounded-xl px-4 py-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p
                  className="font-medium text-sm"
                  style={member.name_color ? { color: member.name_color } : undefined}
                >
                  {member.display_name ?? member.username}
                </p>
                {member.username && (
                  <p className="font-mono text-xs text-muted">@{member.username}</p>
                )}
              </div>
              <button
                onClick={() => handleRemove(member.id, member.display_name ?? member.username ?? 'user')}
                className="shrink-0 text-xs font-medium text-red-500 hover:text-red-700 border border-red-200 hover:border-red-400 px-2.5 py-1 rounded-lg transition-colors"
              >
                Remove
              </button>
            </div>
            <div className="flex gap-2 flex-wrap">
              {assignableRoles.map((role) => (
                <button
                  key={role}
                  onClick={() => handleSetRole(member.id, role)}
                  className={`text-xs font-medium px-3 py-1 rounded-lg border transition-colors ${
                    member.role === role
                      ? ROLE_COLORS[role] + ' font-bold'
                      : 'text-muted border-card-border hover:text-ink'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
            {(() => {
              const draft = titleDrafts[member.id]
              const value = draft ?? member.title ?? ''
              const dirty = draft !== undefined && draft.trim() !== (member.title ?? '')
              return (
                <div className="flex items-center gap-1.5 pt-1">
                  <span className="text-xs text-muted shrink-0">Title</span>
                  <input
                    type="text"
                    value={value}
                    maxLength={TITLE_MAX}
                    placeholder="none"
                    onChange={(e) =>
                      setTitleDrafts((d) => ({ ...d, [member.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && dirty) handleSaveTitle(member.id, value)
                    }}
                    className="flex-1 min-w-0 bg-paper border border-card-border rounded-lg px-2 py-1 text-xs outline-none focus:border-signal placeholder:text-muted"
                  />
                  {dirty && (
                    <button
                      onClick={() => handleSaveTitle(member.id, value)}
                      className="shrink-0 text-xs font-medium text-signal border border-signal/30 rounded-lg px-2.5 py-1 hover:bg-signal/10 transition-colors"
                    >
                      Save
                    </button>
                  )}
                </div>
              )
            })()}

            {member.avatar !== undefined && (() => {
              const choice = readChoice(member.avatar)
              const name = member.display_name ?? member.username ?? 'user'
              return (
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs text-muted shrink-0">Character</span>
                  <MemberPic id={member.id} size={24} name={name} />
                  <span className="text-xs text-ink truncate flex-1 min-w-0">
                    {choice ? characterById(choice.c)?.name ?? choice.c : member.avatar ? 'Picked (no longer in the catalog)' : <span className="text-muted">Not picked yet</span>}
                  </span>
                  {userRole === 'admin' && member.avatar != null && (
                    <button onClick={() => handleResetCharacter(member.id, name)}
                      className="shrink-0 text-xs font-medium text-muted hover:text-ink border border-card-border rounded-lg px-2.5 py-1 transition-colors">
                      Let them pick again
                    </button>
                  )}
                </div>
              )
            })()}

            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-xs text-muted mr-0.5">Name color</span>
              {NAME_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => handleSetColor(member.id, c)}
                  aria-label={`Set name color ${c}`}
                  className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 ${
                    member.name_color?.toLowerCase() === c.toLowerCase()
                      ? 'ring-2 ring-offset-1 ring-ink border-white'
                      : 'border-card-border'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <button
                onClick={() => handleSetColor(member.id, null)}
                aria-label="Reset name color to default"
                className={`w-6 h-6 rounded-full border flex items-center justify-center bg-paper text-muted hover:text-ink transition-colors ${
                  member.name_color ? 'border-card-border' : 'ring-2 ring-offset-1 ring-ink'
                }`}
                title="Default"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </li>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-muted">{query ? 'No matches.' : 'No members.'}</p>
        )}
      </ul>
    </div>
  )
}
