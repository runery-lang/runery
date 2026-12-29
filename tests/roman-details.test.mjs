import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { parameters } from '../compose/foundation.mjs'
import { romanFoundation } from '../compose/roman-foundation.mjs'
import { characters } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const vertical = (shape, x) => section(shape, [x, 0], [0, 1]).ink
const horizontal = (shape, y) => section(shape, [0, y]).ink
const outline = (L, key) => ops.outline(L.font.get(key))

function sample(settings, beforeRefinement = false) {
  const source = romanFoundation(parameters('roman', settings), {
    beforeRefinement,
  })
  const L = characters(source, 'bdpqþruß', { unspaced: true })
  assert.deepEqual(L.errors, [])
  return L
}

// Place both cut ends on the baseline. A rectangular post which sticks
// through the cut gives a flat step instead of a continuously rising spur.
function spur(L, key) {
  const raw = outline(L, key)
  const shape = key === 'q' ? raw.scale(-1, -1).translate(0, 490) : raw
  const [left, right] = horizontal(shape, 244)[0]
  return [0.25, 0.47, 0.68, 0.9].map((t) => vertical(shape, left + t * (right - left))[0][0])
}

function notch(L) {
  const shape = outline(L, 'u')
  const [stem] = horizontal(shape, 365).at(-1)
  const [join] = vertical(shape, stem - 0.1)[0]
  const runs = horizontal(shape, join - 50)
  return runs.at(-1)[0] - runs.at(-2)[1]
}

function arm(L) {
  const shape = outline(L, 'r')
  const [, stem] = horizontal(shape, 180)[0]
  return vertical(shape, stem + 2).at(-1)
}

test('the previous Roman has the stepped b and q and a higher, pinched r', () => {
  const prior = sample({}, true)
  for (const key of 'bq') {
    const heights = spur(prior, key)
    assert.equal(heights[2], heights[3])
  }
  assert.ok(arm(prior)[0] > 330)
  assert.ok(notch(sample({})) > notch(prior) + 2)
})

test('Roman bowls, spurs and shoulders stay open across the control range', () => {
  for (const stem of [72, 94, 124])
    for (const hair of [17, 40])
      for (const shoulder of [0.51, 0.72])
        for (const roundness of [0.515, 0.6]) {
          const L = sample({ stem, hair, shoulder, roundness })
          assert.deepEqual(inspectKeys(L, L.keys), [])
          for (const key of 'bq') {
            const heights = spur(L, key)
            for (let i = 1; i < heights.length; i++)
              assert.ok(heights[i] > heights[i - 1] + 8, key + ' stepped cut ' + heights)
          }
          for (const key of 'bdpqþ') {
            const raw = outline(L, key)
            const shape = 'dq'.includes(key) ? raw.scale(-1, 1) : raw
            assert.equal(shape.contours.length, 2, key)
            const [, edge] = horizontal(shape, 244)[0]
            // Exclude the projecting head and foot outside the bowl.
            const column = (x) => vertical(shape, edge + x).filter(([lo, hi]) => hi > -12 && lo < 500)
            const [[bottom, lower], [upper, top]] = column(2)
            assert.ok(bottom > 85 && top < 405, key + ' shallow notch')
            assert.ok(lower > 150 && upper < 330, key + ' diagonal join')
            // Guard against thinning the curved entry into a hairline sliver.
            for (let x = 35; x <= 145; x += 5) {
              const runs = column(x)
              assert.equal(runs.length, 2, key)
              for (const [lo, hi] of runs) assert.ok(hi - lo >= hair * 0.75, key + ' thin bowl at ' + x)
            }
          }
          const [inside, outside] = arm(L)
          assert.ok(inside > 210 && inside < 300 && outside > 310 && outside < 375)
          assert.ok(notch(L) > 17)
        }
})

test('sloped head lips retain their weight against the matching foot', () => {
  for (const stem of [72, 94, 124])
    for (const hair of [17, 28, 40]) {
      const source = romanFoundation(parameters('roman', { stem, hair }))
      const L = characters(source, 'mp', { unspaced: true })
      for (const key of 'mp') {
        const shape = outline(L, key)
        const [head] = horizontal(shape, 475)[0]
        const [foot] = horizontal(shape, key === 'p' ? -203 : 10)[0]
        const [base, top] = vertical(shape, head + 1).at(-1)
        const [bottom, lip] = vertical(shape, foot + 1)[0]
        const ratio = (top - base) / (lip - bottom)
        assert.ok(ratio >= 0.74 && ratio <= 0.94, key + ' head to foot ratio ' + ratio)
      }
    }
})

test('the revised free feet, ear and end cuts correct the earlier extremes', () => {
  for (const settings of [{}, { stem: 72, hair: 17 }, { stem: 124, hair: 40 }]) {
    const drawing = (beforeRefinement) =>
      characters(romanFoundation(parameters('roman', settings), { beforeRefinement }), 'sgilurpqþ', {
        unspaced: true,
      })
    const previous = drawing(true)
    const current = drawing(false)
    assert.deepEqual(inspectKeys(current, current.keys), [])
    for (const key of 'ilpqrþ') {
      const width = (L) => {
        const [left, right] = horizontal(outline(L, key), 'ilr'.includes(key) ? 10 : -203)[0]
        return right - left
      }
      assert.ok(width(current) > width(previous) + 24, key + ' unsupported stem')
    }
    const aperture = (L) => {
      const [[, stem], [inside]] = horizontal(outline(L, 'u'), 80)
      return inside - stem
    }
    assert.ok(aperture(current) > aperture(previous) + 8, 'narrow return on u')

    // The droplet hangs freely and clears the ring at its lower edge.
    assert.equal(horizontal(outline(previous, 'g'), 432).length, 2)
    const ear = horizontal(outline(current, 'g'), 432)
    assert.equal(ear.length, 3)
    assert.ok(ear[2][0] - ear[1][1] > 60)
    assert.equal(outline(current, 'g').contours.length, 3)
    assert.ok(outline(current, 'g').bounds.top <= 505)

    // Both end faces should be upright throughout, even at a heavy stem.
    const lean = (L) => {
      const shape = outline(L, 's')
      const top = (y) => horizontal(shape, y).at(-1)[1]
      const bottom = (y) => horizontal(shape, y)[0][0]
      return [Math.abs(top(380) - top(440)), Math.abs(bottom(10) - bottom(140))]
    }
    assert.ok(lean(previous).every((n) => n > 1))
    assert.ok(lean(current).every((n) => n < 0.1))
  }
})
