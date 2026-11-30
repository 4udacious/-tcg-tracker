/*
 * The studio's side of compose.ts: stacks a character's layers on a canvas, in the browser, so the preview and the
 * part tiles change as you pick. The same layers, colours and background as the server's picture.
 */
import { ART_VERSION, backgroundSvg, layersFor, tintPixels, type Box } from './compose'
import { JOINTS, PIVOTS, RIG_ENABLED, apply, mul, poseLayersFor, type Mat } from './rig'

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
  for (const l of RIG_ENABLED ? poseLayersFor(raw) : layersFor(raw)) load(partUrl(l.path)).catch(() => {})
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

/* ───────────── poses (rig.ts) ───────────── */

const sideCanvas = () => document.createElement('canvas')
let tmpC: HTMLCanvasElement | null = null
let lineC: HTMLCanvasElement | null = null

/**
 * Draw a character in a pose onto `canvas`, showing `box` of the posed stage. The same layers, colours, joints and
 * framing as the server's posedPicture.
 */
export async function drawPosed(canvas: HTMLCanvasElement, raw: unknown, box: Box, o: { bg?: boolean; full?: boolean; pose?: string; card?: string | null } = {}) {
  const mine = (turn.get(canvas) ?? 0) + 1
  turn.set(canvas, mine)
  const W = canvas.width, H = canvas.height, s = W / box.w
  const layers = poseLayersFor(raw, o.pose, { card: o.card ?? null })
  let imgs: HTMLImageElement[], clips: (HTMLImageElement | null)[], bg: HTMLImageElement | null
  try {
    ;[imgs, clips, bg] = await Promise.all([
      Promise.all(layers.map((l) => load(l.card ? l.path : partUrl(l.path)))),
      Promise.all(layers.map((l) => (l.clip ? load(partUrl(l.clip)) : Promise.resolve(null)))),
      o.bg ? load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(backgroundSvg(raw, W, H, o.full))}`) : Promise.resolve(null),
    ])
  } catch {
    return
  }
  if (turn.get(canvas) !== mine) return
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  if (bg) ctx.drawImage(bg, 0, 0, W, H)
  tmpC ??= sideCanvas(); lineC ??= sideCanvas()
  if (lineC.width !== W || lineC.height !== H) { lineC.width = W; lineC.height = H }
  const tctx = tmpC.getContext('2d', { willReadFrequently: true })!, lctx = lineC.getContext('2d')!
  const toOut: Mat = [s, 0, 0, s, -box.x * s, -box.y * s]
  const backs = new Set(JOINTS.map((j) => j.back))
  const cover = new Map<string, HTMLCanvasElement>()
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i]
    const sw = Math.max(1, Math.round(l.size.w * s)), sh = Math.max(1, Math.round(l.size.h * s))
    if (tmpC.width !== sw || tmpC.height !== sh) { tmpC.width = sw; tmpC.height = sh } else tctx.clearRect(0, 0, sw, sh)
    tctx.imageSmoothingQuality = 'high'
    tctx.drawImage(imgs[i], 0, 0, sw, sh)
    if (l.tint) {
      const data = tctx.getImageData(0, 0, sw, sh)
      tintPixels(data.data, sw, sh, { x: 0, y: 0, w: l.size.w, h: l.size.h }, l.tint)
      tctx.putImageData(data, 0, 0)
    }
    const clip = clips[i]
    if (clip) { tctx.globalCompositeOperation = 'destination-in'; tctx.drawImage(clip, 0, 0, sw, sh); tctx.globalCompositeOperation = 'source-over' }
    const m = mul(toOut, mul(l.mat, [1 / s, 0, 0, 1 / s, 0, 0]))
    const isLine = /(^|[_/])line\.png$/.test(l.path)
    const joints = isLine ? JOINTS.filter((j) => j.front === l.bone && cover.has(j.back) && (!j.bodyOnly || l.path.startsWith('body/'))) : []
    if (joints.length) {
      // The line on its own, with what lies over the joint's back piece (near the pivot) taken out.
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, W, H)
      lctx.setTransform(...m); lctx.drawImage(tmpC, 0, 0); lctx.setTransform(1, 0, 0, 1, 0, 0)
      for (const j of joints) {
        // The front piece's own transform places the pivot (see compose.server.ts's pivotOut).
        const [cx, cy] = apply(mul(toOut, l.mat), PIVOTS[j.at][0], PIVOTS[j.at][1])
        lctx.save(); lctx.beginPath(); lctx.arc(cx, cy, j.r * s, 0, Math.PI * 2); lctx.clip()
        lctx.globalCompositeOperation = 'destination-out'; lctx.drawImage(cover.get(j.back)!, 0, 0); lctx.restore()
      }
      ctx.drawImage(lineC, 0, 0)
    } else {
      ctx.setTransform(...m); ctx.drawImage(tmpC, 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0)
    }
    if (!isLine && backs.has(l.bone)) {
      let c = cover.get(l.bone)
      if (!c) { c = sideCanvas(); c.width = W; c.height = H; cover.set(l.bone, c) }
      const cc = c.getContext('2d')!
      cc.setTransform(...m); cc.drawImage(tmpC, 0, 0); cc.setTransform(1, 0, 0, 1, 0, 0)
    }
  }
}
