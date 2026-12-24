// The battle game in a real browser: the three Watch demos, and the EXP. SHARE with the Hall of Fame.
// Part of `npm run test:rpg` (see game.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openGame } from './harness.mjs'

const quick = !!process.env.RPG_QUICK

for (const [mode, label] of [['demo', 'Watch'], ['duo', 'Watch 2v2'], ['gym', 'Watch gym']]) {
  test(`the ${label} demo plays through`, { skip: quick }, async () => {
    const g = await openGame({ mode })
    try {
      // Watch gym plays on to the win: the badge (a win once froze the game just before it, with no page error).
      const until = mode === 'gym' ? /BADGE/ : /fainted/, secs = mode === 'gym' ? 240 : 120
      const seen = new Set()
      for (let i = 0; i < secs && ![...seen].some((t) => until.test(t)); i++) {
        await g.page.waitForTimeout(1000)
        seen.add(await g.page.evaluate(() => document.getElementById('msg')?.textContent ?? ''))
      }
      assert.ok([...seen].some((t) => until.test(t)), mode === 'gym' ? 'Falkner beaten and the ZEPHYR BADGE given within 240 s' : 'a Pokémon fainted within 120 s')
      assert.deepEqual(g.errors, [])
    } finally { await g.close() }
  })
}

test('the EXP. SHARE switches off and on from the Bag, and after Alex\'s last battle your team goes into the Hall of Fame', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      v.bag.expshare = 1
      for (let i = 0; i < 16; i++) if (!v.badges.includes(i)) v.badges.push(i)
      for (const n of ['TYPHLOSION', 'GYARADOS']) { const m = individual(speciesByName(n), 80, Math.random); m.hp = m.stats.hp; v.party.push(m) }
    })
    // The switch: in the Bag's OTHER pocket, kept in the save.
    await page.evaluate(() => document.getElementById('home').click())
    for (let i = 0; i < 20 && !(await page.$('#sheetBody [data-tab]')); i++) {
      await page.waitForTimeout(400)
      await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
    }
    await page.dispatchEvent('#sheetBody [data-tab="other"]', 'click'); await page.waitForTimeout(200)
    assert.match(await page.textContent('#sheetBody [data-share]'), /ON/)
    await page.dispatchEvent('#sheetBody [data-share]', 'click'); await page.waitForTimeout(200)
    const off = await page.evaluate(() => ({ on: window.__vvm.shareOn, row: document.querySelector('#sheetBody [data-share]').textContent, saved: JSON.parse(localStorage.getItem('vvm-save')).shareOn }))
    assert.deepEqual([off.on, off.saved], [false, false], 'switched off, and saved off')
    assert.match(off.row, /OFF/)
    await page.dispatchEvent('#sheetBody [data-share]', 'click'); await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => window.__vvm.shareOn), true, 'and back on')
    await page.click('#sheetClose').catch(() => {}); await page.waitForTimeout(400)
    // The Hall of Fame: every Pokémon, the badges, the credits, to its own anthem; then kept in the Party sheet.
    const seen = await page.evaluate(async () => {
      const v = window.__vvm, shown = []
      const watch = setInterval(() => { const b = document.querySelector('#hof .hofone b'); if (b && !shown.includes(b.textContent)) shown.push(b.textContent) }, 100)
      const done = v.hallOfFame()
      const tap = setInterval(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' })), 700)
      await done; clearInterval(watch); clearInterval(tap)
      return { shown, party: v.party.map((m) => m.name), fame: v.fame, music: window.__audioLog.filter((e) => e.kind === 'music').map((e) => e.name), left: !!document.getElementById('hof'), saved: JSON.parse(localStorage.getItem('vvm-save')).fame }
    })
    assert.deepEqual(seen.shown, seen.party, 'each of your Pokémon in turn')
    assert.deepEqual(seen.fame.team.map((m) => m.name), seen.party)
    assert.deepEqual(seen.saved.team, seen.fame.team, 'the Hall of Fame is saved')
    assert.ok(seen.music.includes('hallOfFame'), 'to its own music')
    assert.equal(seen.left, false, 'and it clears away after')
    assert.equal(await page.evaluate(() => KANTO_ELITE.map((L) => L.introSong).join()), 'e4Lorelei,e4Bruno,e4Agatha,e4KantoLance,', 'the Kanto Elite Four each have their own intro')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('CPU trainers use a Full Heal on a Pokémon with a status, instead of moving', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      // Every line the message box shows, as it shows it (the bot's log samples could miss a quick one).
      window.__said = []; const msg = document.getElementById('msg')
      new MutationObserver(() => { const t = msg.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(msg, { childList: true, subtree: true, characterData: true })
      for (const t of [MOVEDEX, SUPPORT]) for (const k in t) t[k].cost = 0
      const m = individual(speciesByName('CHARMANDER'), 40, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      m.moves = ['SCRATCH', 'TOXIC', 'THUNDER WAVE', 'WILL-O-WISP']; m.learned = [...new Set([...m.learned, ...m.moves])]
      m.stats.atk = m.stats.spa = 1   // a long battle: statuses, not damage
      window.__vvm.party.splice(0, 9, m); window.__forceFoeHeal = true
    })
    bot.want = ['TOXIC', 'THUNDER WAVE', 'WILL-O-WISP', 'SCRATCH']
    // A status has to land first (some Pokémon shrug some off), so up to three battles until one does.
    let lines = []
    for (let i = 0; i < 3 && !lines.some((l) => /used\s*a FULL HEAL!/.test(l)); i++) {
      await page.evaluate(() => { for (const m of window.__vvm.party) { m.hp = m.stats.hp; m.status = null } window.__said.length = 0 })
      assert.ok(await bot.encounter('scalper', 500), 'a trainer battle happened')
      // Each line once it's whole (the next one doesn't just continue it).
      lines = await page.evaluate(() => window.__said.filter((t, k, all) => !(all[k + 1] ?? '').startsWith(t)))
      assert.ok(lines.filter((l) => /used\s*a FULL HEAL!$/.test(l)).length <= 1, 'a regular trainer has just one')
    }
    assert.ok(lines.some((l) => /used\s*a FULL HEAL!/.test(l)), 'the trainer used a Full Heal')
    assert.ok(lines.some((l) => /is no longer\s*(poisoned|badly poisoned|paralyzed|burned)/.test(l)), 'and its Pokémon was cured')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a veteran: an everyday trainer, tougher, for three times the tokens and a pack', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot, log } = g
    await bot.finishTutorial()
    const before = await page.evaluate(() => {
      const m = individual(speciesByName('CHARIZARD'), 70, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      window.__vvm.party.splice(0, 9, m); for (let i = 0; i < 4; i++) window.__vvm.badges.push(i)
      window.__forceVeteran = true
      return window.__vvm.wallet
    })
    const from = log.length
    assert.ok(await bot.encounter('scalper', 500), 'a trainer battle happened')
    const lines = log.slice(from).join(' | ')
    assert.match(await page.evaluate(() => document.getElementById('feedList')?.textContent ?? ''), /beat a veteran: VETERAN /, 'the feed says who')
    assert.match(lines, /handed over/, 'a pack for beating them')
    const after = await page.evaluate(() => window.__vvm.wallet)
    assert.ok(after - before >= 1.5 - 1e-9, `three times their tokens (${(after - before).toFixed(2)})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Stone Edge and Phantom Force played: the glowing stone picked, the shadow tapped as it flickers in', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    for (const [move, sp] of [['STONE EDGE', 'TYRANITAR'], ['PHANTOM FORCE', 'GENGAR']]) {
      await page.evaluate(([mv, s]) => {
        MOVEDEX[mv].cost = 0
        const m = individual(speciesByName(s), 60, Math.random); learnAtLevel(m)
        m.moves = ['TACKLE', mv]; if (!m.learned.includes(mv)) m.learned.push(mv); Object.assign(m.stats, { hp: 3000 }); m.hp = 3000
        window.__vvm.party.splice(0, 9, m); window.__forceWild = 'SNORLAX'
      }, [move, sp])
      bot.want = [move]
      const from = g.log.length
      assert.ok(await bot.encounter('wild'), 'a wild battle started')
      const lines = g.log.slice(from)
      assert.ok(lines.some((l) => l.includes(`used${move}`) || l.includes(`used ${move}`)), `${move} was used`)
      assert.ok(lines.some((l) => new RegExp(`${move}!.*(PERFECT|GREAT|GOOD)`).test(l)), `${move} landed: ${lines.filter((l) => l.includes(move)).slice(0, 4).join(' | ')}`)
    }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a roaming legendary stays for 4 turns before it flees (unless it can\'t move: asleep, it stays), and remembers every ball thrown at it', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      const m = individual(speciesByName('SNORLAX'), 100, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      v.party.splice(0, v.party.length, m); v.bag.ball = 20; window.__forceShakes = 0
      // No other trainers' taps: one could meet the same legendary mid-battle and chip it, throw at it, or knock it out.
      window.__noOthers = true
      // Every line the battle says, kept as it finishes typing (a sampled read can miss a quick one).
      const said = window.__said = [], msg = document.getElementById('msg')
      new MutationObserver(() => { if (said.at(-1) !== msg.textContent) said.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    const meetLegend = async () => {
      for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
      await page.selectOption('#nextTap', 'legend'); await page.evaluate(() => document.activeElement?.blur())
      let fought = false
      for (let i = 0; i < 40 && !fought; i++) { await page.evaluate(() => document.getElementById('home').click()); await bot.step(); fought = await bot.inBattle() }
      assert.ok(fought, 'a legendary battle started')
    }
    const thrown = () => page.evaluate(() => window.__said.filter((t) => /threw a.*BALL!$/.test(t)).length)
    /** Every turn, a ball: open the Bag, pick the Poké Ball, then let the bot time the throw. Until the battle ends, or `upTo` balls. */
    const throwBalls = async (upTo = Infinity) => {
      const from = await thrown()
      for (let i = 0; i < 400 && (await bot.inBattle()) && (await thrown()) - from < upTo; i++) {
        const tapped = await page.evaluate(() => {
          const shown = (id) => { const p = document.getElementById(id); return p && p.style.display !== 'none' && p.offsetParent }
          const tap = (sel, type = 'pointerdown') => { const b = document.querySelector(sel); if (!b) return false; b.dispatchEvent(new (type === 'click' ? MouseEvent : PointerEvent)(type, { bubbles: true })); return true }
          if (shown('pBag')) return tap('#pBag [data-act="ball"]', 'click')   // the Bag's scrolling list answers clicks
          if (shown('pMain')) return tap('#pMain [data-act="bag"]')
          return false
        })
        if (tapped) await page.waitForTimeout(300); else await bot.step()
      }
    }
    await meetLegend()
    // Other trainers' taps can throw at the roamers too, so count from here.
    const before = await page.evaluate(() => Object.fromEntries(Object.entries(window.__vvm.ROAM).map(([k, m]) => [k, m.balls ?? 0])))
    await throwBalls()
    const r = await page.evaluate(() => Object.fromEntries(Object.entries(window.__vvm.ROAM).map(([k, m]) => [k, { turn: m.turn, balls: m.balls ?? 0, hp: m.hp }])))
    const said = await page.evaluate(() => window.__said.slice())
    const name = Object.keys(r).find((k) => r[k].turn != null), met = r[name]
    const lines = said.filter((t, k, all) => !(all[k + 1] ?? '').startsWith(t)).slice(-16).join(' | ')   // as each finished typing
    assert.ok(said.some((t) => /fled!/.test(t)), `it fled (the battle's last lines: ${lines})`)
    assert.equal(met.turn, 4, 'after four turns of attacking')
    assert.equal(met.balls - before[name], 5, `a ball each turn, and one more as it fled: all five remembered (${lines})`)
    assert.ok(said.some((t) => /is tiring!/.test(t)), 'and you\'re told each one helps')
    // The count is saved with it, for whoever meets it next.
    const saved = await page.waitForFunction((n) => JSON.parse(localStorage.getItem('vvm-save') ?? '{}').roam?.[n]?.balls, name, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null)
    assert.equal(saved, met.balls)
    // Running is its move for the turn: fast asleep, it can't, however long the battle goes.
    await page.evaluate(() => { for (const m of Object.values(window.__vvm.ROAM)) { m.status = 'slp'; m.sleep = 99 } window.__said.length = 0 })
    await meetLegend()
    await throwBalls(7)
    const asleep = await page.evaluate(() => ({ said: window.__said.slice() }))
    assert.ok(await bot.inBattle(), `still there after seven balls (the battle's last lines: ${asleep.said.filter((t, k, all) => !(all[k + 1] ?? '').startsWith(t)).slice(-16).join(' | ')})`)
    assert.ok(!asleep.said.some((t) => /fled!/.test(t)) && asleep.said.some((t) => /fast asleep/.test(t)), 'asleep, and it never ran')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a leader parries: a plain parry takes some of the damage, a PERFECT parry all of it and brings a counter (1v1 and 2v2)', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, mk = (n) => { const m = individual(speciesByName(n), 80, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 4000, atk: 2500, spa: 2500, def: 900, spd: 900, spe: 900 }); m.hp = m.stats.hp; return m }   // the test is about the parries, not the fight
      v.party.splice(0, 9, mk('CHARIZARD'), mk('BLASTOISE')); for (let i = 0; i < 8; i++) if (!v.badges.includes(i)) v.badges.push(i)
    })
    // The foes' HP bars as they stand: the 1v1's, or each 2v2 slot's.
    const bars = () => page.evaluate(() => [...document.querySelectorAll('#ehp, .hud.dh.e0 .hpb i, .hud.dh.e1 .hpb i')].filter((b) => b.offsetParent).map((b) => b.style.width).join(' '))
    for (const [id, duo] of [['gym_5', false], ['gym_2', true]]) {
      await page.evaluate(() => { for (const m of window.__vvm.party) { m.hp = m.stats.hp; m.stats.atk = m.stats.spa = 2500 } })
      const from = g.log.length, said = () => g.log.slice(from).join(' | ')
      const until = async (re, max = 300) => { for (let i = 0; i < max && !re.test(said()); i++) await bot.step(); return re.test(said()) }
      await page.evaluate(([id, duo]) => { window.__rm = false; window.__forceParry = 'perfect'; window.__vvm.rematchBattle(id, duo).then(() => { window.__rm = true }) }, [id, duo])
      // A PERFECT parry (testing: every strike): not a scratch on theirs, then the counter.
      assert.ok(await until(/PERFECT PARRY!/), `${id} (${duo ? '2v2' : '1v1'}): a PERFECT parry`)
      const before = await bars()
      assert.ok(await until(/countered\s*for \d+ damage/), `${id}: and a counter, for damage`)
      assert.equal(await bars(), before, `${id}: the PERFECT parried hit did no damage`)
      assert.match(said(), /COUNTER!/)
      // A plain parry: some of the damage gets through, and no counter.
      const counters = (said().match(/COUNTER!/g) ?? []).length, plainFrom = g.log.length
      await page.evaluate(() => { window.__forceParry = 'parry' })
      for (let i = 0; i < 300 && !/ PARRIED!/.test(g.log.slice(plainFrom).join(' | ')); i++) await bot.step()
      const atParry = await bars()
      for (let i = 0; i < 40 && (await bars()) === atParry; i++) await bot.step()
      assert.notEqual(await bars(), atParry, `${id}: a plain parry still lets some damage through`)
      // Then the fight plays out, unforced (the counters seen so far don't grow from plain parries).
      assert.equal((said().match(/COUNTER!/g) ?? []).length, counters, `${id}: no counter after a plain parry`)
      await page.evaluate(() => { window.__forceParry = null; for (const m of window.__vvm.party) m.stats.atk = m.stats.spa = 9000 })
      for (let i = 0; i < 900 && !(await page.evaluate(() => window.__rm)); i++) await bot.step()
      const hp = await page.evaluate(() => window.__vvm.party.map((m) => m.hp))
      assert.ok(hp.some((h) => h < 4000), `${id}: yours took the counter (${hp})`)
      assert.ok(hp.every((h) => h > 0), `${id}: never knocked out by it (${hp})`)
    }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('with the Hoenn & Sinnoh update off (as for members until it goes live): the orientation without the tactics, no lesson or picking a look after it, and battles with no guard, stun or heavy blows', { skip: quick }, async () => {
  const g = await openGame({ lesson: true, look: true })
  try {
    const { page, bot, log } = g
    await page.click('#mPlay'); await page.waitForFunction(() => window.__vvm?.setHsLive, null, { timeout: 15000 })
    await page.evaluate(() => {
      window.__vvm.setHsLive(false)
      // Every line as it shows, Alex's (#say) and the battle's (#msg), and every pop.
      window.__said = []; window.__pops = []
      for (const id of ['msg', 'say']) { const el = document.getElementById(id); new MutationObserver(() => { const t = el.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(el, { childList: true, subtree: true, characterData: true }) }
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('pop')) window.__pops.push(n.textContent) }).observe(document.body, { childList: true, subtree: true })
    })
    await page.click('#tts')
    for (let i = 0; i < 400 && !log.some((l) => /VVM is free/.test(l)); i++) await bot.step()
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    const after = await page.evaluate(() => ({ live: window.__vvm.hsLive, done: window.__vvm.lessonDone, due: window.__vvm.lessonDue(), look: window.__vvm.lookDue(), notes: window.__vvm.bag.notes ?? 0 }))
    assert.deepEqual(after, { live: false, done: false, due: false, look: false, notes: 0 }, 'no tactics taught, no notes, and no lesson or look due')
    // Then trainer battles, 1v1 and 2v2, healed first.
    for (const kind of ['scalper', 'duo']) {
      await page.evaluate(() => { for (const m of window.__vvm.party) m.hp = m.stats.hp })
      assert.ok(await bot.encounter(kind), `a ${kind} battle`)
    }
    const r = await page.evaluate(() => ({ said: window.__said, pops: window.__pops, bars: [...document.querySelectorAll('.hpl.gdl, .hpl.sdl')].map((el) => getComputedStyle(el).display) }))
    const bad = r.said.filter((l) => /guard|heavy blow|stun|red ring/i.test(l)).concat(r.pops.filter((p) => /HEAVY|STUNNED|GUARD/.test(p)))
    assert.deepEqual(bad, [], 'none of the tactics, said or popped')
    assert.ok(r.bars.length && r.bars.every((d) => d === 'none'), `the guard and stun bars are hidden (${r.bars})`)
    assert.ok(r.said.some((l) => /PARRY, or B to DODGE\. Dodging is easier\.$/.test(l)), 'the orientation\'s ring tip as it was')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('difficulty: a trainer won without a faint counts as a sweep, a loss starts that trainer\'s losing streak, and both are saved', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const m = individual(speciesByName('CHARIZARD'), 70, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      window.__vvm.party.splice(0, 9, m); window.__difficulty = 'hard'
      window.__vvm.SCALPERS.splice(0, window.__vvm.SCALPERS.length, CREW[0])   // who turns up
    })
    assert.ok(await bot.encounter('scalper', 500), 'a trainer battle happened')
    let st = await page.evaluate(() => window.__difficultyState())
    assert.equal(st.sweeps, 1, 'a win with nobody fainted is a sweep')
    assert.deepEqual(st.losses, {})
    // A loss: a party that can't win (one Pokémon at 1 HP).
    const who = await page.evaluate(() => {
      const m = individual(speciesByName('CATERPIE'), 2, Math.random); m.hp = 1; learnAtLevel(m)
      window.__vvm.party.splice(0, 9, m); window.__vvm.SCALPERS.splice(0, window.__vvm.SCALPERS.length, CREW[1]); return CREW[1].full ?? CREW[1].short
    })
    assert.ok(await bot.encounter('scalper', 500), 'another trainer battle happened')
    st = await page.evaluate(() => window.__difficultyState())
    assert.equal(st.sweeps, 0, 'a loss ends the sweeping streak')
    assert.equal(st.losses[who], 1, `one loss to ${who}`)
    const saved = await page.evaluate(() => { window.__vvm.save(); return JSON.parse(localStorage.getItem('vvm-save'))?.diff })
    assert.deepEqual(saved, { losses: { [who]: 1 }, sweeps: 0 }, 'kept in the save')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("Unc, Hoenn and Sinnoh's glitcher, played: at the machine after two Hoenn badges, the screen glitching, then the battle; saved", { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const before = await page.evaluate(() => {
      const v = window.__vvm
      v.setFame({ at: Date.now(), team: [] }); v.setRegion('hs'); v.setHsStarted(true); v.setRival(7); v.setHsRival(4)
      // A partner under the cap, strong enough to win: this is about who turns up and the glitching.
      const m = individual(speciesByName('TREECKO'), 24, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 3000, atk: 900, spa: 900, def: 900, spd: 900, spe: 900 }); m.hp = 3000
      v.party.splice(0, 9, m)
      v.hsBadges.push(16); const one = v.storyDue()
      v.hsBadges.push(17)
      return { one, two: v.storyDue() }
    })
    assert.deepEqual(before, { one: null, two: 'UNC' }, 'Unc is due with the second Hoenn badge, not before')
    // Every VS picture as it shows, and every glitch of the screen (its colours slipping).
    await page.evaluate(() => {
      window.__seen = []; window.__glitches = 0
      new MutationObserver(() => window.__seen.push(document.getElementById('vsImg').getAttribute('src'))).observe(document.getElementById('vsImg'), { attributes: true, attributeFilter: ['src'] })
      for (const id of ['home', 'screen']) {
        const el = document.getElementById(id), animate = el.animate.bind(el)
        el.animate = (k, o) => { if (JSON.stringify(k).includes('hue-rotate')) window.__glitches++; return animate(k, o) }
      }
    })
    for (let i = 0; i < 30 && !(await bot.atHome()); i++) await bot.step()
    let fought = false
    for (let tries = 0; tries < 5 && !fought; tries++) {
      await page.evaluate(() => document.getElementById('home').click())
      for (let i = 0; i < 25 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    }
    assert.ok(fought, 'the tap brought Unc\'s battle')
    for (let i = 0; i < 700; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    const r = await page.evaluate(() => ({ seen: [...new Set(window.__seen)], glitches: window.__glitches, unc: { ...window.__vvm.story.UNC },
      music: window.__audioLog.filter((e) => e.kind === 'music').map((e) => e.name), save: window.__vvm.saveData()?.story?.UNC?.step }))
    assert.ok(r.seen.includes('/rpg/a/crew-unc-vs.jpg'), `his VS splash (${r.seen.join(' ')})`)
    assert.ok(r.glitches >= 1, 'the screen glitched')
    assert.ok(r.music.includes('vs') && r.music.includes('battleD'), `the encounter music, then his battle theme (trainer battle D): ${r.music.join(', ')}`)
    assert.deepEqual([r.unc.step, r.save], [1, 1], 'won: on to his second battle, and saved')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Ethan after Cynthia: Sinnoh\'s Champion takes the ticket straight to him, and beating him spends it', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      v.setFame({ at: Date.now(), team: [] }); v.setRegion('hs'); v.setHsStarted(true); v.setRival(7)
      for (let n = 16; n < 32; n++) if (!v.hsBadges.includes(n)) v.hsBadges.push(n)
      Object.assign(v.hs, { hoenn: true, silver: true, sinnoh: true, sinnohStep: 0 }); v.hs.rival.step = 99
      SINNOH_ELITE.at(-1).team = ['GYARADOS']; delete SINNOH_ELITE.at(-1).alts   // a short battle: this is about the ladder
      const m = individual(speciesByName('GARCHOMP'), 100, Math.random); Object.assign(m.stats, { hp: 3000, atk: 900, spa: 900, def: 900, spd: 900, spe: 900 }); m.hp = 3000
      v.party.splice(0, 9, m)
      v.bag[v.leagueKey()] = 1; v.renderTools()
      window.__seen = []
      new MutationObserver(() => window.__seen.push(document.getElementById('vsImg').getAttribute('src'))).observe(document.getElementById('vsImg'), { attributes: true, attributeFilter: ['src'] })
    })
    await page.evaluate(() => document.getElementById('home').click())
    for (let i = 0; i < 20 && !(await page.$('#sheetBody [data-tab]')); i++) {
      await page.waitForTimeout(400)
      await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
    }
    await page.dispatchEvent('#sheetBody [data-tab="battle"]', 'click'); await page.waitForTimeout(200)
    await page.dispatchEvent('#sheetBody [data-item="summon:sinnoh"]', 'click'); await page.waitForTimeout(300)
    const ladder = await page.textContent('#sheetBody')
    assert.match(ladder, /AARON.*BERTHA.*FLINT.*LUCIAN.*CYNTHIA.*\?\?\?/s, 'the ladder shows all six, the last a mystery')
    assert.doesNotMatch(ladder, /ETHAN/, 'nothing names him before he turns up')
    assert.match(ladder, /CHALLENGE \?\?\?/, 'already Champion: the mystery challenger is next')
    assert.match(ladder, /battle 6 of 6/)
    if (process.env.RPG_SHOTS) await page.screenshot({ path: `${process.env.RPG_SHOTS}/ethan-ladder.png` })
    await page.dispatchEvent('#sheetBody [data-elite="sinnoh"]', 'click')
    if (process.env.RPG_SHOTS) { await page.waitForTimeout(2200); await page.screenshot({ path: `${process.env.RPG_SHOTS}/ethan-vs.png` }) }
    let fought = false
    for (let i = 0; i < 60 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    assert.ok(fought, 'Ethan came out')
    for (let i = 0; i < 60 && !(await page.evaluate(() => !!window.__battleFoe?.() && !!document.querySelector('#enemy img')?.getAttribute('src'))); i++) await bot.step()
    const foe = await page.evaluate(() => ({ name: window.__battleFoe?.()?.name, shiny: !!window.__battleFoe?.()?.shiny, src: document.querySelector('#enemy img')?.getAttribute('src') }))
    assert.deepEqual(foe, { name: 'GYARADOS', shiny: true, src: '/rpg/a/shiny/130.gif' }, 'his red Gyarados: shiny, with its shiny sprite')
    if (process.env.RPG_SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path: `${process.env.RPG_SHOTS}/ethan-gyarados.png` }) }
    for (let i = 0; i < 700; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    const r = await page.evaluate(() => ({ hs: { sinnoh: window.__vvm.hs.sinnoh, ethan: window.__vvm.hs.ethan }, league: window.__vvm.leagueNow(), ticket: window.__vvm.bag['summon:sinnoh'] ?? 0,
      seen: [...new Set(window.__seen)], save: window.__vvm.saveData()?.hs?.ethan }))
    assert.ok(r.seen.includes('/rpg/a/gym-ethan-vs.jpg'), `his VS picture (${r.seen.join(' ')})`)
    assert.deepEqual(r, { ...r, hs: { sinnoh: true, ethan: true }, league: null, ticket: 0, save: true }, 'won: Ethan beaten, the ticket spent, and saved')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('how-to cards: the first time a mini game comes up, yours (Thunderbolt\'s TRACK IT) or a foe\'s (Fissure\'s rock paper scissors), the battle waits on a card with its picture; once each, kept in the save', { skip: quick }, async () => {
  const g = await openGame({ howTo: true })
  try {
    const { page, bot, log } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      MOVEDEX.THUNDERBOLT.cost = 0   // there from the first turn
      const m = individual(speciesByName('PIKACHU'), 60, Math.random); learnAtLevel(m)
      m.moves = [m.moves[0], 'THUNDERBOLT']; if (!m.learned.includes('THUNDERBOLT')) m.learned.push('THUNDERBOLT')
      m.stats.atk = m.stats.spa = 1; Object.assign(m.stats, { hp: 3000 }); m.hp = 3000   // weak hits on a sturdy wall: the foe gets its turns
      window.__vvm.party.splice(0, 9, m); window.__forceWild = 'DUGTRIO'; window.__forceWildLevel = 60; window.__forceFoeOhko = 1; window.__forceRps = 0   // it throws rock; the bot, paper
      // While a card is up, nothing else runs: no mini game on screen under it.
      const cards = window.__cards = [], said = window.__said = [], msg = document.getElementById('msg')
      new MutationObserver(() => {
        if (!document.getElementById('sheet').classList.contains('howtoon')) return
        cards.push({ title: document.querySelector('.howto h3')?.textContent, move: document.querySelector('.howto .mvcard b')?.textContent, under: !!document.querySelector('#fx .track, #fx .rps'), src: document.querySelector('.howto figure img')?.getAttribute('src') })
      }).observe(document.getElementById('sheet'), { attributes: true, attributeFilter: ['class'] })
      new MutationObserver(() => { if (said.at(-1) !== msg.textContent) said.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    bot.want = ['THUNDERBOLT']
    assert.ok(await bot.encounter('wild', 0), 'a wild battle started')
    // Until Thunderbolt has gone twice and the Dugtrio has used Fissure.
    const state = () => page.evaluate(() => ({ bolts: window.__said.filter((l) => /used\s*THUNDERBOLT!$/.test(l)).length, fissure: window.__said.some((l) => /FISSURE.*missed|one-hit KO!|failed/.test(l)) }))
    for (let i = 0; i < 250; i++) { const s = await state(); if (s.bolts >= 2 && s.fissure) break; await bot.step() }
    const s = await state(), cards = await page.evaluate(() => window.__cards)
    assert.ok(s.bolts >= 2 && s.fissure, `Thunderbolt twice and Fissure: ${JSON.stringify(s)}`)
    const mine = cards.filter((c) => c.title === 'TRACK IT'), its = cards.filter((c) => c.title === 'ROCK PAPER SCISSORS')
    assert.equal(mine.length, 1, `Thunderbolt's card, once: ${JSON.stringify(cards)}`)
    assert.equal(mine[0].move, 'THUNDERBOLT'); assert.equal(mine[0].under, false, 'the mini game waits for the card')
    assert.equal(its.length, 1, `Fissure's card, once: ${JSON.stringify(cards)}`)
    assert.equal(its[0].move, 'FISSURE'); assert.equal(its[0].under, false)
    assert.ok(log.some((l) => /HOWTO Watch out! ROCK PAPER SCISSORS/.test(l)), 'a foe\'s card says so')
    for (const c of [mine[0], its[0]]) assert.ok(await page.evaluate(async (src) => (await fetch(src)).ok, c.src), `its picture is there: ${c.src}`)
    // Kept in the save.
    const kept = await page.evaluate(() => { window.__vvm.save(); return JSON.parse(localStorage.getItem('vvm-save')).howTo })
    assert.ok(kept.includes('track') && kept.includes('rpsDefend'), `saved: ${kept}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('blows that rattle, played: your DIZZY PUNCH fills a wild foe\'s stun bar and dazes it; its HAMMER ARM, parried, wears more of your guard', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const m = individual(speciesByName('MACHAMP'), 60, Math.random); learnAtLevel(m)
      m.moves = ['DIZZY PUNCH']; MOVEDEX['DIZZY PUNCH'].cost = 0   // no PP to wait for
      Object.assign(m.stats, { hp: 6000, atk: 5 }); m.hp = 6000   // weak hits on a sturdy wall: the foe gets its turns
      window.__vvm.party.splice(0, 9, m)
      Object.assign(HEAVY, { chance: 0, hard: 0 })   // no red rings: every ring parried
      Object.assign(STUN, { max: 1e9, hard: 1e9 })   // nor a stunned foe: it attacks every turn
      window.__autoParry = true   // testing: a PERFECT parry every time (GUARD.perfect, plus Hammer Arm's 25)
      window.__forceWild = 'MACHOKE'; window.__forceWildLevel = 60; WILD_MOVES.fighting.splice(0, 9, RATTLE_FOE.fighting)   // it only throws Hammer Arms
      window.__pops = []; window.__tags = new Set()
      new MutationObserver((ms) => { for (const x of ms) for (const n of x.addedNodes) if (n.classList?.contains('pop')) window.__pops.push(n.textContent) }).observe(document.body, { childList: true, subtree: true })
      setInterval(() => { const e = document.getElementById('etags'); if (e?.offsetParent && /DAZED/.test(e.textContent)) window.__tags.add('foe dazed') }, 30)
    })
    await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
    // A forced wild battle can bring a roaming legendary instead: play that out (hard) and go again.
    let foe = null
    for (let round = 0; round < 3 && foe !== 'MACHOKE'; round++) {
      let fought = false
      for (let tries = 0; tries < 5 && !fought; tries++) {
        await page.evaluate(() => document.getElementById('home').click())
        for (let i = 0; i < 25 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
      }
      assert.ok(fought, 'a wild battle started')
      for (let i = 0; i < 60 && !(await page.evaluate(() => !!window.__battleFoe?.())); i++) await bot.step()
      foe = await page.evaluate(() => window.__battleFoe?.()?.name)
      if (foe === 'MACHOKE') break
      await page.evaluate(() => { window.__vvm.party[0].stats.atk = 9000 })
      for (let i = 0; i < 300 && !(!(await bot.inBattle()) && (await bot.atHome())); i++) await bot.step()
      await page.evaluate(() => { window.__vvm.party[0].stats.atk = 5; window.__vvm.party[0].hp = 6000; window.__battleFoe = null })
    }
    assert.equal(foe, 'MACHOKE', 'the forced wild Machoke')
    let seen = false
    for (let i = 0; i < 600; i++) {
      await bot.step()
      if (!seen && (await page.evaluate(() => window.__tags.size && window.__pops.filter((p) => p === 'GUARD ▼').length >= 2))) {
        seen = true; await page.evaluate(() => { window.__vvm.party[0].stats.atk = 9000 })   // seen enough: finish it
      }
      if (!(await bot.inBattle()) && (await bot.atHome())) break
    }
    const pops = await page.evaluate(() => window.__pops)
    assert.ok(seen, `Dizzy Punch dazed the Machoke, and its parried Hammer Arms wore the guard (GUARD ▼): ${pops.slice(0, 24).join(' | ')}`)
    assert.ok(pops.some((p) => p === 'PERFECT!'), 'the Hammer Arms were parried, PERFECT')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})
