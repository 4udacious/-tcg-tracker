/*
 * How a character (parts.ts) becomes a picture, from the drawn parts in public/avatar/parts/ (the artist's files,
 * listed in layers.json; art/avatar/ has their spec). Shared by the server, which stacks them with sharp for
 * /api/avatar/<member> (compose.server.ts), and the studio, which stacks them on a canvas as you pick (Studio.tsx),
 * so both draw the same character.
 *
 * Every part is a full 1024 × 1536 canvas, so the layers stack without moving. A part that comes in the member's
 * colours is drawn in greys (the ramp below) and recoloured here; everything else is drawn in its own colours.
 * Which layers, in which order, is the manifest's: its stages, back to front, with two choices made from the
 * character: the hair pressed flat under a covering hat (every hat but the headband), and the cape's clasp drawn
 * over the top while the cape itself hangs behind.
 *
 * Backgrounds are ours, drawn as SVG at the picture's size.
 */
import manifest from './layers.json'
import { CLOTH, EYES, HAIR, SKIN, normalize, type AvatarConfig, type ColorSlot } from './parts'

export const CANVAS = { w: manifest.canvas.width, h: manifest.canvas.height }

/** A region of the canvas. */
export interface Box { x: number; y: number; w: number; h: number }

/** The round picture: head and shoulders, square (the artist's registration). */
export const BUST: Box = { x: manifest.bust.x, y: manifest.bust.y, w: manifest.bust.size, h: manifest.bust.size }
/** Head to toe. */
export const FULL: Box = { x: 0, y: 0, w: CANVAS.w, h: CANVAS.h }

/** Close-ups the studio's part tiles show, by slot: a face for the face's features, the feet for shoes and so on. */
export const TILE: Record<string, Box> = {
  face: { x: 322, y: 160, w: 380, h: 380 }, eyes: { x: 392, y: 250, w: 240, h: 240 }, brows: { x: 392, y: 240, w: 240, h: 240 },
  mouth: { x: 392, y: 280, w: 240, h: 240 }, cheeks: { x: 372, y: 230, w: 280, h: 280 }, facial: { x: 362, y: 230, w: 300, h: 300 },
  glasses: { x: 372, y: 210, w: 280, h: 280 }, hair: { x: 252, y: 70, w: 520, h: 520 }, hat: { x: 272, y: 60, w: 480, h: 480 },
  top: { x: 192, y: 380, w: 640, h: 640 }, bottom: { x: 212, y: 700, w: 600, h: 600 }, shoes: { x: 302, y: 1140, w: 420, h: 420 },
  acc: { x: 192, y: 300, w: 640, h: 640 }, pin: { x: 352, y: 420, w: 320, h: 320 }, back: { x: 112, y: 360, w: 800, h: 800 },
  bg: BUST, hairSpecial: BUST,
}

type Part = (typeof manifest.parts)[number]
const PART = new Map<string, Part>(manifest.parts.map((p) => [`${p.slot}:${p.id}`, p]))

/** Where a layer's colour comes from: one of the character's colours, or a shop hair colour. */
export type Tint = { kind: 'solid'; hex: string; ramp: Ramp } | { kind: 'special'; id: 'holo' | 'gold' }
type Ramp = 'skin' | 'hair' | 'cloth' | 'eyes'
/** `clip`: another layer whose shape this one is cut to (stubble to the face, so it never runs past the jaw). */
export interface Layer { path: string; tint: Tint | null; clip?: string }

/** Hats the hair is pressed flat under. */
export const covering = (c: AvatarConfig) => c.hat !== 'none' && c.hat !== 'headband'

const SPECIAL_SOLID: Record<string, string> = { holo: '#b08ad8', gold: '#d9a93a' }

export function tintFor(c: AvatarConfig, slot: string, key: string | undefined): Tint | null {
  if (!key) return null
  if (key === 'hairColor' && c.hairSpecial !== 'none') {
    // The hair itself in the gradient; brows and facial hair in a plain colour beside it.
    if (slot === 'hair') return { kind: 'special', id: c.hairSpecial as 'holo' | 'gold' }
    return { kind: 'solid', hex: SPECIAL_SOLID[c.hairSpecial] ?? HAIR[c.hairColor], ramp: 'hair' }
  }
  const i = c[key as ColorSlot] as number
  switch (key) {
    case 'skin': return { kind: 'solid', hex: SKIN[i], ramp: 'skin' }
    case 'hairColor': return { kind: 'solid', hex: HAIR[i], ramp: 'hair' }
    case 'eyeColor': return { kind: 'solid', hex: EYES[i], ramp: 'eyes' }
    default: return { kind: 'solid', hex: CLOTH[i] ?? CLOTH[0], ramp: 'cloth' }
  }
}

/** The part in a slot, if it's drawn (nothing for 'none', bald, and anything not in the manifest). */
function partOf(c: AvatarConfig, slot: string): Part | undefined {
  if (slot === 'body') return PART.get('body:base')
  const id = (c as unknown as Record<string, unknown>)[slot]
  return typeof id === 'string' ? PART.get(`${slot}:${id}`) : undefined
}

/** Which of a part's layers a stage draws. */
function stageLayers(stage: string, p: Part, c: AvatarConfig): string[] {
  const L = p.layers
  switch (stage) {
    case 'back': return L.filter((l) => !l.startsWith('front_'))
    case 'back_front': return L.filter((l) => l.startsWith('front_'))
    case 'hair_back': {
      const alt = covering(c) && L.includes('back_hat_fill') && L.includes('back_hat_line')
      return alt ? L.filter((l) => l.startsWith('back_hat_')) : L.filter((l) => l.startsWith('back_') && !l.startsWith('back_hat_'))
    }
    case 'hair': return covering(c) ? L.filter((l) => l.startsWith('front_hat_')) : L.filter((l) => l.startsWith('front_') && !l.startsWith('front_hat_'))
    case 'acc_back': return L.filter((l) => l.startsWith('back_'))
    default: return L.filter((l) => !l.startsWith('back_'))
  }
}

const STAGE_SLOT: Record<string, string> = { back_front: 'back', hair_back: 'hair', acc_back: 'acc' }

/** The character's colours a part is drawn in (a hat in the hat colour, a jacket in two), for the studio. */
export function colorsUsed(slot: string, id: string): string[] {
  const p = PART.get(`${slot}:${id}`)
  return p ? [...new Set(Object.values(p.tint as Record<string, string>))] : []
}

/** One stage's layers for a character (the manifest's stage names: 'hair_back', 'face', 'hat'...). */
export function stageItems(stage: string, c: AvatarConfig): Layer[] {
  const slot = STAGE_SLOT[stage] ?? stage
  const p = partOf(c, slot)
  if (!p) return []
  return stageLayers(stage, p, c).map((l) => {
    const layer: Layer = { path: `${p.slot}/${p.id}/${l}.png`, tint: tintFor(c, p.slot, (p.tint as Record<string, string>)[l]) }
    if (p.slot === 'facial' && p.id === 'stubble' && PART.has(`face:${c.face}`)) layer.clip = `face/${c.face}/fill.png`
    return layer
  })
}

/** The layers to stack for a character, back to front, each with what colours it. */
export function layersFor(raw: unknown): Layer[] {
  const c = normalize(raw)
  const stages = [...manifest.order].sort((a, b) => (manifest.z as Record<string, number>)[a] - (manifest.z as Record<string, number>)[b])
  return stages.flatMap((stage) => stageItems(stage, c))
}

/* ───────────── colour ───────────── */

type RGB = [number, number, number]
const rgb = (hex: string): RGB => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Shadows lean cool (a dusky violet), skin's lean warm (a rosy brown), as painted shadows do. */
const SHADE: Record<Ramp, { to: RGB; amt: number; hi: number }> = {
  cloth: { to: [40, 30, 70], amt: 0.3, hi: 0.32 },
  hair: { to: [30, 20, 50], amt: 0.36, hi: 0.36 },
  eyes: { to: [20, 15, 35], amt: 0.4, hi: 0.4 },
  skin: { to: [150, 70, 85], amt: 0.26, hi: 0.3 },
}

/** The grey ramp the parts are drawn in: shadow, base, highlight. */
const G_SHADOW = parseInt(manifest.ramp.shadow.slice(1, 3), 16)
const G_BASE = parseInt(manifest.ramp.base.slice(1, 3), 16)
const G_HI = parseInt(manifest.ramp.highlight.slice(1, 3), 16)

function rampOf(base: RGB, ramp: Ramp): [RGB, RGB, RGB] {
  const s = SHADE[ramp]
  return [mix(base, s.to, s.amt), base, mix(base, [255, 255, 255], s.hi)]
}

/** A grey (0-255) as a colour on the ramp from `base`. */
function shade(g: number, r: [RGB, RGB, RGB]): RGB {
  if (g <= G_SHADOW) return r[0]
  if (g <= G_BASE) return mix(r[0], r[1], (g - G_SHADOW) / (G_BASE - G_SHADOW))
  if (g <= G_HI) return mix(r[1], r[2], (g - G_BASE) / (G_HI - G_BASE))
  return r[2]
}

const lutCache = new Map<string, Uint8Array>()
function lut(hex: string, ramp: Ramp): Uint8Array {
  const k = `${hex}:${ramp}`
  let t = lutCache.get(k)
  if (!t) {
    t = new Uint8Array(768)
    const r = rampOf(rgb(hex), ramp)
    for (let g = 0; g < 256; g++) { const c = shade(g, r); t[g * 3] = c[0]; t[g * 3 + 1] = c[1]; t[g * 3 + 2] = c[2] }
    lutCache.set(k, t)
  }
  return t
}

const HOLO = ['#ff7ab6', '#ffd677', '#78f0c8', '#7aaaff', '#c87aff'].map(rgb)
const GOLD = ['#fff0a0', '#f0c544', '#c8961e'].map(rgb)
function along(stops: RGB[], t: number): RGB {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  return mix(stops[i], stops[i + 1], x - i)
}

/**
 * Recolour a layer's pixels in place (RGBA, `w` × `h`, showing `box` of the canvas). Transparent pixels are left
 * alone; the rest keep their alpha.
 */
export function tintPixels(px: Uint8Array | Uint8ClampedArray, w: number, h: number, box: Box, tint: Tint) {
  if (tint.kind === 'solid') {
    const t = lut(tint.hex, tint.ramp)
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue
      const g = px[i] * 3
      px[i] = t[g]; px[i + 1] = t[g + 1]; px[i + 2] = t[g + 2]
    }
    return
  }
  // Holo runs corner to corner across the hair; gold runs top to bottom, light to deep.
  const sx = box.w / w, sy = box.h / h
  for (let y = 0; y < h; y++) {
    const cy = box.y + (y + 0.5) * sy
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (!px[i + 3]) continue
      const cx = box.x + (x + 0.5) * sx
      const base = tint.id === 'holo' ? along(HOLO, ((cx - 280) + (cy - 80)) / 1000) : along(GOLD, (cy - 120) / 620)
      const c = shade(px[i], rampOf(base, 'hair'))
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]
    }
  }
}

/* ───────────── backgrounds ───────────── */

/**
 * The background, as an SVG `w` × `h`: a colour from the palette with dots, stripes or a soft glow, or one of the
 * shop's (a starry night, a sunset, holo foil). `full`: head to toe, with a shadow on the ground.
 */
export function backgroundSvg(raw: unknown, w: number, h: number, full = false): string {
  const c = normalize(raw)
  const u = w / (full ? 200 : 112)   // the patterns' scale, so they look the same at every size
  const col = CLOTH[c.bgColor] ?? CLOTH[6]
  const rect = (fill: string) => `<rect width="${w}" height="${h}" fill="${fill}"/>`
  let body: string
  switch (c.bg) {
    case 'dots': body = rect(col) + `<pattern id="p" width="${14 * u}" height="${14 * u}" patternUnits="userSpaceOnUse"><circle cx="${3.5 * u}" cy="${3.5 * u}" r="${2 * u}" fill="#fff" opacity=".28"/><circle cx="${10.5 * u}" cy="${10.5 * u}" r="${2 * u}" fill="#fff" opacity=".28"/></pattern>` + rect('url(#p)'); break
    case 'stripes': body = rect(col) + `<pattern id="p" width="${16 * u}" height="${16 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="${8 * u}" height="${16 * u}" fill="#fff" opacity=".18"/></pattern>` + rect('url(#p)'); break
    case 'stars': body = rect('#1b1f4a') + `<pattern id="p" width="${36 * u}" height="${36 * u}" patternUnits="userSpaceOnUse"><circle cx="${5 * u}" cy="${7 * u}" r="${1 * u}" fill="#fff"/><circle cx="${24 * u}" cy="${16 * u}" r="${1.4 * u}" fill="#fff" opacity=".8"/><circle cx="${12 * u}" cy="${29 * u}" r="${0.9 * u}" fill="#fff" opacity=".7"/><path d="M${30 * u},${27 * u} l${1.2 * u},${2.6 * u} ${2.6 * u},${1.2 * u} ${-2.6 * u},${1.2 * u} ${-1.2 * u},${2.6 * u} ${-1.2 * u},${-2.6 * u} ${-2.6 * u},${-1.2 * u} ${2.6 * u},${-1.2 * u} Z" fill="#ffe79a"/></pattern>` + rect('url(#p)'); break
    case 'sunset': body = `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a76"/><stop offset=".55" stop-color="#ff6f91"/><stop offset="1" stop-color="#7a4cc4"/></linearGradient>` + rect('url(#g)')
      + `<circle cx="${w * 0.5}" cy="${h * 0.6}" r="${w * 0.22}" fill="#ffe08a" opacity=".5"/>`; break
    case 'holo': body = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad0"/><stop offset=".25" stop-color="#ffe59a"/><stop offset=".5" stop-color="#9affd8"/><stop offset=".75" stop-color="#9ac4ff"/><stop offset="1" stop-color="#d49aff"/></linearGradient>` + rect('url(#g)')
      + `<pattern id="p" width="${22 * u}" height="${22 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${3 * u}" height="${22 * u}" fill="#fff" opacity=".35"/></pattern>` + rect('url(#p)'); break
    default: body = rect(col) + `<circle cx="${w * 0.5}" cy="${h * (full ? 0.3 : 0.34)}" r="${w * 0.42}" fill="#fff" opacity=".12"/>`
  }
  if (full) body += `<ellipse cx="${w / 2}" cy="${h * (1446 / 1536)}" rx="${w * 0.2}" ry="${w * 0.025}" fill="#000" opacity=".16"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
}

/** A short, stable fingerprint of what a picture shows, for caching it. */
export function avatarKey(raw: unknown): string {
  const c = normalize(raw)
  const s = JSON.stringify(c)
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return `${ART_VERSION}-${(h >>> 0).toString(36)}`
}

/** Bump when the parts are redrawn, so pictures made from the old ones aren't served from a cache. */
export const ART_VERSION = 'v32'
