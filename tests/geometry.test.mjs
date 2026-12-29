import {loadDesign} from './fixtures/geometry.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  band,
  serif,
  capped,
  joinError,
  rect,
  path,
  oval,
  glyph,
  area,
  contains,
  curveChecks,
  lint,
  visible,
  Shape,
  guard,
  family,
  range,
  inspect,
  auditor,
  split,
  distance,
  svg,
} from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { makeRoman } from '../examples/roman.js'
import { romanContracts } from '../examples/contracts.js'
import old from './early-boundaries.json' with { type: 'json' }
import ampersands from './ampersands.json' with { type: 'json' }

const contours = (cs) => {
  const shapes = cs.map((edges) => Shape.from(edges, true))
  return shapes[0].compound(...shapes.slice(1))
}
test('PathKit operations preserve winding, holes, islands, orientation and empty results', () => {
  const a = rect(0, 0, 100, 100),
    b = rect(50, 0, 100, 100)
  assert.equal(ops.intersect(a, b).contours.map(area)[0], 5000)
  assert.equal(ops.union(a, b.reverse()).contours.map(area)[0], 15000)
  assert.equal(ops.subtract(a, a), null)
  assert.equal(ops.xor(a, b).contours.length, 2)
  const ring = ops.subtract(a, rect(10, 10, 80, 80))
  const nested = ops.union(ring, rect(20, 20, 60, 60))
  assert.deepEqual(
    nested.contours.map(area).sort((a, b) => a - b),
    [-6400, 3600, 10000],
  )
  assert.equal(contains(nested, [15, 15]), false)
  assert.equal(contains(nested, [25, 25]), true)
  assert.equal(contains(nested, [500, 10]), false)
  assert.equal(ops.outline(glyph(10)), null)
  assert.throws(() => ops.union(path(2, 3).line(7, 8).open()), /closed/)
})
test('all 110 stored Runery witnesses correspond, including passing measurements and locations', () => {
  let total = 0
  for (const { id, contours: rows, measurements: reference } of ampersands) {
    const report = visible('&', contours(rows))
    const actual = [
      ...report.findings.filter((f) => ['curve_step', 'curve_flat_spot', 'curve_reversal'].includes(f.rule)),
      ...report.measurements,
    ]
    assert.equal(actual.length, reference.length, id)
    for (const expected of reference) {
      const index = actual.findIndex((h) => h.rule === expected.rule && distance(h.at, expected.at) < 0.04)
      assert.ok(index >= 0, id + ' ' + expected.rule)
      const [now] = actual.splice(index, 1)
      assert.equal(now.severity, (expected.ratio ?? 1) < 1 ? 'note' : 'warning')
      if (expected.other) assert.ok(distance(now.other, expected.other) < 0.04)
      if (expected.ratio !== undefined) assert.ok(Math.abs(now.evidence.ratio - expected.ratio) < 0.0001)
      total++
    }
  }
  assert.equal(total, 110)
})
test('flat spot spans a join, survives reversal and subdivision, leaves round bowls alone', () => {
  const q = path(231, 28).cubic(152, 28, 116, 114, 116, 182).cubic(116, 234, 144, 272, 237, 323).open()
  const [a, b] = q.contours[0].edges
  for (const s of [q, q.reverse(), Shape.from([...split(a, 0.44), b], false)]) {
    const hit = curveChecks(s).find((h) => h.rule === 'curve_flat_spot')
    assert.ok(hit.evidence.drop > 0.49)
    assert.ok(distance(hit.at, [119, 147]) < 6)
  }
  for (const r of [110, 180, 230]) assert.deepEqual(curveChecks(oval(0, 0, r, 180)), [])
})
test('every broken K shows the three separate failures at the exposed boundary', () => {
  for (const key of ['K', 'k']) {
    const report = visible(key, contours(old[key]), {}, false)
    const rules = report.findings.map((h) => h.rule)
    for (const rule of ['edge_spur', 'serif_shelf', 'bracket_return']) assert.ok(rules.includes(rule), rule)
  }
  for (const [k, cs] of Object.entries(old)) assert.ok(visible(k, contours(cs), {}, false).findings.length, k)
})
test('angled serif joins remain exact when reflected, resized or cut on the other slope', () => {
  for (const dx of [-510, -280, 0, 130, 401])
    for (const w of [24, 55, 88, 142]) {
      const b = band([50, 0], [50 + dx, 700], w)
      const options = { left: 65, right: 38, lip: 26, rise: 61, tension: 0.61 }
      const bottom = serif(b, { ...options, end: 'bottom', y: 0 }),
        top = serif(b, { ...options, end: 'top', y: 700 })
      const s = capped(bottom, top)
      const e = s.contours[0].edges
      assert.ok(Math.abs(b.span / Math.hypot(1, dx / 700) - w) < 1e-8)
      for (const j of [0, 5, 6, 11]) {
        const { degrees, gap } = joinError(e[(j + e.length - 1) % e.length], e[j])
        assert.ok(gap < 1e-7 && degrees < 1e-7)
      }
      assert.throws(
        () => serif(b, { ...options, end: 'top', y: 700, profile: (r, h) => path(0, 0).line(r, h).open() }),
        /tangent/,
      )
    }
})
test('sharp corners and angular slab serifs are not classified as broken brackets', () => {
  const g = glyph(350, rect(120, 0, 100, 700), rect(20, 0, 300, 45), rect(20, 655, 300, 45))
  assert.deepEqual(inspect('I', g, { ops }).findings, [])
  assert.equal(lint(g.layers[0], { smooth: true }).length, 4)
})
test('source lint detects errors before overlap removal', () => {
  for (const [shape, rule] of [
    [path(0, 0).line(40, 40).line(0, 40).line(40, 0).close(), 'self_intersection'],
    [path(0, 0).cubic(100, 200, -100, 200, 20, 0).close(), 'cubic_loop'],
    [path(0, 0).line(10, 0).line(10, 0).line(20, 10).close(), 'zero_segment'],
    [path(0, 0).cubic(0, 0, 10, 60, 20, 70).open(), 'collapsed_handle'],
    [path(0, 0).line(12, 0).line(0, 0).close(), 'reversed_tangent'],
  ])
    assert.ok(
      lint(shape).some((h) => h.rule === rule),
      rule,
    )
})
test('rollback for lost counter, bad contour and purity errors; only changed glyphs are rescanned', () => {
  const f = family('Audit', { n: range(1, 0, 2) })
  f.glyph('o', (p) =>
    glyph(
      400,
      p.n ? oval(200, 250, 180, 250).compound(oval(200, 250, 140, 210).reverse()) : oval(200, 250, 180, 250),
    ),
  )
  f.glyph('i', () => glyph(140, rect(30, 0, 80, 520)))
  const g = guard(f, { ops, expect: { o: { bodies: 1, counters: 1 } } })
  assert.equal(g.check().checked, 2)
  assert.equal(g.check().checked, 0)
  const bad = g.edit({ n: 0 })
  assert.equal(bad.committed, false)
  assert.equal(bad.checked, 1)
  assert.equal(bad.findings[0].rule, 'counter_count')
  assert.equal(f.values.n, 1)
  assert.equal(g.edit({ n: 2 }).committed, true)
})
test('sample alphabet passes strict structural contracts without screenshots', () => {
  const f = makeRoman().font
  const check = auditor({ ops, expect: romanContracts(f) })
  for (const values of [
    f.values,
    loadDesign('Display').font.values,
    { stem: 56, hair: 16 },
    { stem: 134, hair: 54, bracket: 76, reach: 88, tension: 0.92 },
  ]) {
    f.edit(values)
    const report = check(f)
    assert.deepEqual(
      report.findings.filter((h) => h.severity === 'error'),
      [],
    )
    assert.ok(report.checked > 0)
  }
})
test('both font instances share recipes while their controls and references remain separate', () => {
  const { font: a, bracket } = makeRoman(),
    b = loadDesign('Display').font
  const oldB = svg(b, 'HnK'),
    oldH = svg(a, 'H'),
    oldI = svg(a, 'I'),
    oldK = svg(a, 'K')
  const keys = a.users('reach')
  assert.ok(keys.includes('H') && keys.includes('K') && !keys.includes('I'))
  a.set({ reach: 50 })
  assert.equal(svg(a, 'I'), oldI)
  assert.notEqual(svg(a, 'H'), oldH)
  assert.notEqual(svg(a, 'K'), oldK)
  assert.equal(svg(b, 'HnK'), oldB)
  const hand = svg(a, 'H')
  bracket.replace((p, { run }) =>
    path(0, 0)
      .cubic(run * 0.44, 0, run, p.bracket * 0.25, run, p.bracket)
      .open(),
  )
  assert.notEqual(svg(a, 'H'), hand)
  assert.equal(svg(b, 'HnK'), oldB)
})
