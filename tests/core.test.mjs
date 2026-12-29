import test from 'node:test'
import assert from 'node:assert/strict'
import {
  path,
  rect,
  oval,
  at,
  split,
  tangent,
  distance,
  curvature,
  range,
  family,
  glyph,
  layout,
  svg,
  snapshot,
} from '../dist/index.js'

function letters() {
  const f = family('Bench', { reach: range(35, 10, 80), w: 70, h: 700, k: 0.5, alt: 1 })
  const wide = f.part('wide', (p) => p.reach * 2)
  const foot = f.part('foot', (p, { extra = 0 }) => rect(0, 0, p.w + wide() + extra, p.k * 32))
  const fixed = f.part('fixed', (p) => rect(0, 0, p.w + p.reach * 2, p.k * 32))
  const pinned = fixed.with({ reach: 10 })
  f.glyph('I', (p) => glyph(200, foot(), foot().translate(0, p.h - 16)).anchor('top', 100, p.h))
  f.glyph('Í', () =>
    glyph(
      200,
      ...f.get('I').layers,
      rect(0, 0, 20, 45).anchor('base', 0, 0).place('base', f.get('I').get('top')),
    ),
  )
  f.glyph('L', (p) => glyph(340, foot({ extra: 150 }), foot()))
  f.glyph('F', (p) => glyph(340, pinned()))
  f.glyph('E', (p) => glyph(340, p.alt ? foot() : rect(0, 0, 111, p.h)))
  f.glyph(' ', (p) => glyph(220))
  return { f, foot }
}
test('a shared number, nested glyph, pinned feature and branch all propagate correctly', () => {
  const { f } = letters()
  const a = f.build()
  assert.equal(a.stats.glyphs, 6)
  assert.equal(a.glyphs.I.layers[0], a.glyphs.L.layers[1])
  assert.deepEqual(f.users('reach'), ['I', 'Í', 'L', 'E'])
  assert.deepEqual(f.users('k'), ['I', 'Í', 'L', 'F', 'E'])
  assert.deepEqual(f.explain('Í').dependsOn, ['I'])
  const b = f.edit({ reach: 50, alt: 0 })
  assert.equal(b.stats.glyphs, 4)
  assert.equal(a.glyphs.F, b.glyphs.F)
  assert.equal(b.glyphs.I.bounds.right, 170)
  assert.equal(a.glyphs.I.bounds.right, 140)
  assert.deepEqual(f.users('reach'), ['I', 'Í', 'L'])
  assert.equal(f.edit({ reach: 51 }).stats.glyphs, 3)
  assert.equal(f.edit({ reach: 51 }).stats.glyphs, 0)
})
test('revision of one definition reaches every linked instance, no foreign families', () => {
  const { f, foot } = letters(),
    other = letters().f
  const old = f.build()
  foot.replace((p, { extra = 0 }) => rect(0, 0, p.w + extra, 17))
  const b = f.build()
  assert.equal(b.glyphs.I.bounds.right, 70)
  assert.equal(other.get('I').bounds.right, 140)
  assert.equal(b.stats.glyphs, 4)
  assert.equal(b.glyphs.F, old.glyphs.F)
  assert.deepEqual(f.users('reach'), [])
  f.redraw('I', () => glyph(50, rect(0, 0, 42, 22)).anchor('top', 30, 22))
  assert.equal(f.get('Í').layers[0].bounds.right, 42)
})
test('errors report names, preserve the last usable parameter set, reject open ink', () => {
  const { f } = letters()
  const a = f.build()
  assert.throws(() => f.set({ reach: 22, typo: 7 }), /typo/)
  assert.equal(f.values.reach, 35)
  assert.throws(() => f.edit({ reach: 90 }), /reach/)
  assert.throws(() => f.edit({ w: -500 }), /I → foot → Rectangle/)
  assert.deepEqual(f.values, a.preset.values)
  assert.equal(f.get('I').bounds.right, 140)
  f.glyph('z', (p) => glyph(300, rect(0, 0, p.missing, 20)))
  assert.throws(() => f.get('z'), /z → Unknown parameter "missing"/)
  assert.throws(() => glyph(120, path(0, 0).line(1, 2).open()), /Open contour/)
  assert.throws(() => path(NaN, 15), /finite/)
  assert.throws(() => rect(0, 0, 1, 1).get('bogus'), /anchor/)
})
test('cycles fail with a chain of callers, failed recipes can be fixed', () => {
  const f = family('Loops', {})
  f.glyph('a', () => f.get('b'))
  f.glyph('b', () => f.get('a'))
  assert.throws(() => f.get('a'), /cycle: a → b → a/)
  f.redraw('b', () => glyph(99))
  assert.equal(f.get('a').advance, 99)
  f.glyph('c', () => {
    f.set({})
    return glyph(2)
  })
  assert.throws(() => f.get('c'), /pure/)
})
test('scalar argument key ordering and bounded specialization memory', () => {
  const f = family('Memo', { n: 10 })
  const dot = f.part('dot', (_, a) => oval(0, 0, a.r, a.y))
  assert.equal(dot({ r: 2, y: 4 }), dot({ y: 4, r: 2 }))
  f.glyph('.', (p) => glyph(100, dot({ r: p.n, y: 6 })))
  for (let n = 2; n < 150; n++) assert.equal(f.edit({ n }).stats.instances, 1)
  assert.throws(() => dot({ r: {} }), /scalar|number/)
})
test('subdivision, extrema, derivative, reversal, bend and immutability', () => {
  const shape = path(0, 0).cubic(0, 100, 100, 100, 100, 0).open()
  const e = shape.contours[0].edges[0]
  assert.equal(shape.bounds.top, 75)
  const [l, r] = split(e, 0.3)
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    assert.ok(distance(at(e, t), t <= 0.3 ? at(l, t / 0.3) : at(r, (t - 0.3) / 0.7)) < 1e-8)
  }
  assert.deepEqual(tangent(e, 0), [0, 1])
  assert.ok(curvature(e, 0.5) < 0)
  assert.equal(shape.d, shape.reverse().reverse().d)
  assert.ok(Math.abs(path(0, 0).bend(100, 0, 90, -90, 100).open().bounds.top - 75) < 1e-8)
  assert.throws(() => {
    e[1][1] = 20
  }, TypeError)
})
test('open edge scales along chord, independent of depth, and anchors transform', () => {
  const edge = path(0, 0).quad(10, 8, 20, 0).open().anchor('mid', 10, 4)
  const along = edge.fit([10, 20], [10, 120])
  assert.deepEqual(along.get('mid'), [6, 70])
  assert.equal(along.bounds.left, 6)
  assert.equal(path(0, 20).line(10, 20).append(along).close().bounds.top, 120)
  assert.throws(() => path(0, 0).append(along), /Gap/)
  assert.deepEqual(along.place('mid', [77, 0]).get('mid'), [77, 0])
})
test('presets, pairs, escaping and snapshot round trips', () => {
  const { f } = letters()
  f.kern('I', 'L', -10)
  assert.equal(layout(f, 'IL').advance, 530)
  assert.match(svg(f, 'IL', { title: 'a&<' }), /a&amp;&lt;/)
  assert.throws(() => svg(f, 'IL', { fill: 'url(#bad)' }), /color/)
  const saved = JSON.parse(JSON.stringify(f.preset()))
  const original = JSON.stringify(snapshot(f))
  f.set({ reach: 10 })
  f.load(saved)
  assert.equal(original, JSON.stringify(snapshot(f)))
  assert.throws(() => f.load({ ...saved, family: 'other' }), /complete/)
})
