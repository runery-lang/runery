import assert from 'node:assert/strict'
import { test } from 'node:test'
import { glyph, inspect, path, rect } from '../compose/draw.mjs'
import { fill, soften } from '../compose/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const found = (shape, rule) =>
  inspect('x', glyph(900, ...[shape].flat()), { ops }).findings.filter(
    (h) => h.rule === rule && h.severity !== 'note',
  )
const chevron = () => fill([0, 0], [150, 130], [300, 0], [380, 0], [190, 190], [110, 190], [-80, 0])

test('straight strokes with softened corners are not an uneven bend', () => {
  for (const out of [6, 10, 16]) {
    assert.deepEqual(found(soften(chevron(), { out }), 'curve_sweep'), [], 'radius ' + out)
    assert.deepEqual(
      found(soften(chevron(), { out }).rotate(180, [150, 95]), 'curve_sweep'),
      [],
      'radius ' + out,
    )
  }
})

test('a real uneven bend beside a straight edge is still reported', () => {
  // A long shoulder that tightens suddenly in the middle.
  const lump = path(0, 0)
    .line(0, 300)
    .cubic(0, 380, 30, 392, 120, 398)
    .cubic(170, 401.3, 210, 330, 300, 300)
    .line(300, 0)
    .close()
  assert.ok(found(lump, 'curve_sweep').length)
})

test('two bars that stop on one stem at different heights are two bars', () => {
  const stem = rect(300, 0, 70, 600)
  const bars = (drop, slant = 0) =>
    [stem, rect(60, 300, 260, 62), rect(350, 300 - drop, 260, 62)].map((s) =>
      s.transform([1, 0, slant, 1, 0, 0]),
    )
  for (const slant of [0, 0.18]) {
    assert.deepEqual(found(bars(42, slant), 'stroke_continuation'), [], 'apart, lean ' + slant)
    assert.ok(found(bars(14, slant), 'stroke_continuation').length, 'nearly aligned, lean ' + slant)
  }
})

test('separate hairlines on a broad stem remain separate, including after shear', () => {
  for (const slant of [-0.18, 0, 0.249]) {
    const bars = (drop) =>
      [rect(300, 0, 148, 700), rect(50, 410, 275, 30), rect(415, 410 - drop, 260, 30)].map((s) =>
        s.transform([1, 0, slant, 1, 0, 0]),
      )
    assert.deepEqual(found(bars(93), 'stroke_continuation'), [])
    assert.ok(found(bars(15), 'stroke_continuation').length)
  }
})

test('a slab lip parallel to the stem below it survives a shear in both windings', () => {
  const slab = fill(
    [0, 0],
    [90, 0],
    [90, 650],
    [148, 650],
    [148, 700],
    [10, 700],
    [-286, 140],
    [-190, 140],
    [0, 520],
  )
  for (const shear of [0.14, 0.24]) {
    const oblique = slab.transform([1, 0, shear, 1, 0, 0])
    for (const s of [oblique, oblique.reverse()]) assert.deepEqual(found(s, 'apex_hook'), [])
  }
})
