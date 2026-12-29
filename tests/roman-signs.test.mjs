import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inspect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { foundation } from '../compose/foundation.mjs'
import { characters } from '../compose/letters.mjs'

const samples = [
  ['roman', { width: 1.24 }],
  ['roman', { width: 1.24, stem: 124, hair: 40, slant: 14, capHeight: 770, xHeight: 555 }],
  [
    'editorial',
    {
      width: 0.93,
      serifStyle: 'wedge',
      stem: 126,
      hair: 18,
      xHeight: 449,
      slant: -2,
      reach: 71,
      gForm: 'single',
      tailLength: 1.04,
    },
  ],
  [
    'editorial',
    {
      width: 0.88,
      stem: 120,
      hair: 15,
      xHeight: 479,
      slant: 11,
      descender: 247,
      reach: 62,
      gForm: 'single',
      aForm: 'single',
    },
  ],
]

test('wide and sloped signs retain the dollar bar, registration ring and legible miniatures', async () => {
  for (const [name, values] of samples) {
    const L = characters(await foundation(name, values), 'R® S$ 3³¾', { unspaced: true })
    assert.deepEqual(L.errors, [])
    const shape = (k) => ops.outline(L.font.get(k))
    for (const [key, count] of Object.entries({ $: 3, '®': 4, '³': 1, '¾': 4 })) {
      const hint = name + ' ' + JSON.stringify(values) + ' ' + key
      assert.deepEqual(inspect(key, L.font.get(key), { ops }).findings, [], hint)
      assert.equal(shape(key).contours.length, count, hint)
    }
    const dollar = shape('$').bounds
    const s = shape('S').bounds
    assert.ok(dollar.top > s.top + 85 && dollar.bottom < s.bottom - 85)
    const tiny = shape('³').bounds
    assert.ok(tiny.bottom >= 350 && tiny.top >= 700)
    if (name === 'editorial') {
      // A scaled editorial 3 has two ball terminals. Both must survive
      // in these cuts even when stretching the figure to a slot fails.
      const curves = (c) => c.edges.filter((edge) => edge.length === 4).length
      const native = curves(shape('3').contours[0])
      for (const key of '³¾')
        assert.ok(
          shape(key).contours.some((c) => curves(c) >= native - 1),
          key,
        )
    }
  }
})
