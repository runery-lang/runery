import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  Shape,
  family,
  reviewer,
  glyph,
  strokeProfile,
  rect,
  at,
  distance,
  portion,
  inspect,
  visible,
} from '../dist/index.js'
import { legWeight, legRule } from '../examples/leg.js'
import { ops } from '../scripts/runtime.mjs'
import { loadDesign } from './fixtures/geometry.mjs'
import early from './early-R.json' with { type: 'json' }

test('a smooth, swollen R passes ordinary curves but fails the weight brief in both weights', () => {
  for (const name of ['Book', 'Display']) {
    const { contours, advance } = early[name]
    const [first, ...rest] = contours.map((c) => Shape.from(c, true))
    const shape = first.compound(...rest)
    assert.equal(visible('R', shape).findings.length, 0)
    const f = family('Prior', {}).glyph('R', () => glyph(advance, shape))
    const review = reviewer({ ops, rules: [legRule], strict: true })
    const old = review(f)
    assert.ok(!old.ok)
    assert.ok(old.findings.some((h) => h.rule === 'leg_weight'))
    assert.ok(old.findings.some((h) => h.rule === 'leg_swell'))
    const weight = legWeight(shape).ratios[3]
    assert.ok(Math.abs(weight - (name === 'Book' ? 1.8 : 1.53)) < 0.001)
    const next = loadDesign(name).font
    assert.ok(review(next).ok)
    const b = legWeight(ops.outline(next.get('R')))
    assert.ok(b.ratios.every((n) => Math.abs(n - 0.975) < 0.004))
  }
})
test('a measured leg follows the brief everywhere on an independent weight and reach grid', () => {
  const { font } = loadDesign()
  for (const stem of [56, 65, 85, 98, 120, 134])
    for (const reach of [23, 44, 63, 88])
      for (const hair of [16, 32, 54]) {
        font.set({ stem, reach, hair })
        const s = ops.outline(font.get('R'))
        const { ratios } = legWeight(s)
        assert.ok(ratios.every((n) => n > 0.96 && n < 0.99))
        assert.equal(s.contours.length, 2)
        font.prune()
      }
})
test('the same rule permits the observed leg weights of fifteen reference drawings', () => {
  const rows = readFileSync('tests/fixtures/legs.csv', 'utf8').trim().split('\n').slice(1)
  assert.equal(rows.length, 15)
  for (const row of rows) {
    const ratios = row.split(',').slice(4).map(Number)
    assert.equal(ratios.length, 5)
    assert.ok(Math.max(...ratios) <= 1.16 && Math.min(...ratios) >= 0.8)
    assert.ok(Math.max(...ratios) - Math.min(...ratios) < 0.14)
  }
})
test('profile uses local normals and never substitutes a missing second interval', () => {
  const s = rect(10, 0, 40, 600).transform([1, 0, 0.75, 1, 0, 0])
  const guide = { from: [0, 500], to: [0, 110] }
  for (const sample of strokeProfile(s, guide)) {
    assert.ok(Math.abs(sample.width - 32) < 0.00001)
    assert.ok(Math.abs(distance(sample.a, sample.b) - 32) < 0.00001)
  }
  assert.deepEqual(strokeProfile(s, { ...guide, index: 1 }), Array(5).fill(null))
  assert.throws(() => strokeProfile(s, { ...guide, step: 0 }), /positive/)
})
test('extrapolated shoulders preserve the original visible cubic throughout its old interval', () => {
  const arc = [
    [0, 100],
    [28, 150],
    [78, 188],
    [110, 190],
  ]
  const next = portion(arc, -0.125, 1)
  for (let i = 0; i <= 150; i++) {
    const u = i / 150
    assert.ok(distance(at(arc, u), at(next, (u + 0.125) / 1.125)) < 1e-10)
  }
  assert.throws(() => portion(arc, 1, 1))
})
test('old collision sites on m, G and s do not leave tiny fragments on the merged outline', () => {
  const { font } = loadDesign()
  for (const [key, stem, hair, reach] of [
    ['m', 73, 34, 70],
    ['m', 127, 34, 64],
    ['G', 125, 33, 81],
    ['s', 130, 47, 30],
    ['s', 122, 50, 51],
  ]) {
    font.set({ stem, hair, reach })
    const report = inspect(key, font.get(key), { ops })
    assert.equal(report.findings.filter((h) => h.rule === 'micro_segment').length, 0)
  }
  const s = rect(0, 0, 50, 120)
  const stub = rect(49, 35, 1.6, 15)
  const report = inspect('x', glyph(100, s, stub), { ops })
  assert.ok(report.findings.some((h) => h.rule === 'micro_segment' && h.layer === undefined))
})
