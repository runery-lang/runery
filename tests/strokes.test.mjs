import test from 'node:test'
import assert from 'node:assert/strict'
import { family, glyph, inspect, path, reviewer, rect } from '../dist/index.js'
import { loadDesign } from './fixtures/geometry.mjs'
import { romanControls, romanParts } from '../examples/parts.js'
import { joinery } from '../examples/joinery.js'
import { ops } from '../scripts/runtime.mjs'

test('a well-joined K or k can still have a swollen leg in either cut', () => {
  for (const name of ['Book', 'Display']) {
    const { font: f, policy } = loadDesign(name)
    const other = family('Test fork', romanControls).set(f.values)
    const { branch } = joinery(other, romanParts(other))
    const { stem, hair } = f.values
    for (const key of ['K', 'k']) {
      const g = f.get(key)
      const spec =
        key === 'k'
          ? {
              x: 75 + Math.round(stem * 0.885),
              height: 489,
              upper: 393,
              lower: 409,
              width: Math.round(stem * 0.885) * 0.95,
              hair: Math.round(hair * 0.89) * 1.11,
            }
          : { x: 91 + stem, height: 700, upper: 526, lower: 538, width: stem * 0.97, hair: hair * 1.12 }
      const g2 = glyph(g.advance, ...g.layers.slice(0, -1), branch({ ...spec, width: spec.width * 1.25 }))
      assert.deepEqual(inspect(key, g2, { ops }).findings, [])
      f.redraw(key, () => g2)
    }
    const r = reviewer({ ...policy, ops, strict: true })(f)
    assert.equal(r.ok, false)
    assert.deepEqual(
      r.findings.map((h) => h.key + ' ' + h.rule),
      ['K leg_width', 'k leg_width'],
    )
    const samples = r.observations.filter((o) => o.section !== undefined)
    assert.equal(samples.length, 59 * 5)
    assert.equal(samples.filter((o) => !o.pass).length, 10)
    for (const hit of r.findings) assert.ok(hit.at[0] > 250 && hit.at[1] < 251)
  }
})
test('a tapered stroke can specify an envelope or a weight at each section', () => {
  const shape = path(10, 0).line(110, 0).line(80, 300).line(40, 300).close()
  const f = family('Wedge', {}).glyph('I', () => glyph(135, shape))
  const measure = (target, options, index = 0) =>
    reviewer({
      ops,
      rules: [({ stroke }) => stroke('I', 'taper', { from: [0, 270], to: [0, 30], index }, target, options)],
    })(f)
  const r = measure((t) => 46 + 48 * t, { tolerance: 0.01 })
  assert.equal(r.ok, true)
  assert.equal(r.observations.length, 5)
  assert.deepEqual(
    r.observations.map((o) => Math.round(o.actual)),
    [46, 58, 70, 82, 94],
  )
  assert.ok(measure([45, 95]).ok)
  const miss = measure([50, 76])
  assert.equal(miss.ok, false)
  assert.equal(miss.findings.length, 1)
  assert.ok(Math.abs(miss.findings[0].evidence.actual - 94) < 0.001)
  assert.deepEqual(miss.findings[0].at, [60, 30])
  const lost = measure(55, {}, 1)
  assert.equal(lost.ok, false)
  assert.equal(lost.findings[0].evidence.actual, null)
  assert.ok(lost.observations.every((o) => o.section === null))
  assert.throws(() => measure((t) => (t ? NaN : 46)), /finite/)
})
test('geometry is remeasured when a brief changes on an unchanged drawing', () => {
  const f = family('Change', { goal: 50 }).glyph('l', () => glyph(120, rect(15, 0, 50, 700)))
  const review = reviewer({
    ops,
    rules: [({ stroke }) => stroke('l', 'stem_width', { from: [0, 620], to: [0, 80] }, f.values.goal)],
  })
  assert.ok(review(f).ok)
  const r = review.edit(f, { goal: 45 })
  assert.equal(r.committed, false)
  assert.equal(r.checked, 0)
  assert.equal(r.observations.length, 5)
  assert.equal(f.values.goal, 50)
})
