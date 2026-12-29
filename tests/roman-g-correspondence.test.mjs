import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters, outline } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'
import { reviewRoman } from '../compose/roman-review.mjs'

const components = ['_romanCapitalG.curve', '_romanPost.ink', '_romanCrossbar.bar', '_romanCapitalG.foot']
function capitals(settings, replacement = '') {
  const L = letters('foundation roman ' + settings + '\n' + replacement, {
    only: 'CG',
    unspaced: true,
    cache: false,
  })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.missing('CG'), [])
  assert.deepEqual(inspectKeys(L, L.keys), [], settings)
  assert.deepEqual(reviewRoman(L, L.source.foundation.values).findings, [], settings)
  assert.deepEqual(
    L.layers('G').map((l) => l.from),
    components,
    settings,
  )
  return L
}

test('the full width transition keeps G editable and shares its serif pressure with C', () => {
  const samples = [0.75, 0.96, 1, 1.01, 1.032, 1.033, 1.04, 1.16, 1.24].map((width) => {
    const L = capitals('width=' + width)
    // The C is a complete contour with the opposite winding. Match its
    // upper serif by its two endpoints, independently of the starting edge.
    const ring = (key) => outline(L.layers(key)[0].path).contours[0].edges
    const bend = (key) =>
      ring(key)
        .filter(
          (e) =>
            e.length === 4 &&
            e.every(([x, y]) => x > 370 * width && y >= 673) &&
            (e[0][1] === 673 || e[3][1] === 673),
        )
        .map((e) => (e[0][0] < e[3][0] ? e : e.toReversed()))
        .sort((a, b) => a[0][0] - b[0][0])
    const g = bend('G')
    assert.equal(g.length, 2)
    assert.deepEqual(bend('C'), g)
    const [[, , approach, join], [, leave, far, tip]] = g
    assert.deepEqual(join, [+(width * 585).toFixed(5), 673])
    assert.deepEqual(tip, [+(width * 616).toFixed(5), 704])
    assert.ok(Math.abs((tip[0] - far[0]) / (tip[1] - far[1]) - width / 2) < 0.00001)
    if (width === 1)
      assert.deepEqual(
        [approach, leave, far],
        [
          [548, 673],
          [600.5, 673],
          [608.25, 688.5],
        ],
      )
    if (width > 1.1) {
      const left = (712 - join[1]) / (join[0] - approach[0]) ** 2
      const right = (far[1] - join[1]) / (leave[0] - join[0]) ** 2
      assert.ok(Math.abs(left - right) < 0.000001)
    }
    return { at: { width }, source: L }
  })
  assert.deepEqual(partCorrespondence(samples).findings, [])
})

test('a thin post and a deep floor never pull the wrong G handle', () => {
  const samples = [
    'width=.75 stem=72 hair=17 slant=-10 capHeight=640',
    'width=.75 stem=77 hair=39 capHeight=715',
    'width=.86 stem=79 hair=39 slant=-5 capHeight=737',
    'width=1.16 stem=96 hair=21 slant=14 capHeight=723',
    'width=1.24 stem=124 hair=40 slant=14 capHeight=770',
  ].map((at) => ({ at, source: capitals(at) }))
  assert.deepEqual(partCorrespondence(samples, { only: 'G' }).findings, [])
})

test('a live crossbar edit survives the pressure correction on a widened G', () => {
  const source = 'width=1.04'
  const initial = capitals(source)
  const changed = capitals(source, 'replace _romanCapitalG.crossbar: with(left=430)')
  assert.equal(changed.layers('G')[2].bounds.left, 430)
  assert.notEqual(changed.raw.get('G').layers[0].d, initial.raw.get('G').layers[0].d)
  assert.equal(changed.raw.get('C').layers[0].d, initial.raw.get('C').layers[0].d)
})
