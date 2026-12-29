import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { geometric } from '../compose/geometric.mjs'
import { parameters } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'

const cuts = [
  {
    width: 0.8,
    weight: 98,
    contrast: 0.05,
    xHeight: 520,
    serif: 53,
    serifBracket: 0.3,
  },
  { width: 0.9, weight: 101, serif: 56, cup: 9, slant: -9 },
  {
    width: 0.78,
    weight: 104,
    xHeight: 460,
    contrast: 0,
    serif: 60,
    cup: 12,
    slant: 14,
  },
  { width: 0.78, weight: 104, slant: 14 },
  { width: 1.15, weight: 66, xHeight: 540, contrast: 0.24 },
].map((patch) => parameters('geometric', patch))

function draw(values) {
  const L = letters(geometric(values), { only: 'rvwxy', unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  return (key, y) => section(L.raw.get(key).layers[0], [0, y]).ink
}

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.1, `${a} differs from ${b}`)
const widths = (ink) => ink.map(([a, b]) => b - a)

test('lowercase diagonals keep their designed normal weight and matching crowns', () => {
  for (const cut of cuts) {
    const { xHeight: x, width, weight } = cut
    const ink = draw(cut)
    for (const [key, run, factor] of [
      ['y', 209, 0.95],
      ['v', 209, 0.95],
      ['x', 379, 0.95],
      ['w', 147, 0.89],
    ]) {
      const bands = widths(ink(key, key === 'w' ? x / 2 : x - 120))
      assert.equal(bands.length, key === 'w' ? 4 : 2)
      // The finished weight is normal to each visible stroke. In a
      // backslant the rising arm is steeper than the falling arm.
      const level = key === 'w' ? x / 2 : x - 120
      const plus = ink(key,level+1)
      const minus = ink(key,level-1)
      bands.forEach((band,i) => {
        const dx = (plus[i][0]-minus[i][0])/2
        const slope = Math.tan(cut.slant*Math.PI/180)
        near(Math.abs(dx-slope),run*width/x)
        near(band / Math.hypot(1, dx), weight * factor)
      })
    }
    for (const y of [x - 1, x - 20, x - 120]) {
      const v = ink('v', y).flat()
      const fork = ink('y', y).flat()
      assert.equal(v.length, fork.length)
      fork.forEach((edge, i) => near(edge, v[i]))
    }
    // The returning stroke exits through the same vertex, without a shelf.
    const [before, after] = [-0.01, 0.01].map((y) => ink('y', y))
    assert.equal(before.length, 1)
    assert.equal(after.length, 1)
    before[0].forEach((edge, i) => near(edge, after[0][i]))
  }
})

test('r opens away from the stem below a distinct, overshooting shoulder', () => {
  for (const cut of cuts) {
    const { xHeight: x, width, weight, contrast } = cut
    const ink = draw(cut)
    const crest = x + 10
    const h = Math.round(weight * (1 - contrast))
    assert.equal(ink('r', crest + 1).length, 0)
    assert.equal(ink('r', crest - 1).length, 1)
    const crown = ink('r', x - 12)
    assert.equal(crown.length, 2)
    assert.ok(crown[1][0] - crown[0][1] > 0.24 * weight)
    assert.ok(widths(crown)[1] > 80 * width)
    // Below the crown the flared tip is a separate island. On a thin cut,
    // the shoulder and the stem can also be separate here.
    const edge = (y) => ink('r', y).at(-1)[1] - Math.tan((cut.slant * Math.PI) / 180) * y
    assert.ok(edge(crest - h - 3) - edge(crest - h - 30) > width * 55)
  }
})

test('pinned v2 and v1 drawings retain the earlier capital-scaled rows', () => {
  for (const cut of cuts) {
    for (const mode of [{ previous: true }, { legacy: true }]) {
      const source = geometric(cut, mode)
      assert.match(source, /^v: V sx=.76 sy=/m)
      assert.match(source, /^r: n.stem; shoulder=0,/m)
      assert.doesNotMatch(source, /^_fall:/m)
      assert.ok(source.includes('gap ' + Math.round(76 * cut.width + cut.serif * 0.45) + ' minimum'))
    }
  }
})
