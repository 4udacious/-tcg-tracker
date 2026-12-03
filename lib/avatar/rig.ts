/*
 * Poses (the V4 parts): the body and clothes come cut at the joints, each piece drawn in place on the 1024 × 1536
 * canvas in the rest pose (arms out at 35°), and a 15-bone skeleton turns them into a pose. art/avatar/v4/BRIEF-v4.md
 * is the artist's brief; rig.json, poses.json and hands.json are the shared numbers; layers-v4.json lists the files.
 *
 * A pose is a set of angles. Each bone turns about its pivot, after its parent: the world transform of a bone is
 * its parent's, then a turn about its own rest pivot. A piece is drawn with its bone's transform. Hands are small
 * sprites in different gestures, drawn as they look in their pose, placed at the wrist and turned to the forearm
 * (the left hand is the right one mirrored). Head parts, accessories, the cape and pins are the V3 layers, riding on
 * the head or torso bone.
 *
 * Shared by the server (compose.server.ts) and the studio (compose.client.ts): this file only does the numbers and
 * the order; drawing is theirs.
 */
import rig from './rig.json'
import posesFile from './poses.json'
import handsFile from './hands.json'
import v4 from './layers-v4.json'
import pinSpots from './pin-spots.json'
import { stageItems, tintFor, type Box, type Layer } from './compose'
import { normalize } from './parts'

/**
 * Posing is on: every V4 part is in (the artist's V4 release candidate). Turning it off goes back to drawing the V3
 * parts, unposed (their files are kept for that, and as the server's fallback if a posed picture fails).
 */
export let RIG_ENABLED = true
export function enableRig(on = true) { RIG_ENABLED = on }

/** A 2D affine transform, as canvas takes it: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number]
export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0]

/** A then B: the transform that applies `b` first, then `a`. */
export function mul(a: Mat, b: Mat): Mat {
  return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
}
export function invert(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2]
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])]
}
export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y]
/** A turn of `deg` degrees clockwise on screen (y runs down) about (px, py). */
function turnAbout(px: number, py: number, deg: number): Mat {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
  return mul(translate(px, py), mul([c, s, -s, c, 0, 0], translate(-px, -py)))
}

type Bone = { id: string; parent: string | null; pivot: number[]; range: number[] | null; rest_angle?: number }
const BONES = rig.bones as Bone[]
const BONE = new Map(BONES.map((b) => [b.id, b]))
const REST_ARM = (BONE.get('upperarm_r')?.rest_angle ?? 35) as number
/** Each bone's pivot in the rest pose. */
export const PIVOTS: Record<string, number[]> = Object.fromEntries(BONES.map((b) => [b.id, b.pivot]))

type SideAngles = { upperarm: number; forearm: number; hand: number; hand_shape: string }
export type PoseDef = { note: string; r: SideAngles; l: SideAngles; front?: string[]; prop?: string } & Record<string, unknown>
const POSES = posesFile.poses as unknown as Record<string, PoseDef>

type HandDef = { pose: string; drawn_for: number; wrist: number[] | null; look: string }
const HANDS = handsFile.shapes as unknown as Record<string, HandDef>
const HAND_SIZE = handsFile.canvas as { width: number; height: number }

/** The poses, in the order the studio lists them. */
export const POSE_IDS = Object.keys(POSES)
/** Whether a pose's hands (and prop) have been drawn yet. */
export function poseReady(id: string): boolean {
  const p = POSES[id]
  if (!p) return false
  if (p.prop && !FILES.has(`props/${p.prop}/back.png`)) return false
  return [p.r.hand_shape, p.l.hand_shape].every((h) => !!HANDS[h]?.wrist)
}

const clamp = (v: number, r: number[] | null) => (r ? Math.min(r[1], Math.max(r[0], v)) : v)

/** Each bone's angle in a pose, in degrees clockwise on screen (the _l side mirrored back). */
function anglesOf(p: PoseDef): Record<string, number> {
  const num = (k: string) => (typeof p[k] === 'number' ? (p[k] as number) : 0)
  // Ranges are in the pose's own terms (an arm rising is positive on both sides), so limit before mirroring.
  const lim = (id: string, v: number) => (id.startsWith('forearm') ? v : clamp(v, BONE.get(id)?.range ?? null))
  const out: Record<string, number> = { root: lim('root', num('root')), torso: lim('torso', num('torso')), head: lim('head', num('head')) }
  for (const s of ['r', 'l'] as const) {
    const sg = s === 'r' ? 1 : -1
    const set = (bone: string, v: number) => { out[`${bone}_${s}`] = sg * lim(`${bone}_${s}`, v) }
    set('upperarm', p[s].upperarm)
    set('forearm', p[s].forearm)
    set('hand', p[s].hand)
    set('thigh', typeof p[`thigh_${s}`] === 'number' ? (p[`thigh_${s}`] as number) : num('thigh'))
    set('shin', num(`shin_${s}`))
    set('foot', num(`foot_${s}`))
  }
  return out
}

/** The soles, in the rest pose: the lowest the shoes reach. */
const GROUND = 1448

export interface Frame {
  /** Each bone's transform, rest canvas → posed canvas. */
  bones: Record<string, Mat>
  /** Each hand sprite's transform, sprite pixels → posed canvas, and its gesture. */
  hands: Record<'r' | 'l', { shape: string; mat: Mat }>
  /** Stacking groups this pose brings to the front. */
  front: string[]
  prop: string | null
}

/** Where everything goes in a pose. The figure is kept standing on the ground: the lower foot on the rest soles. */
export function frameOf(pose: string | PoseDef): Frame {
  const p = typeof pose === 'string' ? (POSES[pose] ?? POSES.idle) : pose
  const ang = anglesOf(p)
  const world: Record<string, Mat> = {}
  for (const b of BONES) {
    const local = turnAbout(b.pivot[0], b.pivot[1], ang[b.id] ?? 0)
    world[b.id] = b.parent ? mul(world[b.parent], local) : local
  }
  // Stand on the ground.
  let low = -Infinity
  for (const s of ['r', 'l']) {
    const f = BONE.get(`foot_${s}`)!
    for (const dx of [-60, 60]) low = Math.max(low, apply(world[`foot_${s}`], f.pivot[0] + dx, GROUND)[1])
  }
  const lift = translate(0, GROUND - low)
  for (const id of Object.keys(world)) world[id] = mul(lift, world[id])

  const hands = {} as Frame['hands']
  for (const s of ['r', 'l'] as const) {
    let shape = p[s].hand_shape
    if (!HANDS[shape]?.wrist) shape = 'relaxed'
    const h = HANDS[shape], w = h.wrist as number[]
    const wrist = BONE.get(`hand_${s}`)!.pivot
    // The sprite is drawn for a forearm at `drawn_for`; in the rest pose the forearm is at REST_ARM.
    const turn = turnAbout(0, 0, REST_ARM - h.drawn_for)
    const mirror: Mat = s === 'l' ? [-1, 0, 0, 1, 0, 0] : IDENTITY
    const place = mul(translate(wrist[0], wrist[1]), mul(mirror, mul(turn, translate(-w[0], -w[1]))))
    hands[s] = { shape, mat: mul(world[`hand_${s}`], place) }
  }
  return { bones: world, hands, front: p.front ?? [], prop: p.prop ?? null }
}

/* ───────────── what to draw, in order ───────────── */

type V4File = { path: string; bone: string; group: string; layer: string; tint: string | null }
const FILES = new Map((v4.files as V4File[]).map((f) => [f.path, f]))
const LAYERS = ['fill', 'fill2', 'line']

/** A layer in a pose: what to draw, its colour, and the transform that places it. `size` is the source's size. */
export interface PoseLayer extends Layer { mat: Mat; size: { w: number; h: number }; bone: string; card?: boolean }

/**
 * Joints whose outline the app tidies: the piece in front (`front`) has a round end at the pivot, outlined all the
 * way round. Where that outline lies over the piece behind (`back`), within `r` of the pivot, it's hidden, so the
 * joint shows one continuous outer line at any angle and never a crease across the limb.
 */
export const JOINTS: { front: string; back: string; at: string; r: number; bodyOnly?: boolean }[] = [
  ...(['r', 'l'] as const).flatMap((s) => [
    { front: `upperarm_${s}`, back: 'torso', at: `upperarm_${s}`, r: 46 },
    { front: `forearm_${s}`, back: `upperarm_${s}`, at: `forearm_${s}`, r: 36 },
    // The bare wrist: the forearm's round end over the hand. Only the body's outline; a cuff's edge always shows.
    { front: `forearm_${s}`, back: `hand_${s}`, at: `hand_${s}`, r: 28, bodyOnly: true },
    { front: 'root', back: `thigh_${s}`, at: `thigh_${s}`, r: 56 },
    { front: `thigh_${s}`, back: `shin_${s}`, at: `shin_${s}`, r: 46 },
  ]),
]

const CANVAS = { w: 1024, h: 1536 }

/**
 * Where the pin sits on each top, as the centre of the pin (pin-spots.json, the artist's). The pin files are drawn once, centred at PIN_DRAWN (where
 * they suit every V3 top); the app moves them to each V4 top's spot, clear of its drawstrings, zips and armholes.
 * A top not listed keeps the drawn spot.
 */
const PIN_DRAWN: [number, number] = [540, 600]
const PIN_AT = pinSpots as unknown as Record<string, [number, number]>

type SlabDef = { canvas: { width: number; height: number }; grip_point: number[]; window: number[] }
const SLAB = (handsFile.props as unknown as Record<string, SlabDef>).slab
const GRIP = (handsFile.shapes as unknown as Record<string, { grip_point?: number[] }>).grip?.grip_point ?? [200, 200]

/**
 * The card a pose's slab shows: an image's address (a /cards/... picture) or nothing (an empty case). Drawn in the
 * slab's window, between its back and front; the renderers load it from `path` like a part, but from the site
 * rather than the parts folder (`card: true`).
 */
export interface PoseOptions { card?: string | null }

/** The layers to stack for a character in a pose, back to front. */
export function poseLayersFor(raw: unknown, pose?: string | PoseDef, opts: PoseOptions = {}): PoseLayer[] {
  const c = normalize(raw)
  const fr = frameOf(pose ?? c.pose ?? 'idle')
  const on = (bone: string, ls: Layer[]): PoseLayer[] => ls.map((l) => ({ ...l, mat: fr.bones[bone], size: CANVAS, bone }))
  /** A V4 piece's layers (fill, fill2, line), if the manifest lists them. */
  const piece = (slot: string, id: string, seg: string, bone: string): PoseLayer[] => {
    const out: PoseLayer[] = []
    for (const l of LAYERS) {
      const f = FILES.get(`${slot}/${id}/${seg}_${l}.png`)
      if (f) out.push({ path: f.path, tint: tintFor(c, slot, f.tint ?? undefined), mat: fr.bones[bone], size: CANVAS, bone })
    }
    return out
  }
  const hand = (s: 'r' | 'l'): PoseLayer[] => {
    const { shape, mat } = fr.hands[s]
    return ['fill', 'line'].map((l) => ({ path: `hands/${shape}/${l}.png`, tint: l === 'fill' ? tintFor(c, 'body', 'skin') : null, mat, size: { w: HAND_SIZE.width, h: HAND_SIZE.height }, bone: `hand_${s}` }))
  }
  const groups: Record<string, PoseLayer[]> = {
    back: on('torso', stageItems('back', c)),
    hair_back: on('head', stageItems('hair_back', c)),
    acc_back: on('torso', stageItems('acc_back', c)),
    // The bare body goes under everything worn: a skin cap at the knee, hip or waist never peeks out past clothes
    // drawn to the same size. So the body's legs, pelvis and torso come first (front piece over back piece at each
    // joint), then shoes, then the bottoms (hems over the shoes), then the top's torso.
    pelvis: [...piece('body', 'base', 'pelvis', 'root'), ...piece('body', 'base', 'torso', 'torso'),
      ...(['r', 'l'] as const).flatMap((s) => piece('shoes', c.shoes, `foot_${s}`, `foot_${s}`)),
      ...(['r', 'l'] as const).flatMap((s) => [...piece('bottom', c.bottom, `shin_${s}`, `shin_${s}`), ...piece('bottom', c.bottom, `thigh_${s}`, `thigh_${s}`)]),
      ...piece('bottom', c.bottom, 'pelvis', 'root')],
    torso: piece('top', c.top, 'torso', 'torso'),
    torso_over: [...on('torso', [...stageItems('acc', c), ...stageItems('back_front', c)]),
      ...stageItems('pin', c).map((l) => {
        const [x, y] = PIN_AT[c.top] ?? PIN_DRAWN
        return { ...l, mat: mul(fr.bones.torso, translate(x - PIN_DRAWN[0], y - PIN_DRAWN[1])), size: CANVAS, bone: 'torso' }
      }),
      ...on('torso', LAYERS.map((l) => FILES.get(`top/${c.top}/over_${l}.png`)).filter((f): f is V4File => !!f).map((f) => ({ path: f.path, tint: null })))],
    head: on('head', ['face', 'cheeks', 'eyes', 'brows', 'mouth', 'facial', 'hair', 'glasses', 'hat'].flatMap((st) => stageItems(st, c))),
  }
  /** The slab, upright, held by its grip point at the gripping hand's: back, the card in its window, front. */
  const prop = (s: 'r' | 'l'): PoseLayer[] => {
    if (fr.prop !== 'slab' || fr.hands[s].shape !== 'grip' || !SLAB) return []
    const [gx, gy] = apply(fr.hands[s].mat, GRIP[0], GRIP[1])
    const mat = translate(gx - SLAB.grip_point[0], gy - SLAB.grip_point[1])
    const size = { w: SLAB.canvas.width, h: SLAB.canvas.height }
    const [wx, wy, ww, wh] = SLAB.window
    const out: PoseLayer[] = [{ path: 'props/slab/back.png', tint: null, mat, size, bone: `hand_${s}` }]
    if (opts.card) out.push({ path: opts.card, tint: null, mat: mul(mat, translate(wx, wy)), size: { w: ww, h: wh }, bone: `hand_${s}`, card: true })
    out.push({ path: 'props/slab/front.png', tint: null, mat, size, bone: `hand_${s}` })
    return out
  }
  for (const s of ['r', 'l'] as const) {
    groups[`leg_${s}`] = [...piece('body', 'base', `shin_${s}`, `shin_${s}`), ...piece('body', 'base', `thigh_${s}`, `thigh_${s}`)]
    groups[`upperarm_${s}`] = [...piece('body', 'base', `upperarm_${s}`, `upperarm_${s}`), ...piece('top', c.top, `upperarm_${s}`, `upperarm_${s}`)]
    groups[`lowerarm_${s}`] = [...prop(s), ...hand(s), ...piece('body', 'base', `forearm_${s}`, `forearm_${s}`), ...piece('top', c.top, `forearm_${s}`, `forearm_${s}`)]
  }
  const order = (v4.order as string[]).filter((g) => g !== 'front' && !fr.front.includes(g))
  return [...order, ...fr.front].flatMap((g) => groups[g] ?? [])
}

/* ───────────── framing ───────────── */

/** Head to toe with room for arms out to the sides or up: square, a little wider than the canvas. */
export const POSED_FULL: Box = { x: -200, y: 40, w: 1424, h: 1424 }
/** A pose's tile in the studio: the whole figure, arms and all. */
export const POSE_TILE: Box = { x: -230, y: 20, w: 1484, h: 1484 }
