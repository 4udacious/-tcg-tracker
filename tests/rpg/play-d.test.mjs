// The battle game in a real browser: a Rare Candy, used from the Bag, played.
// Part of `npm run test:rpg` (see game.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openGame } from './harness.mjs'

const quick = !!process.env.RPG_QUICK

test('a Rare Candy: one level from the Bag, its new moves, and the evolution it brings', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARMANDER'), 15, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      v.party.splice(0, 9, m); v.bag.rarecandy = 2; v.renderTools()
      document.getElementById('home').click()   // back to idle from the screen the tutorial ends on
    })
    // The Bag's Medicine pocket, the candy, then the Pokémon.
    const open = async () => {
      for (let i = 0; i < 20 && !(await page.$('#sheet.open #sheetBody [data-item="rarecandy"]')); i++) {
        await page.waitForTimeout(400)
        await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
        await page.waitForTimeout(200); await page.evaluate(() => document.querySelector('#sheetBody [data-tab="medicine"]')?.click())
      }
      await page.dispatchEvent('#sheetBody [data-item="rarecandy"]', 'click'); await page.waitForTimeout(200)
      const label = await page.textContent('#sheetBody [data-target="0"]')
      await page.dispatchEvent('#sheetBody [data-target="0"]', 'click'); await page.waitForTimeout(300)
      return label
    }
    const label = await open()
    assert.match(label, /Lv 15 → 16/, 'the target shows the level it goes to')
    // Lv 16: Charmander evolves, on the battle screen once the sheet has closed.
    for (let i = 0; i < 200 && (await page.evaluate(() => window.__vvm.party[0].name)) !== 'CHARMELEON'; i++) await bot.step()
    const after = await page.evaluate(() => ({ name: window.__vvm.party[0].name, level: window.__vvm.party[0].level, candy: window.__vvm.bag.rarecandy }))
    assert.deepEqual(after, { name: 'CHARMELEON', level: 16, candy: 1 }, 'one level, one candy used, and the evolution played')
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    await open()
    const last = await page.evaluate(() => ({ level: window.__vvm.party[0].level, candy: window.__vvm.bag.rarecandy ?? 0, toast: document.querySelector('#sheetBody .toast')?.textContent ?? '' }))
    assert.equal(last.level, 17); assert.equal(last.candy, 0)
    assert.match(last.toast, /grew to Lv\. 17/, `the Bag says so: ${last.toast}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a shiny wild Pokémon: its own sprite, a sparkle and its own announcement', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => { window.__forceShiny = true; for (const m of window.__vvm.party) m.hp = m.stats.hp })
    // The sprite as the announcement shows (it types out, so keep the fullest text seen). A roaming legendary
    // (never shiny) can turn up instead: then try again.
    let found = null
    for (let tries = 0; tries < 4 && !found; tries++) {
      let seen = null
      const watch = setInterval(async () => { try { const t = await page.evaluate(() => [document.getElementById('msg')?.textContent ?? '', document.querySelector('#enemy img')?.getAttribute('src') ?? '']); if (/A wild/.test(t[0]) && (!seen || t[0].length > seen[0].length)) seen = t } catch {} }, 100)
      try { assert.ok(await bot.encounter('wild'), 'a wild battle happened') } finally { clearInterval(watch) }
      await page.evaluate(() => { for (const m of window.__vvm.party) m.hp = m.stats.hp })
      found = seen
    }
    assert.ok(found, 'a wild (not legendary) Pokémon appeared')
    assert.match(found[0], /A wild shiny/, 'the announcement says it is shiny')
    assert.match(found[1], /\/rpg\/a\/shiny\//, `the shiny sprite: ${found[1]}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a wild Ditto transforms on its first turn, into your Pokémon', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const m = individual(speciesByName('CHARMANDER'), 20, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      m.stats.atk = m.stats.spa = 1   // weak hits, so the Ditto always lives to take its first turn
      window.__vvm.party.splice(0, 9, m); window.__forceWild = 'DITTO'
      // Every line the message box shows, as it shows it (the bot's log samples could miss a quick one).
      window.__said = []; const msg = document.getElementById('msg')
      new MutationObserver(() => { const t = msg.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    assert.ok(await bot.encounter('wild'), 'a wild battle started')
    // Each line once it's whole (the next one doesn't just continue it).
    const seen = await page.evaluate(() => window.__said.slice()), lines = seen.filter((l, i) => !(seen[i + 1] ?? '').startsWith(l)), firstFoe = lines.find((l) => /The wild DITTO used/.test(l))
    assert.match(firstFoe ?? '', /TRANSFORM/, 'the first thing the wild Ditto does is Transform')
    assert.ok(lines.some((l) => /DITTO transformed/.test(l) && /CHARMANDER/.test(l)), 'it transformed into your Charmander')
    assert.ok(!lines.some((l) => /The wild DITTO used/.test(l) && /TACKLE/.test(l)), 'and then fought with fire moves, not Tackle')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the foe\'s HP bar always shows its HP, Pokémon after Pokémon', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const mk = (n) => { const m = individual(speciesByName(n), 30, Math.random); m.hp = m.stats.hp; learnAtLevel(m); return m }
      window.__vvm.party.splice(0, 9, mk('CHARMANDER'), mk('SQUIRTLE'), mk('PIKACHU'))
      window.__hpBad = []; window.__hpSeen = 0
      // Whenever you're asked for a move, the bar's width matches the foe's HP.
      window.__hpWatch = setInterval(() => {
        const f = window.__battleFoe?.(); if (!f || !/What will/.test(document.getElementById('msg')?.textContent ?? '')) return
        const bar = document.getElementById('ehp'), shown = bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width
        window.__hpSeen++
        if (Math.abs(shown - f.hp / f.max) > 0.08) window.__hpBad.push(`${f.name} ${f.hp}/${f.max} shown ${(shown * 100).toFixed(0)}%`)
      }, 300)
    })
    // Three encounters, or more (up to 6) when some end, or don't turn up, before three move prompts have been checked.
    for (let i = 0; i < 6 && (i < 3 || (await page.evaluate(() => window.__hpSeen)) < 3); i++) {
      await page.evaluate(() => { for (const m of window.__vvm.party) { m.hp = m.stats.hp; m.status = null } })
      await bot.encounter('scalper', 400)
    }
    const r = await page.evaluate(() => { clearInterval(window.__hpWatch); return { bad: window.__hpBad, seen: window.__hpSeen } })
    assert.ok(r.seen >= 3, `checked at ${r.seen} move prompts`)
    assert.deepEqual(r.bad.slice(0, 5), [], 'the bar matched the foe\'s HP every time')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a paralyzed Pokémon can\'t parry, dodge or jump: a perfect parry still takes the hit', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const fight = async (status) => {
      await page.evaluate((st) => {
        const m = individual(speciesByName('MACHOP'), 20, Math.random); learnAtLevel(m)
        Object.assign(m.stats, { hp: 2000, atk: Math.ceil(m.stats.atk / 3), spa: Math.ceil(m.stats.spa / 3) }); m.hp = m.stats.hp; m.status = st   // weak hits, so the foe lives to attack
        window.__vvm.party.splice(0, 9, m); window.__forceWild = 'RATTATA'; window.__autoParry = true
        GUARD.regen = GUARD.max   // the guard never runs out here (a broken one greys the buttons too): this is about the status
        // How the defend buttons looked whenever they were up: greyed out (locked) or not.
        window.__defendLooks = new Set(); clearInterval(window.__defendWatch)
        window.__defendWatch = setInterval(() => { const p = document.getElementById('pDefend'); if (p.style.display === 'block') window.__defendLooks.add(p.classList.contains('locked') ? 'locked' : 'live') }, 20)
      }, status)
      const from = g.log.length
      assert.ok(await bot.encounter('wild'), 'a wild battle started')
      const attacked = g.log.slice(from).some((l) => /The wild RATTATA used\s*(TACKLE|QUICK ATTACK|BITE|HYPER FANG|DOUBLE HIT|CRUNCH|SUPER FANG)/.test(l))
      return { attacked, hp: await page.evaluate(() => window.__vvm.party[0].hp), looks: await page.evaluate(() => [...window.__defendLooks].sort()) }
    }
    const healthy = await fight(null)
    if (healthy.attacked) { assert.ok(healthy.hp > 1900, `healthy: every PERFECT parry lets only a sliver through (${healthy.hp}/2000)`); assert.deepEqual(healthy.looks, ['live'], 'healthy: the defend buttons are live') }
    let para = { attacked: false }
    for (let i = 0; i < 4 && !para.attacked; i++) para = await fight('par')   // until the Rattata lands an attack (not just Tail Whip)
    assert.ok(para.attacked, 'the Rattata attacked the paralyzed Pokémon')
    assert.ok(para.hp < 2000, `paralyzed: the same PERFECT parry is no defence (${para.hp}/2000)`)
    assert.deepEqual(para.looks, ['locked'], 'paralyzed: the defend buttons are greyed out every time they come up')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh\'s moves played: Close Combat lowers its user\'s own defenses once it lands, and a Shedinja shrugs off what isn\'t super effective', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      MOVEDEX['CLOSE COMBAT'].cost = 0
      const m = individual(speciesByName('LUCARIO'), 60, Math.random); learnAtLevel(m)
      m.moves = ['TACKLE', 'CLOSE COMBAT']; if (!m.learned.includes('CLOSE COMBAT')) m.learned.push('CLOSE COMBAT'); Object.assign(m.stats, { hp: 3000 }); m.hp = 3000
      window.__vvm.party.splice(0, 9, m); window.__forceWild = 'SNORLAX'
      const said = window.__said = [], msg = document.getElementById('msg')
      new MutationObserver(() => { if (said.at(-1) !== msg.textContent) said.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    bot.want = ['CLOSE COMBAT']
    assert.ok(await bot.encounter('wild'), 'a wild battle started')
    const said = await page.evaluate(() => window.__said)
    assert.ok(said.some((l) => /CLOSE COMBAT!/.test(l)), 'Close Combat was used')
    assert.ok(said.some((l) => /LUCARIO's Defense.*fell!/.test(l)) && said.some((l) => /LUCARIO's Sp\. Def.*fell!/.test(l)), `its own Defense and Sp. Def fell: ${said.filter((l) => /fell|lower/.test(l)).slice(0, 4).join(' | ')}`)
    // A Shedinja in battle: a Normal hit does a quarter of what it would.
    const r = await page.evaluate(() => {
      const sh = individual(speciesByName('SHEDINJA'), 40, () => 0.5), pika = individual(speciesByName('PIKACHU'), 40, () => 0.5)
      return [wonderGuard(sh, moveInfo('BODY SLAM')), wonderGuard(sh, moveInfo('FLAMETHROWER')), wonderGuard(pika, moveInfo('BODY SLAM'))]
    })
    assert.deepEqual(r, [0.25, 1, 1])
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh, played: opened by the Hall of Fame, a trip there with a new partner, the level cap, the region\'s wild Pokémon and trainers, and back', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // Not open before the Hall of Fame (Alex's last battle).
    const before = await page.evaluate(() => { window.__hsOpen = true; window.__vvm.paintTravel(); return document.getElementById('travelBar').hidden })
    assert.ok(before, 'no Travel before the Hall of Fame')
    await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARIZARD'), 70, Math.random); m.hp = m.stats.hp; learnAtLevel(m)
      v.party.splice(0, 9, m); v.setFame({ at: Date.now(), team: [{ id: m.id, name: m.name, level: 70 }] })
    })
    for (let i = 0; i < 30 && !(await bot.atHome()); i++) await bot.step()
    // The bar repaints every second, once the game is idle at the machine.
    await page.waitForFunction(() => !document.getElementById('travelBar').hidden, null, { timeout: 60000 })
    assert.match(await page.textContent('#travelBar'), /to Hoenn & Sinnoh · NEW/, 'Travel shows once the Hall of Fame is in')
    assert.equal(await page.evaluate(() => document.body.classList.contains('hs')), false, 'the usual red machine in Kanto and Johto')
    // The trip: Alex, then a new partner (Hoenn's three shown first).
    await page.evaluate(() => {
      localStorage.setItem('tcg-settings', JSON.stringify({ textSpeed: 'fast', difficulty: 'easy' }))
      window.__talked = []; const say = document.getElementById('say'); new MutationObserver(() => { const t = window.__talked, x = say.textContent; if (x.startsWith(t.at(-1))) t[t.length - 1] = x; else t.push(x) }).observe(say, { childList: true, subtree: true, characterData: true }); window.__talked.push('')
    })
    await page.dispatchEvent('#travelBar', 'click')
    // Then the difficulty, with the one already set lit: tap Hard.
    let lit = null
    for (let i = 0; i < 200 && lit == null; i++) { await bot.step(); lit = await page.evaluate(() => document.getElementById('pDiff').style.display === 'block' ? document.querySelector('#pDiff .sel')?.dataset.diff : null) }
    assert.equal(lit, 'easy', 'Alex asks for a difficulty, the one set in Settings lit')
    await page.dispatchEvent('#pDiff [data-diff="hard"]', 'pointerdown')
    for (let i = 0; i < 200 && !(await page.evaluate(() => window.__vvm.hsStarted && getComputedStyle(document.getElementById('home')).display !== 'none' && document.getElementById('battleL').style.display !== 'block')); i++) await bot.step()
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('tcg-settings'))), { textSpeed: 'fast', difficulty: 'hard' }, 'saved to Settings, the rest kept')
    assert.match((await page.evaluate(() => window.__talked.join(' | '))), /Hard it is\..*Change it any time in Settings, under Battles → Difficulty/, 'and reminded where to change it')
    assert.match((await page.evaluate(() => window.__talked.join(' | '))), /There's a level cap, Lv 15 for now\..*nothing gains EXP past it.*Every badge raises it/, 'Alex explains the level cap')
    await page.evaluate(() => localStorage.setItem('tcg-settings', JSON.stringify({ textSpeed: 'fast' })))
    await page.waitForFunction(() => window.__vvm.saveData()?.region === 'hs', null, { timeout: 60000 }).catch(() => {})
    const r = await page.evaluate(() => {
      const v = window.__vvm, [lead] = v.party, old = v.box.find((m) => m.name === 'CHARIZARD')
      return { region: v.region, blue: document.body.classList.contains('hs'), lead: [lead.name, lead.level], party: v.party.map((m) => m.name), old: old && v.overCap(old), cap: v.hsCap(), trainerCap: v.trainerCap(),
        pool: v.poolFor(v.seedOf('YOU').m.code).filter((n) => !HOENN_SINNOH_WILD.includes(n)), poolHead: document.querySelector('#poolPanel .phead b').textContent,
        save: (() => { const s = v.saveData(); return s && [s.region, s.hsStarted] })(), travel: document.getElementById('travelBar').textContent }
    })
    assert.equal(r.region, 'hs'); assert.ok(r.blue, 'the blue machine in Hoenn and Sinnoh')
    assert.deepEqual(r.lead, ['TORCHIC', 5], 'a new partner, at Lv 5, leading the party')
    assert.deepEqual(r.party, ['TORCHIC']); assert.equal(r.old, true, 'the Lv 70 Charizard, over the cap, went to the Box')
    assert.equal(r.cap, 15); assert.equal(r.trainerCap, 12, 'wild Pokémon and trainers stay under the cap')
    assert.deepEqual(r.pool, [], 'the wild pool is Hoenn and Sinnoh\'s'); assert.match(r.poolHead, /HOENN & SINNOH/)
    assert.deepEqual(r.save, ['hs', true], 'saved there')
    // A wild battle: Torchic leads (Charizard can't), against a Hoenn or Sinnoh Pokémon under the cap.
    await page.evaluate(() => { window.__said = []; const msg = document.getElementById('msg'); new MutationObserver(() => { if (window.__said.at(-1) !== msg.textContent) window.__said.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true }) })
    assert.ok(await bot.encounter('wild'), 'a wild battle in Hoenn')
    const said = await page.evaluate(() => window.__said.join(' | '))
    assert.match(said, /Go! TORCHIC!|TORCHIC/, 'Torchic went out'); assert.doesNotMatch(said, /Go! CHARIZARD/, 'Charizard sat out')
    // Everyday trainers bring their Hoenn and Sinnoh teams; EXP stops at the cap.
    const t = await page.evaluate(async () => {
      const v = window.__vvm, deck = v.deckFor(v.SCALPERS.find((T) => T.short === 'ROSE'), 10)
      const m = v.party[0]; m.level = 15; m.exp = 0; m.stats = statsAt(m, 15); await v.gainExp(m, 5000)
      return { deck: deck.map((x) => x.name).filter((n) => !HS_POOLS.ROSE.some((p) => p.name === n)), level: m.level, dbg: [v.region, deck.map((x) => x.name + x.level).join(), v.trainerLevel()] }
    })
    assert.deepEqual(t.deck, [], `Rose's Hoenn team ${JSON.stringify(t.dbg)}`); assert.equal(t.level, 15, 'no EXP past the cap')
    // And back: the red machine, no cap. The Charizard stays in the Box, fit to fight again. (The bar is on the idle screen: back to it from the shelf.)
    for (let i = 0; i < 30 && !(await bot.atHome()); i++) await bot.step()
    for (let i = 0; i < 40 && await page.evaluate(() => document.getElementById('travelBar').hidden); i++) {
      await page.evaluate(() => { const b = document.getElementById('cbBack'); if (b && b.offsetParent) b.click() }); await page.waitForTimeout(1000)
    }
    assert.match(await page.textContent('#travelBar'), /back to Kanto & Johto/)
    await page.dispatchEvent('#travelBar', 'click')
    await page.waitForFunction(() => window.__vvm.region === 'kj', null, { timeout: 30000 }).catch(() => {})
    const back = await page.evaluate(() => { const v = window.__vvm, c = v.box.find((m) => m.name === 'CHARIZARD'); return { region: v.region, blue: document.body.classList.contains('hs'), boxed: !!c, charizard: v.canFight(c), party: v.party.map((m) => m.name) } })
    assert.deepEqual(back, { region: 'kj', blue: false, boxed: true, charizard: true, party: ['TORCHIC'] }, 'still in the Box, and able to fight here again')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('False Swipe: a Move Disc nearly every Pokémon learns, and it never knocks one out (1v1 and 2v2)', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // Who can learn it: nearly everyone, not the few that learn next to nothing.
    const who = await page.evaluate(() => {
      const all = [...new Map([...DATA.starters, ...DATA.wild, ...DATA.trainer].map((s) => [s.name, s])).values()]
      const can = (s) => canLearnDisc({ name: s.name, types: s.types }, 'FALSE SWIPE')
      return { share: all.filter(can).length / all.length, some: Object.fromEntries(['PIKACHU', 'CHARIZARD', 'SNORLAX', 'GENGAR', 'METAPOD', 'DITTO', 'MAGIKARP'].map((n) => [n, can(speciesByName(n))])), pool: DISC_POOL.includes('FALSE SWIPE') }
    })
    assert.ok(who.share > 0.95, `nearly every species (${(who.share * 100).toFixed(1)}%)`)
    assert.deepEqual(who.some, { PIKACHU: true, CHARIZARD: true, SNORLAX: true, GENGAR: true, METAPOD: false, DITTO: false, MAGIKARP: false })
    assert.ok(who.pool, 'and it turns up as a Move Disc')
    // Two hard hitters that know it: anything else would faint from one blow.
    await page.evaluate(() => {
      const v = window.__vvm, mk = (n) => { const m = individual(speciesByName(n), 80, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 4000, atk: 9000, spa: 9000, def: 900, spd: 900, spe: 900 }); m.hp = m.stats.hp; m.learned.push('FALSE SWIPE'); m.moves = ['FALSE SWIPE', ...m.moves.filter((x) => x !== 'FALSE SWIPE').slice(0, 3)]; return m }
      v.party.splice(0, 9, mk('CHARIZARD'), mk('MACHAMP'))
    })
    bot.want = ['FALSE SWIPE']
    // The foes' HP: the 1v1 bar, or each 2v2 slot's (once drawn).
    const bars = () => page.evaluate(() => [...document.querySelectorAll('#ehp, .hud.dh.e0 .hpb i, .hud.dh.e1 .hpb i')].filter((b) => b.offsetParent && b.style.width).map((b) => parseFloat(b.style.width)))
    for (const kind of ['wild', 'duo']) {
      for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
      await page.evaluate(() => { for (const m of window.__vvm.party) m.hp = m.stats.hp })
      await page.selectOption('#nextTap', kind); await page.evaluate(() => document.activeElement?.blur())
      let fought = false
      for (let tries = 0; tries < 5 && !fought; tries++) {
        await page.evaluate(() => document.getElementById('home').click())
        for (let i = 0; i < 25 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
      }
      assert.ok(fought, `${kind}: a battle`)
      const from = g.log.length, swipes = () => (g.log.slice(from).join(' | ').match(/FALSE SWIPE/g) ?? []).length
      let low = []
      for (let i = 0; i < 400 && swipes() < 3 && (await bot.inBattle()); i++) {
        await bot.step()
        const b = await bars(); if (b.length) low = b
        assert.ok(b.every((w) => w > 0), `${kind}: no foe fainted from False Swipe (${b}): ${g.log.slice(-6).join(' | ')}`)
      }
      assert.ok(swipes() >= 3, `${kind}: False Swipe used (${swipes()} times)`)
      assert.ok(low.some((w) => w > 0 && w < 5), `${kind}: a foe left at the last sliver of HP (${low})`)
      // Then finish it: any other move knocks them out as usual.
      bot.want = []
      for (let i = 0; i < 600 && (await bot.inBattle()); i++) await bot.step()
      bot.want = ['FALSE SWIPE']
    }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("Alex's lesson, for a player who began before the battle tactics: on their next tap, a sparring match through guard, a guard break, a heavy blow and a stun; an IRON DEFENSE disc and his notes, which start it again from the Bag; then their look, picked with him", { skip: quick }, async () => {
  const g = await openGame({ lesson: true, look: true })
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const before = await page.evaluate(() => {
      // A player from before the tactics (the orientation now teaches them, and gives the gift): no lesson yet, no gift,
      // and no look (the orientation now has you pick one).
      const v = window.__vvm; v.setLesson(false); delete v.bag.notes; delete v.bag['disc:IRON DEFENSE']; v.setLook(null)
      window.__autoParry = true   // testing: a PERFECT parry or jump every time, and a dodge for a heavy blow
      // Every line as it shows, Alex's (#say) and the battle's (#msg), and every pop.
      window.__said = []; window.__pops = []
      for (const id of ['msg', 'say']) { const el = document.getElementById(id); new MutationObserver(() => { const t = el.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(el, { childList: true, subtree: true, characterData: true }) }
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('pop')) window.__pops.push(n.textContent) }).observe(document.body, { childList: true, subtree: true })
      const m = window.__vvm.party[0]; m.hp = Math.ceil(m.stats.hp / 2)   // half HP going in: it should come out the same
      return { due: window.__vvm.lessonDue(), hp: m.hp, name: m.name }
    })
    assert.equal(before.due, true, 'due for a player who began before the tactics')
    assert.ok(await bot.encounter('', 700), 'the next tap: Alex, at the machine')
    const r = await page.evaluate(() => ({ said: window.__said.filter((t, k, all) => !(all[k + 1] ?? '').startsWith(t)), pops: [...window.__pops], hp: window.__vvm.party[0].hp,
      disc: window.__vvm.bag['disc:IRON DEFENSE'] ?? 0, notes: window.__vvm.bag.notes ?? 0, done: window.__vvm.lessonDone, due: window.__vvm.lessonDue(), look: window.__vvm.look,
      saved: JSON.parse(localStorage.getItem('vvm-save') ?? '{}').lessonDone }))
    const has = (re) => r.said.some((l) => re.test(l))
    for (const [re, what] of [[/That's your guard/, 'the guard'], [/your guard's broken/, 'a guard break'], [/saw an opening!/, 'Alex going for it'], [/heavy blow/, 'the heavy blow'],
      [/Dodged clean/, 'dodged'], [/That's its stun/, 'the stun bar'], [/Stunned/, 'Porygon stunned'], [/That's everything/, 'the end']]) assert.ok(has(re), `the lesson: ${what} (${r.said.slice(-6).join(' | ')})`)
    for (const p of ['GUARD BREAK!', 'HEAVY! DODGE IT', 'STUNNED!']) assert.ok(r.pops.includes(p), `and the pop: ${p}`)
    assert.equal(r.hp, before.hp, `${before.name} came out of it as it went in`)
    assert.deepEqual({ disc: r.disc, notes: r.notes, done: r.done, due: r.due, saved: r.saved }, { disc: 1, notes: 1, done: true, due: false, saved: true }, 'the gift, once, and saved')
    assert.ok(has(/know you by your picture/) && has(/display name/), 'then Alex has them pick their look, and mentions their display name')
    assert.ok(r.look?.c, `and it's picked (${JSON.stringify(r.look)})`)
    // Again, from the Bag: his notes. No second disc.
    for (let i = 0; i < 200 && !(await bot.atHome()); i++) await bot.step()
    await page.click('#tBag'); await page.click('[data-tab="battle"]')
    await page.waitForSelector('[data-lesson]'); await page.click('[data-lesson]')
    await page.evaluate(() => { window.__said.length = 0 })
    let fought = false
    for (let i = 0; i < 700; i++) { await bot.step(); fought ||= await bot.inBattle(); if (fought && !(await bot.inBattle()) && (await bot.atHome())) break }
    const again = await page.evaluate(() => ({ said: [...window.__said], disc: window.__vvm.bag['disc:IRON DEFENSE'] ?? 0, notes: window.__vvm.bag.notes ?? 0 }))
    assert.ok(fought && again.said.some((l) => /refresher/.test(l)), 'the notes start the lesson again')
    assert.deepEqual({ disc: again.disc, notes: again.notes }, { disc: 1, notes: 1 }, 'no second disc, and the notes are kept')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the guard bar, played: a PERFECT jump takes it down and it stays down, no dip that the end of the turn fills back in', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const m = individual(speciesByName('MACHAMP'), 60, Math.random); learnAtLevel(m)
      m.moves = ['TACKLE']; Object.assign(m.stats, { hp: 6000, atk: 5 }); m.hp = 6000
      window.__vvm.party.splice(0, 9, m)
      Object.assign(HEAVY, { chance: 0, hard: 0 })   // no red rings: every ring parried or jumped
      Object.assign(STUN, { max: 1e9, hard: 1e9 })   // nor a stunned foe: it attacks every turn (a turn it doesn't, your guard rightly comes back)
      window.__autoParry = true   // testing: a PERFECT jump every time
      window.__forceWild = 'GOLEM'; window.__forceWildMoves = ['EARTHQUAKE']   // a low ring every time: jump it
      window.__pops = []; window.__guard = []
      new MutationObserver((ms) => { for (const x of ms) for (const n of x.addedNodes) if (n.classList?.contains('pop')) window.__pops.push(n.textContent) }).observe(document.body, { childList: true, subtree: true })
      setInterval(() => { const el = document.getElementById('pguard'); if (el.offsetParent) window.__guard.push(parseFloat(el.style.width) || 0) }, 30)
    })
    await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
    let fought = false
    for (let tries = 0; tries < 5 && !fought; tries++) {
      await page.evaluate(() => document.getElementById('home').click())
      for (let i = 0; i < 25 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    }
    assert.ok(fought, 'a wild battle started')
    let strong = false
    for (let i = 0; i < 600; i++) {
      await bot.step()
      if (!strong && (await page.evaluate(() => window.__pops.filter((p) => /PERFECT JUMP!/.test(p)).length >= 2))) {
        strong = true; await page.evaluate(() => { window.__vvm.party[0].stats.atk = 9000 })   // seen enough: finish it
      }
      if (!(await bot.inBattle()) && (await bot.atHome())) break
    }
    const { pops, guard } = await page.evaluate(() => ({ pops: window.__pops, guard: window.__guard }))
    assert.ok(strong, `jumped, PERFECT, twice (${pops.slice(0, 20).join(' | ')})`)
    assert.ok(guard.some((w) => w < 100), `the jumps spent some guard (${[...new Set(guard)].join(', ')})`)
    const bar = guard.slice(guard.indexOf(100))   // from the battle's first paint (the bar may still show the last battle's)
    const rises = bar.flatMap((w, i) => (i && w > bar[i - 1] + 0.01 ? [`${bar[i - 1]} → ${w}`] : []))
    assert.deepEqual(rises, [], 'the guard bar never climbs back after a defended hit')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a broken guard goes with the Pokémon that fainted: the next one comes out with a full GD bar, not an empty one', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const mk = (name) => { const m = individual(speciesByName(name), 5, Math.random); learnAtLevel(m); m.moves = ['TACKLE']; Object.assign(m.stats, { atk: 1, spa: 1 }); m.hp = name === 'MACHOP' ? Math.ceil(m.stats.hp / 3) : m.stats.hp; return m }
      window.__vvm.party.splice(0, 9, mk('MACHOP'), mk('GEODUDE'))
      Object.assign(HEAVY, { chance: 0, hard: 0 }); Object.assign(STUN, { max: 1e9, hard: 1e9 })
      GUARD.perfect = GUARD.max   // the first parry breaks the guard
      window.__autoParry = true
      window.__forceWild = 'RATTATA'; window.__forceWildMoves = ['TACKLE']
      window.__seen = []
      setInterval(() => {
        const hud = document.getElementById('phud'), el = document.getElementById('pguard')
        if (el.offsetParent && getComputedStyle(hud).visibility === 'visible') window.__seen.push({ name: document.getElementById('pname').textContent, w: parseFloat(el.style.width), broken: el.parentElement.classList.contains('broken') })
      }, 20)
    })
    const foeName = () => page.evaluate(() => window.__battleFoe?.()?.name)
    for (let tries = 0; tries < 3; tries++) {   // (a roaming legendary can turn up instead: then it's played out, and again)
      for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
      await page.evaluate(() => { for (const m of window.__vvm.party) m.hp = m.name === 'MACHOP' ? Math.ceil(m.stats.hp / 3) : m.stats.hp; window.__seen = [] })
      await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
      for (let t = 0; t < 5 && !(await bot.inBattle()); t++) { await page.evaluate(() => document.getElementById('home').click()); for (let i = 0; i < 25 && !(await bot.inBattle()); i++) await bot.step() }
      if ((await foeName()) === 'RATTATA') break
      for (let i = 0; i < 300 && (await bot.inBattle()); i++) await bot.step()
    }
    assert.equal(await foeName(), 'RATTATA', 'a wild Rattata battle started')
    for (let i = 0; i < 800 && !(await page.evaluate(() => window.__seen.some((s) => s.name === 'GEODUDE'))); i++) await bot.step()
    const seen = await page.evaluate(() => window.__seen)
    assert.ok(seen.some((s) => s.name === 'MACHOP' && s.broken), `Machop's guard broke before it fainted (${JSON.stringify([...new Set(seen.map((s) => `${s.name} ${s.w} ${s.broken}`))])})`)
    const first = seen.find((s) => s.name === 'GEODUDE')
    assert.deepEqual(first && { w: first.w, broken: first.broken }, { w: 100, broken: false }, 'Geodude comes out with its own, full guard')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a one-hit KO move, played: Dugtrio\'s Fissure, its rock paper scissors won, knocks out a wild Pokémon at full HP in one', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      MOVEDEX.FISSURE.cost = 0   // there from the first turn
      const m = individual(speciesByName('DUGTRIO'), 100, Math.random); learnAtLevel(m)
      m.moves = [m.moves[0], 'FISSURE']; if (!m.learned.includes('FISSURE')) m.learned.push('FISSURE'); Object.assign(m.stats, { hp: 3000 }); m.hp = 3000
      window.__vvm.party.splice(0, 9, m); window.__forceWild = 'SNORLAX'; window.__forceRps = 0   // it throws rock; the bot, paper
      const said = window.__said = [], msg = document.getElementById('msg')
      new MutationObserver(() => { if (said.at(-1) !== msg.textContent) said.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    bot.want = ['FISSURE']
    assert.ok(await bot.encounter('wild'), 'a wild battle started')
    const said = await page.evaluate(() => window.__said)
    assert.ok(said.some((l) => /FISSURE!/.test(l)), 'Fissure was used')
    assert.ok(said.some((l) => /one-hit KO/.test(l)), `a one-hit KO: ${said.filter((l) => /FISSURE|KO|fainted|failed/.test(l)).slice(0, 5).join(' | ')}`)
    assert.ok(said.some((l) => /SNORLAX.*fainted/.test(l)), 'the Snorlax fainted')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a foe\'s one-hit KO move, played: a wild Dugtrio\'s Fissure, dodged by beating its hand', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const m = individual(speciesByName('PIKACHU'), 60, Math.random); learnAtLevel(m)
      m.stats.atk = m.stats.spa = 1; Object.assign(m.stats, { hp: 3000 }); m.hp = 3000   // weak hits on a sturdy wall: the Dugtrio gets its turns
      window.__vvm.party.splice(0, 9, m); window.__forceWild = 'DUGTRIO'; window.__forceWildLevel = 60; window.__forceFoeOhko = 1; window.__forceRps = 0   // it throws rock; the bot, paper
      const said = window.__said = [], msg = document.getElementById('msg')
      new MutationObserver(() => { if (said.at(-1) !== msg.textContent) said.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    assert.ok(await bot.encounter('wild', 0), 'a wild battle started')
    // Its turns until it has used Fissure (a status move, Sand Attack, can come first now and then), and the throw is done.
    for (let i = 0; i < 150 && !(await page.evaluate(() => window.__said.some((l) => /FISSURE.*missed|one-hit KO!|failed/.test(l)))); i++) await bot.step()
    const said = await page.evaluate(() => window.__said)
    assert.ok(said.some((l) => /DUGTRIO used.*FISSURE!/.test(l)), `the wild Dugtrio used Fissure: ${said.filter((l) => /used/.test(l)).slice(0, 4).join(' | ')}`)
    assert.ok(said.some((l) => /FISSURE.*missed PIKACHU/.test(l)), `beating its hand, Pikachu dodged it: ${said.filter((l, i) => !(said[i + 1] ?? '').startsWith(l)).join(' | ')}`)
    assert.ok(!said.some((l) => /It's a one-hit KO/.test(l)), `never knocked out: ${said.filter((l, i) => !(said[i + 1] ?? '').startsWith(l)).join(' | ')}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})
