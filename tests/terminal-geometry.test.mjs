import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { parameters } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { reviewGeometric } from '../compose/foundation-review.mjs'
import { shear } from '../compose/latin.mjs'
import { letters } from '../compose/letters.mjs'
import { stress } from './fixtures/foundation-cases.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const cuts = [
  {},
  ...Object.values(stress),
  // The inner r crown used to change curvature abruptly at this intermediate width.
  { width: 0.93, xHeight: 522, weight: 96, contrast: 0.14, slant: -5 },
  { width: 0.78, xHeight: 540, weight: 66, contrast: 0, roundness: 0.9, slant: -10 },
  { width: 0.78, weight: 104, capHeight: 660, slant: 14, contrast: 0.24 },
  {
    width: 0.78,
    weight: 104,
    xHeight: 460,
    contrast: 0,
    aperture: -15,
    serif: 60,
    cup: 12,
  },
  {
    width: 1.15,
    weight: 104,
    xHeight: 460,
    slant: 14,
    contrast: 0,
    roundness: 0.9,
  },
  {
    width: 1.15,
    weight: 66,
    xHeight: 540,
    slant: -10,
    contrast: 0.24,
    roundness: 1.1,
  },
]

function upright(L, p, key) {
  return shear(ops.outline(L.font.get(key)), -Math.tan((p.slant * Math.PI) / 180))
}

test('finished terminal curves pass inspection and e retains an open mouth with a lighter bar', () => {
  for (const patch of cuts) {
    const p = parameters('geometric', { ...patch, aForm: 'double' })
    const L = letters(geometric(p), { only: 'aertj', unspaced: true })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    const { findings, measurements } = reviewGeometric(L, p)
    assert.deepEqual(findings, [])
    const e = upright(L, p, 'e')
    const mid = (e.bounds.left + e.bounds.right) / 2
    const [, [low, high]] = section(e, [mid, 0], [0, 1]).ink
    const ratio = (high - low) / L.settings.thin
    assert.ok(ratio > 0.8 && ratio < 0.93)
    assert.ok(measurements.e.mouth > 0.08 * p.xHeight)
  }
})

test('t retains two projecting arms and t and j turn through consistent overshoots', () => {
  for (const patch of cuts) {
    const p = parameters('geometric', patch)
    const L = letters(geometric(p), { only: 'tj', unspaced: true })
    const t = upright(L, p, 't')
    const [[left, right]] = section(t, [0, p.xHeight * 0.64]).ink
    const [[start, end]] = section(t, [0, p.xHeight - L.settings.thin / 2]).ink
    const [bottom, top] = section(t, [(right + end) / 2, 0], [0, 1]).ink.at(-1)
    assert.ok(Math.abs(top - p.xHeight) < 0.1)
    assert.ok(top - bottom < 0.93 * L.settings.thin)
    assert.ok(t.bounds.top - top > 0.75 * (p.capHeight - p.xHeight))
    assert.ok(left - start >= 0.48 * p.weight)
    assert.ok(end - right >= 0.7 * p.weight)
    assert.ok(Math.abs(t.bounds.bottom + 8) < 0.1)
    assert.ok(Math.abs(upright(L, p, 'j').bounds.bottom + 214) < 0.1)
  }
})
