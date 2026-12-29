import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { foundation, parameters } from '../compose/foundation.mjs'
import { shear } from '../compose/latin.mjs'
import { characters } from '../compose/letters.mjs'

// Editorial has broad downstrokes and hairline returns. Undo both transforms
// before measuring its pressure pattern, including the separate m counters.
for (const patch of [{}, { width: 0.85, slant: -10, cup: 10 }, { width: 1.12, slant: 14, cup: 5 }]) {
  const values = parameters('editorial', patch)
  test('Editorial keeps rounded joins and high contrast at width ' + values.width, async () => {
    const source = await foundation('editorial', values)
    const L = characters(source, 'unhmy', { unspaced: true })
    assert.deepEqual(L.errors, [])
    const slope = Math.tan((values.slant * Math.PI) / 180)
    const drawing = (key) => shear(ops.outline(L.font.get(key)), -slope).scale(1 / values.width, 1)

    for (const key of 'unhm') {
      // Turn the u to measure its curved return in the same frame as the n.
      const shape = key === 'u' ? drawing(key).scale(-1, -1).translate(0, L.settings.x) : drawing(key)
      const posts = section(shape, [0, 190]).ink
      assert.equal(posts.length, key === 'm' ? 3 : 2)
      for (let i = 1; i < posts.length; i++) {
        const left = posts[i - 1][1]
        const span = posts[i][0] - left
        const arch = (t) => section(shape, [left + span * t, 0], [0, 1]).ink.at(-1)
        // A straight diagonal into a pointed shoulder has almost no change
        // in rise over equal intervals. Both rails should flatten gradually.
        const entry = arch(0.1)
        const middle = arch(0.4)
        const crown = arch(0.7)
        for (const rail of [0, 1]) {
          const initialRise = middle[rail] - entry[rail]
          const finalRise = crown[rail] - middle[rail]
          assert.ok(initialRise > 2 * finalRise && finalRise > 0, key + ' shoulder')
        }
        assert.ok(arch(0.8)[1] > L.settings.x, key + ' overshoot')
        for (const t of [0.2, 0.3, 0.4, 0.5]) {
          const [lower, upper] = arch(t)
          assert.ok(upper - lower > 7 && upper - lower < 20, key + ' hairline')
        }
      }
    }

    // Recover perpendicular arm weights from actual ink, allowing for the
    // different slopes. An equal-arm repair here would erase the design.
    const y = drawing('y')
    const row = (h) => section(y, [0, h]).ink
    const center = ([a, b]) => (a + b) / 2
    const widths = row(320).map(([a, b], i) => {
      const tangent = (center(row(380)[i]) - center(row(260)[i])) / 120
      return (b - a) / Math.hypot(1, tangent)
    })
    assert.equal(widths.length, 2)
    assert.ok(Math.abs(widths[0] - 92) < 0.2)
    assert.ok(Math.abs(widths[1] - 18) < 0.2)
  })
}
