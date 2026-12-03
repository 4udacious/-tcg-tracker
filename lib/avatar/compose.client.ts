/*
 * The studio's side of compose.ts: stacks a character's layers on a canvas, in the browser, so the preview and the
 * part tiles change as you pick. The same layers, colours and background as the server's picture.
 */
import { ART_VERSION, backgroundSvg, layersFor, tintPixels, type Box } from './compose'

const images = new Map<string, Promise<HTMLImageElement>>()

function load(src: string): Promise<HTMLImageElement> {
  let p = images.get(src)
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => resolve(img)
      img.onerror = () => { images.delete(src); reject(new Error(`avatar part ${src}`)) }
      img.src = src
    })
    images.set(src, p)
  }
  return p
}

const partUrl = (path: string) => `/avatar/parts/${path}?v=${ART_VERSION}`

/** Start loading a character's parts (for tiles about to be drawn). */
export function preload(raw: unknown) {
  for (const l of layersFor(raw)) load(partUrl(l.path)).catch(() => {})
}

// The newest draw on a canvas wins: an older one still loading doesn't paint over it.
const turn = new WeakMap<HTMLCanvasElement, number>()
let scratch: HTMLCanvasElement | null = null

/**
 * Draw a character onto `canvas` (at its own pixel size), showing `box` of the parts' canvas. `bg`: with its
 * background; `full`: head to toe, so the background gets the ground shadow.
 */
export async function drawAvatar(canvas: HTMLCanvasElement, raw: unknown, box: Box, o: { bg?: boolean; full?: boolean } = {}) {
  const mine = (turn.get(canvas) ?? 0) + 1
  turn.set(canvas, mine)
  const w = canvas.width, h = canvas.height
  const layers = layersFor(raw)
  let imgs: HTMLImageElement[]
  let clips: (HTMLImageElement | null)[]
  let bg: HTMLImageElement | null = null
  try {
    ;[imgs, clips, bg] = await Promise.all([
      Promise.all(layers.map((l) => load(partUrl(l.path)))),
      Promise.all(layers.map((l) => (l.clip ? load(partUrl(l.clip)) : Promise.resolve(null)))),
      o.bg ? load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(backgroundSvg(raw, w, h, o.full))}`) : Promise.resolve(null),
    ])
  } catch {
    return   // a part that won't load: leave what's there
  }
  if (turn.get(canvas) !== mine) return

  if (!scratch) scratch = document.createElement('canvas')
  if (scratch.width !== w || scratch.height !== h) { scratch.width = w; scratch.height = h }
  const sx = scratch.getContext('2d', { willReadFrequently: true })!
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, w, h)
  if (bg) ctx.drawImage(bg, 0, 0, w, h)
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i]
    if (!l.tint) {
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(imgs[i], box.x, box.y, box.w, box.h, 0, 0, w, h)
      continue
    }
    sx.clearRect(0, 0, w, h)
    sx.imageSmoothingQuality = 'high'
    sx.drawImage(imgs[i], box.x, box.y, box.w, box.h, 0, 0, w, h)
    const data = sx.getImageData(0, 0, w, h)
    tintPixels(data.data, w, h, box, l.tint)
    sx.putImageData(data, 0, 0)
    const clip = clips[i]
    if (clip) {
      // Keep only what lies on the clip layer's shape.
      sx.globalCompositeOperation = 'destination-in'
      sx.drawImage(clip, box.x, box.y, box.w, box.h, 0, 0, w, h)
      sx.globalCompositeOperation = 'source-over'
    }
    ctx.drawImage(scratch, 0, 0)
  }
}
