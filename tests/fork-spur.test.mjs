import test from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { foundationPresets } from './fixtures/foundation-cases.mjs'
import { program } from '../compose/foundation.mjs'

// The diagonal used to end flat across the continuation of the right arm.
// Remove the head serifs to isolate the projection at the baseline.
const broken = `cap 680 x 442 asc 742 desc -236
thick 84 thin 33 stress 24 swell 1.3 soft 22
y: left=fill 150.975,0 241.025,0 45.025,442 -45.025,442; right=366,442,40.96 196,8.84,41.78 110,-169.92,47.104 24,-194.2752,80.24 s=0 e=round`

test('a flat diagonal projecting across the y tail is visible at the fork', () => {
  for (const slant of [0, -8, 12]) {
    const L = letters('slant ' + slant + '\n' + broken, { cache: false })
    assert.deepEqual(L.errors, [])
    const hits = inspectKeys(L, ['y']).filter((f) => f.rule === 'fork_spur')
    assert.equal(hits.length, 1)
    assert.equal(hits[0].severity, 'error')
    assert.ok(hits[0].evidence.rightShelf > 15)
    assert.equal(hits[0].at[1], 0)
    assert.ok(L.review().findings.some((f) => f.rule === 'fork_spur'))
  }
})

test('clean forks across foundation presets do not trigger the shelf check', () => {
  for (const [name, rows] of Object.entries(foundationPresets({ values: {} }))) {
    for (const [label, values] of rows) {
      const L = letters(program({ name, values }), {
        cache: false,
        only: 'y',
        unspaced: true,
      })
      assert.deepEqual(L.errors, [], label)
      assert.deepEqual(
        inspectKeys(L, ['y']).filter((f) => f.rule === 'fork_spur'),
        [],
        label,
      )
    }
  }
})
