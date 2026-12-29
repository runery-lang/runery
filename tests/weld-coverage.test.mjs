import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Shape, area, path, rect, section } from '../dist/index.js'
import { weld } from '../compose/weld.mjs'
import { ops } from '../scripts/runtime.mjs'
import { sourceForRecipe } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

// A straight stem overlapping a nearly vertical cubic by 13.6 units.
// All orders of the input shapes could make the boolean drop the hook.
const hook =
  'J: stem=post(176.8,661,weight=94.08); tail=0,190.4,94.08@S 0,115.6,94.08@S -150,-136,39.6@200 s=0 e=100 soft=22 segments=3\n'

test('a close overlap retains the ink of the stem and the tail', () => {
  for (const source of [hook, sourceForRecipe({ name: 'oldstyle' })]) {
    const L = letters(source, { only: 'J', unspaced: true, cache: false })
    assert.deepEqual(L.errors, [])
    const tail = L.layers('J').find((layer) => layer.name === 'tail')
    const merged = L.raw.get('J').layers[0]
    assert.ok(Math.abs(merged.bounds.bottom - tail.bounds.bottom) < 0.01)
    assert.ok(merged.bounds.top >= 660)
    assert.equal(merged.contours.length, 1)
    assert.ok(area(merged.contours[0]) > 60000)
    for (const y of [-100, 0, 180, 400]) assert.equal(section(merged, [0, y]).ink.length, 1)
    assert.deepEqual(inspectKeys(L, ['J']), [])
  }
})

test('a verified retry preserves counter form and reads each layer with its own winding', (t) => {
  const ring = rect(0, 0, 150, 200).compound(rect(30, 40, 90, 120).reverse())
  const arm = rect(130, 150, 100, 50)
  const union = t.mock.method(ops, 'union')
  union.mock.mockImplementationOnce(() => ring)
  const shape = weld(ring, arm)
  assert.equal(union.mock.callCount(), 2)
  assert.deepEqual(section(shape, [0, 80]).ink, [
    [0, 30],
    [120, 150],
  ])
  assert.deepEqual(section(shape, [0, 175]).ink, [[0, 230]])
})

test('a retry that fills a counter cannot pass just because the outer dimensions match', (t) => {
  const ring = rect(0, 0, 150, 200).compound(rect(30, 40, 90, 120).reverse())
  const arm = rect(130, 150, 100, 50)
  const original = ops.union
  const union = t.mock.method(ops, 'union', (body, arm) =>
    original(Shape.from(body.contours[0].edges, true), arm),
  )
  union.mock.mockImplementationOnce(() => ring)
  assert.throws(() => weld(ring, arm), /lost ink near/)
})

test('zero-area projections and explicit cuts may reduce bounds', (t) => {
  const body = rect(0, 0, 90, 160)
  const retraced = path(10, 10).line(70, 10).line(70, 20).line(230, 20).line(70, 20).line(10, 20).close()
  const union = t.mock.method(ops, 'union')
  union.mock.mockImplementationOnce(() => body)
  assert.equal(weld(body, retraced).bounds.right, 90)
  assert.equal(union.mock.callCount(), 1)
  const source = 'I: post(0,700,weight=80); trim=cut fill -100,600 100,600 100,800 -100,800\n'
  const L = letters(source, { cache: false, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.equal(L.raw.get('I').layers[0].bounds.top, 600)
})

test('each foundation retains the uncut extremities of its authored parts after merging', () => {
  for (const name of ['geometric', 'roman', 'editorial', 'mono', 'humanist', 'oldstyle']) {
    const L = letters(sourceForRecipe({ name }), { unspaced: true, cache: false })
    assert.deepEqual(L.errors, [], name)
    for (const key of L.keys) {
      const layers = L.layers(key)
      if (layers.length < 2 || layers.some((p) => p.cut)) continue
      const bounds = L.raw.get(key).layers[0].bounds
      const top = Math.max(...layers.map((p) => p.bounds.top))
      const bottom = Math.min(...layers.map((p) => p.bounds.bottom))
      const left = Math.min(...layers.map((p) => p.bounds.left))
      const right = Math.max(...layers.map((p) => p.bounds.right))
      const id = name + ' ' + key
      // Sidebearing placement translates the finished glyph horizontally.
      assert.ok(bounds.top >= top - 0.25, id)
      assert.ok(bounds.bottom <= bottom + 0.25, id)
      assert.ok(bounds.right - bounds.left >= right - left - 0.5, id)
    }
  }
})
