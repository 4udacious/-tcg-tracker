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
