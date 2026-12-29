import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foundation, parameters, registry } from '../compose/foundation.mjs'
import { letters, latin } from '../compose/letters.mjs'
import { bases, western } from '../compose/latin.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { romanFoundation } from '../compose/roman-foundation.mjs'
import { makeRoman } from '../examples/roman.js'
import { romanDefaults } from '../compose/roman-variation.mjs'
import { ops } from '../scripts/runtime.mjs'

// Fitted outlines may start at different knots after a union. Compare
// each complete edge, including its handles, with sub-milliunit precision.
function sameInk(a, b) {
  const edges = (s) => s.contours.flatMap((c) => c.edges)
  const A = edges(a),
    B = edges(b)
  return (
    A.length === B.length &&
    A.every((edge) =>
      B.some(
        (other) =>
          edge.length === other.length &&
          edge.every(([x, y], i) => Math.hypot(x - other[i][0], y - other[i][1]) < 0.0005),
      ),
    )
  )
}
const folio = {
  stem: 123,
  hair: 17,
  reach: 73,
  bracket: 20,
  tension: 0.59,
  cup: 0,
  roundness: 0.517,
  shoulder: 0.68,
  crossbar: 300,
}

for (const [cut, settings] of [
  ['Book', {}],
  ['Display', folio],
]) {
  test(
    cut +
      ' preserves the original drawing outside the revised arches, bowls and heads and spaces the Western repertoire',
    async () => {
      const original = makeRoman(cut).font
      original.set(settings)
      const source = await foundation('roman', settings)
      const earlier = romanFoundation(parameters('roman', settings), {
        beforeShoulders: true,
      })
      const prior = romanFoundation(parameters('roman', settings), {
        beforeRefinement: true,
      })
      const L = letters(source, { unspaced: true })
      assert.deepEqual(L.errors, [])
      assert.deepEqual(L.missing(bases), [])
      assert.deepEqual(inspectKeys(L, L.keys), [])
      // Keep the historical comparison on the authored curves. Compare
      // both cuts again with the same finishing pass applied to each.
      const originalCurves = letters(source + '\ncurveFit off', { unspaced: true })
      const reference = letters(earlier, { unspaced: true })
      const eased = letters(earlier + '\n' + source.match(/^curveFit .+$/m)[0], { unspaced: true })
      for (const key of bases)
        if (original.keys.includes(key)) {
          const row = '\n' + key + ': body=path ' + ops.outline(original.get(key)).d + '\n'
          assert.ok(earlier.includes(row), key)
          assert.equal(prior.includes(row), !'nhmu'.includes(key), key)
          assert.equal(
            sameInk(ops.outline(originalCurves.font.get(key)), ops.outline(reference.font.get(key))),
            !'CGSUY3689abdghijklmnpqrsu'.includes(key),
            key,
          )
          assert.equal(
            sameInk(ops.outline(L.font.get(key)), ops.outline(eased.font.get(key))),
            !'CGSUY3689abdghijklmnpqrsu'.includes(key),
            key,
          )
        }
      for (const k of 'oHO') assert.ok(Math.abs(L.raw.get(k).advance - original.get(k).advance) <= 1, k)
      const complete = latin(L)
      assert.deepEqual(complete.errors, [])
      for (const k of western) assert.ok(complete.font.keys.includes(k), k)
      const review = complete.review()
      assert.ok(review.ok, JSON.stringify(review.findings.slice(0, 3)))
    },
  )
}

test('Roman extras preserve counters and the Western review passes at control limits', async () => {
  for (const mode of ['min', 'max'])
    for (const original of [true, false]) {
      const values = Object.fromEntries(
        Object.entries(registry.roman).map(([name, field]) => [name, field[mode] ?? field.default]),
      )
      if (original) Object.assign(values, romanDefaults)
      const L = letters(await foundation('roman', values), { unspaced: true })
      assert.deepEqual(L.errors, [])
      assert.deepEqual(inspectKeys(L, L.keys), [])
      const complete = latin(L)
      assert.deepEqual(complete.errors, [])
      const review = complete.review()
      assert.ok(review.ok, JSON.stringify(review.findings.slice(0, 3)))
      const contours = { Æ: 2, æ: 3, Œ: 2, œ: 3, ß: 1, Ð: 2, ð: 2, Þ: 2, þ: 2 }
      for (const [key, count] of Object.entries(contours)) {
        assert.equal(L.raw.get(key).layers[0].contours.length, count, key)
      }
    }
})

test('the nine native Roman controls change the drawing and pinned feet survive changes to reach', async () => {
  const original = await foundation('roman')
  const row = (s, key) => ops.outline(letters(s, { unspaced: true }).font.get(key)).d
  const examples = {
    stem: 'H',
    hair: 'O',
    reach: 'H',
    bracket: 'I',
    tension: 'I',
    cup: 'I',
    roundness: 'O',
    shoulder: 'n',
    crossbar: 'H',
  }
  for (const [key, k] of Object.entries(examples)) {
    const field = registry.roman[key]
    const changed = await foundation('roman', { [key]: field.max })
    assert.notEqual(row(original, k), row(changed, k), key)
    if (key === 'reach') assert.equal(row(original, 'I'), row(changed, 'I'))
  }
  assert.equal(await foundation('roman', parameters('roman')), original)
  assert.throws(() => parameters('roman', { stem: 500 }), /stem/)
})
