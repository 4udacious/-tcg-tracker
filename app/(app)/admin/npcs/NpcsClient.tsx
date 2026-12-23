'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/Toast'
import { Button } from '@/components/ui/Button'

/** A set of lines: one exchange (['first', 'second']) or several the game picks from ([['a', 'b'], ['c', 'd']]). */
type Lines = string[] | string[][]
interface NpcLineSet { id: string; label: string; section: string | null; value: Lines }
interface Npc {
  key: string
  group: string
  name: string
  title: string
  editTitle: boolean
  art: { vs: string | null; face: string | null; face2?: string | null }
  note?: string
  lines: NpcLineSet[]
}
export interface NpcEdit { key: string; title: string | null; lines: Record<string, Lines>; updated_at?: string }

/** The game skips a line this long or longer (NPC_LINE_MAX in public/rpg/game.js), and a title over 60. */
const LINE_MAX = 110
const TITLE_MAX = 60

const many = (v: Lines): v is string[][] => Array.isArray(v[0])
const asExchanges = (v: Lines): string[][] => (many(v) ? v : [v as string[]])
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const lineOk = (s: string) => s.trim().length > 0 && s.length < LINE_MAX

/**
 * Admin -> NPCs: every trainer in the battle game with words of their own. Pick one to see their name, pictures,
 * title and lines, and change any of them. Saved edits go to rpg_npc_lines; the game uses them the next time a
 * member opens it in the app. Reset puts an NPC back to the game's own words.
 */
export default function NpcsClient({ edits: initial, tableMissing }: { edits: NpcEdit[]; tableMissing: boolean }) {
  const toast = useToast()
  const [npcs, setNpcs] = useState<Npc[] | null>(null)
  const [edits, setEdits] = useState(() => new Map(initial.map((e) => [e.key, e])))
  const [key, setKey] = useState('')
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [draft, setDraft] = useState<Record<string, Lines>>({})
  const [saving, setSaving] = useState(false)

  // The game's own list (public/rpg/npcs.json, checked against game.js by its tests).
  useEffect(() => {
    fetch('/rpg/npcs.json').then((r) => r.json()).then((l: Npc[]) => { setNpcs(l); setKey((k) => k || l[0]?.key || '') }).catch(() => setNpcs([]))
  }, [])

  const npc = useMemo(() => npcs?.find((n) => n.key === key) ?? null, [npcs, key])
  const saved = npc ? edits.get(npc.key) : undefined

  // What's on screen for the NPC picked: their saved edits over the game's own.
  useEffect(() => {
    if (!npc) return
    const e = edits.get(npc.key)
    setTitle(e?.title ?? npc.title)
    setDraft(Object.fromEntries(npc.lines.map((l) => [l.id, structuredClone(e?.lines?.[l.id] ?? l.value)])))
  }, [npc, edits])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!npcs) return []
    if (!q) return npcs
    return npcs.filter((n) => `${n.name} ${n.title} ${n.group}`.toLowerCase().includes(q)
      || n.lines.some((l) => JSON.stringify(edits.get(n.key)?.lines?.[l.id] ?? l.value).toLowerCase().includes(q)))
  }, [npcs, query, edits])
  const groups = useMemo(() => [...new Set(shown.map((n) => n.group))], [shown])

  if (tableMissing) {
    return <p className="text-sm text-muted">The NPC lines table isn&apos;t in the database yet: run supabase/migrations/v157_npc_lines.sql.</p>
  }
  if (!npcs) return <p className="text-sm text-muted">Loading the NPCs…</p>
  if (!npc) return <p className="text-sm text-muted">Couldn&apos;t load the NPC list.</p>

  const at = npcs.indexOf(npc)
  const changed = npc.lines.filter((l) => !same(draft[l.id], l.value))
  const titleChanged = npc.editTitle && title.trim() !== npc.title
  const dirty = !same(Object.fromEntries(npc.lines.map((l) => [l.id, draft[l.id]])), Object.fromEntries(npc.lines.map((l) => [l.id, saved?.lines?.[l.id] ?? l.value])))
    || (npc.editTitle && title.trim() !== (saved?.title ?? npc.title))
  const bad = npc.lines.filter((l) => draft[l.id] && asExchanges(draft[l.id]).some((x) => x.some((s) => !lineOk(s))))
  const titleBad = npc.editTitle && (!title.trim() || title.trim().length > TITLE_MAX)

  const setLine = (id: string, ex: number, i: number, text: string) => setDraft((d) => {
    const v = structuredClone(d[id])
    if (many(v)) v[ex][i] = text
    else (v as string[])[i] = text
    return { ...d, [id]: v }
  })
  const addExchange = (id: string) => setDraft((d) => {
    const v = d[id] as string[][]
    return { ...d, [id]: [...v, v[0].map(() => '')] }
  })
  const dropExchange = (id: string, ex: number) => setDraft((d) => ({ ...d, [id]: (d[id] as string[][]).filter((_, j) => j !== ex) }))

  async function save() {
    if (!npc || bad.length || titleBad) return
    setSaving(true)
    const lines = Object.fromEntries(changed.map((l) => [l.id, draft[l.id]]))
    const row = { key: npc.key, title: titleChanged ? title.trim() : null, lines }
    const db = createClient()
    const empty = !row.title && !changed.length
    const { error } = empty
      ? await db.from('rpg_npc_lines').delete().eq('key', npc.key)
      : await db.from('rpg_npc_lines').upsert({ ...row, updated_at: new Date().toISOString(), updated_by: (await db.auth.getUser()).data.user?.id ?? null })
    setSaving(false)
    if (error) { toast.show(`Couldn't save: ${error.message}`); return }
    setEdits((m) => { const n = new Map(m); if (empty) n.delete(npc.key); else n.set(npc.key, row); return n })
    toast.show(empty ? `${npc.name} is back to the game's own words.` : `Saved. Players see it next time they open the game.`)
  }

  async function reset() {
    if (!npc) return
    if (!saved) { setTitle(npc.title); setDraft(Object.fromEntries(npc.lines.map((l) => [l.id, structuredClone(l.value)]))); return }
    if (!window.confirm(`Put ${npc.name} back to the game's own words? This drops every edit to them.`)) return
    setSaving(true)
    const { error } = await createClient().from('rpg_npc_lines').delete().eq('key', npc.key)
    setSaving(false)
    if (error) { toast.show(`Couldn't reset: ${error.message}`); return }
    setEdits((m) => { const n = new Map(m); n.delete(npc.key); return n })
    toast.show(`${npc.name} is back to the game's own words.`)
  }

  const sections = [...new Set(npc.lines.map((l) => l.section))]

  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="font-display font-semibold text-base">NPC dialogue</h2>
        <p className="text-xs text-muted leading-snug">
          Pick a character to see what they say in the battle game, and change any line. Each line stays under {LINE_MAX} characters.
          Saved changes reach players the next time they open the game in the app.
        </p>
      </div>

      <div className="bg-card border border-card-border rounded-2xl p-3 space-y-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search names, titles or lines"
          className="w-full rounded-lg border border-card-border bg-paper px-3 py-2 text-sm"
        />
        <div className="flex gap-2 items-center">
          <Button variant="outline" size="sm" aria-label="Previous character" disabled={at <= 0} onClick={() => setKey(npcs[at - 1].key)}>‹</Button>
          <select
            aria-label="Character"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-card-border bg-paper px-2 py-2 text-sm"
          >
            {!shown.includes(npc) && <option value={npc.key}>{npc.name}</option>}
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {shown.filter((n) => n.group === g).map((n) => (
                  <option key={n.key} value={n.key}>{n.name}{edits.has(n.key) ? ' (edited)' : ''}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <Button variant="outline" size="sm" aria-label="Next character" disabled={at >= npcs.length - 1} onClick={() => setKey(npcs[at + 1].key)}>›</Button>
        </div>
        <p className="text-[11px] text-muted">{shown.length} of {npcs.length} characters · {edits.size} edited</p>
      </div>

      <div className="bg-card border border-card-border rounded-2xl overflow-hidden">
        <div className="flex gap-3 p-3 items-end bg-ink/[0.03] border-b border-card-border">
          {npc.art.vs ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={npc.art.vs} alt={npc.name} className="h-40 w-28 object-cover object-top rounded-xl border border-card-border bg-paper" />
          ) : (
            <div className="flex gap-1">
              {[npc.art.face, npc.art.face2].filter(Boolean).map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src!} alt="" className="h-20 w-20 object-cover rounded-xl border border-card-border bg-paper" />
              ))}
              {!npc.art.face && <div className="h-20 w-20 rounded-xl border border-dashed border-card-border grid place-items-center text-[10px] text-muted text-center p-1">Drawn characters</div>}
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1 pb-1">
            <p className="text-[11px] uppercase tracking-wide text-muted">{npc.group}{saved ? ' · edited' : ''}</p>
            <h3 className="font-display font-bold text-lg leading-tight break-words">{npc.name}</h3>
            {npc.editTitle ? (
              <label className="block">
                <span className="text-[11px] text-muted">Title</span>
                <input
                  value={title}
                  maxLength={TITLE_MAX}
                  onChange={(e) => setTitle(e.target.value.toUpperCase())}
                  className={`w-full rounded-lg border px-2 py-1 text-xs font-semibold bg-paper ${titleBad ? 'border-red-500' : 'border-card-border'}`}
                />
              </label>
            ) : (
              <p className="text-xs font-semibold text-muted">{npc.title}</p>
            )}
          </div>
        </div>
        {npc.note && <p className="px-3 pt-2 text-xs text-muted">{npc.note}</p>}

        <div className="p-3 space-y-4">
          {sections.map((sec) => (
            <div key={sec ?? '-'} className="space-y-3">
              {sec && <h4 className="text-xs font-bold uppercase tracking-wide text-muted border-b border-card-border pb-1">{sec}</h4>}
              {npc.lines.filter((l) => l.section === sec).map((l) => {
                const v = draft[l.id]
                if (!v) return null
                const exchanges = asExchanges(v), isMany = many(l.value), edited = !same(v, l.value)
                return (
                  <div key={l.id} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{l.label}</span>
                      {isMany && <span className="text-[11px] text-muted">· {exchanges.length} to pick from</span>}
                      {edited && (
                        <button type="button" className="ml-auto text-[11px] text-signal hover:underline" onClick={() => setDraft((d) => ({ ...d, [l.id]: structuredClone(l.value) }))}>
                          Use the game&apos;s own
                        </button>
                      )}
                    </div>
                    {exchanges.map((ex, j) => (
                      <div key={j} className={`rounded-xl border p-2 space-y-1 ${edited && !same(ex, asExchanges(l.value)[j]) ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-500/5' : 'border-card-border'}`}>
                        {ex.map((s, i) => (
                          <div key={i} className="flex gap-2 items-start">
                            <span className="text-[10px] text-muted w-4 pt-2 text-right">{i + 1}</span>
                            <textarea
                              value={s}
                              rows={2}
                              aria-label={`${l.label}${isMany ? `, option ${j + 1}` : ''}, line ${i + 1}`}
                              onChange={(e) => setLine(l.id, j, i, e.target.value.replace(/\n/g, ' '))}
                              className={`flex-1 resize-none rounded-lg border px-2 py-1 text-sm bg-paper ${lineOk(s) ? 'border-card-border' : 'border-red-500'}`}
                            />
                            <span className={`text-[10px] w-8 pt-2 tabular-nums ${s.length >= LINE_MAX ? 'text-red-600' : 'text-muted'}`}>{s.length}</span>
                          </div>
                        ))}
                        {isMany && exchanges.length > 1 && (
                          <button type="button" className="text-[11px] text-muted hover:text-red-600" onClick={() => dropExchange(l.id, j)}>Remove this one</button>
                        )}
                      </div>
                    ))}
                    {isMany && exchanges.length < 30 && (
                      <button type="button" className="text-xs text-signal hover:underline" onClick={() => addExchange(l.id)}>+ Add another</button>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        <div className="sticky bottom-0 flex gap-2 items-center p-3 border-t border-card-border bg-card">
          <p className="text-[11px] text-muted flex-1">
            {bad.length || titleBad ? 'Fix the lines in red first: none empty, each under 110 characters.'
              : dirty ? 'Unsaved changes.' : saved ? 'Saved edits are live.' : "The game's own words."}
          </p>
          <Button variant="ghost" size="sm" disabled={saving || (!saved && !dirty)} onClick={reset}>{saved ? 'Reset' : 'Undo'}</Button>
          <Button size="sm" disabled={saving || !dirty || !!bad.length || titleBad} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </div>
    </section>
  )
}
