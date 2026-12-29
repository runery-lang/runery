import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters } from '../compose/letters.mjs'
import { parameters } from '../compose/foundation.mjs'
import { romanFoundation } from '../compose/roman-foundation.mjs'
import { reviewRoman } from '../compose/roman-review.mjs'
import { ops } from '../scripts/runtime.mjs'

const ink = (L, key) => ops.outline(L.raw.get(key))
const arm = '_romanLowerR.shoulder'

function draw(source, only) {
  const L = letters(source, { only, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(L.missing(only), [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  return L
}

test('a rotated numeral ball follows both landings of the Roman r arch through independent edits', () => {
  const source = romanFoundation(parameters('roman'))
  const original = draw(source, 'rl')
  const { fields } = original.fields(arm)
  assert.deepEqual(Object.keys(fields).sort(), ['drop', 'reach'])
  assert.equal(original.fields('_romanArm.branch').kind, 'arch')
  assert.equal(original.fields('_romanArm.terminal').kind, 'ball')
  const reference = ink(original, 'r')
  const bottom = (s) =>
    s.contours[0].edges.find(
      (e) => e.length === 4 && e[0][0] > s.bounds.right - 45 && e[0][1] < 425 && e[0][1] === e[1][1],
    )[0][1]
  for (const [reach, drop] of [
    [20, 0],
    [-20, 0],
    [0, 16],
    [0, -16],
    [10, 6],
  ]) {
    const edit = '\nreplace ' + arm + ': with(reach=' + reach + ',drop=' + drop + ')'
    const changed = draw(source + edit, 'rl')
    const result = ink(changed, 'r')
    assert.equal(result.contours.length, 1)
    assert.equal(result.contours[0].edges.length, reference.contours[0].edges.length)
    assert.ok(Math.abs(result.bounds.right - reference.bounds.right - reach) < 0.001)
    assert.ok(Math.abs(bottom(result) - bottom(reference) + drop) < 0.001)
    assert.equal(ink(changed, 'l').d, ink(original, 'l').d)
  }
})

test('wide shoulders and long feet remain live at mixed high-contrast and inclined settings', () => {
  for (const patch of [
    { width: 1.21, xHeight: 434, slant: 8, stem: 93, hair: 29, bracket: 26, shoulder: 0.59 },
    { width: 1.2, xHeight: 553, slant: -1, stem: 117, hair: 37, bracket: 54, reach: 76, lip: 1.29 },
    { width: 1.16, xHeight: 406, stem: 96, hair: 18, bracket: 51, reach: 48, shoulder: 0.7 },
    {
      width: 1.21,
      xHeight: 403,
      slant: -9,
      stem: 112,
      hair: 24,
      serifStyle: 'flare',
      bracket: 56,
      reach: 65,
      lip: 0.75,
    },
    {
      width: 1.12,
      xHeight: 406,
      slant: -9,
      ascender: 793,
      stem: 91,
      hair: 25,
      serifStyle: 'flare',
      bracket: 44,
      reach: 76,
      lip: 1.11,
      cup: 7,
      tension: 0.75,
    },
    {
      width: 1.23,
      xHeight: 527,
      slant: -3,
      stem: 78,
      hair: 32,
      serifStyle: 'flare',
      bracket: 45,
      reach: 63,
      lip: 1.3,
    },
    {
      width: 1.21,
      xHeight: 493,
      slant: 12,
      ascender: 757,
      stem: 99,
      hair: 34,
      serifStyle: 'flare',
      bracket: 51,
      reach: 64,
      lip: 1.33,
      cup: 3,
      tension: 0.54,
      shoulder: 0.52,
    },
    {
      width: 0.99,
      xHeight: 549,
      slant: 3,
      stem: 120,
      hair: 29,
      bracket: 31,
      reach: 75,
      lip: 0.84,
      cup: 3.5,
      tension: 0.72,
      shoulder: 0.7,
    },
    { serifStyle: 'slab' },
    { serifStyle: 'hairline' },
    { serifStyle: 'wedge' },
  ]) {
    const values = parameters('roman', patch)
    const L = draw(romanFoundation(values), 'rl')
    assert.deepEqual(reviewRoman(L, values).findings, [], JSON.stringify(patch))
    for (const key of 'rl') {
      const { inputs } = L.links().rows.find((r) => r.key === key)
      for (const piece of ['_romanPost', '_romanHead', '_romanFoot'])
        assert.ok(inputs.includes(piece), key + ' ' + piece + ' ' + JSON.stringify(patch))
      if (key === 'r') assert.ok(inputs.includes('_romanArm'))
    }
  }
})

test('the wedge on k shares the ascender angle and leaves a landing below its diagonal', () => {
  for (const patch of [
    {
      width: 1.22,
      xHeight: 459,
      slant: 12,
      ascender: 829,
      stem: 81,
      hair: 24,
      bracket: 51,
      reach: 71,
      lip: 1.18,
      cup: 4.5,
    },
    {
      width: 1.08,
      xHeight: 548,
      slant: -10,
      ascender: 686,
      stem: 115,
      hair: 19,
      bracket: 30,
      reach: 67,
      lip: 0.77,
      cup: 6,
    },
  ]) {
    const L = draw(romanFoundation(parameters('roman', { ...patch, serifStyle: 'wedge' })), 'bdhk')
    const head = L.links().rows.filter((r) => 'bdhk'.includes(r.key))
    for (const { inputs, key } of head) assert.ok(inputs.includes('_romanHead'), key)
  }
})
