import assert from 'node:assert/strict'
import test from 'node:test'
import { path, glyph, inspect, oval, strokePinch, at, section, tangent } from '../dist/index.js'
import { loadDesign } from './fixtures/geometry.mjs'
import { ops } from '../scripts/runtime.mjs'

test('opposing walls flag a pinch while gradual thinning and constant widths pass', () => {
  const stroke = (inset) =>
    path(0, 0).line(40, 0).line(40, 240).line(0, 240).cubic(inset, 160, inset, 80, 0, 0).close()
  assert.equal(strokePinch(stroke(0), 40), undefined)
  assert.equal(strokePinch(stroke(12), 40), undefined)
  assert.equal(strokePinch(stroke(34), 40).evidence.width, 14.5)
  assert.equal(strokePinch(stroke(34), 20), undefined)
  const taper = path(0, 0).line(50, 0).line(50, 240).line(42, 240).cubic(31, 160, 8, 80, 0, 0).close()
  assert.equal(strokePinch(taper, 40), undefined)
  const hair = oval(0, 0, 100).compound(oval(0, 0, 90).reverse())
  assert.equal(strokePinch(hair, 40), undefined)
})
test('an earlier Display question mark had smooth curves and a nearly vanishing terminal', () => {
  const { font: f } = loadDesign('Display'),
    p = f.values
  const x = 451 - p.stem,
    top = 712 - p.hair,
    center = 234 + (x - 357) * 0.35
  const rise = (top - 577) * 0.56,
    inner = 105 - 70 * (rise / 68) ** 2
  const prior = path(105, 577)
    .cubic(105, 577 + rise, inner, top, center, top)
    .cubic(center + (x - center) * 0.95, top, x, 542 + (top - 542) * 0.55, x, 542)
    .cubic(x, 385, 206, 388, 206, 237)
    .line(206, 203)
    .line(234, 203)
    .line(234, 225)
    .cubic(234, 344, 451, 362, 451, 546)
    .cubic(451, 650, 374, 712, 234, 712)
    .cubic(121, 712, 35, 649, 35, 566)
    .cubic(35, 504, 105, 509, 105, 577)
    .close()
  const g = glyph(483, prior)
  assert.deepEqual(inspect('?', g, { ops }).findings, [])
  const h = inspect('?', g, { ops, expect: { hairline: p.hair } }).findings[0]
  assert.equal(h.rule, 'stroke_pinch')
  assert.ok(h.evidence.width < 3)
  assert.deepEqual(inspect('?', f.get('?'), { ops, expect: { hairline: p.hair } }).findings, [])
})
test('both weights keep enough ink on the question mark shoulder and the middle of seven', () => {
  for (const name of ['Book', 'Display']) {
    const { font: f } = loadDesign(name)
    for (const [key, edge, target] of [
      ['?', 0, f.values.hair * 0.66],
      ['7', 2, f.values.stem * 0.52],
    ]) {
      const s = f.get(key).layers.at(-1)
      const e = s.contours[0].edges[edge]
      const widths = []
      for (let i = 10; i < 91; i++) {
        const p = at(e, i / 100),
          [x, y] = tangent(e, i / 100)
        const span = section(s, p, [-y, x]).ink.find(([l, r]) => Math.min(Math.abs(l), Math.abs(r)) < 1e-4)
        assert.ok(span)
        widths.push(span[1] - span[0])
      }
      assert.ok(
        Math.min(...widths) >= target,
        name + ' ' + key + ' minimum ' + Math.min(...widths) + ' vs ' + target,
      )
    }
  }
})
