import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loadBoxes, loadCards, loadPacks } from '@/lib/vending/data'
import { cardShowAccess } from './access'
import CardShow from './CardShow'
import type { Floor, MyTableData, ShowOffer, TableDetail } from './types'

export const dynamic = 'force-dynamic'

/*
 * The card show (v128): members' and dealers' tables to browse, buy from, haggle at and trade with. Only admins,
 * while it's closed. ?t=<table> opens a table; ?view=mine or ?view=offers opens your table or your offers (the
 * bell links there).
 */
export default async function CardShowPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const userId = user!.id
  const access = await cardShowAccess(supabase, userId)
  if (!access.visible) redirect('/vending')

  const asked = typeof sp.t === 'string' && /^\d+$/.test(sp.t) ? Number(sp.t) : null
  const view = sp.view === 'mine' || sp.view === 'offers' ? sp.view : 'floor'
  const [floor, mine, offers, opened, cards, packs, boxes] = await Promise.all([
    supabase.rpc('show_floor'), supabase.rpc('show_my_table'), supabase.rpc('show_offers_mine'),
    asked ? supabase.rpc('show_table', { p_table: asked }) : Promise.resolve({ data: null }),
    // Your collection (what's on your table while it's up is left out): what you can put out, or offer in a trade.
    loadCards(supabase, userId), loadPacks(supabase, userId), loadBoxes(supabase, userId),
  ])
  if (!floor.data) redirect('/vending')
  return (
    <CardShow admin={access.admin} initialView={view}
      initialFloor={floor.data as Floor} initialMine={mine.data as MyTableData} initialOffers={(offers.data as ShowOffer[] | null) ?? []}
      initialTable={(opened.data as TableDetail | null) ?? null}
      collection={cards} packs={packs} boxes={boxes} />
  )
}
