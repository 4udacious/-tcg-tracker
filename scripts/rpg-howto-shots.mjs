// Takes the pictures on the battle game's how-to cards (HOWTO in public/rpg/game.js): each mini game, played in a
// real wild battle and frozen at the moment it's done right, saved as public/rpg/a/howto/<key>.webp.
//
//   npm run howto:shots            every picture
//   npm run howto:shots -- swing   just these
//
// Chromium: set CHROMIUM_PATH, as for `npm run test:rpg`.
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { openGame } from '../tests/rpg/harness.mjs'

const OUT = fileURLToPath(new URL('../public/rpg/a/howto/', import.meta.url))
const only = process.argv.slice(2)

const { page, bot, close } = await openGame({ mode: 'play' })
await page.addInitScript(() => { window.__noHowTo = true })
await page.evaluate(() => { window.__noHowTo = true })
await bot.finishTutorial()
await page.evaluate(() => { for (const p of window.__vvm.party) p.hp = p.stats.hp; window.__vvm.renderTools() })
// A wild battle, to the FIGHT menu: the backdrop for every picture.
await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
const fightShown = () => page.evaluate(() => !!document.querySelector('[data-act=fight]')?.offsetParent)
for (let tries = 0; tries < 5 && !(await bot.inBattle()); tries++) {
  await page.evaluate(() => document.getElementById('home').click())
  for (let i = 0; i < 25 && !(await bot.inBattle()); i++) await bot.step()
}
for (let i = 0; i < 120 && !(await fightShown()); i++) await bot.step()
if (!(await fightShown())) throw new Error('no battle to take pictures in')
await page.evaluate(() => { document.getElementById('l1').textContent = ''; document.getElementById('l2').textContent = '' })

/** Where a Pokémon stands, in #fx's own coordinates (as the battle passes them to the mini games). */
const centre = (id) => page.evaluate((id) => {
  const f = document.getElementById('fx').getBoundingClientRect(), r = document.querySelector(`#${id} img`).getBoundingClientRect()
  return { x: Math.round(r.left - f.left + r.width / 2), y: Math.round(r.top - f.top + r.height / 2) }
}, id)
const E = await centre('enemy'), P = await centre('player')

const kb = page.keyboard
const wait = (ms) => page.waitForTimeout(ms)
/** Starts a mini game in the page (not waited on): `fn` names it on window.__vvm, `args` its arguments. */
const start = (fn, ...args) => page.evaluate(([fn, args]) => { window.__shot = window.__vvm[fn](...args) }, [fn, args])
const done = () => page.evaluate(() => window.__shot)
/** Holds the page still: its clock, so the mini games' own loops draw the same frame, and its animations. */
const freeze = () => page.evaluate(() => {
  const t = performance.now(); window.__now = performance.now; performance.now = () => t
  window.__anims = document.getAnimations().filter((a) => a.playState === 'running'); for (const a of window.__anims) a.pause()
})
const thaw = () => page.evaluate(() => { performance.now = window.__now; for (const a of window.__anims) a.play() })
/** The whole battle (both screens, so the buttons show too), frozen, as a webp. */
async function shoot(key) {
  await freeze(); await wait(80)
  const box = await page.locator('#battleL').boundingBox()
  const png = await page.screenshot({ clip: box, scale: 'device' })
  await mkdir(OUT, { recursive: true })
  await sharp(png).resize({ width: 520, withoutEnlargement: true }).webp({ quality: 82 }).toFile(OUT + key + '.webp')
  console.log('saved', key)
  await thaw()
}
/** Keys as the game reads them: dispatched in the page, on its own clock, for the timed ones. */
const tapAt = (ats) => page.evaluate(async (ats) => {
  const key = (type) => dispatchEvent(new KeyboardEvent(type, { key: 'x' }))
  for (const t of ats) { while (performance.now() < t - 4) await new Promise((r) => setTimeout(r, 2)); key('keydown'); await new Promise((r) => setTimeout(r, 30)); key('keyup') }
}, ats)
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000, polling: 5 })

const SHOTS = {
  async charge() {
    await start('chargeTap', E.x, E.y); await wait(150); await kb.down('x')
    await until(() => parseFloat(document.querySelector('.meter .fill')?.style.height) >= 88)
    await shoot('charge'); await kb.up('x')
  },
  async mash() {
    await start('mashStrike', 14); await wait(100)
    for (let i = 0; i < 11; i++) { await kb.press('x'); await wait(30) }
    await shoot('mash'); for (let i = 0; i < 4; i++) await kb.press('x')
  },
  async swipe() {
    await start('swipeSeq', 3, 6000); await wait(150)
    const arrows = await page.$$eval('#padCue i', (is) => is.map((i) => i.textContent))
    const k = { '◀': 'ArrowLeft', '▲': 'ArrowUp', '▼': 'ArrowDown', '▶': 'ArrowRight' }
    await kb.press(k[arrows[0]]); await wait(120); await kb.press(k[arrows[1]]); await wait(120)
    await shoot('swipe'); await kb.press(k[arrows[2]])
  },
  async twin() {
    const t0 = await page.evaluate(() => performance.now())
    await start('twinTap', E.x, E.y, 820, 1)
    await tapAt([t0 + 820]); await until((t) => performance.now() > t, t0 + 1080)
    await shoot('twin')
  },
  async track() {
    await start('trackHold', E.x, E.y, 5000, 1); await wait(100)
    // Hold A while the dot is in the bright arc, then the picture.
    await until(() => {
      const b = document.querySelector('.track'); if (!b) return false
      const d = b.querySelector('.dot'), x = parseFloat(d.style.left) - 56, y = parseFloat(d.style.top) - 56
      const a = (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360, from = parseFloat(/from (-?[\d.]+)deg/.exec(b.querySelector('.arc').style.background)?.[1])
      return Math.abs(((a - (from + 60) + 540) % 360) - 180) < 25
    })
    await kb.down('x'); await wait(120); await shoot('track'); await kb.up('x')
  },
  async rhythm() {
    const t0 = await page.evaluate(() => performance.now())
    await start('rhythmTap', E.x, E.y, 440)
    const b = t0 + 880
    await tapAt([b, b + 440]); await until((t) => performance.now() > t, b + 880 + 40); await tapAt([b + 880 + 50])
    await shoot('rhythm')
  },
  async vanish() {
    await start('vanishTap', E.x, E.y, 1)
    await until(() => document.querySelector('.vanish.show')); await shoot('vanish'); await kb.press('x')
  },
  async pick() {
    await start('pickStone', E.x, E.y, 1)
    await until(() => document.querySelector('.stone.glow'))
    const i = await page.$$eval('.stone', (s) => s.findIndex((x) => x.classList.contains('glow')))
    await kb.press(['ArrowLeft', 'ArrowUp', 'ArrowRight'][i]); await wait(40); await shoot('pick')
  },
  async swing() {
    await start('swingTap', E.x, E.y, 1)
    await until(() => { const n = document.querySelector('.swing .needle'); return n && Math.abs(parseFloat(n.style.left) - 50) < 2 })
    await kb.press('x'); await wait(30); await shoot('swing')
  },
  async dash() {
    await start('dashTap', E.x, E.y, 1)
    await until(() => document.querySelector('.lights.go')); await wait(60); await shoot('dash'); await kb.press('x')
  },
  async chomp() {
    await start('chompTap', E.x, E.y, 1); await until(() => document.querySelector('.jaws')?.dataset.at)
    const at = await page.$eval('.jaws', (j) => j.dataset.at.split(',').map(Number))
    await tapAt([at[0]]); await until((t) => performance.now() > t, at[1] - 10); await shoot('chomp'); await tapAt([at[1]])
  },
  async gust() {
    await start('gustTap', E.x, E.y, 1, 'bug'); await until(() => document.querySelector('.gust')?.dataset.at)
    const at = await page.$eval('.gust', (j) => j.dataset.at.split(',').map(Number))
    await tapAt([at[0], at[1]]); await until((t) => performance.now() > t, at[2] - 15); await shoot('gust'); await tapAt([at[2], at[3]])
  },
  async rps() {
    await page.evaluate(() => { globalThis.__forceRps = 2 })   // it throws scissors: rock wins
    await start('rpsThrow', E.x, E.y, 1)
    await until(() => document.querySelector('.rps.shoot')); await kb.press('ArrowLeft'); await until(() => document.querySelector('.rps.won'))
    await wait(60); await shoot('rps')
  },
  async rpsDefend() {
    await page.evaluate(() => { globalThis.__forceRps = 0 })   // it throws rock: paper wins
    await start('rpsGame', P.x, P.y, 1, true)
    await until(() => document.querySelector('.rps.shoot')); await kb.press('ArrowUp'); await until(() => document.querySelector('.rps.won'))
    await wait(60); await shoot('rpsDefend')
  },
  async guard() {
    const t0 = await page.evaluate(() => performance.now())
    await start('holdGuard', P.x, P.y, 1400); await kb.down('z')
    await until((t) => performance.now() > t, t0 + 1300); await shoot('guard'); await wait(150); await kb.up('z')
  },
}

try {
  for (const [key, take] of Object.entries(SHOTS)) {
    if (only.length && !only.includes(key)) continue
    await take(); await done(); await wait(300)
    await page.evaluate(() => { globalThis.__forceRps = undefined })
  }
} finally { await close() }
