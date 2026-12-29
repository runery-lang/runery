import assert from 'node:assert/strict'
import { test } from 'node:test'
import { oldstyle, oldstyleParameters } from '../compose/oldstyle-foundation.mjs'
import { letters, outline } from '../compose/letters.mjs'
import { section } from '../dist/index.js'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

function capitals(keys, patch) {
  const values = oldstyleParameters(patch)
  const L = letters(oldstyle(values), { only: keys, unspaced: true, cache: false })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.missing(keys), [])
  const findings = [...inspectKeys(L, L.keys), ...reviewFoundation('oldstyle', L, values).findings]
  assert.deepEqual(findings.map((f) => f.key + ':' + f.rule), [], JSON.stringify(patch))
  return L
}

test('a heavy slab leaves the T in one piece and a high crossbar keeps the A open', () => {
  const T = capitals('T', { hair: 29, serifStyle: 'slab', reach: 43, lip: 26, slant: -1 })
  const [stem, , right, left] = T.layers('T')
  // The stem must reach into both arms at the join, even when the lip exceeds the hairline.
  for (const arm of [right, left]) {
    const middle = (stem.bounds.left + stem.bounds.right) / 2
    const x = Math.max(arm.bounds.left + 1, Math.min(arm.bounds.right - 1, middle))
    const cuts = section(outline(arm.path), [x, 0], [0, 1]).ink
    assert.ok(cuts.some(([bottom, top]) => bottom < stem.bounds.top && stem.bounds.top < top))
  }
  capitals('A', { width: 0.87, capHeight: 724, stem: 99, hair: 42, crossbar: 370 })
})

test('the B waist and P, R and thorn counters turn smoothly through high stress', () => {
  const keys = 'BPRÞD'
  const samples = [
    {},
    { stem: 99, stress: 28, roundness: 0.95, crossbar: 324, slant: -6 },
    { width: 1.11, hair: 46, stress: 32, roundness: 0.97 },
    { width: 1.11, capHeight: 644, hair: 38, stress: 31, roundness: 1.05, lip: 26, slant: -6 },
    { width: 0.91, stem: 104, crossbar: 376 },
    { width: 1.05, capHeight: 656, stem: 100, hair: 35, roundness: 1.05, slant: 6 },
  ].map((at) => ({ at, source: capitals(keys, at) }))
  assert.deepEqual(partCorrespondence(samples, { only: keys }).findings, [])
})

test('the short side of a diagonal serif lands tangent under a deep slab or flare', () => {
  const slab = { serifStyle: 'slab' }
  capitals('X', { ...slab, width: 0.9, reach: 47, lip: 22, bracket: 51, tension: 0.74, asymmetry: 0.14, slant: 10 })
  capitals('AVW', { ...slab, width: 0.98, capHeight: 659, stem: 77, reach: 40, lip: 21, bracket: 47, tension: 0.73, asymmetry: 0.28, slant: -6 })
  capitals('XY', { ...slab, width: 1.01, capHeight: 697, reach: 37, lip: 17, bracket: 32, tension: 0.68, asymmetry: 0.05, slant: 3 })
  capitals('K', { serifStyle: 'flare', width: 0.93, reach: 37, lip: 18, bracket: 55, tension: 0.46, asymmetry: 0.28 })
  capitals('R', { ...slab, width: 0.92, reach: 57, asymmetry: 0.3, crossbar: 371, legForm: 'straight' })
  capitals('AVW', { serifStyle: 'wedge', width: 0.91, reach: 55, bracket: 24, tension: 0.51, asymmetry: 0.03, slant: -3 })
  capitals('HPI', { reach: 52, bracket: 39, asymmetry: 0.04, slant: 4 })
  capitals('HILMR', { stem: 97, reach: 56, lip: 16, bracket: 43, tension: 0.71, asymmetry: 0.04, slant: -2 })
  capitals('KXY', { ...slab, width: 0.93, capHeight: 711, stem: 110, reach: 55, bracket: 32, tension: 0.75, asymmetry: 0.04, slant: -3 })
  capitals('YÆ', { ...slab, width: 1.01, capHeight: 669, stem: 80, hair: 41, reach: 57, lip: 19, bracket: 47, tension: 0.74, asymmetry: 0.1, slant: -5 })
})

test('the open M and the swept pen strokes retain clean joins in a backslant', () => {
  capitals('M', { width: 0.86, stem: 99, hair: 25, bracket: 56, slant: -10, splay: 0 })
  capitals('M', { width: 1.11, capHeight: 644, hair: 38, stress: 31, roundness: 1.05, serifStyle: 'slab', lip: 26, slant: -6 })
  capitals('Q', { width: 1.11, hair: 46, stress: 32, slant: -6 })
  capitals('RSU', { width: 0.86, capHeight: 640, hair: 24, stress: 8, crossbar: 318, slant: -10, legLength: 0.92 })
})

test('both sizes of W bury the thin stroke in the middle of the neighboring diagonal', () => {
  const samples = [
    {},
    { width: 0.86, stem: 74, hair: 46, slant: -10, capHeight: 640, xHeight: 405, lip: 28, bracket: 56 },
    { width: 1.12, stem: 110, hair: 24, slant: 12, capHeight: 730, xHeight: 490, lip: 14, bracket: 24 },
  ].map((at) => ({ at, source: capitals('Ww', at) }))
  for (const { source } of samples) {
    for (const key of 'Ww') {
      const parts = Object.fromEntries(source.layers(key).map((p) => [p.name, outline(p.path)]))
      const [[end, y], [start]] = parts.left.contours[0].edges[3]
      const [low, high] = section(parts.right, [0, y]).ink[0]
      assert.ok(low < start && start < end && end < high)
      assert.ok(Math.abs((end + start) - (high + low)) < 0.001)
    }
  }
  assert.deepEqual(partCorrespondence(samples, { only: 'Ww' }).findings, [])
})

test('shared terminals also meet narrow lowercase posts and diagonal pen cuts', () => {
  const slab = { serifStyle: 'slab' }
  capitals('ifHR', { serifStyle: 'flare', reach: 52, bracket: 25, tension: 0.45, asymmetry: 0.28, slant: -7 })
  capitals('f', { hair: 41, reach: 55, lip: 25, bracket: 54, tension: 0.67, asymmetry: 0.26, slant: 7 })
  capitals('y', {
    ...slab, width: 0.87, xHeight: 463, descender: 241, stem: 93, hair: 42, stress: 11,
    reach: 54, lip: 21, bracket: 52, tension: 0.74, cup: 6.5, asymmetry: 0.01, slant: 4, terminalSize: 0.87,
  })
  capitals('y', { ...slab, width: 0.88, xHeight: 405, stem: 88, hair: 27, reach: 56, bracket: 50, tension: 0.74, asymmetry: 0.01, slant: -5 })
  capitals('y', { xHeight: 480, reach: 49, bracket: 51, tension: 0.5, asymmetry: 0.29, slant: -7 })
  capitals('&', { ...slab, width: 1.08, capHeight: 699, stem: 66, hair: 45, slant: -1 })
  capitals('&', { ...slab, tension: 0.75, lip: 22, reach: 55, slant: -3, bracket: 32 })
})

test('a broad reach does not kink the outer bracket of V, W and Y terminals', () => {
  capitals('vw', { width: 0.91, reach: 51, bracket: 56, tension: 0.45, asymmetry: 0.23 })
  capitals('w', { serifStyle: 'wedge', reach: 56, bracket: 53, asymmetry: 0.27 })
  capitals('Y', { width: 1.03, capHeight: 715, serifStyle: 'slab', reach: 57, bracket: 26, tension: 0.46, slant: 3 })
  capitals('y', {
    width: 1.12, xHeight: 422, descender: 248, stem: 103, hair: 32, lip: 25, cup: 3.5,
    reach: 57, bracket: 55, tension: 0.62, asymmetry: 0.26, terminalSize: 1.15, terminalForm: 'cut',
  })
  capitals('y', {
    xHeight: 483, descender: 268, stem: 107, hair: 37, lip: 27, cup: 2, reach: 56, bracket: 48,
    tension: 0.62, asymmetry: 0.24, slant: 5, terminalSize: 1.02, serifStyle: 'wedge',
  })
})
