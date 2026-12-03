/*
 * The server's side of compose.ts: stacks a character's layers with sharp into a WebP, for /api/avatar/<member>.
 *
 * Each layer is cut to the picture's box and shrunk to its size before it's recoloured, so the work is the size
 * of the picture, not of the 1024 × 1536 canvas. The shrunk greys are kept in memory (they're the same for
 * everyone; only the colours differ), and so are the last pictures made.
 *
 * The parts are read from public/avatar/parts/ on disk; next.config.ts has them traced into this route's bundle.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { BUST, FULL, backgroundSvg, layersFor, tintPixels, type Box } from './compose'
import { JOINTS, PIVOTS, POSED_FULL, invert, poseLayersFor, type Mat, type PoseDef, type PoseLayer } from './rig'

const PARTS_DIR = path.join(process.cwd(), 'public', 'avatar', 'parts')

/** A small least-recently-used cache. */
class Lru<V> {
  private m = new Map<string, V>()
  constructor(private max: number) {}
  get(k: string) { const v = this.m.get(k); if (v !== undefined) { this.m.delete(k); this.m.set(k, v) } return v }
  set(k: string, v: V) { this.m.set(k, v); if (this.m.size > this.max) this.m.delete(this.m.keys().next().value as string) }
  delete(k: string) { this.m.delete(k) }
}

// Shrunk layers, for pictures up to 256 px (up to 256 KB each); finished pictures, a few KB each.
const layers = new Lru<Promise<Buffer>>(400)
const pictures = new Lru<Buffer>(300)

function layerAt(file: string, box: Box, w: number, h: number): Promise<Buffer> {
  const k = `${file}|${box.x},${box.y},${box.w},${box.h}|${w}x${h}`
  let p = layers.get(k)
  if (!p) {
    p = readFile(path.join(PARTS_DIR, file))
      .then((png) => sharp(png).extract({ left: box.x, top: box.y, width: box.w, height: box.h })
        .resize(w, h, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer())
    p.catch(() => layers.delete(k))   // a failed read isn't kept
    if (w * h <= 256 * 256) layers.set(k, p)   // round pictures are most of them; big ones aren't kept
  }
  return p
}

export interface PictureOptions {
  /** 'bust': head and shoulders, square, `size` across. 'full': head to toe, `size` wide and 1.5 × as tall. */
  crop: 'bust' | 'full'
  size: number
  /** A cache key for the character (compose.ts's avatarKey). */
  key: string
}

/** The picture of a character, as WebP. */
export async function avatarPicture(raw: unknown, o: PictureOptions): Promise<Buffer> {
  const ck = `${o.key}|${o.crop}|${o.size}`
  const hit = pictures.get(ck)
  if (hit) return hit
  const full = o.crop === 'full'
  const box = full ? FULL : BUST
  const w = o.size, h = full ? Math.round(o.size * 1.5) : o.size
  const stack = await Promise.all(layersFor(raw).map(async (l) => {
    const px = Buffer.from(await layerAt(l.path, box, w, h))   // a copy: the cached greys stay grey
    if (l.tint) tintPixels(px, w, h, box, l.tint)
    if (l.clip) {
      const mask = await layerAt(l.clip, box, w, h)
      for (let i = 3; i < px.length; i += 4) px[i] = (px[i] * mask[i]) / 255
    }
    return { input: px, raw: { width: w, height: h, channels: 4 as const } }
  }))
  const out = await sharp(Buffer.from(backgroundSvg(raw, w, h, full)))
    .composite(stack)
    .webp({ quality: 88, effort: 3 })
    .toBuffer()
  pictures.set(ck, out)
  return out
}

/* ───────────── poses (rig.ts) ───────────── */


type Scaled = { px: Buffer; w: number; h: number; bbox: [number, number, number, number] }
const scaledCache = new Lru<Promise<Scaled>>(300)

/** A part shrunk to scale `s` (its own whole canvas), with the box its pixels sit in. */
function scaledAt(file: string, size: { w: number; h: number }, s: number): Promise<Scaled> {
  const w = Math.max(1, Math.round(size.w * s)), h = Math.max(1, Math.round(size.h * s))
  const k = `${file}|${w}x${h}`
  let p = scaledCache.get(k)
  if (!p) {
    p = readFile(path.join(PARTS_DIR, file)).then(async (png) => {
      const px = await sharp(png).resize(w, h, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer()
      let x0 = w, y0 = h, x1 = -1, y1 = -1
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
      return { px, w, h, bbox: [x0, y0, x1, y1] as [number, number, number, number] }
    })
    p.catch(() => scaledCache.delete(k))
    if (w * h <= 1100 * 1100) scaledCache.set(k, p)
  }
  return p
}

/** The slab's card, fitted to its window at scale `s`. */
async function scaledCard(card: { id: string; image: Buffer }, size: { w: number; h: number }, s: number): Promise<Scaled> {
  const w = Math.max(1, Math.round(size.w * s)), h = Math.max(1, Math.round(size.h * s))
  const px = await sharp(card.image).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer()
  return { px, w, h, bbox: [0, 0, w - 1, h - 1] }
}

/**
 * Draw `src` (premultiplied into `acc`, a float RGBA buffer `ow` × `oh`) through `m`: source pixels → output pixels.
 * Each output pixel looks up where it came from (bilinear), within the box the source's pixels land in.
 */
function warpOver(acc: Float32Array, ow: number, oh: number, src: Scaled, m: Mat, keep?: (o: number, x: number, y: number) => number, cover?: Float32Array) {
  const [bx0, by0, bx1, by1] = src.bbox
  if (bx1 < 0) return
  let ox0 = Infinity, oy0 = Infinity, ox1 = -Infinity, oy1 = -Infinity
  for (const [x, y] of [[bx0, by0], [bx1 + 1, by0], [bx0, by1 + 1], [bx1 + 1, by1 + 1]]) {
    const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5]
    ox0 = Math.min(ox0, X); oy0 = Math.min(oy0, Y); ox1 = Math.max(ox1, X); oy1 = Math.max(oy1, Y)
  }
  const xa = Math.max(0, Math.floor(ox0) - 1), xb = Math.min(ow - 1, Math.ceil(ox1) + 1)
  const ya = Math.max(0, Math.floor(oy0) - 1), yb = Math.min(oh - 1, Math.ceil(oy1) + 1)
  const inv = invert(m), sw = src.w, sh = src.h, px = src.px
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const u = inv[0] * (x + 0.5) + inv[2] * (y + 0.5) + inv[4] - 0.5
      const v = inv[1] * (x + 0.5) + inv[3] * (y + 0.5) + inv[5] - 0.5
      if (u < -1 || v < -1 || u > sw || v > sh) continue
      const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0
      let r = 0, g = 0, b = 0, a = 0
      for (let k = 0; k < 4; k++) {
        const sx = x0 + (k & 1), sy = y0 + (k >> 1)
        if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue
        const wgt = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy)
        const i = (sy * sw + sx) * 4, al = px[i + 3] * wgt
        if (!al) continue
        r += px[i] * al; g += px[i + 1] * al; b += px[i + 2] * al; a += al
      }
      if (a <= 0.5) continue
      const p = y * ow + x
      if (keep) { const f = keep(p, x, y); if (f <= 0) continue; r *= f; g *= f; b *= f; a *= f }
      if (cover) cover[p] = cover[p] + (a / 255) * (1 - cover[p])
      const o = p * 4, k = 1 - a / 255
      acc[o] = r / 255 + acc[o] * k; acc[o + 1] = g / 255 + acc[o + 1] * k; acc[o + 2] = b / 255 + acc[o + 2] * k; acc[o + 3] = a + acc[o + 3] * k
    }
  }
}

/** A character in a pose, as WebP: the posable parts, turned by the skeleton. Same crops as avatarPicture. */
export async function posedPicture(raw: unknown, o: PictureOptions & { pose?: string | PoseDef; box?: Box; card?: { id: string; image: Buffer } | null }): Promise<Buffer> {
  const ck = `pose|${o.key}|${typeof o.pose === 'object' ? JSON.stringify(o.pose) : o.pose ?? ''}|${o.crop}|${o.size}|${o.box ? JSON.stringify(o.box) : ''}|${o.card?.id ?? ''}`
  const hit = pictures.get(ck)
  if (hit) return hit
  const full = o.crop === 'full'
  const box = o.box ?? (full ? POSED_FULL : BUST)
  const w = o.size, h = Math.round(o.size * box.h / box.w), s = w / box.w
  // output pixel = (canvas point - box corner) · s; a source shrunk by s maps through the same transform
  const toOut: Mat = [s, 0, 0, s, -box.x * s, -box.y * s]
  const fromSrc: Mat = [1 / s, 0, 0, 1 / s, 0, 0]
  const layers: PoseLayer[] = poseLayersFor(raw, o.pose, { card: o.card ? 'card' : null })
  const prepared = await Promise.all(layers.map(async (l) => {
    const src = l.card && o.card ? await scaledCard(o.card, l.size, s) : await scaledAt(l.path, l.size, s)
    const px = Buffer.from(src.px)
    if (l.tint) tintPixels(px, src.w, src.h, { x: 0, y: 0, w: l.size.w, h: l.size.h }, l.tint)
    if (l.clip) {
      const mask = await scaledAt(l.clip, l.size, s)
      for (let i = 3; i < px.length; i += 4) px[i] = (px[i] * mask.px[i]) / 255
    }
    return { src: { ...src, px }, m: mul3(toOut, l.mat, fromSrc) }
  }))
  const acc = new Float32Array(w * h * 4)
  // How much of each joint's back piece covers each pixel, gathered from its fills as they're drawn.
  const backs = new Set(JOINTS.map((j) => j.back))
  const cover: Record<string, Float32Array> = {}
  const frame = layers.length ? layers : []
  for (const [i, { src, m }] of prepared.entries()) {
    const l = frame[i], isLine = /(^|[_/])line\.png$/.test(l.path)
    let keep: ((p: number, x: number, y: number) => number) | undefined
    if (isLine) {
      const js = JOINTS.filter((j) => j.front === l.bone && cover[j.back] && (!j.bodyOnly || l.path.startsWith('body/')))
      if (js.length) {
        const disks = js.map((j) => {
          const piv = pivotOut(l, j.at, layers, toOut)
          return { cx: piv[0], cy: piv[1], r2: (j.r * s) ** 2, cov: cover[j.back] }
        })
        keep = (p, x, y) => {
          let f = 1
          for (const d of disks) if ((x + 0.5 - d.cx) ** 2 + (y + 0.5 - d.cy) ** 2 <= d.r2) f *= 1 - d.cov[p]
          return f
        }
      }
    }
    const into = !isLine && backs.has(l.bone) ? (cover[l.bone] ??= new Float32Array(w * h)) : undefined
    warpOver(acc, w, h, src, m, keep, into)
  }
  const out = Buffer.alloc(w * h * 4)
  for (let i = 0; i < out.length; i += 4) {
    const a = acc[i + 3]
    if (a < 0.5) continue
    out[i] = Math.min(255, (acc[i] * 255) / a); out[i + 1] = Math.min(255, (acc[i + 1] * 255) / a); out[i + 2] = Math.min(255, (acc[i + 2] * 255) / a)
    out[i + 3] = Math.min(255, a)
  }
  const img = await sharp(Buffer.from(backgroundSvg(raw, w, h, full)))
    .composite([{ input: out, raw: { width: w, height: h, channels: 4 } }])
    .webp({ quality: 88, effort: 3 })
    .toBuffer()
  pictures.set(ck, img)
  return img
}

/**
 * Where a joint's pivot lands in the output. The front piece's own transform places it: a joint's pivot is on the
 * front piece's bone or its child's, and a bone's own turn leaves its pivot where it is. (Not a hand sprite's
 * transform, which maps the sprite's own pixels.)
 */
function pivotOut(l: PoseLayer, at: string, _layers: PoseLayer[], toOut: Mat): [number, number] {
  const p = PIVOTS[at]
  const m = mul3(toOut, l.mat, [1, 0, 0, 1, 0, 0])
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]
}

function mul3(a: Mat, b: Mat, c: Mat): Mat {
  const m = (p: Mat, q: Mat): Mat => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]]
  return m(a, m(b, c))
}
