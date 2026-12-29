import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parameters } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { shear } from '../compose/latin.mjs'
import { characters, letters } from '../compose/letters.mjs'
import { section } from '../dist/index.js'
import { stress } from './fixtures/foundation-cases.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const hooked = { width: 0.93, capHeight: 715, weight: 96, contrast: 0.14, slant: -5 }
const upright = { width: 1.02, capHeight: 699, weight: 98, contrast: 0.14, serif: 21, slant: 13 }
const dense = { width: 1.02, capHeight: 664, weight: 95, contrast: 0.03, serif: 49, slant: 10 }
const narrow = { width: 0.79, capHeight: 731, weight: 101, contrast: 0.2, slant: 13 }
const angled = { width: 1.14, capHeight: 692, weight: 76, contrast: 0.04, serif: 55, slant: -7 }
const cuts = [
  {},
  ...Object.values(stress),
  hooked,
  upright,
  dense,
  narrow,
  angled,
  { width: 1.15, weight: 104, capHeight: 660, contrast: 0 },
  { width: 0.78, weight: 104, capHeight: 660, slant: 14, contrast: 0.24, serif: 1, serifWeight: 0.64 },
  { width: 1.04, capHeight: 741, weight: 99, contrast: 0, serif: 60, serifWeight: 0.33, cup: 12, slant: 11 },
]

function proof(cut, keys, beforeRefinement = false) {
  const p = parameters('geometric', cut)
  const L = letters(geometric(p, { beforeRefinement }), { only: keys, unspaced: true })
  assert.deepEqual(L.errors, [])
  const findings = inspectKeys(L, [...keys])
  if (!beforeRefinement) assert.deepEqual(findings, [])
  const shape = (k) => shear(ops.outline(L.raw.get(k)), -Math.tan((p.slant * Math.PI) / 180))
  return { p, findings, shape, horizontal: Math.round(p.weight * (1 - p.contrast)) }
}

test('the arm brackets on E F L T and Z keep their lip weight at every projection', () => {
  const old = proof(angled, 'EFT', true)
  for (const k of 'EFT') assert.ok(old.findings.some((f) => f.key === k && f.rule === 'curve_sweep'))
  for (const cut of cuts) {
    const { p, shape, horizontal } = proof(cut, 'EFLTZ')
    if (!p.serif) continue
    const depth = horizontal + 1.24 * p.serif * Math.min(1, p.width) - 0.02
    const lip = Math.round(p.serifWeight * p.weight)
    for (const k of 'EFLTZ') {
      const y = 'LZ'.includes(k) ? depth : p.capHeight - depth
      const [left, right] = section(shape(k), [0, y]).ink.at(-1)
      assert.ok(Math.abs(right - left - lip) < 0.05, k)
    }
  }
})

test('the D counter survives obliquing and eth projects past both stem edges', () => {
  assert.ok(proof(dense, 'D', true).findings.some((f) => f.rule === 'handle_ratio'))
  assert.ok(proof(narrow, 'Ð', true).findings.some((f) => f.rule === 'edge_spur'))
  for (const cut of cuts) {
    const { p, shape } = proof(cut, 'DÐ')
    for (const k of 'DÐ') assert.equal(shape(k).contours.length, 2)
    const eth = shape('Ð')
    const [left, right] = section(eth, [0, p.capHeight * 0.35]).ink[0]
    const [start, end] = section(eth, [0, p.capHeight / 2]).ink[0]
    assert.ok(left - start >= right - left - 0.01)
    assert.ok(end - right >= right - left - 0.01)
  }
})

test('the J and U returns stay centered and preserve the round baseline overshoot', () => {
  assert.ok(proof(hooked, 'J', true).findings.some((f) => f.rule === 'handle_ratio'))
  assert.ok(proof(upright, 'U', true).findings.some((f) => f.rule === 'curve_flat_spot'))
  for (const cut of cuts) {
    const { shape, horizontal } = proof(cut, 'JU')
    for (const k of 'JU') {
      const s = shape(k)
      assert.equal(s.contours.length, 1)
      assert.ok(Math.abs(s.bounds.bottom + 10) < 0.01)
      const center = (y) => {
        const ink = section(s, [0, y]).ink
        return (ink[0][0] + ink.at(-1)[1]) / 2
      }
      assert.ok(Math.abs(center(-9) - center(horizontal + 5)) < 0.05)
    }
  }
})

test('accented capitals inherit their arm brackets, bowls and returns', () => {
  const keys = 'ÉÈËÊĒĘÙÚÛÜŪŮŰŽŹŻ'
  const src = geometric(parameters('geometric', angled))
  const L = characters(src, keys, { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, [...keys]), [])
})

test('Æ and Œ inherit the E terminals and share a continuous upright with each bowl', () => {
  const offset = { width: 1.11, capHeight: 729, weight: 91, contrast: 0.23, bar: 298, serif: 29, slant: 12 }
  assert.ok(proof(offset, 'Æ', true).findings.some((f) => f.rule === 'stroke_continuation'))
  for (const cut of [offset, ...cuts, { width: 0.78, capHeight: 660, weight: 104, contrast: 0, bar: 400 }]) {
    const { p, shape, horizontal } = proof(cut, 'ÆŒE')
    for (const k of 'ÆŒ') {
      const s = shape(k)
      assert.equal(s.contours.length, 2)
      assert.equal(section(s, [0, p.capHeight - 1]).ink.length, 1)
      if (p.serif) {
        const lipAt = (letter, y) => {
          const [left, right] = section(letter, [0, y]).ink.at(-1)
          return right - left
        }
        for (const y of [horizontal + 0.25, p.capHeight - horizontal - 0.25])
          assert.ok(Math.abs(lipAt(s, y) - lipAt(shape('E'), y)) < 0.05)
      }
    }
    // Measure the full uninterrupted crossbar without assuming its position.
    const ae = shape('Æ')
    const solid = []
    for (let y = Math.round(p.capHeight * 0.2); y < p.capHeight * 0.56; y++)
      if (section(ae, [0, y]).ink.length === 1) solid.push(y)
    assert.ok(Math.abs(solid.length - horizontal) <= 1)
    const [leg, shaft] = section(ae, [0, solid.at(-1) + 2]).ink
    assert.ok(shaft[0] - leg[1] > p.weight * 0.5)
  }
})
