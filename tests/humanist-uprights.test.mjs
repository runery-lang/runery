import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLetterSession } from '../compose/letters.mjs'
import { humanist, humanistParameters } from '../compose/humanist-foundation.mjs'
import { reviewUprights } from '../compose/stem-review.mjs'
import { edges, random } from '../examples/foundations/humanist/sweep.mjs'

// The shared check for paired stems, u heads and the floor of a round u.
test('paired stems match at every end of the range and at unusual settings', () => {
  const draw = createLetterSession()
  for (const patch of [...edges(), ...random(40, 9)]) {
    const values = humanistParameters(patch), findings = []
    const L = draw(humanist(values), { cache: false, unspaced: true })
    assert.deepEqual(L.errors, [])
    reviewUprights(L, values, findings, {})
    assert.deepEqual(findings, [], JSON.stringify(patch))
  }
})
