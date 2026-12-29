import test from 'node:test'
import assert from 'node:assert/strict'
import {
  area,
  at,
  distance,
  family,
  glyph,
  inspect,
  oval,
  range,
  rect,
  ribbon,
  section,
  stroke,
  sweep,
  tangent,
} from 'runery-lang'
import { pens, ops, ribbon as composeRibbon } from 'runery-lang/compose'
import { compile } from 'runery-lang/export'

test('a variable-width nib measures the full stroke on its normal and preserves anchors', () => {
  assert.equal(ribbon, composeRibbon)
  assert.equal(ribbon, pens.ribbon)
  const spine = stroke([0, 0], [240, 320]).anchor('end', 240, 320)
  const shape = ribbon(spine, [20, 100], { start: 'butt', end: 'butt' })
  assert.deepEqual(shape.get('end'), [240, 320])
  assert.equal(spine.contours[0].closed, false)
  assert.ok(shape.contours[0].closed)
  assert.ok(Math.abs(area(shape.contours[0]) - 400 * 60) < 1e-5)
  for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const [[l, r]] = section(shape, [240 * t, 320 * t], [-0.8, 0.6]).ink
    assert.ok(Math.abs(r - l - (20 + 80 * t * t * (3 - 2 * t))) < 1e-4)
    assert.ok(Math.abs(l + r) < 1e-5)
  }
  const line = stroke([0, 0], [300, 0])
  assert.deepEqual(ribbon(line, 40).bounds, { left: -20, bottom: -20, right: 320, top: 20 })
  assert.deepEqual(ribbon(line, 40, { end: 'butt' }).bounds, { left: -20, bottom: -20, right: 300, top: 20 })
})

test('offset cubics follow pressure at interior stations on each side of the inflection', () => {
  const spine = stroke([0, 0], ...sweep([0, 0, 38], [270, 98, 'E'], [610, 42, 'E'], [790, 108, 38]))
  const pressure = [14, 73, 38, 10]
  const ink = ribbon(spine, pressure)
  assert.ok(ink.contours[0].edges.length < 72)
  for (const [i, edge] of spine.contours[0].edges.entries()) {
    for (let k = 1; k < 24; k++) {
      const t = k / 24
      const [dx, dy] = tangent(edge, t)
      const rows = section(ink, at(edge, t), [-dy, dx]).ink
      const [l, r] = rows.find(([l, r]) => l <= 0 && r >= 0)
      const half = (pressure[i] + (pressure[i + 1] - pressure[i]) * t * t * (3 - 2 * t)) / 2
      assert.ok(Math.abs(r - half) < 0.25 && Math.abs(l + half) < 0.25)
    }
  }
  const reversed = ribbon(spine.reverse(), [...pressure].reverse())
  for (const x of [32, 240, 440, 700]) {
    const [[p, q]] = section(ink, [x, 0], [0, 1]).ink
    const [[a, b]] = section(reversed, [x, 0], [0, 1]).ink
    assert.ok(distance([p, q], [a, b]) < 1e-6)
  }
})

test('closed pen strokes keep a real counter in both directions and survive OpenType round trip', () => {
  const font = family('Rings', { weight: range(67, 50, 90) })
  for (const [key, reverse] of [
    ['O', false],
    ['o', true],
  ])
    font.glyph(key, (p) => {
      const path = oval(330, 350, 259, 330)
      const ink = ribbon(reverse ? path.reverse() : path, [p.weight, 36, p.weight, 36, p.weight])
      assert.ok(area(ink.contours[0]) > 0 && area(ink.contours[1]) < 0)
      return glyph(660, ink)
    })
  for (const weight of [50, 67, 90]) {
    font.set({ weight })
    for (const k of 'Oo') {
      const m = inspect(k, font.get(k), { ops })
      assert.equal(m.counters, 1)
      assert.equal(m.bodies, 1)
      assert.deepEqual(m.findings, [])
      const rows = section(ops.outline(font.get(k)), [0, 350]).ink
      assert.ok(rows.length === 2 && rows.every(([l, r]) => Math.abs(r - l - weight) < 0.01))
    }
  }
  const { verification } = compile(font, {
    strict: true,
    policy: { expect: { O: { counters: 1 }, o: { counters: 1 } } },
  })
  assert.deepEqual(verification.warnings, [])
})

test('bad inputs and folds are reported where the drawing must change', () => {
  const simple = stroke([0, 0], [100, 0])
  for (const width of [0, NaN, -1, Infinity, [], [12], [20, 0], ['3', 1], [1, 2, 3], null])
    assert.throws(() => ribbon(simple, width), /width/i)
  assert.throws(() => ribbon(simple, 23, { caps: 'square' }), /Unknown/)
  assert.throws(() => ribbon(simple, 23, { start: 'square' }), /round or butt/)
  assert.throws(() => ribbon(rect(0, 0, 20, 10), 3), /tangents/)
  assert.throws(() => ribbon(oval(0, 0, 120), 18, { end: 'round' }), /no end caps/)
  assert.throws(() => ribbon(oval(0, 0, 120), [1, 2, 3, 4, 5]), /first and last/)
  assert.throws(() => ribbon(oval(0, 0, 5), 15), /folds/)
  assert.throws(() => ribbon(oval(0, 0, 60).compound(oval(0, 0, 30)), 5), /continuous/)
  assert.throws(() => ribbon(stroke([0, 0], [0, 0]), 10), /tangent/)
  assert.throws(() => ribbon(stroke([0, 0], [200, 0, 0, 2, 200, 2]), 14), /folds/)
})
