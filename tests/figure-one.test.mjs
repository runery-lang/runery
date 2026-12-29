import { test } from 'node:test'
import assert from 'node:assert/strict'
import { section } from '../dist/index.js'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { parameters, sourceForRecipe } from '../compose/foundation.mjs'
import { figureOne, figureOneControls, refineOne } from '../compose/figure-one.mjs'

const families = ['roman', 'editorial']
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.002, a + ' should match ' + b)
const width = (ink, y) => {
  const spans = section(ink, [0, y]).ink
  assert.equal(spans.length, 1)
  return spans[0][1] - spans[0][0]
}
function check(source, name, p) {
  const L = letters(source, { only: '1', unspaced: true, cache: false })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  assert.deepEqual(reviewFoundation(name, L, p).findings, [])
  const ink = L.raw.get('1').layers[0]
  assert.equal(ink.contours.length, 1)
  assert.equal(ink.bounds.bottom, 0)
  return { ink, L }
}

test('default and historical rows remain ordinary, addressable master outlines', () => {
  for (const name of families) {
    const p = parameters(name)
    const src = sourceForRecipe({ name })
    assert.match(src, /^1: body=path /m)
    assert.equal(figureOne(src, name, p), src)
    assert.equal(figureOne(src, name, { ...p, oneFlagDrop: 1.25, oneFootWeight: 1.1 }), src)
    const { ink } = check(src, name, p)
    close(width(ink, 350), name === 'roman' ? 94 : 108)
    assert.equal(refineOne(ink, p), ink)
    const old = { beforeRefinement: true }
    assert.equal(
      sourceForRecipe({ name, values: { oneFoot: 'bare', oneFlag: 'curved' } }, old),
      sourceForRecipe({ name }, old),
    )
  }
})

test('both families independently keep or change the flag and foot without changing the native rail', () => {
  for (const name of families) {
    const p = parameters(name, { width: 0.89, stem: 92, slant: -10, cup: 6 })
    const native = sourceForRecipe({ name, values: p })
    const { ink: reference } = check(native, name, p)
    const bodies = new Set()
    for (const oneFlag of figureOneControls.oneFlag.choices)
      for (const oneFoot of figureOneControls.oneFoot.choices) {
        const values = { ...p, oneFlag, oneFoot }
        const row = figureOne(native, name, values)
        const { ink } = check(row, name, values)
        close(width(ink, 350), width(reference, 350))
        if (oneFlag === 'original') close(width(ink, 660), width(reference, 660))
        if (oneFoot === 'original') close(width(ink, 12), width(reference, 12))
        if (oneFoot === 'bare') close(width(ink, 12), width(reference, 350))
        bodies.add(ink.d)
      }
    assert.equal(bodies.size, 20)
  }
})

test('the diagonal is cut normal to the ink after slant and keeps the original body override', () => {
  for (const name of families) {
    const p = parameters(name, {
      slant: 14,
      oneFlag: 'diagonal',
      oneFoot: 'slab',
      oneFlagDrop: 0.68,
      oneFlagReach: 1.35,
    })
    const src = sourceForRecipe({ name, values: p })
    const { ink, L } = check(src, name, p)
    assert.deepEqual(L.affected(['_oneDiagonal']), ['_figureOne', '1'])
    const edges = ink.contours[0].edges
    const left = edges.filter((e) => e[0][1] > p.capHeight * 0.5).sort((a, b) => a[0][0] - b[0][0])[0]
    const previous = edges[(edges.indexOf(left) + edges.length - 1) % edges.length]
    const [x, y] = left[0],
      vector = ([u, v]) => [u - x, v - y]
    const a = vector(previous[0]),
      b = vector(left[1])
    close((a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b)), 0)
    const edited = check(L.extract('1') + '\nreplace 1.body: with(projection=110)\n', name, p)
    assert.notEqual(edited.ink.d, ink.d)
    close(width(edited.ink, 350), width(ink, 350))
    close(width(edited.ink, 12), width(ink, 12))
  }
})

test('editing either end stays local and continuous controls retain the contour structure', () => {
  for (const name of families) {
    const p = parameters(name, { oneFlag: 'curved', oneFoot: 'flare', slant: 9 })
    const native = sourceForRecipe({ name, values: { slant: p.slant } })
    const draw = (patch) => check(figureOne(native, name, { ...p, ...patch }), name, p).ink
    const nominal = draw({})
    const structure = (s) => s.contours[0].edges.map((e) => e.length).sort()
    for (const key of ['oneFlagReach', 'oneFlagDrop', 'oneFootReach', 'oneFootWeight']) {
      const axis = figureOneControls[key]
      const small = draw({ [key]: axis.min }),
        large = draw({ [key]: axis.max })
      assert.notEqual(small.d, large.d)
      for (const value of [small, large]) {
        close(width(value, 350), width(nominal, 350))
        close(
          width(value, key.startsWith('oneFoot') ? 672 : 12),
          width(nominal, key.startsWith('oneFoot') ? 672 : 12),
        )
        assert.deepEqual(structure(value), structure(nominal))
      }
    }
  }
})

test('long native and replacement serifs keep their prescribed cup at either end of the design range', () => {
  for (const [name, values] of [
    [
      'editorial',
      {
        width: 1.12,
        stem: 132,
        hair: 28,
        slant: 14,
        capHeight: 750,
        cup: 10,
        tension: 0.88,
        bracket: 44,
        lip: 27,
        reach: 88,
        serifStyle: 'flare',
      },
    ],
    [
      'roman',
      {
        width: 0.75,
        stem: 72,
        hair: 40,
        slant: 14,
        capHeight: 770,
        cup: 8,
        tension: 0.45,
        bracket: 56,
        lip: 1.35,
        reach: 76,
      },
    ],
  ]) {
    const p = parameters(name, values),
      native = sourceForRecipe({ name, values: p })
    check(native, name, p)
    for (const [oneFlag, oneFoot] of [
      ['diagonal', 'bracketed'],
      ['shelf', 'slab'],
      ['curved', 'flare'],
    ]) {
      const settings = {
        ...p,
        oneFlag,
        oneFoot,
        oneFootWeight: 0.76,
        oneFootReach: 0.68,
        oneFlagDrop: 1.4,
        oneFlagReach: 1.35,
      }
      check(figureOne(native, name, settings), name, settings)
    }
  }
})
