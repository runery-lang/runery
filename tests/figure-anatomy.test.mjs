import { test } from 'node:test'
import assert from 'node:assert/strict'
import { geometric } from '../compose/geometric.mjs'
import { parameters } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { ops } from '../scripts/runtime.mjs'
import { section } from '../dist/index.js'
import { stress } from './fixtures/foundation-cases.mjs'

function checkFive(patch, beforeAnatomy = false) {
  const values = parameters('geometric', patch)
  const L = letters(geometric(values, { beforeAnatomy }), { only: '5', unspaced: true })
  assert.deepEqual(L.errors, [])
  const shape = ops.outline(L.raw.get('5'))
  assert.equal(shape.contours.length, 1)
  const cap = values.capHeight
  const left = (depth) => section(shape, [0, cap - depth]).ink[0][0]
  const step = Math.abs(left(1) - left(6))
  // Both endpoints of the elbow cut must lie in the middle of the five.
  // A stepped or kinked junction would have several edges across this band.
  const elbow = shape.contours[0].edges.filter(
    (e) => e.length === 2 && e.every(([, y]) => y > cap * 0.34 && y < cap * 0.64),
  )
  return { step, elbow }
}

test('the five has one continuous cap and a single elbow cut across weights and slants', () => {
  const old = checkFive({}, true)
  assert.ok(old.step > 20)
  assert.ok(old.elbow.length > 1)
  for (const cut of [
    {},
    ...Object.values(stress),
    { width: 0.78, weight: 104, capHeight: 660, slant: 14, contrast: 0.24 },
    { width: 1.15, weight: 66, capHeight: 750, slant: -10, contrast: 0.24 },
  ]) {
    const { step, elbow } = checkFive(cut)
    assert.ok(step < 3)
    assert.equal(elbow.length, 1)
  }
})
