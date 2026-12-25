// The battle game in a real browser: the Kanto League, Alex's first rival battle, and picking your look with him, played.
// Part of `npm run test:rpg` (see game.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openGame } from './harness.mjs'

const quick = !!process.env.RPG_QUICK

test('rival: after the first badge, Alex is at the machine on your next tap; the battle plays and is saved', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // (A lost tutorial leaves your starter fainted, and Alex waits for a Pokémon that can fight: heal first.)
    const before = await page.evaluate(() => { const v = window.__vvm; delete v.bag.expshare; const was = v.rivalDue(); v.badges.push(0); for (const m of v.party) m.hp = m.stats.hp; return { was, now: v.rivalDue() } })
    assert.deepEqual(before, { was: false, now: true }, 'no rival battle before a badge; the first is due after one')
    // An ordinary tap ("Random"): Alex takes it.
    assert.ok(await bot.encounter(''), 'a battle happened on the next tap')
    const r = await page.evaluate(() => ({ rival: window.__vvm.rival, due: window.__vvm.rivalDue(), music: window.__audioLog.filter((e) => e.kind === 'music').map((e) => e.name), expshare: window.__vvm.bag.expshare,
      saved: Object.values(localStorage).some((v) => v.includes('"rival":{"step"')) }))
    assert.ok(r.music.includes('rivalTalk') && r.music.includes('rival'), `the encounter music, then the first rival theme: ${r.music.join(', ')}`)
    if (r.rival.step === 1) assert.deepEqual(r.rival, { step: 1, wait: 0, lost: false }, 'won: on to battle 2')
    else assert.deepEqual([r.rival.step, r.rival.lost, r.rival.wait, r.due], [0, true, 3, false], 'lost: the same battle again, a few taps later')
    assert.equal(r.expshare, 1, 'after the first battle, win or lose, Alex gave you the EXP. SHARE')
    assert.ok(r.saved, 'the rival\'s progress is in the save')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the Kanto League in play: the ticket from the Bag, Lorelei\'s battle to her theme, and the ladder moves on or starts over', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      for (let i = 0; i < 16; i++) if (!v.badges.includes(i)) v.badges.push(i)
      v.setLeague({ champion: true }); v.setRival(7)   // (Alex is done, so the taps are only for this)
      KANTO_ELITE[0].team = ['LAPRAS']; delete KANTO_ELITE[0].alts   // a short battle (and not one of her six-strong alternates): this is about the ladder, not the fight
      for (const n of ['GARCHOMP', 'TYRANITAR', 'GENGAR', 'GYARADOS', 'ARCANINE']) { const m = individual(speciesByName(n), 90, Math.random); m.hp = m.stats.hp; v.party.push(m) }
      for (const m of v.party) m.hp = m.stats.hp
      v.bag[v.leagueKey()] = 1; v.renderTools()
    })
    // Back to idle from the screen the tutorial ends on, then open the Bag.
    await page.evaluate(() => document.getElementById('home').click())
    for (let i = 0; i < 20 && !(await page.$('#sheetBody [data-tab]')); i++) {
      await page.waitForTimeout(400)
      await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
    }
    await page.dispatchEvent('#sheetBody [data-tab="battle"]', 'click'); await page.waitForTimeout(200)
    await page.dispatchEvent('#sheetBody [data-item="summon:kanto"]', 'click'); await page.waitForTimeout(300)
    const ladder = await page.textContent('#sheetBody')
    assert.match(ladder, /LORELEI.*BRUNO.*AGATHA.*LANCE.*RED/s, 'the ladder shows all five')
    assert.match(ladder, /CHALLENGE LORELEI/)
    await page.dispatchEvent('#sheetBody [data-elite="kanto"]', 'click')
    let fought = false
    for (let i = 0; i < 60 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    assert.ok(fought, 'Lorelei came out')
    for (let i = 0; i < 700; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    const r = await page.evaluate(() => ({ league: window.__vvm.league, ticket: window.__vvm.bag['summon:kanto'] ?? 0, music: window.__audioLog.filter((e) => e.kind === 'music').map((e) => e.name) }))
    assert.ok(r.music.includes('kantoElite'), `the Kanto Elite Four theme: ${r.music.join(', ')}`)
    if (r.league.kanto === 1) assert.equal(r.ticket, 1, 'won: the ticket stays for Bruno')
    else assert.deepEqual([r.league.kanto, r.ticket], [0, 0], 'lost: the ticket is used up, and the next starts from Lorelei')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('EXP: a Pokémon switched out after facing the foe still gets three quarters of it, more than the EXP. SHARE\'s half', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // The starter leads; a strong second Pokémon comes in on the first turn and finishes the wild one. No EXP. SHARE.
    await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('MACHAMP'), 40, Math.random)
      learnAtLevel(m); m.hp = m.stats.hp; v.party.splice(1, 9, m); delete v.bag.expshare
      for (const p of v.party) p.hp = p.stats.hp
      // Every line the message box shows, as it shows it: the two EXP lines come quickly, and the bot's log samples
      // could miss one.
      window.__said = []; const msg = document.getElementById('msg')
      new MutationObserver(() => { const t = msg.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    const [lead, second] = await page.evaluate(() => window.__vvm.party.map((m) => m.name))
    const shown = (sel) => page.evaluate((sel) => { const b = document.querySelector(sel); return !!(b && b.offsetParent && b.closest('.panel')?.style.display !== 'none') }, sel)
    let lines = []
    const gained = (name) => { const l = lines.find((x) => x.startsWith(`${name} gained`) && /EXP\. Points!/.test(x)); return l ? +l.match(/(\d+) EXP\. Points!/)[1] : null }
    // A wild one can also leave without fainting (it flees, say): then there's no EXP to check, and it's tried again.
    for (let attempt = 0; attempt < 3 && !gained(second); attempt++) {
      await page.evaluate(() => { for (const p of window.__vvm.party) p.hp = p.stats.hp })
      for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
      await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
      await page.evaluate(() => { window.__said.length = 0 })   // this battle's lines only (the tutorial's EXP is earlier)
      let fought = false
      for (let t = 0; t < 5 && !fought; t++) {
        await page.evaluate(() => document.getElementById('home').click())
        for (let i = 0; i < 25 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
      }
      assert.ok(fought, 'a wild battle started')
      // Switch on the first turn: POKéMON, then the second slot. The party's order is the same each time: the starter leads.
      await page.evaluate(() => { const v = window.__vvm.party; if (v[0].name === 'MACHAMP') v.reverse() })
      for (let i = 0; i < 60 && !(await shown('#pMain [data-act="party"]')); i++) await bot.step()
      await page.dispatchEvent('#pMain [data-act="party"]', 'pointerdown')
      for (let i = 0; i < 20 && !(await shown('#pParty [data-act="p1"]')); i++) await page.waitForTimeout(150)
      await page.dispatchEvent('#pParty [data-act="p1"]', 'pointerdown')
      for (let i = 0; i < 400; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
      lines = await page.evaluate(() => window.__said.slice())
    }
    const full = gained(second), part = gained(lead)
    assert.ok(full > 0, `${second}, out when the foe fell, got its EXP (${full})`)
    assert.equal(part, Math.max(1, Math.round(full * 0.75)), `${lead}, switched out after facing it, got three quarters (${part} of ${full})`)
    assert.ok(part < full && part > Math.round(full / 2), 'less than the one that knocked it out, more than the EXP. SHARE\'s half')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('rematch tickets: a leader you beat, 1v1 or 2v2, for tokens and a Move Disc', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARIZARD'), 80, Math.random), n = individual(speciesByName('BLASTOISE'), 80, Math.random)
      for (const x of [m, n]) { learnAtLevel(x); Object.assign(x.stats, { hp: 4000, atk: 6000, spa: 6000, def: 900, spd: 900, spe: 900 }); x.hp = x.stats.hp }   // the test is about the rematch, not the fight
      v.party.splice(0, 9, m, n); for (let i = 0; i < 8; i++) if (!v.badges.includes(i)) v.badges.push(i)
    })
    await page.evaluate(() => { const play = Sound.music; Sound.music = (name, ...a) => { window.__songs.push(name); return play.call(Sound, name, ...a) } })   // the songs asked for
    for (const [id, duo] of [['gym_5', false], ['gym_2', true]]) {
      const before = await page.evaluate(() => { const v = window.__vvm; window.__songs = []; for (const m of v.party) m.hp = m.stats.hp; return { wallet: v.wallet, discs: Object.keys(v.bag).filter((k) => k.startsWith('disc:')).reduce((n, k) => n + v.bag[k], 0) } })
      const from = g.log.length
      await page.evaluate(([id, duo]) => { window.__rm = false; window.__vvm.rematchBattle(id, duo).then(() => { window.__rm = true }) }, [id, duo])
      for (let i = 0; i < 900 && !(await page.evaluate(() => window.__rm)); i++) await bot.step()
      const lines = g.log.slice(from).join(' | ')
      assert.match(lines, /gave you a MOVE DISC/, `${id} (${duo ? '2v2' : '1v1'}): won, and a Move Disc`)
      if (duo) assert.match(lines, /sent out.*and/i, '2v2: they send out two')
      const after = await page.evaluate(() => { const v = window.__vvm; return { wallet: v.wallet, discs: Object.keys(v.bag).filter((k) => k.startsWith('disc:')).reduce((n, k) => n + v.bag[k], 0) } })
      assert.equal(after.discs, before.discs + 1); assert.ok(after.wallet > before.wallet, 'and tokens')
      assert.deepEqual((await page.evaluate(() => window.__songs)).slice(0, 2), ['rematchIntro', 'rematch'], 'the rematch intro under their words, then the rematch theme')
    }
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('2v2: when one trainer of a tag team runs out, their partner sends in another to keep it 2-on-2', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // Half the trainers bring one Pokémon, half bring three: a tag team of one of each runs one trainer dry first.
    await page.evaluate(() => {
      for (const k in POOL_ALTS) delete POOL_ALTS[k]   // their main pools only, set here
      SCALPERS.forEach((T, i) => { POOLS[T.short] = i % 2 ? [{ name: 'RATTATA', min: 0 }, { name: 'PIDGEY', min: 0 }, { name: 'ZUBAT', min: 0 }] : [{ name: 'MAGIKARP', min: 0 }] })
    })
    // Every line the message box shows, as it shows it: these ones pass on their own in 120-200 ms, quicker than the
    // bot's log samples (it missed them now and then, so the test failed about one run in five).
    await page.evaluate(() => {
      window.__said = []; const msg = document.getElementById('msg')
      new MutationObserver(() => { const t = msg.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    let seen = null
    // Up to 20 duo battles: about one in four is the case (half are solo, and a tag team may pair two of a kind).
    for (let tries = 0; tries < 20 && !seen; tries++) {
      await page.evaluate(() => {
        const mk = (n) => { const m = individual(speciesByName(n), 60, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 3000 }); m.hp = 3000; return m }
        window.__vvm.party.splice(0, 9, mk('MACHAMP'), mk('ARCANINE'))
        window.__said.length = 0
      })
      await bot.encounter('duo')
      // A line types out a letter at a time: keep each one as it ended (not the steps that only lead to the next).
      const lines = await page.evaluate(() => window.__said.filter((t, k, all) => !(all[k + 1] ?? '').startsWith(t)))
      const i = lines.findIndex((l) => /is out of Pokémon!/.test(l))
      if (i >= 0) seen = lines.slice(i, i + 6)
    }
    assert.ok(seen, 'a tag battle where one trainer ran out while the other still had Pokémon')
    assert.ok(seen.some((l) => /sends in another!/.test(l)), `the partner fills the slot: ${seen.join(' | ')}`)
    assert.ok(seen.some((l) => /sent out|Go!/.test(l)), `and a Pokémon comes out: ${seen.join(' | ')}`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Hoenn and Sinnoh\'s League in play: Roxanne summoned from the Bag for the STONE BADGE (the cap rises), then the Hoenn League ladder from Sidney', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      v.setFame({ at: Date.now(), team: [] }); v.setRegion('hs'); v.setHsStarted(true); v.setRival(7)
      // A partner under the cap, strong enough that the battles are short: this is about the gym and the ladder, not the fight.
      const m = individual(speciesByName('TREECKO'), 15, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 3000, atk: 900, spa: 900, def: 900, spd: 900, spe: 900 }); m.hp = 3000
      v.party.splice(0, 9, m)
      HS_GYMS[0].team = ['NOSEPASS']; HOENN_ELITE[0].team = ['MIGHTYENA']
      summonItem(16); v.bag['summon:16'] = 1; v.renderTools()
    })
    const openBag = async (item) => {
      await page.evaluate(() => document.getElementById('home').click())
      for (let i = 0; i < 20 && !(await page.$('#sheetBody [data-tab]')); i++) {
        await page.waitForTimeout(400)
        await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
      }
      await page.dispatchEvent('#sheetBody [data-tab="battle"]', 'click'); await page.waitForTimeout(200)
      await page.dispatchEvent(`#sheetBody [data-item="${item}"]`, 'click'); await page.waitForTimeout(300)
      return page.textContent('#sheetBody')
    }
    const play = async (sel) => {
      await page.dispatchEvent(sel, 'click')
      let fought = false
      for (let i = 0; i < 60 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
      assert.ok(fought, `the battle started (${sel})`)
      for (let i = 0; i < 700; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    }
    // The gym: Roxanne of Rustboro, the first of Hoenn's eight.
    assert.match(await openBag('summon:16'), /ROXANNE.*RUSTBORO CITY GYM · ROCK TYPE.*Hoenn gym 1 of 8/s, "the summon's page: Roxanne, Hoenn's first gym")
    await play('#sheetBody [data-challenge="16"]')
    const gym = await page.evaluate(() => { const v = window.__vvm; return { hs: [...v.hsBadges], kj: v.badges.length, cap: v.hsCap(), summon: v.bag['summon:16'] ?? 0 } })
    assert.deepEqual(gym, { hs: [16], kj: 0, cap: 19, summon: 0 }, 'the STONE BADGE, the cap up to Lv 19, and Johto\'s badges untouched')
    assert.match(await page.textContent('#feedList'), /STONE BADGE.*level cap is now Lv 19/, 'Roxanne told you the new cap')
    // The Hoenn League: all eight badges, a ticket, and the ladder from Sidney.
    await page.evaluate(() => { const v = window.__vvm; for (let n = 17; n < 24; n++) v.hsBadges.push(n); v.bag[v.leagueKey()] = 1; v.renderTools() })
    assert.equal(await page.evaluate(() => window.__vvm.leagueKey()), 'summon:hoenn')
    const ladder = await openBag('summon:hoenn')
    assert.match(ladder, /SIDNEY.*PHOEBE.*GLACIA.*DRAKE.*WALLACE/s, 'the ladder shows all five'); assert.match(ladder, /CHALLENGE SIDNEY/)
    await play('#sheetBody [data-elite="hoenn"]')
    const r = await page.evaluate(() => ({ step: window.__vvm.hs.hoennStep, ticket: window.__vvm.bag['summon:hoenn'] ?? 0 }))
    if (r.step === 1) assert.equal(r.ticket, 1, 'won: the ticket stays for Phoebe')
    else assert.deepEqual([r.step, r.ticket], [0, 0], 'lost: the ticket is used up')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('guard, heavy blows and stun, played: a red ring dodged fills the stun bar until the foe is stunned (1v1); a guard spent to nothing breaks (2v2), and a leader goes for it (1v1)', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, mk = (n) => { const m = individual(speciesByName(n), 60, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 6000 }); m.hp = 6000; return m }
      v.party.splice(0, 9, mk('MACHAMP'), mk('ARCANINE')); for (let i = 0; i < 8; i++) if (!v.badges.includes(i)) v.badges.push(i)
      window.__autoParry = true   // testing: a PERFECT parry, jump or (a red ring) dodge every time
      // The sounds asked for (a heavy blow has its own wind-up).
      window.__sfx = []; const play = Sound.sfx; Sound.sfx = (n, ...a) => { window.__sfx.push(n); return play.call(Sound, n, ...a) }
      window.__rules = { HEAVY: { ...HEAVY }, STUN: { ...STUN }, GUARD: { ...GUARD } }
      // Every pop and line as it shows (they pass quicker than the bot's samples), and the guard and stun bars' widths.
      window.__pops = []; window.__said = []; window.__bars = { guard: [], stun: [] }
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('pop')) window.__pops.push(n.textContent) }).observe(document.body, { childList: true, subtree: true })
      const msg = document.getElementById('msg')
      new MutationObserver(() => { const t = msg.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(msg, { childList: true, subtree: true, characterData: true })
      setInterval(() => { for (const [k, sel] of [['guard', '#pguard, .gd2 i'], ['stun', '#estun, .sd2 i']]) for (const el of document.querySelectorAll(sel)) if (el.offsetParent) window.__bars[k].push(parseFloat(el.style.width) || 0) }, 40)
    })
    // A rematch with the rules bent so each thing happens soon; once it has, the party hits hard enough to finish.
    const fight = async (id, duo, bend, seen) => {
      await page.evaluate(([id, duo, bend]) => {
        const rules = { HEAVY, STUN, GUARD }
        for (const k in rules) Object.assign(rules[k], window.__rules[k], bend[k])
        for (const m of window.__vvm.party) { m.stats = statsAt(m, m.level); Object.assign(m.stats, { hp: 6000 }); m.hp = 6000; m.status = null }
        window.__pops.length = 0; window.__said.length = 0; window.__bars.guard.length = 0; window.__bars.stun.length = 0; window.__sfx.length = 0
        window.__rm = false; window.__vvm.rematchBattle(id, duo).then(() => { window.__rm = true })
      }, [id, duo, bend])
      let done = false
      for (let i = 0; i < 1200 && !(await page.evaluate(() => window.__rm)); i++) {
        await bot.step()
        if (!done && (await page.evaluate(seen))) { done = true; await page.evaluate(() => { for (const m of window.__vvm.party) m.stats.atk = m.stats.spa = 9000 }) }
      }
      return page.evaluate(() => ({ pops: [...window.__pops], said: [...window.__said], guard: [...window.__bars.guard], stun: [...window.__bars.stun], done: window.__rm, heavySfx: window.__sfx.filter((n) => n === 'heavy').length }))
    }
    // 1v1: every strong single blow heavy, and a small stun bar.
    const one = await fight('gym_5', false, { HEAVY: { chance: 1, hard: 1, power: 0 }, STUN: { hard: 25, max: 25 } },
      () => window.__pops.includes('STUNNED!') && window.__pops.includes('PERFECT DODGE!'))
    assert.ok(one.done, '1v1: the rematch finished')
    assert.ok(one.pops.includes('HEAVY! DODGE IT'), `1v1: a red ring, called out (${one.pops.slice(0, 30).join(' | ')})`)
    assert.ok(one.heavySfx > 0, '1v1: with its own wind-up sound')
    assert.ok(one.pops.includes('PERFECT DODGE!'), '1v1: dodged, PERFECT')
    assert.ok(one.pops.includes('STUNNED!'), '1v1: the foe stunned')
    assert.ok(one.said.some((l) => /is stunned/.test(l)), `1v1: and told so (${one.said.filter((l) => /stun/i.test(l)).join(' | ')})`)
    assert.ok(one.stun.some((w) => w >= 100), '1v1: the stun bar filled')
    // 2v2: no heavy blows, and one PERFECT parry spends the whole guard.
    const two = await fight('gym_2', true, { HEAVY: { chance: 0, hard: 0 }, GUARD: { perfect: 150 } },
      () => window.__pops.some((p) => /GUARD BROKEN/.test(p)))
    assert.ok(two.done, '2v2: the rematch finished')
    assert.ok(two.pops.includes('GUARD BREAK!'), `2v2: the guard broke (${two.pops.slice(0, 30).join(' | ')})`)
    assert.ok(two.pops.some((p) => /GUARD BROKEN: CAN'T DEFEND/.test(p)), '2v2: and the next hit couldn\'t be defended')
    assert.ok(two.guard.some((w) => w === 0) && two.guard.some((w) => w >= 50), '2v2: the guard bar emptied, then came back')
    assert.ok(two.stun.some((w) => w > 0), '2v2: your strikes filled a foe\'s stun bar')
    // 1v1 again, a guard spent at once: the leader sees the opening and puts its hardest hit through it.
    const three = await fight('gym_5', false, { HEAVY: { chance: 0, hard: 0 }, GUARD: { perfect: 150 } },
      () => window.__said.some((l) => /saw an opening!/.test(l)))
    assert.ok(three.done, '1v1 (broken guard): the rematch finished')
    assert.ok(three.said.some((l) => /saw an opening!/.test(l)), `1v1: the leader went for the broken guard (${three.said.filter((l) => /GUARD|opening/i.test(l)).slice(0, 4).join(' | ')})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('your look: after the orientation Alex has you pick a character and colours (no pose: the game picks it), says it can be changed later in Profile (NOT YET goes back), and mentions Settings for your display name; with none picked, he asks on a later tap', { skip: quick }, async () => {
  const g = await openGame({ look: true })
  try {
    const { page, bot } = g
    // Every line Alex says (#say), as it shows.
    await page.evaluate(() => {
      window.__said = []
      const el = document.getElementById('say')
      new MutationObserver(() => { const t = el.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(el, { childList: true, subtree: true, characterData: true })
    })
    const shown = (id) => page.evaluate((id) => document.getElementById(id)?.style.display === 'block', id)
    await page.click('#mPlay'); await page.click('#tts')
    for (let i = 0; i < 700 && !(await shown('pLook')); i++) await bot.step()
    assert.ok(await shown('pLook'), 'the picker, at the end of the orientation')
    const first = await page.evaluate(() => ({ won: window.__vvm.party.length > 0, faces: document.querySelectorAll('#lookStrip .lface').length, cols: document.querySelectorAll('#lookCols .lface').length,
      name: document.getElementById('lookName').textContent, fig: document.getElementById('lookFig').getAttribute('src') }))
    assert.ok(first.faces >= 20 && first.cols === 4, `every character's face, and four colours (${first.faces}, ${first.cols})`)
    assert.match(first.fig, /^\/characters\/CH001\/original\/neutral\.webp$/, 'the first character, in their own colours, relaxed')
    assert.equal(await page.locator('#pLook [data-lpose]').count(), 0, 'no pose to pick: the game picks it')
    // The sixth character, their third colours.
    await page.click('#lookStrip [data-lc="5"]')
    await page.click('#lookCols [data-lp="2"]')
    const want = await page.evaluate(async () => { const cat = (await (await fetch('/characters/catalog.json')).json()).characters; return { c: cat[5].id, p: cat[5].palettes[2].slug } })
    assert.equal(await page.getAttribute('#lookFig', 'src'), `/characters/${want.c}/${want.p}/neutral.webp`, 'the figure follows the taps')
    // A: are you sure? B: not yet, back to looking. Then A, A.
    await page.keyboard.press('x'); assert.ok(await shown('pLookOk'), 'asked to be sure')
    await page.keyboard.press('z'); assert.ok(await shown('pLook'), 'NOT YET: back to the picker')
    await page.keyboard.press('x'); await page.keyboard.press('x')
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    // (The game saves as the orientation ends, a moment after the machine is back on screen.)
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('vvm-save') ?? '{}').look, null, { timeout: 8000 }).catch(() => {})
    const r = await page.evaluate(() => ({ look: window.__vvm.look, due: window.__vvm.lookDue(), said: [...window.__said], saved: JSON.parse(localStorage.getItem('vvm-save') ?? '{}').look, notes: window.__vvm.bag.notes ?? 0 }))
    assert.deepEqual(r.look, { ...want, pose: 'neutral' }, 'your look, relaxed (its pose in the app)')
    assert.deepEqual(r.saved, r.look, 'kept in the save')
    assert.equal(r.notes, 1, "his notes came first, as before")
    const has = (re) => r.said.some((l) => re.test(l))
    assert.ok(has(/know you by your picture/) && has(/change them later/) && has(/Profile/), `Alex says why, and that it can be changed later in Profile (${r.said.slice(-4).join(' | ')})`)
    assert.ok(has(/display name/) && has(/Settings/), 'and where to change your display name')
    assert.equal(r.due, false, 'once picked, never again')
    // A player who had the orientation and the lesson before looks came in: Alex catches them on their next tap.
    await page.evaluate(() => { const v = window.__vvm; v.setLook(null); v.setLesson(false); window.__said.length = 0 })
    assert.equal(await page.evaluate(() => window.__vvm.lookDue()), false, 'not before the lesson (it comes after it)')
    await page.evaluate(() => window.__vvm.setLesson(true))
    assert.equal(await page.evaluate(() => window.__vvm.lookDue()), true, 'due after the orientation and the lesson, with none picked')
    await page.evaluate(() => document.getElementById('home').click())
    for (let i = 0; i < 60 && !(await shown('pLook')); i++) await bot.step()
    assert.ok(await shown('pLook'), 'the next tap: Alex, with the picker')
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    const late = await page.evaluate(() => ({ look: window.__vvm.look, due: window.__vvm.lookDue(), said: [...window.__said] }))
    assert.ok(late.said.some((l) => /forgot something/.test(l)), `he says he forgot (${late.said.slice(0, 2).join(' | ')})`)
    assert.ok(late.look?.c && !late.due, `picked (${JSON.stringify(late.look)}), and not due again`)
    assert.deepEqual(g.errors, [])
    assert.deepEqual(g.missing.filter((u) => /characters/.test(u)), [], 'every picture was there')
  } finally { await g.close() }
})

test('ghost teams: your first four go up once a day, and other players\' ghosts turn up at the machine as trainers to battle', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // Six in the party: only the first four go up.
    await page.evaluate(() => {
      const v = window.__vvm
      for (const n of ['GENGAR', 'ARCANINE', 'LAPRAS', 'SNORLAX', 'GYARADOS']) { const m = individual(speciesByName(n), 40, Math.random); m.hp = m.stats.hp; learnAtLevel(m); v.party.push(m) }
      for (const m of v.party) m.hp = m.stats.hp
      v.renderTools()
    })
    await page.evaluate(() => window.__vvm.submitGhost())
    await page.waitForFunction(() => window.__vvm.myGhost.day && window.__vvm.ghostList?.length, null, { timeout: 15000 })
    const mine = await page.evaluate(() => window.__vvm.myGhost)
    assert.equal(mine.day, new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }), 'today\'s ghost is up')
    assert.ok(mine.team.length >= 1 && mine.team.length <= 4, `at most four (${mine.team.length})`)
    // Once a day: a later save with a different lead doesn't replace it.
    const again = await page.evaluate(async () => { const v = window.__vvm, was = JSON.stringify(v.myGhost.team); v.party.reverse(); await v.submitGhost(); v.party.reverse(); return JSON.stringify(v.myGhost.team) === was })
    assert.ok(again, 'the same team all day')
    assert.ok(await page.evaluate(() => window.__vvm.ghostList.every((x) => x.team.length >= 1 && x.team.length <= 4)), 'every ghost has one to four')
    assert.equal(await page.evaluate(() => document.getElementById('ghostBar')), null, 'no bar: ghosts are met at the machine')
    // Each ghost looks like its player: give them all one character's colourway, and that's who turns up.
    const want = await page.evaluate(async () => {
      const cat = await (await fetch('/characters/catalog.json')).json(), c = cat.characters[0], p = c.palettes.at(-1)
      for (const x of window.__vvm.ghostList) { x.look = { c: c.id, p: p.slug }; x.intro = ['Hello from my ghost team!'] }
      return `/characters/${c.id}/${p.slug}/challenge.webp`
    })
    // Every pose the ghost stands on the field in.
    await page.evaluate(() => {
      const img = document.querySelector('#trainer img'); window.__poses = []
      new MutationObserver(() => { const k = (img.getAttribute('src') ?? '').split('?')[0].split('/').pop(); if (k && window.__poses.at(-1) !== k) window.__poses.push(k) }).observe(img, { attributes: true, attributeFilter: ['src'] })
    })
    // A tap that meets a ghost.
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    await page.selectOption('#nextTap', 'ghost'); await page.evaluate(() => document.activeElement?.blur())
    await page.evaluate(() => document.getElementById('home').click())
    await page.waitForFunction(() => document.getElementById('vs').style.display === 'block' && /GHOST/.test(document.getElementById('vs').textContent), null, { timeout: 15000 })
    assert.equal(new URL(await page.evaluate(() => document.getElementById('vsImg').src)).pathname, want, 'the ghost is dressed as its player\'s character')
    await page.waitForFunction(() => document.getElementById('say')?.textContent === 'Hello from my ghost team!', null, { timeout: 15000 })   // and says what its player wrote
    let fought = false
    for (let i = 0; i < 60 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    assert.ok(fought, 'a ghost battle happened on the tap')
    for (let i = 0; i < 900; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    const r = await page.evaluate(() => ({ beat: window.__vvm.ghostBeat, saved: Object.values(localStorage).some((v) => v.includes('"ghostBeat"')) }))
    const won = g.log.some((l) => /You beat (MAYA|SAM|JO)'s ghost team/.test(l))
    if (won) assert.equal(r.beat.keys.length, 1, 'won: that ghost is beaten for today, and won\'t turn up again today')
    else assert.ok(g.log.some((l) => /ghost team won/.test(l)), 'lost: the ghost says so')
    // In battle they stand in their Challenge pose; after it, Defeated if you won and Victory if they did.
    const poses = await page.evaluate(() => window.__poses)
    assert.equal(poses[0], 'challenge.webp', `in battle, the Challenge pose (${poses})`)
    assert.ok(poses.slice(0, -1).every((k) => k === 'challenge.webp'), `only the Challenge pose until the end (${poses})`)
    assert.equal(poses.at(-1), won ? 'defeated.webp' : 'victory.webp', `then ${won ? 'Defeated' : 'Victory'} (${poses})`)
    assert.ok(r.saved, 'the ghosts you\'ve beaten are in the save')
    assert.deepEqual(g.missing.filter((u) => /characters/.test(u)), [], 'every picture was there')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('held items in play: Leftovers heal your Pokémon at the end of a turn, and a wild Pokémon can be carrying one', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot, log } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const m = individual(speciesByName('CHARMANDER'), 20, Math.random); learnAtLevel(m)
      m.stats.atk = m.stats.spa = 1   // weak hits, so the battle lasts a few turns
      m.hp = Math.floor(m.stats.hp / 2); m.item = 'leftovers'
      window.__vvm.party.splice(0, 9, m); window.__forceWild = 'MAGIKARP'; window.__forceWildHold = 'lumberry'
    })
    const from = log.length
    assert.ok(await bot.encounter('wild', 60), 'a wild battle started')
    const r = await page.evaluate(() => ({ foeItem: window.__battleFoe?.()?.item, hp: window.__vvm.party[0].hp, half: Math.floor(window.__vvm.party[0].stats.hp / 2) }))
    assert.ok(log.slice(from).some((l) => /restored a little HP/.test(l) && /LEFTOVERS/.test(l)), 'the Leftovers line')
    assert.ok(r.hp > r.half, `HP came back: ${r.hp} from ${r.half}`)
    assert.equal(r.foeItem, 'lumberry', 'the wild one carries what it was given')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('feints, played: read every time, the leader has words for it after each, never the same twice', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, mk = (n) => { const m = individual(speciesByName(n), 40, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 6000, atk: 5, spa: 5 }); m.hp = 6000; return m }
      v.party.splice(0, 9, mk('MACHAMP')); for (let i = 0; i < 8; i++) if (!v.badges.includes(i)) v.badges.push(i)
      window.__forceTell = 'feint'; window.__autoParry = true   // testing: every attack a feint, read every time
      GYMS[0].team = ['PIDGEOT']; GYMS[0].alts = []   // one Pokémon, for a shorter battle
      window.__quips = []; const say = document.getElementById('say'), hint = document.getElementById('hint')
      new MutationObserver(() => { if (hint.textContent && say.textContent !== window.__quips.at(-1)) window.__quips.push(say.textContent) }).observe(hint, { childList: true, subtree: true, characterData: true })
      window.__rm = false; v.rematchBattle('gym_0', false).then(() => { window.__rm = true })
    })
    const words = await page.evaluate(() => ({ read: [...FEINT_QUIPS.FALKNER.read, ...TELL_QUIP.feintRead, ...TELL_QUIP.clean.map((l) => [l])].map((x) => x[0]),
      hit: [...FEINT_QUIPS.FALKNER.hit, [TELL_QUIPS.FALKNER], ...TELL_QUIP.feint, ...TELL_QUIP.hit.map((l) => [l])].map((x) => x[0]) }))
    for (let i = 0; i < 1500 && !(await page.evaluate(() => window.__rm)); i++) {
      await bot.step()
      if (await page.evaluate(() => window.__quips.length >= 6)) await page.evaluate(() => { for (const m of window.__vvm.party) m.stats.atk = m.stats.spa = 9000 })
    }
    const said = await page.evaluate(() => window.__quips)
    const read = said.filter((l) => words.read.includes(l)), hit = said.filter((l) => words.hit.includes(l))
    assert.ok(read.length >= 3, `read feints get their own words (${said.join(' | ')})`)
    assert.equal(new Set([...read, ...hit]).size, read.length + hit.length, `never the same line twice (${said.join(' | ')})`)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})
