import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Whether this member sees the card show (v128): it comes with the Hoenn & Sinnoh update (v151), so members see it
 * once both the update's switch (hs_live, v141) and the show's own Open switch are on. Admins always see it (so they
 * can try it out first). Before v128 there are no settings to read, and nobody sees it.
 */
export async function cardShowAccess(supabase: SupabaseClient, userId: string): Promise<{ visible: boolean; open: boolean; admin: boolean }> {
  const [{ data: settings, error }, { data: me }, { data: hs }] = await Promise.all([
    supabase.from('show_settings').select('is_open').maybeSingle(),
    supabase.from('profiles').select('role').eq('id', userId).single(),
    supabase.from('vending_settings').select('hs_live').maybeSingle(),   // not hs_live(): that's always on for admins
  ])
  const admin = me?.role === 'admin'
  const open = !error && !!settings?.is_open && (hs as { hs_live?: boolean } | null)?.hs_live === true
  return { visible: !error && !!settings && (open || admin), open, admin }
}
