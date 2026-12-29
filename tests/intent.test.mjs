import test from 'node:test'
import assert from 'node:assert/strict'
import {
  family,
  range,
  path,
  rect,
  oval,
  glyph,
  asset,
  readAsset,
  section,
  measure,
  area,
  joinError,
  band,
  serif,
  capped,
  smoothBracket,
  curvature,
  at,
  distance,
  lint,
  guard,
  reviewer,
  collisions,
  clearance,
  pairConnection,
  variations,
  screen,
  suggest,
  handleBound,
  fair,
  fairing,
  inspect,
  svg,
  Shape,
} from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { loadDesign, designs } from './fixtures/geometry.mjs'
import { joinOptions as loopJoin } from './fixtures/geometry.mjs'
import { makeRoman } from '../examples/roman.js'
import { romanMeasurements } from '../examples/contracts.js'
import repair from './fairing-input.json' with { type: 'json' }
import early from './early-boundaries.json' with { type: 'json' }
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)

test('the console startup module checks clean, including its four pairs', async () => {
  const {
    default: { font, policy },
  } = await import('../examples/first.mjs')
  assert.equal(reviewer({ ...policy, ops, strict: true })(font).ok, true)
  assert.deepEqual(font.users('reach'), ['H'])
})
test('named default arguments validate types and share the result for omitted values', () => {
  const f = family('Type', { w: 12 })
  const block = f.part('block', { factor: 1 }, (p, { factor }) => rect(0, 0, p.w * factor, 5))
  assert.equal(block(), block({ factor: 1 }))
  assert.equal(block.with({ w: 10 })({ factor: 2 }).bounds.right, 20)
  assert.throws(() => block({ size: 2 }), /no argument/)
  assert.throws(() => block({ factor: '2' }), /number/)
  assert.throws(() => f.set(null), /parameter object/)
  const b = family('B', {})
  b.glyph('x', () => glyph(700, block()))
  assert.throws(() => b.get('x'), /live family/)
  const independent = block()
  b.redraw('x', () => glyph(700, independent))
  assert.equal(b.get('x').bounds.right, 12)
})
test('shared source assets survive JSON round trips with anchors, holes and open edges', () => {
  const edge = path(0, 0).quad(10, 4, 20, 0).open().anchor('center', 10, 2)
  const shape = oval(0, 0, 120)
    .compound(oval(0, 0, 90).reverse())
    .anchor('top', 0, 120)
  for (const s of [edge, shape]) {
    const back = readAsset(JSON.parse(JSON.stringify(asset('Part', s))))
    assert.equal(back.d, s.d)
    assert.deepEqual(back.anchors, s.anchors)
    assert.deepEqual(back.contours, s.contours)
  }
  assert.equal(readAsset(asset('rim', edge)).fit([2, 3], [102, 3]).bounds.top, 5)
  assert.throws(() => readAsset({}), /counterform-part/)
  assert.throws(() => readAsset({ ...asset('part', edge), anchors: { bad: [NaN, 2] } }), /finite/)
})
test('a two-cubic bracket has zero curvature at straight ends and equal signed curvature in the middle', () => {
  for (const slope of [-0.8, 0, 0.41]) {
    const stroke = band([80, 0], [80 + slope * 700, 700], 85)
    const cap = (y, end) =>
      serif(stroke, { y, end, lip: 22, rise: 44, left: 65, right: 57, profile: smoothBracket })
    const s = capped(cap(0, 'bottom'), cap(700, 'top'))
    const es = s.contours[0].edges
    for (const [i, a] of es.entries()) {
      const b = es[(i + 1) % es.length]
      if (a.length === 2 && b.length === 2) continue
      near(joinError(a, b).degrees, [1, 4, 9, 12].includes(i) ? 90 : 0)
      near(curvature(a, 1), curvature(b, 0), 1e-8)
    }
  }
})
test('sections measure angled, mirrored and multi-contour strokes with their negative space', () => {
  const g = rect(-20, -60, 40, 120).compound(rect(-13, -55, 26, 110).reverse())
  assert.deepEqual(section(g, [0, 0]).ink, [
    [-20, -13],
    [13, 20],
  ])
  assert.deepEqual(section(g.reverse(), [0, 0], [-1, 0]).ink, [
    [-20, -13],
    [13, 20],
  ])
  for (const a of [15, 30, 45, 121, 270]) {
    const u = (a * Math.PI) / 180,
      s = g.rotate(a)
    const at = [16 * Math.cos(u), 16 * Math.sin(u)],
      direction = [Math.cos(u), Math.sin(u)]
    near(measure(s, { name: 'Vertical', at, direction }).width, 7)
    near(measure(s, { name: 'Counter', at: [0, 0], direction, mode: 'gap' }).width, 26)
  }
  const o = oval(0, 0, 104, 157)
  near(measure(o, { name: 'Bowl', at: [0, 0], direction: [0, 3] }).width, 314)
  assert.deepEqual(section(o, [0, 157]).ink, [])
  assert.throws(() => section(g, [0, 0], [0, 0]), /direction/)
})
test('visible width and axis contracts fail even with the right island and counter counts', () => {
  const f = family('Probe', { x: 20, w: 100 })
  f.glyph('I', (p) => glyph(300, rect(p.x, 0, p.w, 700)))
  const g = guard(f, {
    ops,
    expect: {
      I: {
        bodies: 1,
        counters: 0,
        probes: [{ name: 'I stem', at: [70, 340], direction: [1, 0], min: 99, max: 101, centerTolerance: 0.5 }],
      },
    },
  })
  for (const [patch, rule] of [
    [{ x: 28 }, 'section_center'],
    [{ w: 98 }, 'section_width'],
    [{ x: 110 }, 'missing_section'],
  ]) {
    const r = g.edit(patch)
    assert.equal(r.committed, false)
    assert.equal(r.findings[0].rule, rule)
    assert.equal(f.values.x, 20)
  }
})
test('intent follows parameter edits. Re-scans remain local when the targets are unchanged', () => {
  const f = makeRoman().font
  const review = reviewer({ ops, expect: () => romanMeasurements(f) })
  assert.equal(review(f).checked, 78)
  f.set({ accent: 32 })
  assert.equal(review(f).checked, 7)
  f.set({ crossbar: 332 })
  const r = review(f)
  assert.equal(r.checked, f.users('crossbar').length)
  assert.ok(r.ok)
  assert.ok(!f.users('crossbar').includes('L'))
})
test('source intersections detect partial retracing, nonadjacent vertex contacts and escaping holes', () => {
  const retrace = path(0, 0).line(120, 0).line(40, 0).line(30, 40).close()
  const touch = path(0, 0).line(20, 20).line(0, 40).line(45, 40).line(20, 20).line(45, 0).close()
  const cut = oval(0, 0, 60).compound(oval(50, 0, 28).reverse())
  for (const [s, code] of [
    [retrace, 'retraced_edge'],
    [touch, 'self_intersection'],
    [cut, 'counter_collision'],
  ])
    assert.ok(
      lint(s).some((h) => h.rule === code),
      code,
    )
  const nested = oval(0, 0, 60).compound(oval(0, 0, 59.8).reverse())
  assert.equal(lint(nested).length, 0)
})
test('spacing floor repairs collisions without changing pairs that already fit', () => {
  const f = family('Spacing', { advance: 95.3 })
  f.glyph('a', (p) => glyph(p.advance, rect(0, 0, 105, 256))).glyph('b', () => glyph(300, rect(0, 1, 11, 265)))
  f.kern('b', 'a', -18)
  assert.ok(collisions(f, ops).findings.length > 0)
  f.spacing(clearance(15))
  assert.equal(f.pair('a', 'b'), 25)
  assert.equal(f.pair('b', 'a'), -18)
  assert.deepEqual(collisions(f, ops).findings, [])
  f.set({ advance: 129 })
  assert.equal(f.pair('a', 'b'), 0)
  f.spacing()
  assert.equal(f.pair('a', 'b'), 0)
})
test('all four geometry fixtures pass strict review and every designated pair', () => {
  for (const name of Object.keys(designs)) {
    const { font, policy, lines } = loadDesign(name)
    const r = reviewer({ ...policy, ops, strict: true })(font)
    assert.deepEqual(r.findings, [], name)
    assert.equal(r.summary.pairs + r.summary.connected, name === 'Connectors' ? 30 : font.keys.length ** 2)
    for (const text of lines) assert.match(svg(font, text), /<path/)
  }
})
test('cursive pair tests check measured ink as well as the nominal positions', () => {
  const { font: f } = loadDesign('Connectors')
  const options = loopJoin(f.values)
  for (const a of 'Limnul')
    for (const b of 'imnul') {
      const r = pairConnection(f, a, b, ops, options)
      assert.deepEqual(r.findings, [])
      for (const d of r.widths) near(d, 10, 0.0001)
    }
  const wrong = pairConnection(f, 'm', 'i', ops, { ...options, width: 11 })
  assert.ok(wrong.findings.some((h) => h.rule === 'section_width'))
  f.kern('m', 'i', 22)
  const gap = pairConnection(f, 'm', 'i', ops, options)
  assert.ok(gap.findings.some((h) => h.rule === 'join_position'))
  assert.ok(gap.findings.some((h) => h.rule === 'join_overlap'))
})
test('screen is reproducible, respects locks, handles errors, and never changes its starting face', () => {
  const f = family('Grid', { width: range(95, 80, 125), top: range(700, 650, 750) })
  f.glyph('I', (p) => glyph(250, rect(0, 0, p.width, p.top)))
  const options = { ops, strict: true, expect: { I: { minInk: 64000, maxInk: 71000 } } }
  const start = f.values
  const x = variations(f, { seed: 821, count: 30, only: ['top'] })
  assert.deepEqual(x, variations(f, { seed: 821, count: 30, only: ['top'] }))
  const r = screen(f, options, [{ width: 113 }, { bad: 32 }, { width: 97 }, { top: 735 }])
  assert.equal(r.accepted.length, 2)
  assert.match(r.trials[1].error, /Unknown parameter/)
  assert.deepEqual(r.accepted[1].values, { width: 95, top: 735 })
  const a = suggest(f, { width: 120, top: 696 }, options, { locked: ['top'] })
  assert.ok(a.preset.values.width < 120)
  assert.equal(a.preset.values.top, 696)
  assert.equal(suggest(f, { width: 120 }, options, { locked: ['width'] }).preset, undefined)
  assert.deepEqual(f.values, start)
})
test('strict policy can distinguish intentional stylistic variation from structural failures', () => {
  const f = family('Advisory', { x: 20 })
  f.glyph('a', () => glyph(100, path(0, 0).quad(0, 0, 80, 100).line(80, 0).close()))
  const rules = reviewer({ ops, strict: true })(f).findings.map((h) => h.rule)
  assert.ok(rules.includes('collapsed_handle'))
  const review = reviewer({ ops, strict: true, advisory: rules })
  assert.ok(review(f).ok)
  f.redraw('a', () => glyph(200, Shape.from(early.K[0], true)))
  assert.equal(review(f).ok, false)
})
test('single and paired handle bounds hold everywhere on a dense independent grid', () => {
  for (const a of [-12, -2, 0, 2, 6, 11])
    for (const b of [0, 4, 12, -7]) {
      const bound = handleBound(a, b)
      for (let i = 0; i <= 1000; i++) {
        const t = i / 1000
        assert.ok(Math.abs(3 * t * (1 - t) * ((1 - t) * a + t * b)) <= bound + 1e-10)
      }
    }
  near(handleBound(9, 0), 4)
  near(handleBound(12, 12), 9)
})
test('local repair preserves parameters, anchors, endpoints and tangent directions, refuses structural faults', () => {
  const { values: request, advance, anchors, contours } = repair
  const f = family('Fair', request),
    policy = { expect: { a: { bodies: 1, counters: 1 } } }
  const [first, ...rest] = contours.map((e) => Shape.from(e, true))
  const draw = () => glyph(advance, first.compound(...rest)).anchor('top', ...anchors.top)
  f.glyph('a', draw).glyph('á', () => glyph(advance, ...f.get('a').layers, rect(240, 600, 45, 28)))
  const old = f.build().glyphs
  assert.equal(inspect('a', old.a, { ops }).findings[0].rule, 'curve_sweep')
  const post = fairing(ops, { limit: 8, budget: 140 })
  f.finish(post)
  const final = reviewer({ ...policy, ops, strict: true })(f)
  assert.deepEqual(final.findings, [])
  assert.deepEqual(f.values, request)
  const changes = []
  for (const key of f.keys) {
    const g = f.get(key),
      report = post.describe(g)
    if (!report?.changes.length) continue
    changes.push(key)
    assert.deepEqual(g.anchors, old[key].anchors)
    assert.equal(g.advance, old[key].advance)
    assert.ok(report.bound <= 8)
    for (const c of report.changes) {
      const edge = (a) => a.layers[c.layer].contours[c.contour].edges[c.edge]
      const a = edge(old[key]),
        b = edge(g)
      assert.deepEqual(a[0], b[0])
      assert.deepEqual(a[3], b[3])
      for (let i = 0; i <= 100; i++)
        assert.ok(distance(at(a, i / 100), at(b, i / 100)) <= report.bound + 0.000001)
      const end = c.handle === 1 ? 0 : 3
      near(
        (a[c.handle][0] - a[end][0]) * (b[c.handle][1] - b[end][1]),
        (a[c.handle][1] - a[end][1]) * (b[c.handle][0] - b[end][0]),
      )
    }
  }
  assert.deepEqual(changes, ['a'])
  assert.equal(f.get('á').layers[0], f.get('a').layers[0])
  f.finish()
  assert.deepEqual(f.get('a').layers[0].d, old.a.layers[0].d)
  const bad = glyph(500, path(0, 0).line(50, 120).line(0, 120).line(50, 0).close())
  assert.equal(fair('bad', bad, ops).glyph, bad)
})
