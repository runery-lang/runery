import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { letters } from '../compose/letters.mjs'
import { save } from '../scripts/letters.mjs'
function study(t) {
  const dir = mkdtempSync(join(tmpdir(), 'transaction-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  function draw(input, flag = '--scratch') {
    const p = spawnSync(process.execPath, ['runery.mjs', 'draw', dir, 'design', flag, '--json'], {
      input,
      encoding: 'utf8',
    })
    const result = JSON.parse(p.stdout || p.stderr)
    assert.equal(p.status, result.ok ? 0 : result.error ? 2 : 1)
    return result
  }
  return {
    dir,
    draw,
    source: () => readFileSync(join(dir, 'design.letters'), 'utf8'),
  }
}
test('syntax failures never leak settings into a later submission', (t) => {
  const { dir, draw } = study(t)
  const a = draw('spacing 160\nserif wedge\no: ring(0,250,220,260)')
  assert.equal(a.errors.length, 2)
  assert(!a.pending && !existsSync(join(dir, 'design.letters')))
  assert(draw('serif book\no: ring(0,250,220,260)').ok)
})
test('failed parent edits keep the last clean file and allow partial repair', (t) => {
  const { dir, draw, source } = study(t)
  assert(draw('serif book\nn: bay(334)\nderive mu').ok)
  const old = source()
  const r = draw('n: missing()\no: ring(0,250,220,260)')
  assert(r.pending && !r.saved)
  assert.equal(old, source())
  assert.throws(() => letters(dir), /Pending/)
  assert(draw('n: bay(324)').saved)
  assert.deepEqual(letters(dir).keys.sort(), [...'mnou'])
  assert(draw('counters o 2').pending)
  assert(draw('n: bay(350)', '--replace').saved)
  assert.deepEqual(letters(dir).keys, ['n'])
})
test('ordinary saves cannot invalidate a pending scratch repair', async (t) => {
  const { dir, draw, source } = study(t)
  assert(draw('n: bay(324)').saved)
  const clean = source()
  assert(draw('n: missing()\no: ring(0,250,220,260)').pending)
  const wait = spawnSync(process.execPath, ['runery.mjs', 'wait', dir, 'n', '--json'], { encoding: 'utf8' })
  assert.equal(wait.status, 2)
  assert.match(wait.stdout || wait.stderr, /Pending edits/)
  await assert.rejects(save(dir, 'design', 'n: bay(350)'), /Pending edits/)
  assert.equal(source(), clean)
  assert(draw('n: bay(357)').saved)
  assert.deepEqual(letters(dir).keys.sort(), ['n', 'o'])
})
test('a rejected rule appears in the diagnostic copy and leaves a pending draft repairable', (t) => {
  const { dir, draw, source } = study(t)
  assert(draw('n: missing()\no: ring(0,250,220,260)').pending)
  const result = draw('rule caps')
  assert(result.pending && !result.saved)
  assert.match(readFileSync(join(dir, 'design.letters.rejected'), 'utf8'), /^rule caps$/m)
  assert(draw('n: bay(324)').saved)
  assert.doesNotMatch(source(), /^rule caps$/m)
  assert.deepEqual(letters(dir).keys.sort(), ['n', 'o'])
})
test('replace protects a shared folder', (t) => {
  const { dir, draw } = study(t)
  writeFileSync(join(dir, 'caps.letters'), 'I: post(0,700)')
  assert(!draw('o: ring(0,250,240,260)', '--replace').ok)
  assert(!existsSync(join(dir, 'design.letters')))
})
test('short parts retain ordinary outlines, links and numeric placement', () => {
  const header = 'thick 126 thin 48 upstroke 57 profile smooth reach 59 lip 33 rise 62 x 490\n'
  const brief = letters(
    header +
      'n: ~ s=stem $x left;a=arc 320\nI: ~ stem 700 both 38\nH: ~ I pair=464;beam 464 350 22\nderive mu\n',
  )
  const explicit = letters(
    header +
      'n: s=post(0,490,head=left);a=arch(320,smooth=on)\nI: post(0,700,spur=38)\nH: I +0 +464;beam(464,350,depth=22)\nderive mu\n',
  )
  assert.deepEqual(brief.errors, [])
  for (const k of 'nmuIH') assert.equal(brief.outline(k), explicit.outline(k))
  assert.deepEqual(
    brief.layers('H').map((l) => l.from),
    explicit.layers('H').map((l) => l.from),
  )
  for (const v of ['stem', 'round 12 45 oops', 'stem 490 wrong', 'beam 123 222 111 34', 'invalidPart 32'])
    assert(letters(header + 'i: ~ ' + v + '\n').errors.length)
})
test('local fitting repairs a cusp and reports the exact changed row without touching the parent', (t) => {
  const { draw, source } = study(t)
  const input =
    'thick 120 thin 50 upstroke 56 x 490 asc 734 desc -225 reach 56 lip 32 rise 61 profile smooth gap 76 stemGap 198 minimum 32\nI: ~ stem 700 both 25\nH: ~ I pair=465;beam 465 350 22\n'
  assert(!draw(input).ok)
  const result = draw(input, '--fit')
  assert(result.ok)
  assert.deepEqual(
    result.changes.map((x) => x.key),
    ['H'],
  )
  assert(source().includes(result.changes[0].after))
  assert(source().includes('I: ~ stem 700 both 25'))
})

test('a rotated t with an extra bar is blocked in upright scratch mode', (t) => {
  const { draw } = study(t)
  const config =
    'thick 132 thin 49 upstroke 57 x 490 asc 735 desc -225 reach 62 lip 34 rise 68 profile smooth gap 78 stemGap 196 minimum 32\n'
  const r = draw(
    config +
      't: ~ turn 0 605 145 155 30;bar 300 450 at=-125\nf: ~ t mx=0 my=302;stem 175 bare;bar 300 450 at=-125',
  )
  assert(r.groups.some((g) => g.rule === 'reversed_f'))
  assert(draw('f: ~ hook -225 490 165 185 30 mx=0 my=250;stem 175 bare;bar 300 450 at=-125').ok)
})

test('scratch rejects pen input without changing the last drawing or leaving a draft', (t) => {
  const { draw, source, dir } = study(t)
  assert.ok(draw('o: ring(0,250,220,260)').ok)
  const initial = source()
  for (const row of ['_unused: 0,0 0,500', 'i: 0,0 0,500', 'i: ~ ink 0 0 0 500', 'i: line=brush M0 0 V500 W 80', '_p: 0,0 0,500\ni: _p']) {
    const result = draw(row)
    assert.match(JSON.stringify(result), /Use closed outlines/)
    assert.equal(source(), initial)
    assert.equal(existsSync(join(dir, '.runery-draft')), false)
  }
})

test('draw and make reject new brush rows before writing files', (t) => {
  const { dir } = study(t)
  for (const [cmd, name] of [['draw', 'design'], ['make', 'i']]) {
    const result = spawnSync(process.execPath, ['runery.mjs', cmd, dir, name, '--json'], {
      input: 'i: line=brush M0 0 V500 W 80', encoding: 'utf8',
    })
    assert.equal(result.status, 2)
    assert.match(result.stdout || result.stderr, /Use closed outlines/)
    assert.equal(existsSync(join(dir, 'design.letters')), false)
  }
})
