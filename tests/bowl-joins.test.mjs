import assert from 'node:assert/strict'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { parameters } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { characters } from '../compose/letters.mjs'
import { stress } from './fixtures/foundation-cases.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const draw = (settings, beforeAnatomy = false) => {
  const L = characters(geometric(settings, { beforeAnatomy }), 'obdpqþa', { unspaced: true })
  assert.deepEqual(L.errors, [])
  return L
}
const sectionAt = (L, k, t) => section(ops.outline(L.font.get(k)), [0, t * L.settings.x]).ink
function notch(L, k, t) {
  const ink = sectionAt(L, k, t)
  if (ink.length < 2) return 0
  const index = 'dqa'.includes(k) ? ink.length - 2 : 0
  return ink[index + 1][0] - ink[index][1]
}

for (const [label, values] of Object.entries(stress)) {
  test(label + ' lightens both sides of the stem junction, preserving o overshoot, weight and counter', () => {
    const settings = parameters('geometric', values)
    const old = draw(settings, true)
    const l = draw(settings)
    // The oval pen now has four exact quadrants. Preserve the design
    // measurements independently of how many curves the pen emits.
    const shape=ops.outline(l.font.get('o'))
    assert.equal(shape.contours.length,2)
    assert.equal(shape.bounds.bottom,-10)
    assert.equal(shape.bounds.top,settings.xHeight+10)
    const widths=d=>sectionAt(d,'o',.5).map(([a,b])=>b-a)
    const previous=widths(old)
    assert.equal(widths(l).length,2)
    widths(l).forEach((w,i)=>assert.ok(Math.abs(w-previous[i])<.02))
    const before5=characters(geometric(settings,{beforeRefinement:true}),'o',{unspaced:true})
    assert.equal(ops.outline(before5.font.get('o')).d,ops.outline(old.font.get('o')).d)
    assert.deepEqual(inspectKeys(l, l.keys), [])
    for (const k of 'bdpqþa') {
      assert.equal(ops.outline(l.font.get(k)).contours.length, 2, k)
      for (const t of [0.09, 0.91]) {
        assert.ok(notch(l, k, t) > 20, k)
        assert.ok(notch(l, k, t) > notch(old, k, t) + 10, k)
      }
      const ink = sectionAt(l, k, 0.5)
      assert.equal(ink.length, 2, k)
      for (const [a, b] of ink) assert.ok(Math.abs(b - a - settings.weight) < 1, k)
    }
  })
}

test('joined bowls keep two notches at both extremes and one counter through roundness changes', () => {
  for (const patch of [
    { width: 0.78, xHeight: 540, weight: 104, slant: 14, roundness: 0.9 },
    { width: 1.15, xHeight: 460, weight: 66, contrast: 0.24, roundness: 1.1, slant: -10 },
  ]) {
    const L = draw(parameters('geometric', patch))
    for (const k of 'bdpqþa') {
      assert.equal(ops.outline(L.font.get(k)).contours.length, 2, k)
      for (const t of [0.1, 0.9]) assert.ok(notch(L, k, t) > 10, k)
    }
  }
})
