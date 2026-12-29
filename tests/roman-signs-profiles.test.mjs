import assert from 'node:assert/strict'
import { test } from 'node:test'
import { namedParts, renderRecipe } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { reviewRoman } from '../compose/roman-review.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { ops } from '../scripts/runtime.mjs'

const outline = (L, key) => ops.outline(L.font.get(key))
async function draw(values, parts) {
  const source = await renderRecipe({ name: 'roman', values, parts })
  const L = letters(source, { unspaced: true })
  assert.deepEqual(L.errors, [])
  return { source, L }
}

test('a projected Roman bowl edit reaches the ligatures and eth through live Runery parts', async () => {
  const values = { width: 1.18, slant: 8, xHeight: 443, ascender: 756, hair: 25 }
  const { L, source } = await draw(values)
  const original = namedParts(source)
  const other = namedParts((await draw({ ...values, aperture: 15, roundness: 0.58, reach: 52 })).source)
  for (const [id, borrowers] of [
    ['_romanOpenBowl.ink', 'eæœ'],
    ['_romanRoundLower.ink', 'oœð'],
    ['_romanSharpS.foot', 'ß'],
  ]) {
    assert.ok(other[id] && original[id])
    const { L: revised } = await draw(values, { [id]: other[id] })
    const changed = L.keys.filter((k) => outline(L, k).d !== outline(revised, k).d)
    assert.deepEqual(changed.sort(), [...borrowers].sort(), id)
  }
  assert.ok(original['_romanSharpS.spine'])
  assert.ok(original['_romanLowerEth.slash'])
})

test('the Roman drop is one editable part across the arch, ligature, inverted g and turned figures', async () => {
  for (const [values, borrowers] of [
    [{}, 'aæ'],
    [{ aForm: 'single' }, 'æ'],
    [{ gForm: 'single', width: 1.18, slant: 8, xHeight: 443, hair: 25 }, 'aæg'],
    [{ aForm: 'single', gForm: 'single' }, 'æg'],
  ]) {
    const { L, source } = await draw(values)
    const id = '_romanBall.ink'
    const original = namedParts(source)[id]
    assert.ok(original)
    // Move one control within the drop. Its seam and the landing on
    // the upright or neighbouring bowl stay at their original extrema.
    const { L: revised } = await draw(values, { [id]: original.replace('$left $base', '$left $(base+3)') })
    const changed = L.keys.filter((k) => outline(L, k).d !== outline(revised, k).d)
    assert.deepEqual(changed.sort(), [...borrowers, ...'3569'].sort(), JSON.stringify(values))
    for (const k of changed) {
      assert.equal(outline(L, k).contours.length, outline(revised, k).contours.length, k)
    }
  }
})

test('mixed pressures keep the intended counters and clean final turns and crossings', async () => {
  // These combine short ascenders, crossing weight, forward and backward
  // leans, and broad landings that single-axis checks can miss.
  const cases = [
    { width: 1.14, slant: 10, xHeight: 555, ascender: 683, capHeight: 758, stem: 111, hair: 24 },
    { width: 1.18, slant: 10, xHeight: 412, ascender: 800, capHeight: 756, stem: 124, hair: 40 },
    { width: 1.2, slant: -1, xHeight: 520, ascender: 686, capHeight: 689, stem: 75, hair: 30 },
    { width: 1.13, slant: -9, xHeight: 521, ascender: 706, capHeight: 696, stem: 124, hair: 39 },
    { width: 1.1, slant: -5, xHeight: 448, ascender: 759, stem: 79, hair: 40, roundness: 0.578 },
    { width: 1.21, slant: 9, xHeight: 465, stem: 96, hair: 20, serifStyle: 'slab' },
    { width: 1.16, slant: 9, xHeight: 443, stem: 116, hair: 33, serifStyle: 'slab' },
    { width: 0.84, slant: -2, capHeight: 709, stem: 100, hair: 19, serifStyle: 'wedge' },
    { width: 1.04, slant: 14, capHeight: 674, stem: 123, hair: 30, serifStyle: 'wedge' },
    { width: 0.77, slant: 13, xHeight: 515, ascender: 825, stem: 72, hair: 33, crossbar: 334 },
  ]
  const counters = { a: 1, æ: 2, œ: 2, o: 1, ð: 1, ß: 0, '&': 2 }
  for (const values of cases) {
    const { L } = await draw(values)
    const ink = Object.keys(counters)
    const label = JSON.stringify(values)
    assert.deepEqual(inspectKeys(L, ink), [], label)
    for (const key of ink) assert.equal(outline(L, key).contours.length, counters[key] + 1, key + ' ' + label)
  }
})

test('a short or strongly inclined single-storey g keeps a round drop and a light return', async () => {
  for (const patch of [
    { width: 0.75, xHeight: 520, descender: 246, slant: -8, stem: 123, hair: 17 },
    { width: 0.9, xHeight: 552, descender: 150, slant: 8, stem: 117, hair: 23 },
    { width: 0.78, xHeight: 515, descender: 150, slant: -9, stem: 107, hair: 18 },
    { width: 1.18, xHeight: 489, descender: 152, slant: -10, stem: 72, hair: 40 },
  ]) {
    const values = { ...patch, aForm: 'single', gForm: 'single' }
    const { L } = await draw(values)
    const keys = [...'agq']
    const label = JSON.stringify(values)
    assert.deepEqual(inspectKeys(L, keys), [], label)
    const review = reviewRoman(L, values)
    assert.deepEqual(
      review.findings.filter((f) => keys.includes(f.key)),
      [],
      label,
    )
    assert.ok(review.measurements.g.single_storey_turn.actual > 0)
    assert.equal(outline(L, 'g').contours.length, 2, label)
    assert.ok(Math.abs(outline(L, 'g').bounds.bottom + values.descender) < 0.001)
  }
})

test('a compressed wedge retains a definite corner on linked posts above and below the body', async () => {
  for (const [keys, patch] of [
    ['pq', { width: 1.22, slant: 12, descender: 148, stem: 81, hair: 24, lip: 1.18, bracket: 51, reach: 71 }],
    ['pq', { width: 1.2, slant: 8, descender: 145, stem: 73, hair: 34, lip: 1.19, bracket: 21, reach: 46 }],
    [
      'bdh',
      {
        width: 1.08,
        slant: -10,
        ascender: 686,
        xHeight: 548,
        stem: 115,
        hair: 19,
        lip: 0.77,
        bracket: 30,
        reach: 67,
      },
    ],
  ]) {
    const { L } = await draw({ ...patch, serifStyle: 'wedge' })
    assert.deepEqual(inspectKeys(L, [...keys]), [], keys)
    const slope = Math.tan((patch.slant * Math.PI) / 180)
    for (const key of keys) {
      // Measure both bevels of each foot and the bevel of each flag.
      const below = keys === 'pq'
      const runs = []
      for (const e of outline(L, key).contours[0].edges) {
        if (e.length !== 2) continue
        const [[x, y], [u, v]] = e
        if (!(below ? Math.max(y, v) < -80 : Math.min(y, v) > 610 && Math.max(y, v) < patch.ascender - 1))
          continue
        const dx = Math.abs(u - x - slope * (v - y))
        if (dx > 1 && Math.abs(v - y) > 1) runs.push(dx / Math.abs(v - y))
      }
      assert.equal(runs.length, below ? 2 : 1, key)
      assert.ok(Math.max(...runs) <= 2.001, key)
    }
  }
})

test('the same flare clears both the raised flag and its inverted heel in a broad backslant', async () => {
  for (const [keys, patch] of [
    [
      'adu',
      {
        width: 1.21,
        slant: -9,
        xHeight: 403,
        stem: 112,
        hair: 24,
        reach: 65,
        bracket: 56,
        lip: 0.75,
        aForm: 'single',
      },
    ],
    // Ascending stems occupy a different vertical span. An x-height
    // correction applied to their heads would straighten this turn.
    [
      'bdhþ',
      {
        width: 1.21,
        slant: -9,
        xHeight: 512,
        ascender: 818,
        stem: 72,
        hair: 20,
        reach: 58,
        bracket: 40,
        lip: 0.94,
        cup: 3.5,
      },
    ],
    [
      'unm',
      {
        width: 1.21,
        slant: -6,
        xHeight: 543,
        stem: 83,
        hair: 19,
        reach: 70,
        bracket: 50,
        lip: 1.22,
        cup: 8,
        uForm: 'round',
      },
    ],
  ]) {
    const { L } = await draw({ ...patch, serifStyle: 'flare' })
    assert.deepEqual(inspectKeys(L, [...keys]), [], keys)
  }
})
