import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { wordReview } from '../compose/word-review.mjs'

for (const cut of ['', 'weight=104 width=.96']) {
  test('Tilney shoulders ease into the stem on both sides ' + cut, () => {
    const face = letters('foundation Tilney ' + cut, { only: 'mnhu', unspaced: true })
    assert.deepEqual(face.errors, [])
    for (const key of 'mnhu') {
      const joins = face.joinJumps(key)
      assert.ok(joins.filter((j) => j.straight).length >= (key === 'm' ? 5 : 3), key)
      assert.ok(
        joins.every((j) => j.delta < 0.001),
        key,
      )
      assert.deepEqual(wordReview(face, key).rawObservations, [])
    }
  })
}

for (const name of ['Ferrars', 'Younge', 'Annesley', 'oldstyle']) {
  test(name + ' eases all four brackets of I without moving its stems or corners', () => {
    const draw = (suffix) => letters('foundation ' + name + suffix, { only: 'I', unspaced: true })
    const original = draw('\ncurveFit off')
    const fitted = draw('')
    assert.deepEqual(original.errors, [])
    assert.deepEqual(fitted.errors, [])
    const edges = (face) => face.raw.get('I').layers[0].contours[0].edges
    const rails = (face) => edges(face).filter((e) => e.length === 2)
    assert.deepEqual(rails(fitted), rails(original))
    assert.ok(original.joinJumps('I').some((j) => j.delta > 1))
    const joins = fitted.joinJumps('I')
    assert.equal(joins.filter((j) => j.straight).length, 4)
    assert.ok(joins.every((j) => j.delta < 0.001))
  })
}

test('Tilney keeps the shallow stem joins and the independent open r', () => {
  const face = letters('foundation Tilney weight=104 width=.96', {
    only: 'mnhurabdpqgþ',
    unspaced: true,
  })
  assert.deepEqual(face.errors, [])
  assert.deepEqual(face.review().findings, [])
  // Measure the outside corners in the approved drawing, independent of spacing.
  function corner(keys, height) {
    for (const key of keys) {
      const outline = face.raw.get(key).layers[0].contours[0]
      assert.ok(outline.edges.some(([start]) => Math.abs(start[1] - height) < 0.1), key + ' at ' + height)
    }
  }
  corner('m', 449.5)
  corner('m', 415.53)
  corner('nh', 441.75)
  corner('u', 52.75)
  corner('r', 442.33)
  corner('abdpqgþ', 439.65)
  corner('abdpqgþ', 60.35)
})
