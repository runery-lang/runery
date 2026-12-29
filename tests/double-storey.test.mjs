import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parameters, renderRecipe } from '../compose/foundation.mjs'
import { reviewGeometric } from '../compose/foundation-review.mjs'
import { characters } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { stress } from './fixtures/foundation-cases.mjs'

async function proof(values, beforeAnatomy = false) {
  const settings = parameters('geometric', { ...values, aForm: 'double' })
  const source = await renderRecipe({ name: 'geometric', values: settings }, { beforeAnatomy })
  const L = characters(source, 'abdpq', { unspaced: true })
  assert.deepEqual(L.errors, [])
  return { review: reviewGeometric(L, settings), L }
}
test('a foot and congested bowl joins are caught even with closed contours', async () => {
  for (const values of Object.values(stress)) {
    const { review } = await proof(values, true)
    assert.ok(review.findings.some((f) => f.rule === 'buried_foot'))
    for (const key of 'bdpq')
      assert.ok(
        review.findings.some((f) => f.key === key && f.rule === 'crowded_bowl_join'),
        key,
      )
  }
})
test('alternate a keeps a white notch, a usable counter and a clear aperture', async () => {
  for (const patch of [
    {},
    ...Object.values(stress),
    { slant: -10, roundness: 0.9 },
    { width: 0.78, xHeight: 460, weight: 104, contrast: 0, serif: 60, cup: 10 },
    { width: 1.15, xHeight: 540, weight: 66, contrast: 0.24, slant: 14 },
  ]) {
    const { review, L } = await proof(patch)
    assert.deepEqual(review.findings, [])
    assert.deepEqual(inspectKeys(L, ['a']), [])
    assert.ok(review.measurements.a.notch > 20)
    assert.ok(review.measurements.a.counter > 100)
    assert.ok(review.measurements.a.aperture > 90)
  }
})

test('a narrow counter stays curved at tall x-height with a light pen', async () => {
  for (const slant of [-10, 0, 14]) {
    const { review, L } = await proof({
      width: 0.78,
      weight: 66,
      xHeight: 540,
      contrast: 0.24,
      aperture: -15,
      slant,
    })
    assert.deepEqual(review.findings, [])
    assert.deepEqual(inspectKeys(L, ['a']), [])
  }
})
