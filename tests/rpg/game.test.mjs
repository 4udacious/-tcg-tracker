// The battle game, checked in a real browser. Run with `npm run test:rpg`
// (RPG_QUICK=1 skips the demos and the played battles).
//
// This file is the quick checks. The long played-through tests are split
// across play-a, play-b and play-c, which run side by side with this one
// (--test-concurrency=4: one Chromium each), and the music tests run on their
// own afterwards (music.test.mjs), since they measure timing under load.
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { openGame } from './harness.mjs'
import { simulate, SKILLS, AIMS } from './sim.mjs'

const quick = !!process.env.RPG_QUICK

test('index.html loads game.js at the address of this version (browsers keep each one for good)', async () => {
  // next.config.ts caches /rpg/game.js?v=… for a year, so the tag must change whenever the file does.
  const { readFile } = await import('node:fs/promises'), { createHash } = await import('node:crypto')
  const js = await readFile(new URL('../../public/rpg/game.js', import.meta.url)), html = await readFile(new URL('../../public/rpg/index.html', import.meta.url), 'utf8')
  const tag = html.match(/game\.js\?v=([0-9a-f]+)/)?.[1]
  assert.equal(tag, createHash('sha1').update(js).digest('hex').slice(0, 10), 'bump the ?v= tag in index.html to the first 10 hex digits of game.js\'s SHA-1')
})

test("the dev panel's Music picker names every song by hand, each once (none left for the code to tack on unnamed)", async () => {
  const html = readFileSync(new URL('../../public/rpg/index.html', import.meta.url), 'utf8')
  const js = readFileSync(new URL('../../public/rpg/game.js', import.meta.url), 'utf8')
  const pick = html.slice(html.indexOf('id="musicPick"'), html.indexOf('</select>', html.indexOf('id="musicPick"')))
  const opts = [...pick.matchAll(/<option value="(\w+)">/g)].map((m) => m[1])
  assert.equal(new Set(opts).size, opts.length, 'each song once')
  const songs = Object.keys(JSON.parse(readFileSync(new URL('../../public/rpg/music.json', import.meta.url), 'utf8')).songs)
  const classics = [...js.matchAll(/^SONGS\.(\w+Classic) =/gm)].map((m) => m[1])
  assert.deepEqual([...songs, ...classics].filter((n) => !opts.includes(n)), [], 'every rendered song, and every classic version, has an option in index.html')
})

test("your look (LOOK): every character's pictures are there, the poses are the app's, and Alex's lines fit", async () => {
  const { existsSync } = await import('node:fs')
  const cat = JSON.parse(readFileSync(new URL('../../public/characters/catalog.json', import.meta.url), 'utf8')).characters
  // The app's poses and their names (lib/characters/index.ts), which the game's LOOK repeats.
  const lib = readFileSync(new URL('../../lib/characters/index.ts', import.meta.url), 'utf8')
  const poses = [...lib.match(/export const POSES = \[([^\]]+)\]/)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1])
  const labels = Object.fromEntries([...lib.match(/POSE_LABELS[^{]*\{([^}]+)\}/)[1].matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]))
  assert.ok(cat.length >= 20 && cat.every((c) => /^CH[0-9]{3}$/.test(c.id) && c.name && c.palettes.length >= 1 && (c.palettes.length >= 3 || c.id === 'CH034') && c.palettes[0].slug === 'original'), 'every character, their own colours first (three or more; Conan comes in one)')
  // A first name each, and how they stand (scripts/characters-import.mjs: NAMES, HEIGHTS, and their body in the figure).
  assert.ok(cat.every((c) => /^[A-Z][a-z]+$/.test(c.name)) && new Set(cat.map((c) => c.name)).size === cat.length, 'a first name each, all different')
  assert.ok(cat.every((c) => c.height >= 0.6 && c.height <= 1.1 && c.stand > 0.7 && c.stand <= 1 && c.foot >= 0 && c.foot < 0.15 && c.mid > 0.3 && c.mid < 0.7), 'their heights, and where their standing body is')
  const missing = []
  for (const c of cat) for (const p of c.palettes) for (const pose of poses) for (const f of [`${pose}.webp`, `${pose}-head.webp`]) {
    if (!existsSync(new URL(`../../public/characters/${c.id}/${p.slug}/${f}`, import.meta.url))) missing.push(`${c.id}/${p.slug}/${f}`)
  }
  assert.deepEqual(missing, [], 'a whole figure and a head for every character, colours and pose')
  const g = await openGame()
  try {
    const r = await g.page.evaluate((cat) => ({ poses: LOOK.poses, labels: LOOK.labels,
      lines: Object.values(LOOK_LINES).every((ls) => ls.length && ls.every((l) => typeof l === 'string' && l.length < 110)),
      read: [lookOf({ c: 'CH014', p: 'mint', pose: 'victory' }), lookOf({ c: 'CH014', p: 'mint' }), lookOf({ c: 'CH14', p: 'mint', pose: 'victory' }), lookOf({ c: 'CH014', p: 'Mint!' }), lookOf(null)],
      // On the picker's spotlight (its numbers in pickLook), the tallest's head stays under their name; beside Alex, on the screen.
      tooTall: cat.filter((c) => { const on = lookFit(c, 150, 28), met = lookFit(c, 154, 44); return 240 - on.b - on.h + (1 - c.stand - c.foot) * on.h < 44 || 240 - met.b - met.h < 0 }).map((c) => c.id),
      // Standing, the shortest is well below the tallest: the figures aren't all one size any more.
      sizes: [cat.reduce((a, c) => (c.height < a.height ? c : a)), cat.reduce((a, c) => (c.height > a.height ? c : a))].map((c) => lookFit(c, 150, 28).h) }), cat)
    assert.deepEqual(r.poses, poses, "the game's poses are the app's")
    assert.deepEqual(r.labels, labels, 'and have the same names')
    assert.ok(r.lines, "every one of Alex's lines fits the box")
    assert.deepEqual(r.tooTall, [], 'everyone fits the picker and the scene with Alex at their height')
    assert.ok(r.sizes[0] < r.sizes[1] * 0.8, `the shortest stands well below the tallest (${r.sizes})`)
    assert.deepEqual(r.read, [{ c: 'CH014', p: 'mint', pose: 'victory' }, { c: 'CH014', p: 'mint', pose: 'neutral' }, null, null, null], "a saved look is read back, or ignored if it isn't one")
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("the drawn characters' colourways nobody has picked are everyday trainers (MALIK's slot, dressed), but never Malik himself, and a taken one never turns up", async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForFunction(() => window.__vvm?.drawnTrainer, null, { timeout: 15000 })
    const r = await page.evaluate(async () => {
      const v = window.__vvm, cat = await v.lookCatalog(), all = cat.flatMap((c) => c.palettes.map((p) => `${c.id}/${p.slug}`))
      const roll = (n) => Array.from({ length: n }, () => v.drawnTrainer())
      const art = (T) => ART[T.body].split('/').slice(2, 4).join('/')
      // Every colourway but Malik's Plum & Rose and all of Riley's is someone's... then all of them.
      v.setLook({ c: 'CH001', p: 'original', pose: 'neutral' })
      v.setLookTaken(all.filter((k) => k !== 'CH031/plum_rose' && !k.startsWith('CH001/')))
      const some = roll(60)
      v.setLook(null); v.setLookTaken(all)
      const none = v.drawnTrainer()
      v.setLookTaken(all.filter((k) => !k.startsWith('CH031/')))
      const onlyMalik = v.drawnTrainer()
      v.setLookTaken([])
      const free = roll(200), crew = Array.from({ length: 300 }, () => v.randomTrainers(1)[0])
      return { some: [...new Set(some.map(art))].sort(), none, onlyMalik, kinds: new Set(free.map((T) => T.short)).size,
        noMalik: free.every((T) => T.short !== 'MALIK' && !art(T).startsWith('CH031/')) && crew.every((T) => T.short !== 'MALIK' && T.drawn?.c !== 'CH031'),
        others: free.every((T) => T.intro === DRAWN_LINES.intro && trainerKey(T) === 'MALIK' && ART[T.vs] && ART[T.face] && ART[T.down] && ART[T.faceDown] && ART[T.win]) }
    })
    assert.ok(r.some.length >= 2 && r.some.every((k) => k.startsWith('CH001/') && k !== 'CH001/original'), `only free colourways, not yours, anyone's or Malik's (${r.some})`)
    assert.equal(r.onlyMalik, null, "Malik's own colourways never turn up, even when they're the only free ones")
    assert.ok(r.noMalik, 'Sneakerhead Malik is out of the everyday trainers (Alex, 2026-12-24)')
    assert.equal(r.none, null, "nobody when every colourway is someone's")
    assert.ok(r.kinds >= 10 && r.others, `many characters, with the everyday lines, Malik's team and every picture (${r.kinds})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("a battle line too long for the message box wraps onto the next line (and gets smaller only if two can't hold it)", async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForFunction(() => window.__vvm?.msg0, null, { timeout: 15000 })
    const r = await g.page.evaluate(() => {
      document.getElementById('battleL').style.display = 'block'
      const fits = () => [...document.querySelectorAll('#msg p')].every((p) => p.scrollWidth <= p.clientWidth)
      const shown = () => [...document.querySelectorAll('#msg p')].map((p) => p.textContent)
      const out = {}
      window.__vvm.msg0('Your guard broke!', "The next hit can't be defended. Dodging and waiting rebuild it.")   // the guard-break hint ran off the box
      out.hint = { fits: fits(), lines: shown(), size: document.getElementById('msg').style.fontSize }
      window.__vvm.msg0('What will SANDSHREW do?', 'Pick for each of yours, then it plays out.')
      out.short = { lines: shown(), size: document.getElementById('msg').style.fontSize }
      window.__vvm.msg0('Your guard broke! The next hit',"can't be defended. Dodging, waiting and IRON DEFENSE rebuild it.")
      out.long = { fits: fits(), size: document.getElementById('msg').style.fontSize }
      return out
    })
    assert.ok(r.hint.fits, `the hint fits: ${r.hint.lines.join(' / ')}`)
    assert.equal(r.hint.lines.join(' '), "Your guard broke! The next hit can't be defended. Dodging and waiting rebuild it.")
    assert.deepEqual(r.short, { lines: ['What will SANDSHREW do?', 'Pick for each of yours, then it plays out.'], size: '' }, 'lines that fit stay as written, at full size')
    assert.ok(r.long.fits && r.long.size, `too long for two lines: smaller, and still inside the box (${JSON.stringify(r.long)})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('loads cleanly, and every species has its sprites and cry', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(1000)
    const broken = await g.page.evaluate(async () => {
      const ids = new Set([...DATA.starters, ...DATA.wild, ...DATA.trainer, ...DATA.forms].map((s) => s.id))
      const img = (src) => new Promise((ok) => { if (!src) return ok(false); const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = src })
      const bad = []
      for (const id of ids) {
        for (const k of [id, id + 'b']) if (!(await img(ART[k]))) bad.push(`sprite ${k}`)
        if (!ART['cry:' + id] || !(await fetch(ART['cry:' + id], { method: 'HEAD' })).ok) bad.push(`cry ${id}`)
      }
      return bad
    })
    assert.deepEqual(broken, [])
    assert.equal(await g.page.evaluate(() => getComputedStyle(document.documentElement).touchAction), 'manipulation', 'no double-tap zoom')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a quick double tap on a phone: no double-tap scroll, and both taps still count', async () => {
  const g = await openGame({ touch: true })
  try {
    const { page } = g
    await page.waitForTimeout(800)
    await page.evaluate(() => {
      const b = document.createElement('button'); b.id = 'dt'; b.textContent = 'tap'; b.style.cssText = 'position:fixed;left:20px;top:20px;width:120px;height:60px;z-index:99999'
      window.__dt = { clicks: 0, prevented: [] }
      b.addEventListener('click', () => window.__dt.clicks++)
      document.body.append(b)
      addEventListener('touchend', (e) => setTimeout(() => window.__dt.prevented.push(e.defaultPrevented)), { capture: false })
    })
    await page.touchscreen.tap(80, 50); await page.waitForTimeout(120); await page.touchscreen.tap(80, 50)
    await page.waitForTimeout(600)
    await page.touchscreen.tap(80, 50)   // a slow third tap: the browser's own
    await page.waitForTimeout(600)
    // A double tap whose second tap is held a moment (a hard tap through "A critical hit!"): iOS counts from the first
    // tap's end to the second's start, so it's a double tap though the two ends are 480 ms apart.
    const cdp = await page.context().newCDPSession(page), pt = [{ x: 80, y: 50 }]
    await page.touchscreen.tap(80, 50); await page.waitForTimeout(180)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }); await page.waitForTimeout(300)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(300)
    const r = await page.evaluate(() => window.__dt)
    assert.equal(r.clicks, 5, 'every tap clicked once')
    assert.deepEqual(r.prevented, [false, true, false, false, true], 'only the quick second taps have their default cancelled, a held one too')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('your aim off (accuracy down, an evasive target, confused) shows on every input, not just rings, and narrows its windows', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(async () => {
      document.getElementById('home').style.display = 'none'; document.getElementById('battleL').style.display = 'block'
      const v = window.__vvm, fx = document.getElementById('fx'), key = (type, k = 'x') => dispatchEvent(new KeyboardEvent(type, { key: k }))
      const wait = (ms) => new Promise((res) => setTimeout(res, ms))
      /** Starts an input, reads how its pieces look (and anything else asked), then lets it finish. */
      const look = async (sel, start, extra = () => null, finish = async () => {}) => {
        const done = start(); let out = null
        for (let i = 0; i < 100 && !out; i++) {
          const els = [...document.querySelectorAll(sel)]
          if (els.length) { await wait(60); out = { cls: [...new Set(els.flatMap((e) => [...e.classList].filter((c) => ['wobble', 'veil', 'dazzle'].includes(c))))].sort(), dazzle: els[0].dataset.dazzle ?? null, veil: els[0].dataset.veil ?? null, extra: extra(els) } }   // a frame in, once it's drawn
          else await wait(15)
        }
        await finish(); await done; return out
      }
      const tap = async () => { key('keydown'); await wait(60); key('keyup') }
      const zone = (els) => parseFloat(els[0].querySelector('.zone').style.height)
      const span = (els) => [...els[0].querySelector('.arc').style.background.matchAll(/([\d.]+)deg/g)].map((m) => +m[1])[2]   // from, 0, the arc's end
      const runs = async () => ({
        charge: await look('.meter', () => v.chargeTap(220, 74, 0.6), zone, tap),
        track: await look('.track', () => v.trackHold(220, 74, 250, 0.6), span),
        stones: await look('.stone', () => v.pickStone(220, 74, 0.6)),
        shadow: await look('.vanish', () => v.vanishTap(220, 74, 0.6), () => null, tap),
        arrows: await look('#padCue i', () => v.swipeSeq(3, 300, 0.6)),
        needle: await look('.swing', () => v.swingTap(220, 74, 0.6), (els) => parseFloat(els[0].querySelector('.red').style.width), tap),
        lights: await look('.lights', () => v.dashTap(220, 74, 0.6), () => null, tap),
        jaws: await look('.jaws', () => v.chompTap(220, 74, 0.6)),
        motes: await look('.gust .goal', () => v.gustTap(220, 74, 0.6, 'grass')),
        hands: await look('.rps', () => v.rpsThrow(220, 74, 0.6)),
      })
      v.aim({ blind: 2, veil: 1, wobble: true }); const off = await runs()
      v.aim({}); const plain = await look('.meter', () => v.chargeTap(220, 74), zone, tap)
      return { off, plain, normalSpan: await look('.track', () => v.trackHold(220, 74, 250), span), normalRed: await look('.swing', () => v.swingTap(220, 74), (els) => parseFloat(els[0].querySelector('.red').style.width), tap) }
    })
    for (const [k, x] of Object.entries(r.off)) {
      assert.ok(x, `${k}: shown`)
      assert.deepEqual(x.cls, ['dazzle', 'veil', 'wobble'], `${k}: dazzled, flickering and wobbling, like a ring`)
      assert.equal(x.dazzle, '2', `${k}: dazzled as far as the accuracy fell`); assert.equal(x.veil, '1')
    }
    assert.ok(r.off.charge.extra < r.plain.extra * 0.7, `the gold zone narrower (${r.off.charge.extra}% against ${r.plain.extra}%)`)
    assert.ok(r.off.needle.extra < r.normalRed.extra * 0.7, `the punches' red narrower (${r.off.needle.extra}% against ${r.normalRed.extra}%)`)
    assert.ok(r.off.track.extra < r.normalSpan.extra * 0.7, `the bright arc narrower (${r.off.track.extra}° against ${r.normalSpan.extra}°)`)
    assert.deepEqual(r.plain.cls, [], 'with your aim true, none of it')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a tracking move (Aurora Beam, Flamethrower…): holding just while the dot is in the arc is PERFECT; holding throughout or never isn\'t', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    // Plays the real input: each frame, reads the dot's and the arc's angles off the screen and holds A (or not).
    const play = (how) => page.evaluate(async (how) => {
      const key = (type) => dispatchEvent(new KeyboardEvent(type, { key: 'x' }))
      let held = false, done = false
      const steer = async () => {
        while (!done) {
          const box = document.querySelector('.track')
          if (box) {
            const dot = box.querySelector('.dot'), arc = box.querySelector('.arc')
            const a = (Math.atan2(parseFloat(dot.style.left) - 56, 56 - parseFloat(dot.style.top)) * 180 / Math.PI + 360) % 360
            const m = /from (-?[\d.]+)deg/.exec(arc.style.background), from = m ? +m[1] : 0
            const span = parseFloat(/0 ([\d.]+)deg/.exec(arc.style.background)?.[1] ?? '120'), mid = (from + span / 2 + 360) % 360
            const inside = Math.abs(((a - mid + 540) % 360) - 180) <= span / 2 - 4
            const want = how === 'arc' ? inside : how === 'always'
            if (want !== held) { key(want ? 'keydown' : 'keyup'); held = want }
          }
          await new Promise((r) => setTimeout(r, 8))
        }
      }
      const s = steer(); const grade = await window.__vvm.trackHold(160, 120); done = true; await s
      if (held) key('keyup')
      return grade.label ?? grade.name ?? grade.text ?? JSON.stringify(grade)
    }, how)
    const arc = await play('arc'), always = await play('always'), never = await play('never')
    assert.match(arc, /PERFECT/, `holding just while the dot is in the arc: ${arc}`)
    assert.doesNotMatch(always, /PERFECT/, `holding the whole time isn't PERFECT: ${always}`)
    assert.match(never, /MISS/, `never holding misses: ${never}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in a 2v2, a move\'s input against the foe on the right stays on screen: the charge meter (Shadow Ball), Stone Edge\'s stones, the track and the twin rings', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(async () => {
      document.getElementById('home').style.display = 'none'; document.getElementById('battleL').style.display = 'block'   // the battle screen, where the inputs show
      const v = window.__vvm, fx = document.getElementById('fx'), key = (type) => dispatchEvent(new KeyboardEvent(type, { key: 'x' }))
      const wait = (ms) => new Promise((res) => setTimeout(res, ms))
      /** Starts an input, reads where its pieces sit (in the screen's own pixels), then lets it finish. */
      const span = async (sel, start, finish = async () => {}) => {
        const done = start(); let box = null
        for (let i = 0; i < 100 && !box; i++) {
          const els = [...fx.querySelectorAll(sel)]
          if (els.length) box = { left: Math.min(...els.map((e) => e.offsetLeft)), right: Math.max(...els.map((e) => e.offsetLeft + e.offsetWidth)) }
          else await wait(20)
        }
        await finish(); await done; return box
      }
      const tap = async () => { key('keydown'); await wait(80); key('keyup') }
      const { x, y } = v.DUO_AT.e[1]
      return {
        x, width: fx.clientWidth,
        charge: await span('.meter', () => v.chargeTap(x, y), tap),
        oneOnOne: await span('.meter', () => v.chargeTap(220, 74), tap),   // a 1v1 foe's spot: as it always was
        stones: await span('.stone', () => v.pickStone(x, y)),
        track: await span('.track', () => v.trackHold(x, y, 300)),
        twin: await span('.ring', () => v.twinTap(x, y, 300, 1)),
        swing: await span('.swing', () => v.swingTap(x, y), tap),
        lights: await span('.lights', () => v.dashTap(x, y), tap),
        jaws: await span('.jaws', () => v.chompTap(x, y)),
        gust: await span('.gust .goal', () => v.gustTap(x, y)),
        rps: await span('.rps', () => v.rpsThrow(x, y)),
      }
    })
    for (const k of ['charge', 'stones', 'track', 'twin', 'swing', 'lights', 'jaws', 'gust', 'rps']) assert.ok(r[k] && r[k].left >= 2 && r[k].right <= r.width - 2, `${k}: ${JSON.stringify(r[k])} inside 0-${r.width}`)
    assert.ok(r.charge.left > r.x, 'the meter still beside the foe, on its right')
    assert.equal(r.oneOnOne.left, 266, 'against one foe, the meter where it always was')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Lv 100 is the cap: no EXP past it on the field, a save from past it comes back to it, stats and all', async () => {
  const g = await openGame()
  try {
    const { page } = g
    // A save from before the cap held on the field: a Lucario at Lv 103 (in the party) and a Gyarados at Lv 101 (in the Box).
    await page.evaluate(() => {
      const at = (n, lv) => { const m = individual(speciesByName(n), lv, Math.random); m.hp = m.stats.hp; learnAtLevel(m); return m }
      localStorage.setItem('vvm-save', JSON.stringify({ v: 1, at: Date.now(), party: [at('LUCARIO', 103), at('CHARMANDER', 99)], box: [at('GYARADOS', 101)],
        bag: { ball: 1 }, wallet: 10, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
    })
    await page.reload(); await page.click('#mPlay'); await page.waitForFunction(() => window.__vvm?.party.length === 2, null, { timeout: 15000 })
    const r = await page.evaluate(async () => {
      const v = window.__vvm, [luc, chr] = v.party, gya = window.__vvm.box?.[0] ?? null
      const ok100 = (m) => m.level === 100 && JSON.stringify(m.stats) === JSON.stringify(statsAt(m, 100)) && m.hp <= m.stats.hp
      const loaded = { luc: luc.level, lucStats: ok100(luc), lucFull: luc.hp === luc.stats.hp }
      await v.gainExp(luc, 50000)   // at the cap: nothing
      await v.gainExp(chr, 5000000)   // far more than Lv 99 to 100 needs: stops at 100
      return { ...loaded, lucAfter: luc.level, lucExp: luc.exp, chr: chr.level, chrStats: ok100(chr), gya: gya?.level ?? null }
    })
    assert.equal(r.luc, 100, 'a Lv 103 Pokémon from an old save loads at Lv 100'); assert.ok(r.lucStats, 'with its Lv 100 stats'); assert.ok(r.lucFull, 'and still at full HP')
    if (r.gya != null) assert.equal(r.gya, 100, 'the same for one in the Box')
    assert.deepEqual([r.lucAfter, r.lucExp], [100, 0], 'a Lv 100 Pokémon gains no EXP')
    assert.equal(r.chr, 100, 'a Lv 99 Pokémon given far more EXP than it needs stops at Lv 100'); assert.ok(r.chrStats)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('difficulty: Normal changes nothing; Easy, Hard, a losing streak and a sweeping streak tune the trainer and their levels', async () => {
  const g = await openGame()
  try {
    const r = await g.page.evaluate(() => {
      const L = GYMS[0], plain = tunedTrainer(L, foeTune('normal', 0, 0))
      const easy = tunedTrainer(L, foeTune('easy')), hard = tunedTrainer(L, foeTune('hard'))
      const lost1 = foeTune('normal', 1), lost2 = foeTune('normal', 2), lost5 = foeTune('normal', 5)
      const sw3 = foeTune('normal', 0, 3), sw5 = foeTune('normal', 0, 5), both = foeTune('normal', 2, 5)
      const team = leaderLevels(L).map((lv, i) => individual(speciesByName(L.team[i]) ?? DATA.trainer.find((t) => t.name === L.team[i]), lv, Math.random))
      const before = team.map((m) => m.level), hp = team.map((m) => m.stats.hp)
      tunedTeam(team, 2)
      localStorage.setItem('tcg-settings', JSON.stringify({ difficulty: 'hard' })); const fromSettings = difficultyMode()
      localStorage.setItem('tcg-settings', JSON.stringify({ difficulty: 'nonsense' })); const fallback = difficultyMode()
      localStorage.removeItem('tcg-settings')
      return { same: plain === L, easy: [easy.parry < L.parry, easy.ringMul > 1, easy.best < 0.7, easy !== L, L.parry === PARRY.gym], hard: [hard.parry > L.parry, hard.ringMul < 1, hard.best > 0.7],
        lv: [foeTune('easy').lv, foeTune('hard').lv], lost1: isPlainTune(lost1), lost2: [lost2.parry < 1, lost2.lv], lost5: [lost5.lv, lost5.parry < lost2.parry],
        sw3: [sw3.lv, sw3.parry > 1], sw5: [sw5.lv, sw5.best > 0], both: [both.lv, both.parry < 1],
        team: team.map((m, i) => m.level - before[i]), stats: team.every((m, i) => m.stats.hp > hp[i] && m.hp === m.stats.hp), fromSettings, fallback, shiny: [DIFFICULTY_SHINY.normal, DIFFICULTY_SHINY.hard] }
    })
    assert.ok(r.same, 'Normal with no streak hands back the trainer itself')
    assert.deepEqual(r.easy, [true, true, true, true, true], 'Easy: fewer parries, slower rings, softer move picks, on a copy (the leader is untouched)')
    assert.deepEqual(r.hard, [true, true, true], 'Hard: more parries, faster rings, sharper picks')
    assert.deepEqual(r.lv, [-1, 1], 'Easy a level down, Hard a level up')
    assert.ok(r.lost1, 'one loss changes nothing')
    assert.deepEqual(r.lost2, [true, 0], 'two in a row: they ease off')
    assert.deepEqual(r.lost5, [-1, true], 'three or more: a level down, and easier still')
    assert.deepEqual(r.sw3, [0, true], 'three sweeps: sharper play')
    assert.deepEqual(r.sw5, [1, true], 'five: a level up too')
    assert.deepEqual(r.both, [0, true], 'a losing streak wins over a sweeping one')
    assert.deepEqual(r.team, r.team.map(() => 2), 'the team moves up together')
    assert.ok(r.stats, 'with stats to match, at full HP')
    assert.equal(r.fromSettings, 'hard', 'the mode comes from the app\'s Settings')
    assert.equal(r.fallback, 'normal')
    assert.deepEqual(r.shiny, [1, 2], 'Hard doubles the shiny odds')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('battle rules', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const mon = (n, lv, extra = {}) => { const s = speciesByName(n); const m = { ...structuredClone(s), level: lv, ivs: { hp: 15, attack: 15, defense: 15, 'special-attack': 15, 'special-defense': 15, speed: 15 }, nature: ['Hardy'], ...extra }; m.stats = statsAt(m, lv); m.hp = m.stats.hp; return m }
      const defend = (btn, dt, low = btn === 'up') => { const x = defendResult(btn && { btn }, dt, low, 1); return `${x.r}${x.perfect ? '*' : ''}` }
      const tox = { hp: 160, stats: { hp: 160 }, status: 'tox', toxN: 0 }
      const sleeper = { status: 'slp', sleep: 2 }
      const lands = (label, mult) => Array.from({ length: 4000 }, () => statusLands(SUPPORT.SING, { label, mult }, Math.random)).filter(Boolean).length / 4000
      const sched = levelMoves(mon('TREECKO', 5)).map(([lv]) => lv)
      // Rarity: how often a rare species is in a weekly pool of 6, over many draws.
      let withRare = 0
      for (let i = 0; i < 3000; i++) {
        const left = [...DATA.wild], pool = []
        while (pool.length < 6) pool.push(left.splice(left.indexOf(weightedPick(left, rarityWeight, Math.random)), 1)[0])
        if (pool.some((w) => rarityOf(w) === 'rare')) withRare++
      }
      return {
        defend: [defend('a', 20), defend('a', 60), defend('a', 100), defend('b', 150), defend('b', 200), defend('up', 30), defend('up', 180), defend(null, 0)],
        tox: [statusTick(tox), statusTick(tox), statusTick(tox)],
        sleep: [statusAtAction(sleeper, Math.random), statusAtAction(sleeper, Math.random), statusAtAction(sleeper, Math.random)],
        sing: { perfect: lands('PERFECT', 1.6), good: lands('GOOD', 1), miss: lands('MISS', 0.7) },
        // Every status move, by timing: never certain, better timing always at least as likely, MISS never.
        statusOdds: Object.entries(SUPPORT).filter(([, m]) => ['status', 'confuse', 'swagger', 'seed', 'yawn'].includes(m.effect)).map(([n, m]) => [n, ...['PERFECT', 'GREAT', 'GOOD', 'OK', 'MISS'].map((l) => statusOdds(m, l))]),
        sorted: sched.every((lv, i) => i === 0 || sched[i - 1] <= lv),
        eeveeEvo: evoText(speciesByName('EEVEE')),
        cantDefend: ['slp', 'frz', 'par', 'brn', 'psn', 'tox', null].map((s) => cantDefend({ status: s })),
        // Who parries your strikes, and how often: a sure roll (0) and a never roll (1).
        parries: (() => { const yes = () => 0, no = () => 1, mon = { status: null }, L = GYMS[0], seq = (...v) => () => v.shift()
          return { gym: leaderParries(L, mon, 'GOOD', false, yes), unlucky: leaderParries(L, mon, 'GOOD', false, no), perfect: leaderParries(L, mon, 'PERFECT', false, yes), miss: leaderParries(L, mon, 'MISS', false, yes),
            kinds: [leaderParries(L, mon, 'GOOD', false, seq(0, 0.99)), leaderParries(L, mon, 'GOOD', false, seq(0, 0))],
            // A roll just over a GREAT strike's chance still parries a GOOD, OK or MISS one: the worse the timing, the likelier.
            byTiming: ['GREAT', 'GOOD', 'OK', 'MISS'].map((l) => leaderParries(L, mon, l, false, seq(L.parry * 0.6, 0.99))),
            timing: [PARRY_TIMING, PERFECT_PARRY],
            asleep: leaderParries(L, { status: 'slp' }, 'GOOD', false, yes), paralyzed: leaderParries(L, { status: 'par' }, 'GOOD', false, yes), wild: leaderParries(null, mon, 'GOOD', false, yes),
            confused: [!!leaderParries(L, mon, 'GOOD', true, () => L.parry * 0.9), !!leaderParries(L, mon, 'GOOD', false, () => L.parry * 0.9)],
            rates: { gyms: [...GYMS, ...HS_GYMS].every((x) => x.parry === PARRY.gym), elite: [...ELITE, ...HOENN_ELITE.filter((x) => !x.post), ...SINNOH_ELITE.filter((x) => x.role !== 'CHAMPION' && !x.post)].every((x) => x.parry === PARRY.elite),
              top: [KANTO_ELITE.find((x) => x.red).parry, SINNOH_ELITE.find((x) => x.role === 'CHAMPION').parry], alex: [rivalTrainer(0).parry, rivalTrainer(6).parry], herb: storyTrainer('HERB', 3).parry ?? 0,
              most: Math.max(...[...GYMS, ...HS_GYMS, ...ELITE, ...KANTO_ELITE, ...HOENN_ELITE, ...SINNOH_ELITE, ...RIVAL_BATTLES.map((B, n) => rivalTrainer(n))].map((x) => x.parry)), PARRY } } })(),
        // A confused Pokémon's windows: a parry 80 ms off lands (the window is 90), not once confused.
        confParry: [defendResult({ btn: 'a' }, 80, false, 1).r, defendResult({ btn: 'a' }, 80, false, CONF_DEFEND).r, defendResult({ btn: 'b' }, 150, false, CONF_DEFEND).r],
        abra15: evoDue(mon('ABRA', 15)), abra16: evoDue(mon('ABRA', 16))?.to,
        kadabra: evoByItem(mon('KADABRA', 20), 'linkcable', {}).rule?.to,
        golbat: [evoDue(mon('GOLBAT', 30)), evoDue(mon('GOLBAT', 30, { bond: 100 }))?.to],
        rarity: { eevee: rarityOf(speciesByName('EEVEE')), dratini: rarityOf(speciesByName('DRATINI')), caterpie: rarityOf(speciesByName('CATERPIE')) },
        rareShare: withRare / 3000,
        cost: { tackle: moveCost('TACKLE'), doubleKick: moveCost('DOUBLE KICK'), hyperBeam: moveCost('HYPER BEAM') },
        // Gen 1 and 2: every non-legendary, non-mythical Pokémon from #1 to #251.
        gen12Missing: (() => { const have = new Set([...DATA.starters, ...DATA.wild, ...DATA.trainer, ...DATA.forms].map((x) => x.id)), legends = new Set([144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251])
          return Array.from({ length: 251 }, (_, i) => i + 1).filter((i) => !legends.has(i) && !have.has(i)) })(),
        both: [evoDue(mon('SLOWPOKE', 37))?.to, evoByItem(mon('SLOWPOKE', 37), 'linkcable', {}).rule?.to, evoByItem(mon('POLIWHIRL', 30), 'waterstone', {}).rule?.to, evoByItem(mon('POLIWHIRL', 30), 'linkcable', {}).rule?.to],
        eevee30: evoDue(mon('EEVEE', 30)),
        more: [evoDue(mon('NATU', 25))?.to, evoByItem(mon('ONIX', 20), 'linkcable', {}).rule?.to, evoByItem(mon('GROWLITHE', 20), 'firestone', {}).rule?.to, evoByItem(mon('NIDORINO', 20), 'moonstone', {}).rule?.to, evoDue(mon('MAREEP', 15))?.to],
        stones: [evoByItem(mon('CLEFAIRY', 20), 'moonstone', {}).rule?.to, evoByItem(mon('GLOOM', 25), 'sunstone', {}).rule?.to, evoByItem(mon('GLOOM', 25), 'leafstone', {}).rule?.to,
          evoByItem(mon('MURKROW', 20), 'duskstone', {}).rule?.to, evoByItem(mon('SCYTHER', 20), 'linkcable', {}).rule?.to,
          evoByItem(mon('TOGETIC', 30), 'shinystone', {}).rule?.to, evoByItem(mon('ROSELIA', 30), 'shinystone', {}).rule?.to, evoDue(mon('FLABÉBÉ', 19))?.to],
        babies: [evoDue(mon('CLEFFA', 10, { bond: 100 }))?.to, evoDue(mon('CLEFFA', 10))],
        tyrogue: ['HITMONLEE', 'HITMONCHAN', 'HITMONTOP'].includes(evoDue(mon('TYROGUE', 20))?.to),
        tangela: [evoDue(mon('TANGELA', 20)), evoDue(Object.assign(mon('TANGELA', 33), {}))?.to],
        // The AI skips moves that would do nothing.
        works: (() => {
          const stg = new Map(), S = (m) => { if (!stg.has(m)) stg.set(m, { atk: 0, acc: 0, eva: 0 }); return stg.get(m) }
          const owl = mon('HOOTHOOT', 20), asleep = mon('PIDGEY', 20, { status: 'slp' }), grass = mon('ODDISH', 20), steel = mon('MAGNEMITE', 20), awake = mon('PIDGEY', 20)
          const boosted = mon('SCYTHER', 20); S(boosted).atk = 4
          const works = (n, u, t, f) => moveWorks(n, u, t, S, f)
          return {
            singAsleep: works('SING', owl, asleep), singAwake: works('SING', owl, awake), seedGrass: works('LEECH SEED', owl, grass), toxicSteel: works('TOXIC', owl, steel),
            swordsAt4: works('SWORDS DANCE', boosted, awake), rainInRain: works('RAIN DANCE', owl, awake, { weather: 'rain' }),
            owlPick: foeStatusMove(owl, Math.random, false, (n) => works(n, owl, asleep)),
            sandFromRock: works('SANDSTORM', mon('GEODUDE', 20), awake), sandFromOwl: works('SANDSTORM', owl, awake), hailFromIce: works('HAIL', mon('SWINUB', 20), awake),
          }
        })(),
        // Sandstorm and hail: 1/16 a turn to all but their safe types; sand guards Rock types from special hits.
        weather: (() => { const rock = mon('GEODUDE', 30), steel = mon('MAGNEMITE', 30), owl = mon('HOOTHOOT', 30), ice = mon('SWINUB', 30)
          return { sand: [rock, steel, owl, ice].map((m) => weatherChip('sand', m)), owl16: Math.max(1, Math.floor(owl.stats.hp / 16)), hail: [rock, ice].map((m) => weatherChip('hail', m)),
            spdRock: weatherMult('sand', 'water', rock, 'spec'), physRock: weatherMult('sand', 'water', rock, 'phys'), hailMult: weatherMult('hail', 'ice', owl, 'spec'),
            discs: ['SANDSTORM', 'HAIL'].every((n) => DISC_POOL.includes(n) && SUPPORT[n].effect === 'weather') } })(),
      }
    })
    assert.deepEqual(r.defend, ['parry*', 'parry', 'miss', 'dodge', 'miss', 'jump*', 'jump', 'miss'])
    assert.deepEqual(r.tox, [10, 20, 30])
    assert.deepEqual(r.sleep, ['asleep', 'asleep', 'wake'])
    assert.match(r.eeveeEvo, /Glaceon with an ICE STONE/, 'an ICE STONE, not a ICE STONE'); assert.match(r.eeveeEvo, /Vaporeon with a WATER STONE/)
    assert.deepEqual(r.cantDefend, [true, true, true, false, false, false, false], 'asleep, frozen and paralyzed can\'t defend; burned or poisoned can')
    const p = r.parries
    assert.ok(p.gym && !p.unlucky, 'a Gym Leader parries a GOOD strike on its roll')
    assert.ok(!p.perfect, 'never a PERFECT strike'); assert.ok(p.miss, 'but a MISS, yes')
    assert.deepEqual(p.kinds, ['parry', 'perfect'], 'a plain parry, or now and then a PERFECT one')
    assert.deepEqual(p.byTiming, [null, 'parry', 'parry', 'parry'], 'the worse your timing, the likelier a parry')
    const [pt, pp] = p.timing
    assert.ok(pt.GREAT < pt.GOOD && pt.GOOD < pt.OK && pt.OK < pt.MISS && pp.GREAT < pp.GOOD && pp.GOOD < pp.OK && pp.OK < pp.MISS, 'and the likelier it\'s a PERFECT one')
    assert.ok(!p.asleep && !p.paralyzed, 'not while asleep or paralyzed')
    assert.ok(!p.wild, 'wild Pokémon and everyday trainers never parry')
    assert.deepEqual(p.confused, [false, true], 'a confused one parries less often')
    assert.ok(p.rates.gyms && p.rates.elite && p.rates.top.every((x) => x === p.rates.PARRY.top), `the gyms least, the Elite Fours more, Red and Cynthia most (${JSON.stringify(p.rates)})`)
    assert.ok(p.rates.PARRY.gym < p.rates.PARRY.elite && p.rates.PARRY.elite < p.rates.PARRY.top && p.rates.most < 0.35, `for a GOOD strike, under 35% (${p.rates.most})`)
    assert.ok(p.rates.alex[0] < p.rates.alex[1] && p.rates.herb === 0, 'Alex more with each battle; Herb and Paul don\'t parry')
    assert.deepEqual(r.confParry, ['parry', 'miss', 'miss'], 'confused: the parry and dodge windows are narrower')
    assert.ok(r.sing.perfect > 0.75 && r.sing.perfect < 0.87, `Sing on PERFECT: ${r.sing.perfect}`); assert.equal(r.sing.miss, 0); assert.ok(r.sing.good > 0.5 && r.sing.good < 0.7, `Sing on GOOD: ${r.sing.good}`)
    for (const [n, perfect, great, good, ok, miss] of r.statusOdds) {
      assert.ok(perfect < 1 && perfect > 0.7, `${n} on PERFECT: ${perfect}`)   // Hypnosis (55%) is the lowest, at about 74%
      assert.ok(perfect >= great && great >= good && good >= ok && ok > miss && miss === 0, `${n}: ${[perfect, great, good, ok, miss].join(' ')}`)
    }
    assert.ok(r.sorted, 'level schedule in level order')
    assert.equal(r.abra15, null); assert.equal(r.abra16, 'KADABRA'); assert.equal(r.kadabra, 'ALAKAZAM')
    assert.deepEqual(r.golbat, [null, 'CROBAT'])
    assert.deepEqual(r.rarity, { eevee: 'uncommon', dratini: 'rare', caterpie: 'common' })
    assert.ok(r.rareShare > 0.08 && r.rareShare < 0.25, `share of pools with a rare: ${r.rareShare}`)
    assert.deepEqual(r.cost, { tackle: 0, doubleKick: 2, hyperBeam: 3 })
    assert.deepEqual(r.gen12Missing, [], 'every non-legendary Gen 1-2 Pokémon is in')
    assert.deepEqual(r.both, ['SLOWBRO', 'SLOWKING', 'POLIWRATH', 'POLITOED'])
    assert.equal(r.eevee30, null, "Eevee's placeholder level evolutions stay off")
    assert.deepEqual(r.more, ['XATU', 'STEELIX', 'ARCANINE', 'NIDOKING', 'FLAAFFY'])
    assert.deepEqual(r.stones, ['CLEFABLE', 'BELLOSSOM', 'VILEPLUME', 'HONCHKROW', 'SCIZOR', 'TOGEKISS', 'ROSERADE', 'FLOETTE'])
    assert.deepEqual(r.babies, ['CLEFAIRY', null]); assert.ok(r.tyrogue, 'Tyrogue evolves at 20')
    assert.equal(r.tangela[0], null); assert.equal(r.tangela[1], 'TANGROWTH')
    assert.deepEqual({ ...r.works, owlPick: undefined }, { singAsleep: false, singAwake: true, seedGrass: false, toxicSteel: false, swordsAt4: false, rainInRain: false, owlPick: undefined,
      sandFromRock: true, sandFromOwl: false, hailFromIce: true })
    assert.deepEqual(r.weather.sand, [0, 0, r.weather.owl16, 0], 'Swinub is part Ground'); assert.ok(r.weather.owl16 >= 1)
    assert.equal(r.weather.hail[1], 0); assert.ok(r.weather.hail[0] > 0)
    assert.ok(Math.abs(r.weather.spdRock - 2 / 3) < 1e-9); assert.equal(r.weather.physRock, 1); assert.equal(r.weather.hailMult, 1); assert.ok(r.weather.discs)
    assert.notEqual(r.works.owlPick, 'HYPNOSIS', 'Hoothoot doesn\'t try to put a sleeping Pokémon to sleep')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh: every Gen 3 and 4 Pokémon, their evolutions and their new moves', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(1200)
    const r = await page.evaluate(() => {
      const mon = (n, lv, more = {}) => { const m = individual(speciesByName(n), lv, Math.random); m.hp = m.stats.hp; return Object.assign(m, more) }
      const all = [...DATA.starters, ...DATA.wild, ...DATA.trainer, ...DATA.forms], have = new Set(all.map((x) => x.id))
      const evoReach = (names) => { const reach = new Set(names), q = [...names]
        while (q.length) { const n = q.pop(); for (const e of [...(DATA.evos[n] ?? []), ...(EVO_HOW[n] ?? [])]) if (!reach.has(e.to)) { reach.add(e.to); q.push(e.to) } }
        return [...reach] }
      const region = evoReach(HOENN_SINNOH_WILD)
      const night = (v) => { window.timeOfDay = () => (v ? 'night' : 'day') }
      const clamperl = [(night(false), evoByItem(mon('CLAMPERL', 30), 'linkcable', {}).rule?.to), (night(true), evoByItem(mon('CLAMPERL', 30), 'linkcable', {}).rule?.to)]
      const nincada = mon('NINCADA', 20), sh = shedinjaOf(nincada)
      const pick = (n, lv) => new Set(Array.from({ length: 40 }, () => evoDue(mon(n, lv))?.to))
      const mv = (n) => moveInfo(n)
      return {
        missing: Array.from({ length: 242 }, (_, i) => 252 + i).filter((i) => !have.has(i)),
        art: Array.from({ length: 242 }, (_, i) => 252 + i).filter((i) => !ART[i] || !ART[i + 'b'] || !ART['cry:' + i]),
        wild: { n: HOENN_SINNOH_WILD.length, bad: HOENN_SINNOH_WILD.filter((n) => { const s = speciesByName(n); return !s || HOENN_SINNOH_LEGENDS.includes(n) || DATA.starters.some((x) => x.name === n) || s.id < 252 || s.id > 493 }) },
        legends: HOENN_SINNOH_LEGENDS.length,
        // None of the new ones turns up in Kanto and Johto: no legendary anywhere in the wild, and only the natives that were already there.
        kantoWild: DATA.wild.filter((w) => w.id >= 252 && w.id <= 493).map((w) => w.name).sort(),
        shinyless: region.filter((n) => !SHINY_IDS.has(speciesByName(n).id)),
        evos: [evoByItem(mon('KIRLIA', 30), 'dawnstone', {}).rule?.to, evoDue(mon('KIRLIA', 30))?.to, evoByItem(mon('SNORUNT', 42), 'dawnstone', {}).rule?.to,
          evoByItem(mon('NOSEPASS', 30), 'thunderstone', {}).rule?.to, evoByItem(mon('LOMBRE', 30), 'waterstone', {}).rule?.to, evoByItem(mon('NUZLEAF', 30), 'leafstone', {}).rule?.to,
          evoByItem(mon('DUSCLOPS', 40), 'linkcable', {}).rule?.to, evoDue(mon('FEEBAS', 20, { bond: 100 }))?.to, evoDue(mon('FEEBAS', 20)), evoDue(mon('YANMA', 33))?.to,
          evoDue(mon('BAGON', 30))?.to, evoDue(mon('SHELGON', 50))?.to, evoDue(mon('BELDUM', 20))?.to],
        sneasel: [(night(true), evoDue(mon('SNEASEL', 30, { bond: 100 }))?.to), (night(false), evoDue(mon('SNEASEL', 30, { bond: 100 })))],
        clamperl, wurmple: [...pick('WURMPLE', 7)].sort(), burmy: [...pick('BURMY', 20)].sort(),
        dawn: { name: ITEMS.dawnstone?.name, art: ART['item:dawnstone'], drops: EVO_DROPS.includes('dawnstone') },
        shedinja: { name: sh.name, level: sh.level, ivs: JSON.stringify(sh.ivs) === JSON.stringify(nincada.ivs), nature: sh.nature === nincada.nature, full: sh.hp === sh.stats.hp,
          guard: [wonderGuard(sh, mv('TACKLE')), wonderGuard(sh, mv('EMBER')), wonderGuard(mon('PIKACHU', 20), mv('TACKLE'))] },
        spout: [spoutPower(mon('KYOGRE', 70)), spoutPower(Object.assign(mon('KYOGRE', 70), { hp: 1 }))],
        moves: { closeCombat: mv('CLOSE COMBAT').selfDrop, overheat: mv('OVERHEAT').selfDrop, aquaJet: mv('AQUA JET').prio, extreme: mv('EXTREME SPEED').prio, flare: mv('FLARE BLITZ').recoil },
        discs: { cc: DISC_POOL.includes('CLOSE COMBAT'), rot: DISC_POOL.includes('ROAR OF TIME'), dialga: canLearnDisc(mon('DIALGA', 50), 'ROAR OF TIME'), pikachu: canLearnDisc(mon('PIKACHU', 50), 'ROAR OF TIME'),
          machamp: canLearnDisc(mon('MACHAMP', 50), 'CLOSE COMBAT'), blazeKick: canLearnDisc(mon('BLAZIKEN', 50), 'BLAZE KICK') },
        blaziken: levelMoves(mon('BLAZIKEN', 70)).filter(([, n]) => ['BLAZE KICK', 'FLARE BLITZ', 'BLAST BURN'].includes(n)),
        typhlosion: levelMoves(mon('TYPHLOSION', 70)).some(([lv, n]) => lv === 65 && n === 'BLAST BURN'),
      }
    })
    assert.deepEqual(r.missing, [], 'every Pokémon from #252 to #493 is in')
    assert.deepEqual(r.art, [], 'each with its sprites and cry')
    assert.equal(r.wild.n, 95); assert.deepEqual(r.wild.bad, [], 'the region\'s wild list: Hoenn and Sinnoh first stages, no starters or legendaries')
    assert.equal(r.legends, 24)
    assert.deepEqual(r.kantoWild, ['BIDOOF', 'BUDEW', 'CROAGUNK', 'GIBLE', 'HAPPINY', 'HIPPOPOTAS', 'MIME JR.', 'MUNCHLAX', 'RIOLU', 'SKITTY', 'SLAKOTH'].sort(), 'Kanto and Johto\'s wild Pokémon are as they were')
    assert.deepEqual(r.shinyless, [], 'every one you can meet in the new region, or evolve one into, has a shiny')
    assert.deepEqual(r.evos, ['GALLADE', 'GARDEVOIR', 'FROSLASS', 'PROBOPASS', 'LUDICOLO', 'SHIFTRY', 'DUSKNOIR', 'MILOTIC', null, 'YANMEGA', 'SHELGON', 'SALAMENCE', 'METANG'])
    assert.deepEqual(r.sneasel, ['WEAVILE', null], 'Weavile at full Bond, at night only')
    assert.deepEqual(r.clamperl, ['HUNTAIL', 'GOREBYSS'], 'Clamperl\'s Linking Cord: Huntail by day, Gorebyss at night')
    assert.deepEqual(r.wurmple, ['CASCOON', 'SILCOON']); assert.deepEqual(r.burmy, ['MOTHIM', 'WORMADAM'])
    assert.deepEqual(r.dawn, { name: 'DAWN STONE', art: '/rpg/a/items/dawnstone.png', drops: true })
    assert.deepEqual(r.shedinja, { name: 'SHEDINJA', level: 20, ivs: true, nature: true, full: true, guard: [0.25, 1, 1] }, 'Shedinja: as strong as the Nincada, and only a super-effective hit really hurts it')
    assert.deepEqual(r.spout, [110, 20], 'Water Spout at full HP, and almost none')
    assert.deepEqual(r.moves, { closeCombat: { def: -1, spd: -1 }, overheat: { spa: -2 }, aquaJet: 1, extreme: 2, flare: 1 / 3 })
    assert.deepEqual(r.discs, { cc: true, rot: false, dialga: true, pikachu: false, machamp: true, blazeKick: true }, 'new moves are discs; a signature move only for its own')
    assert.deepEqual(r.blaziken, [[36, 'BLAZE KICK'], [65, 'BLAST BURN'], [66, 'FLARE BLITZ']])
    assert.ok(r.typhlosion, 'every starter\'s last form learns its ultimate move at 65')
    // Nincada evolving, played: Ninjask, and a Shedinja in the empty shell.
    await page.evaluate(() => { const v = window.__vvm, m = individual(speciesByName('NINCADA'), 20, Math.random); m.hp = m.stats.hp; v.party.splice(0, 9, m); window.__ivs = JSON.stringify(m.ivs); v.evolveNow(m) })
    for (let i = 0; i < 120 && await page.evaluate(() => !!document.querySelector('.evostage') || window.__vvm.party.length < 2); i++) { await page.keyboard.press('x'); await page.waitForTimeout(200) }
    const after = await page.evaluate(() => window.__vvm.party.map((m) => [m.name, m.level, JSON.stringify(m.ivs) === window.__ivs]))
    assert.deepEqual(after, [['NINJASK', 20, true], ['SHEDINJA', 20, true]])
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("Alex's Hoenn & Sinnoh looks: their art, his sparring lesson once the region is open, and his seven friendly battles", async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(1200)
    const r = await page.evaluate(async () => {
      const img = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = src })
      const art = await Promise.all([ALEX_HS, ALEX_HS2, ALEX_HS3, ALEX_HS4, ALEX_HS5, ALEX_HS6, ALEX_HS7].flatMap((A) => [A.vs, A.face, A.body]).map((k) => img(ART[k])))
      const plain = lessonTrainer(), hs = lessonTrainer(true), R = hsRivalTrainer(0), R2 = hsRivalTrainer(1)
      const down = { looks: [plain.down, plain.faceDown, hs.down, hs.faceDown, ...HS_RIVALS.flatMap((B, n) => [hsRivalTrainer(n).down, hsRivalTrainer(n).faceDown])], art: await Promise.all(ALEX_HS_DOWN.flatMap((D) => [D.down, D.faceDown]).map((k) => img(ART[k]))) }
      const team = window.__vvm.rivalTeam(R), team2 = window.__vvm.rivalTeam(R2), team3 = window.__vvm.rivalTeam(hsRivalTrainer(2))
      return { art, down, plain: [plain.vs, plain.face, plain.body], hs: [hs.vs, hs.face, hs.body, hs.parry, hs.lesson], R: [R.vs, R.face, R.body, R.rival, R.hard], R2: [R2.vs, R2.face, R2.body], R3: (({ vs, face, body }) => [vs, face, body])(hsRivalTrainer(2)), R4: (({ vs, face, body, title }) => [vs, face, body, title])(hsRivalTrainer(3)), champ: HS_RIVALS.map((B) => B.champ ?? null), sinnoh: HS_RIVALS.map((B) => B.sinnoh ?? 0), R5: (({ vs, face, body, title }) => [vs, face, body, title])(hsRivalTrainer(4)), team5: window.__vvm.rivalTeam(hsRivalTrainer(4)).map((m) => [m.name, m.level]), R6: (({ vs, face, body, title }) => [vs, face, body, title])(hsRivalTrainer(5)), team6: window.__vvm.rivalTeam(hsRivalTrainer(5)).map((m) => [m.name, m.level]), R7: (({ vs, face, body, title }) => [vs, face, body, title])(hsRivalTrainer(6)), team7: window.__vvm.rivalTeam(hsRivalTrainer(6)).map((m) => [m.name, m.level]), reveal: (() => { const T = hsRivalTrainer(6); return { shiny: window.__vvm.rivalTeam(T).map((m) => !!m.shiny), last: T.last?.length === 2 && T.last.every((l) => l.length < 110) } })(), aceMoves: HS_RIVALS.every((B, n) => { const ace = B.team.at(-1); return hsRivalTrainer(n).movesFor({ name: ace }) === HS_RIVAL_MOVES[ace] }), team4: window.__vvm.rivalTeam(hsRivalTrainer(3)).map((m) => [m.name, m.level]), tokens: HS_RIVALS.map((B) => B.tokens), after: HS_RIVALS.map((B) => B.after), team2: team2.map((m) => [m.name, m.level]), team3: team3.map((m) => [m.name, m.level]),
        team: team.map((m) => [m.name, m.level]), lines: HS_RIVALS.every((B) => ['intro', 'outro', 'gloat', 'again'].every((k) => B[k].length && B[k].every((l) => l.length < 110))),
        species: HS_RIVALS.flatMap((B) => B.team).every((n) => { const s = speciesByName(n); return s && ART[s.id] && ART[s.id + 'b'] && ART['cry:' + s.id] }) }
    })
    assert.deepEqual(r.art, Array(21).fill(true), 'all seven looks\' VS, face and body pictures load')
    assert.deepEqual(r.plain, ['alexVs', 'alexFace', 'alexBody'], 'the lesson before Hoenn is open: his first look')
    assert.deepEqual(r.down.art, Array(8).fill(true), 'his four Hoenn & Sinnoh defeated poses load')
    const D = (k) => [`alexHsDown${k}`, `alexHsFaceDown${k}`]
    assert.deepEqual(r.down.looks, ['alexBody', 'alexFace', ...D(''), ...['', 'Fist', 'Arms', 'Palms', '', 'Fist', 'Arms'].flatMap(D)], 'beaten in Hoenn & Sinnoh: the lesson his rueful shrug, the friendly battles taking the four poses in turn')
    assert.deepEqual(r.hs, ['alexHsVs', 'alexHsFace', 'alexHsBody', 0, true], 'once Hoenn is open: his Hoenn & Sinnoh look, the same lesson')
    assert.deepEqual(r.R, ['alexHsVs', 'alexHsFace', 'alexHsBody', true, true], 'his Hoenn battle: the same look, a rival who fights like a leader')
    // Built around Beldum: Beldum first, Metang, then Metagross, each its ace, at the cap the last badge (or Wallace) lifts;
    // in the seventh, after Metagross, a shiny Rayquaza.
    const teams = [r.team, r.team2, r.team3, r.team4, r.team5, r.team6, r.team7]
    assert.deepEqual(teams.map((t) => t.at(-1)), [['BELDUM', 19], ['METANG', 33], ['METAGROSS', 53], ['METAGROSS', 62], ['METAGROSS', 70], ['METAGROSS', 77], ['RAYQUAZA', 89]], 'the ace evolves battle by battle')
    assert.deepEqual(teams.map((t) => t.map(([n]) => n)), [['RALTS', 'MUDKIP', 'BELDUM'], ['KIRLIA', 'HAUNTER', 'MARSHTOMP', 'METANG'], ['MANECTRIC', 'SWAMPERT', 'GARDEVOIR', 'GENGAR', 'METAGROSS'],
      ['MANECTRIC', 'SWAMPERT', 'GARDEVOIR', 'GENGAR', 'SALAMENCE', 'METAGROSS'], ['MAGNEZONE', 'SWAMPERT', 'GARDEVOIR', 'GENGAR', 'SALAMENCE', 'METAGROSS'], ['LUCARIO', 'SWAMPERT', 'GARDEVOIR', 'GENGAR', 'SALAMENCE', 'METAGROSS'], ['LUCARIO', 'SWAMPERT', 'GARDEVOIR', 'GENGAR', 'METAGROSS', 'RAYQUAZA']], 'a balanced team that grows with it')
    assert.deepEqual(r.team7.at(-2), ['METAGROSS', 87], 'the seventh: Metagross his ace, ahead of the reveal')
    assert.deepEqual(r.reveal, { shiny: [false, false, false, false, false, true], last: true }, 'the seventh ends with a shiny Rayquaza, unveiled with words of its own')
    assert.ok(r.aceMoves, 'Beldum, Metang, Metagross and Rayquaza fight with their own sets')
    assert.deepEqual(r.R2, ['alexHs2Vs', 'alexHs2Face', 'alexHs2Body'], 'his second Hoenn battle: its own look')
    assert.deepEqual(r.R4, ['alexHs4Vs', 'alexHs4Face', 'alexHs4Body', 'FRIENDLY RIVAL · SINNOH'], 'the fourth: pointing, as Sinnoh opens')
    assert.deepEqual(r.champ, [null, null, null, 'hoenn', 'hoenn', 'hoenn', 'sinnoh'], 'the fourth once you\'re Hoenn\'s Champion')
    assert.deepEqual(r.sinnoh, [0, 0, 0, 0, 4, 8, 8], 'the fifth after four Sinnoh badges, the sixth after all eight')
    assert.deepEqual(r.R5, ['alexHs5Vs', 'alexHs5Face', 'alexHs5Body', 'FRIENDLY RIVAL · SINNOH 2'], 'the fifth: leaping')
    assert.deepEqual(r.R6, ['alexHs6Vs', 'alexHs6Face', 'alexHs6Body', 'FRIENDLY RIVAL · SINNOH 3'], 'the sixth: cap salute')
    assert.deepEqual(r.R7, ['alexHs7Vs', 'alexHs7Face', 'alexHs7Body', 'FRIENDLY RIVAL · SINNOH CHAMPION'], 'the seventh: from behind, once you\'re Sinnoh\'s Champion')
    assert.deepEqual(r.R3, ['alexHs3Vs', 'alexHs3Face', 'alexHs3Body'], 'the third: arms wide')
    assert.deepEqual(r.after, [1, 4, 8, 8, 8, 8, 8], 'after Roxanne\'s badge, then Flannery\'s, then Juan\'s (and the League)')
    assert.ok(r.lines && r.species, 'every line fits; every Pokémon with its sprites and cry')
    // What each pays, as the server has it (v139: hsrival:n, outside the daily limit).
    const sql = readFileSync(new URL('../../supabase/migrations/v139_hoenn_rival_tokens.sql', import.meta.url), 'utf8')
    const paid = Object.fromEntries([...sql.matchAll(/when p_key = 'hsrival:(\d)' then ([\d.]+)/g)].map((m) => [+m[1], +m[2]]))
    assert.deepEqual(r.tokens.map(Number), [paid[0], paid[1], paid[2], paid[3], paid[4], paid[5], paid[6]], 'the game\'s tokens match the server\'s')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh\'s League: 16 gyms at the level caps, two Elite Fours and Champions, their art and badges, summons and tickets for the region you\'re in', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(1200)
    const r = await page.evaluate(async () => {
      const img = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = src })
      const v = window.__vvm, H = LEAGUES.hoenn.members, S = LEAGUES.sinnoh.members, all = [...HS_GYMS, ...H, ...S], bad = []
      for (const L of all) {
        for (const k of [L.vs, L.face, L.body]) if (!(await img(ART[k]))) bad.push(`${L.short} ${k}`)
        for (const n of L.team) { const sp = speciesByName(n); if (!sp || !ART[sp.id] || !ART[sp.id + 'b'] || !ART['cry:' + sp.id]) bad.push(`${L.short}: ${n}`) }
        if (!(L.sig?.length >= 3)) bad.push(`${L.short} sig`)
        if (L.badge && !(await img(badgeArt(L.badge)))) bad.push(`${L.short} badge`)
      }
      // Where you are decides which gym a summon is for, and which League a ticket is.
      v.setFame({ at: 1, team: [] }); v.setHsStarted(true)
      const kj = { next: v.leagueKey(), gym: (v.setRegion('kj'), v.leagueNow()) }
      v.setRegion('hs')
      const at0 = { summon: summonItem(16).name, open: v.leagueNow(), cap: v.hsCap() }
      for (let n = 16; n < 24; n++) v.hsBadges.push(n)
      const at8 = { league: v.leagueNow(), key: v.leagueKey(), cap: v.hsCap(), ticket: ITEMS[v.leagueKey()].name }
      const hSecret = v.ladderOf('hoenn').map((L) => L.short).join()
      v.hs.hoenn = true
      const champ = { league: v.leagueNow(), cap: v.hsCap(), next: summonItem(24).name, ladder: v.ladderOf('hoenn').map((L) => L.short).join(), step: v.leagueStep('hoenn'), at: H[v.leagueStep('hoenn')].short }
      for (let n = 24; n < 32; n++) v.hsBadges.push(n)
      const at16 = { league: v.leagueNow(), key: v.leagueKey(), cap: v.hsCap(), silver: v.leagueOpen('hoenn') }
      const secret = v.ladderOf('sinnoh').map((L) => L.short).join()
      v.hs.sinnoh = true
      const crowned = { ladder: v.ladderOf('sinnoh').map((L) => L.short).join(),  league: v.leagueNow(), cap: v.hsCap(), step: v.leagueStep('sinnoh'), next: S[v.leagueStep('sinnoh')].short }
      v.hs.ethan = true
      const afterEthan = v.leagueNow()
      v.hs.silver = true
      const done = { league: v.leagueNow(), cap: v.hsCap(), ladder: v.ladderOf('hoenn').map((L) => L.short).join(), open: v.leagueOpen('hoenn') }
      Object.assign(v.hs, { hoenn: false, sinnoh: false, ethan: false, silver: false })
      v.setRegion('kj')
      const back = { league: v.leagueNow(), badges: v.badges.length }
      return { n: [HS_GYMS.length, H.length, S.length], bad, aces: HS_GYMS.map((L) => leaderLevels(L).at(-1)), champs: [H.at(-2).min, S.at(-2).min], roles: [H.at(-2).role, S.at(-2).role], secret, hSecret, afterEthan, silver: { short: H.at(-1).short, post: H.at(-1).post, role: H.at(-1).role, above: H.at(-1).min > H.at(-2).min, parry: H.at(-1).parry === PARRY.top }, ethan: { short: S.at(-1).short, post: S.at(-1).post, role: S.at(-1).role, above: S.at(-1).min > S.at(-2).min }, crowned,
        regions: [...new Set(HS_GYMS.map((L) => L.region))], numbers: HS_GYMS.map((L) => L.gym).join(), badges: HS_GYMS.map((L) => L.badge).join(), at0, at8, champ, at16, done, back, kj,
        music: [0, 15, 16, 31].flatMap((n) => [gymTheme(n, true), gymTheme(n)]), gymHS: !!SONGS.gymHS && !!SONGS.gymIntroHS,
        e4: [H[0], S[0], H.at(-2), S.at(-1)].map((L, k) => LEAGUES[k % 2 ? 'sinnoh' : 'hoenn'].battle(L)), eliteHS: !!SONGS.eliteHS, championHS: !!SONGS.championHS,
        intro: [H[0], S[0], H.at(-2), S.at(-1), ELITE[0], KANTO_ELITE[0]].map(leagueIntro), e4IntroHS: !!SONGS.e4IntroHS, championIntroHS: !!SONGS.championIntroHS }
    })
    assert.deepEqual(r.n, [16, 6, 6]); assert.deepEqual(r.bad, [], 'every leader: art, team (with sprites and cries), signature moves and badge')
    assert.deepEqual(r.e4, [...(r.eliteHS ? ['eliteHS', 'eliteHS'] : ['elite', 'kantoElite']), ...(r.championHS ? ['championHS', 'championHS'] : ['champion', 'champion'])],
      "the region's Elite Fours and Champions play its own themes, once the music change is in")
    assert.deepEqual(r.intro, [...(r.e4IntroHS ? ['e4IntroHS', 'e4IntroHS'] : ['gymIntro', 'gymIntro']), ...(r.championIntroHS ? ['championIntroHS', 'championIntroHS'] : ['gymIntro', 'gymIntro']), 'e4Will', 'e4Lorelei'],
      "the region's Elite Fours' and Champions' intros, once the music change is in; Kanto and Johto's members keep their own")
    const kjGym = ['gymIntro', 'gym', 'gymIntro', 'gym']
    assert.deepEqual(r.music, [...kjGym, ...(r.gymHS ? ['gymIntroHS', 'gymHS', 'gymIntroHS', 'gymHS'] : kjGym)], "the region's gyms play its own gym intro and theme, once the music change is in")
    assert.deepEqual(r.aces, [15, 19, 24, 29, 33, 38, 43, 47, 62, 65, 67, 69, 71, 73, 75, 77], "each gym's ace at the cap its badge lifts (HS_GYM_CAP)")
    assert.deepEqual(r.champs, [59, 89]); assert.deepEqual(r.roles, ['CHAMPION', 'CHAMPION'])
    assert.deepEqual(r.regions, ['hoenn', 'sinnoh']); assert.equal(r.numbers, Array.from({ length: 16 }, (_, i) => 16 + i).join())
    assert.equal(r.badges, 'STONE,KNUCKLE,DYNAMO,HEAT,BALANCE,FEATHER,MIND,RAIN,COAL,FOREST,COBBLE,FEN,RELIC,MINE,ICICLE,BEACON')
    assert.deepEqual(r.at0, { summon: 'STONE SUMMON', open: null, cap: 15 })
    assert.deepEqual(r.at8, { league: 'hoenn', key: 'summon:hoenn', cap: 59, ticket: 'HOENN LEAGUE TICKET' }, 'eight badges: the Hoenn League, and its Champion\'s level is the cap')
    assert.deepEqual(r.champ, { league: 'hoenn', cap: 62, next: 'COAL SUMMON', ladder: 'SIDNEY,PHOEBE,GLACIA,DRAKE,WALLACE,???', step: 5, at: 'SILVER' }, "Hoenn's Champion: Sinnoh's gyms, from Roark, and the ticket goes straight to Silver")
    assert.equal(r.hSecret, 'SIDNEY,PHOEBE,GLACIA,DRAKE,WALLACE', 'before Wallace falls, the ticket keeps Silver a secret')
    assert.deepEqual(r.silver, { short: 'SILVER', post: true, role: 'RIVAL', above: true, parry: true }, 'Silver waits after Wallace, stronger than him')
    assert.deepEqual(r.at16, { league: 'sinnoh', key: 'summon:sinnoh', cap: 89, silver: true }, "Sinnoh's League sells its ticket first; Silver's ticket still works")
    assert.equal(r.afterEthan, 'hoenn', 'Ethan beaten, Silver still waiting: the shop sells the Hoenn ticket again')
    assert.deepEqual(r.ethan, { short: 'ETHAN', post: true, role: 'LEGEND', above: true }, 'Ethan waits after Cynthia, stronger than her')
    assert.equal(r.secret, 'AARON,BERTHA,FLINT,LUCIAN,CYNTHIA', 'before Cynthia falls, the ticket keeps Ethan a secret')
    assert.deepEqual(r.crowned, { ladder: 'AARON,BERTHA,FLINT,LUCIAN,CYNTHIA,???', league: 'sinnoh', cap: 100, step: 5, next: 'ETHAN' }, "Sinnoh's Champion: no cap but Lv 100, and the ticket goes straight to Ethan")
    assert.deepEqual(r.done, { league: null, cap: 100, ladder: 'SIDNEY,PHOEBE,GLACIA,DRAKE,WALLACE,SILVER', open: false }, 'Silver and Ethan beaten: both Leagues are done')
    assert.deepEqual(r.back, { league: null, badges: 0 }, "Kanto and Johto's own progress, untouched")
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('guard, heavy blows and stun: the rules (GUARD, HEAVY, STUN)', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const heavy = (btn, dt) => { const x = defendResult(btn && { btn }, dt, false, 1, true); return `${x.r}${x.perfect ? '*' : ''}${x.broke ? '!' : ''}` }
      const strong = { power: 90, type: 'normal' }, yes = () => 0, no = () => 0.99
      return {
        heavy: [heavy('b', 40), heavy('b', 150), heavy('b', 200), heavy('a', 20), heavy('a', 200), heavy(null, 0)],
        taken: { perfect: takenOf({ r: 'parry', perfect: true }), parry: takenOf({ r: 'parry' }), dodged: takenOf({ r: 'dodge', perfect: true }, true),
          parriedHeavy: takenOf({ r: 'parry' }, true), missedHeavy: takenOf({ r: 'miss' }, true), miss: takenOf({ r: 'miss' }) },
        guard: { perfect: guardCost({ r: 'parry', perfect: true }), parry: guardCost({ r: 'parry' }), jump: guardCost({ r: 'jump' }), dodge: guardCost({ r: 'dodge' }),
          miss: guardCost({ r: 'miss' }), heavyParry: guardCost({ r: 'parry' }, true), heavyDodge: guardCost({ r: 'dodge' }, true) },
        stun: { perfectParry: stunFromDefend({ r: 'parry', perfect: true }), parry: stunFromDefend({ r: 'parry' }), dodged: stunFromDefend({ r: 'dodge' }, true),
          perfectDodge: stunFromDefend({ r: 'dodge', perfect: true }, true), parriedHeavy: stunFromDefend({ r: 'parry' }, true),
          strikes: ['PERFECT', 'GREAT', 'GOOD', 'MISS'].map((l) => stunFromStrike(l, 1)), superEff: stunFromStrike('GOOD', 2) },
        rolls: { strong: heavyRoll(strong, null, yes), unlucky: heavyRoll(strong, null, no), weak: heavyRoll({ power: 40 }, null, yes),
          low: heavyRoll({ ...strong, kind: 'low' }, null, yes), fast: heavyRoll({ ...strong, fast: true }, null, yes), multi: heavyRoll({ ...strong, hits: 2 }, null, yes),
          rampage: heavyRoll({ ...strong, rampage: true }, null, yes), released: heavyRoll({ power: 150, charge: true }, null, no, true) },
        // A trainer's medium blows (HEAVY.trainerPower) can come heavy too; a wild Pokémon's can't.
        trainerRolls: [60, 70, 50].map((power) => [heavyRoll({ power }, GYMS[0], yes), heavyRoll({ power }, null, yes)]),
        // How much a parry spends, by difficulty (GUARD_SPEND).
        spend: Object.fromEntries(['easy', 'normal', 'hard'].map((d) => { window.__difficulty = d; const x = [guardCost({ r: 'parry', perfect: true }), guardCost({ r: 'parry' }), guardCost({ r: 'dodge' }), guardNotch()]; delete window.__difficulty; return [d, x] })),
        GUARD, HEAVY, STUN, max: [stunMax(null), stunMax(GYMS[0])],
        lesson: (() => { const T = lessonTrainer(); return { parry: T.parry, restores: T.restores, fullHeals: T.fullHeals, tellRate: T.tellRate, stun: stunMax(T), lesson: T.lesson,
          moves: T.movesFor({ name: 'PORYGON' })?.length ?? 0, notes: !!ITEMS.notes?.lesson, lines: Object.values(LESSON_LINES).every((ls) => ls.length && ls.every((l) => typeof l === 'string' && l.length < 110)) } })(),
        brick: [stunFromStrike('GOOD', 1, 'BRICK BREAK'), stunFromStrike('GOOD', 1, 'KARATE CHOP'), stunFromStrike('PERFECT', 1, 'BRICK BREAK')],
        // Blows that rattle (RATTLE): yours fill the stun bar more; a foe's wears your guard unless you dodge; Dizzy Punch dazes.
        rattle: {
          stun: ['ROCK SMASH', 'CRUSH CLAW', 'HAMMER ARM', 'DIZZY PUNCH'].map((n) => stunFromStrike('GOOD', 1, n)),
          guard: ['parry', 'jump', 'miss', 'dodge'].map((r) => rattleGuard({ name: 'HAMMER ARM' }, { r })), plain: rattleGuard({ name: 'TACKLE' }, { r: 'miss' }),
          daze: [dazeOf({ name: 'DIZZY PUNCH' }), dazeOf({ name: 'HAMMER ARM' })],
          moves: ['ROCK SMASH', 'CRUSH CLAW', 'HAMMER ARM', 'DIZZY PUNCH'].every((n) => MOVEDEX[n] && HS_NEW_MOVES.has(n) && DISC_POOL.includes(n) && moveInfo(n).sub),
          foes: ['normal', 'fighting', 'ground', 'rock'].every((t) => STRONG_MOVES[t].some((m) => RATTLE[m.name] && m.hs)),
          shown: [guardShown({ guard: 50 }, true), guardShown({ guard: 50, dazed: 2 }, true)],
        },
        // A pair's picker (2v2): two foes alike, the second's guard broken.
        exposedPick: (() => {
          const mk = () => { const m = individual(speciesByName('MACHOP'), 30, () => 0.5); m.hp = m.stats.hp; return m }
          const a = individual(speciesByName('MACHAMP'), 30, () => 0.5), x = mk(), y = mk(), mv = [{ name: 'KARATE CHOP', ...MOVEDEX['KARATE CHOP'] }]
          return [duoSmartPick(a, mv, [x, y], null, () => 0, new Set([y]))?.target === y, duoSmartPick(a, mv, [x, y], null, () => 0, new Set([x]))?.target === x]
        })(),
        // The defence log (v127): each ring counted once, a heavy one's apart.
        log: (() => {
          MOVE_LOG.reset()
          for (const [res, heavy] of [[{ r: 'parry', perfect: true }], [{ r: 'parry' }], [{ r: 'jump', perfect: true }], [{ r: 'dodge' }], [{ r: 'miss' }],
            [{ r: 'dodge', perfect: true }, true], [{ r: 'parry', broke: true }, true], [{ r: 'miss' }, true]]) MOVE_LOG.ring(res, heavy)
          MOVE_LOG.guardBreak(); MOVE_LOG.stun(); MOVE_LOG.stun()
          const d = MOVE_LOG.peekDefence(); MOVE_LOG.reset(); return d
        })(),
      }
    })
    assert.deepEqual(r.heavy, ['dodge*', 'dodge', 'miss', 'parry!', 'miss', 'miss'], 'a heavy blow: dodged (PERFECT up close), or parried and your guard breaks')
    const t = r.taken
    assert.ok(t.perfect > 0 && t.perfect < t.parry, 'a PERFECT parry lets a sliver through, less than a plain one')
    assert.equal(t.dodged, 0, 'a dodged heavy blow does nothing')
    assert.ok(t.missedHeavy > t.miss && t.parriedHeavy === t.missedHeavy, 'one that lands hits harder than a normal hit, parried or not')
    const gd = r.guard
    assert.ok(gd.perfect > 0 && gd.perfect < gd.parry && gd.jump > 0 && gd.dodge < 0 && gd.miss === 0, `parries and jumps spend guard, a PERFECT one less; a dodge wins some back (${JSON.stringify(gd)})`)
    assert.ok(gd.heavyParry === Infinity && gd.heavyDodge < 0, 'parrying a heavy blow breaks your guard outright')
    assert.ok(r.GUARD.regen < gd.perfect, 'a PERFECT parry every turn still wears the guard down: you have to dodge now and then')
    const sp = r.spend
    assert.ok(sp.easy[0] > r.GUARD.perfect && sp.normal[0] > sp.easy[0] && sp.hard[0] > sp.normal[0] && sp.hard[1] > sp.normal[1], `parries spend more guard the harder the difficulty (${JSON.stringify(sp)})`)
    assert.ok(r.GUARD.max / (sp.normal[0] - r.GUARD.regen) <= 20, `on Normal, PERFECT parries alone still break the guard, within twenty turns (${JSON.stringify(sp)}, regen ${r.GUARD.regen})`)
    assert.ok(sp.easy[2] === sp.hard[2] && sp.easy[2] < 0, "a dodge wins the same back on every difficulty")
    for (const d of ['easy', 'normal', 'hard']) assert.equal(sp[d][3], (sp[d][1] / r.GUARD.max * 100).toFixed(1) + '%', `the guard bar's notches are a parry apart on ${d}`)
    assert.deepEqual(r.trainerRolls, [[true, false], [true, false], [false, false]], "a trainer's 60+ power blows can come heavy; a wild Pokémon's need HEAVY.power")
    assert.ok(r.GUARD.broken > 1 && r.GUARD.back > 0 && r.GUARD.back < r.GUARD.max, 'a broken guard: the next hit lands harder, then the bar comes back part full')
    const st = r.stun
    assert.ok(st.perfectParry > 0 && st.parry === 0, 'a PERFECT parry fills the attacker\'s stun bar; a plain one doesn\'t')
    assert.ok(st.perfectDodge > st.dodged && st.dodged > 0 && st.parriedHeavy === 0, 'a dodged heavy blow fills it, a PERFECT dodge most')
    assert.ok(st.strikes[0] > st.strikes[1] && st.strikes[1] > 0 && st.strikes[2] === 0 && st.strikes[3] === 0 && st.superEff > 0, `your PERFECT and GREAT strikes fill it, and super-effective ones (${st.strikes})`)
    assert.ok(r.max[1] > r.max[0], 'a leader\'s stun bar takes more to fill')
    assert.ok(r.STUN.mult > 1 && r.STUN.decay > 0, 'stunned, it takes more; the bar drains a little each turn')
    assert.deepEqual(r.rolls, { strong: true, unlucky: false, weak: false, low: false, fast: false, multi: false, rampage: false, released: true },
      'heavy: a strong single blow now and then, a charged one always; never a low, quick or multi-hit one (a rampage\'s last hit is, by its own rule)')
    assert.ok(r.HEAVY.hard > r.HEAVY.chance, 'leaders throw them more often')
    const ls = r.lesson
    assert.deepEqual({ parry: ls.parry, restores: ls.restores, fullHeals: ls.fullHeals, tellRate: ls.tellRate, lesson: ls.lesson, notes: ls.notes, lines: ls.lines },
      { parry: 0, restores: 0, fullHeals: 0, tellRate: 0, lesson: true, notes: true, lines: true }, "Alex's lesson: no parries, Full Restores, Full Heals or tells; his notes a key item; every line fits")
    assert.ok(ls.stun < r.STUN.max && ls.moves > 0, `a small stun bar for the lesson (${ls.stun}), Porygon with its moves`)
    assert.ok(r.brick[0] > 0 && r.brick[1] === 0 && r.brick[2] > r.brick[0], `Brick Break rattles: it fills the stun bar even on a GOOD hit (${r.brick})`)
    assert.deepEqual(r.rattle.stun, [15, 20, 25, 10], 'Rock Smash, Crush Claw, Hammer Arm and Dizzy Punch fill the stun bar even on a GOOD hit')
    assert.deepEqual(r.rattle.guard, [25, 25, 25, 0], "a foe's Hammer Arm wears 25 more guard parried, jumped or landed; a dodge slips it")
    assert.equal(r.rattle.plain, 0, 'other moves wear no extra guard')
    assert.deepEqual(r.rattle.daze, [2, 0], 'Dizzy Punch dazes for 2 turns')
    assert.ok(r.rattle.moves && r.rattle.foes, "the four moves are Hoenn & Sinnoh's: discs, with a line each, and in the foes' strong sets (`hs`)")
    assert.deepEqual(r.rattle.shown, [60, 50], "a dazed guard bar doesn't show the turn's regen")
    assert.ok(r.GUARD.mend > 0 && r.GUARD.chip > 0, 'DEF moves mend the guard; a foe\'s DEF drops chip it')
    assert.deepEqual(r.exposedPick, [true, true], 'a pair goes for the Pokémon whose guard is broken')
    assert.deepEqual(r.log, { rings: 8, perfect: 2, parries: 2, jumps: 1, dodges: 1, misses: 2, heavy: 3, heavy_dodged: 1, heavy_parried: 1, guard_breaks: 1, stuns: 2 },
      'the defence log counts every ring once: PERFECT ones among the parries and jumps, heavy ones apart')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('rewards: evolution hold-to-stop, gym discs, packs, a disc on the shelf', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(1200)
    // A Lv 16 Charmander evolves; a tap of B doesn't stop it, a 3 s hold does.
    let revealed = null
    const evolve = async (holdMs) => {
      revealed = null
      await page.evaluate(() => { const m = individual(speciesByName('CHARMANDER'), 16, Math.random); m.hp = m.stats.hp; window.__vvm.party.splice(0, 9, m); window.__vvm.evolveNow(m) })
      await page.waitForTimeout(1600)
      await page.keyboard.down('z'); await page.waitForTimeout(holdMs); await page.keyboard.up('z')
      for (let i = 0; i < 80 && await page.evaluate(() => !!document.querySelector('.evostage')); i++) {
        // The reveal: a fresh, loaded image of the new form, in colour, and nothing else.
        const shown = await page.evaluate(() => { const c = document.querySelector('.evostage img.c'); return c && { n: document.querySelectorAll('.evostage img').length, loaded: c.complete && c.naturalWidth > 0, filter: getComputedStyle(c).filter } })
        if (shown) revealed = shown
        await page.keyboard.press('x'); await page.waitForTimeout(200)
      }
      return page.evaluate(() => window.__vvm.party[0].name)
    }
    assert.equal(await evolve(300), 'CHARMELEON', 'a short tap of B lets it evolve')
    assert.ok(revealed && revealed.n === 1 && revealed.loaded && !/brightness|invert/.test(revealed.filter), `the new form is shown loaded and in colour, not a silhouette: ${JSON.stringify(revealed)}`)
    assert.equal(await evolve(3300), 'CHARMANDER', 'holding B for 3 s stops it')
    const r = await page.evaluate(async () => {
      const v = window.__vvm
      const gymTypes = GYMS.filter((L) => !DISC_POOL.some((n) => moveInfo(n).type === L.type)).map((L) => L.short)
      const gd = v.gymDisc(GYMS[0])
      const pack = await v.givePack('test')
      SHOP.disc.on = true; SHOP.disc.rate = 100
      return { gymTypes, gymDiscType: moveInfo(gd).type, pack, bagPacks: Object.keys(v.bag).filter((k) => k.startsWith('pack:')).length, shelf: v.rollShelf().filter((x) => x.startsWith('disc')) }
    })
    assert.deepEqual(r.gymTypes, [], 'every Gym Leader has a disc of their type')
    assert.equal(r.gymDiscType, 'flying')
    assert.match(r.pack, /PACK$/); assert.equal(r.bagPacks, 0, 'packs go to the collection, not the Bag')
    assert.equal(r.shelf.length, 1); assert.match(r.shelf[0], /^disc:/)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('battle switches: wild and trainers each keep their kind away, and are kept', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(1000)
    const tapAs = async (kind) => {
      await page.selectOption('#nextTap', kind); await page.evaluate(() => document.getElementById('home').click())
      await page.waitForTimeout(2200)
      const st = await page.evaluate(() => ({ home: document.getElementById('home').className, battle: getComputedStyle(document.getElementById('battleL')).display }))
      await page.evaluate(() => document.getElementById('home').click()); await page.waitForTimeout(900)   // back to idle
      return st
    }
    // Wild off: even a tap pinned to a wild Pokémon, before any tutorial, opens the purchase screen.
    await page.click('#bWild'); assert.match(await page.textContent('#bWild'), /OFF/); assert.match(await page.textContent('#bTrainers'), /ON/)
    await page.click('#bTrainers')
    let st = await tapAs('wild'); assert.match(st.home, /\bin\b/); assert.equal(st.battle, 'none')
    st = await tapAs('scalper'); assert.match(st.home, /\bin\b/); assert.equal(st.battle, 'none')
    assert.deepEqual(await page.evaluate(() => [localStorage.getItem('vvm-wild'), localStorage.getItem('vvm-trainers')]), ['off', 'off'])
    // Trainer battles pick at random: Kanto and Johto's own A or B; in Hoenn and Sinnoh, the region's A, B or C (D is Unc's).
    const themes = () => page.evaluate(() => [...new Set(Array.from({ length: 120 }, () => window.__vvm.trainerTheme()))].sort())
    assert.deepEqual(await themes(), ['battle', 'battleB'])
    await page.evaluate(() => window.__vvm.setRegion('hs'))
    assert.deepEqual(await themes(), ['battleC', 'battleHSA', 'battleHSB'])
    assert.equal(await page.evaluate(() => window.__vvm.wildTheme()), 'wildHS', "the region's own wild theme")
    await page.evaluate(() => window.__vvm.setRegion('kj'))
    assert.deepEqual(await themes(), ['battle', 'battleB'], 'back in Kanto and Johto: A or B again')
    assert.equal(await page.evaluate(() => window.__vvm.wildTheme()), 'wild', 'and the wild battle')
    // Unc's glitch battles all play trainer battle D, and nobody else's do.
    assert.deepEqual(await page.evaluate(() => [...new Set(STORY.UNC.themes)]), ['battleD'])
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("Remi always brings a Growlithe or Houndour (or what they evolve into), from every pool and at every level", async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const bad = await page.evaluate(() => {
      const v = window.__vvm, remi = v.SCALPERS.find((T) => T.short === 'REMI'), dogs = ['GROWLITHE', 'ARCANINE', 'HOUNDOUR', 'HOUNDOOM'], out = []
      for (const lv of [5, 12, 20, 26, 31, 33, 40, 50, 60]) {
        const m = individual(speciesByName('CHARMANDER'), lv, Math.random); m.hp = m.stats.hp; v.party.splice(0, 9, m); v.badges.splice(0, 99, ...Array.from({ length: 16 }, (_, i) => i))
        for (const pool of [0, 1, 2]) for (let i = 0; i < 15; i++) { const d = v.deckFor(remi, lv, null, pool); if (!d.some((x) => dogs.includes(x.name))) out.push(`Lv ${lv} pool ${pool}: ${d.map((x) => x.name)}`) }
      }
      return out
    })
    assert.deepEqual(bad, [])
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a tap outside the Party, Bag or Box closes it, and never counts as a tap on the machine', async () => {
  const g = await openGame({ touch: true })   // a phone: the click after a tap lands on whatever is under the finger
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    await page.evaluate(() => {
      const m = individual(speciesByName('PIKACHU'), 10, Math.random); m.hp = m.stats.hp; window.__vvm.party.push(m)
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false })   // the toolbar is off until the tutorial's done
      window.__homeTaps = 0; document.getElementById('home').addEventListener('click', () => window.__homeTaps++, true)
    })
    // A point on the machine's screen, above the sheet's card: the dark backdrop while a sheet is open.
    const box = await (await page.$('#home')).boundingBox(), x = box.x + box.width / 2, y = box.y + 40
    for (const tool of ['tParty', 'tBag', 'tBox']) {
      await page.evaluate((t) => document.getElementById(t).click(), tool); await page.waitForSelector("#sheet.open")
      assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [x, y]), 'sheet', `${tool}: the backdrop covers the machine there`)
      await page.touchscreen.tap(x, y)
      await page.waitForTimeout(400)
      assert.equal(await page.$eval('#sheet', (el) => el.classList.contains('open')), false, `${tool}: the tap outside closed it`)
      assert.equal(await page.evaluate(() => window.__homeTaps), 0, `${tool}: and the machine didn't get the tap`)
      assert.notEqual(await page.$eval('#tts', (el) => el.textContent), 'STARTING…')
    }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Box: sort by IV total; a Box Pokémon shows its stats, and how its IVs compare with others of its kind', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    await page.evaluate(() => {
      const mk = (n, iv) => { const m = individual(speciesByName(n), 20, Math.random); m.ivs = Object.fromEntries(STAT_KEYS.map((k) => [k, iv])); m.stats = statsAt(m, m.level); m.hp = m.stats.hp; return m }
      window.__vvm.party.push(mk('PIKACHU', 10))
      window.__vvm.box.push(mk('TOGEPI', 5), mk('ABRA', 31), mk('TOGEPI', 20), mk('ZUBAT', 12))
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false })
      document.getElementById('tBox').click()
    })
    await page.waitForSelector('#sheetBody [data-boxsort="iv"]')
    await page.dispatchEvent('#sheetBody [data-boxsort="iv"]', 'click'); await page.waitForTimeout(200)
    const order = await page.evaluate(() => [...document.querySelectorAll('#sheetBody [data-withdraw]')].map((b) => b.closest('.boxrow').querySelector('.nm')).map((n) => [n.querySelector('b').textContent, n.textContent]))
    assert.deepEqual(order.map(([n]) => n), ['ABRA', 'TOGEPI', 'ZUBAT', 'TOGEPI'], 'highest IV total first')
    assert.match(order[0][1], /IV 186/, 'each row shows its IV total')
    // A Togepi's page: its stats, IV bars and both Togepi side by side, the best IVs picked out.
    const pageOf = await page.evaluate(() => {
      const row = [...document.querySelectorAll('#sheetBody .boxrow')].find((r) => /TOGEPI.*IV 120/.test(r.textContent))
      row.querySelector('[data-mon]').click()
      const b = document.getElementById('sheetBody')
      return { stats: b.querySelectorAll('.svt tr').length, nat: b.querySelector('.svnat')?.textContent ?? '', cmp: [...b.querySelectorAll('.cmp tr')].slice(1).map((r) => ({ me: r.classList.contains('me'), tot: r.lastElementChild.textContent, best: r.lastElementChild.classList.contains('best') })), moves: !!b.querySelector('.mvgrid') }
    })
    assert.equal(pageOf.stats, 7, 'a row for each of the six stats'); assert.match(pageOf.nat, /IV total 120\/186/)
    assert.deepEqual(pageOf.cmp, [{ me: true, tot: '120', best: true }, { me: false, tot: '30', best: false }], 'both Togepi, the one shown marked, best first')
    assert.ok(pageOf.moves, 'and its moves, as before')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: wild pools last as many days as the admin set (pool_days), counted from a Monday', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      window.__vvmApi = {
        async machine() { return { status: 'idle', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 5, wild: true, trainers: false, heal_price: 0.5, find_chance: 0, pool_days: 3,
          packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 5 }, async claim() { return { ok: true } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 8, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 1 }, wallet: 5, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(600)
    const r = await frame.evaluate(() => {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map((x) => [x.type, +x.value]))
      const day = Date.UTC(p.year, p.month - 1, p.day) / 864e5
      return { period: window.__vvm.thisWeek(), want: Math.floor((day + 3) / 3), left: window.__vvm.nextRotation(), when: document.getElementById('poolWhen').textContent }
    })
    assert.equal(r.period, r.want, 'three-day periods from a Monday')
    assert.ok(r.left > 0 && r.left <= 3 * 864e5, `the next change within 3 days (${r.left})`)
    assert.match(r.when, /^changes in [0-2]d \d+h$/)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: the idle screen scrolls the packs the VVM page names, and the game tells the page once the machine is on screen as it is, not before', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms))
      // A slow network: the save and the machine each take a moment, and the page's cover has to wait for both.
      window.__vvmApi = {
        async machine() { await wait(500); return { status: 'idle', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 5, wild: true, trainers: false, heal_price: 0.5, find_chance: 0, pool_days: 7,
          packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 5 }, async claim() { return { ok: true } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { await wait(700); return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 8, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 1 }, wallet: 5, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      // What the frame shows at the moment it says it's ready.
      window.__shown = []
      addEventListener('message', (e) => {
        if (e.data?.vvm !== 'shown') return
        const w = document.getElementById('game').contentWindow, d = w.document
        window.__shown.push({ from: e.source === w, home: d.getElementById('home').style.display, machine: !!w.__vvm.realShelf, save: !d.getElementById('tools').hidden })
      })
      // Two real packs, one with no art anywhere, and two names that aren't names at all.
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'
      f.src = '/rpg/index.html?app=1&u=u1&attract=fossil-lapras,neo-revelation-entei,no-such-pack,bad%20name,..%2Fx'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    // Before the save and the machine are in, nothing's been said.
    await frame.waitForFunction(() => document.getElementById('home').style.display === 'block', null, { timeout: 15000 })
    assert.deepEqual(await page.evaluate(() => window.__shown), [], 'not while the save and the machine are still on their way')
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(800)
    assert.deepEqual(await page.evaluate(() => window.__shown), [{ from: true, home: 'block', machine: true, save: true }], 'once, with the idle screen up, the save loaded and the machine read')
    assert.equal(await frame.evaluate(() => window.__vvmShown), true, 'and the flag, for a page that came to life after')
    const packs = await frame.evaluate(() => ({
      rows: document.querySelectorAll('#attractRows .row').length,
      shown: [...new Set([...document.querySelectorAll('#attractRows img')].filter((i) => i.style.display !== 'none').map((i) => i.getAttribute('src')))].sort(),
    }))
    assert.deepEqual(packs, { rows: 4, shown: ['/rpg/a/attract/fossil-lapras.webp', '/rpg/a/attract/neo-revelation-entei.webp'] }, 'the named packs, small copies, across all four rows; no art, left out')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Box: party to Box, Box to party, and a swap with a full party', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const names = () => page.evaluate(() => ({ party: window.__vvm.party.map((m) => m.name), box: window.__vvm.box.map((m) => m.name) }))
    await page.evaluate(() => {
      const mk = (n) => { const m = individual(speciesByName(n), 10, Math.random); m.hp = m.stats.hp; return m }
      window.__vvm.party.push(...['PIKACHU', 'EEVEE'].map(mk)); window.__vvm.box.push(mk('ABRA'))
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false })   // the toolbar is off until the tutorial's done
      document.getElementById('tBox').click()
    })
    const tap = async (sel) => { await page.dispatchEvent(`#sheetBody ${sel}`, 'click'); await page.waitForTimeout(150) }
    await page.waitForSelector('#sheetBody [data-deposit]')
    await tap('[data-deposit="1"]')                                   // EEVEE to the Box
    assert.deepEqual(await names(), { party: ['PIKACHU'], box: ['ABRA', 'EEVEE'] })
    assert.ok(await page.$eval('#sheetBody [data-deposit="0"]', (b) => b.disabled), 'the last party Pokémon stays')
    await tap('[data-withdraw="0"]')                                  // ABRA to the party
    assert.deepEqual(await names(), { party: ['PIKACHU', 'ABRA'], box: ['EEVEE'] })
    // A full party: SWAP IN, then the party member it replaces, in that slot.
    await page.evaluate(() => { for (const n of ['ODDISH', 'ZUBAT', 'GEODUDE', 'MAGIKARP']) { const m = individual(speciesByName(n), 10, Math.random); m.hp = m.stats.hp; window.__vvm.party.push(m) } })
    await page.evaluate(() => { document.getElementById('sheetClose').click() }); await page.waitForTimeout(300)
    await page.evaluate(() => document.getElementById('tBox').click()); await page.waitForSelector('#sheetBody [data-withdraw]')
    await tap('[data-withdraw="0"]'); await tap('[data-swapat="2"]')  // EEVEE in for ODDISH
    assert.deepEqual(await names(), { party: ['PIKACHU', 'ABRA', 'EEVEE', 'ZUBAT', 'GEODUDE', 'MAGIKARP'], box: ['ODDISH'] })
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Box: release a Pokémon from its page, after a confirm; a party Pokémon can\'t be released', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const names = () => page.evaluate(() => ({ party: window.__vvm.party.map((m) => m.name), box: window.__vvm.box.map((m) => m.name) }))
    await page.evaluate(() => {
      const mk = (n) => { const m = individual(speciesByName(n), 10, Math.random); m.hp = m.stats.hp; return m }
      window.__vvm.party.splice(0, 9, mk('PIKACHU')); window.__vvm.box.splice(0, 99, mk('ABRA'), mk('ZUBAT'))
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false })
      document.getElementById('tBox').click()
    })
    const tap = async (sel) => { await page.dispatchEvent(`#sheetBody ${sel}`, 'click'); await page.waitForTimeout(150) }
    const openMon = async (name) => { await page.waitForSelector('#sheetBody [data-mon]')
      const i = await page.$$eval('#sheetBody [data-mon]', (bs, n) => bs.find((b) => b.textContent.includes(n))?.getAttribute('data-mon'), name)
      assert.ok(i != null, `${name} has a page`); await tap(`[data-mon="${i}"]`) }
    await openMon('PIKACHU')
    assert.equal(await page.$('#sheetBody [data-release]'), null, 'no RELEASE for a party Pokémon')
    await tap('[data-back]')
    await openMon('ZUBAT')
    await tap('[data-release="ask"]')
    assert.match(await page.$eval('#sheetBody .release.ask', (e) => e.textContent), /Release ZUBAT.*can't be undone/, 'it asks first')
    await tap('[data-release="no"]')
    assert.deepEqual((await names()).box, ['ABRA', 'ZUBAT'], 'KEEP keeps it')
    await tap('[data-release="ask"]'); await tap('[data-release="yes"]')
    assert.deepEqual(await names(), { party: ['PIKACHU'], box: ['ABRA'] }, 'released: gone from the Box')
    assert.match(await page.$eval('#sheet', (e) => e.textContent), /ZUBAT was released/)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Bag: medicine, balls, Move Discs, battle tickets and other in their own pockets', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    await page.evaluate(() => {
      const m = individual(speciesByName('PIKACHU'), 10, Math.random); m.hp = m.stats.hp; window.__vvm.party.push(m)
      discItem('TAILWIND'); summonItem(0); window.__vvm.pairItem('brock_misty')
      Object.assign(window.__vvm.bag, { potion: 2, antidote: 1, ball: 3, great: 1, 'disc:TAILWIND': 1, thunderstone: 1, expshare: 1, notes: 1, 'summon:0': 1, 'double:brock_misty': 1 })
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click()
    })
    await page.waitForSelector('#sheetBody [data-tab]')
    const pocket = async (t) => {
      await page.dispatchEvent(`#sheetBody [data-tab="${t}"]`, 'click'); await page.waitForTimeout(150)
      return page.$$eval('#sheetBody .irow b', (bs) => bs.map((b) => b.textContent))
    }
    assert.deepEqual((await pocket('medicine')).sort(), ['ANTIDOTE', 'POTION'])
    assert.deepEqual((await pocket('balls')).sort(), ['GREAT BALL', 'POKé BALL'])
    assert.deepEqual(await pocket('discs'), ['TAILWIND'])
    assert.deepEqual((await pocket('battle')).sort(), ["ALEX'S NOTES", 'BROCK & MISTY', 'ZEPHYR SUMMON'], "summons, tickets and Alex's notes in their own pocket")
    assert.deepEqual((await pocket('other')).sort(), ['EXP. SHARE', 'THUNDER STONE'])
    assert.match(await page.textContent('#sheetBody [data-tab="balls"]'), /4/, 'a pocket shows how many it holds')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('held items: each has its art and its numbers; given and swapped from the Bag\'s HELD pocket, taken back on the stats page; a leader\'s ace holds their type\'s', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(async () => {
      const keys = Object.keys(HOLD_ITEMS)
      const art = await Promise.all(keys.map((k) => fetch(ART['item:' + k]).then((x) => x.ok && /image/.test(x.headers.get('content-type') ?? '')).catch(() => false)))
      const m = individual(speciesByName('PIKACHU'), 20, Math.random); m.hp = m.stats.hp
      const ace = (T) => giveFoeItems(T, T.team.map((n) => individual(DATA.trainer.find((t) => t.name === n) ?? speciesByName(n), 30, Math.random))).map((x) => x.item ?? null)
      const spent = new Set(), half = { ...m, item: 'sitrusberry', hp: Math.floor(m.stats.hp / 2) }
      return {
        noArt: keys.filter((k, i) => !art[i]), types: Object.keys(TYPE_ITEM).length, boosts: Object.values(HOLD_ITEMS).filter((h) => h.hold === 'type').length,
        power: [heldPower({ item: 'magnet' }, { type: 'electric', cat: 'spec' }), heldPower({ item: 'magnet' }, { type: 'water', cat: 'spec' }), heldPower({ item: 'muscleband' }, { type: 'water', cat: 'phys' }), heldPower({ item: 'wiseglasses' }, { type: 'water', cat: 'phys' }), heldPower({}, { type: 'fire', cat: 'phys' })],
        sash: [sashHolds({ item: 'focussash' }, 50, -10, 50, spent), sashHolds({ item: 'focussash' }, 49, -10, 50, spent), sashHolds({ item: 'focussash' }, 50, 5, 50, spent), sashHolds({ item: 'leftovers' }, 50, -1, 50, spent)],
        sitrus: [sitrusHeal(half, m.stats.hp, spent) === Math.ceil(m.stats.hp / 4), sitrusHeal({ ...half, hp: m.stats.hp }, m.stats.hp, spent), sitrusHeal(half, m.stats.hp, new Set([half]))],
        left: [leftoversHeal({ item: 'leftovers', hp: 50 }, 160), leftoversHeal({ item: 'leftovers', hp: 160 }, 160), leftoversHeal({ item: 'leftovers', hp: 0 }, 160)],
        bell: bellHeal({ item: 'shellbell', hp: 10 }, 40, 100),
        falkner: ace(GYMS[0]), whitney: ace(GYMS[2]), lance: ace(ELITE.find((L) => L.role === 'CHAMPION')), crewOnly: [...Array(200)].map(() => giveFoeItems({ short: 'CAMPER' }, ['PIDGEY', 'BIDOOF', 'PSYDUCK'].map((n) => individual(speciesByName(n), 10, Math.random))).filter((x) => x.item).length),
      }
    })
    assert.deepEqual(r.noArt, [], 'every held item has its picture')
    assert.equal(r.types, 18); assert.equal(r.boosts, 18, 'an item for every type')
    assert.deepEqual(r.power, [1.2, 1, 1.1, 1, 1], 'a type item powers its type, a Muscle Band physical moves, Wise Glasses special ones')
    assert.deepEqual(r.sash, [true, false, false, false], 'the sash: only from full HP, only for a knockout')
    assert.deepEqual(r.sitrus, [true, 0, 0], 'the berry: a quarter back at half HP, once')
    assert.deepEqual(r.left, [10, 0, 0], 'Leftovers: a sixteenth, not at full HP or fainted'); assert.equal(r.bell, 5)
    assert.deepEqual(r.whitney, [null, null, null, 'silkscarf'], "Whitney's ace holds a SILK SCARF")
    assert.deepEqual(r.falkner, [null, null, null], 'Falkner\'s holds nothing (hold: null, too hard with one)'); assert.ok(r.lance.at(-1), "Lance's ace holds one")
    assert.ok(r.crewOnly.every((n) => n <= 1) && r.crewOnly.some((n) => n === 1) && r.crewOnly.some((n) => n === 0), 'an everyday trainer: now and then one of theirs')

    // The Bag: give the lead Leftovers, swap in a Charcoal (the Leftovers come back), then take it on the stats page.
    await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARMANDER'), 12, Math.random); m.hp = m.stats.hp; v.party.push(m)
      Object.assign(v.bag, { leftovers: 1, charcoal: 1 }); document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click()
    })
    await page.waitForSelector('#sheetBody [data-tab]')
    await page.dispatchEvent('#sheetBody [data-tab="held"]', 'click'); await page.waitForTimeout(150)
    assert.deepEqual((await page.$$eval('#sheetBody .irow b', (bs) => bs.map((b) => b.textContent))).sort(), ['CHARCOAL', 'LEFTOVERS'], 'the HELD pocket')
    const give = async (k) => { await page.dispatchEvent(`#sheetBody [data-item="${k}"]`, 'click'); await page.waitForTimeout(150); await page.dispatchEvent('#sheetBody [data-target="0"]', 'click'); await page.waitForTimeout(150) }
    await give('leftovers')
    let st = await page.evaluate(() => ({ item: window.__vvm.party[0].item, bag: { ...window.__vvm.bag }, toast: document.querySelector('#sheetBody .toast')?.textContent }))
    assert.equal(st.item, 'leftovers'); assert.equal(st.bag.leftovers, 0); assert.match(st.toast, /holding the LEFTOVERS/)
    await page.dispatchEvent('#sheetBody [data-tab="held"]', 'click'); await page.waitForTimeout(150)
    await give('charcoal')
    st = await page.evaluate(() => ({ item: window.__vvm.party[0].item, bag: { ...window.__vvm.bag }, toast: document.querySelector('#sheetBody .toast')?.textContent }))
    assert.deepEqual([st.item, st.bag.charcoal, st.bag.leftovers], ['charcoal', 0, 1], 'swapped: the Leftovers back in the Bag'); assert.match(st.toast, /LEFTOVERS went back/)
    await page.click('#sheetClose'); await page.waitForTimeout(400); await page.evaluate(() => document.getElementById('tParty').click())
    await page.waitForSelector('#sheetBody [data-stat="0"]')
    assert.ok(await page.$('#sheetBody .prow .heldic'), 'the Party shows who holds what')
    await page.dispatchEvent('#sheetBody [data-stat="0"]', 'click'); await page.waitForTimeout(150)
    assert.match(await page.textContent('#sheetBody .svheld'), /CHARCOAL/)
    await page.dispatchEvent('#sheetBody [data-take]', 'click'); await page.waitForTimeout(150)
    st = await page.evaluate(() => ({ item: window.__vvm.party[0].item ?? null, charcoal: window.__vvm.bag.charcoal, row: document.querySelector('#sheetBody .svheld')?.textContent }))
    assert.deepEqual([st.item, st.charcoal], [null, 1], 'taken back'); assert.match(st.row, /Nothing/)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Prestige Token: one per Hoenn & Sinnoh badge, friendly battle with Alex and glitch battle with Unc; a Pokémon above the range drops to its bottom with every IV +10 to 30, once; none while the update is off', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForFunction(() => window.__vvm?.setHsLive, null, { timeout: 15000 })
    const r = await page.evaluate(() => {
      const v = window.__vvm, at = (n, hoenn = false, sinnoh = false) => { v.hsBadges.splice(0, v.hsBadges.length, ...Array.from({ length: n }, (_, i) => 16 + i)); Object.assign(v.hs, { hoenn, sinnoh }); return v.prestigeLevel() }
      const levels = [at(0), at(1), at(3), at(8), at(8, true), at(9, true), at(16, true), at(16, true, true)]
      const want = [10, HS_GYM_CAP[0], HS_GYM_CAP[2], HS_GYM_CAP[7], HS_LEAGUE_CAP.hoenn, HS_GYM_CAP[8], HS_GYM_CAP[15], HS_LEAGUE_CAP.sinnoh]
      at(2); v.setHsStarted(true); delete v.bag.prestige
      const arrived = v.catchUpPrestige()   // reaching Hoenn brings none now, only the wins
      v.setHsRival(1); v.setStory('UNC', 1)
      const got = [arrived, v.catchUpPrestige(), v.catchUpPrestige(), v.bag.prestige, v.prestigeGot]
      return { levels, want, got }
    })
    assert.deepEqual(r.levels, r.want, 'the bottom of the range: the cap before the one you\'re working towards')
    assert.deepEqual(r.got, [2, 2, 0, 4, 4], 'one for each of 2 badges, then one for Alex\'s first friendly battle and one for Unc\'s first glitch battle, each handed over once')

    // The Bag: a Lv 60 Charizard in the Box and a Lv 9 Pidgey in the party (2 badges: down to Lv 19).
    await page.evaluate(() => {
      const v = window.__vvm, c = individual(speciesByName('CHARIZARD'), 60, () => 0.5), p = individual(speciesByName('PIDGEY'), 9, Math.random)
      c.hp = c.stats.hp; p.hp = p.stats.hp; c.ivs.atk = 28; v.party.splice(0, v.party.length, p); v.box.splice(0, v.box.length, c); v.bag.prestige = 2
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click()
    })
    await page.waitForSelector('#sheetBody [data-tab]')
    await page.dispatchEvent('#sheetBody [data-tab="other"]', 'click'); await page.waitForTimeout(150)
    assert.match(await page.textContent('#sheetBody [data-item="prestige"]'), /PRESTIGE TOKEN.*Lv 19.*1 Pokémon can use it/)
    await page.dispatchEvent('#sheetBody [data-item="prestige"]', 'click'); await page.waitForTimeout(150)
    assert.equal((await page.$$('#sheetBody [data-prestige]')).length, 1, 'only the one above Lv 19 (the Box counts)')
    await page.dispatchEvent('#sheetBody [data-prestige]', 'click'); await page.waitForTimeout(150)
    const st = await page.evaluate(() => { const c = window.__vvm.box[0]; return { name: c.name, level: c.level, ivs: c.ivs, prestige: c.prestige, hp: c.hp === c.stats.hp, stats: JSON.stringify(c.stats) === JSON.stringify(statsAt(c, 19)), bag: window.__vvm.bag.prestige, toast: document.querySelector('#sheetBody .toast')?.textContent } })
    assert.deepEqual([st.name, st.level, st.prestige, st.hp, st.stats, st.bag], ['CHARIZARD', 19, 1, true, true, 1], 'Lv 19, its stats with it, still a Charizard, one token spent')
    assert.equal(st.ivs.atk, 31, '28 + 10 or more stops at 31'); assert.ok(st.ivs.hp >= 26 && st.ivs.hp <= 31, `16 + 10 to 30: ${st.ivs.hp}`)
    assert.match(st.toast, /Lv 60 → 19/)
    await page.evaluate(() => { window.__vvm.box[0].level = 40 })
    await page.dispatchEvent('#sheetBody [data-back]', 'click'); await page.waitForTimeout(150)
    assert.match(await page.textContent('#sheetBody [data-item="prestige"]'), /nobody above Lv 19/, 'once per Pokémon')

    // Off: no tokens in the Bag, and none handed over.
    const off = await page.evaluate(() => { const v = window.__vvm; v.setHsLive(false); v.hsBadges.push(18); return { got: v.catchUpPrestige(), list: v.bagList() } })
    assert.equal(off.got, 0); assert.doesNotMatch(off.list, /PRESTIGE/)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: the VVM sells the Prestige Token (one a day), only once you\'ve been to Hoenn & Sinnoh', async () => {
  for (const started of [true, false]) {
    const g = await openGame()
    try {
      const { page } = g
      await page.evaluate((started) => {
        let balance = 10; const owned = {}
        window.__vvmApi = {
          async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: false, trainers: true, hs: true, heal_price: 0.5, find_chance: 0,
            packs: [{ set_code: 'base2', set_name: 'Jungle', image: '/rpg/a/jungle-scyther.webp', quantity: 3, description: 'x' }], tickets: [],
            supplies: [{ key: 'prestige_token', kind: 'item', name: 'Prestige Token', description: 'A strong Pokémon starts again for Hoenn & Sinnoh: down to the bottom of your level range, every IV +10', price: 5, contents: null, max: 1, left_today: 1 },
              { key: 'potion', kind: 'item', name: 'Potion', description: 'Heals 30% HP', price: 0.25, contents: null, max: 9, left_today: null }], boxes: [] } },
          async balance() { return balance }, async claim() { return { ok: true, reason: 'ok' } }, async heartbeat() {}, async release() {},
          async checkout(p, t, sup) { for (const x of sup) owned[x.key] = (owned[x.key] ?? 0) + x.qty; return { ok: true, reason: 'ok', packs_bought: 0, supplies_bought: 1, balance } },
          async takeItems(keys) { return [] }, async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
          async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
          async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        }
        const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
        localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 1 }, wallet: 10, badges: [0, 1], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {}, hsStarted: started, fame: started ? { at: 1 } : null }))
        const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px;border:0'; f.src = '/rpg/index.html?app=1&u=u1'
        RUN++; document.body.replaceChildren(f)
      }, started)
      const frame = await (await page.waitForSelector('#game')).contentFrame()
      await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
      await page.waitForTimeout(1200)
      for (let t = 0; t < 4 && !(await frame.$('[data-buy="sup:potion"]')); t++) { await frame.evaluate(() => { document.getElementById('nextTap').value = 'none'; document.getElementById('home').click() }); await page.waitForTimeout(1500) }
      await page.waitForTimeout(800)
      assert.equal(!!(await frame.$('[data-buy="sup:prestige_token"]')), started, started ? 'on your shelf once you\'ve been there' : 'not before')
      if (started) { await frame.click('[data-buy="sup:prestige_token"]'); await page.waitForTimeout(500); assert.match(await frame.textContent('.shelfpop'), /1 left today[\s\S]*Once per Pokémon/) }
      assert.deepEqual(g.errors, [])
    } finally { await g.close() }
  }
})

test('accuracy down (Flash, Sand Attack, Smokescreen, Kinesis, Mud-Slap): your strike rings are dazzled, more each stage; a foe\'s Mud-Slap lowers yours', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const look = (b, v) => { const x = window.__vvm.ringLook(b, v), cs = getComputedStyle(x.el), out = { cls: x.el.className, dz: x.el.dataset.dazzle ?? null, o: parseFloat(cs.getPropertyValue('--dz-o')) || 1, b: parseFloat(cs.getPropertyValue('--dz-b')) || 0 }; x.clear(); return out }
      return { looks: [0, 1, 2, 3, 5].map((b) => look(b, 0)), both: look(2, 2),
        lowering: Object.entries({ ...MOVEDEX, ...SUPPORT }).filter(([, m]) => m.effect === 'accDown' || m.accDown).map(([n]) => n).sort(),
        // A foe's Mud-Slap comes from its own move list, a copy without the flag: looked up by name.
        foeMudSlap: accDownOf(WILD_MOVES.ground.find((m) => m.name === 'MUD-SLAP')), tackle: accDownOf(WILD_MOVES.ground.find((m) => m.name === 'TACKLE')) }
    })
    assert.deepEqual(r.lowering, ['FLASH', 'KINESIS', 'MIRROR SHOT', 'MUD BOMB', 'MUD-SLAP', 'SAND ATTACK', 'SMOKESCREEN'], 'every move that lowers accuracy')
    assert.equal(r.looks[0].cls, 'ring', 'accuracy as normal: a plain ring')
    assert.deepEqual(r.looks.slice(1).map((x) => x.dz), ['1', '2', '3', '3'], 'one look per stage, the third the most (lower still looks like the third)')
    assert.ok(r.looks.slice(1, 4).every((x, i, a) => /dazzle/.test(x.cls) && (!i || (x.o < a[i - 1].o && x.b > a[i - 1].b))), `dimmer and blurrier each stage: ${JSON.stringify(r.looks)}`)
    assert.match(r.both.cls, /veil.*dazzle|dazzle.*veil/, 'with an evasive target too, both')
    assert.equal(r.foeMudSlap, 1, "a foe's Mud-Slap lowers your accuracy"); assert.equal(r.tackle, 0)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('attack effects: every move has its own look, and every one plays without errors', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(async () => {
      document.getElementById('home').style.display = 'none'; document.getElementById('battleL').style.display = 'block'
      const A = { x: 100, y: 194 }, T = { x: 220, y: 114 }, el = document.getElementById('player'), recipes = {}
      const names = Object.keys(MOVEDEX)
      for (const name of names) recipes[name] = window.__fx.recipe(moveInfo(name))
      // A thrown rock really flies: its pieces are on the layer mid-throw (they once went to a same-named function instead).
      const layer = document.getElementById('fx'), thrown = window.__fx.strike(moveInfo('ROCK THROW'), A, T, el, true)
      await new Promise((r) => setTimeout(r, 120)); const pieces = layer.childElementCount; await thrown
      // In batches, so the run is quick but the layer doesn't hold hundreds of particles at once.
      for (let i = 0; i < names.length; i += 12) await Promise.all(names.slice(i, i + 12).map(async (name) => {
        const mv = moveInfo(name); await window.__fx.strike(mv, A, T, el, true); window.__fx.impact(T, mv.type, true)
      }))
      const counts = {}; for (const R of Object.values(recipes)) counts[R] = (counts[R] ?? 0) + 1
      return { recipes, counts, total: names.length, pieces }
    })
    for (const [name, R] of Object.entries(r.recipes)) assert.ok(typeof R === 'string' && R, `${name} has an effect`)
    assert.ok(r.pieces >= 3, `Rock Throw's rocks are on screen mid-throw (${r.pieces})`)
    assert.ok(Object.keys(r.counts).length >= 25, `moves use many different effects (${Object.keys(r.counts).length})`)
    assert.ok(Math.max(...Object.values(r.counts)) < r.total * 0.25, `no one effect covers a quarter of the moves: ${JSON.stringify(r.counts)}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('status-move effects: every move that changes stats or a condition has a look, and each plays without errors', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(async () => {
      document.getElementById('home').style.display = 'none'; document.getElementById('battleL').style.display = 'block'
      const A = { x: 100, y: 194 }, T = { x: 220, y: 114 }, u = document.getElementById('player'), t = document.getElementById('enemy')
      const kinds = ['accDown', 'evaUp', 'stat', 'atkUp', 'growth', 'status', 'confuse', 'swagger', 'seed', 'yawn', 'taunt']
      const names = Object.keys(SUPPORT).filter((n) => kinds.includes(SUPPORT[n].effect))
      const missing = names.filter((n) => !window.__fx.castable(n)), heals = ['RECOVER', 'PROTECT', 'RAIN DANCE'].filter((n) => window.__fx.castable(n))
      // Smokescreen's cloud is on the layer as it hangs over the target.
      const layer = document.getElementById('fx'), smoke = window.__fx.cast('SMOKESCREEN', A, T, u, t)
      await new Promise((res) => setTimeout(res, 600)); const puffs = layer.childElementCount; await smoke
      for (let i = 0; i < names.length; i += 8) await Promise.all(names.slice(i, i + 8).map((n) => window.__fx.cast(n, A, T, u, t)))
      return { names, missing, heals, puffs }
    })
    assert.ok(r.names.length >= 40, `status moves found (${r.names.length})`)
    assert.ok(r.names.includes('SMOKESCREEN') && r.names.includes('THUNDER WAVE') && r.names.includes('SWORDS DANCE'))
    assert.deepEqual(r.missing, [], 'every one has a look')
    assert.deepEqual(r.heals, [], 'heals, Protect and weather keep their own effects')
    assert.ok(r.puffs >= 8, `Smokescreen's cloud covers the target (${r.puffs} puffs)`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: the save is the account\'s, and a newer one from another device wins', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const mk = (n) => { const m = individual(speciesByName(n), 12, Math.random); m.hp = m.stats.hp; learnAtLevel(m); return m }
      const save = (name, at, rev) => ({ v: 1, at, rev, party: [mk(name)], box: [], bag: {}, wallet: 0, badges: [], champion: false, eliteStep: 0, freeHeal: 1, gifted: true, roam: {}, weekShift: 0, reports: {} })
      const calls = window.__calls = []
      let acct = { data: save('EEVEE', 2000, 5), rev: 5 }
      window.__elsewhere = () => { acct = { data: save('PIKACHU', 3000, acct.rev), rev: acct.rev + 1 } }   // played and saved on another device
      window.__vvmApi = {
        async machine() { return { status: 'maintenance', cycle_no: 1, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 1, wild: true, trainers: true, packs: [], tickets: [], supplies: [] } },
        async takeItems() { return [] }, async heartbeat() {}, async release() {},
        async loadSave() { calls.push(['loadSave']); return acct },
        async putSave(data, rev) {
          calls.push(['putSave', rev])
          if (rev !== acct.rev) return { ok: false, reason: 'conflict', rev: acct.rev, data: acct.data }
          acct = { data, rev: rev + 1 }; return { ok: true, reason: 'ok', rev: acct.rev, data: null }
        },
        async deleteSave() {},
      }
      // This browser holds an older copy, from revision 4.
      localStorage.setItem('vvm-save:u1', JSON.stringify(save('CHARMANDER', 1000, 4)))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)   // stop this page's own game first
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm?.party[0]?.name === 'EEVEE', null, { timeout: 15000 })
    // Saving sends it up, made from revision 5.
    await frame.evaluate(() => window.__saveNow())
    await page.waitForFunction(() => window.__calls.some((c) => c[0] === 'putSave' && c[1] === 5))
    // Meanwhile it's played elsewhere: the next save is refused and the newer one (PIKACHU) loads.
    await page.evaluate(() => window.__elsewhere())
    await frame.evaluate(() => window.__saveNow())
    await frame.waitForFunction(() => window.__vvm?.party[0]?.name === 'PIKACHU', null, { timeout: 15000 })
    const local = await frame.evaluate(() => JSON.parse(localStorage.getItem('vvm-save:u1')))
    assert.equal(local.party[0].name, 'PIKACHU'); assert.equal(local.rev, 7)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: sold out shows the real clock, with nothing covering the stamp or the notice', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => {
      window.__vvmApi = {
        async machine() { return { status: 'out_of_stock', cycle_no: 3, seconds_left: 192, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 11.56, wild: false, trainers: false, packs: [], tickets: [], supplies: [] } },
        async loadSave() { return null }, async putSave() { return { ok: true, rev: 1 } }, async takeItems() { return [] }, async claim() { return { ok: false, reason: 'not_stocked' } }, async release() {},
      }
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:390px;height:844px;border:0'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)   // stop this page's own game first
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm?.realShelf, null, { timeout: 15000 })
    await frame.evaluate(() => document.getElementById('home').click())
    await frame.waitForFunction(() => /\bout\b/.test(document.getElementById('home').className), null, { timeout: 10000 }); await page.waitForTimeout(1500)
    const st = await frame.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect()
      return { cls: document.getElementById('home').className, line: document.getElementById('homeLine').textContent, sub: document.getElementById('homeSub').textContent,
        walletTop: r('#wallet').top, noticeBottom: r('.attract .notice').bottom, stampBottom: r('.attract .stamp').bottom, rowsBottom: r('#attractRows').bottom }
    })
    assert.doesNotMatch(st.cls, /has-sup/, 'no empty supplies shelf when sold out')
    assert.equal(st.line, 'SOLD OUT'); assert.match(st.sub, /changes in 3:\d\d/)
    assert.ok(st.walletTop >= st.noticeBottom - 1, 'the tokens chip sits below the notice')
    assert.ok(st.stampBottom <= st.rowsBottom + 30, 'the stamp sits on the packs')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: the real machine, checkout, packs, sealed boxes and tokens go through the bridge', async () => {
  const g = await openGame()
  try {
    const { page } = g
    // A stand-in for the VVM tab's bridge (lib/vending/gameBridge.ts) on the parent, and the game in a same-origin frame.
    await page.evaluate(() => {
      const calls = window.__calls = []
      let balance = 10, owned = { potion: 2, move_disc: 1, full_heal: 1, hyper_potion: 2, max_revive: 1, ultra_ball: 3, thunder_stone: 1, linking_cord: 2, dragon_scale: 1, dawn_stone: 1, rematch_gym_1: 1, double_falkner_bugsy: 1 }
      window.__vvmApi = {
        async machine() { calls.push(['machine']); return { status: 'in_stock', cycle_no: 7, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: false, trainers: false, heal_price: 0.75,
          packs: [{ set_code: 'base2', set_name: 'Jungle', image: '/rpg/a/jungle-scyther.webp', quantity: 3, description: null }], tickets: [],
          supplies: [{ key: 'great_ball', kind: 'item', name: 'Great Ball', description: 'Catch rate ×1.5', price: 0.4, contents: null },
            { key: 'elite_ticket', kind: 'item', name: 'Elite Four Ticket', description: 'All five League battles', price: 5, contents: null },
            { key: 'rematch_gym_0', kind: 'item', name: 'Falkner Rematch', description: 'Rematch Falkner', price: 1, contents: null, max: 1, left_today: null },
            { key: 'double_falkner_bugsy', kind: 'item', name: 'Falkner & Bugsy Double', description: 'Double battle', price: 2, contents: null, max: 1, left_today: null },
            { key: 'double_brock_misty', kind: 'item', name: 'Brock & Misty Double', description: 'Double battle', price: 2, contents: null, max: 1, left_today: null },
            { key: 'rematch_gym_1', kind: 'item', name: 'Bugsy Rematch', description: 'Rematch Bugsy', price: 1, contents: null, max: 1, left_today: null },
            { key: 'gym_summon', kind: 'item', name: 'Gym Summon', description: 'Your next gym', price: 3, contents: null, max: 1, left_today: null }],
          boxes: [{ box_id: 5, name: 'Jungle Booster Box', set_name: 'Jungle', packs: 36, price: 3, image: '/rpg/a/jungle-scyther.webp', quantity: 2, max: 1 }] } },
        async balance() { return balance },
        async claim() { calls.push(['claim']); return { ok: true, reason: 'ok', holder_name: null, expires_at: null } },
        async heartbeat() { calls.push(['heartbeat']) },
        async release() { calls.push(['release']) },
        async checkout(packs, tickets, supplies, boxes) {
          calls.push(['checkout', packs, tickets, supplies, boxes])
          balance -= packs.reduce((a, p) => a + p.qty, 0) + supplies.reduce((a, s) => a + s.qty * 0.4, 0) + boxes.reduce((a, b) => a + b.qty * 3, 0)
          for (const s of supplies) owned[s.key] = (owned[s.key] ?? 0) + s.qty
          return { ok: true, reason: 'ok', packs_bought: 1, tickets_bought: 0, supplies_bought: 1, balance, restocked: false }
        },
        async buyHeal() { calls.push(['buyHeal']); if (balance < 0.75) return { ok: false, reason: 'insufficient_tokens', price: 0.75, balance }; balance -= 0.75; return { ok: true, reason: 'ok', price: 0.75, balance } },
        async takeItems(keys) { calls.push(['take', keys]); const out = keys.filter((k) => owned[k]).map((k) => ({ key: k, qty: owned[k] })); for (const k of keys) delete owned[k]; return out },
        async awardPack(source) { calls.push(['awardPack', source]); return { ok: true, reason: 'ok', set_name: 'Fossil', pack_name: 'Lapras', image_url: '/packs/x.webp', left_today: 2 } },
        async awardTokens(amount, source) { calls.push(['awardTokens', amount, source]); balance += Math.min(amount, 1); return { ok: true, reason: 'ok', awarded: Math.min(amount, 1), balance } },
        async loadSave() { calls.push(['loadSave']); return null },
        async wildSeed() { calls.push(['wildSeed']); return { report: { code: 'TAC-07', venue: 'Safeway', city: 'Tacoma', at: '2026-10-30T18:00:00Z' }, machines: [{ code: 'KNT-02', venue: 'WinCo Foods', city: 'Kent' }] } },
        async putSave(data, rev) { calls.push(['putSave', rev]); return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } },
        async deleteSave() {},
      }
      // A save, so the game opens past the tutorial.
      const m = individual(speciesByName('CHARMANDER'), 12, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 1 }, wallet: 99, badges: [], champion: false, eliteStep: 0, freeHeal: 1, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)   // stop this page's own game first
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf && window.__vvm.bag.potion === 2, null, { timeout: 15000 })
    const start = await frame.evaluate(() => ({ wallet: document.getElementById('wallet').textContent, discs: Object.keys(window.__vvm.bag).filter((k) => k.startsWith('disc:')).length }))
    assert.equal(start.wallet, '10.00 tk', 'the wallet is the real balance'); assert.equal(start.discs, 1, 'a bought Move Disc became a disc in the Bag')
    assert.equal(await frame.evaluate(() => window.__vvm.bag.fullheal), 1, 'a bought Full Heal is a FULL HEAL in the Bag')
    assert.deepEqual(await frame.evaluate(() => [window.__vvm.bag.hyper, window.__vvm.bag.maxrevive]), [2, 1], 'bought Hyper Potions and a Max Revive are in the Bag')
    assert.equal(await frame.evaluate(() => window.__vvm.bag.ultra), 3, 'bought Ultra Balls are in the Bag')
    assert.deepEqual(await frame.evaluate(() => [window.__vvm.bag.thunderstone, window.__vvm.bag.linkcable, window.__vvm.bag.dragonscale, window.__vvm.bag.dawnstone]), [1, 2, 1, 1], 'bought evolution items (the Dawn Stone too) are the game\'s own in the Bag')
    assert.equal(await frame.evaluate(() => window.__vvm.bag['rematch:gym_1']), 1, 'a bought rematch ticket is in the Bag, for that leader')
    assert.equal(await frame.evaluate(() => window.__vvm.bag['double:falkner_bugsy']), 1, 'and a bought double battle ticket, for that pair')
    // The wild pool is the machine of your latest real timer report (Timers tab), not one of the game's own.
    await frame.waitForFunction(() => /TAC-07/.test(document.getElementById('poolWhere').textContent), null, { timeout: 10000 })
    const pool = await frame.evaluate(() => ({ where: document.getElementById('poolWhere').textContent, shown: [...document.querySelectorAll('#poolMons .nm')].map((b) => b.textContent), want: window.__vvm.poolFor('TAC-07') }))
    assert.match(pool.where, /TAC-07 · Safeway, Tacoma.*from your latest timer report/)
    assert.deepEqual(pool.shown, pool.want, 'the six shown are that machine\'s pool this week')
    // Neither kind of battle is live (admin switches): no battle switches, and even a tap pinned to a wild Pokémon
    // claims the real machine and shows its shelf.
    assert.deepEqual(await frame.evaluate(() => [document.getElementById('bWild').hidden, document.getElementById('bTrainers').hidden]), [true, true])
    await frame.evaluate(() => { document.getElementById('nextTap').value = 'wild'; document.getElementById('home').click() })
    await frame.waitForSelector('[data-buy="set:base2"]', { timeout: 10000 }); await page.waitForTimeout(1200)   // the screen finishes fading in
    assert.equal(await frame.evaluate(() => document.querySelector('[data-buy="sup:elite_ticket"]')), null, 'no Elite Four ticket on the shelf before all 8 badges')
    assert.equal(await frame.evaluate(() => document.querySelector('[data-buy="sup:rematch_gym_0"]')), null, 'no rematch on the shelf with a leader you haven\'t beaten')
    assert.equal(await frame.evaluate(() => document.querySelector('[data-buy="sup:double_falkner_bugsy"]')), null, 'no double battle with a pair you haven\'t beaten')
    assert.ok(await frame.$('[data-buy="sup:gym_summon"]'), 'a Gym Summon, with a gym to go to')
    // A tap opens an item's details; its quantity and ADD put it in the cart. The box: 2 asked for, only 1 allowed.
    await frame.evaluate(() => { const add = (k, n = 1) => { document.querySelector(`[data-buy="${k}"]`).click(); for (let i = 1; i < n; i++) document.querySelector('#shelfPop [data-pop="plus"]:not([disabled])')?.click(); document.querySelector('#shelfPop [data-pop="add"]')?.click() }; add('set:base2'); add('sup:great_ball'); add('box:5', 2) })
    await frame.evaluate(() => document.getElementById('cbGo').click())
    await frame.waitForSelector('[data-co="pay"]:not([disabled])'); await frame.evaluate(() => document.querySelector('[data-co="pay"]').click())
    await frame.waitForFunction(() => window.__vvm.bag.great === 1, null, { timeout: 10000 })
    const pack = await frame.evaluate(() => window.__vvm.givePack('trainer'))
    assert.equal(pack, 'a FOSSIL PACK')
    const calls = await page.evaluate(() => window.__calls)
    const co = calls.find((c) => c[0] === 'checkout')
    assert.deepEqual(co.slice(1), [[{ set_code: 'base2', qty: 1 }], [], [{ key: 'great_ball', qty: 1 }], [{ box_id: 5, qty: 1 }]], 'packs, supplies and a sealed box (up to its limit) in one checkout')
    assert.ok(calls.some((c) => c[0] === 'claim')); assert.ok(calls.some((c) => c[0] === 'awardPack' && c[1] === 'trainer'))
    assert.deepEqual(calls.find((c) => c[0] === 'putSave'), ['putSave', null], 'a browser save from before goes up to the account')
    assert.equal(await frame.evaluate(() => document.getElementById('wallet').textContent), '5.60 tk')
    assert.equal(await frame.evaluate(() => getComputedStyle(document.getElementById('battleL')).display), 'none', 'no battle happened')
    // With all 8 Johto badges, the next visit's shelf has the ticket (greyed out here: trainer battles aren't live).
    await frame.evaluate(() => window.__vvm.badges.push(0, 1, 2, 3, 4, 5, 6, 7))
    for (let i = 0; i < 4 && !(await frame.$('[data-buy="sup:elite_ticket"]')); i++) {   // back to idle first, then a tap opens the shelf again
      await frame.evaluate(() => document.getElementById('home').click()); await page.waitForTimeout(2000)
    }
    const tile = await frame.waitForSelector('[data-buy="sup:elite_ticket"]', { timeout: 10000 })
    assert.equal(await tile.evaluate((b) => b.disabled), true)
    // The same machine, now you qualify: Falkner's rematch is there too, and the Gym Summon isn't (no gym left before the League).
    assert.ok(await frame.$('[data-buy="sup:rematch_gym_0"]'), 'the rematch, once Falkner is beaten')
    assert.ok(await frame.$('[data-buy="sup:double_falkner_bugsy"]'), 'Falkner & Bugsy, once both are beaten')
    assert.equal(await frame.evaluate(() => document.querySelector('[data-buy="sup:double_brock_misty"]')), null, 'not Brock & Misty: not beaten yet')
    // One of each ticket at a time (v112): Bugsy's rematch and Falkner & Bugsy's double battle are in the Bag already, so theirs are greyed out; Falkner's isn't.
    const held = await frame.evaluate(() => Object.fromEntries(['rematch_gym_1', 'double_falkner_bugsy', 'rematch_gym_0'].map((k) => [k, document.querySelector(`[data-buy="sup:${k}"] .meta`)?.textContent ?? ''])))
    assert.match(held.rematch_gym_1, /you have one: use it first/, `a rematch ticket you hold isn't sold again (${held.rematch_gym_1})`)
    assert.match(held.double_falkner_bugsy, /you have one: use it first/, `nor a double battle ticket (${held.double_falkner_bugsy})`)
    assert.doesNotMatch(held.rematch_gym_0, /use it first/, `another leader's is fine (${held.rematch_gym_0})`)
    assert.equal(await frame.evaluate(() => document.querySelector('[data-buy="sup:gym_summon"]')), null, 'no Gym Summon with all 8 Johto badges, before the League')
    await page.waitForTimeout(1200); await tile.evaluate((b) => b.querySelector('b').click())
    assert.equal(await frame.evaluate(() => document.getElementById('cbSum').textContent), 'CART empty', 'a greyed-out tile never goes in the cart')
    // A battle at a stocked machine doesn't hold it; coming back from one does, so the shelf can be bought from
    // straight away (it used to need tapping out and back in: the server refused the checkout, not_holder).
    await frame.evaluate(() => { window.__vvm.machine.lockedBy = null })
    const claims = (await page.evaluate(() => window.__calls)).filter((c) => c[0] === 'claim').length
    await frame.evaluate(() => window.__vvm.backToMachine('in'))
    assert.equal((await page.evaluate(() => window.__calls)).filter((c) => c[0] === 'claim').length, claims + 1, 'back from a battle: the machine is claimed')
    assert.equal(await frame.evaluate(() => window.__vvm.machine.lockedBy), 'YOU')
    await frame.evaluate(() => { const add = (k, n = 1) => { document.querySelector(`[data-buy="${k}"]`).click(); for (let i = 1; i < n; i++) document.querySelector('#shelfPop [data-pop="plus"]:not([disabled])')?.click(); document.querySelector('#shelfPop [data-pop="add"]')?.click() }; add('sup:great_ball') })
    assert.match(await frame.evaluate(() => document.getElementById('cbSum').textContent), /CART 1/)
    // The Pokémon Center after today's 3 free heals: the server's price, paid through the bridge.
    const healed = await frame.evaluate(async () => {
      const v = window.__vvm, day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
      v.setHeals({ day, used: v.FREE_HEALS }); for (const m of v.party) m.hp = 1
      document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tParty').click()
      const btn = document.querySelector('#sheetBody [data-heal]'), text = btn.querySelector('small').textContent, before = v.wallet
      btn.click()
      for (let i = 0; i < 50 && /Paying/.test(document.querySelector('#sheetBody .toast')?.textContent ?? 'Paying'); i++) await new Promise((r) => setTimeout(r, 100))
      const out = { cased: !!document.querySelector('#sheetBody .badgecase'), text, before, after: v.wallet, full: v.party.every((m) => m.hp === m.stats.hp), toast: document.querySelector('#sheetBody .toast').textContent, wallet: document.getElementById('wallet').textContent }
      document.getElementById('sheetClose').click()
      return out
    })
    assert.match(healed.text, /for 0\.75 tk/, "the admin's price, from the machine")
    assert.equal(healed.cased, false, "in the app the badge case is on the trainer card, not the Party")
    assert.ok(healed.full, 'the paid heal heals the party'); assert.match(healed.toast, /That was 0\.75 tk/)
    assert.equal(Math.round((healed.before - healed.after) * 100) / 100, 0.75, 'the server took the price'); assert.equal(healed.wallet, `${healed.after.toFixed(2)} tk`)
    assert.equal((await page.evaluate(() => window.__calls)).filter((c) => c[0] === 'buyHeal').length, 1)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: on cooldown, a tap that turns into a battle shows the cooldown, not a shelf you can\'t buy from', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const calls = window.__calls = []
      // A stocked machine, but you bought a minute ago: back in 50 minutes.
      const until = new Date(Date.now() + 50 * 60000).toISOString()
      window.__vvmApi = {
        async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: until, balance: 10, wild: true, trainers: true, heal_price: 0.5, find_chance: 0,
          packs: [{ set_code: 'base2', set_name: 'Jungle', quantity: 3, image_url: '/packs/x.webp' }], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 10 }, async claim() { calls.push(['claim']); return { ok: false, reason: 'cooldown', holder_name: null, expires_at: until } },
        async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardMilestone() { return { ok: false } }, async awardTokens() { return { ok: false, reason: 'daily_cap', awarded: 0, balance: 10 } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 12, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 10, badges: [0], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    // Every line the machine's screen shows from here, and whether any pack tile is up when it does.
    await frame.evaluate(() => {
      window.__lines = []; const line = document.getElementById('homeLine')
      new MutationObserver(() => window.__lines.push([line.textContent, !!document.querySelector('#supplies [data-buy]')])).observe(line, { childList: true, characterData: true, subtree: true })
      document.getElementById('nextTap').value = 'wild'; document.getElementById('home').click()
    })
    await frame.waitForFunction(() => getComputedStyle(document.getElementById('battleL')).display !== 'none', null, { timeout: 15000 })
    const r = await frame.evaluate(() => window.__lines)
    assert.ok(r.some(([t]) => t === 'COOLING DOWN'), `the screen behind the battle says COOLING DOWN (${JSON.stringify(r)})`)
    assert.ok(!r.some(([t]) => t === 'PACKS ARE IN!'), 'never the stocked shelf')
    assert.ok(!r.some(([, tiles]) => tiles), 'no pack tiles to add to a cart')
    assert.deepEqual(await page.evaluate(() => window.__calls), [], 'a battle\'s tap still doesn\'t claim the machine')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: a won rematch or double battle pays for its ticket even after the day\'s battle tokens are used up', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const calls = window.__calls = []
      let owed = 1, doubles = 1, balance = 10
      window.__vvmApi = {
        async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: true, trainers: true, heal_price: 0.5, find_chance: 0.8,
          packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return balance }, async claim() { return { ok: false } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        // The day's battle tokens are used up...
        async awardTokens(amount, source) { calls.push(['awardTokens', amount, source]); return { ok: false, reason: 'daily_cap', awarded: 0, balance } },
        // ...but a bought ticket's win is paid outside the cap, once a ticket.
        async awardRematch() { calls.push(['awardRematch']); if (!owed) return { ok: false, reason: 'no_ticket', awarded: 0, balance }; owed--; balance += 2; return { ok: true, reason: 'ok', awarded: 2, balance } },
        async awardDouble() { calls.push(['awardDouble']); if (!doubles) return { ok: false, reason: 'no_ticket', awarded: 0, balance }; doubles--; balance += 6; return { ok: true, reason: 'ok', awarded: 6, balance } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 12, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 10, badges: [0], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    const pay = async (fn = 'payRematch') => {
      await frame.evaluate((fn) => { window.__paid = false; window.__said = []; const msg = document.getElementById('msg')
        const o = new MutationObserver(() => window.__said.push(msg.textContent)); o.observe(msg, { childList: true, subtree: true, characterData: true })
        window.__vvm[fn]().then(() => { o.disconnect(); window.__paid = true }) }, fn)
      for (let i = 0; i < 40 && !(await frame.evaluate(() => window.__paid)); i++) { await frame.evaluate(() => document.getElementById('msg')?.click()); await page.waitForTimeout(250) }
      return frame.evaluate(() => ({ said: window.__said.join(' | '), wallet: window.__vvm.wallet }))
    }
    const first = await pay()
    assert.match(first.said, /You got 2\.00 tokens/, `the ticket's win is paid though the cap is reached (${first.said})`)
    assert.equal(first.wallet, 12)
    const second = await pay()
    assert.match(second.said, /all the battle tokens for today/, `with no ticket owed, it's the usual capped battle tokens (${second.said})`)
    assert.equal(second.wallet, 12)
    // A double battle's ticket the same way, for 6.
    const third = await pay('payDouble')
    assert.match(third.said, /You got 6\.00 tokens/, `a double battle's ticket is paid past the cap (${third.said})`)
    assert.equal(third.wallet, 18)
    const fourth = await pay('payDouble')
    assert.match(fourth.said, /all the battle tokens for today/, `with none owed, the capped battle tokens (${fourth.said})`)
    assert.deepEqual((await page.evaluate(() => window.__calls)).map((c) => c[0]), ['awardRematch', 'awardRematch', 'awardTokens', 'awardDouble', 'awardDouble', 'awardTokens'])
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Bag: a Hyper Potion heals 90%, a Max Revive brings a fainted Pokémon back at full HP', async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const r = await page.evaluate(() => {
      const v = window.__vvm, mk = (n) => { const m = individual(speciesByName(n), 40, Math.random); learnAtLevel(m); return m }
      const hurt = mk('MACHOP'), down = mk('PIDGEY'), fine = mk('ODDISH')
      hurt.hp = 1; down.hp = 0; v.party.splice(0, 9, hurt, down, fine)
      Object.assign(v.bag, { hyper: 1, maxrevive: 1 })
      const said = [v.useItem('hyper', hurt), v.useItem('maxrevive', fine), v.useItem('maxrevive', down)]
      return { said, hurt: [hurt.hp, hurt.stats.hp], down: [down.hp, down.stats.hp], left: [v.bag.hyper, v.bag.maxrevive] }
    })
    assert.equal(r.hurt[0], Math.min(r.hurt[1], 1 + Math.ceil(r.hurt[1] * 0.9)), `Hyper Potion: +90% (${r.hurt})`)
    assert.match(r.said[1], /hasn't fainted/, 'a Max Revive is only for a fainted Pokémon')
    assert.deepEqual([r.down[0], r.said[2].includes('revived')], [r.down[1], true], `Max Revive: back at full HP (${r.down})`)
    assert.deepEqual(r.left, [0, 0], 'one of each used')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('an Ultra Ball catches at ×2: better than a Great Ball (×1.5) and a Poké Ball, and sits in the Bag\'s balls pocket', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const mon = { max: 100, hp: 60, capture: 45, status: null }
      const p = (k) => shakeOdds(mon, k, 1) ** 4
      return { ball: p('ball'), great: p('great'), ultra: p('ultra'), item: ITEMS.ultra?.name, art: ART['item:ultra'], isBall: isBall('ultra'), battle: BATTLE_ITEMS.includes('ultra') }
    })
    assert.ok(r.ultra > r.great && r.great > r.ball, `Ultra > Great > Poké (${r.ball.toFixed(3)}, ${r.great.toFixed(3)}, ${r.ultra.toFixed(3)})`)
    assert.equal(r.item, 'ULTRA BALL'); assert.equal(r.art, '/rpg/a/items/ultra.png'); assert.ok(r.isBall && r.battle, 'a ball, usable in battle')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: while someone else shops, your taps stay on the machine and battles still jump out; the admin sets how often spare items turn up', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const calls = window.__calls = []
      window.__vvmApi = {
        async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: true, holder_id: 'u2', holder_name: 'SAM', holder_expires: null, me: 'u1', cooldown_until: null, balance: 10, wild: true, trainers: true, heal_price: 0.5, find_chance: 0.8,
          packs: [{ set_code: 'base2', set_name: 'Jungle', image: '/rpg/a/jungle-scyther.webp', quantity: 3, description: null }], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 10 }, async claim() { calls.push('claim'); return { ok: false, reason: 'busy', holder_name: 'SAM' } },
        async heartbeat() {}, async release() {}, async checkout() { return { ok: false, reason: 'not_holder' } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false, reason: 'daily_cap', awarded: 0, balance: 10 } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 12, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 10, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    assert.equal(await frame.evaluate(() => window.__vvm.findChance), 0.8, "the admin's find chance, from the machine")
    await page.waitForTimeout(1200)
    const tap = async (kind) => { await frame.evaluate((k) => { document.getElementById('nextTap').value = k; document.getElementById('home').click() }, kind); await page.waitForTimeout(1600) }
    const screen = () => frame.evaluate(() => ({ cls: document.getElementById('home').className, tts: document.getElementById('tts').textContent, pop: document.querySelector('#home .find')?.textContent ?? '', battle: getComputedStyle(document.getElementById('battleL')).display !== 'none' }))
    assert.match((await screen()).tts, /SAM IS USING IT.*keep tapping/)
    for (let n = 1; n <= 2; n++) {
      await tap('none')   // an empty tap
      const s = await screen()
      assert.match(s.cls, /\bidle\b/, `empty tap ${n}: still on the idle screen, not a "tap to go back" one (${s.cls})`)
      assert.match(s.pop, /Nothing jumped out\. SAM is still shopping/)
    }
    await tap('wild')   // the next tap rolls straight away: a wild one jumps out
    await frame.waitForFunction(() => getComputedStyle(document.getElementById('battleL')).display !== 'none', null, { timeout: 10000 })
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: what you buy drops into the tray at angles; a jammed pack hangs at its mouth, a stuck one freed for you bounces in; a tap collects them', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      let n = 0
      window.__vvmApi = {
        async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 20, wild: false, trainers: false, heal_price: 0.5, find_chance: 0.35,
          packs: [{ set_code: 'base2', set_name: 'Jungle', image: '/rpg/a/jungle-scyther.webp', quantity: 9, description: null }], tickets: [],
          supplies: [{ key: 'great_ball', kind: 'item', name: 'Great Ball', description: 'Catch rate ×1.5', price: 0.4, contents: null }], boxes: [] } },
        async balance() { return 20 }, async claim() { return { ok: true, reason: 'ok' } }, async heartbeat() {}, async release() {}, async takeItems() { return [] },
        // The first checkout jams a pack on you; on the second, someone else's stuck pack falls out with yours.
        async checkout() { n++; return { ok: true, reason: 'ok', packs_bought: 3, balance: 15, restocked: false, packs_stuck: n === 1 ? 1 : 0, packs_freed: n === 2 ? 1 : 0 } },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 12, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 20, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(1200)
    const tray = () => frame.evaluate(() => ({ drops: [...document.querySelectorAll('#trayIn .tdrop')].map((e) => ({ how: e.className.replace('tdrop ', ''), art: e.querySelector('img') ? 'pack' : e.querySelector('.supic')?.className, tilt: e.style.getPropertyValue('--tilt'), w: e.firstElementChild.getBoundingClientRect().width })),
      stuck: document.getElementById('trayStuck').classList.contains('on') && !!document.querySelector('#trayStuck img') }))
    const buy = async () => {
      await frame.waitForFunction(() => /\bidle\b/.test(document.getElementById('home').className), null, { timeout: 10000 })   // back from the last one
      for (let t = 0; t < 4 && !(await frame.$('[data-buy="set:base2"]')); t++) { await frame.evaluate(() => document.getElementById('home').click()); await page.waitForTimeout(1500) }
      await page.waitForTimeout(1200)   // the screen finishes fading in
      await frame.evaluate(() => { const add = (k, n = 1) => { document.querySelector(`[data-buy="${k}"]`).click(); for (let i = 1; i < n; i++) document.querySelector('#shelfPop [data-pop="plus"]:not([disabled])')?.click(); document.querySelector('#shelfPop [data-pop="add"]')?.click() }; add('set:base2', 3); add('sup:great_ball'); document.getElementById('cbGo').click() })
      await frame.waitForSelector('[data-co="pay"]:not([disabled])'); await frame.evaluate(() => document.querySelector('[data-co="pay"]').click())
      await frame.waitForFunction(() => document.getElementById('checkout').classList.contains('disp'), null, { timeout: 10000 })
      await frame.waitForFunction(() => !document.getElementById('checkout').classList.contains('open'), null, { timeout: 20000 })
      return tray()
    }
    const jam = await buy()
    assert.deepEqual(jam.drops.map((d) => d.art), ['pack', 'pack', 'supic great'], 'two packs and the Great Ball dropped; the third pack jammed')
    assert.ok(jam.stuck, 'the jammed pack hangs at the tray\'s mouth')
    assert.equal(new Set(jam.drops.map((d) => d.tilt)).size, 3, 'each lying at its own angle'); assert.ok(jam.drops.every((d) => d.w > 10), 'and every one is visible')
    const freed = await buy()
    assert.equal(freed.stuck, false, 'a new checkout empties the tray, the jam with it')
    assert.deepEqual(freed.drops.map((d) => d.how), ['fall', 'fall', 'fall', 'fall', 'bounce'], 'all four bought, then someone\'s stuck pack bounces in')
    await frame.evaluate(() => document.getElementById('tray').click()); await page.waitForTimeout(600)
    assert.equal((await tray()).drops.length, 0, 'a tap on the tray collects what\'s in it')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: Bag items sell back to the VVM, for what the server says, within the daily limit, after the save is up to date', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const calls = window.__calls = []
      let balance = 4, saved = null
      window.__vvmApi = {
        async machine() { return { status: 'idle', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: true, trainers: true, heal_price: 0.5, find_chance: 0,
          packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return balance }, async claim() { return { ok: true } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { calls.push(['putSave', d.bag.ultra]); saved = d; return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        // The server: whatever the saved Bag holds, at half price, with 1.00 tk of today's sell-back limit left.
        async sellable() { calls.push(['sellable']); const b = saved?.bag ?? {}
          return { items: [{ key: 'ultra', qty: b.ultra ?? 0, price: 0.35 }, { key: 'potion', qty: b.potion ?? 0, price: 0.12 }, { key: 'rarecandy', qty: b.rarecandy ?? 0, price: 0.75 }], leftToday: 1 } },
        async sellItems(items) { calls.push(['sell', items]); const amount = items.reduce((a, i) => a + i.qty * 0.35, 0); balance += amount; return { ok: true, reason: 'ok', key: null, amount, balance, leftToday: 1 - amount } },
      }
      const m = individual(speciesByName('CHARMANDER'), 8, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ultra: 3, potion: 2, rarecandy: 1 }, wallet: 4, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(1200)
    await frame.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
    await frame.waitForSelector('#sheetBody [data-sellpage]', { timeout: 5000 })
    await frame.evaluate(() => document.querySelector('#sheetBody [data-sellpage]').click())
    await frame.waitForSelector('#sheetBody [data-sell="ultra"]', { timeout: 5000 })
    const rows = await frame.evaluate(() => Object.fromEntries([...document.querySelectorAll('#sheetBody .sellrow')].map((r) => [r.querySelector('b').textContent,
      { sub: r.querySelector('.sub').textContent, one: !r.querySelector('[data-sell]').disabled, all: r.querySelector('[data-sellall]')?.textContent ?? null }])))
    assert.deepEqual(rows['ULTRA BALL'], { sub: '0.35 tk each', one: true, all: 'SELL 2' }, "as many as today's limit pays for")
    assert.deepEqual(rows['RARE CANDY'], { sub: '0.75 tk each', one: true, all: null }, 'a battle drop sells too')
    assert.match(await frame.evaluate(() => document.querySelector('#sheetBody .note').textContent), /up to 1\.00 tk more today/)
    await frame.evaluate(() => document.querySelector('#sheetBody [data-sellall="ultra"]').click())
    await frame.waitForFunction(() => /Sold 2 × ULTRA BALL for 0\.70 tk/.test(document.querySelector('#sheetBody .toast')?.textContent ?? ''), null, { timeout: 5000 })
    const after = await frame.evaluate(() => ({ ultra: window.__vvm.bag.ultra, wallet: document.getElementById('wallet').textContent, sellOne: !document.querySelector('#sheetBody [data-sell="ultra"]').disabled }))
    assert.deepEqual(after, { ultra: 1, wallet: '4.70 tk', sellOne: false }, 'gone from the Bag, paid, and the last one is over the limit')
    const limit = await frame.evaluate(() => ({ ultra: document.querySelector('#sheetBody [data-sell="ultra"]').closest('.sellrow').querySelector('.sub').textContent,
      potion: !document.querySelector('#sheetBody [data-sell="potion"]').disabled, candy: !document.querySelector('#sheetBody [data-sell="rarecandy"]').disabled }))
    assert.match(limit.ultra, /today's limit is reached/); assert.deepEqual([limit.potion, limit.candy], [true, false], '0.30 tk left: a Potion, not a Rare Candy')
    const calls = await page.evaluate(() => window.__calls)
    const sold = calls.findIndex((c) => c[0] === 'sell')
    assert.deepEqual(calls[sold][1], [{ key: 'ultra', qty: 2 }])
    assert.ok(calls.slice(0, sold).some((c) => c[0] === 'putSave' && c[1] === 3), 'the save went up before the sale')
    await page.waitForTimeout(600)
    assert.ok((await page.evaluate(() => window.__calls)).slice(sold).some((c) => c[0] === 'putSave' && c[1] === 1), 'and again after, without them')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: a roaming legendary met in a wild battle is reported for the home feed', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const calls = window.__calls = []
      window.__vvmApi = {
        async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: 'u2', holder_name: 'SAM', holder_expires: null, me: 'u1', cooldown_until: null, balance: 10, wild: true, trainers: false, heal_price: 0.5, find_chance: 0,
          packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 10 }, async claim() { return { ok: false, reason: 'busy', holder_name: 'SAM' } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false, reason: 'daily_cap', awarded: 0, balance: 10 } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        async logEvent(...a) { calls.push(a); return true },
      }
      const m = individual(speciesByName('CHARMANDER'), 8, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 10, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(1200)
    await frame.evaluate(() => { document.getElementById('nextTap').value = 'legend'; document.getElementById('home').click() })
    await frame.waitForFunction(() => getComputedStyle(document.getElementById('battleL')).display !== 'none', null, { timeout: 10000 })
    // Run (or go down trying: a Lv 8 against a legendary), whatever ends it first.
    for (let i = 0; i < 240; i++) {
      const left = await frame.evaluate(() => {
        if (getComputedStyle(document.getElementById('battleL')).display === 'none') return true
        const run = document.querySelector('#pMain [data-act="run"]')
        if (run && run.offsetParent && run.closest('.panel').style.display !== 'none') run.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
        else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }))
        return false
      })
      if (left) break
      await page.waitForTimeout(250)
    }
    await page.waitForTimeout(500)
    // Back at the machine, the battle's images are let go (their decoded frames can be dropped).
    assert.deepEqual(await frame.evaluate(() => [...document.querySelectorAll('#enemy img, #player img, #trainer img, #vsImg')].map((i) => i.getAttribute('src'))), [null, null, null, null], 'the battle\'s sprites released')
    const calls = await page.evaluate(() => window.__calls)
    assert.equal(calls.length, 1, `one report for the feed (${JSON.stringify(calls)})`)
    const [kind, species, id, level] = calls[0]
    assert.ok(['legend_seen', 'legend_ko', 'legend_caught'].includes(kind), kind)
    assert.ok(['ARTICUNO', 'ZAPDOS', 'MOLTRES'].includes(species), species)
    assert.ok(id > 0 && level > 0)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the roaming legendaries are Articuno, Zapdos and Moltres, each with its art, cry and moves; a save from when the dogs roamed gives way to the birds', async () => {
  const g = await openGame()
  try {
    const { page } = g
    // A save from before: Raikou roaming, Zapdos worn down with three balls thrown, and a Suicune caught.
    await page.evaluate(() => {
      const mk = (n, lv) => { const m = individual(speciesByName(n), lv, Math.random); m.hp = m.stats.hp; return m }
      const raikou = { ...mk('RAIKOU', 40), roamer: true }, zapdos = { ...mk('ZAPDOS', 40), roamer: true, balls: 3, hp: 10 }
      localStorage.setItem('vvm-save', JSON.stringify({ v: 1, at: Date.now(), party: [mk('CHARMANDER', 12)], box: [mk('SUICUNE', 40)], bag: {}, wallet: 10, badges: [], champion: false,
        eliteStep: 0, gifted: true, roam: { RAIKOU: raikou, ZAPDOS: zapdos }, weekShift: 0, reports: {} }))
    })
    await page.click('#mPlay'); await page.waitForTimeout(1500)
    const r = await page.evaluate(() => {
      const v = window.__vvm
      return { legends: LEGENDS, roam: Object.keys(v.ROAM).sort(), zapdos: [v.ROAM.ZAPDOS.hp, v.ROAM.ZAPDOS.balls, v.ROAM.ZAPDOS.roamer], fresh: v.ROAM.ARTICUNO.hp === v.ROAM.ARTICUNO.stats.hp,
        levels: LEGENDS.map((n) => v.ROAM[n].level), box: v.box.map((m) => m.name),
        kit: LEGENDS.filter((n) => { const sp = speciesByName(n); return !(sp && ART[sp.id] && ART[sp.id + 'b'] && ART['cry:' + sp.id] && LEGEND_MOVES[n]?.length === 3 && sp.capture === 3) }) }
    })
    assert.deepEqual(r.legends, ['ARTICUNO', 'ZAPDOS', 'MOLTRES'])
    assert.deepEqual(r.roam, ['ARTICUNO', 'MOLTRES', 'REGICE', 'REGIROCK', 'REGISTEEL', 'ZAPDOS'], 'the birds (and Hoenn & Sinnoh\'s Regis) roam; the saved Raikou no longer does')
    assert.deepEqual(r.zapdos, [10, 3, true], 'Zapdos as the save left it: its HP and the balls thrown at it')
    assert.ok(r.fresh); assert.deepEqual(r.levels, [40, 40, 40])
    assert.deepEqual(r.box, ['SUICUNE'], 'a dog already caught is still yours')
    assert.deepEqual(r.kit, [], 'each bird has its sprites, cry, three moves and a catch rate of 3')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh\'s roaming legendaries are Regirock, Regice and Registeel, at Lv 50, each with its art, cry and moves; they turn up there only, once Hoenn\'s 8 badges are held', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(1500)
    const r = await page.evaluate(() => {
      const v = window.__vvm, picks = (n) => [...new Set(Array.from({ length: n }, (_, i) => v.pickLegend(() => i / n).name))].sort()
      const out = { hsRoamers: HS_ROAMERS, levels: HS_ROAMERS.map((n) => v.ROAM[n]?.level), roamer: HS_ROAMERS.every((n) => v.ROAM[n]?.roamer),
        kit: HS_ROAMERS.filter((n) => { const sp = speciesByName(n); return !(sp && ART[sp.id] && ART[sp.id + 'b'] && ART['cry:' + sp.id] && LEGEND_MOVES[n]?.length === 3 && sp.capture === 3) }),
        kj: { open: v.roamOpen(), picks: picks(30) } }
      v.setRegion('hs'); out.hs0 = { open: v.roamOpen(), picks: picks(30) }
      for (let n = 16; n < 23; n++) v.hsBadges.push(n); out.hs7 = v.roamOpen()
      v.hsBadges.push(23); out.hs8 = v.roamOpen()
      v.hsBadges.length = 0; v.setRegion('kj')
      return out
    })
    assert.deepEqual(r.hsRoamers, ['REGIROCK', 'REGICE', 'REGISTEEL'])
    assert.deepEqual(r.levels, [50, 50, 50]); assert.ok(r.roamer)
    assert.deepEqual(r.kit, [], 'each Regi has its sprites, cry, three moves and a catch rate of 3')
    assert.deepEqual(r.kj, { open: true, picks: ['ARTICUNO', 'MOLTRES', 'ZAPDOS'] }, 'Kanto and Johto: the birds, never a Regi')
    assert.deepEqual(r.hs0.picks, ['REGICE', 'REGIROCK', 'REGISTEEL'], 'Hoenn and Sinnoh: the Regis, never a bird')
    assert.equal(r.hs0.open, false, 'not before any Hoenn badge'); assert.equal(r.hs7, false, 'nor with 7')
    assert.equal(r.hs8, true, 'with all 8 of Hoenn\'s badges, they roam')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("Admin → NPCs: the admin page's list is the game's, and an admin's edits replace the lines that fit", async () => {
  const g = await openGame()
  try {
    const { page } = g
    const list = await page.evaluate(() => window.__npcs())
    const { readFile } = await import('node:fs/promises')
    assert.deepEqual(JSON.parse(await readFile(new URL('../../public/rpg/npcs.json', import.meta.url), 'utf8')), list,
      'public/rpg/npcs.json (the admin page\'s list) matches the game: regenerate it from window.__npcs()')
    assert.equal(new Set(list.map((n) => n.key)).size, list.length, 'a key each')
    assert.ok(list.every((n) => n.name && n.lines.length && n.lines.every((l) => l.label && Array.isArray(l.value) && l.value.length)), 'a name and lines each')
    for (const k of ['crew:HERB', 'crew:UNC', 'drawn', 'rival', 'rival_hs', 'gym_0', 'gym_31', 'elite_lance', 'kanto_red', 'hoenn_silver', 'sinnoh_ethan', 'pair:brock_misty'])
      assert.ok(list.some((n) => n.key === k), `${k} is on the list`)
    const r = await page.evaluate(() => {
      const n = window.__applyNpcEdits([
        { key: 'gym_0', title: 'SKY HIGH', lines: { intro: ['Edited hello.', 'Edited second line.'], gloat: ['x'.repeat(200), 'too long'] } },
        { key: 'crew:HERB', title: null, lines: { outro: [['Only one now.', 'Yep.']], intro: ['wrong shape', 'one exchange'] } },
        { key: 'rival', lines: { kj1_intro: ['Rival edit.', 'Second.'], again2: ['Again edit.', 'Yes.'] } },
        { key: 'pair:brock_misty', lines: { outro: ['Rock edit.', 'Water edit.'] } },
        { key: 'nobody', lines: { intro: ['a', 'b'] } },
      ])
      const after = { n, falkner: [GYMS[0].title, GYMS[0].intro, GYMS[0].gloat[0].length < 110], herb: [HERB.outro, HERB.intro.length >= 8],
        rival: [rivalTrainer(0).intro, RIVAL_AGAIN[2]], pair: PAIR_TALK.brock_misty.outro }
      window.__applyNpcEdits([])
      return { after, back: [GYMS[0].title, GYMS[0].intro, HERB.outro.length, PAIR_TALK.brock_misty.outro[0]] }
    })
    assert.equal(r.after.n, 5, 'five sets of lines fit')
    assert.deepEqual(r.after.falkner, ['SKY HIGH', ['Edited hello.', 'Edited second line.'], true], 'a title and lines that fit; a line too long is left out')
    assert.deepEqual(r.after.herb, [[['Only one now.', 'Yep.']], true], 'a list of exchanges can be shorter; a different shape is left out')
    assert.deepEqual(r.after.rival, [['Rival edit.', 'Second.'], ['Again edit.', 'Yes.']], "Alex's battles and rematches")
    assert.deepEqual(r.after.pair, ['Rock edit.', 'Water edit.'], 'a double battle pair')
    assert.deepEqual(r.back, [list.find((n) => n.key === 'gym_0').title, list.find((n) => n.key === 'gym_0').lines[0].value, 8, list.find((n) => n.key === 'pair:brock_misty').lines[1].value[0]],
      'with the edits gone, the game\'s own words come back')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('after a feint: plenty of words for fooling you and for being read, each trainer\'s own on Admin → NPCs, no line said twice', async () => {
  const g = await openGame()
  try {
    const { page } = g
    const r = await page.evaluate(() => {
      const shorts = new Set([...GYMS, ...HS_GYM_LIST, ...ELITE, ...KANTO_ELITE, ...HOENN_ELITE, ...SINNOH_ELITE, HERB, PAUL, UNC].map((T) => T.short).concat('ALEX'))
      const all = Object.values(FEINT_QUIPS).flatMap((F) => [...F.hit, ...F.read]).concat(TELL_QUIP.feint, TELL_QUIP.feintRead).flat().filter((l) => !/^…/.test(l))
      const onPage = window.__npcs().flatMap((n) => n.lines.filter((l) => /^feint/.test(l.id)).map(() => n.key))
      return { pools: [TELL_QUIP.feint.length, TELL_QUIP.feintRead.length], unknown: Object.keys(FEINT_QUIPS).filter((k) => !shorts.has(k)),
        thin: Object.entries(FEINT_QUIPS).filter(([, F]) => F.hit.length < 2 || F.read.length < 2).map(([k]) => k),
        dup: all.filter((l, i) => all.indexOf(l) !== i), long: all.filter((l) => l.length >= NPC_LINE_MAX), onPage: onPage.length, uniqueOnPage: new Set(onPage).size,
        everyOn: window.__npcs().some((n) => n.key === 'feints') }
    })
    assert.ok(r.pools[0] >= 10 && r.pools[1] >= 10, `at least 10 lines each for anyone (${r.pools})`)
    assert.deepEqual(r.unknown, [], 'every trainer with feint words is a real one')
    assert.deepEqual(r.thin, [], 'two lines at least each way')
    assert.deepEqual(r.dup, [], 'no line shared'); assert.deepEqual(r.long, [], 'every line fits')
    assert.equal(r.onPage, Object.keys(await page.evaluate(() => FEINT_QUIPS)).length * 2, 'on Admin → NPCs once each (Bruno and Lance in two Leagues, Alex in two lists)')
    assert.ok(r.everyOn, "and the lines for anyone too")
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: Pokémon an admin gifts arrive rolled like wild ones, once each, and are then marked collected', async () => {
  const g = await openGame()
  try {
    const { page } = g
    const list = await page.evaluate(() => window.__giftable())
    const { readFile } = await import('node:fs/promises')
    assert.deepEqual(JSON.parse(await readFile(new URL('../../public/rpg/species.json', import.meta.url), 'utf8')), list,
      'public/rpg/species.json (the admin page\'s list) matches the game: regenerate it from window.__giftable()')
    await page.evaluate(() => {
      const calls = window.__calls = []
      window.__vvmApi = {
        async machine() { return { status: 'out_of_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 10, wild: true, trainers: true, heal_price: 0.5, find_chance: 0.35, packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 10 }, async claim() { return { ok: false, reason: 'not_stocked' } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { calls.push(['putSave', d.giftIds]); return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        // The same two gifts every time, as if the acknowledgement never got through.
        async pendingGifts() { calls.push(['pending']); return [{ id: 41, species: 'PIKACHU', level: 12, note: 'Discord art contest' }, { id: 42, species: 'EEVEE', level: null, note: null }] },
        async ackGifts(ids) { calls.push(['ack', ids]) },
      }
      const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 10, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.party.length === 3, null, { timeout: 15000 })
    const r = await frame.evaluate(() => ({ party: window.__vvm.party.map((m) => [m.name, m.level, Object.values(m.ivs).every((v) => v >= 0 && v <= 31), m.hp === m.stats.hp]),
      pop: document.querySelector('#home .find')?.textContent ?? '', feed: document.getElementById('feed')?.textContent ?? '' }))
    assert.deepEqual(r.party.map((x) => x[0]), ['CHARMANDER', 'PIKACHU', 'EEVEE'], 'both gifts joined the party')
    assert.equal(r.party[1][1], 12, 'at the level the admin set'); assert.ok(r.party[2][1] >= 2, 'and the other at a wild one\'s level')
    assert.ok(r.party.every((x) => x[2] && x[3]), 'with IVs rolled, at full HP')
    assert.match(r.pop, /A gift: PIKACHU \(Lv 12\), EEVEE/)
    // Offered again (the acknowledgement "failed"): never added twice.
    await frame.evaluate(() => window.__vvm.collectItems())
    assert.equal(await frame.evaluate(() => window.__vvm.party.length), 3, 'a gift already in the save is skipped')
    const calls = await page.evaluate(() => window.__calls)
    assert.ok(calls.filter((c) => c[0] === 'ack').every((c) => JSON.stringify(c[1]) === '[41,42]'), 'acknowledged, every time it was offered')
    assert.ok(calls.some((c) => c[0] === 'putSave' && JSON.stringify(c[1]) === '[41,42]'), 'the ids are in the account save')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: a game that dies mid-battle reports where it was on the next start; leaving normally, or a second copy opening while it runs, reports nothing', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      const calls = window.__calls = []
      window.__vvmApi = {
        async machine() { return { status: 'out_of_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 10, wild: true, trainers: true, heal_price: 0.5, find_chance: 0, packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 10 }, async claim() { return { ok: false, reason: 'not_stocked' } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        async reportCrash(note, device) { calls.push(['crash', note, device]) },
      }
      const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 5 }, wallet: 10, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      localStorage.removeItem('vvm-crumbs:u1')
      window.__open = () => { const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'; RUN++; document.body.replaceChildren(f) }
      window.__open()
    })
    let frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(1200)
    await frame.evaluate(() => { document.getElementById('nextTap').value = 'wild'; document.getElementById('home').click() })
    await frame.waitForFunction(() => getComputedStyle(document.getElementById('battleL')).display !== 'none', null, { timeout: 10000 })
    await page.waitForTimeout(3500)
    const note = await page.evaluate(() => JSON.parse(localStorage.getItem('vvm-crumbs:u1')))
    assert.equal(note.open, true, 'a battle on screen: the note is open')
    assert.equal(note.kind, 'wild'); assert.match(note.who, /^wild [A-Z]/); assert.match(note.party, /CHARMANDER 15/)
    assert.ok(note.lines.length > 0 && note.music, `the lines shown and the music: ${JSON.stringify(note.lines)} ${note.music}`)
    assert.ok(note.session?.battles >= 1, 'the session so far: battles'); assert.ok(note.session.mins >= 0 && note.session.nodes > 100 && note.session.imgs > 0, JSON.stringify(note.session))
    // The battle's start, step by step, with the last step reached.
    assert.ok(note.trail?.some((l) => /battle screen/.test(l)) && note.trail.some((l) => /battle set up/.test(l)), `the start's steps: ${JSON.stringify(note.trail)}`)
    assert.ok(note.trail.some((l) => /image /.test(l)) && note.phase, `images as they arrive, and the last step: ${JSON.stringify(note.trail)}`)
    // A second copy of the game opening while this one is mid-battle (another tab, the app open twice) finds the open
    // note, but the first copy answers that it's still running: no crash report.
    await page.evaluate(() => { const f = document.createElement('iframe'); f.id = 'game2'; f.src = '/rpg/index.html?app=1&u=u1'; document.body.appendChild(f) })
    const frame2 = await (await page.waitForSelector('#game2')).contentFrame()
    await frame2.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(8500)
    assert.equal((await page.evaluate(() => window.__calls)).filter((c) => c[0] === 'crash').length, 0, 'a copy still running is no crash')
    // Leaving the page normally (pagehide) closes it: nothing to report.
    await page.evaluate(() => document.body.replaceChildren()); await page.waitForTimeout(300)
    assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('vvm-crumbs:u1'))))?.open, false, 'leaving normally closes the note')
    // A session that died mid-battle leaves its note open (no pagehide): the next start reports it, once.
    await page.evaluate((n) => { localStorage.setItem('vvm-crumbs:u1', JSON.stringify({ ...n, at: Date.now() - 20000 })); window.__open() }, note)
    frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    // It first checks nothing still running wrote the note (up to 7 s), then reports.
    await page.waitForFunction(() => window.__calls.some((c) => c[0] === 'crash'), null, { timeout: 12000 })
    await page.waitForTimeout(500)
    const calls = (await page.evaluate(() => window.__calls)).filter((c) => c[0] === 'crash')
    assert.equal(calls.length, 1, 'reported once')
    assert.equal(calls[0][1].who, note.who); assert.deepEqual(calls[0][1].lines, note.lines)
    assert.match(calls[0][2].ua, /Chrome|HeadlessChrome/); assert.ok(calls[0][2].screen)
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('vvm-crumbs:u1')))
    assert.ok(!after?.open && after?.started !== note.started, 'and the old note is gone, so it is never sent twice')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: one Gym Summon at a time: not for sale while one is in the Bag', async () => {
  const g = await openGame()
  try {
    const { page } = g
    const open = async (bag, owned) => {
      await page.evaluate(([bag, owned]) => {
        let balance = 10
        window.__vvmApi = {
          async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: false, trainers: true, heal_price: 0.5, find_chance: 0,
            packs: [], tickets: [], supplies: [{ key: 'gym_summon', kind: 'item', name: 'Gym Summon', description: 'Summons your next Gym Leader', price: 3, contents: null }], boxes: [] } },
          async balance() { return balance }, async claim() { return { ok: true, reason: 'ok' } }, async heartbeat() {}, async release() {},
          async checkout(p, t, sup) { balance -= 3; for (const x of sup) owned[x.key] = (owned[x.key] ?? 0) + x.qty; return { ok: true, reason: 'ok', packs_bought: 0, supplies_bought: 1, balance } },
          async takeItems(keys) { const out = keys.filter((k) => owned[k]).map((k) => ({ key: k, qty: owned[k] })); for (const k of keys) delete owned[k]; return out },
          async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
          async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
          async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        }
        const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
        localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag, wallet: 10, badges: [0, 1], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
        const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
        RUN++; document.body.replaceChildren(f)
      }, [bag, owned])
      const frame = await (await page.waitForSelector('#game')).contentFrame()
      await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
      await page.waitForTimeout(1200)
      // Empty taps: with trainer battles live, Alex (due after the first badge) would otherwise jump out.
      for (let t = 0; t < 4 && !(await frame.$('[data-buy="sup:gym_summon"]')); t++) { await frame.evaluate(() => { document.getElementById('nextTap').value = 'none'; document.getElementById('home').click() }); await page.waitForTimeout(1500) }
      await page.waitForTimeout(1200)
      return frame
    }
    let frame = await open({ ball: 1, 'summon:2': 1 }, {})
    const held = await frame.$eval('[data-buy="sup:gym_summon"]', (b) => ({ off: b.disabled, meta: b.querySelector('.meta').textContent }))
    assert.equal(held.off, true, 'a summon in the Bag: the Gym Summon is greyed out'); assert.match(held.meta, /you have one/)
    // Spares for a gym already beaten (bought before one at a time): they become the next gym's.
    frame = await open({ ball: 1, 'summon:0': 2 }, {})
    const carried = await frame.evaluate(() => ({ old: window.__vvm.bag['summon:0'] ?? 0, next: window.__vvm.bag['summon:2'] ?? 0, feed: document.body.textContent }))
    assert.deepEqual([carried.old, carried.next], [0, 2], 'two spare Zephyr summons are now two for gym 3'); assert.match(carried.feed, /2 spare summons/)
    frame = await open({ ball: 1 }, {})
    assert.equal(await frame.$eval('[data-buy="sup:gym_summon"]', (b) => b.disabled), false, 'none in the Bag: on sale')
    for (let t = 0; t < 10 && !/CART 1/.test(await frame.$eval('#cbSum', (e) => e.textContent)); t++) {   // once the machine's screen has settled
      await frame.evaluate(() => { const add = (k, n = 1) => { document.querySelector(`[data-buy="${k}"]`).click(); for (let i = 1; i < n; i++) document.querySelector('#shelfPop [data-pop="plus"]:not([disabled])')?.click(); document.querySelector('#shelfPop [data-pop="add"]')?.click() }; add('sup:gym_summon') }); await page.waitForTimeout(500)
    }
    await frame.evaluate(() => document.getElementById('cbGo').click())
    await frame.waitForSelector('[data-co="pay"]:not([disabled])'); await frame.evaluate(() => document.querySelector('[data-co="pay"]').click())
    await frame.waitForFunction(() => Object.entries(window.__vvm.bag).some(([k, v]) => /^summon:/.test(k) && v > 0), null, { timeout: 15000 })
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: a finished game claims the Champion\'s Emblem once, with the Hall of Fame team', async () => {
  const g = await openGame()
  try {
    const { page } = g
    const open = async (bag, owned) => {
      await page.evaluate(([bag, owned]) => {
        let balance = 10
        window.__vvmApi = {
          async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: false, trainers: true, heal_price: 0.5, find_chance: 0,
            packs: [], tickets: [], supplies: [{ key: 'gym_summon', kind: 'item', name: 'Gym Summon', description: 'Summons your next Gym Leader', price: 3, contents: null }], boxes: [] } },
          async balance() { return balance }, async claim() { return { ok: true, reason: 'ok' } }, async heartbeat() {}, async release() {},
          async checkout(p, t, sup) { balance -= 3; for (const x of sup) owned[x.key] = (owned[x.key] ?? 0) + x.qty; return { ok: true, reason: 'ok', packs_bought: 0, supplies_bought: 1, balance } },
          async takeItems(keys) { const out = keys.filter((k) => owned[k]).map((k) => ({ key: k, qty: owned[k] })); for (const k of keys) delete owned[k]; return out },
          async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
          async loadSave() { return null }, async claimEmblem(team) { (window.__claims ??= []).push(team); return true }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
          async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        }
        const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
        localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag, wallet: 10, badges: [0, 1], champion: true, eliteStep: 0, redBeaten: true, gifted: true, roam: {}, weekShift: 0, reports: {}, emblemSent: bag.sent ?? false, fame: { at: Date.now(), team: [{ id: 6, name: 'CHARIZARD', level: 70, shiny: false }, { id: 25, name: 'PIKACHU', level: 68, shiny: true }] } }))
        const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
        RUN++; document.body.replaceChildren(f)
      }, [bag, owned])
      const frame = await (await page.waitForSelector('#game')).contentFrame()
      await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
      await page.waitForTimeout(1200)
      // Empty taps: with trainer battles live, Alex (due after the first badge) would otherwise jump out.
      for (let t = 0; t < 4 && !(await frame.$('[data-buy="sup:gym_summon"]')); t++) { await frame.evaluate(() => { document.getElementById('nextTap').value = 'none'; document.getElementById('home').click() }); await page.waitForTimeout(1500) }
      await page.waitForTimeout(1200)
      return frame
    }
    let frame = await open({ ball: 1 }, {})
    await frame.waitForFunction(() => window.parent.__claims?.length === 1, null, { timeout: 10000 })
    const r = await frame.evaluate(() => ({ claims: window.parent.__claims, saved: JSON.parse(localStorage.getItem('vvm-save:u1')).emblemSent, feed: document.body.textContent }))
    assert.deepEqual(r.claims[0].map((m) => `${m.name} ${m.level}${m.shiny ? ' shiny' : ''}`), ['CHARIZARD 70', 'PIKACHU 68 shiny'], 'claimed with the Hall of Fame team')
    assert.equal(r.saved, true, 'and the save remembers it'); assert.match(r.feed, /CHAMPION'S EMBLEM/)
    // A save that has claimed it doesn't claim again.
    await page.evaluate(() => { window.__claims = [] })
    frame = await open({ ball: 1, sent: true }, {})
    await page.waitForTimeout(1500)
    assert.deepEqual(await page.evaluate(() => window.__claims), [], 'claimed once')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a wide sprite keeps its body on its spot, letting its wings run off the screen; a normal one stays wholly on screen', async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForFunction(() => window.__vvm?.place, null, { timeout: 15000 })
    const r = await g.page.evaluate(async () => {
      const at = async (src, cx, by, scale, maxH, maxW) => {
        const el = document.createElement('div'); el.style.position = 'absolute'; el.innerHTML = '<img alt="">'; document.querySelector('.screen').appendChild(el)
        const p = await window.__vvm.place(el, src, cx, by, scale, maxH, maxW, true)
        const out = { centre: p.x, left: parseFloat(el.style.left), right: parseFloat(el.style.left) + parseFloat(el.style.width) }; el.remove(); return out
      }
      // The 2v2 foes' right-hand spot (x 266): Tropius, twice as wide as tall; then Pikachu pushed against the same edge.
      return { tropius: await at('/rpg/a/357.gif', 266, 108, 1.2, 84, 140), pika: await at('/rpg/a/25.gif', 310, 108, 1.2, 84, 140) }
    })
    assert.ok(Math.abs(r.tropius.centre - 266) < 1, `Tropius's body on its spot (${r.tropius.centre})`)
    assert.ok(r.tropius.right > 320, 'its wing runs off the right edge')
    assert.ok(r.tropius.right - 320 <= (r.tropius.right - r.tropius.left) * 0.25 + 0.5, 'but no more than a quarter of it')
    assert.ok(r.pika.left >= 2 && r.pika.right <= 318, `a normal sprite stays on screen (${r.pika.left}-${r.pika.right})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: tapping a shelf item shows its details (a Move Disc: its move) and how many to add; the disc bought is the one shown', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      let balance = 10; const owned = {}
      window.__vvmApi = {
        async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: false, trainers: true, heal_price: 0.5, find_chance: 0,
          packs: [{ set_code: 'base2', set_name: 'Jungle', image: '/rpg/a/jungle-scyther.webp', quantity: 3, description: 'Into the jungle.\n\nSixty-four cards of the wild.' }], tickets: [],
          supplies: [{ key: 'move_disc', kind: 'item', name: 'Move Disc', description: 'A move', price: 1.5, contents: null, max: 3, left_today: null },
            { key: 'potion', kind: 'item', name: 'Potion', description: 'Heals 30% HP', price: 0.25, contents: null, max: 9, left_today: null }], boxes: [] } },
        async balance() { return balance }, async claim() { return { ok: true, reason: 'ok' } }, async heartbeat() {}, async release() {},
        async checkout(p, t, sup) { balance -= 3; for (const x of sup) owned[x.key] = (owned[x.key] ?? 0) + x.qty; return { ok: true, reason: 'ok', packs_bought: 0, supplies_bought: 1, balance } },
        async takeItems(keys) { const out = keys.filter((k) => owned[k]).map((k) => ({ key: k, qty: owned[k] })); for (const k of keys) delete owned[k]; return out },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag: { ball: 1 }, wallet: 10, badges: [0, 1], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    const frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    await page.waitForTimeout(1200)
    for (let t = 0; t < 4 && !(await frame.$('[data-buy="sup:move_disc"]')); t++) { await frame.evaluate(() => { document.getElementById('nextTap').value = 'none'; document.getElementById('home').click() }); await page.waitForTimeout(1500) }
    await page.waitForTimeout(1200)
    const want = await frame.evaluate(() => { const n = discOfCycle(7); return { n, type: moveInfo(n).type, tile: document.querySelector('[data-buy="sup:move_disc"] b').textContent } })
    assert.equal(want.tile, want.n, "the disc's tile names this restock's move")
    // The disc: its move card (type and what it does), the price, how many.
    const pop = await frame.evaluate(() => {
      document.querySelector('[data-buy="sup:move_disc"]').click()
      const p = document.getElementById('shelfPop'), q = (s) => p.querySelector(s)
      const out = { open: p.classList.contains('open'), kind: q('.sptt i').textContent, title: q('.sptt b').textContent, price: q('.sptt span').textContent, card: q('.mvcard')?.textContent ?? '', qty: q('.spqty b').textContent, cart: document.getElementById('cbSum').textContent }
      for (let i = 0; i < 5; i++) q('[data-pop="plus"]:not([disabled])')?.click()
      out.most = [q('.spqty b').textContent, q('[data-pop="plus"]').disabled]
      for (let i = 0; i < 5; i++) q('[data-pop="minus"]:not([disabled])')?.click()
      out.least = [q('.spqty b').textContent, q('[data-pop="minus"]').disabled]
      q('[data-pop="plus"]').click(); out.button = q('[data-pop="add"]').textContent; q('[data-pop="add"]').click()
      out.after = { open: p.classList.contains('open'), cart: document.getElementById('cbSum').textContent, tile: document.querySelector('[data-buy="sup:move_disc"] .incart')?.textContent }
      return out
    })
    assert.equal(pop.open, true); assert.equal(pop.kind, 'MOVE DISC'); assert.equal(pop.title, want.n)
    assert.match(pop.card, new RegExp(want.type, 'i'), 'the move card shows its type'); assert.match(pop.card, new RegExp(want.n))
    assert.match(pop.price, /1\.50 tk/); assert.equal(pop.cart, 'CART empty', 'nothing in the cart just for looking')
    assert.deepEqual(pop.most, ['3', true], 'up to the 3 that may be bought'); assert.deepEqual(pop.least, ['1', true], 'and no fewer than 1')
    assert.equal(pop.button, 'ADD 2 · 3.00 tk')
    assert.deepEqual(pop.after, { open: false, cart: 'CART 2 · 3.00 tk', tile: '×2' })
    // A pack shows its set's description; a Potion what it does. Back closes without changing the cart.
    const more = await frame.evaluate(() => {
      const p = document.getElementById('shelfPop')
      document.querySelector('[data-buy="set:base2"]').click(); const pack = [p.querySelector('.sptt i').textContent, p.querySelector('.spdesc').textContent]
      p.querySelector('[data-pop="close"]').click()
      document.querySelector('[data-buy="sup:potion"]').click(); const potion = p.querySelector('.spdesc').textContent
      p.querySelector('[data-pop="close"]').click()
      // Back in the disc's: 2 in the cart; down to 0 takes it out.
      document.querySelector('[data-buy="sup:move_disc"] b').click(); const had = p.querySelector('.spqty b').textContent
      p.querySelector('[data-pop="minus"]').click(); p.querySelector('[data-pop="minus"]').click(); const out = p.querySelector('[data-pop="add"]').textContent
      p.querySelector('[data-pop="add"]').click(); const emptied = document.getElementById('cbSum').textContent
      return { pack, potion, had, out, emptied, open: p.classList.contains('open') }
    })
    assert.deepEqual(more.pack, ['BOOSTER PACK', 'Into the jungle.Sixty-four cards of the wild.'])
    assert.match(more.potion, /heals 30%/i)
    assert.deepEqual([more.had, more.out, more.emptied, more.open], ['2', 'TAKE OUT OF CART', 'CART empty', false])
    // Bought: the discs collected are this restock's move, not a random one.
    await frame.evaluate(() => { const p = document.getElementById('shelfPop'); document.querySelector('[data-buy="sup:move_disc"]').click(); p.querySelector('[data-pop="plus"]').click(); p.querySelector('[data-pop="add"]').click(); document.getElementById('cbGo').click() })
    await frame.waitForSelector('[data-co="pay"]:not([disabled])'); await frame.evaluate(() => document.querySelector('[data-co="pay"]').click())
    await frame.waitForFunction((n) => window.__vvm.bag['disc:' + n] === 2, want.n, { timeout: 15000 })
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: a supply\'s purchase limits: no more in the cart than is left today, and greyed out once today\'s are bought', async () => {
  const g = await openGame()
  try {
    const { page } = g
    const open = async (bag, owned) => {
      await page.evaluate(([bag, owned]) => {
        let balance = 10
        window.__vvmApi = {
          async machine() { return { status: 'in_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance, wild: false, trainers: true, heal_price: 0.5, find_chance: 0,
            packs: [], tickets: [], supplies: [{ key: 'potion', kind: 'item', name: 'Potion', description: 'Heals 30% HP', price: 0.25, contents: null, max: 2, left_today: 2 }, { key: 'revive', kind: 'item', name: 'Revive', description: 'Revives', price: 0.6, contents: null, max: 0, left_today: 0 }], boxes: [] } },
          async balance() { return balance }, async claim() { return { ok: true, reason: 'ok' } }, async heartbeat() {}, async release() {},
          async checkout(p, t, sup) { balance -= 3; for (const x of sup) owned[x.key] = (owned[x.key] ?? 0) + x.qty; return { ok: true, reason: 'ok', packs_bought: 0, supplies_bought: 1, balance } },
          async takeItems(keys) { const out = keys.filter((k) => owned[k]).map((k) => ({ key: k, qty: owned[k] })); for (const k of keys) delete owned[k]; return out },
          async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
          async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
          async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
        }
        const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
        localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: Date.now(), party: [m], box: [], bag, wallet: 10, badges: [0, 1], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
        const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
        RUN++; document.body.replaceChildren(f)
      }, [bag, owned])
      const frame = await (await page.waitForSelector('#game')).contentFrame()
      await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
      await page.waitForTimeout(1200)
      // Empty taps: with trainer battles live, Alex (due after the first badge) would otherwise jump out.
      for (let t = 0; t < 4 && !(await frame.$('[data-buy="sup:potion"]')); t++) { await frame.evaluate(() => { document.getElementById('nextTap').value = 'none'; document.getElementById('home').click() }); await page.waitForTimeout(1500) }
      await page.waitForTimeout(1200)
      return frame
    }
    const frame = await open({ ball: 1 }, {})
    const revive = await frame.$eval('[data-buy="sup:revive"]', (b) => ({ off: b.disabled, meta: b.querySelector('.meta').textContent }))
    assert.equal(revive.off, true, "today's Revives are bought: greyed out"); assert.match(revive.meta, /today's limit is bought/)
    assert.match(await frame.$eval('[data-buy="sup:potion"] .meta', (m) => m.textContent), /2 left today/)
    for (let t = 0; t < 10 && !/CART 2/.test(await frame.$eval('#cbSum', (e) => e.textContent)); t++) {   // once the machine's screen has settled
      await frame.evaluate(() => { const add = (k, n = 1) => { document.querySelector(`[data-buy="${k}"]`).click(); for (let i = 1; i < n; i++) document.querySelector('#shelfPop [data-pop="plus"]:not([disabled])')?.click(); document.querySelector('#shelfPop [data-pop="add"]')?.click() }; add('sup:potion', 2) }); await page.waitForTimeout(400)
    }
    await frame.evaluate(() => { const add = (k, n = 1) => { document.querySelector(`[data-buy="${k}"]`).click(); for (let i = 1; i < n; i++) document.querySelector('#shelfPop [data-pop="plus"]:not([disabled])')?.click(); document.querySelector('#shelfPop [data-pop="add"]')?.click() }; add('sup:potion', 5); document.querySelector('[data-buy="sup:revive"]').click() })   // 5 asked for: the + stops at 2
    await page.waitForTimeout(400)
    assert.match(await frame.$eval('#cbSum', (e) => e.textContent), /CART 2/, 'no more than the 2 left today, and no Revive')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in the app: when a newer version is out, a bar at the machine offers to refresh; a tap saves and reloads the game', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.evaluate(() => {
      window.__vvmApi = {
        async machine() { return { status: 'out_of_stock', cycle_no: 7, seconds_left: 300, frozen: false, holder_id: null, holder_name: null, holder_expires: null, me: 'u1', cooldown_until: null, balance: 10, wild: false, trainers: false, heal_price: 0.5, find_chance: 0, packs: [], tickets: [], supplies: [], boxes: [] } },
        async balance() { return 10 }, async claim() { return { ok: false, reason: 'not_stocked' } }, async heartbeat() {}, async release() {}, async checkout() { return { ok: false } }, async takeItems() { return [] },
        async awardPack() { return { ok: false } }, async awardTokens() { return { ok: false } }, async awardMilestone() { return { ok: false } },
        async loadSave() { return null }, async putSave(d, rev) { return { ok: true, reason: 'ok', rev: (rev ?? 0) + 1, data: null } }, async deleteSave() {},
        async wildSeed() { return { report: null, machines: [{ code: 'TAC-07', venue: 'Safeway', city: 'Tacoma' }] } }, async buyHeal() { return { ok: false } },
      }
      const m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      localStorage.setItem('vvm-save:u1', JSON.stringify({ v: 1, at: 1, party: [m], box: [], bag: { ball: 1 }, wallet: 10, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
      const f = document.createElement('iframe'); f.id = 'game'; f.style.cssText = 'width:420px;height:900px'; f.src = '/rpg/index.html?app=1&u=u1'
      RUN++; document.body.replaceChildren(f)
    })
    let frame = await (await page.waitForSelector('#game')).contentFrame()
    await frame.waitForFunction(() => window.__vvm && window.__vvm.realShelf, null, { timeout: 15000 })
    assert.equal(await frame.evaluate(() => window.__checkUpdate()), false, 'the same version: nothing to offer')
    assert.equal(await frame.$eval('#updateBar', (b) => b.hidden), true)
    // A newer version goes out: the server's index.html names another game.js.
    await page.route('**/rpg/index.html', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()).replace(/game\.js\?v=[0-9a-f]+/, 'game.js?v=0123456789') }) })
    assert.equal(await frame.evaluate(() => window.__checkUpdate()), true, 'a newer version noticed')
    assert.equal(await frame.$eval('#updateBar', (b) => b.hidden), false, 'the bar shows at the machine')
    // Not mid-battle.
    await frame.evaluate(() => { document.getElementById('battleL').style.display = 'block' }); await page.waitForTimeout(1300)
    assert.equal(await frame.$eval('#updateBar', (b) => b.hidden), true, 'hidden during a battle')
    await frame.evaluate(() => { document.getElementById('battleL').style.display = 'none' }); await page.waitForTimeout(1300)
    // A tap: saved, then the game reloads.
    await page.unroute('**/rpg/index.html')
    const reloaded = new Promise((res) => page.on('framenavigated', (f) => { if (f.url().includes('/rpg/index.html?app=1')) res(true) }))
    await frame.evaluate(() => document.getElementById('updateBar').click())
    assert.equal(await Promise.race([reloaded, new Promise((r) => setTimeout(() => r(false), 5000))]), true, 'the game reloaded')
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('vvm-save:u1')).at > 1), 'saved first')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('rival: Alex\'s seven battles, their phases, teams, Full Restores and milestones', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const PORY = ['PORYGON', 'PORYGON2', 'PORYGON-Z']
      const battles = RIVAL_BATTLES.map((B, n) => {
        const T = rivalTrainer(n), sp = B.team.map(speciesByName)
        return { n, phase: T.phase, theme: RIVAL_LOOKS[T.phase].theme, restores: T.restores, size: B.team.length, last: B.team.at(-1),
          pory: B.team.filter((x) => PORY.includes(x)), mewtwo: B.team.includes('MEWTWO'), missing: B.team.filter((x, i) => !sp[i] || !ART[sp[i].id] || !ART[sp[i].id + 'b'] || !ART['cry:' + sp[i].id]),
          types: new Set(sp.flatMap((s) => s?.types ?? [])).size, art: ['vs', 'face', 'body', 'down', 'faceDown'].every((k) => ART[T[k]]), moves: T.movesFor(speciesByName(B.team.at(-1))) }
      })
      // Which battle is due at each point in the game.
      const due = (johto, kanto, champion, red = false) => RIVAL_BATTLES.map((B) => B.due({ johto, kanto, champion, red })).lastIndexOf(true)
      const mins = RIVAL_BATTLES.map((B) => B.min)
      // Levels: set, whatever yours are (a party whose best is Lv 30 meets the same team as anyone).
      window.__vvm.party.splice(0, 9, individual(speciesByName('PIKACHU'), 30, Math.random))
      const lv = window.__vvm.rivalTeam(rivalTrainer(0)).map((m) => m.level)
      // Battles 1-6 come straight after a leader: how far their ace sits above that leader's.
      const after = [GYMS[0], GYMS[2], GYMS[4], GYMS[6], GYMS[8], GYMS[14]], above = after.map((L, n) => RIVAL_BATTLES[n].min - L.min)
      const lv7 = leaderLevels(rivalTrainer(6))
      return { last7: RIVAL_BATTLES[6].last, intro7: RIVAL_BATTLES[6].intro, team6: RIVAL_BATTLES[5].team, team7: RIVAL_BATTLES[6].team, battles: battles.map((b) => ({ ...b, moves: !!b.moves })), dueAt: [due(0, 0, false), due(1, 0, false), due(3, 0, false), due(5, 0, false), due(7, 0, false), due(8, 0, true), due(8, 1, true), due(8, 6, true), due(8, 7, true), due(8, 8, true), due(8, 8, true, true)], mins, lv, above, lv7, songs: ['rival', 'rival2', 'rival3', 'rivalTalk'].every((n) => SONGS[n]) }
    })
    const b = r.battles
    assert.equal(b.length, 7)
    assert.deepEqual(b.map((x) => x.phase), [1, 1, 1, 2, 2, 3, 3], 'phase 1: battles 1-3, phase 2: 4-5, phase 3: 6-7')
    assert.deepEqual(b.map((x) => x.theme), ['rival', 'rival', 'rival', 'rival2', 'rival2', 'rival3', 'rival3'])
    assert.ok(r.songs, 'the three rival themes and the encounter music exist')
    assert.deepEqual(b.map((x) => x.restores), [1, 1, 1, 1, 1, 1, 2], 'one Full Restore in each battle, two in the last')
    assert.deepEqual(b.map((x) => x.pory.join()), ['PORYGON', 'PORYGON', 'PORYGON', 'PORYGON2', 'PORYGON2', 'PORYGON-Z', 'PORYGON-Z'], 'Porygon in every team, evolving with the phases')
    assert.deepEqual(b.map((x) => x.mewtwo), [false, false, false, false, false, false, true], 'Mewtwo joins for the last battle')
    assert.ok(b.every((x) => ['PORYGON', 'PORYGON2', 'PORYGON-Z', 'MEWTWO'].includes(x.last)), 'the ace is always Porygon or Mewtwo')
    assert.deepEqual(r.team6, ['STARMIE', 'MAGNEZONE', 'TYRANITAR', 'ARCANINE', 'ALAKAZAM', 'PORYGON-Z'], 'battle 6: Alakazam, Porygon-Z the ace')
    assert.match(r.last7.join(' '), /Meet Mewtwo/, 'Alex unveils Mewtwo just before sending it out')
    assert.doesNotMatch(r.intro7.join(' '), /Mewtwo/i, 'the last battle\'s opening only teases it')
    assert.deepEqual(r.team7, ['STARMIE', 'ARCANINE', 'ZAPDOS', 'TYRANITAR', 'PORYGON-Z', 'MEWTWO'], 'the last battle: Zapdos, and Alex closes with Mewtwo')
    assert.ok(b.every((x, i) => !i || x.size >= b[i - 1].size), 'the team only grows')
    assert.ok(b.every((x) => x.types >= x.size), `balanced: as many types as Pokémon (${b.map((x) => `${x.types}/${x.size}`).join(' ')})`)
    assert.deepEqual(b.flatMap((x) => x.missing), [], 'every Pokémon has its sprites and cry')
    assert.ok(b.every((x) => x.art), 'every look has its art (or Alex\'s standing in)')
    assert.ok(b.every((x) => x.moves), 'the aces fight with their own moves')
    assert.deepEqual(r.dueAt, [-1, 0, 1, 2, 3, 3, 4, 4, 5, 5, 6], 'due after 1, 3, 5 and 7 Johto badges, then after Brock (Kanto\'s first), Blaine (the seventh), and after Red')
    assert.ok(r.mins.every((m, i) => !i || m > r.mins[i - 1]), 'each battle is tougher than the last')
    assert.deepEqual(r.lv, [12, 14, 16], 'set levels, whatever yours are: the first battle 12-16')
    assert.ok(r.above.every((x) => x >= 3 && x <= 5), `battles 1-6: a few levels above the leader just beaten (${r.above})`)
    assert.ok(r.lv7.at(-1) === 83 && r.lv7.slice(0, -1).every((x) => x >= 79 && x <= 82), `the last battle: around 80, the ace Lv 83 (${r.lv7})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('glitchers: Unc, Hoenn and Sinnoh\'s glitcher: six battles, three in each region, only there and only with the update on', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const S = STORY.UNC
      const b = S.battles.map((B, n) => {
        const T = storyTrainer('UNC', n), sp = B.team.map(speciesByName)
        return { team: B.team, min: B.min, after: B.after, size: B.team.length, types: new Set(sp.flatMap((s) => s?.types ?? [])).size, hard: T.hard, glitch: T.glitch, theme: T.theme, scene: T.scene,
          missing: B.team.filter((x, i) => !sp[i] || !ART[sp[i].id] || !ART[sp[i].id + 'b'] || !ART['cry:' + sp[i].id]), lines: !!(B.intro?.length === 2 && B.outro?.length === 2 && B.gloat?.length === 2),
          art: ['vs', 'face', 'body', 'down', 'faceDown'].every((k) => ART[T[k]]), aceMoves: T.movesFor(speciesByName(B.team.at(-1)))?.map((m) => m.name) ?? null }
      })
      const v = window.__vvm
      v.setRival(7); v.setStory('HERB', 4); v.setStory('PAUL', 4); Object.assign(v.storyGap, { taps: 0, who: null })
      const at = (n) => Array.from({ length: n }, (_, i) => 16 + i)
      const due = (n) => { v.hsBadges.splice(0, 99, ...at(n)); return v.storyDue() }
      v.setFame({ at: Date.now(), team: [] }); v.setHsStarted(true)
      const kanto = (v.setRegion('kj'), due(2))   // not in Kanto & Johto
      v.setRegion('hs')
      const dueAt = [due(1), due(2)]
      v.setStory('UNC', 1); dueAt.push(due(4), due(5))
      v.setStory('UNC', 3); dueAt.push(due(9), due(10))
      v.setStory('UNC', 5); dueAt.push(due(14), due(15))
      v.setStory('UNC', 6); dueAt.push(due(16))   // all six beaten
      v.setStory('UNC', 0); due(2); v.setHsLive(false); const off = v.storyDue(); v.setHsLive(true)
      v.setStory('UNC', 0); v.setRegion('kj'); v.hsBadges.splice(0, 99)
      return { b, kanto, dueAt, off, songs: b.every((x) => SONGS[x.theme]), scenes: b.every((x) => ART[`bg:${x.scene}_day`]), caps: S.battles.map((B) => HS_GYM_CAP[B.after]) }
    })
    const b = r.b
    assert.equal(b.length, 6, 'six battles')
    assert.deepEqual(b.map((x) => x.after), [2, 5, 7, 10, 13, 15], 'after 2, 5 and 7 Hoenn badges, then 2, 5 and 7 Sinnoh badges')
    assert.deepEqual(b.flatMap((x) => x.missing), [], 'every Pokémon has its sprites and cry')
    assert.ok(b.every((x) => x.art && x.hard && x.lines), 'his own art, his own words each battle, and he fights like a leader')
    assert.ok(b.every((x, i) => !i || (x.size >= b[i - 1].size && x.min > b[i - 1].min)), 'the team only grows, and each battle is tougher')
    assert.ok(b.every((x) => x.types >= x.size - 1), `balanced types (${b.map((x) => `${x.types}/${x.size}`).join(' ')})`)
    assert.ok(b.every((x, i) => x.min >= r.caps[i]), 'each at or over the cap the badge before left')
    assert.deepEqual(b.map((x) => x.team.at(-1)), ['MURKROW', 'HONCHKROW', 'HONCHKROW', 'HONCHKROW', 'HONCHKROW', 'HONCHKROW'], 'Murkrow grows into Honchkrow, his ace')
    assert.ok(b[0].team.includes('MAGNEMITE') && b[1].team.includes('MAGNETON') && b[3].team.includes('MAGNEZONE'), 'Magnemite does the glitching, and evolves in Sinnoh')
    assert.equal(b[0].aceMoves, null, 'the first ace has no special set yet')
    assert.ok(b.slice(1).every((x) => x.aceMoves?.length === 3), 'from the second battle, Honchkrow fights with its stronger set')
    assert.ok(b.every((x, i) => !i || x.glitch > b[i - 1].glitch), 'the glitching gets worse each battle')
    assert.equal(r.kanto, null, 'never in Kanto & Johto')
    assert.deepEqual(r.dueAt, [null, 'UNC', null, 'UNC', null, 'UNC', null, 'UNC', null], 'each due with its badge, not before; none after the sixth')
    assert.equal(r.off, null, 'not with the Hoenn & Sinnoh update off')
    assert.ok(r.songs && r.scenes, 'his battle themes and scenes exist')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('glitchers: Herb\'s and Paul\'s four battles each, their evolving teams and milestones', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const of = (who) => STORY[who].battles.map((B, n) => {
        const T = storyTrainer(who, n), sp = B.team.map(speciesByName)
        return { team: B.team, min: B.min, size: B.team.length, types: new Set(sp.flatMap((s) => s?.types ?? [])).size, hard: T.hard,
          missing: B.team.filter((x, i) => !sp[i] || !ART[sp[i].id] || !ART[sp[i].id + 'b'] || !ART['cry:' + sp[i].id]),
          art: ['vs', 'face', 'body', 'down', 'faceDown'].every((k) => ART[T[k]]), aceMoves: T.movesFor(speciesByName(B.team.at(-1)))?.map((m) => m.name) ?? null }
      })
      const v = window.__vvm
      // Who is due at each point in the game, with Alex out of the way.
      v.setRival(7)
      const due = (b, champion) => { v.badges.splice(0, 99, ...b); v.setLeague({ champion }); return v.storyDue() }
      const at = (n) => Array.from({ length: n }, (_, i) => i)
      const dueAt = [due([], false), due(at(2), false), due(at(4), false)]
      v.setStory('HERB', 1); dueAt.push(due(at(4), false))
      v.setStory('PAUL', 1); dueAt.push(due(at(8), true))
      v.setStory('HERB', 1, 3); dueAt.push(due(at(8), true))   // Herb lost to: back a few taps later, so Paul is first
      // The gap between story battles: after Alex, Herb and Paul wait; after Paul, Herb and Alex wait, but Paul's own rematch doesn't.
      v.setStory('HERB', 0); v.setStory('PAUL', 0); v.badges.splice(0, 99, 0, 1); v.setLeague({ champion: false })
      const gap = []
      Object.assign(v.storyGap, { taps: 5, who: 'ALEX' }); gap.push(v.storyDue())
      Object.assign(v.storyGap, { taps: 0 }); gap.push(v.storyDue())
      v.setRival(1); Object.assign(v.storyGap, { taps: 5, who: 'HERB' }); gap.push(v.rivalDue())   // Alex's 2nd is due at 3 badges
      v.badges.push(2); gap.push(v.rivalDue(), v.storyDue())
      Object.assign(v.storyGap, { who: 'ALEX' }); gap.push(v.rivalDue())
      Object.assign(v.storyGap, { taps: 0, who: null }); v.setRival(7)
      return { herb: of('HERB'), paul: of('PAUL'), dueAt, gap, songs: STORY_THEMES.every((n) => SONGS[n]) }
    })
    for (const [who, b] of [['Herb', r.herb], ['Paul', r.paul]]) {
      assert.equal(b.length, 4, `${who}: four battles`)
      assert.deepEqual(b.flatMap((x) => x.missing), [], `${who}: every Pokémon has its sprites and cry`)
      assert.ok(b.every((x) => x.art && x.hard), `${who}: their own art, and they fight like a leader`)
      assert.ok(b.every((x, i) => !i || (x.size >= b[i - 1].size && x.min > b[i - 1].min)), `${who}: the team only grows, and each battle is tougher`)
      assert.ok(b.every((x) => x.types >= x.size - 1), `${who}: balanced types (${b.map((x) => `${x.types}/${x.size}`).join(' ')})`)
      assert.equal(b[0].aceMoves, null, `${who}: the first ace has no special set yet`)
      assert.ok(b.slice(1).every((x) => x.aceMoves?.length === 3), `${who}: from the second battle, the ace fights with its stronger set`)
    }
    assert.deepEqual(r.herb.map((x) => x.team.at(-1)), ['GIMMIGHOUL', 'GHOLDENGO', 'GHOLDENGO', 'GHOLDENGO'], 'Herb\'s Gimmighoul evolves into Gholdengo')
    assert.ok(r.herb[0].team.includes('MEOWTH') && r.herb[1].team.includes('PERSIAN') && r.herb[1].team.includes('ROTOM'), 'Meowth grows up, and Rotom joins to do the glitching')
    assert.deepEqual(r.paul.map((x) => x.team.at(-1)), ['HIPPOPOTAS', 'HIPPOWDON', 'HIPPOWDON', 'HIPPOWDON'], 'Paul\'s Hippopotas evolves into Hippowdon')
    assert.ok(r.paul[1].team.includes('MUNCHLAX') && r.paul[2].team.includes('SNORLAX') && !r.paul[2].team.includes('MUNCHLAX'), 'Munchlax joins, then becomes Snorlax')
    assert.deepEqual(r.dueAt, [null, 'HERB', 'HERB', 'PAUL', 'HERB', 'PAUL'], 'Herb after 2 badges; Paul after 4 once Herb is beaten; then whichever is lower; a lost one waits')
    assert.deepEqual(r.gap, [null, 'HERB', false, false, 'HERB', true], 'story battles keep a gap: Herb waits out Alex\'s, Alex waits out Herb\'s, Herb\'s own rematch doesn\'t wait')
    assert.ok(r.songs, 'their battle themes exist')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Kanto League: Lorelei, Bruno, Agatha, Lance, then Red, on one ticket; every leader at set levels, climbing', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const v = window.__vvm, blue = GYMS.find((L) => L.short === 'BLUE')
      const now = []
      now.push(v.leagueNow())   // a new game: no League yet
      for (let i = 0; i < 8; i++) v.badges.push(i); now.push(v.leagueNow())   // all of Johto's badges: the Johto League
      v.setLeague({ champion: true }); now.push(v.leagueNow())   // Champion, Kanto's gyms to go: none
      for (let i = 8; i < 16; i++) v.badges.push(i); now.push(v.leagueNow())   // all sixteen: the Kanto League
      const key = v.leagueKey()
      v.setLeague({ red: true }); now.push(v.leagueNow())   // Red beaten: none
      return { now, key, name: ITEMS[key]?.name, who: KANTO_ELITE.map((L) => L.short), mins: KANTO_ELITE.map((L) => L.min), redL: KANTO_ELITE.at(-1),
        missing: KANTO_ELITE.flatMap((L) => L.team).filter((n) => { const s = speciesByName(n); return !s || !ART[s.id] }),
        art: KANTO_ELITE.every((L) => ART[L.vs] && ART[L.face] && ART[L.body]), sig: KANTO_ELITE.every((L) => L.sig?.length >= 3),
        themes: [LEAGUES.kanto.battle(KANTO_ELITE[0]), LEAGUES.kanto.battle(KANTO_ELITE[4])], songs: !!(SONGS.kantoElite && SONGS.red),
        blueTitle: blue.title, red: leaderLevels(KANTO_ELITE.at(-1)), falkner: leaderLevels(GYMS[0]),
        // Every leader in the order you meet them: Johto's gyms, the Johto League, Kanto's gyms, the Kanto League and Red.
        aces: [...GYMS.slice(0, 8), ...ELITE, ...GYMS.slice(8), ...KANTO_ELITE].map((L) => [L.short, L.low, L.min]),
        // Set levels: the same team whatever your party's levels are.
        same: JSON.stringify(leaderLevels(blue)) === JSON.stringify(leaderLevels(blue, [100])),
        johto: ELITE.map((L) => [L.short, L.min]),
        // The Kanto League's other Pokémon fight with the stronger moves, as Kanto's gyms do.
        strong: KANTO_ELITE.every((L) => L.region === 'kanto') && strongMoves(speciesByName('GYARADOS')).some((m) => m.power >= 65) }
    })
    assert.deepEqual(r.now, [null, 'elite', null, 'kanto', null], 'the Johto League with 8 badges; the Kanto League as Champion with all 16; none once Red is beaten')
    assert.equal(r.key, 'summon:kanto'); assert.equal(r.name, 'KANTO LEAGUE TICKET')
    assert.deepEqual(r.who, ['LORELEI', 'BRUNO', 'AGATHA', 'LANCE', 'RED'])
    assert.ok(r.mins.every((m, i) => !i || m > r.mins[i - 1]), `each tougher than the last: ${r.mins}`)
    assert.ok(r.aces.every(([, lo, ace], i) => lo < ace && (!i || ace > r.aces[i - 1][2])), `every leader's ace above the last one's: ${JSON.stringify(r.aces)}`)
    assert.deepEqual(r.falkner, [9, 11, 13], 'Falkner: 9, then his ace at 13')
    assert.ok(r.red.every((x) => x >= 74 && x <= 78), `Red in the mid to high 70s (${r.red})`)
    assert.ok(r.same, 'a leader\'s levels don\'t follow yours')
    assert.equal(r.redL.restores, 3); assert.equal(r.redL.team.at(-1), 'PIKACHU')
    assert.deepEqual(r.missing, []); assert.ok(r.art, 'everyone has art (placeholders for the new faces)'); assert.ok(r.sig, 'every ace has its signature moves')
    assert.deepEqual(r.themes, ['kantoElite', 'red']); assert.ok(r.songs)
    assert.ok(r.strong, 'the Kanto League uses the stronger moves')
    assert.match(r.blueTitle, /EVERY TYPE/)
    const [lance, ...four] = [r.johto.at(-1), ...r.johto.slice(0, 4)]
    assert.ok(four.every(([, ace]) => lance[1] > ace), `Johto's Champion Lance is the toughest of the Johto League: ${JSON.stringify(r.johto)}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('every leader\'s team: real species with sprites and cries, the mid-game on the stronger moves below its ace', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const leaders = [...GYMS, ...ELITE, ...KANTO_ELITE]
      return {
        missing: leaders.flatMap((L) => [L.team, ...(L.alts ?? [])].flat().filter((n) => { const s = DATA.trainer.find((t) => t.name === n) ?? speciesByName(n); return !s || !ART[s.id] || !ART[s.id + 'b'] || !ART['cry:' + s.id] }).map((n) => `${L.short}: ${n}`)),
        strong: [...GYMS.slice(3, 8), ...ELITE.slice(0, 4)].every((L) => L.strong) && !GYMS[0].strong && !GYMS[1].strong && !GYMS[2].strong,
        mamoswine: !!TRAINER_MOVES.MAMOSWINE && GYMS[6].team.at(-1) === 'MAMOSWINE',
        sizes: [...GYMS.slice(8, 15), ...ELITE.slice(0, 4), ...KANTO_ELITE.slice(0, 3)].map((L) => L.team.length),
        // Every leader but Red has two alternate teams: as many, the same ace last, none the same as another.
        alts: leaders.filter((L) => !L.red).map((L) => [L.short, (L.alts?.length === 2 && L.alts.every((t) => t.length === L.team.length && t.at(-1) === L.team.at(-1))
          && new Set([L.team, ...L.alts].map(String)).size === 3)]).filter(([, ok]) => !ok).map(([n]) => n),
        red: KANTO_ELITE.find((L) => L.red).alts,
        // The everyday trainers' alternate pools too: two each, every Pokémon real, with sprites and cry.
        crew: SCALPERS.filter((T) => POOL_ALTS[T.short]?.length !== 2).map((T) => T.short),
        crewMissing: Object.entries(POOL_ALTS).flatMap(([who, alts]) => alts.flat().filter(({ name: n }) => { const s = speciesByName(n); return !s || !ART[s.id] || !ART[s.id + 'b'] || !ART['cry:' + s.id] }).map(({ name }) => `${who}: ${name}`)),
        picks: [0, 0.4, 0.9].map((x) => teamFor(GYMS[0], () => x).join()),
      }
    })
    assert.deepEqual(r.missing, [], 'every leader\'s Pokémon has its sprites and cry')
    assert.ok(r.strong, 'Morty to Clair and the Johto Elite Four use the stronger moves; Falkner, Bugsy and Whitney don\'t')
    assert.ok(r.mamoswine, 'Pryce\'s ace is Mamoswine, with his signature moves')
    assert.ok(r.sizes.every((n) => n === 6), `the Kanto gyms and both Elite Fours bring six: ${r.sizes}`)
    assert.deepEqual(r.alts, [], 'every leader but Red has two alternate teams, as big as their main one and with the same ace')
    assert.equal(r.red, undefined, 'Red always brings the same team')
    assert.deepEqual(r.crew, [], 'every everyday trainer and scalper has two alternate pools')
    assert.deepEqual(r.crewMissing, [], 'every Pokémon in them has its sprites and cry')
    assert.equal(new Set(r.picks).size, 3, `a battle picks any of the three: ${r.picks}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a roaming legendary gets easier to catch with every ball thrown at it, a quarter more each, up to three times after eight', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const legend = (balls) => ({ max: 100, hp: 30, capture: 3, roamer: true, balls })
      const p = (m) => shakeOdds(m, 'ultra', 1.8) ** 4
      return { wear: [0, 1, 4, 8, 20].map((b) => legendWear(legend(b))), wild: legendWear({ balls: 9 }), turns: LEGEND_TURNS,
        p: [0, 4, 8, 20].map((b) => p(legend(b))) }
    })
    assert.deepEqual(r.wear, [1, 1.25, 2, 3, 3])
    assert.equal(r.wild, 1, 'only roaming legendaries')
    assert.equal(r.turns, 4)
    assert.ok(r.p[0] < r.p[1] && r.p[1] < r.p[2] && r.p[2] === r.p[3], `the chance climbs, then holds (${r.p.map((x) => x.toFixed(3)).join(' → ')})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a wild Pokémon is easier to catch at low HP and with a status: asleep or frozen ×2.5, paralyzed, burned or poisoned ×1.5; stunned, ×1.5 more', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const mon = (hp, status) => ({ max: 100, hp, capture: 45, status })
      const catchP = (m, ball = 'ball', t = 1) => shakeOdds(m, ball, t) ** 4
      const full = catchP(mon(100)), low = catchP(mon(10))
      return {
        full, low,
        status: ['slp', 'frz', 'par', 'brn', 'psn', 'tox'].map((s) => catchP(mon(100, s)) / full),
        lowSlp: catchP(mon(10, 'slp')), capped: shakeOdds({ max: 100, hp: 1, capture: 255, status: 'slp' }, 'great', 1.8),
        stunned: shakeOdds(mon(100), 'ball', 1, true) ** 4 / full, stunnedSlp: shakeOdds(mon(100, 'slp'), 'ball', 1, true) ** 4 / full,
      }
    })
    assert.ok(r.low > r.full * 2, `low HP helps (${r.full.toFixed(3)} → ${r.low.toFixed(3)})`)
    const [slp, frz, par, brn, psn, tox] = r.status
    assert.ok(slp > par && Math.abs(slp - frz) < 1e-9, 'sleep and freeze help most, and equally')
    assert.ok([brn, psn, tox].every((x) => Math.abs(x - par) < 1e-9) && par > 1, 'paralysis, burn and poison help, and equally')
    assert.ok(r.lowSlp > r.low && r.lowSlp > r.status[0] * r.full, 'low HP and sleep stack')
    assert.equal(r.capped, 1, 'never above certain')
    assert.ok(Math.abs(r.stunned - par) < 1e-9, `stunned (STUN): as much help as paralysis (${r.stunned.toFixed(3)})`)
    assert.ok(r.stunnedSlp > slp, 'and on top of a status')
  } finally { await g.close() }
})

test('evasion and accuracy moves: one step at most; PERFECT always lands, weaker timing may fail', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const order = ['PERFECT', 'GREAT', 'GOOD', 'OK', 'MISS'], odds = order.map((l) => STAGE_LANDS[l])
      const rate = (l) => { let n = 0; for (let i = 0; i < 4000; i++) if (stageLands(l)) n++; return n / 4000 }
      return { odds, perfect: rate('PERFECT'), good: rate('GOOD'), miss: rate('MISS'), src: [...document.scripts].length }
    })
    assert.equal(r.odds[0], 1, 'a PERFECT cast always lands')
    assert.ok(r.odds.every((p, i) => i === 0 || (p < r.odds[i - 1] && p > 0)), `worse timing, likelier to fail, never certain to: ${r.odds}`)
    assert.equal(r.perfect, 1); assert.ok(r.good > 0.55 && r.good < 0.75 && r.miss < 0.3, `rolled rates: GOOD ${r.good}, MISS ${r.miss}`)
    const src = await (await import('node:fs/promises')).readFile(new URL('../../public/rpg/game.js', import.meta.url), 'utf8')
    assert.ok(!/stage\((me|foe), '(eva|acc)', acc\.crit \? -?2/.test(src), 'a PERFECT Double Team or Smokescreen no longer moves two steps')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('stat boosts: your stat moves never double, may fail short of PERFECT, top out at +4, and fade a stage per foe knocked out', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => ({ cap: BOOST_CAP, keys: BOOST_KEYS }))
    assert.equal(r.cap, 4); assert.deepEqual(r.keys, ['atk', 'def', 'spa', 'spd', 'spe'])
    const src = await (await import('node:fs/promises')).readFile(new URL('../../public/rpg/game.js', import.meta.url), 'utf8')
    assert.match(src, /n = acc\.label === 'PERFECT' && user !== me \? 2 : 1/, '1v1: only the foe\'s PERFECT doubles a stat move')
    assert.match(src, /if \(user === me && !stageLands\(acc\.label\)\) return false/, '1v1: yours may fail short of PERFECT')
    assert.match(src, /strong && !mine \? 2 : 1/, '2v2: yours never double')
    assert.match(src, /async function fadeBoosts\(\)/, '1v1: boosts fade on a knockout')
    assert.match(src, /wore down a little/, 'and the battle says so')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Eevee learns Fairy Wind at Lv 25; with it equipped and a full Bond it becomes Sylveon, without it Espeon or Umbreon', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const lv = Object.fromEntries(levelMoves(speciesByName('EEVEE')).map(([l, n]) => [n, l]))
      const mk = (equip) => {
        const m = { ...structuredClone(speciesByName('EEVEE')), level: 30, bond: BOND_FULL, hp: 100 }
        learn(m); if (!m.learned.includes('FAIRY WIND')) m.learned.push('FAIRY WIND')
        m.moves = equip ? [m.moves[0], 'FAIRY WIND', ...m.moves.slice(1, 3)] : m.moves.filter((n) => n !== 'FAIRY WIND')
        return evoDue(m)?.to ?? null
      }
      return { at: lv['FAIRY WIND'], equipped: mk(true), learnedOnly: mk(false), text: evoText({ ...speciesByName('EEVEE'), level: 5 }) }
    })
    assert.equal(r.at, 25, 'Eevee learns Fairy Wind at Lv 25')
    assert.equal(r.equipped, 'SYLVEON', 'equipped and a full Bond: Sylveon')
    assert.ok(['ESPEON', 'UMBREON'].includes(r.learnedOnly), `learned but not equipped: Espeon or Umbreon by the time of day (${r.learnedOnly})`)
    assert.match(r.text, /Sylveon at full Bond, with a Fairy move equipped/i)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('move balance: drawback moves hit harder, Slack Off costs PP, Rest sleep can\'t be mashed off, Draining Kiss drains half, Poison Sting and Astonish 40, Hypnosis 55%; and usage is counted per move', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const p = (n) => MOVEDEX[n].power
      const mon = { status: null, restful: true }; setStatus(mon, 'slp', () => 0)
      MOVE_LOG.reset(); MOVE_LOG.use('KARATE CHOP'); MOVE_LOG.hit('KARATE CHOP', 'PERFECT'); MOVE_LOG.hit('KARATE CHOP', 'MISS'); MOVE_LOG.use('BULK UP'); MOVE_LOG.hit('BULK UP', 'GOOD')
      const log = MOVE_LOG.peek(); MOVE_LOG.reset()
      return { hb: p('HYPER BEAM'), ram: ['OUTRAGE', 'THRASH', 'PETAL DANCE', 'VOLT TACKLE'].map(p), plain: p('STONE EDGE'), slack: SUPPORT['SLACK OFF'].cost,
        dk: MOVEDEX['DRAINING KISS'].drain, sting: p('POISON STING'), aston: p('ASTONISH'), hyp: SUPPORT.HYPNOSIS.chance, otherSleepClears: mon.restful === undefined, log }
    })
    assert.equal(r.hb, 120); assert.deepEqual(r.ram, [105, 105, 105, 105]); assert.equal(r.plain, 90, 'a plain 3-PP move stays 90')
    assert.equal(r.slack, 1); assert.equal(r.dk, 0.5); assert.equal(r.sting, 40); assert.equal(r.aston, 40); assert.equal(r.hyp, 0.55)
    assert.ok(r.otherSleepClears, 'sleep from anything but Rest can be mashed off again')
    assert.deepEqual(r.log, { 'KARATE CHOP': { n: 1, h: 2, p: 1, x: 1 }, 'BULK UP': { n: 1, h: 1, p: 0, x: 0 } })
    const src = await (await import('node:fs/promises')).readFile(new URL('../../public/rpg/game.js', import.meta.url), 'utf8')
    assert.equal((src.match(/status === 'slp' && !(s\.mon|m)\.restful && !demo && \(await mashWake/g) ?? []).length, 2, 'Rest sleep skips the mash in 1v1 and 2v2')
    assert.equal((src.match(/\.restful = true/g) ?? []).length, 2, 'Rest marks its sleep in 1v1 and 2v2')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('coverage moves from the main games: Mewtwo learns Thunderbolt and Ice Beam, Starmie Ice Beam, never a move of its own type', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const at = (n) => Object.fromEntries(levelMoves(speciesByName(n)).map(([lv, m]) => [m, lv]))
      const all = [...DATA.starters, ...DATA.wild, ...DATA.trainer, ...DATA.forms]
      const own = all.every((s) => coverageMoves(s).every(([, n]) => !s.types.includes(moveInfo(n).type)))
      const atMost3 = all.every((s) => coverageMoves(s).length <= 3 && coverageMoves(s).filter(([, n]) => MOVEDEX[n].cost >= 3).length <= 1)
      const once = all.every((s) => { const l = levelMoves(s).map(([, n]) => n); return l.length === new Set(l).size })
      const old = { ...structuredClone(speciesByName('STARMIE')), level: 50, learned: ['TACKLE', 'WATER GUN'] }; catchUpMoves(old)
      return { mewtwo: at('MEWTWO'), starmie: at('STARMIE'), gengar: at('GENGAR'), alakazam: at('ALAKAZAM'), own, atMost3, once,
        caughtUp: coverageMoves(speciesByName('STARMIE')).every(([lv, n]) => lv > 50 || old.learned.includes(n)), disc: canLearnDisc(speciesByName('STARMIE'), 'ICE BEAM') }
    })
    assert.equal(r.mewtwo.THUNDERBOLT, 35); assert.equal(r.mewtwo['ICE BEAM'], 42, 'Mewtwo, as in the games: Thunderbolt and Ice Beam')
    assert.ok(r.starmie['ICE BEAM'] && r.starmie.THUNDERBOLT, 'Starmie: Ice Beam and Thunderbolt'); assert.ok(r.gengar.THUNDERBOLT, 'Gengar: Thunderbolt')
    assert.ok(!r.alakazam.THUNDERBOLT && r.alakazam['SHADOW BALL'], 'Alakazam can\'t learn Thunderbolt in the games: Shadow Ball instead')
    assert.ok(r.own, 'never a move of its own type'); assert.ok(r.atMost3, 'at most three, at most one 3-PP'); assert.ok(r.once, 'no move listed twice')
    assert.ok(r.caughtUp, 'an older save picks up the coverage moves it has passed'); assert.ok(r.disc, 'and the disc works for that species')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('mini-game inputs: streams are tracked, blasts charged, combos swiped, Dig and Waterfall mashed; Phantom Force vanishes, Stone Edge picks', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => Object.fromEntries(['FLAMETHROWER', 'THUNDERBOLT', 'BUG BUZZ', 'DRAGON PULSE', 'DARK PULSE', 'SHADOW BALL', 'ENERGY BALL', 'MOONBLAST', 'EARTH POWER',
      'PLAY ROUGH', 'DYNAMIC PUNCH', 'POISON JAB', 'AIR SLASH', 'MEGAHORN', 'DIG', 'WATERFALL', 'PHANTOM FORCE', 'STONE EDGE', 'BODY SLAM', 'CRUNCH'].map((n) => [n, MOVEDEX[n].input ?? 'ring'])))
    for (const n of ['FLAMETHROWER', 'THUNDERBOLT', 'BUG BUZZ', 'DRAGON PULSE', 'DARK PULSE']) assert.equal(r[n], 'track', n)
    for (const n of ['SHADOW BALL', 'ENERGY BALL', 'MOONBLAST', 'EARTH POWER']) assert.equal(r[n], 'charge', n)
    for (const n of ['PLAY ROUGH', 'DYNAMIC PUNCH', 'POISON JAB', 'AIR SLASH', 'MEGAHORN']) assert.equal(r[n], 'swipe', n)
    assert.equal(r.DIG, 'mash'); assert.equal(r.WATERFALL, 'mash'); assert.equal(r['PHANTOM FORCE'], 'vanish'); assert.equal(r['STONE EDGE'], 'pick')
    assert.equal(r['BODY SLAM'], 'ring', 'simpler 2-PP moves keep the plain ring'); assert.equal(r.CRUNCH, 'chomp', 'but Crunch bites, as the fangs do')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh mini games: the moves that go first dash, punches swing, fangs chomp, winds gust; played well they land PERFECT, played badly they miss', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const inputs = await page.evaluate(() => Object.fromEntries(['AQUA JET', 'MACH PUNCH', 'BULLET PUNCH', 'ICE SHARD', 'SHADOW SNEAK', 'VACUUM WAVE', 'SUCKER PUNCH', 'EXTREME SPEED',
      'FIRE PUNCH', 'ICE PUNCH', 'THUNDER PUNCH', 'DRAIN PUNCH', 'THUNDER FANG', 'ICE FANG', 'POISON FANG', 'FIRE FANG', 'BITE', 'CRUNCH', 'SILVER WIND', 'MAGICAL LEAF', 'OMINOUS WIND', 'MUD BOMB'].map((n) => [n, MOVEDEX[n].input ?? 'ring'])))
    for (const n of ['AQUA JET', 'MACH PUNCH', 'BULLET PUNCH', 'ICE SHARD', 'SHADOW SNEAK', 'VACUUM WAVE', 'SUCKER PUNCH', 'EXTREME SPEED']) assert.equal(inputs[n], 'dash', n)
    for (const n of ['FIRE PUNCH', 'ICE PUNCH', 'THUNDER PUNCH', 'DRAIN PUNCH']) assert.equal(inputs[n], 'swing', n)
    for (const n of ['THUNDER FANG', 'ICE FANG', 'POISON FANG', 'FIRE FANG', 'BITE', 'CRUNCH']) assert.equal(inputs[n], 'chomp', n)
    for (const n of ['SILVER WIND', 'MAGICAL LEAF', 'OMINOUS WIND']) assert.equal(inputs[n], 'gust', n)
    assert.equal(inputs['MUD BOMB'], 'ring', 'the rest keep the plain ring')
    const r = await page.evaluate(async () => {
      document.getElementById('home').style.display = 'none'; document.getElementById('battleL').style.display = 'block'
      const v = window.__vvm, wait = (ms) => new Promise((res) => setTimeout(res, ms))
      const key = (type) => dispatchEvent(new KeyboardEvent(type, { key: 'x' })), tap = async () => { key('keydown'); await wait(30); key('keyup') }
      const until = async (f) => { for (let i = 0; i < 2000 && !f(); i++) await wait(2) }
      const at = (sel) => document.querySelector(sel)?.dataset.at?.split(',').map(Number)
      const beats = async (sel, off = 0) => { await until(() => at(sel)); for (const t of at(sel)) { await until(() => performance.now() >= t - 4 + off); await tap() } }
      const out = {}
      // Punches: stopped in the red; stopped at an end; never stopped.
      let p = v.swingTap(160, 120); await until(() => { const n = document.querySelector('.swing .needle'); return n && Math.abs(parseFloat(n.style.left) - 50) < 2 }); await tap(); out.swingRed = (await p).label
      p = v.swingTap(160, 120); await until(() => { const n = document.querySelector('.swing .needle'); return n && parseFloat(n.style.left) > 95 }); await tap(); out.swingEnd = (await p).label
      out.swingNone = (await v.swingTap(160, 120)).label
      // Dash: off the line on the green; a false start on the reds.
      p = v.dashTap(160, 120); await until(() => document.querySelector('.lights.go')); await tap(); out.dashGo = (await p).label
      p = v.dashTap(160, 120); await until(() => document.querySelector('.lights i.red')); await tap(); out.dashEarly = (await p).label
      // Fangs: on both bites; a quarter-second late on each.
      p = v.chompTap(160, 120); await beats('.jaws'); out.chompOn = (await p).label
      p = v.chompTap(160, 120); await beats('.jaws', 330); out.chompLate = (await p).label
      // Winds: each mote caught; mashing all the way through.
      p = v.gustTap(160, 120, 1, 'bug'); await beats('.gust'); out.gustOn = (await p).label
      p = v.gustTap(160, 120, 1, 'ghost'); let done = false; p.then(() => { done = true }); while (!done) { await tap(); await wait(40) } out.gustMash = (await p).label
      return out
    })
    assert.equal(r.swingRed, 'PERFECT'); assert.equal(r.swingEnd, 'MISS'); assert.equal(r.swingNone, 'MISS')
    assert.equal(r.dashGo, 'PERFECT'); assert.equal(r.dashEarly, 'MISS', 'a false start')
    assert.equal(r.chompOn, 'PERFECT'); assert.match(r.chompLate, /OK|MISS/)
    assert.equal(r.gustOn, 'PERFECT'); assert.equal(r.gustMash, 'MISS', 'mashing through the wind catches nothing')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('one-hit KO moves (Fissure, Horn Drill, Guillotine, Sheer Cold): rock paper scissors; won after SHOOT it KOs, a draw, too soon, too late or lost it fails; foes use them too; a higher level, STURDY or an immunity fails', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(async () => {
      document.getElementById('home').style.display = 'none'; document.getElementById('battleL').style.display = 'block'
      const v = window.__vvm, wait = (ms) => new Promise((res) => setTimeout(res, ms))
      const until = async (f) => { for (let i = 0; i < 3000 && !f(); i++) await wait(2) }
      const press = (k) => { dispatchEvent(new KeyboardEvent('keydown', { key: k })); dispatchEvent(new KeyboardEvent('keyup', { key: k })) }
      const live = '.rps.shoot:not(.won):not(.lost):not(.tie)'
      /** One throw: its hand (rock 0, paper 1, scissors 2), and yours ('early' throws on the count, null never). */
      const play = async (theirs, t, defending = false) => {
        globalThis.__forceRps = theirs
        try {
          const p = defending ? v.rpsGame(160, 120, 1, true) : v.rpsThrow(160, 120)
          if (t === 'early') { await until(() => /PAPER/.test(document.querySelector('.rps s')?.textContent ?? '')); press('ArrowUp') }
          else if (t != null) { await until(() => document.querySelector(live)); press(['ArrowLeft', 'ArrowUp', 'ArrowRight'][t]) }
          const out = await p; return defending ? out : { label: out.label, ohko: !!out.ohko, why: out.rps ?? null, crit: !!out.crit }
        } finally { delete globalThis.__forceRps }
      }
      const mon = (n, lv) => { const m = individual(speciesByName(n), lv, () => 0.5); m.hp = m.stats.hp; return m }
      const dug = mon('DUGTRIO', 50), fissure = { name: 'FISSURE', ...MOVEDEX.FISSURE }
      const learns = (n, mv) => levelMoves(speciesByName(n)).some(([, x]) => x === mv)
      return {
        moves: ['FISSURE', 'HORN DRILL', 'GUILLOTINE', 'SHEER COLD'].map((n) => [MOVEDEX[n].input, !!MOVEDEX[n].ohko, MOVEDEX[n].power, MOVEDEX[n].cost]),
        learners: [learns('DUGTRIO', 'FISSURE'), learns('RHYDON', 'HORN DRILL'), learns('KINGLER', 'GUILLOTINE'), learns('LAPRAS', 'SHEER COLD'), learns('PIKACHU', 'FISSURE')],
        winner: [v.rpsWinner(1, 0), v.rpsWinner(0, 1), v.rpsWinner(2, 1), v.rpsWinner(0, 2), v.rpsWinner(1, 1)],
        win: await play(0, 1), lose: await play(2, 1), tie: await play(1, 1), early: await play(0, 'early'), late: await play(0, null),
        dodged: await play(2, 0, true), drawn: await play(2, 2, true), hit: await play(0, 2, true),
        foesOk: [ohkoFoesOk(null), ohkoFoesOk({ ghost: true }), ohkoFoesOk({ hard: true }), (globalThis.__difficulty = 'hard', ohkoFoesOk({ hard: true })), (delete globalThis.__difficulty, ohkoFoesOk({ hard: true }))],
        foeHas: [foeOhkoMove(mon('DUGTRIO', 50))?.name, foeOhkoMove(mon('DUGTRIO', 40))?.name ?? null, foeOhkoMove(mon('PIDGEY', 90))?.name ?? null, foeOhkoMove(mon('PIDGEY', 20), [{ name: 'SHEER COLD', ohko: true }])?.name],
        fails: [ohkoFails(dug, mon('RATTATA', 40), fissure), ohkoFails(dug, mon('RATTATA', 55), fissure), ohkoFails(dug, mon('RATTATA', 56), fissure), ohkoFails(dug, mon('PIDGEY', 30), fissure),
          ohkoFails(dug, mon('MAGNEMITE', 30), fissure), ohkoFails(mon('KINGLER', 50), mon('GASTLY', 30), { name: 'GUILLOTINE', ...MOVEDEX.GUILLOTINE })],
      }
    })
    for (const m of r.moves) assert.deepEqual(m, ['rps', true, 0, 5], 'rock paper scissors, a one-hit KO, no power of its own (so no sim ranks it), 5 PP: a full bar')
    assert.deepEqual(r.learners, [true, true, true, true, false], 'learned by level by the main games\' learners, and nobody else')
    assert.deepEqual(r.winner, [1, -1, 1, 1, 0], 'paper covers rock, scissors cut paper, rock blunts scissors')
    assert.deepEqual(r.win, { label: 'PERFECT', ohko: true, why: null, crit: false }, 'won: a one-hit KO (not a critical hit)')
    assert.deepEqual(r.lose, { label: 'MISS', ohko: false, why: 'lost', crit: false })
    assert.deepEqual(r.tie, { label: 'MISS', ohko: false, why: 'tie', crit: false }, 'a draw: the move fails')
    assert.deepEqual([r.dodged, r.drawn, r.hit], ['win', 'tie', 'lost'], "a foe's: you beat its hand, or draw (it fails), or lose (you're knocked out)")
    assert.deepEqual(r.foesOk, [true, true, false, true, false], 'wild, ghost and everyday foes use them; leaders, rivals and glitchers only on Hard')
    assert.deepEqual(r.foeHas, ['FISSURE', null, null, 'SHEER COLD'], 'a foe has one once its species learns it by its level, or a ghost team equipped one')
    assert.equal(r.early.why, 'early', 'thrown on the count, it reads your hand'); assert.equal(r.early.ohko, false)
    assert.equal(r.late.why, 'late', 'never thrown: a miss')
    assert.deepEqual(r.fails, [null, null, 'level', 'immune', 'sturdy', 'immune'], 'it works on a lower level, or up to 5 above; not 6 above, a flyer (Fissure), STURDY or a ghost (Guillotine)')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a Pokémon of two types learns moves of its second type too (Lv 8, 22, 38), and a loaded save catches up on ones it has passed', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const at = (n) => Object.fromEntries(levelMoves(speciesByName(n)).map(([lv, m]) => [m, lv]))
      const h = at('HOUNDOUR'), b = at('BULBASAUR'), p = at('PIDGEY')
      const old = { ...structuredClone(speciesByName('HOUNDOUR')), level: 30, learned: ['TACKLE', 'BITE'] }
      catchUpMoves(old)
      return {
        houndour: [h.EMBER, h['FIRE FANG'], h.FLAMETHROWER, h.CRUNCH], bulbasaur: [b['POISON STING'], b['POISON JAB'], b['SLUDGE BOMB']], pidgey: [p.GUST, p['WING ATTACK'], p['AIR SLASH']],
        caughtUp: ['EMBER', 'FIRE FANG', 'SNARL'].every((m) => old.learned.includes(m)), notYet: old.learned.includes('FLAMETHROWER'),
        once: Object.values(DATA.wild.concat(DATA.starters)).every((s) => { const l = levelMoves(s).map(([, m]) => m); return l.length === new Set(l).size }),
      }
    })
    assert.deepEqual(r.houndour, [8, 22, 38, 45])
    assert.deepEqual(r.bulbasaur, [8, 22, 38])
    assert.deepEqual(r.pidgey, [8, 22, 38])
    assert.ok(r.caughtUp && !r.notYet, 'a Lv 30 Houndour from an old save gets Ember, Fire Fang and Snarl, not yet Flamethrower')
    assert.ok(r.once, 'no move is listed twice')
  } finally { await g.close() }
})

test('balance: every leader, Elite Four member, Red, Alex, Herb and Paul, and every double battle within 15 points of their aim (sim.mjs, average player)', async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForTimeout(800)
    const rows = await g.page.evaluate(simulate, { N: 1000, SKILLS: { average: SKILLS.average }, ONLY: '', AIMS })
    assert.ok(rows.length >= 71, `every fight simulated (${rows.length})`)
    const off = rows.filter((r) => Math.abs(r.average - r.aim) > 0.15).map((r) => `${r.group} ${r.name}: ${Math.round(r.average * 100)}% (aim ${Math.round(r.aim * 100)}%)`)
    assert.deepEqual(off, [], 'a fight drifted from its aim: re-tune it with `npm run sim:rpg`, or set its own aim in sim.mjs (AIMS)')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("the CPU leaves alone attacks your Pokémon is immune to, while it has one that works", async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const mon = (n, lv = 50) => { const m = individual(speciesByName(n), lv, () => 0.5); m.hp = m.stats.hp; return m }
      const pika = mon('PIKACHU'), ground = mon('GOLEM'), ghost = mon('GENGAR'), water = mon('BLASTOISE')
      const bolt = { ...MOVEDEX.THUNDERBOLT, name: 'THUNDERBOLT' }, tackle = { ...MOVEDEX.TACKLE, name: 'TACKLE' }
      return {
        ranked: foeRanked(pika, ground, [bolt, tackle]).map((m) => m.name),   // a leader: never its Thunderbolt on a Ground type, even as second choice
        onWater: foeRanked(pika, water, [bolt, tackle]).map((m) => m.name),   // where it works, it's first
        cycle: workingMoves(pika, ground, [bolt, tackle]).map((m) => m.name),   // a wild Pokémon or an everyday trainer passes it over
        noneWork: workingMoves(pika, ghost, [{ ...tackle }]).length,   // with nothing that works, it still attacks
        duo: [0, 0.9].map((x) => duoSmartPick(pika, [bolt, tackle], [ground, water], null, () => x)).map((p) => `${p.mv.name}>${p.target.name}`),
      }
    })
    assert.deepEqual(r.ranked, ['TACKLE'])
    assert.deepEqual(r.onWater, ['THUNDERBOLT', 'TACKLE'])
    assert.deepEqual(r.cycle, ['TACKLE'])
    assert.equal(r.noneWork, 1)
    assert.ok(r.duo.every((d) => d !== 'THUNDERBOLT>GOLEM'), r.duo.join(', '))
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the toughest leaders switch out of a bad matchup, never to their ace, and only some leaders do', async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const mon = (n, lv = 60) => { const m = individual(speciesByName(n), lv, () => 0.5); m.hp = m.stats.hp; return m }
      const me = mon('TYPHLOSION'), mine = [MOVEDEX.EMBER, MOVEDEX.TACKLE]
      const moves = (f) => WILD_MOVES[f.types[0]] ?? WILD_MOVES.normal
      const grass = mon('VENUSAUR'), water = mon('BLASTOISE'), grass2 = mon('VILEPLUME'), weakWater = mon('BLASTOISE'); weakWater.hp = 1
      return {
        toWater: switchPick(grass, [grass2, water], me, mine, moves)?.name,   // fire on grass: out, to the one that resists it and hits back, not another grass
        hurtSkipped: switchPick(grass, [weakWater], me, mine, moves)?.name ?? null,   // not to one about to faint
        stays: switchPick(water, [grass], me, mine, moves)?.name ?? null,   // fire on water isn't super effective: it stays in
        who: [...GYMS, ...ELITE, ...KANTO_ELITE, ...RIVAL_BATTLES.map((B, n) => rivalTrainer(n))].filter((T) => T.switches).map((T) => T.short + (T.rival ? ` ${RIVAL_BATTLES.findIndex((B) => B.team === T.team) + 1}` : '')),
      }
    })
    assert.equal(r.toWater, 'BLASTOISE')
    assert.equal(r.hurtSkipped, null)
    assert.equal(r.stays, null)
    assert.deepEqual(r.who, ['LANCE', 'RED', 'ALEX 7'])
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('trainers and wild Pokémon keep pace with you only up to a few levels below your next challenge, so out-levelling a gym doesn\'t pay', async () => {
  const g = await openGame()
  try {
    const { page } = g
    const KANTO_CAPS = await page.evaluate(() => KANTO_ELITE.map((L) => L.min - L.gap))
    await page.click('#mPlay'); await page.waitForTimeout(800)
    const r = await page.evaluate(() => {
      const v = window.__vvm, top = (T, lv) => { let hi = 0; for (let i = 0; i < 40; i++) hi = Math.max(hi, ...v.deckFor(T, lv).map((m) => m.level)); return hi }
      const out = { capNone: v.trainerCap() }
      out.under = top(HERB, 8)   // below the cap: as before, around your lead
      out.over = [top(HERB, 40), top(BRIAN, 40)]   // far above it: held at the next gym's level
      // Wild ones the same: around your lead below the cap, held at it above.
      const wild = (lv) => { v.party.splice(0, 9, individual(speciesByName('PIKACHU'), lv, Math.random)); let lo = 99, hi = 0; for (let i = 0; i < 40; i++) { const l = v.wildLevel(speciesByName('PIDGEY')); lo = Math.min(lo, l); hi = Math.max(hi, l) } return [lo, hi] }
      out.wildUnder = wild(10); out.wildOver = wild(40)
      v.badges.push(0, 1, 2); out.capMorty = v.trainerCap(); out.overMorty = top(PAUL, 60)
      out.gymAces = GYMS.slice(0, 4).map((L) => L.min - L.gap)   // each gym's cap: `gap` below its ace
      // The Kanto League: all sixteen badges as Champion.
      for (let i = 3; i < 16; i++) v.badges.push(i); v.setLeague({ champion: true })
      out.kanto = [v.trainerCap()]; v.setLeague({ kanto: 2 }); out.kanto.push(v.trainerCap()); v.setLeague({ red: true }); out.kanto.push(v.trainerCap())
      return out
    })
    assert.equal(r.capNone, 10, 'before any badge, the cap is 3 below Falkner\'s ace')
    assert.ok(r.under <= 10, `below the cap, levels still follow your lead (${r.under})`)
    assert.deepEqual(r.over, [r.gymAces[0], r.gymAces[0]], 'a Lv 40 lead meets trainers no higher than the first gym')
    assert.ok(r.wildUnder[0] >= 7 && r.wildUnder[1] <= 10, `wild Pokémon below the cap: up to 3 under your lead (${r.wildUnder})`)
    assert.deepEqual(r.wildOver, [r.gymAces[0], r.gymAces[0]], 'a Lv 40 lead meets wild Pokémon no higher than the first gym')
    assert.equal(r.capMorty, r.gymAces[3]); assert.equal(r.overMorty, r.gymAces[3], 'with three badges, the fourth gym sets the cap')
    assert.deepEqual(r.kanto, [KANTO_CAPS[0], KANTO_CAPS[2], 100], 'in the Kanto League, below the member you\'re on; no cap once Red is beaten')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('wild Pokémon and trainers are set around your team\'s average level, not just your lead', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForFunction(() => window.__vvm?.setHsLive, null, { timeout: 15000 })
    const r = await page.evaluate(() => {
      const v = window.__vvm, mk = (lv) => individual(speciesByName('PIKACHU'), lv, Math.random)
      const range = (f) => { let lo = 99, hi = 0; for (let i = 0; i < 60; i++) { const l = f(); lo = Math.min(lo, l); hi = Math.max(hi, l) } return [lo, hi] }
      // A Lv 10 lead with two Lv 4s behind it: the team's average is 6.
      v.party.splice(0, 9, mk(10), mk(4), mk(4))
      const out = { wild: range(() => v.wildLevel(speciesByName('PIDGEY'))) }
      // A fainted lead still counts toward the average.
      v.party[0].hp = 0; out.wildFainted = range(() => v.wildLevel(speciesByName('PIDGEY')))
      // Part of the Hoenn & Sinnoh update: while it's off, your lead's level as before (the Lv 4 in front, the Lv 10 fainted).
      v.party.splice(0, 9, mk(4), mk(10)); v.party[1].hp = 0
      v.setHsLive(false); out.wildOff = range(() => v.wildLevel(speciesByName('PIDGEY'))); v.setHsLive(true)
      out.wildOn = range(() => v.wildLevel(speciesByName('PIDGEY')))   // on: the average, 7
      return out
    })
    assert.ok(r.wild[0] >= 3 && r.wild[1] <= 6, `wild levels follow the team's average of 6, not the Lv 10 lead (${r.wild})`)
    assert.ok(r.wildFainted[0] >= 3 && r.wildFainted[1] <= 6, `a fainted Pokémon still counts toward the average (${r.wildFainted})`)
    assert.ok(r.wildOff[0] >= 2 && r.wildOff[1] <= 4, `with the Hoenn & Sinnoh update off, wild levels follow your lead (${r.wildOff})`)
    assert.ok(r.wildOn[0] >= 4 && r.wildOn[1] <= 7, `with it on, the team's average (${r.wildOn})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('boxes: an old save fills Box 1 then 2, and you can switch boxes, sort, move one across and deposit', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.waitForTimeout(600)
    await page.evaluate(() => {
      const mk = (n, lv) => { const m = individual(speciesByName(n), lv, Math.random); m.hp = m.stats.hp; learn(m); return m }
      const names = ['PIDGEY', 'RATTATA', 'ZUBAT', 'GEODUDE', 'ODDISH', 'MAGIKARP', 'ABRA', 'EEVEE']
      const party = names.slice(0, 6).map((n) => mk(n, 20))
      const box = Array.from({ length: 40 }, (_, i) => mk(names[i % names.length], 5 + (i * 7) % 40))   // a save from before boxes: no boxNo
      localStorage.setItem('vvm-save', JSON.stringify({ v: 1, at: Date.now(), party, box, bag: {}, wallet: 5, badges: [], champion: false, eliteStep: 0, gifted: true, roam: {}, weekShift: 0, reports: {} }))
    })
    await page.click('#mPlay')
    await page.waitForFunction(() => window.__vvm?.party?.length === 6, null, { timeout: 10000 })
    await page.waitForTimeout(800)
    const open = async () => { await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBox').click() }); await page.waitForSelector('#sheet.open .boxnav') }
    const shown = () => page.evaluate(() => ({
      title: document.querySelector('.boxnav b').textContent, count: document.querySelector('.boxnav span').textContent,
      rows: document.querySelectorAll('#sheetBody .boxrow').length - window.__vvm.party.length,
      levels: [...document.querySelectorAll('#sheetBody .boxrow')].slice(window.__vvm.party.length).map((r) => +r.querySelector('.nm span').textContent.match(/Lv (\d+)/)[1]),
      tabs: [...document.querySelectorAll('.boxtabs button')].map((b) => b.querySelector('i').textContent),
    }))
    await open()
    let r = await shown()
    assert.deepEqual([r.title, r.count, r.rows], ['BOX 1', '30/30', 30], 'the first 30 fill Box 1')
    assert.deepEqual(r.tabs, ['30', '10', '0', '0', '0', '0', '0', '0'], 'eight boxes; the other 10 went to Box 2')
    await page.click('[data-boxgo="1"]'); r = await shown()
    assert.deepEqual([r.title, r.rows], ['BOX 2', 10])
    await page.click('[data-boxsort="level"]'); r = await shown()
    assert.deepEqual(r.levels, [...r.levels].sort((a, b) => b - a), 'sorted by level, highest first')
    // A Pokémon's page: move it to Box 5.
    await page.evaluate(() => document.querySelectorAll('#sheetBody .boxrow .boxmon')[window.__vvm.party.length].click())
    await page.click('[data-moveto="4"]')
    assert.match(await page.textContent('#sheetBody .toast'), /moved to BOX 5/)
    await page.click('[data-back]'); r = await shown()
    assert.deepEqual([r.title, r.rows, r.tabs[4]], ['BOX 2', 9, '1'])
    await page.click('[data-boxto="4"]'); r = await shown()
    assert.deepEqual([r.title, r.rows], ['BOX 5', 1], 'a tab jumps straight to its box')
    // Deposit from the party: into the box being looked at.
    await page.click('[data-deposit="5"]')
    assert.match(await page.textContent('#sheetBody .toast'), /went to BOX 5/); r = await shown()
    assert.equal(r.rows, 2)
    // Box 1 is full: a deposit there goes to the next box with room.
    await page.click('[data-boxto="0"]'); await page.click('[data-deposit="4"]')
    assert.match(await page.textContent('#sheetBody .toast'), /went to BOX 2/)
    const saved = await page.evaluate(() => { window.__saveNow(); const s = JSON.parse(localStorage.getItem('vvm-save')); return { at: s.boxAt, sort: s.boxSort, nos: s.box.map((m) => m.boxNo) } })
    assert.equal(saved.sort, 'level'); assert.equal(saved.at, 1)
    assert.deepEqual([0, 1, 4].map((b) => saved.nos.filter((n) => n === b).length), [30, 10, 2], 'each Pokémon\'s box is in the save')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('played, the sound log keeps only its recent end, so it never grows for as long as the game is open', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const n = await page.evaluate(() => { for (let i = 0; i < 5000; i++) Sound.sfx('click'); return window.__audioLog.length })
    assert.ok(n <= 3000, `${n} entries`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the wild pool turns over at midnight on Monday in Seattle, and its countdown points there', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const at = async (iso) => { await page.clock.setFixedTime(new Date(iso)); return page.evaluate(() => ({ week: window.__vvm.thisWeek(), next: window.__vvm.nextRotation() })) }
    // 1 Nov 2026 is a Sunday, after the clocks went back: Seattle is UTC-8.
    const sunAfternoon = await at('2026-11-01T23:30:00Z')   // Sunday 3:30 pm in Seattle: Monday already in UTC
    const sunLate = await at('2026-11-02T07:59:00Z')        // Sunday 11:59 pm
    const monEarly = await at('2026-11-02T08:01:00Z')       // Monday 12:01 am
    const monLater = await at('2026-11-02T18:00:00Z')       // Monday 10 am: this morning stays this week
    assert.equal(sunAfternoon.week, sunLate.week, 'Sunday afternoon in Seattle is still last week (it used to turn over here, at midnight UTC)')
    assert.equal(monEarly.week, sunLate.week + 1, 'it turns over at midnight on Monday in Seattle')
    assert.equal(monLater.week, monEarly.week, 'and stays turned over through Monday')
    assert.ok(Math.abs(sunLate.next - 60e3) < 2000, `the countdown points at that midnight (${sunLate.next} ms to go at 11:59 pm)`)
    assert.ok(monEarly.next > 6.9 * 864e5, 'and then a week on')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('every everyday trainer and scalper has their own lines: eight intros, eight outros and five gloats or more, none another trainer also says', async () => {
  const g = await openGame()
  try {
    await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(() => {
      const said = new Map(), repeats = [], short = []
      const norm = (l) => l.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim()
      for (const T of SCALPERS) {
        if (!(T.intro?.length >= 8 && T.outro?.length >= 8 && T.gloat?.length >= 5)) short.push(T.short)
        const lines = [...T.intro, ...T.outro, ...T.gloat, ...(SOLO_DOUBLE[T.short] ?? [])].flat().concat(TEAM_UP[T.short] ?? [])
        for (const l of lines) { const k = norm(l); if (said.has(k) && said.get(k) !== T.short) repeats.push(`${T.short}: "${l}" (also ${said.get(k)})`); said.set(k, T.short) }
      }
      return { short, repeats }
    })
    assert.deepEqual(r.short, [], 'every trainer has at least 8 intros, 8 outros and 5 gloats')
    assert.deepEqual(r.repeats, [], 'no line is shared between two trainers')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('everyday trainers grow up with you: evolved teams late, their earliest stages retired, three or four Pokémon', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const r = await page.evaluate(() => {
      const v = window.__vvm, at = (lv) => { const m = individual(speciesByName('CHARMANDER'), lv, Math.random); m.hp = m.stats.hp; v.party.splice(0, 9, m); v.badges.splice(0, 99, ...Array.from({ length: 16 }, (_, i) => i)) }
      const out = {}
      for (const lv of [10, 35, 60]) {
        at(lv)
        out[lv] = v.SCALPERS.map((T) => { const decks = Array.from({ length: 12 }, () => v.deckFor(T, lv)); return { who: T.short, sizes: [...new Set(decks.map((d) => d.length))], names: [...new Set(decks.flat().map((m) => m.name))], missing: decks.flat().filter((m) => !m?.stats).length } })
      }
      // A trainer's decks come from all three of their pools: Rose, 60 decks at Lv 35, brings Pokémon only her alternates have.
      at(35); const rose = v.SCALPERS.find((T) => T.short === 'ROSE'), seen = new Set(Array.from({ length: 60 }, () => v.deckFor(rose, 35).pool))
      out.pools = [...seen].sort()
      return out
    })
    assert.deepEqual(r.pools, [0, 1, 2], 'decks come from the main pool and both alternates')
    for (const t of r[10]) assert.ok(t.sizes.every((n) => n === 2 || n === 3), `${t.who} at Lv 10 brings two or three (${t.sizes})`)
    for (const t of r[60]) {
      assert.ok(t.sizes.every((n) => n === 3 || n === 4), `${t.who} at Lv 60 brings three or four (${t.sizes})`)
      assert.equal(t.missing, 0)
    }
    const late = Object.fromEntries(r[60].map((t) => [t.who, t.names]))
    assert.ok(!late.ROSE.includes('SKITTY') && !late.TYLER.includes('PIKACHU') && !late.DEREK.includes('PATRAT'), 'the earliest stages have retired by Lv 60')
    assert.ok(late.TYLER.includes('ELECTIVIRE') || late.TYLER.includes('JOLTEON') || late.TYLER.includes('RAICHU'), `Tyler's late team is evolved: ${late.TYLER}`)
    assert.ok(late.MARCUS.includes('MACHAMP') || late.MARCUS.includes('ARCANINE'), `Marcus's: ${late.MARCUS}`)
    assert.ok(!r[10].find((t) => t.who === 'DEREK').names.includes('PORYGON-Z'), 'and none of it turns up early')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('gym rematches: every leader comes back fully evolved, at your level', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const r = await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARMANDER'), 60, Math.random); m.hp = m.stats.hp; v.party.splice(0, 9, m)
      return GYMS.map((L) => ({ who: L.short, before: L.team, after: v.rematchTeam(L).map((x) => `${x.name} ${x.level}`), ok: v.rematchTeam(L).every((x) => x.stats && ART[x.id]) }))
    })
    for (const t of r) {
      assert.ok(t.ok, `${t.who}'s rematch team is real species with sprites`)
      assert.equal(+t.after.at(-1).split(' ').at(-1), 62, `${t.who}'s ace is two above your best (${t.after})`)
    }
    const falkner = r.find((t) => t.who === 'FALKNER').after.map((x) => x.split(' ')[0])
    assert.ok(!falkner.includes('PIDGEY') && falkner.some((n) => n === 'PIDGEOT' || n === 'NOCTOWL'), `Falkner's birds have evolved: ${falkner}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn & Sinnoh gym leader rematches: on the machine in Hoenn & Sinnoh only, once beaten, at the cap there', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const r = await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARMANDER'), 60, Math.random); m.hp = m.stats.hp; v.party.splice(0, 9, m)
      const ids = v.rematchFoes().filter((f) => f.hs).map((f) => f.id)
      const locked = () => Object.fromEntries(['rematch_gym_16', 'rematch_gym_17', 'rematch_gym_0'].map((k) => [k, v.supLocked(k)]))
      v.badges.push(0); v.setHsStarted(true)
      const kj = locked()                                   // in Kanto & Johto: no Hoenn ticket, even once Roxanne's beaten
      v.hsBadges.push(16); const kjBeaten = locked()
      v.setRegion('hs'); const hs = locked()                // in Hoenn & Sinnoh: Roxanne's (beaten), not Brawly's (not yet)
      const cap = v.hsCap(), team = v.rematchTeam(HS_GYMS[0]).map((x) => x.level)
      v.setHsLive(false); const off = { foes: v.rematchFoes().filter((f) => f.hs).length, locked: v.supLocked('rematch_gym_16') }
      return { ids, kj, kjBeaten, hs, cap, ace: Math.max(...team), off, talk: HS_GYMS.every((L) => REMATCH_TALK['gym_' + L.gym]?.intro?.length && REMATCH_TALK['gym_' + L.gym].outro.length && REMATCH_TALK['gym_' + L.gym].gloat.length) }
    })
    assert.deepEqual(r.ids, Array.from({ length: 16 }, (_, i) => `gym_${16 + i}`), 'a ticket for each of the 16 Hoenn and Sinnoh Gym Leaders')
    assert.ok(r.talk, 'each has their own rematch words')
    assert.deepEqual(r.kj, { rematch_gym_16: true, rematch_gym_17: true, rematch_gym_0: false }, 'Kanto & Johto\'s machine: Falkner\'s, not Roxanne\'s')
    assert.equal(r.kjBeaten.rematch_gym_16, true, 'not even once Roxanne\'s beaten: Hoenn and Sinnoh\'s are sold there only')
    assert.deepEqual(r.hs, { rematch_gym_16: false, rematch_gym_17: true, rematch_gym_0: false }, 'Hoenn & Sinnoh\'s machine: Roxanne\'s once beaten, not Brawly\'s')
    assert.ok(r.ace <= r.cap, `Roxanne's rematch ace is at most the level cap there (${r.ace}, cap ${r.cap})`)
    assert.deepEqual(r.off, { foes: 0, locked: true }, 'with the update off, none at all')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('double battles: every pair is two you can beat, three each at their strongest, a ticket the server knows', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const r = await page.evaluate(() => PAIRS.map((P) => {
      const A = pairMember(P.a), B = pairMember(P.b), words = PAIR_TALK[P.id]
      const teams = [A, B].map((T) => pairTeam(pairSide(T, P), 60, Math.random))
      const best = (n) => Object.values(speciesByName(n).base).reduce((a, b) => a + b, 0)
      return {
        id: P.id, ok: !!(A && B), name: A && B && pairName(A, B), milestones: [P.a, P.b].map(pairMilestone),
        talk: !!words && ['intro', 'outro', 'gloat'].every((k) => words[k]?.length === 2 && words[k].every((l) => typeof l === 'string' && l.length)),
        art: [A, B].every((T) => T && ART[T.vs] && ART[T.face] && ART[T.down] && ART[T.faceDown]),
        focus: [A, B].every((T) => VS_FOCUS[(ART[T.vs] ?? '').split('/').pop().replace(/^gym-|-vs\.jpg$/g, '')] != null),
        teams: teams.map((t) => t.map((m) => ({ name: m.name, level: m.level, sprite: !!ART[m.id], ivs: Object.values(m.ivs).every((v) => v === 31), bst: best(m.name) }))),
        // A member's ace (last) is their strongest; nothing still to evolve.
        final: teams.flat().every((m) => finalForm(m.name) === m.name),
      }
    }))
    assert.equal(r.length, 30, 'thirty pairs')
    assert.equal(new Set(r.map((p) => p.id)).size, 30, 'each once')
    for (const p of r) {
      assert.ok(p.ok, `${p.id}: both members are in the game`)
      assert.ok(p.talk, `${p.id}: an intro, an outro and a gloat for each`)
      assert.ok(p.art, `${p.id}: both have their VS, face and post-battle art`)
      assert.ok(p.focus, `${p.id}: and where their heads are in it, so the VS centres them (VS_FOCUS)`)
      for (const t of p.teams) {
        assert.equal(t.length, 3, `${p.id}: three each (${t.map((m) => m.name)})`)
        assert.ok(t.every((m) => m.sprite && m.ivs), `${p.id}: real species, every IV 31`)
        assert.ok(t[2].bst >= t[0].bst && t[2].bst >= t[1].bst, `${p.id}: the ace is the strongest (${t.map((m) => `${m.name} ${m.bst}`)})`)
        assert.ok(t[2].level >= t[0].level, `${p.id}: the ace comes in highest`)
      }
      assert.ok(p.final, `${p.id}: fully evolved`)
    }
    assert.ok(r.find((p) => p.id === 'tateliza_juan').name === 'TATE&LIZA AND JUAN' && r.find((p) => p.id === 'brock_misty').name === 'BROCK & MISTY')
    assert.ok(r.some((p) => p.id === 'alex_red'), 'Alex and Red, together')
    // The migration (v109) has a ticket for each pair, needing exactly these two battles.
    const sql = ['v109_double_battles.sql', 'v111_hoenn_sinnoh_double_battles.sql'].map((f) => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), 'utf8')).join('\n')
    // v111 lists every pair's milestones again (it redefines double_milestones): the last listing of each counts.
    const rows = Object.fromEntries([...sql.matchAll(/\('double_(\w+)', '([a-z]+:[A-Z0-9]+)', '([a-z]+:[A-Z0-9]+)'\)/g)].map((m) => [m[1], [m[2], m[3]]]))
    const supplies = [...new Set([...sql.matchAll(/\('double_(\w+)', 'item'/g)].map((m) => m[1]))]
    assert.deepEqual(Object.keys(rows).sort(), r.map((p) => p.id).sort(), 'a milestone row for each pair')
    assert.deepEqual(supplies.sort(), r.map((p) => p.id).sort(), 'a supply for each pair')
    for (const p of r) assert.deepEqual(rows[p.id], p.milestones, `${p.id}: the server checks the same two battles`)
    // Your level and theirs: above it at Lv 60, nearer it while a party is still evolving, and at the cap they hit as hard as the level they'd be.
    const lv = await page.evaluate(() => {
      const P = PAIRS.find((x) => x.id === 'brock_misty'), T = pairSide(pairMember('gym_8'), P)
      const at = (l) => pairTeam(T, l, Math.random).map((m) => m.level), capped = pairTeam(T, 100, Math.random).at(-1)
      const plain = individual(speciesByName(capped.name), 100, Math.random); for (const k of STAT_KEYS) plain.ivs[k] = 31; plain.nature = capped.nature
      return { at60: at(60), at20: at(20), cap: capped.level, atk: capped.stats.atk, plainAtk: statsAt(plain, 100).atk }
    })
    assert.ok(lv.at60.every((l) => l > 60) && lv.at60[2] > lv.at60[0], `above your Lv 60 best, the ace highest (${lv.at60})`)
    assert.ok(lv.at20.every((l) => l <= 22), `nearer your level at Lv 20 (${lv.at20})`)
    assert.equal(lv.cap, 100, 'never past Lv 100'); assert.ok(lv.atk > lv.plainAtk * 1.1, `but stronger than a plain Lv 100 (${lv.atk} vs ${lv.plainAtk})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('double battles: a pair picks attacks to finish what the partner started, and Surf only beside a Pokémon it won\'t hurt much', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const r = await page.evaluate(() => {
      // Middling IVs and nature for all (random ones failed this now and then, an unlucky Gyarados against lucky Arcanine).
      const mk = (n, lv = 60) => { const m = individual(speciesByName(n), lv, () => 0.5); m.hp = m.stats.hp; return m }
      const surf = { ...MOVEDEX.SURF, name: 'SURF', kind: 'strike' }, tackle = { ...MOVEDEX.TACKLE, name: 'TACKLE', kind: 'strike' }
      const user = mk('GYARADOS'), a = mk('ARCANINE'), b = mk('ARCANINE')
      // Surf hits both of yours (SPREAD): worth it beside a Water type, not beside a Fire type it would hurt.
      const n = 400, pick = (partner) => { let spread = 0; for (let i = 0; i < n; i++) spread += duoSmartPick(user, [surf, tackle], [a, b], partner).mv.name === 'SURF' ? 1 : 0; return spread / n }
      const besideWater = pick(mk('LAPRAS')), besideFire = pick(mk('CHARIZARD'))
      // A knockout in reach: the hurt one, not the healthy one.
      const hurt = mk('ARCANINE'), well = mk('ARCANINE'); hurt.hp = 5
      let finish = 0; for (let i = 0; i < n; i++) finish += duoSmartPick(user, [tackle], [well, hurt], null).target === hurt ? 1 : 0
      return { besideWater, besideFire, finish: finish / n }
    })
    assert.ok(r.besideWater > 0.7, `Surf beside a Water type (${r.besideWater})`)
    assert.ok(r.besideFire < 0.3, `not beside a Fire type it would hurt (${r.besideFire})`)
    assert.ok(r.finish > 0.7, `finishes off the hurt one (${r.finish})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the daily challenge: one theme a day (a type, or a stat), the same all day, four fully evolved Pokémon that fit it', async () => {
  const g = await openGame()
  try {
    const { page } = g
    await page.click('#mPlay'); await page.waitForTimeout(500)
    const r = await page.evaluate(() => {
      const v = window.__vvm, days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10))
      const cs = days.map((d) => v.dailyChallenge(d))
      // A stat day's team: from the 16 fully evolved species with the most of that stat.
      const BASE = { atk: 'attack', def: 'defense', spa: 'special-attack', spd: 'special-defense', spe: 'speed', hp: 'hp' }
      const top = (st) => { const all = [...new Set([...DATA.wild, ...DATA.trainer].map((x) => v.finalForm(x.name)))].map(speciesByName).filter((x) => x && ART[x.id] && !LEGENDS.includes(x.name) && !['MEWTWO', 'RAIKOU', 'ENTEI', 'SUICUNE'].includes(x.name)).map((x) => x.base[BASE[st]]).sort((a, b) => b - a); return all[15] }
      const fits = (c, n) => { const sp = speciesByName(n); return sp && v.finalForm(n) === n && (c.kind === 'stat' ? sp.base[BASE[c.stat]] >= top(c.stat) : sp.types.includes(c.type)) }
      return { same: JSON.stringify(v.dailyChallenge('2026-11-02')) === JSON.stringify(v.dailyChallenge('2026-11-02')),
        types: [...new Set(cs.filter((c) => c.kind === 'type').map((c) => c.type))].length,
        stats: [...new Set(cs.filter((c) => c.kind === 'stat').map((c) => c.stat))].length,
        statDays: cs.filter((c) => c.kind === 'stat').length,
        labels: cs.every((c) => (c.kind === 'stat' ? /^HIGH (ATTACK|DEFENSE|SP\. ATK|SP\. DEF|SPEED|HP)$/ : /^[A-Z]+ TYPES$/).test(c.label)),
        bad: cs.flatMap((c) => c.team.filter((n) => !fits(c, n)).map((n) => `${c.day} ${c.label}: ${n}`)),
        sizes: [...new Set(cs.map((c) => new Set(c.team).size))], who: cs.every((c) => c.who?.vs) }
    })
    assert.ok(r.same, 'the same challenge all day')
    assert.ok(r.types >= 8, `it changes from day to day (${r.types} types in 60 days)`)
    assert.ok(r.statDays >= 12 && r.statDays <= 30 && r.stats >= 5, `about a third of days are a stat (${r.statDays} of 60, ${r.stats} stats)`)
    assert.ok(r.labels, 'each named for the bar')
    assert.deepEqual(r.bad, [], 'every Pokémon fits the day (its type, or among the 16 with the most of its stat), and is fully evolved')
    assert.deepEqual(r.sizes, [4], 'four different ones to draw from'); assert.ok(r.who)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Ditto keeps Transform equipped as it levels', async () => {
  const g = await openGame()
  try {
    const r = await g.page.evaluate(() => [5, 20, 40, 70].map((lv) => { const m = individual(speciesByName('DITTO'), lv, Math.random); learn(m); return { lv, moves: m.moves, n: m.moves.length } }))
    for (const x of r) { assert.ok(x.moves.includes('TRANSFORM'), `Lv ${x.lv}: ${x.moves}`); assert.ok(x.n <= 4) }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('names: Nidoran\'s ♀ and ♂ are in the game font and sit on the line', async () => {
  const g = await openGame()
  try {
    const r = await g.page.evaluate(async () => {
      await document.fonts.load('20px Pix', '♀♂N'); await document.fonts.ready
      const ctx = document.createElement('canvas').getContext('2d'); ctx.font = '20px Pix'
      const m = (s) => { const x = ctx.measureText(s); return { below: x.actualBoundingBoxDescent, above: x.actualBoundingBoxAscent } }
      return { f: m('♀'), m: m('♂'), N: m('N') }
    })
    for (const k of ['f', 'm']) {
      assert.ok(r[k].below <= 0.5, `${k === 'f' ? '♀' : '♂'} doesn't drop below the baseline (${r[k].below})`)
      assert.ok(Math.abs(r[k].above - r.N.above) <= 1, `${k === 'f' ? '♀' : '♂'} is as tall as the capitals (${r[k].above} vs ${r.N.above})`)
    }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('play: the tutorial, then wild battles with new moves, then a save', { skip: quick }, async () => {
  const g = await openGame()
  try {
    await g.bot.finishTutorial()
    assert.ok(g.log.some((l) => /VVM is free/.test(l)), 'finished the tutorial')
    // A sturdier lead that knows status and input moves, with free PP so the bot can use them.
    await g.page.evaluate(() => {
      for (const t of [MOVEDEX, SUPPORT]) for (const k in t) t[k].cost = 0
      const m = window.__vvm.party[0]; m.level = 30; m.stats = statsAt(m, 30); m.hp = m.stats.hp
      m.moves = ['SCRATCH', 'TOXIC', 'DOUBLE KICK', 'CROSS CHOP']; m.learned = [...new Set([...m.learned, ...m.moves])]
    })
    g.bot.want = ['TOXIC', 'CROSS CHOP', 'DOUBLE KICK', 'SCRATCH']
    assert.ok(await g.bot.encounter('wild'), 'a wild battle started')
    assert.ok(g.log.some((l) => /used/.test(l)), 'moves were used')
    assert.deepEqual(g.log.filter((l) => l.startsWith('BUG')), [], 'only the dialogue shows while an attack is announced')

    // A save made mid-Transform keeps the Pokémon as it really is.
    const saved = await g.page.evaluate(() => {
      const m = window.__vvm.party[0], realId = m.id
      m.form = { id: m.id, types: m.types, stats: m.stats, moves: m.moves }; m.id = 132; m.types = ['normal']
      window.__saveNow()
      const key = Object.keys(localStorage).find((k) => k.startsWith('vvm-save'))
      const s = JSON.parse(localStorage.getItem(key)).party[0]
      Object.assign(m, { id: m.form.id, types: m.form.types }); delete m.form
      return { realId, savedId: s.id, hasForm: 'form' in s }
    })
    assert.equal(saved.savedId, saved.realId); assert.equal(saved.hasForm, false)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('shiny Pokémon: every shiny sprite loads, and shininess survives evolution and the save', async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForTimeout(800)
    const r = await g.page.evaluate(async () => {
      const img = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = src })
      const broken = []
      for (const id of SHINY_IDS) for (const k of ['s' + id, 's' + id + 'b']) if (!(await img(ART[k]))) broken.push(k)
      // Every wild species (Kanto and Johto's, Hoenn and Sinnoh's), and everything it evolves into by level, stone or trade, has its shiny.
      const evos = DATA.evos ?? {}, reach = new Set([...DATA.wild.map((w) => w.name), ...HOENN_SINNOH_WILD]), q = [...reach]
      while (q.length) { const n = q.pop(); for (const e of [...(evos[n] ?? []), ...(EVO_HOW[n] ?? [])]) if (e.to && !reach.has(e.to)) { reach.add(e.to); q.push(e.to) } }
      const uncovered = [...reach].filter((n) => !SHINY_IDS.has(speciesByName(n).id))
      const m = individual(speciesByName('PIDGEY'), 18, Math.random); m.shiny = true
      const before = spr(m), back = spr(m, true)
      evolveInto(m, 'PIDGEOTTO')
      const plain = individual(speciesByName('PIDGEY'), 5, Math.random)
      // A Hoenn one, and a shiny Murkrow through the Dusk Stone into Sinnoh's Honchkrow.
      const zig = individual(speciesByName('ZIGZAGOON'), 10, Math.random); zig.shiny = true
      const crow = individual(speciesByName('MURKROW'), 30, Math.random); crow.shiny = true; evolveInto(crow, 'HONCHKROW')
      return { broken, uncovered, n: SHINY_IDS.size, before, back, after: spr(m), kept: JSON.parse(JSON.stringify(m)).shiny, plain: spr(plain), zig: spr(zig), crow: spr(crow, true) }
    })
    assert.deepEqual(r.broken, [], 'every shiny sprite loads')
    assert.deepEqual(r.uncovered, [], 'every Pokémon you can meet wild, or evolve one into, has a shiny')
    assert.ok(r.n >= 200, `${r.n} shiny species`)
    assert.equal(r.before, '/rpg/a/shiny/16.gif'); assert.equal(r.back, '/rpg/a/shiny/16-back.gif')
    assert.equal(r.after, '/rpg/a/shiny/17.gif', 'still shiny after evolving'); assert.equal(r.kept, true, 'and in the save')
    assert.equal(r.zig, '/rpg/a/shiny/263.gif', 'Hoenn and Sinnoh ones have theirs'); assert.equal(r.crow, '/rpg/a/shiny/430-back.gif', 'and keep it through a stone')
    assert.equal(r.plain, '/rpg/a/16.gif', 'an ordinary one keeps its usual sprite')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})


test("the Hoenn & Sinnoh update's switch: off, none of it (the region, the tactics, the new trainers, Pokémon and moves); on, all of it", async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForFunction(() => window.__vvm?.setHsLive, null, { timeout: 15000 })
    const r = await g.page.evaluate(() => {
      const v = window.__vvm, out = { on: {}, off: {} }
      const old = [...new Map([...DATA.starters, ...DATA.wild, ...DATA.trainer, ...DATA.forms].filter((s) => !v.HS_NEW_SPECIES.has(s.name)).map((s) => [s.name, s])).values()]
      const probe = (k) => {
        const grovyle = individual(speciesByName('GROVYLE'), 60, Math.random)
        const punchy = individual(speciesByName('MACHOKE'), 40, Math.random)
        // Every evolution into one of the update's species from one that was already in the game: Yanma's (knowing
        // Ancient Power), Gligar's and Sneasel's (full Bond at night), and by level or item from any other.
        const evos = new Set(), night = timeOfDay() === 'night'
        for (const sp of old) {
          for (let pick = 0; pick < (DATA.evos?.[sp.name]?.length ?? 0); pick++) { const m = individual(sp, 100, Math.random); m.evoPick = pick; const e = evoDue(m); if (e) evos.add(e.to) }
          for (const rule of EVO_HOW[sp.name] ?? []) {
            const m = individual(sp, 60, Math.random); m.bond = 100; if (rule.move) learn(m).learned.push(rule.move)
            if (rule.item) { const e = evoByItem(m, rule.item, { [rule.item]: 1, [rule.needs]: 1 }); if (e.rule) evos.add(e.rule.to) }
            else if (!rule.time || (rule.time === 'night') === night) { const e = evoDue(m); if (e) evos.add(e.to) }
          }
        }
        out[k] = {
          live: v.hsLive, notactics: document.body.classList.contains('notactics'),
          leafBlade: levelMoves(grovyle).some(([, n]) => n === 'LEAF BLADE'),
          newDiscs: v.discPool().filter((n) => v.HS_NEW_MOVES.has(n)).length, icePunch: canLearnDisc(punchy, 'ICE PUNCH'),
          newCrew: NEW_CREW.some((T) => v.crewLive(T)) || v.crewLive(MALIK), rose: v.crewLive(ROSE),
          newEvos: [...evos].filter((n) => v.HS_NEW_SPECIES.has(n)).length,
          perfect: takenOf({ r: 'parry', perfect: true }), heavy: heavyRoll({ power: 120 }, { hard: true }, () => 0, true), guard: guardCost({ r: 'parry', perfect: false }),
          stun: stunFromStrike('PERFECT', 2, 'BRICK BREAK') + stunFromDefend({ r: 'parry', perfect: true }),
          tips: Object.keys(tutorialTips()).filter((t) => TACTIC_TIPS.includes(t)).length,
          region: v.region,
          weather: ['SANDSTORM', 'HAIL'].filter((n) => v.discPool().includes(n) || canLearnDisc(individual(speciesByName('GOLEM'), 40, Math.random), n)).length,
          tyranitar: foeStatusMove(individual(speciesByName('TYRANITAR'), 60, Math.random), () => 0, false),
        }
      }
      // A save in Hoenn & Sinnoh, with the update on; then off (as a member's machine answers), then on again.
      v.setFame({ at: Date.now(), team: [] }); v.setHsStarted(true); v.setRegion('hs')
      probe('on'); v.setHsLive(false); probe('off')
      // Held items and ghost teams, off: no foe or Pokémon holds anything, no HELD pocket, no ghosts at the machine, and a
      // badge won now is owed its Gym Leader's item, handed over once the update is live.
      v.setTutorialDone(true); if (!v.party.length) v.party.push(individual(speciesByName('PIKACHU'), 30, Math.random))
      v.setGhostList([{ key: 'g1', name: 'GHOSTY', team: [v.ghostOf(individual(speciesByName('GENGAR'), 30, Math.random))] }])
      const foes = [individual(speciesByName('ONIX'), 30, Math.random), individual(speciesByName('STEELIX'), 40, Math.random)]
      giveFoeItems({ hard: true, type: 'steel' }, foes)
      v.party[0].item = 'leftovers'
      v.badges.push(0)   // Falkner's: SHARP BEAK
      v.catchUpHolds()
      out.offItems = { foes: foes.filter((m) => m.item).length, held: !!heldOf(v.party[0]), tab: /data-tab="held"/.test(v.bagList()), ghost: !!v.ghostDue(true), beak: v.bag.sharpbeak ?? 0 }
      v.setHsLive(true); out.back = v.hsLive
      giveFoeItems({ hard: true, type: 'steel' }, foes)
      out.onItems = { foes: foes.filter((m) => m.item).length, held: !!heldOf(v.party[0]), tab: /data-tab="held"/.test(v.bagList()), ghost: !!v.ghostDue(true), beak: v.bag.sharpbeak ?? 0, owed: v.heldFor.includes(0) }
      delete v.party[0].item
      return out
    })
    assert.equal(r.on.live, true, 'outside the app (and for admins) it is on')
    assert.ok(r.on.leafBlade && r.on.newDiscs > 0 && r.on.icePunch && r.on.newCrew && r.on.newEvos > 0 && r.on.tips === 5, `on: the new moves, discs, trainers and evolutions (${JSON.stringify(r.on)})`)
    assert.deepEqual([r.on.perfect, r.on.heavy, r.on.guard > 0, r.on.stun > 0, r.on.notactics, r.on.region], [0.1, true, true, true, false, 'hs'], 'on: the battle tactics, and the save stays in Hoenn & Sinnoh')
    assert.deepEqual(r.off, { live: false, notactics: true, leafBlade: false, newDiscs: 0, icePunch: false, newCrew: false, rose: true, newEvos: 0, perfect: 0, heavy: false, guard: 0, stun: 0, tips: 0, region: 'kj', weather: 0, tyranitar: r.off.tyranitar },
      'off: no new moves (by level or disc), trainers, evolutions or tactics (a PERFECT parry blocks it all), and back in Kanto & Johto')
    assert.notEqual(r.off.tyranitar, 'SANDSTORM', 'off: Tyranitar doesn\'t whip up a sandstorm'); assert.equal(r.on.tyranitar, 'SANDSTORM', 'on: it does')
    assert.equal(r.on.weather, 2, 'on: Sandstorm and Hail discs')
    assert.equal(r.back, true)
    assert.deepEqual(r.offItems, { foes: 0, held: false, tab: false, ghost: false, beak: 0 }, 'off: no held items anywhere, no HELD pocket, no ghost teams, and no Gym Leader\'s item yet')
    assert.deepEqual(r.onItems, { foes: 1, held: true, tab: true, ghost: true, beak: 1, owed: true }, 'on again: the ace holds its item, the HELD pocket and ghosts are back, and the owed SHARP BEAK is handed over')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('abilities and type immunities (the Hoenn & Sinnoh update): each species has one, with what it does, they change hits and statuses as they should, and the switch hides them', async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForFunction(() => window.__vvm?.setHsLive, null, { timeout: 15000 })
    const r = await g.page.evaluate(() => {
      const mk = (n, hpShare = 1) => { const m = individual(speciesByName(n), 50, () => 0.5); m.hp = Math.ceil(m.stats.hp * hpShare); return m }
      const first = (a) => ABILITY_SPECIES[a].split(', ')[0]
      const eq = { name: 'EARTHQUAKE', ...MOVEDEX.EARTHQUAKE }, fire = { name: 'EMBER', ...MOVEDEX.EMBER }
      const out = {
        unknown: Object.keys(ABILITY_OF).filter((n) => !speciesByName(n)),
        noText: [...new Set(Object.values(ABILITY_OF))].filter((a) => !ABILITY_TEXT[a]),
        covered: giftable().filter((s) => ABILITY_OF[s.name]).length / giftable().length,
        gyarados: abilityOf(mk('GYARADOS')), gengar: abilityOf(mk('GENGAR')),
        levitate: abilityHit(mk('TYRANITAR'), mk('BRONZOR'), eq).eff,
        moldBreaker: abilityHit(mk('RAMPARDOS'), mk('BRONZOR'), eq).eff,
        thickFat: abilityHit(mk('CHARIZARD'), mk(first('THICK FAT')), fire).mult,
        blazeFull: abilityHit(mk('CHARIZARD'), mk('SNORLAX'), fire).mult, blazeLow: abilityHit(mk('CHARIZARD', 0.3), mk('SNORLAX'), fire).mult,
        limber: canTake(mk(first('LIMBER')), 'par'),
        sandVeil: weatherChip('sand', mk(first('SAND VEIL'))) === 0 || WEATHER_SAFE.sand.some((t) => mk(first('SAND VEIL')).types.includes(t)),
        row: abilityRow(mk('GYARADOS')), immune: soften(gameMult('ground', ['flying'])),
      }
      window.__vvm.setHsLive(false)
      Object.assign(out, { offImmune: soften(gameMult('ground', ['flying'])), offAbility: abilityOf(mk('GYARADOS')), offLevitate: abilityHit(mk('TYRANITAR'), mk('BRONZOR'), eq).eff, offRow: abilityRow(mk('GYARADOS')) })
      window.__vvm.setHsLive(true)
      return out
    })
    assert.deepEqual(r.unknown, [], 'every species with an ability is in the game')
    assert.deepEqual(r.noText, [], 'every ability says what it does')
    assert.ok(r.covered > 0.85, `most species have one (${Math.round(r.covered * 100)}%)`)
    assert.equal(r.gyarados, 'INTIMIDATE'); assert.equal(r.gengar, 'LEVITATE', "Gengar's Gen 3/4 ability")
    assert.equal(r.levitate, 0, 'Levitate takes Ground in')
    assert.equal(r.immune, 0, 'an immunity is a real one'); assert.equal(r.offImmune, 0.5, 'off: half, as before')
    assert.ok(r.moldBreaker > 0, 'Mold Breaker hits through it')
    assert.equal(r.thickFat, 0.5); assert.equal(r.blazeFull, 1); assert.equal(r.blazeLow, 1.5)
    assert.equal(r.limber, false, "Limber can't be paralyzed"); assert.ok(r.sandVeil, "Sand Veil isn't hurt by a sandstorm")
    assert.match(r.row, /INTIMIDATE/, 'the stats page shows it')
    assert.equal(r.offAbility, null, 'off: no abilities'); assert.ok(r.offLevitate > 0, 'off: Levitate does nothing'); assert.equal(r.offRow, '')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('ghost teams: a ghost carries a Pokémon\'s level, IVs, nature and equipped moves, and comes back as the same Pokémon', async () => {
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForFunction(() => window.__vvm?.ghostOf)
    const r = await g.page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('GENGAR'), 42, Math.random); learnAtLevel(m)
      const gh = v.ghostOf(m), back = v.ghostMon(gh), bad = v.ghostMon({ id: 99999, name: 'NOPE', level: 5 })
      return { gh, same: JSON.stringify(back.stats) === JSON.stringify(m.stats), level: back.level, nature: back.nature[0], moves: (back.ghostMoves ?? []).map((x) => x.name), equipped: movesOf(m), bad,
        clamp: v.ghostMon({ ...gh, level: 500, ivs: { hp: 99, atk: -4 } }).level, max: v.GHOST_MAX,
        // Scaled to you: a Lv 9 Pidgey party (team level 9, under the first gym's cap) meets a Lv 42 + Lv 38 ghost.
        scaled: (() => { const p = individual(speciesByName('PIDGEY'), 9, Math.random); p.hp = p.stats.hp; v.party.splice(0, v.party.length, p)
          const t = v.ghostScale([v.ghostMon(gh), v.ghostMon({ ...gh, level: 38 })]); return [t.map((x) => x.level), t.every((x) => x.hp === x.stats.hp && JSON.stringify(x.stats) === JSON.stringify(statsAt(x, x.level))), v.teamLevel ? null : null] })(),
        tokens: v.GHOST_TOKENS,
        own: v.ghostIntro({ key: 'k', intro: ['  Hi\tthere  ', '', 'x'.repeat(90), 'third'] }), def: v.ghostIntro({ key: 'k' }), def2: v.ghostIntro({ key: 'k', intro: ['   '] }), defs: v.GHOST_INTROS }
    })
    assert.equal(r.max, 4, 'four at most')
    assert.deepEqual(Object.keys(r.gh).sort(), ['id', 'ivs', 'level', 'moves', 'name', 'nature', 'shiny'])
    assert.ok(r.same, 'the same stats')
    assert.equal(r.level, 42); assert.equal(r.nature, r.gh.nature)
    assert.ok(r.moves.length && r.moves.every((n) => r.equipped.includes(n)), `its own equipped attacks (${r.moves})`)
    assert.equal(r.bad, null, 'not a Pokémon: left out')
    assert.equal(r.clamp, 100, 'levels capped')
    assert.deepEqual(r.scaled.slice(0, 2), [[9, 5], true], 'scaled to your team: its ace at your level, the rest keeping their gap, stats with them')
    assert.equal(r.tokens, '0.75', 'a win pays like an everyday trainer')
    assert.deepEqual(r.own, ['Hi there', 'x'.repeat(70)], 'a player\'s own intro: tidied, two lines, 70 characters each')
    assert.ok(r.defs.some((d) => JSON.stringify(d) === JSON.stringify(r.def)), 'none written: one of the defaults')
    assert.deepEqual(r.def2, r.def, 'blank lines count as none, and a ghost keeps the same default')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("loading screens' lines (tips.json): updates newest first with a tip after each, the update's lines only once it's on, and each fits", async () => {
  const data = JSON.parse(readFileSync(new URL('../../public/rpg/tips.json', import.meta.url), 'utf8'))
  for (const e of [...data.news, ...data.tips]) {
    assert.ok(typeof e.text === 'string' && e.text.length <= 100, `short enough for the loading screen: ${e.text}`)
    if ('hs' in e) assert.equal(e.hs, true)
  }
  for (const e of data.news) assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(e.date) && !Number.isNaN(Date.parse(e.date)), `a date: ${e.text}`)
  const g = await openGame()
  try {
    await g.page.click('#mPlay'); await g.page.waitForFunction(() => window.__vvm?.setHsLive, null, { timeout: 15000 })
    await g.page.waitForFunction(() => loadingLines().length > 0, null, { timeout: 15000 })
    const r = await g.page.evaluate(() => {
      const now = Date.parse('2026-12-27T12:00:00Z'), v = window.__vvm, out = {}
      v.setHsLive(false); out.off = loadingLines(now)
      v.setHsLive(true); out.on = loadingLines(now)
      out.later = loadingLines(Date.parse('2027-06-01T12:00:00Z'))
      return out
    })
    const hsText = new Set([...data.news, ...data.tips].filter((e) => e.hs).map((e) => e.text))
    assert.ok(!r.off.some((l) => hsText.has(l.text)), 'nothing from the update while its switch is off')
    assert.ok(r.on.some((l) => hsText.has(l.text)), 'the update\'s lines once it is on')
    assert.equal(r.on.length, data.news.length + data.tips.length)
    assert.equal(r.on[0].kind, 'news'); assert.equal(r.on[1].kind, 'tip')
    const dates = r.on.filter((l) => l.kind === 'news').map((l) => l.date)
    assert.deepEqual(dates, [...dates].sort().reverse(), 'newest first')
    assert.ok(r.later.every((l) => l.kind === 'tip'), 'old updates drop off after 30 days')
  } finally { await g.close() }
})
