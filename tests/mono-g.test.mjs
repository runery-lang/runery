import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mono } from '../compose/mono-foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewMono } from '../compose/mono-review.mjs'
import { preset } from '../examples/foundations/mono/build.mjs'

test('a compact Mono program supports full and selected anatomy review', () => {
  const L = letters('foundation mono gForm=square', { cache: false })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, ['g']), [])
  assert.deepEqual(inspectKeys(L, L.keys).filter(f => f.severity !== 'note'), [])
  assert.ok(L.review().ok)
})

// Keep the foundation settings and pieces, but draw only g in this sweep.
function draw(values) {
  const source = mono(values).split('\n').filter(line =>
    !line.includes(':') || line.startsWith('_') || line.startsWith('g:')).join('\n')
  const L = letters(source, { cache: false })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(reviewMono(L, values).findings, [], JSON.stringify(values))
  assert.deepEqual(inspectKeys(L, ['g']).filter(f => f.severity !== 'note'), [], JSON.stringify(values))
  return L
}

for (const gForm of ['book', 'open', 'square', 'tilt']) {
  test('Mono g, ' + gForm + ', keeps its contours and smooth turns', () => {
    draw({ ...preset('typewriter').values, gForm })
    for (const weight of [48, 66, 84, 104, 124])
      for (const width of [.9, 1, 1.1])
        for (const patch of [{}, {xHeight:480,descender:160,contrast:.02}, {xHeight:560,descender:230,contrast:.2}]) {
          const L = draw({ weight, width, ...patch, gForm })
          if (gForm !== 'square') continue
          const ink = ops.outline(L.font.get('g'))
          const { mono:cell, x, thin } = L.settings
          // The bar must touch the crown along a full tangent, even just below the top.
          for (const depth of [.1, thin * .45, thin * .85]) {
            const spans = section(ink, [0, x + 10 - depth]).ink
            assert.equal(spans.length, 1)
            assert.ok(spans[0][0] <= cell * 282 / 630 && spans[0][1] >= cell * 550 / 630 - .01)
          }
        }
  })
}
