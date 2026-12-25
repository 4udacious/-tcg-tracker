#!/usr/bin/env node
/*
 * Imports the drawn characters (Character Art Asset Library V2) into the app: npm run characters:import -- <path>...
 *
 * Each path is a character package: its ZIP, or the folder it unzips to. The package's manifest.json is the source of
 * truth for which file is which palette and pose (the packages don't share one folder layout), and its standardized
 * `poses/` exports (2048 x 2048, transparent) are what's imported. CH018 and CH024 are deferred and skipped, and
 * CH012 is left out (CH030 is the same character, redrawn).
 *
 * For every character, palette and pose it writes, under public/characters/<CH>/<palette>/:
 *   <pose>.webp       the whole figure, 640 px tall. All 24 of a character's pictures share one crop (the union of
 *                     their outlines), so the figure keeps its size and footing when the pose or colours change.
 *   <pose>-head.webp  the head, 192 px square, for the round member pictures. Found from the outline: the
 *                     top of whatever stands above the torso's middle. Hair, hats and ponytails lift that top above
 *                     the face, so lib/characters/crops.json moves each crop onto the face (measured by eye, eyes a
 *                     little above the middle): by character ("CH016") and by pose ("CH016/challenge"), added up.
 *                     dx and dy are fractions of the square; scale zooms it (under 1 is closer).
 * and public/characters/catalog.json (the app's lib/characters/ and the battle game read it), which lists the
 * characters (a first name each), their palettes (slug and label from the manifest) and each figure's shape: its
 * aspect, how tall the character stands beside the others (HEIGHTS), and where their standing (neutral) body is in
 * the figure, so it can be shown at its height whatever the pose adds around it. Re-importing a package replaces that
 * character; the others stay as they are.
 *
 * Alongside, scratch output it doesn't commit: a contact sheet of every head crop (characters-heads.png) to check by
 * eye before committing.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'characters')
const CATALOG = join(ROOT, 'public', 'characters', 'catalog.json')
const CROPS = join(ROOT, 'lib', 'characters', 'crops.json')

export const POSES = ['neutral', 'annoyed', 'challenge', 'battle_won', 'victory', 'defeated']
// CH018 and CH024 are deferred (the handoff). CH012 is left out: CH030 is the same visor athlete, redrawn.
const DEFERRED = new Set(['CH012', 'CH018', 'CH024'])
const FULL_H = Number(process.env.FULL_H) || 640
const HEAD_PX = Number(process.env.HEAD_PX) || 192
const Q = Number(process.env.Q) || 82
/** Alpha at or above this counts as part of the figure (the edges are soft). */
const SOLID = 40

/**
 * Each character's name: a first name that suits them, rather than the handoff's descriptions (in the comments).
 * None is a name the battle game already uses (Alex, Herb, Paul, the gym leaders, the Elite Four...).
 */
const NAMES = {
  CH001: 'Riley', // beanie student
  CH002: 'Janice', // professional woman
  CH003: 'Walter', // elderly explorer
  CH004: 'Tyler', // athlete
  CH005: 'Rosie', // parka woman
  CH006: 'Hannah', // braided hiker
  CH007: 'Ethan', // puffer vest man
  CH008: 'Cody', // flannel man
  CH009: 'Claire', // outdoor jacket woman
  CH010: 'Jess', // raincoat woman
  CH013: 'Gus', // towel man
  CH014: 'Chloe', // pink-haired woman
  CH015: 'Danny', // cap-wearing boy
  CH016: 'Emma', // purple ponytail girl
  CH017: 'Victor', // muscular man
  CH019: 'Tadashi', // elderly cane man
  CH020: 'Imani', // yellow jacket athlete
  CH021: 'Martin', // cardigan man
  CH022: 'Sofia', // streetwear athlete
  CH023: 'Ravi', // cream overshirt man
  CH025: 'Becca', // blonde mechanic
  CH026: 'Ryan', // navy blazer man
  CH027: 'Erin', // redhead athlete
  CH028: 'Adrian', // burgundy coat man
  CH029: 'Kevin', // glasses student
  CH030: 'Nina', // visor athlete
  CH031: 'Malik', // sneakerhead (the African American male trainer, from Drive)
  CH032: 'Bea', // the Filipina trainer (Drive: filipino_trainer_duo/01)
  CH033: 'Rafael', // the Filipino trainer (Drive: filipino_trainer_duo/02)
  CH034: 'Conan', // bearded football-jersey man (Drive: chars/03_Pending_Review/Conan, one colourway)
  CH035: 'Mateo', // hoodie and cargo trousers (Drive: chars/04_hispanic_male_trainer)
  CH036: 'Kenji', // bomber jacket and gloves (Drive: chars/05_east_asian_male_trainer)
  CH037: 'Priya', // braid, glasses and puffer vest (Drive: chars/06_south_asian_female_trainer)
  CH038: 'Frank', // grey-streaked hair and field jacket (Drive: chars/07_older_bearded_male_trainer)
}

/**
 * Characters drawn in three poses only (challenge, win, loss): the importer is given those copied into the six
 * (neutral and challenge = challenge, battle_won and victory = win, annoyed and defeated = loss). Their standing
 * body is measured from this pose instead of neutral, the one where they stand straight.
 */
const STAND_POSE = { CH036: 'defeated', CH037: 'defeated', CH038: 'defeated' }

/**
 * How tall each character stands beside the others, standing straight (1 is a tall man). The art draws everyone the
 * same height, the shortest as tall as the bodybuilder; these put them in proportion, by eye.
 */
const HEIGHTS = {
  CH001: 0.74, CH002: 0.92, CH003: 0.92, CH004: 1, CH005: 0.9, CH006: 0.9, CH007: 0.98, CH008: 1, CH009: 0.93,
  CH010: 0.92, CH013: 0.96, CH014: 0.91, CH015: 0.88, CH016: 0.84, CH017: 1.04, CH019: 0.82, CH020: 0.9, CH021: 0.97,
  CH022: 0.92, CH023: 0.96, CH025: 0.91, CH026: 1, CH027: 0.93, CH028: 1.02, CH029: 0.86, CH030: 0.93, CH031: 0.95, CH032: 0.9, CH033: 0.97, CH034: 1.02,
  CH035: 0.9, CH036: 0.97, CH037: 0.89, CH038: 0.98,
}

const slugify = (s) => String(s).toLowerCase().replace(/^\d+_/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const titleCase = (s) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

/**
 * A package's palette folder or slug as the app keys it, and its place in the list: "02_burgundy_cream" is
 * burgundy_cream, third. Every character's first colourway is its original ("00_original_olive" included), so it's
 * always "original".
 */
function palKey(raw) {
  const m = /^(\d+)_/.exec(String(raw))
  const slug = slugify(raw)
  const original = slug === 'original' || slug.startsWith('original_')
  return { slug: original ? 'original' : slug, order: original ? -1 : m ? Number(m[1]) : 50 }
}

/** Colours named in two words, kept together in a label. */
const PAIRS = new Set(['slate blue', 'sky blue', 'sage green', 'forest green', 'warm brown', 'blue gray', 'coastal blue', 'dusty rose',
  'deep teal', 'warm tan', 'denim blue', 'moss green', 'burnt copper', 'midnight blue', 'cobalt blue', 'rust red', 'berry red',
  'golden brown', 'navy blue', 'light gray', 'olive green', 'royal blue', 'hunter green', 'dark teal'])

/** A label for a slug the manifest doesn't name: burgundy_cream is "Burgundy & Cream", slate_blue_khaki "Slate Blue & Khaki". */
function labelOf(slug) {
  if (slug === 'original') return 'Original'
  const w = slug.split('_'), groups = []
  for (let i = 0; i < w.length; i++) {
    if (i + 1 < w.length && PAIRS.has(`${w[i]} ${w[i + 1]}`)) { groups.push(`${w[i]} ${w[i + 1]}`); i++ } else groups.push(w[i])
  }
  return titleCase(groups.join(' & '))
}

/** Every file under dir, relative to it. */
function walk(dir, base = dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p, base) : [relative(base, p)]
  })
}

/**
 * The package's pictures, from its manifest: [{ palette, label, pose, file }], file relative to the package root.
 * Manifests differ between packages, so this looks for any object naming a pose and an export file, and reads the
 * palette from that object or the one around it.
 */
function readPackage(dir) {
  const files = walk(dir)
  const manifestPath = files.filter((f) => basename(f) === 'manifest.json').sort((a, b) => a.length - b.length)[0]
  const manifest = manifestPath ? JSON.parse(readFileSync(join(dir, manifestPath), 'utf8')) : null
  const root = manifestPath ? dirname(manifestPath) : ''
  const found = []
  // The packages' manifests come in several shapes: entries with palette and pose fields (palette_slug beside a
  // display name in the newest); entries with only an export path (<palette>/poses/<pose>.png); and entries keyed
  // "<palette>/<pose>". All are read here.
  const fromPath = (f) => {
    const m = /(?:^|\/)([^/]+)\/poses\/([a-z_]+)\.png$/.exec(f)
    return m ? { palette: m[1], pose: m[2] } : {}
  }
  const visit = (node, ctx, key) => {
    if (Array.isArray(node)) return node.forEach((n) => visit(n, ctx))
    if (!node || typeof node !== 'object') return
    const here = { ...ctx }
    const file = node.export_filename ?? node.export_path ?? node.export ?? node.runtime_filename
    const keyed = typeof key === 'string' ? /^([a-z0-9_]+)\/([a-z_]+)$/.exec(key) : null
    const path = typeof file === 'string' ? fromPath(file) : {}
    const palette = node.palette_slug ?? (typeof node.palette === 'string' ? node.palette : null) ?? keyed?.[1] ?? path.palette
    const pose = node.pose ?? keyed?.[2] ?? path.pose
    const label = typeof node.palette_slug === 'string' && typeof node.palette === 'string' ? node.palette : node.palette_label ?? null
    if (typeof pose === 'string' && typeof file === 'string' && palette) {
      found.push({ raw: String(palette), ...palKey(palette), label, pose: String(pose).replace(/\.png$/, ''), file })
    }
    for (const [k, v] of Object.entries(node)) if (v && typeof v === 'object') visit(v, here, k)
  }
  if (manifest) visit(manifest, {})

  // A manifest's file names may be bare (neutral.png), relative to its folder, or to the package: find each on disk,
  // preferring the poses/ export, in a folder named for the palette when there's a choice. A manifest can list more
  // than its package holds (CH013's lists all four palettes in each palette's ZIP): those are left out here, and a
  // palette that ends up short of a pose is an error below.
  const isFile = (c) => existsSync(join(dir, c)) && statSync(join(dir, c)).isFile()
  const resolveFile = (f, palette) => {
    const same = files.filter((x) => x.endsWith('/' + basename(f)) || x === basename(f))
    const cands = [join(root, f), f,
      ...same.filter((x) => /(^|\/)poses\//.test(x) && x.split('/').includes(palette)),
      ...same.filter((x) => /(^|\/)poses\//.test(x)), ...same]
    return cands.find((c) => isFile(c) && /(^|\/)poses\//.test(c)) ?? cands.find(isFile) ?? null
  }
  let pics = found.filter((p) => POSES.includes(p.pose)).map((p) => ({ ...p, file: resolveFile(p.file, p.raw) })).filter((p) => p.file)

  // No manifest (or none this understands): the layout instead, poses/<palette>/<pose>.png or <palette>/poses/<pose>.png.
  if (!pics.length) {
    for (const f of files) {
      const parts = f.split('/')
      const pose = basename(f, '.png')
      if (!f.endsWith('.png') || !POSES.includes(pose)) continue
      const i = parts.indexOf('poses')
      if (i < 0) continue
      const palette = i + 2 < parts.length ? parts[i + 1] : parts[i - 1]
      if (!palette) continue
      pics.push({ raw: palette, ...palKey(palette), label: null, pose, file: f })
    }
  }
  const seen = new Map()
  for (const p of pics) { p.palette = p.slug; seen.set(`${p.palette}/${p.pose}`, p) }
  pics = [...seen.values()]

  const text = JSON.stringify(manifest ?? {})
  const id = (manifest?.character_id ?? text.match(/"(CH\d{3})"/)?.[1] ?? basename(dir).match(/CH\d{3}/)?.[0])
  const name = manifest?.character_name ?? manifest?.display_name ?? manifest?.name ?? null
  return { id, name, pics, manifest }
}

/**
 * Pictures with a background left in: a faint white-grey haze behind the figure (invisible on white, a grey cloud on
 * dark). Its light, unsaturated, part-transparent pixels are cleared; the line art is dark, so the figure's edges
 * stay as drawn.
 */
const HAZE = new Set(['CH008/original/victory'])

/** A picture, decoded: RGBA, with any background haze cleared. */
async function decode(p, id) {
  const { data, info } = await sharp(p.path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  if (HAZE.has(`${id}/${p.palette}/${p.pose}`)) {
    for (let i = 0; i < data.length; i += 4) {
      const lo = Math.min(data[i], data[i + 1], data[i + 2]), hi = Math.max(data[i], data[i + 1], data[i + 2])
      if (data[i + 3] < 200 && lo > 100 && hi - lo < 40) data[i + 3] = 0
    }
  }
  return { data, W: info.width, H: info.height }
}

/** Where the figure is: alpha as a w x h grid (downscaled to `scale` px tall) and the solid pixels' bounds. */
async function outline({ data: rgba, W, H }, scale = 512) {
  const { data, info } = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .extractChannel(3).resize({ height: scale, kernel: 'nearest' }).raw().toBuffer({ resolveWithObject: true })
  const w = info.width, h = info.height
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[y * w + x] >= SOLID) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) throw new Error('a picture with nothing in it (fully transparent)')
  return { a: data, w, h, k: H / h, W, H, box: { x0, y0, x1, y1 } }
}

/**
 * The head: in this pose's outline, with the character's standing height `tall` (outline px), the square around
 * their head. Arms, hands and loose strands are thinner than a head, so an opening (erode, then grow back) with a
 * brush about a third of a head wide wipes them out; the top of what's left is the crown and the head's middle is
 * the middle of what's left just under it. Raised fists and pointing fingers then don't count.
 */
function findHead(o, tall) {
  const { a, w, h } = o
  const r = Math.max(2, Math.round(tall * 0.04))
  let m = Uint8Array.from(a, (v) => (v >= SOLID ? 1 : 0))
  // A square brush, in two passes each way: all of [x-r, x+r] (erode) or any (grow).
  const pass = (src, horiz, all) => {
    const out = new Uint8Array(w * h)
    const len = horiz ? w : h, lines = horiz ? h : w
    for (let l = 0; l < lines; l++) {
      const at = (i) => (horiz ? l * w + i : i * w + l)
      let n = 0
      for (let i = 0; i < Math.min(len, r); i++) n += src[at(i)]
      for (let i = 0; i < len; i++) {
        if (i + r < len) n += src[at(i + r)]
        if (i - r - 1 >= 0) n -= src[at(i - r - 1)]
        const span = Math.min(len - 1, i + r) - Math.max(0, i - r) + 1
        out[at(i)] = all ? (n === span ? 1 : 0) : (n > 0 ? 1 : 0)
      }
    }
    return out
  }
  m = pass(pass(m, true, true), false, true)
  m = pass(pass(m, true, false), false, false)
  let top = -1
  for (let y = 0; y < h && top < 0; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { top = y; break }
  if (top < 0) top = o.box.y0
  let sx = 0, n = 0
  for (let y = top; y < Math.min(h, top + tall * 0.12); y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { sx += x; n++ }
  const cx = n ? sx / n : (o.box.x0 + o.box.x1) / 2
  const side = tall * 0.3
  return { x: cx - side / 2, y: top + tall * 0.11 - side / 2, side }
}

/** fn over items, a few at a time (one per core). */
async function pool(items, fn, n = Math.max(1, availableParallelism())) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]) }))
}

async function main() {
  const args = process.argv.slice(2)
  if (!args.length) {
    console.error('usage: npm run characters:import -- <package.zip or folder>...')
    process.exit(1)
  }
  const crops = existsSync(CROPS) ? JSON.parse(readFileSync(CROPS, 'utf8')) : {}
  const catalog = existsSync(CATALOG) ? JSON.parse(readFileSync(CATALOG, 'utf8')) : { poses: POSES, characters: [] }
  const tmp = mkdtempSync(join(tmpdir(), 'characters-'))
  const sheet = []
  try {
    // Gather by character: CH013 comes as one ZIP per palette.
    const byId = new Map()
    for (const arg of args) {
      let dir = resolve(arg)
      if (dir.endsWith('.zip')) {
        const to = join(tmp, basename(dir, '.zip'))
        mkdirSync(to, { recursive: true })
        execFileSync('unzip', ['-q', '-o', dir, '-x', 'native/*', '*/native/*', 'sheets/*', '*/sheets/*', '*/masks/*', 'masks/*', '-d', to])
        dir = to
      }
      const pkg = readPackage(dir)
      if (!pkg.id) throw new Error(`${arg}: no character id (CHnnn) in its manifest or name`)
      if (DEFERRED.has(pkg.id)) { console.log(`${pkg.id}: deferred, skipped`); continue }
      const at = byId.get(pkg.id) ?? { id: pkg.id, name: pkg.name, pics: [], dirs: [] }
      at.name ??= pkg.name
      for (const p of pkg.pics) at.pics.push({ ...p, path: join(dir, p.file) })
      byId.set(pkg.id, at)
    }

    for (const ch of byId.values()) {
      if (process.env.DRY) {
        const pals = new Map()
        for (const p of ch.pics) pals.set(p.palette, `${p.palette}=${p.palette === 'original' ? 'Original' : p.label ?? labelOf(p.palette)}`)
        console.log(`${ch.id} ${NAMES[ch.id] ?? ch.name}: ${ch.pics.length} pictures; ${[...pals.values()].join(', ')}`)
        continue
      }
      // The original first, then the package's order.
      const order = new Map()
      for (const p of ch.pics) if (!order.has(p.palette)) order.set(p.palette, p.order)
      const palettes = [...order.keys()].sort((a, b) => order.get(a) - order.get(b))
      for (const pal of palettes) {
        const missing = POSES.filter((pose) => !ch.pics.some((p) => p.palette === pal && p.pose === pose))
        if (missing.length) throw new Error(`${ch.id} ${pal}: missing ${missing.join(', ')}`)
      }
      const outlines = new Map()
      await pool(ch.pics, async (p) => { outlines.set(p, await outline(await decode(p, ch.id))) })
      const sizes = new Set([...outlines.values()].map((o) => `${o.W}x${o.H}`))
      if (sizes.size > 1) throw new Error(`${ch.id}: its pictures aren't all one canvas size (${[...sizes].join(', ')})`)
      const any = outlines.values().next().value
      // One crop for all of them, a little room around.
      const u = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
      for (const o of outlines.values()) {
        u.x0 = Math.min(u.x0, o.box.x0); u.y0 = Math.min(u.y0, o.box.y0); u.x1 = Math.max(u.x1, o.box.x1); u.y1 = Math.max(u.y1, o.box.y1)
      }
      const pad = Math.round((u.y1 - u.y0) * 0.02)
      const crop = {
        left: Math.max(0, Math.floor((u.x0 - pad) * any.k)), top: Math.max(0, Math.floor((u.y0 - pad) * any.k)),
      }
      crop.width = Math.min(any.W, Math.ceil((u.x1 + 1 + pad) * any.k)) - crop.left
      crop.height = Math.min(any.H, Math.ceil((u.y1 + 1 + pad) * any.k)) - crop.top
      const standPose = STAND_POSE[ch.id] ?? 'neutral'
      const neutral = outlines.get(ch.pics.find((p) => p.palette === palettes[0] && p.pose === standPose))
      const tall = neutral.box.y1 - neutral.box.y0

      rmSync(join(OUT, ch.id), { recursive: true, force: true })
      const labels = {}
      ch.pics.sort((a, b) => palettes.indexOf(a.palette) - palettes.indexOf(b.palette) || POSES.indexOf(a.pose) - POSES.indexOf(b.pose))
      for (const p of ch.pics) labels[p.palette] ??= p.palette === 'original' ? 'Original' : (p.label ?? labelOf(p.palette)).replace(/ and /gi, ' & ')
      const heads = new Map()
      await pool(ch.pics, async (p) => {
        const o = outlines.get(p)
        const dir = join(OUT, ch.id, p.palette)
        mkdirSync(dir, { recursive: true })
        // Decoded once; both pictures are cut from it.
        const { data: raw } = await decode(p, ch.id)
        const src = () => sharp(raw, { raw: { width: o.W, height: o.H, channels: 4 } })
        await src().extract(crop).resize({ height: FULL_H, kernel: 'lanczos3' })
          .webp({ quality: Q, alphaQuality: 100, effort: 5, smartSubsample: true }).toFile(join(dir, `${p.pose}.webp`))

        // The palettes are the same drawings recoloured, so a pose's head is where the first palette's is.
        // Defeated heads hang down, the face under the crown: lower by default. Then crops.json's, by character
        // ("CH001") and by pose ("CH001/defeated"), added to it.
        const fixes = [p.pose === 'defeated' ? { dy: 0.2 } : {}, crops[ch.id] ?? {}, crops[`${ch.id}/${p.pose}`] ?? {}]
        const sum = (k) => fixes.reduce((t, f) => t + (f[k] ?? 0), 0)
        const h = findHead(outlines.get(ch.pics.find((q) => q.palette === palettes[0] && q.pose === p.pose)), tall)
        const side = h.side * fixes.reduce((t, f) => t * (f.scale ?? 1), 1)
        // Zoomed about the square's middle.
        const hx = h.x + sum('dx') * h.side - (side - h.side) / 2
        const hy = h.y + sum('dy') * h.side - (side - h.side) / 2
        // Out past the canvas's edge if need be: transparency there, rather than the head off centre.
        const L = Math.round(hx * o.k), T = Math.round(hy * o.k), S = Math.round(side * o.k)
        const ext = { top: Math.max(0, -T), left: Math.max(0, -L), bottom: Math.max(0, T + S - o.H), right: Math.max(0, L + S - o.W) }
        let cut = src()
        if (ext.top || ext.left || ext.bottom || ext.right) {
          const big = await src().extend({ ...ext, background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true })
          cut = sharp(big.data, { raw: { width: big.info.width, height: big.info.height, channels: 4 } })
        }
        const headBuf = await cut.extract({ left: L + ext.left, top: T + ext.top, width: S, height: S })
          .resize(HEAD_PX, HEAD_PX, { kernel: 'lanczos3' }).png().toBuffer()
        await sharp(headBuf).webp({ quality: Q, alphaQuality: 100, effort: 5, smartSubsample: true }).toFile(join(dir, `${p.pose}-head.webp`))
        heads.set(p, headBuf)
      })
      for (const p of ch.pics) sheet.push({ key: `${ch.id}/${p.palette}/${p.pose}`, buf: heads.get(p) })
      // Where the standing body is in the figure, as fractions of it: its height (stand), the gap under its feet
      // (foot) and its middle across (mid). The figure is every pose's outline together, so raised arms or a cane
      // make it bigger than the body.
      const nb = neutral.box, k = any.k
      const entry = {
        id: ch.id,
        name: NAMES[ch.id] ?? ch.name ?? ch.id,
        palettes: palettes.map((slug) => ({ slug, label: labels[slug] })),
        aspect: +(crop.width / crop.height).toFixed(4),
        height: HEIGHTS[ch.id] ?? 0.95,
        stand: +(((nb.y1 + 1 - nb.y0) * k) / crop.height).toFixed(4),
        foot: +(Math.max(0, crop.top + crop.height - (nb.y1 + 1) * k) / crop.height).toFixed(4),
        mid: +((((nb.x0 + nb.x1 + 1) / 2) * k - crop.left) / crop.width).toFixed(4),
      }
      catalog.characters = catalog.characters.filter((c) => c.id !== ch.id).concat(entry).sort((a, b) => a.id.localeCompare(b.id))
      console.log(`${ch.id} ${entry.name}: ${palettes.length} palettes, ${ch.pics.length} pictures, figure ${crop.width}x${crop.height}`)
    }
    catalog.poses = POSES
    mkdirSync(dirname(CATALOG), { recursive: true })
    writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n')

    // The head crops on one sheet, light and dark rows, to check by eye.
    if (sheet.length) {
      const cell = 128, cols = 12, rows = Math.ceil(sheet.length / cols)
      const tiles = await Promise.all(sheet.map(async (s, i) => ({
        input: await sharp(s.buf).resize(cell - 8, cell - 8).toBuffer(),
        left: (i % cols) * cell + 4, top: Math.floor(i / cols) * cell + 4,
      })))
      const bgs = tiles.map((t, i) => ({
        input: { create: { width: cell, height: cell, channels: 4, background: i % 2 ? '#2b2b30' : '#ece8e1' } },
        left: t.left - 4, top: t.top - 4,
      }))
      const out = process.env.CHARACTERS_SHEET ?? join(tmpdir(), 'characters-heads.png')
      await sharp({ create: { width: cols * cell, height: rows * cell, channels: 4, background: '#888' } })
        .composite([...bgs.map((b) => ({ ...b, input: b.input })), ...tiles]).png().toFile(out)
      console.log(`head crops to check: ${out}`)
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1) })
