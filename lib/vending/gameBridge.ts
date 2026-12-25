import { createClient } from '@/lib/supabase/client'

/*
 * The battle game (public/rpg) is the VVM's interface in the app, and this is
 * how it reaches the real machine. PlayFrame puts the object below on its own
 * window as `__vvmApi`; the game, in a same-origin frame, calls it through
 * `parent.__vvmApi`. Every call goes through the signed-in member's Supabase
 * session, so the server's rules (one holder at a time, cooldown, stock,
 * prices, the battle award caps) are the ones that apply.
 *
 * Results are plain JSON so they cross into the frame cleanly.
 */

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null)
const n = (v: unknown) => { const x = typeof v === 'number' ? v : Number(v); return Number.isFinite(x) ? x : 0 }

export interface VvmMachine {
  status: string
  cycle_no: number
  /** Seconds until the machine next changes state, and whether that clock is paused (someone holds the machine). */
  seconds_left: number
  frozen: boolean
  holder_id: string | null
  holder_name: string | null
  holder_expires: string | null
  me: string
  cooldown_until: string | null
  balance: number
  /** Which battles are on for you: always both for admins; for members, what an admin has made live. */
  wild: boolean
  trainers: boolean
  /** The Hoenn & Sinnoh update (v141): its region, battle tactics, trainers, Pokémon, moves and character picking. Always for admins. */
  hs: boolean
  /** What a Pokémon Center heal costs after the day's free ones (v79; null before it). */
  heal_price: number | null
  /** How often an empty tap turns up a spare item, 0-1 (v80; null before it). */
  find_chance: number | null
  /** How many days a wild pool lasts before every machine's changes, 1-7 (v105; null before it: 7). */
  pool_days: number | null
  packs: { set_code: string; set_name: string; image: string; quantity: number; description: string | null }[]
  tickets: { ticket_id: number; name: string; image: string | null; price: number; quantity: number; max: number }[]
  /**
   * Battle supplies on the shelf. `max` is how many you may add now: its per-checkout max, and what's left of its
   * daily limit (v86; 20 before it, 1 for a Gym Summon or Elite Four Ticket). `left_today` is null with no daily limit.
   */
  supplies: { key: string; kind: 'item' | 'bundle'; name: string; description: string | null; price: number; contents: { key: string; qty: number }[] | null; max: number; left_today: number | null }[]
  /** Sealed booster boxes on the shelf; `max` is how many you may add now (stock, what's left, your own cap). */
  boxes: { box_id: number; name: string; set_name: string | null; packs: number; price: number; image: string | null; quantity: number; max: number }[]
}

/** One Pokémon of a ghost team (v137), as the game sends it and the server keeps it. */
export interface GhostMon {
  id: number
  name: string
  level: number
  shiny: boolean
  nature: string
  ivs: Record<'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe', number>
  moves: string[]
}

export function makeVvmApi(userId: string) {
  const db = createClient()
  let holding = false
  let activeMachines: { code: string; venue: string; city: string }[] | null = null

  async function balance() {
    const { data } = await db.rpc('token_breakdown')
    return n(one(data as { total: number } | null)?.total)
  }

  /** The colourways members have picked (v138), as "CH031/plum_rose". Empty before v138 or on an error. */
  async function charactersTaken() {
    const { data, error } = await db.rpc('characters_taken')
    if (error || !Array.isArray(data)) return [] as string[]
    return (data as { c?: unknown; p?: unknown }[]).filter((x) => typeof x?.c === 'string' && typeof x?.p === 'string').map((x) => `${x.c}/${x.p}`)
  }

  return {
    /** The machine as everyone sees it, plus your balance and cooldown. */
    async machine(): Promise<VvmMachine | null> {
      const { data } = await db.rpc('get_vending_state')
      const st = one(data as { status: string; cycle_no: number; seconds_left: number; frozen: boolean; holder_id: string | null; holder_name: string | null; holder_expires: string | null } | null)
      if (!st) return null
      const stocked = st.status === 'in_stock' || st.status === 'out_of_stock'
      const [stock, tickets, supplies, boxes, me, bal, battles, limits] = await Promise.all([
        stocked ? db.rpc('get_vending_stock', { p_cycle: st.cycle_no }) : Promise.resolve({ data: [] }),
        stocked ? db.rpc('get_vending_ticket_stock', { p_cycle: st.cycle_no }) : Promise.resolve({ data: [] }),
        stocked ? db.rpc('get_vending_supply_stock', { p_cycle: st.cycle_no }) : Promise.resolve({ data: [] }),
        stocked ? db.rpc('get_vending_box_stock', { p_cycle: st.cycle_no }) : Promise.resolve({ data: [] }),
        db.from('profiles').select('vending_cooldown_until').eq('id', userId).single(),
        balance(),
        db.rpc('battle_modes'),
        stocked ? db.rpc('vvm_supply_limits') : Promise.resolve({ data: [] }),   // an error (before v86): the old fixed limits
      ])
      type P = { set_code: string; set_name: string; display_image_url: string; quantity: number; description: string | null }
      type T = { ticket_id: number; name: string; image_url: string | null; token_price: number; quantity: number; remaining: number; per_user_limit: number | null; owned: number }
      type S = { key: string; kind: 'item' | 'bundle'; name: string; description: string | null; token_price: number; contents: { key: string; qty: number }[] | null }
      type L = { key: string; max_per_checkout: number; daily_limit: number | null; bought_today: number }
      const lim = new Map(((limits.data as L[] | null) ?? []).map((l) => [l.key, l]))
      const supplyMax = (key: string) => {
        const l = lim.get(key)
        const left = l?.daily_limit == null ? null : Math.max(0, l.daily_limit - l.bought_today)
        const per = l?.max_per_checkout ?? (key === 'gym_summon' || key === 'elite_ticket' ? 1 : 20)
        return { max: Math.min(per, left ?? Infinity), left_today: left }
      }
      type B = { box_id: number; name: string; set_name: string | null; packs: number; token_price: number; quantity: number; remaining: number; per_user_limit: number | null; owned: number; pack_images: string[] | null; image_url?: string | null }
      holding = st.holder_id === userId
      return {
        status: st.status, cycle_no: st.cycle_no, seconds_left: n(st.seconds_left), frozen: !!st.frozen, holder_id: st.holder_id, holder_name: st.holder_name, holder_expires: st.holder_expires,
        me: userId, cooldown_until: (me.data as { vending_cooldown_until: string | null } | null)?.vending_cooldown_until ?? null, balance: bal,
        wild: one(battles.data as { wild: boolean } | null)?.wild === true,
        trainers: one(battles.data as { trainers: boolean } | null)?.trainers === true,
        hs: one(battles.data as { hs?: boolean } | null)?.hs === true,   // false before v141
        heal_price: one(battles.data as { heal_price?: number | null } | null)?.heal_price != null ? n(one(battles.data as { heal_price: number })!.heal_price) : null,
        find_chance: one(battles.data as { find_chance?: number | null } | null)?.find_chance != null ? n(one(battles.data as { find_chance: number })!.find_chance) : null,
        pool_days: one(battles.data as { pool_days?: number | null } | null)?.pool_days != null ? n(one(battles.data as { pool_days: number })!.pool_days) : null,
        packs: ((stock.data as P[] | null) ?? []).map((p) => ({ set_code: p.set_code, set_name: p.set_name, image: p.display_image_url, quantity: p.quantity, description: p.description })),
        tickets: ((tickets.data as T[] | null) ?? []).map((t) => ({
          ticket_id: t.ticket_id, name: t.name, image: t.image_url, price: n(t.token_price), quantity: t.quantity,
          max: Math.max(0, Math.min(t.quantity, t.remaining, t.per_user_limit == null ? Infinity : t.per_user_limit - t.owned)),
        })),
        supplies: ((supplies.data as S[] | null) ?? []).map((s) => ({ key: s.key, kind: s.kind, name: s.name, description: s.description, price: n(s.token_price), contents: s.contents?.map((c) => ({ key: c.key, qty: c.qty })) ?? null, ...supplyMax(s.key) })),
        boxes: ((boxes.data as B[] | null) ?? []).map((b) => ({
          box_id: b.box_id, name: b.name, set_name: b.set_name, packs: b.packs, price: n(b.token_price), image: b.image_url ?? b.pack_images?.[0] ?? null, quantity: b.quantity,
          max: Math.max(0, Math.min(b.quantity, b.remaining, b.per_user_limit == null ? Infinity : b.per_user_limit - b.owned)),
        })),
      }
    },
    balance,
    /**
     * The Champion's Emblem (v87), after the Hall of Fame: the team that did it. The server
     * gives it only once the Kanto Elite Four, Red and Alex's last battle are all paid
     * milestones, and keeps the first team. True once you have it; false if not (yet).
     */
    async claimEmblem(team: { id: number; name: string; level: number; shiny: boolean }[]) {
      const { data, error } = await db.rpc('battle_claim_emblem', { p_team: team })
      return !error && data === true
    },
    /** The purchase screen: one member at a time. */
    async claim() {
      const { data } = await db.rpc('vending_claim')
      const r = one(data as { ok: boolean; reason: string; holder_name: string | null; expires_at: string | null } | null)
      holding = !!r?.ok
      return r ?? { ok: false, reason: 'error', holder_name: null, expires_at: null }
    },
    async heartbeat() { if (holding) await db.rpc('vending_heartbeat') },
    async release() { if (holding) { holding = false; await db.rpc('vending_release') } },
    /** Packs by set, raffle tickets, supplies and sealed boxes, all in one checkout. */
    async checkout(packs: { set_code: string; qty: number }[], tickets: { ticket_id: number; qty: number }[], supplies: { key: string; qty: number }[], boxes: { box_id: number; qty: number }[] = []) {
      const { data, error } = await db.rpc('vending_checkout', { p_items: packs, p_tickets: tickets, ...(supplies.length ? { p_supplies: supplies } : {}), ...(boxes.length ? { p_boxes: boxes } : {}) })
      const r = one(data as { ok: boolean; reason: string; packs_bought: number; tickets_bought: number; supplies_bought: number; boxes_bought?: number; balance: number; restocked: boolean; packs_stuck?: number; packs_freed?: number } | null)
      if (r?.ok) holding = false   // checkout releases the machine
      return r ? { ...r, balance: n(r.balance) } : { ok: false, reason: error?.message ?? 'error', packs_bought: 0, tickets_bought: 0, supplies_bought: 0, boxes_bought: 0, balance: await balance(), restocked: false }
    },
    /** Supplies bought at the machine move into the game's Bag. */
    async takeItems(keys: string[]) {
      const { data } = await db.rpc('battle_take_items', { p_keys: keys })
      return ((data as { item_key: string; qty: number }[] | null) ?? []).map((r) => ({ key: r.item_key, qty: r.qty }))
    },
    /**
     * Bag items you can sell back to the machine (v103), by the game's Bag key: how many (what your saved Bag
     * holds, less what's sold since) and what each pays; and what today's sales may still pay. Null on an error.
     */
    async sellable() {
      const { data, error } = await db.rpc('vvm_sellable')
      if (error) return null
      const rows = (data as { item_key: string; qty: number; price: number | string; left_today: number | string }[] | null) ?? []
      return { items: rows.map((r) => ({ key: r.item_key, qty: r.qty, price: n(r.price) })), leftToday: rows.length ? n(rows[0].left_today) : null }
    },
    /** Sell Bag items back for half the shop price, into earned tokens. All or nothing; at most a daily amount. */
    async sellItems(items: { key: string; qty: number }[]) {
      const { data, error } = await db.rpc('vvm_sell_items', { p_items: items })
      const r = one(data as { ok: boolean; reason: string; item_key: string | null; amount: number | string; balance: number | string | null; left_today: number | string | null } | null)
      return r ? { ok: r.ok, reason: r.reason, key: r.item_key, amount: n(r.amount), balance: r.balance == null ? await balance() : n(r.balance), leftToday: r.left_today == null ? null : n(r.left_today) }
        : { ok: false, reason: error?.message ?? 'error', key: null, amount: 0, balance: await balance(), leftToday: null }
    },
    /** A real pack from a set's inventory into your collection (capped per day). */
    async awardPack(source: string) {
      const { data } = await db.rpc('battle_award_pack', { p_source: source })
      return one(data as { ok: boolean; reason: string; set_name: string | null; pack_name: string | null; image_url: string | null; left_today: number } | null)
        ?? { ok: false, reason: 'error', set_name: null, pack_name: null, image_url: null, left_today: 0 }
    },
    /** Your account's game save, or null if you have none. Throws if the server can't be reached. */
    async loadSave() {
      const { data, error } = await db.rpc('game_save_get')
      if (error) throw new Error(error.message)
      const r = one(data as { data: unknown; rev: number } | null)
      return r ? { data: r.data, rev: r.rev } : null
    },
    /**
     * Writes the save, made from revision `rev` (null if this device has never
     * synced). A 'conflict' means the account's save moved on elsewhere: the
     * newer one comes back in `data`.
     */
    async putSave(save: unknown, rev: number | null) {
      const { data, error } = await db.rpc('game_save_put', { p_data: save, p_rev: rev })
      if (error) return { ok: false, reason: error.message, rev: null, data: null }
      return one(data as { ok: boolean; reason: string; rev: number | null; data: unknown } | null) ?? { ok: false, reason: 'error', rev: null, data: null }
    },
    async deleteSave() { await db.rpc('game_save_delete') },
    /**
     * A badge, League, rival or glitcher win's tokens (v77): the server's amount
     * for `key` ('gym:3', 'elite:LANCE', 'kanto:RED', 'rival:2', 'herb:0'),
     * once per account, outside the daily cap.
     */
    async awardMilestone(key: string) {
      const { data } = await db.rpc('battle_award_milestone', { p_key: key })
      const r = one(data as { ok: boolean; reason: string; awarded: number; balance: number } | null)
      return r ? { ...r, awarded: n(r.awarded), balance: n(r.balance) } : { ok: false, reason: 'error', awarded: 0, balance: await balance() }
    },
    /**
     * Where your wild Pokémon come from: the machine of your latest timer
     * report (Timers tab), and the active machines to pick from when you have
     * none. The machine list is read once.
     */
    async wildSeed() {
      type M = { machine_code: string; venue: string | null; city: string | null; nickname: string | null }
      const label = (m: M) => ({ code: m.machine_code, venue: m.nickname || m.venue || m.machine_code, city: m.city ?? '' })
      const [{ data: rep }, list] = await Promise.all([
        db.from('timer_reports').select('reported_at, machines(machine_code, venue, city, nickname)')
          .eq('user_id', userId).order('reported_at', { ascending: false }).limit(1),
        activeMachines ?? db.from('machines').select('machine_code, venue, city, nickname').eq('is_active', true).order('machine_code')
          .then(({ data }) => (activeMachines = ((data as M[] | null) ?? []).map(label))),
      ])
      const r = one(rep as { reported_at: string; machines: M | M[] | null }[] | null)
      const m = r ? one(r.machines) : null
      return { report: m ? { ...label(m), at: r!.reported_at } : null, machines: list }
    },
    /** A Pokémon Center heal after the day's free ones (v79): the server's price, from your tokens. */
    async buyHeal() {
      const { data, error } = await db.rpc('battle_buy_heal')
      const r = one(data as { ok: boolean; reason: string; price: number; balance: number } | null)
      return r ? { ...r, price: n(r.price), balance: n(r.balance) } : { ok: false, reason: error?.message ?? 'error', price: 0, balance: await balance() }
    },
    /** A battle moment for the home feed (v81): a roaming legendary caught, knocked out or met, or a shiny caught. */
    async logEvent(kind: 'legend_caught' | 'legend_ko' | 'legend_seen' | 'shiny_caught', species: string, monId: number, level: number) {
      const { data } = await db.rpc('battle_log_event', { p_kind: kind, p_species: species, p_mon_id: monId, p_level: level })
      return data === true
    },
    /** Pokémon an admin sent you (v82), not yet collected. */
    async pendingGifts() {
      const { data } = await db.rpc('battle_pending_gifts')
      return ((data as { id: number; species: string; level: number | null; note: string | null }[] | null) ?? []).map((g) => ({ id: Number(g.id), species: g.species, level: g.level, note: g.note }))
    },
    /** The game has these gifts in its save: mark them collected. */
    async ackGifts(ids: number[]) { await db.rpc('battle_ack_gifts', { p_ids: ids }) },
    /** The last session died mid-battle (the browser reloaded it): where it was, and the device (v83, Admin → VVM → Crash reports). */
    async reportCrash(note: Record<string, unknown>, device: Record<string, unknown>) {
      await db.rpc('battle_report_crash', { p_note: note, p_device: device })
    },
    /** A battle's moves, for balancing (v99): per move, uses, hits, PERFECT hits and misses, and whether the battle was won. */
    async recordMoves(kind: string, won: boolean, moves: { move: string; uses: number; hits: number; perfect: number; misses: number }[]) {
      await db.rpc('battle_record_moves', { p_kind: kind, p_won: won, p_moves: moves })
    },
    /**
     * A battle's defence, for balancing guard, heavy blows and stun (v127): your rings and how they went, guard breaks
     * and stuns. Before v127 the call just fails.
     */
    async recordDefence(kind: string, won: boolean, def: Record<string, number>) {
      await db.rpc('battle_record_defence', { p_kind: kind, p_won: won, p_def: def })
    },
    /**
     * A won rematch's tokens (v93): the server's amount for one of the rematch
     * tickets you've taken into the game, outside the daily cap. 'no_ticket'
     * when none is owed (the game then pays through awardTokens).
     */
    async awardRematch() {
      const { data } = await db.rpc('battle_award_rematch')
      const r = one(data as { ok: boolean; reason: string; awarded: number; balance: number } | null)
      return r ? { ...r, awarded: n(r.awarded), balance: n(r.balance) } : { ok: false, reason: 'error', awarded: 0, balance: await balance() }
    },
    /**
     * A won double battle's tokens (v109): the server's amount for one of the
     * double battle tickets you've taken into the game, outside the daily cap.
     * 'no_ticket' when none is owed, 'error' before v109 (the game then pays
     * through awardTokens).
     */
    async awardDouble() {
      const { data } = await db.rpc('battle_award_double')
      const r = one(data as { ok: boolean; reason: string; awarded: number; balance: number } | null)
      return r ? { ...r, awarded: n(r.awarded), balance: n(r.balance) } : { ok: false, reason: 'error', awarded: 0, balance: await balance() }
    },
    /**
     * Your ghost team for today (v137): the first four of your party, for
     * other members to battle. One a day: 'already_today' (not ok) comes back
     * with the one that's up. 'error' before v137.
     */
    async submitGhost(team: GhostMon[]) {
      const { data, error } = await db.rpc('ghost_team_submit', { p_team: team })
      const r = one(data as { ok: boolean; reason: string; day: string | null; team: GhostMon[] | null } | null)
      return r ?? { ok: false, reason: error?.message ?? 'error', day: null, team: null }
    },
    /** Other members' ghost teams to battle (v137): today's, then yesterday's, each with its player's character (`look`, v136; null if they haven't picked) and the intro they wrote in Settings (`intro`; null for the game's defaults). Null on an error (before v137). */
    async ghostTeams(): Promise<{ key: string; name: string; day: string; team: GhostMon[]; look: { c: string; p: string } | null; intro: string[] | null }[] | null> {
      const { data, error } = await db.rpc('ghost_teams_today', { p_limit: 8 })
      if (error) return null
      type R = { ghost: string; name: string; day: string; team: GhostMon[]; look: { c?: unknown; p?: unknown } | null; intro?: unknown }
      return ((data as R[] | null) ?? []).map((g) => ({ key: g.ghost, name: g.name, day: g.day, team: g.team,
        look: typeof g.look?.c === 'string' && typeof g.look?.p === 'string' ? { c: g.look.c, p: g.look.p } : null,
        intro: Array.isArray(g.intro) && g.intro.length ? g.intro.filter((l): l is string => typeof l === 'string').slice(0, 2) : null }))
    },
    /**
     * What an admin changed in the NPCs' words (Admin -> NPCs, v157): a row per NPC edited, its title (null: the
     * game's own) and the sets of lines that differ, by id. The game checks each before using it. Null on an error
     * (before v157), and the game keeps its own words.
     */
    async npcLines(): Promise<{ key: string; title: string | null; lines: Record<string, unknown> }[] | null> {
      const { data, error } = await db.from('rpg_npc_lines').select('key, title, lines')
      if (error || !Array.isArray(data)) return null
      return (data as { key: string; title: string | null; lines: unknown }[]).map((r) => ({ key: r.key, title: r.title,
        lines: r.lines && typeof r.lines === 'object' ? (JSON.parse(JSON.stringify(r.lines)) as Record<string, unknown>) : {} }))
    },
    /**
     * Your character (v136), picked once with Alex (the game's LOOK): the one you have as stored, or null for none yet
     * (one no longer in the catalog still counts: it's been picked). Null overall when the account can't keep one
     * (before v136, or an error), and the game doesn't offer the pick.
     */
    async character() {
      const { data, error } = await db.from('profiles').select('avatar').eq('id', userId).single()
      if (error) return null
      const a = (data as { avatar: unknown } | null)?.avatar
      return { chosen: a && typeof a === 'object' ? (JSON.parse(JSON.stringify(a)) as Record<string, unknown>) : null, taken: await charactersTaken() }
    },
    /**
     * The colourways other members have picked (v138: one member each), as "CH031/plum_rose": the picker greys them
     * out and they're not everyday trainers. Empty before v138 or on an error.
     */
    charactersTaken,
    /**
     * Picks your character (to change it later: Profile, character_change). 'already_chosen' if you have one (picked on another device, say): it comes back
     * in `chosen`. 'taken' if another member has that colourway (v138). 'error' if it couldn't be saved.
     */
    async chooseCharacter(c: string, p: string, pose: string) {
      const { data, error } = await db.rpc('character_save', { p_character: c, p_palette: p, p_pose: pose })
      const r = data as { ok: boolean; reason?: string; chosen: unknown } | null
      if (error || !r) return { ok: false, reason: 'error', chosen: null }
      return { ok: !!r.ok, reason: r.reason ?? (r.ok ? 'ok' : 'error'), chosen: r.chosen && typeof r.chosen === 'object' ? (JSON.parse(JSON.stringify(r.chosen)) as Record<string, unknown>) : null }
    },
    /** Real tokens into the earned bucket (capped per day). */
    async awardTokens(amount: number, source: string) {
      const { data } = await db.rpc('battle_award_tokens', { p_amount: amount, p_source: source })
      const r = one(data as { ok: boolean; reason: string; awarded: number; balance: number } | null)
      return r ? { ...r, awarded: n(r.awarded), balance: n(r.balance) } : { ok: false, reason: 'error', awarded: 0, balance: await balance() }
    },
  }
}

export type VvmApi = ReturnType<typeof makeVvmApi>
