import test from 'node:test'
import assert from 'node:assert/strict'
import { loadDesign } from './fixtures/geometry.mjs'
import { area, at, crosscuts, distance, graft, inspect, oval, path, rect } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'

test('trim finds all three crossings on a cubic and keeps their parameters paired', () => {
  const a = [
      [0, -8],
      [10, 14],
      [20, -14],
      [30, 8],
    ],
    b = [
      [-1, 0],
      [31, 0],
    ]
  const cuts = crosscuts(a, b)
  assert.equal(cuts.length, 3)
  for (const [i, c] of cuts.entries()) {
    assert.ok(Math.abs(c.t - [0.2, 0.5, 0.8][i]) < 1e-7)
    assert.ok(distance(at(a, c.t), at(b, c.u)) < 1e-8)
  }
  assert.throws(
    () =>
      crosscuts(
        [
          [0, 0],
          [1, 0],
        ],
        [
          [1, 0],
          [1, 2],
        ],
      ),
    /endpoint/,
  )
  assert.throws(
    () =>
      crosscuts(
        [
          [0, 0],
          [2, 0],
        ],
        [
          [1, 0],
          [3, 0],
        ],
      ),
    /Coincident/,
  )
})
test('a graft preserves original cubic segments and trims both sides of a crossing', () => {
  const s = oval(0, 0, 90).anchor('top', 0, 90)
  const flange = rect(45, -12, 80, 32)
  for (const base of [s, s.reverse()]) {
    const r = graft(base, flange)
    assert.deepEqual(r.get('top'), [0, 90])
    assert.equal(r.contours.length, 1)
    assert.equal(r.contours[0].edges.filter((e) => e.length === 4).length, 4)
    assert.ok(Math.abs(area(r.contours[0]) - area(ops.union(s, flange).contours[0])) < 0.1)
  }
  assert.throws(() => graft(s, rect(110, 30, 20, 10)), /paired/)
  assert.throws(() => graft(s, path(1, 2).line(3, 4).open()), /closed/)
})
test('the Q tail meets both sides of a counter without a hairline segment', () => {
  const { font: f } = loadDesign()
  for (const p of [
    { stem: 70, hair: 31, roundness: 0.516 },
    { stem: 56, hair: 16, roundness: 0.64 },
    { stem: 134, hair: 54, roundness: 0.49 },
  ]) {
    f.set(p)
    const g = f.get('Q')
    assert.equal(g.layers.length, 1)
    const extra = Math.max(0, p.hair - 28)
    const tail = path(268, 76 + p.hair * 0.86)
      .cubic(415, 82 + p.hair * 0.86, 441, -105 + p.stem * 0.5, 648, -82 + p.stem * 0.25)
      .line(649, -98 + p.stem * 0.25)
      .cubic(453, -135 - p.stem * 0.28, 410, 62 + p.hair * 0.86 - extra, 279, 55 + p.hair * 0.86 - extra * 0.62)
      .close()
    const reference = ops.union(...f.get('O').layers, tail)
    const ink = (s) => s.contours.map(area).reduce((a, b) => a + b, 0)
    assert.ok(Math.abs(ink(reference) - ink(g.layers[0])) < 0.5)
    const r = inspect('Q', g, { ops, expect: { bodies: 1, counters: 1 } })
    assert.deepEqual(r.findings, [])
    assert.equal(r.counters, 1)
    assert.ok(g.layers[0].contours.every((c) => c.edges.every((e) => distance(e[0], e.at(-1)) > 1)))
  }
})

test('smooth solves the omitted handle for signed curvature in either direction', async () => {
  const { curvature, joinError } = await import('../dist/index.js')
  for (const side of [-1, 1]) {
    const y = side * 90
    const s = path(0, 0)
      .cubic(0, y * 0.75, 50, y, 90, y)
      .smooth(190, y * 0.4, 190, 0)
      .open()
    const [a, b] = s.contours[0].edges
    assert.ok(joinError(a, b).degrees < 1e-9)
    assert.ok(Math.abs(curvature(a, 1) - curvature(b, 0)) < 1e-9)
    assert.throws(
      () =>
        path(0, 0)
          .cubic(0, y * 0.75, 50, y, 90, y)
          .smooth(190, y * 1.3, 190, y * 2),
      /signed curvature/,
    )
  }
  assert.throws(() => path(0, 0).smooth(20, 20, 40, 0), /Draw an edge/)
  const line = path(0, 0).line(100, 0)
  assert.throws(() => line.smooth(150, 20, 200, 20), /signed curvature/)
  assert.deepEqual(line.smooth(150, 20, 200, 20, 30).open().contours[0].edges[1][1], [130, 0])
})
