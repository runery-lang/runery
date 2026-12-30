import assert from 'node:assert/strict'
import { test } from 'node:test'
import { geometric } from '../compose/geometric.mjs'
import { parameters } from '../compose/foundation.mjs'
import { shear } from '../compose/latin.mjs'
import { characters, letters } from '../compose/letters.mjs'
import { inspect, section } from '../dist/index.js'
import { stress } from './fixtures/foundation-cases.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const heavy = { width: 1.15, weight: 104, capHeight: 660, slant: 14, serif: 60, contrast: 0, cup: 10 }
const cuts = [
  heavy,
  {},
  ...Object.values(stress),
  { width: 0.85, serif: 56, cup: 10, slant: 12 },
  { width: 0.78, weight: 104, capHeight: 660, slant: 14, contrast: 0.24 },
  { width: 0.78, weight: 104, capHeight: 660, contrast: 0 },
  { width: 1.15, weight: 66, capHeight: 750, slant: -10, contrast: 0.24 },
]

function draw(patch, beforeRefinement = false) {
  const p = parameters('geometric', patch)
  const L = letters(geometric(p, { beforeRefinement }), { only: 'HBMN123457', unspaced: true })
  assert.deepEqual(L.errors, [])
  const findings = inspectKeys(L, [...'BMN123457'])
  if (!beforeRefinement) assert.deepEqual(findings, [])
  const shape = (k) => shear(ops.outline(L.raw.get(k)), -Math.tan((p.slant * Math.PI) / 180))
  return {
    cap: p.capHeight,
    bar: (220 * p.capHeight) / 700,
    horizontal: Math.round(p.weight * (1 - p.contrast)),
    weight: p.weight,
    shape,
    findings,
  }
}

const left = (s, y) => section(s, [0, y]).ink[0][0]
const right = (s, y) => section(s, [0, y]).ink.at(-1)[1]
const width = (s, y) => right(s, y) - left(s, y)

test('M and N diagonals stay inside the same outer rails and serif profiles as H', () => {
  const before = draw({}, true)
  for (const k of 'MN') {
    const old = before.shape(k)
    assert.ok(width(old, before.cap - 1) - width(old, before.cap / 2) > 4)
  }
  for (const cut of cuts) {
    const { cap, shape } = draw(cut)
    const H = shape('H')
    for (const k of 'MN') {
      const s = shape(k)
      const offset = width(s, cap / 2) - width(H, cap / 2)
      for (const dy of [1, 3, 6, 12, 25, 48, 80]) {
        for (const y of [dy, cap - dy]) assert.ok(Math.abs(width(s, y) - width(H, y) - offset) < 0.05)
      }
      assert.equal(s.contours.length, 1)
      assert.equal(section(s, [0, cap / 2]).ink.length, k === 'M' ? 4 : 3)
    }
  }
})

test('1 and 4 join the cap cleanly and 4 has a flush crossbar', () => {
  const before = draw({}, true)
  for (const k of '14') assert.equal(left(before.shape(k), 699), left(before.shape(k), 694))
  assert.ok(left(before.shape('4'), before.bar) - left(before.shape('4'), before.bar + 24) > 5)
  for (const cut of cuts) {
    const { cap, bar, shape } = draw(cut)
    for (const k of '14') {
      const s = shape(k)
      assert.ok(Math.abs(s.bounds.top - cap) < 0.01)
      assert.ok(left(s, cap - 1) - left(s, cap - 6) > 1.5)
      assert.equal(s.contours.length, k === '4' ? 2 : 1)
    }
    const four = shape('4')
    assert.ok(Math.abs(left(four, bar) - four.bounds.left) < 0.01)
  }
})

test('both B bowls preserve the same waist and clear counters in a heavy oblique', () => {
  const before = draw(heavy, true)
  // PathKit used to tear the lower bowl off this B. The union now keeps it whole.
  assert.deepEqual(before.findings.filter((f) => f.key === 'B'), [])
  const old = before.shape('B')
  assert.equal(old.contours.length, 3)
  assert.equal(section(old, [left(old, before.cap / 4) + 1.2 * before.weight, 0], [0, 1]).ink.length, 3)
  for (const cut of cuts) {
    const { shape, cap, horizontal, weight } = draw(cut)
    const B = shape('B')
    assert.equal(B.contours.length, 3)
    const x = left(B, cap / 4) + 1.2 * weight
    const bars = section(B, [x, 0], [0, 1]).ink
    assert.equal(bars.length, 3)
    for (const [bottom, top] of bars) assert.ok(Math.abs(top - bottom - horizontal) < 0.05)
  }
})

test('the 2 diagonal meets the base without a shelf and runs on parallel edges', () => {
  const before = draw(stress.Keystone, true)
  const old = before.shape('2')
  assert.ok(left(old, before.horizontal + 1) - left(old, before.horizontal - 1) > 5)
  for (const cut of cuts) {
    const { cap, horizontal, shape } = draw(cut)
    const two = shape('2')
    const gap = left(two, horizontal + 1) - left(two, horizontal - 1)
    assert.ok(gap > 0 && gap < 2)
    const diagonal = width(two, horizontal + 1)
    for (const y of [0.06, 0.12]) assert.ok(Math.abs(width(two, horizontal + cap * y) - diagonal) < 0.05)
    assert.equal(two.contours.length, 1)
  }
})

test('the 5 shank is upright and meets the bowl in one flat elbow', () => {
  for (const cut of cuts) {
    const { cap, shape, weight } = draw(cut)
    const five = shape('5')
    assert.ok(Math.abs(left(five, cap - 1) - left(five, 0.68 * cap)) < 0.05)
    const elbows = five.contours[0].edges.filter(
      (e) => e.length === 2 && e.every(([, y]) => y > cap * 0.34 && y < cap * 0.64),
    )
    assert.equal(elbows.length, 1)
    const [[x, y], [endX, endY]] = elbows[0]
    assert.ok(Math.abs(y - endY) < 0.05)
    assert.ok(Math.abs(x - endX) > weight * 0.55)
  }
})

test('3 has one clear waist and 7 has a single corner at the end of its arm', () => {
  const before = draw(stress.Counterturn, true)
  const end = before.cap - before.horizontal
  const old = before.shape('7')
  assert.ok(right(old, end + 1) - right(old, end - 1) > 3)
  for (const cut of cuts) {
    const { cap, shape, horizontal, weight } = draw(cut)
    const three = shape('3')
    const x = left(three, 0.52 * cap) + weight * 0.25
    const bars = section(three, [x, 0], [0, 1]).ink
    assert.equal(bars.length, 3)
    assert.ok(Math.abs(bars[1][1] - bars[1][0] - horizontal) < 0.05)
    const seven = shape('7')
    const arm = cap - horizontal
    const step = right(seven, arm + 1) - right(seven, arm - 1)
    assert.ok(step > 0 && step < 1)
    assert.equal(seven.contours.length, 1)
  }
})

test('slanted superscripts and fractions have clear flags and feet', () => {
  for (const patch of [{ slant: 14 }, { slant: -10 }, stress.Counterturn]) {
    const source = geometric(parameters('geometric', patch))
    const L = characters(source, '¹²³¼½¾', { unspaced: true })
    assert.deepEqual(L.errors, [])
    for (const k of '¹²³¼½¾') {
      const r = inspect(k, L.font.get(k), { ops })
      assert.equal(r.bodies, '¹²³'.includes(k) ? 1 : 3)
      assert.equal(r.counters, '¼¾'.includes(k) ? 1 : 0)
      assert.deepEqual(r.findings, [])
    }
  }
})
