import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { geometric } from '../compose/geometric.mjs'
import { parameters } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { bases } from '../compose/latin.mjs'
import { inspectKeys } from '../scripts/letters.mjs'

function draw(patch) {
  const L = letters(geometric(parameters('geometric', patch)), { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.missing(bases), [])
  return L
}
const shape = (L, k) => L.raw.get(k).layers[0]
const near = (a, b) => assert.ok(Math.abs(a - b) < 1, `${a} is not near ${b}`)
const widths = (ink) => ink.map(([a, b]) => b - a)

test('alignment zones rebuild both cases while preserving overshoot and stem widths', () => {
  for (const [capHeight, xHeight] of [
    [660, 540],
    [750, 460],
  ]) {
    const L = draw({ capHeight, xHeight, width: 0.8, contrast: 0.24 })
    near(shape(L, 'H').bounds.top, capHeight)
    near(shape(L, 'O').bounds.top, capHeight + 10)
    near(shape(L, 'l').bounds.top, capHeight + 40)
    assert.ok(shape(L, 'i').bounds.top >= xHeight + 164)
    for (const key of 'noe') near(shape(L, key).bounds.top, xHeight + 10)
    near(shape(L, 'z').bounds.top, xHeight)
    const H = shape(L, 'H')
    for (const thickness of widths(section(H, [0, 150]).ink)) near(thickness, 86)
    const [cross] = widths(section(H, [(H.bounds.left + H.bounds.right) / 2, 0], [0, 1]).ink)
    near(cross, 65)
  }
})

test('roundness, aperture and the alternate a change their intended contours independently', () => {
  const regular = draw({})
  const round = draw({ roundness: 1.1 })
  const open = draw({ aperture: 15 })
  const alternate = draw({ aForm: 'double', xHeight: 520 })
  for (const k of 'OQobdpqg') assert.notEqual(shape(regular, k).d, shape(round, k).d)
  for (const k of 'Cce') assert.notEqual(shape(regular, k).d, shape(open, k).d)
  for (const L of [open, round, alternate]) assert.equal(shape(regular, 'H').d, shape(L, 'H').d)
  assert.deepEqual(inspectKeys(alternate, alternate.keys), [])
  const a = shape(alternate, 'a')
  const center = (a.bounds.left + a.bounds.right) / 2
  assert.equal(section(a, [center, -20], [0, 1]).ink.length, 3)
  assert.equal(section(a, [0, 350]).ink.length, 1)
})

test('variable y return avoids spurs across weight, x-height and slant', () => {
  for (const patch of [
    { slant: -10 },
    { weight: 104, xHeight: 460, width: 0.78 },
    { slant: 14, xHeight: 540 },
    { xHeight: 540, width: 1.15, weight: 66 },
  ]) {
    const L = draw(patch)
    assert.deepEqual(
      inspectKeys(L, ['y', 'e']).filter((f) => f.severity === 'error' || f.rule === 'bar_step'),
      [],
    )
  }
})

test('cup remains open as the bracket height and tension change', () => {
  const base = { serif: 56, cup: 10 }
  const normal = draw(base)
  for (const patch of [{ serifBracket: 0.65 }, { serifTension: 0.45 }]) {
    const L = draw({ ...base, ...patch })
    for (const k of 'In') {
      const s = shape(L, k)
      assert.notEqual(s.d, shape(normal, k).d)
      assert.equal(section(s, [0, 5]).ink.length, k === 'I' ? 2 : 4)
    }
  }
})

test('old managed rows remain reproducible when the bar was adjusted', () => {
  const params = parameters('geometric', { bar: 400 })
  const old = geometric(params, { legacy: true })
  assert.match(old, /; bar=87,215 463,215/)
  assert.match(old, /; bar=0,251 432,251/)
  assert.match(geometric(params), /; bar=0,256.8 432,256.8/)
})

test('geometric proof cuts keep the base outlines clean, including the 8 waist and oblique joins', () => {
  for (const patch of [
    { width: 0.78, weight: 104, xHeight: 460, capHeight: 660, contrast: 0, aperture: -15 },
    { width: 1.15, weight: 66, xHeight: 540, capHeight: 750, roundness: 1.1, contrast: 0.24, aperture: 15 },
    { aForm: 'double', slant: -10, roundness: 0.9 },
    { width: 0.85, serif: 56, cup: 10, slant: 12 },
  ]) {
    const L = draw(patch)
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.equal(shape(L, '8').contours.length, 3)
  }
})
