// The battle game in a real browser: a Potion on the bench, Herb's first story battle, and the Pokémon Center's free and paid heals, played. Alex's friendly battle in Hoenn. Silver after Wallace.
// Part of `npm run test:rpg` (see game.test.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openGame } from './harness.mjs'

const quick = !!process.env.RPG_QUICK

test('the Pokémon Center: three free heals a day, then paid ones; back the next day, and kept in the save', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const heal = async () => {
      for (let i = 0; i < 20 && !(await page.$('#sheet.open #sheetBody [data-heal]')); i++) {
        await page.waitForTimeout(400)
        await page.evaluate(() => { for (const m of window.__vvm.party) m.hp = 1; document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tParty').click() })
      }
      const before = await page.evaluate(() => ({ off: document.querySelector('[data-heal]').disabled, text: document.querySelector('[data-heal] small').textContent, wallet: window.__vvm.wallet }))
      if (!before.off) await page.evaluate(() => document.querySelector('[data-heal]').click())
      await page.waitForFunction(() => !/Paying/.test(document.querySelector('#sheetBody .toast')?.textContent ?? ''))   // a paid heal settles
      const after = await page.evaluate(() => ({ full: window.__vvm.party.every((m) => m.hp === m.stats.hp), text: document.querySelector('[data-heal] small').textContent, toast: document.querySelector('#sheetBody .toast')?.textContent ?? '', wallet: window.__vvm.wallet }))
      await page.evaluate(() => document.getElementById('sheetClose').click()); await page.waitForTimeout(300)
      return { before, after }
    }
    await page.evaluate(() => document.getElementById('home').click())   // back to idle from the screen the tutorial ends on
    // One in the Box, hurt and poisoned: the Pokémon Center heals the party only.
    await page.evaluate(() => { const m = individual(speciesByName('PIDGEY'), 10, Math.random); m.hp = 1; m.status = 'psn'; window.__vvm.box.push(m) })
    const boxed = () => page.evaluate(() => { const m = window.__vvm.box.at(-1); return { hp: m.hp, status: m.status } })
    const price = await page.evaluate(() => window.__vvm.healPrice)
    for (let n = 1; n <= 3; n++) {
      const h = await heal()
      assert.equal(h.before.off, false, `free heal ${n} is there`)
      assert.match(h.before.text, new RegExp(`free — ${4 - n} left today`))
      assert.ok(h.after.full, `free heal ${n} heals the party`); assert.equal(h.after.wallet, h.before.wallet, 'and costs nothing')
      assert.deepEqual(await boxed(), { hp: 1, status: 'psn' }, `free heal ${n} leaves the Box alone`)
    }
    // The fourth: paid.
    const paid = await heal()
    assert.equal(paid.before.off, false, 'after the free ones, a heal can still be bought')
    assert.match(paid.before.text, new RegExp(`for ${price.toFixed(2)} tk`))
    assert.ok(paid.after.full, 'the paid heal heals the party')
    assert.equal(paid.after.wallet, Math.round((paid.before.wallet - price) * 100) / 100, 'and takes the price from your tokens')
    assert.match(paid.after.toast, /That was 0\.50 tk/)
    const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }))
    const saved = await page.evaluate((d) => Object.values(localStorage).some((v) => v.includes(`"heals":{"day":"${d}","used":4}`)), today)
    assert.ok(saved, "today's heals are in the save")
    await page.evaluate(() => window.__vvm.setHeals({ day: '2000-01-01', used: 9 }))   // as if they were used on an earlier day
    const nextDay = await heal()
    assert.match(nextDay.before.text, /free — 3 left today/, 'a new day brings the free heals back')
    assert.equal(nextDay.after.wallet, nextDay.before.wallet)
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('glitchers: after two badges, Herb is at the machine on your next tap; the battle plays and is saved', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const before = await page.evaluate(() => { const v = window.__vvm; v.setRival(1); const was = v.storyDue(); v.badges.push(0, 1); for (const m of v.party) m.hp = m.stats.hp; return { was, now: v.storyDue(), alex: v.rivalDue() } })
    assert.deepEqual(before, { was: null, now: 'HERB', alex: false }, 'Herb\'s first battle is due after two badges')
    assert.ok(await bot.encounter(''), 'a battle happened on the next tap')
    const r = await page.evaluate(() => ({ herb: { ...window.__vvm.story.HERB }, music: window.__audioLog.filter((e) => e.kind === 'music').map((e) => e.name),
      saved: Object.values(localStorage).some((v) => v.includes('"story":{"HERB":{"step"')) }))
    assert.ok(r.music.includes('vs') && r.music.includes('gym'), `the encounter music, then the battle theme: ${r.music.join(', ')}`)
    if (r.herb.step === 1) assert.deepEqual(r.herb, { step: 1, wait: 0, lost: false }, 'won: on to battle 2')
    else assert.deepEqual(r.herb, { step: 0, wait: 3, lost: true }, 'lost: the same battle again, a few taps later')
    assert.ok(r.saved, 'Herb\'s progress is in the save')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('in battle, a Potion can go to a Pokémon on the bench, in 1v1 and 2v2', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const shown = (p) => page.evaluate((p) => getComputedStyle(document.getElementById(p)).display !== 'none' && !!document.querySelector(`#${p} [data-act]`), p)
    const tap = (sel) => page.dispatchEvent(sel, sel.startsWith('#pBag [data-act="potion"]') ? 'click' : 'pointerdown')   // (the Bag's scrolling list answers clicks)
    /** A team: the first ones full, the last on 1 HP; a Potion in the Bag; then a tap for `kind`, up to the command menu. */
    async function setUp(kind, names) {
      await page.evaluate((names) => {
        const v = window.__vvm
        v.party.splice(0, 9, ...names.map((n) => { const m = individual(speciesByName(n), 20, Math.random); m.hp = m.stats.hp; return m }))
        v.party.at(-1).hp = 1; v.bag.potion = 1; v.renderTools()
      }, names)
      await page.selectOption('#nextTap', kind); await page.evaluate(() => document.activeElement?.blur())
      for (let tries = 0; tries < 5 && !(await shown('pMain')); tries++) {
        await page.evaluate(() => document.getElementById('home').click())
        for (let i = 0; i < 40 && !(await shown('pMain')); i++) { await page.keyboard.press('x'); await page.waitForTimeout(250) }
      }
      assert.ok(await shown('pMain'), `${kind}: the command menu came up`)
    }
    const hurtHp = () => page.evaluate(() => window.__vvm.party.at(-1).hp)

    // 1v1: the one out is at full HP, so the Potion goes to the bench, chosen from your party.
    await setUp('wild', ['PIKACHU', 'EEVEE'])
    await tap('#pMain [data-act="bag"]'); await page.waitForTimeout(300)
    assert.doesNotMatch(await page.getAttribute('#pBag [data-act="potion"]', 'class'), /\boff\b/, 'the Potion is usable: someone on the bench is hurt')
    await tap('#pBag [data-act="potion"]'); await page.waitForTimeout(300)
    assert.ok(await shown('pParty'), 'it asks which Pokémon')
    assert.match(await page.textContent('#pParty'), /EEVEE/); assert.doesNotMatch(await page.textContent('#pParty'), /PIKACHU/, 'only the ones it can help')
    await tap('#pParty [data-act="r0"]')
    for (let i = 0; i < 20 && (await hurtHp()) === 1; i++) await page.waitForTimeout(200)
    assert.ok((await hurtHp()) > 1, 'the benched EEVEE recovered HP')
    assert.equal(await page.evaluate(() => window.__vvm.bag.potion), 0)
    for (let i = 0; i < 400; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }

    // 2v2: two out, one on the bench on 1 HP; the Potion's only target is the bench, so it goes straight there.
    await setUp('duo', ['PIKACHU', 'EEVEE', 'PSYDUCK'])
    await tap('#pMain [data-act="bag"]'); await page.waitForTimeout(300)
    await tap('#pBag [data-act="potion"]'); await page.waitForTimeout(300)
    for (let i = 0; i < 300 && (await hurtHp()) === 1 && (await bot.inBattle()); i++) await bot.step()
    assert.ok((await hurtHp()) > 1, 'the benched PSYDUCK recovered HP in the 2v2')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the daily challenge: offered under the machine, won once a day for a pack and tokens', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot, log } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, m = individual(speciesByName('CHARIZARD'), 40, Math.random); learnAtLevel(m)
      Object.assign(m.stats, { hp: 2000, atk: 900, spa: 900, def: 900, spd: 900, spe: 900 }); m.hp = m.stats.hp   // the test is about the challenge, not the fight
      v.party.splice(0, 9, m); if (!v.badges.includes(0)) v.badges.push(0)
      document.getElementById('home').click()
    })
    await page.waitForFunction(() => !document.getElementById('dailyBar').hidden, null, { timeout: 10000 })
    const bar = await page.textContent('#dailyBar')
    assert.match(bar, /DAILY CHALLENGE · ([A-Z]+ TYPES|HIGH [A-Z. ]+) ·/, 'the bar names the day\'s theme')
    const from = log.length, wallet = await page.evaluate(() => window.__vvm.wallet)
    await page.waitForTimeout(1500); await page.waitForFunction(() => !document.getElementById('dailyBar').hidden)   // shown once the machine has settled
    await page.click('#dailyBar')
    for (let i = 0; i < 400 && !(await page.evaluate(() => window.__vvm.dailyWon)); i++) await bot.step()
    for (let i = 0; i < 200 && !(await bot.atHome()); i++) await bot.step()
    const r = await page.evaluate(() => ({ won: window.__vvm.dailyWon, wallet: window.__vvm.wallet, saved: JSON.parse(localStorage.getItem('vvm-save')).dailyWon, hidden: document.getElementById('dailyBar').hidden }))
    assert.ok(r.won && r.saved === r.won, 'won today, and saved')
    assert.match(log.slice(from).join(' | '), /Your prize/, 'a pack')
    assert.ok(r.wallet > wallet, 'and tokens')
    await page.waitForTimeout(1500)
    assert.equal(await page.evaluate(() => document.getElementById('dailyBar').hidden), true, 'and no more today')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('a caught Pokémon is saved at once, before its summary is dismissed: a roaming legendary caught is in the save, and no longer roaming', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm, party = v.party
      while (party.length < 6) { const m = individual(speciesByName('SNORLAX'), 100, Math.random); m.hp = m.stats.hp; learnAtLevel(m); party.push(m) }   // a full party: the catch goes to the Box
      v.bag.ball = 5; window.__forceShakes = 4
    })
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    await page.selectOption('#nextTap', 'legend'); await page.evaluate(() => document.activeElement?.blur())
    let fought = false
    for (let i = 0; i < 40 && !fought; i++) { await page.evaluate(() => document.getElementById('home').click()); await bot.step(); fought = await bot.inBattle() }
    assert.ok(fought, 'a legendary battle')
    const caught = await page.evaluate(() => Object.entries(window.__vvm.ROAM).map(([k, m]) => [k, JSON.stringify(m.ivs)]))
    // One ball (it can't miss), then stop at the summary: its CONTINUE isn't pressed.
    for (let i = 0; i < 200; i++) {
      const at = await page.evaluate(() => {
        const shown = (id) => { const p = document.getElementById(id); return p && p.style.display !== 'none' && p.offsetParent }
        if (/was sent to BOX/.test(document.getElementById('msg')?.textContent ?? '')) return 'summary'
        if (shown('pBag')) { document.querySelector('#pBag [data-act="ball"]')?.click(); return 'bag' }
        if (shown('pMain')) { document.querySelector('#pMain [data-act="bag"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return 'main' }
        return ''
      })
      if (at === 'summary') break
      if (!at) await bot.step(); else await page.waitForTimeout(300)
    }
    await page.waitForTimeout(400)
    const r = await page.evaluate((before) => {
      const save = JSON.parse(localStorage.getItem('vvm-save')), names = before.map(([k]) => k)
      const got = save.box.find((m) => names.includes(m.name))
      return { summary: /was sent to BOX/.test(document.getElementById('msg').textContent), got: got && { name: got.name, roamer: got.roamer, ivs: JSON.stringify(got.ivs), hp: got.hp, max: got.stats.hp },
        wasRoaming: got && before.find(([k]) => k === got.name)?.[1], roamingNow: got && JSON.stringify(save.roam[got.name]?.ivs) }
    }, caught)
    assert.ok(r.summary, 'still on the summary')
    assert.ok(r.got, 'the legendary is in the saved Box already')
    assert.equal(r.got.ivs, r.wasRoaming, 'the very one that was roaming'); assert.equal(r.got.roamer, false); assert.equal(r.got.hp, r.got.max)
    assert.notEqual(r.roamingNow, r.wasRoaming, 'and a fresh one roams in its place, in the same save')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('double battles: a ticket in the Bag brings a pair, three each, for tokens and a Move Disc from each', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    // Brock and Misty beaten, a ticket for them, and one Pokémon able to fight: not enough for a 2v2.
    await page.evaluate(() => {
      const v = window.__vvm, mk = (n) => { const m = individual(speciesByName(n), 80, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 4000, atk: 6000, spa: 6000, def: 900, spd: 900, spe: 900 }); m.hp = m.stats.hp; return m }   // the test is about the double battle, not the fight
      const fainted = mk('VENUSAUR'); fainted.hp = 0
      v.party.splice(0, 9, mk('CHARIZARD'), fainted); v.badges.push(...[...Array(10).keys()].filter((i) => !v.badges.includes(i)))
      v.pairItem('brock_misty'); v.bag['double:brock_misty'] = 1; v.renderTools()
      document.getElementById('home').click()   // back to idle from the screen the tutorial ends on
    })
    // The Bag's Other pocket, where the ticket is.
    const openTicket = async () => {
      for (let i = 0; i < 20 && !(await page.$('#sheet.open #sheetBody [data-pair="brock_misty"]')); i++) {
        await page.waitForTimeout(400)
        await page.evaluate(() => { document.querySelectorAll('.tool').forEach((t) => { t.disabled = false }); document.getElementById('tBag').click() })
        await page.waitForTimeout(200); await page.evaluate(() => document.querySelector('#sheetBody [data-tab="battle"]')?.click())
      }
      return page.evaluate(() => { const b = document.querySelector('[data-pair="brock_misty"]'); return { name: b.querySelector('b').textContent, faces: b.querySelectorAll('.pairic img').length } })
    }
    assert.deepEqual(await openTicket(), { name: 'BROCK & MISTY', faces: 2 }, 'the ticket in the Bag, with both faces')
    await page.dispatchEvent('#sheetBody [data-pair="brock_misty"]', 'click'); await page.waitForTimeout(300)
    assert.match(await page.evaluate(() => document.getElementById('sheetBody').textContent), /needs two Pokémon ready to fight/, 'one able to fight: not a 2v2')
    assert.equal(await page.evaluate(() => window.__vvm.bag['double:brock_misty']), 1, 'and the ticket isn\'t spent')
    await page.evaluate(() => { const v = window.__vvm; for (const m of v.party) m.hp = m.stats.hp; document.getElementById('sheetClose').click() })
    await page.waitForTimeout(500)
    const before = await page.evaluate(() => { const v = window.__vvm; return { wallet: v.wallet, discs: Object.keys(v.bag).filter((k) => k.startsWith('disc:')).reduce((n, k) => n + v.bag[k], 0) } })
    const from = g.log.length
    await page.evaluate(() => { const play = Sound.music; window.__songs = []; Sound.music = (name, ...a) => { window.__songs.push(name); return play.call(Sound, name, ...a) } })   // the songs asked for
    await openTicket()
    await page.dispatchEvent('#sheetBody [data-pair="brock_misty"]', 'click')
    const done = () => g.log.slice(from).some((l) => /MISTY gave you a MOVE DISC|Another ticket/.test(l))
    for (let i = 0; i < 1500 && !(done() && (await bot.atHome())); i++) await bot.step()
    const lines = g.log.slice(from).join(' | ')
    assert.match(lines, /BROCK and MISTY.*want to battle/, 'both of them')
    assert.match(lines, /BROCK sent out/); assert.match(lines, /MISTY sent out/)
    assert.match(lines, /BROCK gave you a MOVE DISC/, 'won: a Move Disc from Brock'); assert.match(lines, /MISTY gave you a MOVE DISC/, 'and one from Misty')
    const after = await page.evaluate(() => { const v = window.__vvm; return { wallet: v.wallet, ticket: v.bag['double:brock_misty'], discs: Object.keys(v.bag).filter((k) => k.startsWith('disc:')).reduce((n, k) => n + v.bag[k], 0) } })
    assert.equal(after.discs, before.discs + 2); assert.equal(after.ticket, 0, 'the ticket is spent')
    assert.equal(Math.round((after.wallet - before.wallet) * 100) / 100, 6, 'and 6 tokens')
    assert.deepEqual((await page.evaluate(() => window.__songs)).slice(0, 2), ['rematchIntro', 'rematch'], 'the rematch intro under their words, then the rematch theme')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test("Alex's friendly battle in Hoenn, played: due after the region's first badge, in his Hoenn & Sinnoh look, then the second after the fourth", { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    const before = await page.evaluate(() => {
      const v = window.__vvm
      v.setFame({ at: Date.now(), team: [] }); v.setRegion('hs'); v.setHsStarted(true); v.setRival(7)
      // A partner under the cap, strong enough to win: this is about who turns up and how he looks.
      const m = individual(speciesByName('TREECKO'), 16, Math.random); learnAtLevel(m); Object.assign(m.stats, { hp: 3000, atk: 900, spa: 900, def: 900, spd: 900, spe: 900 }); m.hp = 3000
      v.party.splice(0, 9, m)
      const none = v.hsRivalDue()
      v.hsBadges.push(16)
      return { none, due: v.hsRivalDue() }
    })
    assert.deepEqual(before, { none: false, due: true }, 'due with Hoenn\'s first badge, not before')
    // Every VS picture and talking face as it shows.
    await page.evaluate(() => {
      window.__seen = []
      for (const id of ['vsImg', 'face']) new MutationObserver(() => window.__seen.push(document.getElementById(id).getAttribute('src'))).observe(document.getElementById(id), { attributes: true, attributeFilter: ['src'] })
    })
    for (let i = 0; i < 30 && !(await bot.atHome()); i++) await bot.step()
    // A plain tap (a state screen needs one back to idle first): he's waiting there.
    let fought = false
    for (let tries = 0; tries < 5 && !fought; tries++) {
      await page.evaluate(() => document.getElementById('home').click())
      for (let i = 0; i < 25 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    }
    assert.ok(fought, 'the tap brought Alex\'s battle')
    for (let i = 0; i < 700; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    const r = await page.evaluate(() => ({ seen: [...new Set(window.__seen)], rival: { ...window.__vvm.hs.rival }, due: window.__vvm.hsRivalDue(), save: window.__vvm.saveData()?.hs?.rival?.step }))
    assert.ok(r.seen.includes('/rpg/a/alex-hs-vs.jpg') && r.seen.includes('/rpg/a/alex-hs-face.jpg'), `his Hoenn & Sinnoh VS and face (${r.seen.join(' ')})`)
    assert.ok(!r.seen.some((s) => /rival-\d|alex-(vs|face)\./.test(s ?? '')), 'none of his other looks')
    assert.deepEqual([r.rival.step, r.due, r.save], [1, false, 1], 'won: on to the next, not due yet, and saved')
    // The second: due with four Hoenn badges (Flannery's).
    const second = await page.evaluate(() => { const v = window.__vvm, at3 = (v.hsBadges.push(17, 18), v.hsRivalDue()); v.hsBadges.push(19); return [at3, v.hsRivalDue()] })
    assert.deepEqual(second, [false, true], 'the second friendly battle: due with the fourth Hoenn badge, not before')
    // The fourth: only once you're Hoenn's Champion.
    const fourth = await page.evaluate(() => { const v = window.__vvm; v.hsBadges.push(20, 21, 22, 23); v.setHsRival(3); const before = v.hsRivalDue(); v.hs.hoenn = true; return [before, v.hsRivalDue()] })
    assert.deepEqual(fourth, [false, true], 'the fourth friendly battle: due once Wallace is beaten, not with the badges alone')
    // The fifth: with four Sinnoh badges.
    const fifth = await page.evaluate(() => { const v = window.__vvm; v.setHsRival(4); v.hsBadges.push(24, 25, 26); const at3 = v.hsRivalDue(); v.hsBadges.push(27); return [at3, v.hsRivalDue()] })
    assert.deepEqual(fifth, [false, true], 'the fifth friendly battle: due with the fourth Sinnoh badge, not before')
    // The sixth: with all eight Sinnoh badges.
    const sixth = await page.evaluate(() => { const v = window.__vvm; v.setHsRival(5); v.hsBadges.push(28, 29, 30); const at7 = v.hsRivalDue(); v.hsBadges.push(31); return [at7, v.hsRivalDue()] })
    assert.deepEqual(sixth, [false, true], 'the sixth friendly battle: due with the eighth Sinnoh badge, not before')
    // The seventh: only once you're Sinnoh's Champion.
    const seventh = await page.evaluate(() => { const v = window.__vvm; v.setHsRival(6); const before = v.hsRivalDue(); v.hs.sinnoh = true; return [before, v.hsRivalDue()] })
    assert.deepEqual(seventh, [false, true], 'the seventh friendly battle: due once Cynthia is beaten, not with the badges alone')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('the orientation teaches the battle tactics: Alex explains guard, calls a heavy blow to dodge, and the stun bar; then his notes and an IRON DEFENSE disc, and no lesson at the machine', { skip: quick }, async () => {
  const g = await openGame({ lesson: true })
  try {
    const { page, bot } = g
    await page.evaluate(() => {
      window.__autoParry = true   // testing: a PERFECT parry or jump every time, and a dodge for a heavy blow
      // Every line as it shows, Alex's (#say) and the battle's (#msg), and every pop.
      window.__said = []; window.__pops = []
      for (const id of ['msg', 'say']) { const el = document.getElementById(id); new MutationObserver(() => { const t = el.textContent; if (t && t !== window.__said.at(-1)) window.__said.push(t) }).observe(el, { childList: true, subtree: true, characterData: true }) }
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('pop')) window.__pops.push(n.textContent) }).observe(document.body, { childList: true, subtree: true })
    })
    await bot.finishTutorial()
    const r = await page.evaluate(() => ({ said: window.__said.filter((t, k, all) => !(all[k + 1] ?? '').startsWith(t)), pops: [...window.__pops],
      disc: window.__vvm.bag['disc:IRON DEFENSE'] ?? 0, notes: window.__vvm.bag.notes ?? 0, done: window.__vvm.lessonDone, due: window.__vvm.lessonDue() }))
    const has = (re) => r.said.some((l) => re.test(l))
    for (const [re, what] of [[/PARRY, or B to DODGE/, 'parry and dodge'], [/That's your guard/, 'the guard'], [/That one is a heavy blow/, 'the heavy blow'],
      [/That's their stun/, 'the stun bar'], [/Stunned!/, 'a stun'], [/my notes on guard/, 'the gift']]) assert.ok(has(re), `the orientation: ${what} (${r.said.slice(-6).join(' | ')})`)
    for (const p of ['HEAVY! DODGE IT', 'STUNNED!']) assert.ok(r.pops.includes(p), `and the pop: ${p} (${r.pops.join(' | ')}; around: ${r.said.slice(Math.max(0, r.said.findIndex((l) => /a heavy blow\./.test(l)) - 3), r.said.findIndex((l) => /a heavy blow\./.test(l)) + 6).join(' | ')})`)
    assert.deepEqual({ disc: r.disc, notes: r.notes, done: r.done, due: r.due }, { disc: 1, notes: 1, done: true, due: false }, 'the lesson\'s gift, and no lesson at the machine')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('Silver after Wallace: Hoenn\'s Champion keeps the ticket for him, the ladder hides him, and beating him spends it', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      v.setFame({ at: Date.now(), team: [] }); v.setRegion('hs'); v.setHsStarted(true); v.setRival(7)
      for (let n = 16; n < 24; n++) if (!v.hsBadges.includes(n)) v.hsBadges.push(n)
      Object.assign(v.hs, { hoenn: true, hoennStep: 0 }); v.hs.rival.step = 99
      HOENN_ELITE.at(-1).team = ['WEAVILE']; delete HOENN_ELITE.at(-1).alts   // a short battle: this is about the ladder
      const m = individual(speciesByName('GARCHOMP'), 62, Math.random); Object.assign(m.stats, { hp: 3000, atk: 900, spa: 900, def: 900, spd: 900, spe: 900 }); m.hp = 3000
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
    await page.dispatchEvent('#sheetBody [data-item="summon:hoenn"]', 'click'); await page.waitForTimeout(300)
    const ladder = await page.textContent('#sheetBody')
    assert.match(ladder, /SIDNEY.*PHOEBE.*GLACIA.*DRAKE.*WALLACE.*\?\?\?/s, 'the ladder shows all six, the last a mystery')
    assert.doesNotMatch(ladder, /SILVER/, 'nothing names him before he turns up')
    assert.match(ladder, /CHALLENGE \?\?\?/, 'already Champion: the mystery challenger is next')
    assert.match(ladder, /battle 6 of 6/)
    if (process.env.RPG_SHOTS) await page.screenshot({ path: `${process.env.RPG_SHOTS}/silver-ladder.png` })
    await page.dispatchEvent('#sheetBody [data-elite="hoenn"]', 'click')
    if (process.env.RPG_SHOTS) { await page.waitForTimeout(2200); await page.screenshot({ path: `${process.env.RPG_SHOTS}/silver-vs.png` }) }
    let fought = false
    for (let i = 0; i < 60 && !fought; i++) { await bot.step(); fought = await bot.inBattle() }
    assert.ok(fought, 'Silver came out')
    if (process.env.RPG_SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path: `${process.env.RPG_SHOTS}/silver-battle.png` }) }
    for (let i = 0; i < 700; i++) { await bot.step(); if (!(await bot.inBattle()) && (await bot.atHome())) break }
    const r = await page.evaluate(() => ({ hs: { hoenn: window.__vvm.hs.hoenn, silver: window.__vvm.hs.silver }, league: window.__vvm.leagueNow(), ticket: window.__vvm.bag['summon:hoenn'] ?? 0,
      seen: [...new Set(window.__seen)], save: window.__vvm.saveData()?.hs?.silver }))
    assert.ok(r.seen.includes('/rpg/a/gym-silver-vs.jpg'), `his VS picture (${r.seen.join(' ')})`)
    assert.deepEqual(r, { ...r, hs: { hoenn: true, silver: true }, league: null, ticket: 0, save: true }, 'won: Silver beaten, the ticket spent, and saved')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('moves that take PP, played: a foe\'s SPITE cuts your PP bar, its EERIE SPELL drains it on a clean hit, and yours steals PP back', { skip: quick }, async () => {
  const g = await openGame()
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      window.__vvm.setHsLive(true)
      MOVEDEX['EERIE SPELL'].cost = 0   // affordable whatever Spite and the foe's Eerie Spell leave, so it's used every turn
      const m = individual(speciesByName('SNORLAX'), 30, Math.random); learnAtLevel(m)
      m.moves = ['TACKLE', 'EERIE SPELL']; if (!m.learned.includes('EERIE SPELL')) m.learned.push('EERIE SPELL')
      // Paralyzed: it can't parry, dodge or jump, so the foe's EERIE SPELL lands clean. Hits of 1 or 2, so the foe lives to use it.
      Object.assign(m.stats, { hp: 3000, atk: 1, spa: 1 }); m.hp = m.stats.hp; m.status = 'par'
      window.__vvm.party.splice(0, 9, m)
      window.__forceWild = 'DUSKULL'; window.__forceStatusMove = true; FOE_STATUS_BY_SPECIES.DUSKULL = 'SPITE'; WILD_MOVES.ghost = [EERIE_FOE]
      // Every line and pop as it appears (a quick pop can come and go between the bot's steps).
      const seen = window.__seen = [], msg = document.getElementById('msg')
      new MutationObserver(() => { if (seen.at(-1) !== msg.textContent) seen.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('pop')) seen.push(n.textContent) }).observe(document.getElementById('fx'), { childList: true })
    })
    bot.want = ['EERIE SPELL']
    // Played until all four have happened (the battle itself can go on: the Duskull barely gets scratched).
    const all = [/DUSKULL used\s*SPITE!/, /SPITE\s*cut your PP by [12]!/, /EERIE SPELL\s*drained\s*1 of your PP!/, /\+1 PP STOLEN/]
    const foeName = () => page.evaluate(() => window.__battleFoe?.()?.name)
    for (let tries = 0; tries < 3; tries++) {   // (a roaming legendary can turn up instead: then it's played out, and again)
      for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
      await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
      for (let t = 0; t < 5 && !(await bot.inBattle()); t++) { await page.evaluate(() => document.getElementById('home').click()); for (let i = 0; i < 25 && !(await bot.inBattle()); i++) await bot.step() }
      if ((await foeName()) === 'DUSKULL') break
      for (let i = 0; i < 300 && (await bot.inBattle()); i++) await bot.step()
    }
    assert.equal(await foeName(), 'DUSKULL', 'a wild Duskull battle started')
    let log = []
    for (let i = 0; i < 400 && (await bot.inBattle()); i++) { await bot.step(); log = await page.evaluate(() => window.__seen); if (all.every((re) => log.some((l) => re.test(l)))) break }
    assert.ok(log.some((l) => /DUSKULL used\s*SPITE!/.test(l)), `the Duskull used Spite: ${[...new Set(log.filter((l) => /!$/.test(l)))].slice(0, 14).join(' | ')}`)
    assert.ok(log.some((l) => /SPITE\s*cut your PP by [12]!/.test(l)), `Spite cut your PP: ${log.filter((l) => /SPITE/.test(l)).slice(0, 3).join(' | ')}`)
    assert.ok(log.some((l) => /EERIE SPELL\s*drained\s*1 of your PP!/.test(l)), 'its Eerie Spell drained your PP on a clean hit')
    assert.ok(log.some((l) => /\+1 PP STOLEN/.test(l)), `your Eerie Spell stole PP: ${log.filter((l) => /SNORLAX used|PP/.test(l)).slice(0, 12).join(' | ')}`)
    // With the update off, nobody learns or uses either.
    const off = await page.evaluate(() => {
      window.__vvm.setHsLive(false)
      const r = { gastly: levelMoves(individual(speciesByName('GASTLY'), 40, Math.random)).some(([, n]) => n === 'SPITE'), strong: strongMoves({ types: ['ghost'] }).some((mv) => mv.ppSteal),
        foe: foeStatusMove(individual(speciesByName('SHUPPET'), 40, Math.random), () => 0.9, false) }
      window.__vvm.setHsLive(true)
      return { ...r, gastlyOn: levelMoves(individual(speciesByName('GASTLY'), 40, Math.random)).some(([, n]) => n === 'SPITE'), strongOn: strongMoves({ types: ['ghost'] }).some((mv) => mv.ppSteal),
        spiteNoPP: moveWorks('SPITE', individual(speciesByName('SHUPPET'), 40, Math.random), individual(speciesByName('PIKACHU'), 40, Math.random), () => ({}), { pp: 0 }) }
    })
    assert.deepEqual(off, { gastly: false, strong: false, foe: off.foe === 'SPITE' ? 'never' : off.foe, gastlyOn: true, strongOn: true, spiteNoPP: false })
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})

test('trainer battles off: no lesson, so the first wild Pokémon to attack brings a word on guard and heavy blows, once', { skip: quick }, async () => {
  const g = await openGame({ lesson: true })
  try {
    const { page, bot } = g
    await bot.finishTutorial()
    await page.evaluate(() => {
      const v = window.__vvm
      v.setHsLive(true); v.setLesson(false)   // a save from before the update: no lesson yet
      const m = individual(speciesByName('SNORLAX'), 30, Math.random); learnAtLevel(m)
      Object.assign(m.stats, { hp: 3000, atk: 1, spa: 1 }); m.hp = m.stats.hp   // lives, and the foe lives to attack
      v.party.splice(0, 9, m)
      window.__forceWild = 'RATTATA'
      const seen = window.__seen = [], msg = document.getElementById('msg')
      new MutationObserver(() => { if (seen.at(-1) !== msg.textContent) seen.push(msg.textContent) }).observe(msg, { childList: true, subtree: true, characterData: true })
    })
    for (let i = 0; i < 300 && !(await bot.atHome()); i++) await bot.step()
    for (let i = 0; i < 40 && !/OFF/.test(await page.textContent('#bTrainers')); i++) { await page.evaluate(() => document.getElementById('bTrainers').click()); await page.waitForTimeout(250) }   // (once the machine's free)
    assert.match(await page.textContent('#bTrainers'), /OFF/)
    const before = await page.evaluate(() => ({ due: window.__vvm.guardTipDue(), lesson: window.__vvm.lessonDue() }))
    assert.deepEqual(before, { due: true, lesson: false }, 'trainer battles off: the tip is due, the lesson isn\'t')
    await page.selectOption('#nextTap', 'wild'); await page.evaluate(() => document.activeElement?.blur())
    for (let t = 0; t < 5 && !(await bot.inBattle()); t++) { await page.evaluate(() => document.getElementById('home').click()); for (let i = 0; i < 25 && !(await bot.inBattle()); i++) await bot.step() }
    assert.ok(await bot.inBattle(), 'a wild battle started')
    let log = []
    for (let i = 0; i < 300 && (await bot.inBattle()); i++) { await bot.step(); log = await page.evaluate(() => window.__seen); if (log.some((l) => /always DODGE it!/.test(l))) break }
    const tipLines = log.filter((l) => /is your guard|DODGE with B\s*to win some back|always DODGE it!/.test(l))
    assert.ok(tipLines.length >= 3, `the tip, in three lines: ${log.slice(0, 12).join(' | ')}`)
    const after = await page.evaluate(() => ({ tipped: window.__vvm.guardTipped, due: window.__vvm.guardTipDue() }))
    assert.deepEqual(after, { tipped: true, due: false }, 'once: not again')
    assert.deepEqual(g.errors, [])
  } finally { await g.close() }
})
