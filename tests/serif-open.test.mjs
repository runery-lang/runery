import assert from 'node:assert/strict'
import { test } from 'node:test'
import { curvature, section } from '../dist/index.js'
import { reviewFoundation } from '../compose/base-review.mjs'
import { parameters, program, sourceForRecipe } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

const keys = 'csæœ'
const ink = (L, key) => L.raw.get(key).layers[0]
const read = (source) => {
  const L = letters(source, { only: keys, cache: false, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.missing(keys), [])
  return L
}
const check = (name, values, parts) => {
  const source = program({ name, values, parts })
  const L = read(source)
  assert.deepEqual(inspectKeys(L, L.keys), [], source)
  assert.deepEqual(reviewFoundation(name, L, parameters(name, values)).findings, [], source)
  return L
}

// Probe across the waist, not horizontally through a diagonal.
function waist(s, y) {
  const [[lo, hi]] = section(s, [0, y]).ink
  const x = (lo + hi) / 2
  let width = Infinity
  for (let slope = 0; slope <= 2; slope += 0.1) {
    const hit = section(s, [x, y], [slope, 1]).ink.find(([a, b]) => a <= 0 && b >= 0)
    if (hit) width = Math.min(width, hit[1] - hit[0])
  }
  return width
}

const cases = {
  roman: [
    {},
    { width: 0.83, xHeight: 549, slant: 14, stem: 83, hair: 33, aperture: 11, crossbar: 295 },
    { width: 0.75, xHeight: 400, slant: 6, stem: 72, hair: 17 },
    { width: 0.75, xHeight: 555, slant: -10, stem: 72, hair: 17 },
    { width: 0.75, xHeight: 555, slant: 14, stem: 72, hair: 17 },
    { width: 1.24, xHeight: 555, slant: 14, stem: 124, hair: 40 },
    { width: 1.16, xHeight: 403, slant: -8, stem: 81, hair: 31, aperture: -15 },
  ],
  editorial: [
    {},
    { width: 0.85, xHeight: 515, slant: 14, stem: 132, hair: 28 },
    { width: 0.85, xHeight: 515, slant: -10, stem: 132, hair: 13 },
    { width: 1.12, xHeight: 435, slant: -10, stem: 93, hair: 22 },
    { width: 1.12, xHeight: 435, slant: 14, stem: 132, hair: 28 },
    { width: 1.1, xHeight: 459, stem: 115, hair: 15, roundness: 0.94, aperture: -15 },
  ],
}

for (const [name, cuts] of Object.entries(cases)) {
  test(name + ' keeps the same open turns, counters and joined spine across pressure extremes', () => {
    const samples = cuts.map((cut, at) => {
      const L = check(name, cut)
      const s = ink(L, 's')
      const width = waist(s, L.settings.x / 2)
      assert.ok(width > L.settings.thick * 0.5 && width < L.settings.thick * 1.5)
      if (at === 0) assert.ok(width > L.settings.thick * 0.8)
      const edges = s.contours[0].edges
      // Each outer bowl, crossing and inner bowl shares a radius with its neighbor.
      for (const i of [0, 1, 2, 3, 9, 10, 11, 12]) {
        const delta = Math.abs(curvature(edges.at(i - 1), 1) - curvature(edges[i], 0))
        assert.ok(delta < 1e-6, 's, join ' + i + ' in cut ' + at)
      }
      return { source: L, at }
    })
    // Roman ligatures borrow live layers and can change construction.
    const only = name === 'roman' ? 'cs' : keys
    assert.deepEqual(partCorrespondence(samples, { only }).findings, [])
  })

  test(name + ' exposes the blade and spine as editable Runery calls and preserves earlier rows', () => {
    const values = { width: name === 'roman' ? 0.96 : 0.95 }
    const start = check(name, values)
    const edited = check(name, values, { 'c.body': 'with(opening=6)', 's.body': 'with(inner=.58)' })
    const compact = read(edited.extract(keys))
    for (const key of keys) {
      assert.equal(ink(start, key).d !== ink(edited, key).d, 'cs'.includes(key))
      assert.equal(ink(edited, key).d, ink(compact, key).d)
    }
    const earlier = sourceForRecipe({ name }, { beforeRefinement: true })
    assert.doesNotMatch(earlier, /_serifSpine|_serifOpen|_joinedAE|_joinedOE/)
    for (const key of 'cs') assert.ok(earlier.includes('\n' + key + ': body=path '))
  })
}

test('the Editorial ligature eyes lift independently while the bridge and left bowl stay fixed', () => {
  const L = check('editorial', {})
  const changed = check('editorial', {}, { 'æ.body': 'with(lift=2)', 'œ.body': 'with(lift=2)' })
  for (const key of 'æœ') {
    const [outer, bowl, eye] = ink(L, key).contours
    const [next, counter, lifted] = ink(changed, key).contours
    assert.deepEqual(next, outer)
    assert.deepEqual(counter, bowl)
    const top = (part) => Math.max(...part.edges.map(([pt]) => pt[1]))
    assert.equal(top(lifted) - top(eye), 2)
  }
})
