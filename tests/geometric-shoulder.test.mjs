import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { parameters } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { characters } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { stress } from './fixtures/foundation-cases.mjs'

function draw(values, beforeShoulders = false) {
  const L = characters(geometric(values, { beforeShoulders }), 'nuhm', { unspaced: true })
  assert.deepEqual(L.errors, [])
  return L
}
const glyph = (L, k) => L.raw.get(k).layers[0]
for (const [name, options] of Object.entries(stress)) {
  test(name + ' leaves a visible opening between the shoulder and the flagged stem', () => {
    const values = parameters('geometric', options)
    const old = draw(values, true)
    const current = draw(values)
    for (const k of 'nuhm') {
      const y = values.xHeight * (k === 'u' ? 0.085 : 0.915)
      const white = (L) => {
        const ink = section(glyph(L, k), [0, y]).ink
        return ink.length === (k === 'm' ? 3 : 2) ? ink[1][0] - ink[0][1] : 0
      }
      assert.ok(white(old) < 10, k)
      assert.ok(white(current) > 12, k)
    }
    assert.deepEqual(inspectKeys(current, current.keys), [])
  })
}
test('arch construction preserves stroke widths and moves the overshoot below the rotated u', () => {
  for (const options of [
    {},
    ...Object.values(stress),
    { width: 0.78, xHeight: 460, weight: 104, slant: 14, serif: 60, cup: 15 },
  ]) {
    const values = parameters('geometric', options)
    const L = draw(values)
    assert.ok(Math.abs(glyph(L, 'u').bounds.bottom + 10) < 0.1)
    assert.ok(Math.abs(glyph(L, 'u').bounds.top - values.xHeight) < 0.1)
    assert.ok(Math.abs(glyph(L, 'n').bounds.top - values.xHeight - 10) < 0.1)
    for (const k of 'nhmu') {
      const ink = section(glyph(L, k), [0, values.xHeight * (k === 'u' ? 0.65 : 0.35)]).ink
      assert.equal(ink.length, k === 'm' ? 3 : 2)
      for (const [a, b] of ink) assert.ok(Math.abs(b - a - values.weight) < 1, k)
    }
  }
})

import { reviewGeometric } from '../compose/foundation-review.mjs'
test('review catches pinched shoulders even when contours are closed', () => {
  for (const options of Object.values(stress)) {
    const values = parameters('geometric', options)
    const review = (old) => reviewGeometric(draw(values, old), values)
    assert.ok(review(true).findings.some((f) => f.key === 'n' && f.rule === 'pinched_join'))
    assert.deepEqual(review(false).findings, [])
  }
})
