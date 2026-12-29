import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parameters } from '../compose/foundation.mjs'
import { characters } from '../compose/letters.mjs'
import { romanFoundation } from '../compose/roman-foundation.mjs'
import { reviewRoman } from '../compose/roman-review.mjs'
import { inspectKeys } from '../scripts/letters.mjs'

const drawing = (keys, settings = {}, beforeRefinement = false) =>
  characters(romanFoundation(parameters('roman', settings), { beforeRefinement }), keys, { unspaced: true })

test('Roman review detects actual flaws in earlier merged outlines and accepts the repairs', () => {
  const keys = 'abdgilmpqrsuþCGSU369'
  const prior = reviewRoman(drawing(keys, { hair: 17 }, true))
  assert.equal(prior.ok, false)
  for (const [key, rule] of [
    ['a', 'short_foot_return'],
    ['g', 'crowded_ear'],
    ['i', 'free_foot_reach'],
    ['l', 'free_foot_reach'],
    ['s', 'end_face_drift'],
    ['S', 'end_face_drift'],
    ['C', 'end_face_drift'],
    ['G', 'end_face_drift'],
    ['b', 'stepped_spur'],
    ['q', 'stepped_spur'],
    ['d', 'shallow_bowl_notch'],
    ['p', 'flag_weight_ratio'],
    ['m', 'flag_weight_ratio'],
    ['r', 'arm_join_height'],
    ['U', 'turn_weight'],
    ['3', 'waist_reach'],
    ['3', 'waist_balance'],
    ['u', 'return_flag_weight'],
    ['6', 'missing_turned_terminal'],
    ['9', 'missing_turned_terminal'],
  ]) {
    assert.ok(
      prior.findings.some((f) => f.key === key && f.rule === rule),
      key + ' ' + rule,
    )
  }
  const current = reviewRoman(drawing(keys, { hair: 17 }))
  assert.deepEqual(current.findings, [])
  assert.ok(current.ok)
  const partial = reviewRoman(drawing('u'))
  assert.deepEqual(Object.keys(partial.measurements), ['u'])
})

test('Roman review preserves contrast at the upper and lower control corners', () => {
  for (const stem of [72, 94, 124])
    for (const hair of [17, 40])
      for (const roundness of [0.515, 0.6]) {
        const L = drawing('abdgilmpqrsuþCGSU369', { stem, hair, roundness })
        assert.deepEqual(inspectKeys(L, L.keys), [])
        const review = reviewRoman(L)
        assert.deepEqual(review.findings, [])
        assert.ok(review.ok)
      }
})

test('wide brackets and heavy upper turns retain a smooth sweep in mixed settings', () => {
  const keys = 'aæilrpqþsCGU'
  for (const settings of [
    { stem: 72, hair: 40, reach: 76, bracket: 56, tension: 0.45 },
    { stem: 124, hair: 17, reach: 76, bracket: 51, tension: 0.48 },
    { stem: 112, hair: 35, reach: 43, bracket: 24, roundness: 0.525 },
    { stem: 117, hair: 33, reach: 55, bracket: 36, roundness: 0.6 },
    { stem: 123, hair: 24, roundness: 0.524 },
  ]) {
    const L = drawing(keys, settings)
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewRoman(L).findings, [])
  }
})

test('Roman joins retain curvature at mixed reaches, contrast and bracket heights', () => {
  const keys = 'ÆŒTAVWYvwyIKH1iu38'
  for (const settings of [
    { stem: 124, hair: 40, bracket: 20, reach: 42 },
    { stem: 123, hair: 17, bracket: 36, reach: 55, tension: 0.71 },
    { stem: 109, hair: 17, bracket: 40, reach: 52, tension: 0.71 },
    { stem: 113, hair: 20, bracket: 34, reach: 60, tension: 0.55 },
    { stem: 124, hair: 17, bracket: 20, reach: 76, tension: 0.8 },
    { stem: 124, hair: 40, bracket: 56, reach: 42, tension: 0.8 },
    { stem: 82, hair: 36, bracket: 30, reach: 74, tension: 0.55 },
    { stem: 92, hair: 20, bracket: 31, reach: 76, tension: 0.53 },
    { stem: 72, hair: 24, bracket: 22, reach: 75, tension: 0.75 },
    { stem: 72, hair: 17, bracket: 56, reach: 76, tension: 0.45 },
  ]) {
    const L = drawing(keys, settings)
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.deepEqual(reviewRoman(L).findings, [])
  }
  const prior = drawing('Æ8', { stem: 109, hair: 17, bracket: 40, reach: 52, tension: 0.71 }, true)
  assert.ok(inspectKeys(prior, prior.keys).some((f) => f.key === '8' && f.rule === 'curve_flat_spot'))
  const earlier = drawing('Æ', { stem: 124, hair: 40, bracket: 20, reach: 42 }, true)
  assert.ok(inspectKeys(earlier, earlier.keys).some((f) => f.key === 'Æ' && f.rule === 'tangent_break'))
})
