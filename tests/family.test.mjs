import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { letters, latin } from '../compose/letters.mjs'
import { lean, ops } from '../compose/index.mjs'
import { rect, inspect, glyph } from '../compose/draw.mjs'
import { compile, shape } from '../scripts/opentype.mjs'
import { blocks, bases, area } from './blocks.mjs'

test('leaning after the merge equals merging after the lean, with no added points', () => {
  const parts = [rect(0, 0, 90, 700), rect(0, 300, 300, 80)],
    after = lean(0.2, ...parts),
    count = (s) => s.contours.reduce((n, c) => n + c.edges.length, 0)
  assert.ok(Math.abs(area(after) - area(ops.union(...parts))) < 0.01)
  assert.equal(count(after), count(ops.union(...parts)))
  assert.deepEqual(
    inspect('x', glyph(400, after), { ops }).findings.filter((h) => h.severity === 'error'),
    [],
  )
  assert.throws(() => lean(4, ...parts), /slant/)
})

test('a lean keeps square feet flat and does not change the space around a letter', () => {
  const up = letters(blocks()),
    tilted = letters(blocks() + 'slant 12\n')
  const b = tilted.font.get('H').layers[0].bounds
  assert.ok(Math.abs(b.bottom) < 0.01 && Math.abs(b.top - 700) < 0.01)
  assert.ok(Math.abs(up.raw.get('H').advance - tilted.raw.get('H').advance) <= 2)
})

test('signs stay clean from hairline to heavy and at a slant', () => {
  for (const more of ['thick 34 thin 24', 'thick 190 thin 120', 'slant 14']) {
    const X = latin(blocks() + more + '\n')
    assert.deepEqual(X.errors, [], more)
    const bad = X.review().findings.filter((h) => h.severity === 'error' && !bases.includes(h.key))
    assert.deepEqual(
      bad.map((h) => h.key + ' ' + h.rule),
      [],
      more,
    )
  }
})

test('a style changes weight and keeps strokes attached', () => {
  const src = blocks() + 'style Bold thick=150 thin=80 weight=700\n',
    a = letters(src),
    b = letters(src, { style: 'Bold' })
  assert.deepEqual(b.errors, [])
  assert.ok(area(ops.union(...b.font.get('H').layers)) > 1.3 * area(ops.union(...a.font.get('H').layers)))
  assert.equal(b.font.get('H').layers[0].contours.length, a.font.get('H').layers[0].contours.length)
  assert.equal(b.opentype.metadata.weight, 700)
})

const script = `cap 700 x 400 thick 60 thin 50 ends round
join 150@20,46 high=330@0
u: adv=300; a=in 150,200@20 out
o: adv=300; a=in 150,260@30 out.high
H: a=60,0 60,700
`
test('joined letters meet cleanly, and a high exit picks the high entry', () => {
  const L = letters(script)
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.shape('uou'), ['u', 'o', 'u.high'])
  const joins = L.review().findings.filter(
    (h) => /section_|join_|connection/.test(h.rule) && h.severity !== 'note',
  )
  assert.deepEqual(
    joins.map((h) => h.key + ' ' + h.rule),
    [],
  )
  const font = compile(L.font, { policy: { ...L.policy, strict: false }, opentype: L.opentype })
  assert.equal(shape(font, 'uou').glyphs.length, 3)
})

test('one command writes every style of a family as an installable font', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'Runery family '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const face = join(dir, 'face.letters'),
    out = join(dir, 'out')
  writeFileSync(face, blocks() + 'style Bold thick=120 weight=700\n')
  const r = spawnSync(process.execPath, ['runery.mjs', 'family', face, '--latin', '--out', out, '--json'], {
    encoding: 'utf8',
  })
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const { styles } = JSON.parse(r.stdout)
  assert.deepEqual(
    styles.map((s) => s.style),
    ['Regular', 'Bold'],
  )
  for (const s of styles) {
    assert.ok(s.glyphs >= 271)
    assert.ok(existsSync(s.file))
  }
})

test('sheet checks requested characters against the expanded Latin font', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'Runery coverage '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'face.letters'), blocks())
  const sheet = (word) => {
    const r = spawnSync(process.execPath, ['runery.mjs', 'sheet', dir, word, '--latin', '--json'], {
      encoding: 'utf8',
    })
    return { status: r.status, ...JSON.parse(r.stdout) }
  }
  const label = sheet('12 oz • $18.50')
  assert.deepEqual(label.needed, [])
  assert.equal(label.status, 0)
  const absent = sheet('12 oz • $18.50 雪')
  assert.deepEqual(absent.needed, ['雪'])
  assert.equal(absent.status, 1)
})
