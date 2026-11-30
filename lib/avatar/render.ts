/*
 * Draws a member's character (parts.ts) as SVG, in the manner of the official trainer art of the handheld games: a
 * slim, anime-proportioned trainer about four and a half heads tall, standing square to you. Thin dark line art,
 * flat base colours with one hard-edged shadow tone (light from the top left), a sharp highlight in the hair, tall
 * glossy eyes, hair in pointed locks. Original characters, built from parts; no existing character's design.
 *
 * 200 × 300, head to toe; crop 'bust' is the head and shoulders, square, for round pictures. Drawn back to front:
 * background, cape, the hair behind the head, legs, shoes, arms, the neck, the top, what's worn over it, the head,
 * the face, the hair in front, glasses, the hat.
 *
 * A pure function of the config, so the studio's preview and the picture served at /api/avatar/<member> are the
 * same character. Nothing in a config reaches the SVG but palette colours and our own shapes (normalize() maps
 * anything unknown to the default), so it's safe inline.
 */
import { CLOTH, EYES, HAIR, SKIN, normalize, type AvatarConfig } from './parts'

const LINE = '#2b2230'   // the line art
const LW = 1.9           // outer line weight
const IW = 1.15          // inner detail lines

function mix(hex: string, to: [number, number, number], amt: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (s: number, t: number) => Math.round(((n >> s) & 255) * (1 - amt) + t * amt)
  return `#${[ch(16, to[0]), ch(8, to[1]), ch(0, to[2])].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
/** The cel shadow: darker, nudged toward a cool violet, as painted shadows are. */
const shadow = (hex: string, amt = 0.26) => mix(hex, [40, 30, 70], amt)
const light = (hex: string, amt = 0.35) => mix(hex, [255, 255, 255], amt)

type Pt = [number, number]

/** The drawing, with its own ids for clip paths and gradients. */
class Ink {
  out: string[] = []
  defs: string[] = []
  n = 0
  constructor(public uid: string) {}
  id(tag: string) { return `${this.uid}-${tag}${this.n++}` }
  raw(s: string) { this.out.push(s) }
  /** A filled, outlined shape; `shade` is drawn inside it (clipped), in the shadow tone; `hi` likewise in a highlight. */
  shape(d: string, fill: string, o: { shade?: string; shadeFill?: string; hi?: string; hiFill?: string; line?: number; noLine?: boolean; extra?: string } = {}) {
    this.out.push(`<path d="${d}" fill="${fill}"${o.extra ?? ''}/>`)
    if (o.shade || o.hi) {
      const cid = this.id('c')
      this.defs.push(`<clipPath id="${cid}"><path d="${d}"/></clipPath>`)
      this.out.push(`<g clip-path="url(#${cid})">`
        + (o.shade ? `<path d="${o.shade}" fill="${o.shadeFill ?? shadow(fill)}"/>` : '')
        + (o.hi ? `<path d="${o.hi}" fill="${o.hiFill ?? light(fill)}"/>` : '') + '</g>')
    }
    if (!o.noLine) this.out.push(`<path d="${d}" fill="none" stroke="${LINE}" stroke-width="${o.line ?? LW}" stroke-linejoin="round"/>`)
  }
  line(d: string, color = LINE, w = IW, extra = '') {
    this.out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`)
  }
  fill(d: string, color: string, extra = '') { this.out.push(`<path d="${d}" fill="${color}"${extra}/>`) }
}

/** A tapered limb along `pts`, half-widths `hw` at each: its outline as a path (rounded at both ends). `from`/`to` take a band of it instead. */
function limb(pts: Pt[], hw: number[], from = 1, to = -1): string {
  const norm = (i: number): Pt => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
    return [-dy / l, dx / l]
  }
  const side = (f: number) => pts.map((p, i) => { const n = norm(i); return [p[0] + n[0] * hw[i] * f, p[1] + n[1] * hw[i] * f] as Pt })
  const L = side(from), R = side(to).reverse()
  const f = (p: Pt) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`
  const last = pts[pts.length - 1], prev = pts[pts.length - 2], first = pts[0], second = pts[1]
  const dir = (a: Pt, b: Pt): Pt => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] }
  const de = dir(prev, last), ds = dir(second, first)
  const capEnd: Pt = [last[0] + de[0] * hw[hw.length - 1] * 1.1, last[1] + de[1] * hw[hw.length - 1] * 1.1]
  const capStart: Pt = [first[0] + ds[0] * hw[0] * 0.9, first[1] + ds[1] * hw[0] * 0.9]
  const round = from === 1 && to === -1
  return `M${f(L[0])} ` + L.slice(1).map((p) => `L${f(p)}`).join(' ')
    + (round ? ` Q${f(capEnd)} ${f(R[0])} ` : ` L${f(R[0])} `) + R.slice(1).map((p) => `L${f(p)}`).join(' ')
    + (round ? ` Q${f(capStart)} ${f(L[0])} Z` : ' Z')
}
/** Mirror a path's x about the middle (for the right side, drawn from the left's numbers). Absolute coordinates only. */
function mirror(d: string): string {
  return d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => `${(200 - Number(x)).toFixed(1)},${y}`)
}

/* ───────────── the body ───────────── */

const ARM_L: Pt[] = [[76, 107], [70, 140], [66, 174]]
const ARM_HW = [7.2, 6, 5]
const LEG_L: Pt[] = [[90, 160], [89, 216], [89, 268]]
const LEG_HW = [10.5, 8, 6.2]
const TORSO = 'M77,101 C88,97 112,97 123,101 C129,104 131,110 131,119 L128,160 C118,165 82,165 72,160 L69,119 C69,110 71,104 77,101 Z'
const TORSO_SHADE = 'M108,96 L140,96 L140,170 L112,170 C118,150 119,122 108,96 Z M69,124 C76,128 80,132 82,140 L69,140 Z'
const HAND_L = 'M60.5,173 C58,180 59,188 64,191 C68,193 72,190 72.5,185 L73,178 C74,175 72,172 70,172 Z'

function arm(ink: Ink, skin: string, sleeve: string | null, length: 'short' | 'long' | 'none', cuff?: string) {
  for (const right of [false, true]) {
    const m = (d: string) => (right ? mirror(d) : d)
    ink.shape(m(limb(ARM_L, ARM_HW)), skin, { shade: m(limb(ARM_L, ARM_HW, -0.15, -1.2)) })
    ink.shape(m(HAND_L), skin, { shade: m('M66,170 L76,170 L76,194 L67,194 C70,188 70,180 66,170 Z'), line: 1.6 })
    ink.line(m('M64,184 L67,186'), shadow(skin, 0.45), 1)
    if (sleeve && length !== 'none') {
      const pts: Pt[] = length === 'short' ? [ARM_L[0], [72.8, 126]] : [ARM_L[0], ARM_L[1], [66.6, 168]]
      const hw = length === 'short' ? [8.4, 7.6] : [8.2, 7.2, 6.4]
      ink.shape(m(limb(pts, hw)), sleeve, { shade: m(limb(pts, hw, -0.1, -1.3)) })
      const end = pts[pts.length - 1], w = hw[hw.length - 1]
      if (cuff) ink.shape(m(`M${end[0] - w},${end[1] - 4} L${end[0] + w},${end[1] - 4} L${end[0] + w},${end[1] + 1} L${end[0] - w},${end[1] + 1} Z`), cuff, { line: 1.3 })
      if (length === 'long') ink.line(m('M68,140 Q72,143 76,140'), shadow(sleeve, 0.45), 1)
    }
  }
}

function legs(ink: Ink, c: AvatarConfig, skin: string) {
  const col = CLOTH[c.bottomColor]
  const legShape = (pts: Pt[], hw: number[], fill: string, right: boolean) => {
    const m = (d: string) => (right ? mirror(d) : d)
    ink.shape(m(limb(pts, hw)), fill, { shade: m(limb(pts, hw, -0.1, -1.3)) })
  }
  const waist = () => ink.shape('M73,152 L127,152 L127.5,168 L72.5,168 Z', col, { shade: 'M108,150 L130,150 L130,170 L112,170 Z', line: 1.6 })
  switch (c.bottom) {
    case 'shorts':
      for (const r of [false, true]) legShape(LEG_L, LEG_HW, skin, r)
      for (const r of [false, true]) legShape([[90, 158], [89.6, 206]], [12.5, 11], col, r)
      ink.shape('M73,152 L127,152 L127.5,170 L72.5,170 Z', col, { shade: 'M108,150 L130,150 L130,172 L112,172 Z', line: 1.6 })
      ink.line('M100,156 L100,178', shadow(col, 0.4), IW)
      break
    case 'skirt':
      for (const r of [false, true]) legShape(LEG_L, LEG_HW, skin, r)
      ink.shape('M74,152 L126,152 L136,206 Q100,214 64,206 Z', col, { shade: 'M104,150 L140,150 L140,214 L110,214 Z' })
      ink.line('M88,160 L82,206 M100,160 L100,210 M112,160 L118,206', shadow(col, 0.4), IW)
      break
    case 'joggers':
      for (const r of [false, true]) legShape(LEG_L, [12, 10, 8.4], col, r)
      waist()
      for (const r of [false, true]) ink.shape(r ? mirror('M81,258 L97,258 L97,266 L81,266 Z') : 'M81,258 L97,258 L97,266 L81,266 Z', shadow(col, 0.2), { line: 1.3 })
      ink.line('M96,156 L95,166 M104,156 L105,166', light(col, 0.55), 1.2)
      break
    default:   // jeans
      for (const r of [false, true]) legShape(LEG_L, [12, 10, 8.6], col, r)
      waist()
      ink.line('M84,170 L84,262 M116,170 L116,262', shadow(col, 0.35), 0.9)
      ink.line('M80,258 L98,258 M102,258 L120,258', light(col, 0.4), 1.4)
      ink.line('M77,157 Q84,160 90,157', shadow(col, 0.35), 1)
  }
}

function shoes(ink: Ink, c: AvatarConfig) {
  const col = c.shoes === 'boots' ? '#6b4428' : CLOTH[c.shoeColor]
  for (const right of [false, true]) {
    const m = (d: string) => (right ? mirror(d) : d)
    if (c.shoes === 'boots') {
      ink.shape(m('M80,252 L98,252 L99,282 C99,288 95,291 88,291 L76,291 C72,291 71,286 74,282 Z'), col, { shade: m('M92,250 L102,250 L102,292 L90,292 Z') })
      ink.line(m('M76,283 L99,283'), '#3d2616', 2)
      continue
    }
    const t = c.shoes === 'hightops' ? 256 : 264
    ink.shape(m(`M81,${t} C82,${t - 3} 97,${t - 3} 98,${t + 1} L100,281 C100,287 96,290 88,290 L77,290 C72,290 71,285 74,281 Z`), col,
      { shade: m(`M93,${t - 4} L104,${t - 4} L104,292 L92,292 C96,284 96,272 93,${t - 4} Z`) })
    ink.shape(m('M72.5,284 L100.5,284 L100.5,291 L72.5,291 Z'), '#f6f5f2', { line: 1.4 })
    ink.line(m(`M84,${t + 4} L94,${t + 3} M85,${t + 8} L95,${t + 7}`), light(col, 0.6), 1.3)
    if (c.shoes === 'hightops') ink.shape(m('M77.9,262 A2.6,2.6 0 1,0 83.1,262 A2.6,2.6 0 1,0 77.9,262 Z'), '#f6f5f2', { line: 1 })
  }
}

function neck(ink: Ink, skin: string) {
  ink.shape('M94,84 L94,103 L106,103 L106,84 Z', skin, { shade: 'M93,84 L107,84 L107,94 Q100,99 93,93 Z' })
}

function top(ink: Ink, c: AvatarConfig, skin: string) {
  const col = CLOTH[c.topColor], col2 = CLOTH[c.top2Color]
  const torso = (fill: string, d = TORSO) => ink.shape(d, fill, { shade: TORSO_SHADE })
  const folds = (f: string) => ink.line('M84,148 Q90,152 96,149 M108,128 Q112,132 116,130', shadow(f, 0.4), IW)
  switch (c.top) {
    case 'tank':
      arm(ink, skin, null, 'none')
      torso(col, 'M83,100 C88,99 112,99 117,100 C121,108 126,112 129,120 L128,160 C118,165 82,165 72,160 L71,120 C74,112 79,108 83,100 Z')
      ink.shape('M89,100 Q100,116 111,100 Z', skin, { line: 1.5 })
      folds(col)
      break
    case 'hoodie':
      arm(ink, skin, col, 'long', shadow(col, 0.12))
      torso(col)
      ink.shape('M84,100 Q100,116 116,100 Q112,93 100,93 Q88,93 84,100 Z', shadow(col, 0.12), { shade: 'M100,90 L120,90 L120,112 L100,112 Z' })
      ink.line('M96,106 L95,124 M104,106 L105,124', light(col, 0.6), 1.3)
      ink.shape('M84,136 L116,136 L119,154 L81,154 Z', col, { shade: 'M104,134 L122,134 L122,156 L108,156 Z', line: 1.5 })
      ink.shape('M70,156 L130,156 L129,162 C118,166 82,166 71,162 Z', shadow(col, 0.1), { line: 1.4 })
      break
    case 'jacket':
      arm(ink, skin, col, 'long', shadow(col, 0.1))
      torso(col2)
      for (const r of [false, true]) {
        const m = (d: string) => (r ? mirror(d) : d)
        ink.shape(m('M77,101 C84,98 90,98 93,99 L97,104 L96,162 C88,164 79,163 72,160 L69,119 C69,110 71,104 77,101 Z'), col,
          { shade: r ? 'M100,96 L140,96 L140,170 L106,170 C114,150 112,120 100,96 Z' : 'M88,120 L98,120 L98,166 L90,166 Z' })
        ink.shape(m('M93,99 L97,104 L91,122 L84,104 Z'), shadow(col, 0.12), { line: 1.4 })
      }
      ink.line('M92,102 Q100,110 108,102', shadow(col2, 0.3), 1.2)
      break
    case 'varsity':
      arm(ink, skin, col2, 'long', col)
      torso(col)
      ink.shape('M86,99 Q100,110 114,99 L116,104 Q100,117 84,104 Z', col2, { line: 1.4 })
      ink.line('M87,102 Q100,112 113,102', col, 1.1)
      ink.shape('M71,153 L129,153 L128.6,160 C118,165 82,165 71.4,160 Z', col2, { line: 1.4 })
      ink.line('M100,112 L100,152', shadow(col, 0.35), IW)
      ink.shape('M74,120 A6,6 0 1,0 86,120 A6,6 0 1,0 74,120 Z', col2, { line: 1.4 })
      ink.raw(`<text x="80" y="123.4" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="8.5" fill="${col}">W</text>`)
      break
    case 'sweater':
      arm(ink, skin, col, 'long', shadow(col, 0.12))
      torso(col)
      ink.shape('M70,124 L130,124 L130,133 L70,133 Z', col2, { shade: 'M112,122 L132,122 L132,135 L114,135 Z', line: 1.2 })
      ink.shape('M87,99 Q100,109 113,99 L115,103 Q100,115 85,103 Z', shadow(col, 0.14), { line: 1.4 })
      ink.line('M71,157 L129,157', shadow(col, 0.3), 2.4)
      break
    case 'track':
      arm(ink, skin, col, 'long', '#f4f4f2')
      for (const r of [false, true]) ink.line(r ? mirror('M75,110 L69,140 L67,166') : 'M75,110 L69,140 L67,166', '#f4f4f2', 2)
      torso(col)
      ink.line('M100,104 L100,160', '#f4f4f2', 1.6)
      ink.line('M72,112 L70,158 M128,112 L130,158', '#f4f4f2', 2.2)
      ink.shape('M88,99 L100,106 L112,99 L113,104 L100,112 L87,104 Z', shadow(col, 0.1), { line: 1.4 })
      break
    default:   // tee
      arm(ink, skin, col, 'short')
      torso(col)
      ink.line('M90,100 Q100,109 110,100', shadow(col, 0.4), 2)
      folds(col)
  }
}

/* ───────────── what's worn over it ───────────── */

function cape(ink: Ink, c: AvatarConfig) {
  if (c.back !== 'cape') return
  ink.shape('M78,102 C60,140 54,200 56,248 Q100,258 144,248 C146,200 140,140 122,102 Z', '#c21f33', { shade: 'M100,96 L150,96 L150,260 L112,260 C120,200 116,140 100,96 Z' })
  ink.line('M60,242 Q100,252 140,242', '#e8b93a', 3)
}

function backpackBehind(ink: Ink, c: AvatarConfig) {
  if (c.acc !== 'backpack') return
  ink.shape('M64,112 Q64,104 72,104 L128,104 Q136,104 136,112 L136,150 Q136,156 130,156 L70,156 Q64,156 64,150 Z', shadow(CLOTH[c.accColor], 0.1), { shade: 'M110,100 L140,100 L140,160 L116,160 Z' })
}

function worn(ink: Ink, c: AvatarConfig) {
  const col = CLOTH[c.accColor]
  switch (c.acc) {
    case 'backpack':
      for (const r of [false, true]) {
        const m = (d: string) => (r ? mirror(d) : d)
        ink.shape(m('M80,100 L86,100 L87,146 L81,146 Z'), col, { line: 1.4 })
        ink.shape(m('M80.5,138 L86.5,138 L86.5,142 L80.5,142 Z'), '#d8d8d8', { line: 1 })
      }
      break
    case 'crossbody':
      ink.raw(`<path d="M118,101 L82,152" stroke="${LINE}" stroke-width="7.6" stroke-linecap="round"/><path d="M118,101 L82,152" stroke="${col}" stroke-width="4.6" stroke-linecap="round"/>`)
      ink.shape('M70,148 Q70,144 74,144 L92,144 Q96,144 96,148 L96,162 Q96,165 93,165 L73,165 Q70,165 70,162 Z', col, { shade: 'M86,142 L98,142 L98,166 L88,166 Z', line: 1.5 })
      ink.line('M70,151 L96,151', shadow(col, 0.4), IW)
      break
    case 'scarf':
    case 'summit': {
      const sc = c.acc === 'summit' ? '#d4283a' : col
      ink.shape('M86,93 Q100,103 114,93 L117,101 Q100,113 83,101 Z', sc, { shade: 'M104,90 L120,90 L120,112 L106,112 Z', line: 1.5 })
      ink.shape('M103,105 L109,132 L100,134 L97,107 Z', sc, { shade: 'M104,104 L112,104 L112,136 L106,136 Z', line: 1.5 })
      if (c.acc === 'summit') ink.line('M100,131 L102,137 M103,130 L106,136 M106,129 L109,134', '#f4f4f2', 1.4)
      break
    }
    case 'headphones':
      ink.raw(`<path d="M86,100 Q100,114 114,100" fill="none" stroke="${LINE}" stroke-width="6.4"/><path d="M86,100 Q100,114 114,100" fill="none" stroke="${col}" stroke-width="3.6"/>`)
      for (const r of [false, true]) ink.shape(r ? mirror('M79,92 Q79,86 85,86 L89,86 L89,104 L85,104 Q79,104 79,98 Z') : 'M79,92 Q79,86 85,86 L89,86 L89,104 L85,104 Q79,104 79,98 Z', col, { line: 1.5 })
      break
    case 'chain':
      ink.raw('<path d="M90,100 Q100,124 110,100" fill="none" stroke="#9a6d12" stroke-width="3.2"/><path d="M90,100 Q100,124 110,100" fill="none" stroke="#f5d061" stroke-width="1.8" stroke-dasharray="2.4 1.2"/>')
      ink.shape('M96.5,113 L103.5,113 L103.5,121 L100,124 L96.5,121 Z', '#f5d061', { line: 1.2 })
      break
  }
  switch (c.pin) {
    case 'gym':
      ink.shape('M110,116 L115,113 L120,116 L120,122 L115,126 L110,122 Z', '#d9a521', { hi: 'M110,112 L115,112 L115,127 L110,127 Z', hiFill: '#f5e08a', line: 1.2 })
      break
    case 'elite':
      ink.shape('M115,111 L117,116 L122,116.5 L118,120 L119.5,125 L115,122.3 L110.5,125 L112,120 L108,116.5 L113,116 Z', '#f5d061', { line: 1.2 })
      break
    case 'defender':
      ink.shape('M110,112 L120,112 L120,119 Q120,124 115,126 Q110,124 110,119 Z', '#3d6bd6', { line: 1.2 })
      ink.line('M112.5,119 L114.5,121.5 L118,116', '#f4f4f2', 1.4)
      break
  }
}

/* ───────────── the head ───────────── */

const FACES: Record<string, string> = {
  oval: 'M100,25 C119,25 129,39 129,57 C129,69 125,78 117,84 L105,91 Q100,93.5 95,91 L83,84 C75,78 71,69 71,57 C71,39 81,25 100,25 Z',
  round: 'M100,25 C119,25 129.5,39 129.5,57 C129.5,71 125,80 116,86 C110,90 105,92 100,92 C95,92 90,90 84,86 C75,80 70.5,71 70.5,57 C70.5,39 81,25 100,25 Z',
  square: 'M100,25 C120,25 130,39 130,57 C130,69 128,78 122,84 L108,90 Q100,92.5 92,90 L78,84 C72,78 70,69 70,57 C70,39 80,25 100,25 Z',
}
const FACE_SHADE = 'M116,36 C127,44 131,58 128,70 C125,80 117,87 106,92 L112,92 L140,92 L140,30 Z'

function head(ink: Ink, c: AvatarConfig, skin: string) {
  const ear = 'M72,56 C66,53 63.5,60 65.5,66 C67,71 70,72.5 73.5,71'
  ink.shape(ear, skin, { line: 1.6 })
  ink.shape(mirror(ear), skin, { shade: mirror('M60,50 L69,50 L69,76 L60,76 Z'), line: 1.6 })
  ink.line('M69,60 Q67,63 69,67', shadow(skin, 0.4), 1)
  ink.line(mirror('M69,60 Q67,63 69,67'), shadow(skin, 0.4), 1)
  ink.shape(FACES[c.face] ?? FACES.oval, skin, { shade: FACE_SHADE })
  // Under the fringe: a band of shadow across the forehead (the hair casts it).
  if (c.hair !== 'bald' && c.hair !== 'buzz') ink.fill('M73,44 Q100,38 127,44 L127,50 Q100,46 73,50 Z', shadow(skin, 0.18), ' opacity=".55"')
  ink.line('M100.5,70 L102,73.6 L100,74.2', shadow(skin, 0.5), 1.1)
}

function eyes(ink: Ink, c: AvatarConfig, skin: string) {
  const iris = EYES[c.eyeColor]
  // x, and which way the outer corner lies (the left eye's is to the left).
  const pos: [number, number][] = [[89.5, -1], [110.5, 1]]
  const almond = (x: number, o: number, w: number) => `M${x + o * w},63 Q${x},56.5 ${x - o * w},61.5 L${x - o * (w - 0.6)},66 Q${x},69.5 ${x + o * (w - 0.8)},66.2 Z`
  const open = (x: number, o: number, big = false) => {
    const w = big ? 7.2 : 6.6, ry = big ? 5.6 : 5, rx = big ? 4.1 : 3.7
    // The white, the iris (darker under the lid), the pupil, the shine; the lash line over it, heavier at the outer corner.
    ink.fill(almond(x, o, w), '#fbfaf7')
    const cid = ink.id('eye')
    ink.defs.push(`<clipPath id="${cid}"><path d="${almond(x, o, w)}"/></clipPath>`)
    ink.raw(`<g clip-path="url(#${cid})"><ellipse cx="${x}" cy="64" rx="${rx}" ry="${ry}" fill="${iris}"/>`
      + `<path d="M${x - 6},57 L${x + 6},57 L${x + 6},62.6 Q${x},60.6 ${x - 6},62.6 Z" fill="${shadow(iris, 0.45)}"/>`
      + `<ellipse cx="${x}" cy="64.6" rx="${(rx * 0.48).toFixed(2)}" ry="${(ry * 0.55).toFixed(2)}" fill="#1a1420"/>`
      + `<ellipse cx="${x - o * 1.4}" cy="61.6" rx="${big ? 1.7 : 1.4}" ry="${big ? 2.1 : 1.8}" fill="#fff"/>`
      + `<circle cx="${x + o * 1.3}" cy="66.8" r="0.8" fill="#fff" opacity=".85"/></g>`)
    if (big) ink.fill(`M${x + 1.8},66 l.6,1.3 1.3,.6 -1.3,.6 -.6,1.3 -.6,-1.3 -1.3,-.6 1.3,-.6 Z`, '#fff')
    ink.line(`M${x + o * (w + 0.6)},63.4 Q${x},55.6 ${x - o * w},60.6`, LINE, 2.3)
    ink.line(`M${x + o * (w + 0.6)},63.4 l${o * 1.8},-1.4`, LINE, 1.6)
    ink.line(`M${x + o * (w - 1.6)},67.2 Q${x},69.4 ${x - o * (w - 2)},66.6`, shadow(skin, 0.45), 0.9)
  }
  const closed = (x: number) => ink.line(`M${x - 6},64.5 Q${x},59.5 ${x + 6},64.5`, LINE, 2)
  const sleepy = (x: number, o: number) => {
    ink.fill(`M${x + o * 6.6},64 L${x - o * 6.4},63.4 L${x - o * 6},66 Q${x},69 ${x + o * 6},66.4 Z`, '#fbfaf7')
    ink.raw(`<ellipse cx="${x}" cy="66" rx="3.4" ry="2.6" fill="${iris}"/><ellipse cx="${x}" cy="66.4" rx="1.6" ry="1.4" fill="#1a1420"/>`)
    ink.line(`M${x + o * 7.2},64 L${x - o * 6.8},63.2`, LINE, 2.3)
  }
  const sharp = (x: number, o: number) => {
    ink.fill(`M${x + o * 7},64.4 Q${x},58.5 ${x - o * 6.5},61 L${x - o * 6},64.8 Q${x},68 ${x + o * 6.2},65.8 Z`, '#fbfaf7')
    ink.raw(`<ellipse cx="${x - o * 0.6}" cy="63.6" rx="2.9" ry="3.6" fill="${iris}"/><ellipse cx="${x - o * 0.6}" cy="63.8" rx="1.4" ry="2" fill="#1a1420"/>`
      + `<circle cx="${x - o * 0.6 - o}" cy="62.2" r="0.9" fill="#fff"/>`)
    ink.line(`M${x + o * 8},64.6 Q${x},57.4 ${x - o * 7},59.8`, LINE, 2.4)
  }
  switch (c.eyes) {
    case 'sparkle': pos.forEach(([x, o]) => open(x, o, true)); break
    case 'happy': pos.forEach(([x]) => closed(x)); break
    case 'wink': open(89.5, -1); closed(110.5); break
    case 'sleepy': pos.forEach(([x, o]) => sleepy(x, o)); break
    case 'sharp': pos.forEach(([x, o]) => sharp(x, o)); break
    default: pos.forEach(([x, o]) => open(x, o))
  }
}

function browColor(c: AvatarConfig): string {
  if (c.hairSpecial === 'gold') return '#a87a12'
  if (c.hairSpecial === 'holo') return '#7a5ac0'
  return shadow(HAIR[c.hairColor], 0.3)
}

function brows(ink: Ink, c: AvatarConfig) {
  const col = browColor(c), w = c.brows === 'thick' ? 2.6 : 1.6
  switch (c.brows) {
    case 'angled': ink.line('M82.5,51.5 L95,55 M117.5,51.5 L105,55', col, w); break
    case 'raised': ink.line('M83,52 Q89,47 95.5,51 M117,52 Q111,47 104.5,51', col, w); break
    default: ink.line('M83,54 Q89,50.5 95.5,52.6 M117,54 Q111,50.5 104.5,52.6', col, w)
  }
}

function mouth(ink: Ink, c: AvatarConfig) {
  const inside = '#6d2531', tongue = '#ec7e8c'
  switch (c.mouth) {
    case 'grin': ink.shape('M94.5,78.5 Q100,85.5 105.5,78.5 Z', inside, { line: 1.4 }); ink.fill('M95.6,79 L104.4,79 L103.8,80.6 L96.2,80.6 Z', '#fff'); break
    case 'laugh': ink.shape('M93.5,77.5 Q100,88 106.5,77.5 Z', inside, { line: 1.4 }); ink.fill('M96,84 Q100,81 104,84 Q100,86.5 96,84 Z', tongue); break
    case 'smirk': ink.line('M96,81 Q101,82 104.6,78.4', LINE, 1.5); break
    case 'flat': ink.line('M96.5,80.4 L103.5,80.4', LINE, 1.5); break
    case 'tongue': ink.line('M95.5,79.2 Q100,82.4 104.5,79.2', LINE, 1.5); ink.shape('M98.4,80.8 Q100.4,85 102.4,80.8 Z', tongue, { line: 1 }); break
    case 'o': ink.shape('M100,77.8 C102,77.8 102.6,80 102.6,81 C102.6,82.6 101.4,83.4 100,83.4 C98.6,83.4 97.4,82.6 97.4,81 C97.4,80 98,77.8 100,77.8 Z', inside, { line: 1.3 }); break
    default: ink.line('M95.5,79.2 Q100,82.6 104.5,79.2', LINE, 1.5)
  }
}

function cheeks(ink: Ink, c: AvatarConfig, skin: string) {
  if (c.cheeks === 'blush') {
    ink.raw('<ellipse cx="84" cy="72" rx="5" ry="2.6" fill="#ff7a8e" opacity=".25"/><ellipse cx="116" cy="72" rx="5" ry="2.6" fill="#ff7a8e" opacity=".25"/>')
    for (const x of [84, 116]) ink.line(`M${x - 4},73.4 l1.6,-2.4 M${x - 1},73.4 l1.6,-2.4 M${x + 2},73.4 l1.6,-2.4`, '#e06a7c', 0.9)
  }
  if (c.cheeks === 'freckles') {
    const f = shadow(skin, 0.5)
    for (const [x, y] of [[82, 71], [85, 73], [88, 71], [118, 71], [115, 73], [112, 71]]) ink.raw(`<circle cx="${x}" cy="${y}" r=".75" fill="${f}"/>`)
  }
}

function facialHair(ink: Ink, c: AvatarConfig, hair: string) {
  const mus = () => ink.shape('M94.5,77 C97,75 99,75.6 100,76.6 C101,75.6 103,75 105.5,77 C103.5,78.6 101.4,78 100,77.6 C98.6,78 96.5,78.6 94.5,77 Z', hair, { line: 1 })
  switch (c.facial) {
    case 'stubble': ink.fill('M75,74 C78,84 88,92 100,92.6 C112,92 122,84 125,74 C120,82 112,86.5 100,87 C88,86.5 80,82 75,74 Z', hair, ' opacity=".22"'); break
    case 'mustache': mus(); break
    case 'beard':
      ink.shape('M73,68 C74,82 86,94 100,94.6 C114,94 126,82 127,68 C124,78 116,84 109,84 C105,83 103,84.2 100,84.2 C97,84.2 95,83 91,84 C84,84 76,78 73,68 Z', hair, { shade: 'M108,60 L132,60 L132,98 L104,98 C114,90 118,78 108,60 Z' })
      mus()
      break
  }
}

/* ───────────── hair ───────────── */

function hairColors(c: AvatarConfig, ink: Ink): { base: string; fill: string; dark: string; hi: string } {
  if (c.hairSpecial === 'holo') {
    const id = ink.id('holo')
    ink.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ab6"/><stop offset=".3" stop-color="#ffd677"/><stop offset=".55" stop-color="#78f0c8"/><stop offset=".8" stop-color="#7aaaff"/><stop offset="1" stop-color="#c87aff"/></linearGradient>`)
    return { base: '#9a7ad8', fill: `url(#${id})`, dark: '#6a4cb0', hi: '#ffffff' }
  }
  if (c.hairSpecial === 'gold') {
    const id = ink.id('gold')
    ink.defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset=".5" stop-color="#f0c544"/><stop offset="1" stop-color="#b8860b"/></linearGradient>`)
    return { base: '#e0b030', fill: `url(#${id})`, dark: '#9a6d12', hi: '#fff8d0' }
  }
  const base = HAIR[c.hairColor]
  return { base, fill: base, dark: shadow(base, 0.32), hi: light(base, 0.45) }
}

const HAIR_BACK: Record<string, string> = {
  bob: 'M66,60 C62,32 78,14 100,14 C122,14 138,32 134,60 L137,92 L130,88 L127,95 L120,88 L80,88 L73,95 L70,88 L63,92 Z',
  long: 'M66,58 C62,30 80,13 100,13 C120,13 138,30 134,58 L139,120 L143,150 L134,145 L131,158 L124,148 L121,110 L79,110 L76,148 L69,158 L66,145 L57,150 L61,120 Z',
  ponytail: 'M121,28 C142,30 151,50 149,80 C148,100 143,116 136,128 L135,116 L130,126 C134,108 137,92 133,74 C131,60 126,46 119,40 Z',
  afro: 'M100,6 C106,4 112,8 116,6 C124,6 130,12 134,14 C142,18 146,26 148,34 C152,42 150,50 152,58 C152,68 148,76 146,84 L54,84 C52,76 48,68 48,58 C50,50 48,42 52,34 C54,26 58,18 66,14 C70,12 76,6 84,6 C88,8 94,4 100,6 Z',
  buns: 'M66,22 A12,12 0 1,0 90,22 A12,12 0 1,0 66,22 Z M110,22 A12,12 0 1,0 134,22 A12,12 0 1,0 110,22 Z',
}
const HAIR_FRONT: Record<string, string> = {
  short: 'M68,64 C64,40 76,17 100,16 C124,17 137,38 132,64 L129,54 L127,64 L121,50 L115,59 L110,46 L103,56 L97,44 L90,56 L85,46 L79,59 L75,50 L72,62 Z',
  spiky: 'M69,66 L58,48 L70,46 L59,26 L80,32 L81,10 L96,25 L104,5 L112,25 L125,10 L125,32 L143,25 L132,46 L144,48 L132,66 L127,53 L124,63 L118,48 L111,57 L106,44 L100,55 L94,44 L89,57 L82,48 L76,63 L73,53 Z',
  sidepart: 'M68,66 C62,38 78,16 102,15 C126,16 139,36 133,62 L128,50 L124,58 C118,48 106,46 92,44 L88,57 L82,48 L76,62 L72,54 Z',
  buzz: 'M71,54 C70,34 82,21 100,21 C118,21 130,34 129,54 C124,40 114,33 100,33 C86,33 76,40 71,54 Z',
  bob: 'M69,60 C67,34 82,18 100,18 C118,18 133,34 131,60 L127,50 L124,57 L119,46 L113,51 L106,45 L100,51 L94,45 L87,51 L81,46 L76,57 L73,50 Z',
  long: 'M69,76 C63,38 80,16 100,16 C120,16 137,38 131,76 L127,60 L124,68 L119,48 L111,52 L104,44 L96,52 L89,46 L81,49 L76,68 L73,60 Z',
  ponytail: 'M68,64 C64,38 78,17 100,16 C122,17 136,38 132,64 L128,52 L125,58 L119,46 C110,50 92,50 84,44 L80,56 L75,48 L72,60 Z',
  buns: 'M68,64 C64,38 78,17 100,16 C122,17 136,38 132,64 L128,52 L125,58 L120,47 L112,51 L104,44 L97,50 L89,45 L81,49 L75,58 L72,52 Z',
  curly: 'M67,66 C60,60 61,50 66,46 C63,36 70,27 78,28 C80,18 92,14 100,19 C108,14 120,18 122,28 C130,27 137,36 134,46 C139,50 140,60 133,66 C131,58 127,54 122,54 C119,58 113,58 110,53 C106,57 100,57 97,52 C93,57 87,58 84,53 C80,56 74,56 72,52 C68,56 67,60 67,66 Z',
  afro: 'M71,56 C71,36 84,24 100,24 C116,24 129,36 129,56 C125,46 114,40 100,40 C86,40 75,46 71,56 Z',
}
/** The highlight band across each hairstyle's crown, lit from the top left; clipped to the hair. */
const HAIR_HI = 'M74,34 C84,24 104,21 118,26 L114,30 L108,27 L104,32 L98,27 L92,33 L86,28 L80,35 Z'
/** The shadow in the hair: the underside of the fringe and the right side. */
const HAIR_SHADE = 'M60,50 Q100,64 140,50 L140,80 L60,80 Z M114,14 C130,20 140,34 140,60 L120,60 C124,44 122,28 114,14 Z'

function hairBack(ink: Ink, c: AvatarConfig, h: { fill: string; dark: string }) {
  const d = HAIR_BACK[c.hair]
  if (d) ink.shape(d, h.fill, { shade: 'M104,0 L160,0 L160,170 L120,170 C130,120 126,50 104,0 Z', shadeFill: h.dark })
}

function hairFront(ink: Ink, c: AvatarConfig, h: { fill: string; dark: string; hi: string }) {
  const d = HAIR_FRONT[c.hair]
  if (!d) return
  ink.shape(d, h.fill, { shade: HAIR_SHADE, shadeFill: h.dark, hi: c.hair === 'buzz' || c.hair === 'afro' ? undefined : HAIR_HI, hiFill: h.hi })
  // A few strands drawn in: the locks' inner lines.
  if (c.hair === 'short' || c.hair === 'spiky' || c.hair === 'sidepart') ink.line('M90,30 L94,44 M106,28 L104,42 M118,34 L114,46', h.dark, 1.1)
  if (c.hair === 'ponytail') ink.shape('M122,34 Q127,31 129,36 Q126,41 122,38 Z', CLOTH[c.accColor], { line: 1.2 })
  if (c.hair === 'curly') ink.line('M80,38 q3,3 0,6 M96,30 q3,3 0,6 M112,34 q3,3 0,6 M124,44 q3,3 0,6', h.dark, 1.1)
}

/* ───────────── glasses and hats ───────────── */

function glasses(ink: Ink, c: AvatarConfig) {
  const bridge = () => ink.line('M95.6,62 Q100,59.6 104.4,62', LINE, 1.6)
  const eyesX = [89.5, 110.5]
  switch (c.glasses) {
    case 'round':
      for (const x of eyesX) ink.shape(`M${x - 7.8},63 A7.8,7.8 0 1,0 ${x + 7.8},63 A7.8,7.8 0 1,0 ${x - 7.8},63 Z`, 'rgba(255,255,255,.16)', { line: 1.6 })
      bridge(); break
    case 'square':
      for (const x of eyesX) ink.shape(`M${x - 8},57 L${x + 8},57 L${x + 8},69 L${x - 8},69 Z`, 'rgba(255,255,255,.16)', { line: 1.6 })
      bridge(); break
    case 'shades':
      for (const x of eyesX) ink.shape(`M${x - 9},57.5 L${x + 8.5},57.5 L${x + 7.5},66 Q${x},71 ${x - 7.5},66 Z`, '#1c1b24', { hi: `M${x - 6},58 L${x - 1},58 L${x - 4},64 L${x - 7},64 Z`, hiFill: '#5a5a70', line: 1.5 })
      bridge(); break
    case 'stars':
      for (const x of eyesX) ink.shape(`M${x},54 L${x + 2.6},60 L${x + 9},60.6 L${x + 4},65 L${x + 5.8},71.4 L${x},67.8 L${x - 5.8},71.4 L${x - 4},65 L${x - 9},60.6 L${x - 2.6},60 Z`, '#ff5fa2', { line: 1.4 })
      bridge(); break
    case 'hearts':
      for (const x of eyesX) ink.shape(`M${x},71 C${x - 10},65 ${x - 9.5},55.5 ${x - 4},56.6 C${x - 1.5},57.2 ${x},59.4 ${x},60.6 C${x},59.4 ${x + 1.5},57.2 ${x + 4},56.6 C${x + 9.5},55.5 ${x + 10},65 ${x},71 Z`, '#e0245e', { line: 1.4 })
      bridge(); break
  }
}

function hat(ink: Ink, c: AvatarConfig) {
  const col = CLOTH[c.hatColor], d = shadow(col, 0.2)
  const domeShade = 'M104,6 L140,6 L140,56 L114,56 C120,40 116,20 104,6 Z'
  switch (c.hat) {
    case 'cap':
      ink.shape('M70,49 C70,25 84,14 100,14 C116,14 130,25 130,49 Z', col, { shade: domeShade })
      ink.shape('M86,32 C86,24 92,20 100,20 C108,20 114,24 114,32 L114,44 L86,44 Z', light(col, 0.55), { line: 1.3 })
      ink.line('M100,15 L100,20', LINE, 1.2)
      ink.shape('M66,49 C80,43 120,43 134,49 C128,58 72,58 66,49 Z', d, { line: 1.7 })
      ink.fill('M73,56 Q100,62 127,56 L127,60 Q100,65 73,60 Z', '#000', ' opacity=".12"')
      break
    case 'capback':
      ink.shape('M82,24 C88,12 112,12 118,24 C110,20 90,20 82,24 Z', d, { line: 1.5 })
      ink.shape('M70,49 C70,25 84,14 100,14 C116,14 130,25 130,49 Z', col, { shade: domeShade })
      ink.shape('M70,44 L130,44 L130,50 L70,50 Z', d, { line: 1.4 })
      ink.shape('M92,38 Q100,32 108,38 L108,44 L92,44 Z', light(col, 0.5), { line: 1.2 })
      break
    case 'beanie':
      ink.shape('M69,52 C67,24 83,12 100,12 C117,12 133,24 131,52 Z', col, { shade: domeShade })
      ink.shape('M93.5,4 A6.5,6.5 0 1,0 106.5,4 A6.5,6.5 0 1,0 93.5,4 Z', light(col, 0.3), { line: 1.4 })
      ink.shape('M67,44 Q100,38 133,44 L133,54 Q100,48 67,54 Z', d, { line: 1.6 })
      ink.line('M75,43.5 L75,52 M84,42 L84,50.5 M92,41 L92,49.5 M100,40.8 L100,49 M108,41 L108,49.5 M116,42 L116,50.5 M125,43.5 L125,52', shadow(col, 0.4), 1)
      break
    case 'bucket':
      ink.shape('M74,46 C74,24 86,15 100,15 C114,15 126,24 126,46 Z', col, { shade: domeShade })
      ink.shape('M62,52 C70,41 130,41 138,52 C132,60 68,60 62,52 Z', d, { line: 1.7 })
      ink.line('M74,42 Q100,36 126,42', shadow(col, 0.4), 1.4)
      break
    case 'headband':
      ink.shape('M71,43 C80,36 120,36 129,43 L129,49 C120,42 80,42 71,49 Z', col, { line: 1.5 })
      ink.line('M73,45 Q100,37 127,45', light(col, 0.5), 1)
      break
    case 'crown':
      ink.shape('M76,40 L80,18 L90,30 L100,12 L110,30 L120,18 L124,40 Z', '#f3c63e', { shade: 'M104,8 L130,8 L130,44 L110,44 Z', shadeFill: '#d39a1c', line: 1.6 })
      ink.shape('M75,38 L125,38 L125,45 L75,45 Z', '#d9a521', { line: 1.5 })
      ink.raw('<circle cx="100" cy="41.5" r="2.4" fill="#e0245e"/><circle cx="87" cy="41.5" r="1.9" fill="#3d6bd6"/><circle cx="113" cy="41.5" r="1.9" fill="#2fa36b"/><circle cx="100" cy="12" r="2.2" fill="#fff7c2"/>')
      ink.raw('<text x="100" y="33" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="8" fill="#8a5a00">10</text>')
      break
    case 'party':
      ink.shape('M100,0 L116,40 L84,40 Z', col, { shade: 'M100,0 L120,0 L120,44 L106,44 Z', line: 1.6 })
      ink.line('M94,14 L106,18 M90,26 L110,31 M86,36 L114,40', light(col, 0.55), 2)
      ink.shape('M95.5,0 A4.5,4.5 0 1,0 104.5,0 A4.5,4.5 0 1,0 95.5,0 Z', '#f2c94c', { line: 1.3 })
      break
    case 'tophat':
      ink.shape('M60,44 Q100,36 140,44 Q100,52 60,44 Z', '#1e1f24', { line: 1.6 })
      ink.shape('M78,42 L81,6 L119,6 L122,42 Q100,46 78,42 Z', '#2a2b33', { hi: 'M80,6 L88,6 L86,42 L79,42 Z', hiFill: '#3a3b46', line: 1.6 })
      ink.shape('M79,32 L121,32 L121.6,38 Q100,42 78.4,38 Z', col, { line: 1.3 })
      break
  }
}

/* ───────────── the background ───────────── */

function background(ink: Ink, c: AvatarConfig, box: [number, number, number, number]) {
  const [x, y, w, h] = box
  const col = CLOTH[c.bgColor]
  const rect = (fill: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`
  const pid = ink.id('bg')
  switch (c.bg) {
    case 'dots': ink.raw(rect(col) + `<pattern id="${pid}" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="2" fill="#fff" opacity=".28"/><circle cx="10.5" cy="10.5" r="2" fill="#fff" opacity=".28"/></pattern>` + rect(`url(#${pid})`)); break
    case 'stripes': ink.raw(rect(col) + `<pattern id="${pid}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="8" height="16" fill="#fff" opacity=".18"/></pattern>` + rect(`url(#${pid})`)); break
    case 'stars': ink.raw(rect('#1b1f4a') + `<pattern id="${pid}" width="36" height="36" patternUnits="userSpaceOnUse"><circle cx="5" cy="7" r="1" fill="#fff"/><circle cx="24" cy="16" r="1.4" fill="#fff" opacity=".8"/><circle cx="12" cy="29" r=".9" fill="#fff" opacity=".7"/><path d="M30,27 l1.2,2.6 2.6,1.2 -2.6,1.2 -1.2,2.6 -1.2,-2.6 -2.6,-1.2 2.6,-1.2 Z" fill="#ffe79a"/></pattern>` + rect(`url(#${pid})`)); break
    case 'sunset': ink.raw(`<linearGradient id="${pid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a76"/><stop offset=".55" stop-color="#ff6f91"/><stop offset="1" stop-color="#7a4cc4"/></linearGradient>` + rect(`url(#${pid})`)
      + `<circle cx="${x + w * 0.5}" cy="${y + h * 0.6}" r="${w * 0.22}" fill="#ffe08a" opacity=".5"/>`); break
    case 'holo': ink.raw(`<linearGradient id="${pid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad0"/><stop offset=".25" stop-color="#ffe59a"/><stop offset=".5" stop-color="#9affd8"/><stop offset=".75" stop-color="#9ac4ff"/><stop offset="1" stop-color="#d49aff"/></linearGradient>` + rect(`url(#${pid})`)
      + `<pattern id="${pid}s" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="22" fill="#fff" opacity=".35"/></pattern>` + rect(`url(#${pid}s)`)); break
    default: ink.raw(rect(col) + `<circle cx="${x + w * 0.5}" cy="${y + h * 0.34}" r="${w * 0.42}" fill="#fff" opacity=".12"/>`)
  }
}

/* ───────────── putting it together ───────────── */

export interface RenderOptions {
  /** 'full': head to toe (200 × 300). 'bust': head and shoulders, square, for round pictures. */
  crop?: 'full' | 'bust'
  /** Unique per SVG on a page, so clip path and gradient ids don't collide. */
  uid?: string
  /** Leave the background out (transparent). */
  noBg?: boolean
}

export function renderAvatar(raw: unknown, opts: RenderOptions = {}): string {
  const c = normalize(raw)
  const ink = new Ink((opts.uid ?? 'av').replace(/[^a-zA-Z0-9_-]/g, '') || 'av')
  const skin = SKIN[c.skin]
  const box: [number, number, number, number] = opts.crop === 'bust' ? [44, 2, 112, 112] : [0, 0, 200, 300]
  if (!opts.noBg) background(ink, c, box)
  if (opts.crop !== 'bust') ink.raw('<ellipse cx="100" cy="291" rx="34" ry="5" fill="#000" opacity=".14"/>')
  const h = hairColors(c, ink)
  cape(ink, c)
  hairBack(ink, c, h)
  backpackBehind(ink, c)
  legs(ink, c, skin)
  shoes(ink, c)
  neck(ink, skin)
  top(ink, c, skin)
  worn(ink, c)
  head(ink, c, skin)
  cheeks(ink, c, skin)
  eyes(ink, c, skin)
  brows(ink, c)
  mouth(ink, c)
  facialHair(ink, c, h.base)
  hairFront(ink, c, h)
  glasses(ink, c)
  hat(ink, c)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}">`
    + `<defs>${ink.defs.join('')}</defs>${ink.out.join('')}</svg>`
}

/** As a data: URL, for an <img>. */
export function avatarDataUrl(raw: unknown, opts: RenderOptions = {}): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderAvatar(raw, opts))}`
}
