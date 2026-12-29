import test from 'node:test'
import assert from 'node:assert/strict'
import { oval, rect, split, Shape } from '../dist/index.js'
import { outlineReview, proposeRepair } from '../compose/outline-review.mjs'
import { outlineDrift } from '../compose/outline-drift.mjs'
import { mutations, rowsOf } from './fixtures/geometry-cases.mjs'

test('a smooth rail can wander despite matching endpoint tangents', () => {
  const shape = rect(10, 0, 92, 700)
  const rows = rowsOf(shape)
  assert.deepEqual(outlineReview(shape), [])
  for (const { bad, name, control } of mutations({ font: 'control', key: 'H', rows })) {
    if (control) assert.deepEqual(outlineReview(control), [])
    const hits = outlineReview(bad)
    assert.ok(hits.length, name)
    if (['bow', 'pinch', 'wobble', 'elbow'].includes(name)) {
      const fixed = proposeRepair(bad, hits[0])
      assert.equal(outlineDrift(shape, fixed).distance, 0)
    }
  }
})
test('subdivision is neutral but moving a smooth knot changes the curve', () => {
  const shape = oval(300, 350, 260, 320)
  const edges = shape.contours[0].edges
  const divided = Shape.from(
    edges.flatMap((e) => split(e, 0.41)),
    true,
  )
  assert.deepEqual(outlineReview(divided), outlineReview(shape))
  assert.ok(outlineDrift(shape, divided).distance < 0.02)
  const [a, b] = split(edges[0], 0.41)
  const move = ([x, y]) => [x + 10, y + 10]
  const damaged = Shape.from(
    [[a[0], a[1], move(a[2]), move(a[3])], [move(b[0]), move(b[1]), b[2], b[3]], ...edges.slice(1)],
    true,
  )
  const hit = outlineReview(damaged).find((x) => x.rule === 'displaced_knot')
  assert.ok(hit)
  assert.ok(outlineDrift(shape, damaged).distance > 5)
  assert.ok(outlineDrift(shape, proposeRepair(damaged, hit)).distance < 0.02)
})
test('a missing counter registers even when the outer edge stays identical', () => {
  const a = rect(0, 0, 500, 700),
    b = a.compound(rect(60, 60, 380, 580))
  assert.ok(outlineDrift(b, a).distance > 50)
  assert.ok(outlineDrift(a, b).distance > 50)
})

test('a lone altered quadratic handle can be reconstructed from two tangent rays', () => {
  const quad = (a, b, c) => [a, a.map((x, i) => (x + 2 * b[i]) / 3), c.map((x, i) => (x + 2 * b[i]) / 3), c]
  const edges = [
    quad([100, 0], [200, 0], [200, 100]),
    quad([200, 100], [200, 200], [100, 200]),
    quad([100, 200], [0, 200], [0, 100]),
    quad([0, 100], [0, 0], [100, 0]),
  ]
  const original = Shape.from(edges, true)
  const bad = Shape.from([edges[0].with(1, [130, 0]), ...edges.slice(1)], true)
  assert.deepEqual(outlineReview(original), [])
  const hit = outlineReview(bad).find((x) => x.rule === 'unmatched_quadratic')
  assert.ok(hit)
  assert.ok(outlineDrift(original, proposeRepair(bad, hit)).distance < 0.02)
})

test('opposing faces separated by ink are a hairline, not a gap', () => {
  const hairline = rect(20, 30, 110, 7)
  assert.deepEqual(outlineReview(hairline), [])
  const gap = rect(20, 0, 110, 30).compound(rect(20, 37, 110, 50))
  assert.equal(outlineReview(gap).find((h) => h.rule === 'broken_stroke').gap, 7)
})
