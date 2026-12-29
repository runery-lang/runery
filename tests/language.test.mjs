import test from 'node:test'
import assert from 'node:assert/strict'
import {
  family,
  range,
  glyph,
  withBearings,
  rect,
  oval,
  interpolate,
  strokeWidth,
  zones,
  changes,
  contracts,
  outline,
  stroke,
  point,
  line,
  bow,
  cubic,
  horizontal,
  vertical,
  route,
  D,
  H,
  V,
  section,
} from 'runery-lang'
import { project, review } from 'runery-lang/compose'

test('pinned components inherit bindings through arbitrary depth, retain explicit inner overrides and isolate siblings', () => {
  const f = family('Page', { stem: range(94, 56, 134), top: 700 })
  const half = f.part('half', (p) => p.stem / 2)
  const left = f.part('left', () => -half())
  const post = f.part('post', { x: 0 }, (p, { x }) => rect(x + left(), 0, p.stem, p.top))
  const pinned = post.with({ stem: 80 })
  const local = post.with({ stem: 80 }, { scope: 'self' })
  const nested = f.part('nested', () => pinned().bounds.right)
  const pin = nested.with({ stem: 92 })
  f.glyph('I', () => glyph(200, pinned()))
    .glyph('H', () => glyph(500, post(), post({ x: 320 })))
    .glyph('L', () => glyph(120, local()))
  assert.equal(post.with({ stem: 80 }).with({ top: 700 })(), post.with({ top: 700, stem: 80 })())
  assert.equal(pin(), 40)
  const before = f.build()
  assert.deepEqual(f.users('stem'), ['H', 'L'])
  assert.deepEqual(f.users('half'), ['I', 'H', 'L'])
  assert.equal(before.glyphs.I.bounds.left, -40)
  assert.equal(before.glyphs.L.bounds.left, -47)
  assert.equal(before.glyphs.L.bounds.right, 33)
  const after = f.edit({ stem: 120 })
  assert.equal(after.stats.glyphs, 2)
  assert.equal(after.glyphs.I, before.glyphs.I)
  assert.equal(after.glyphs.I.bounds.right, 40)
  assert.equal(after.glyphs.H.bounds.left, -60)
  assert.equal(after.glyphs.L.bounds.right, 20)
  assert.equal(pin(), 40)
  assert.throws(() => pinned.with({ stem: 222 }), /stem/)
  assert.throws(() => post.with({ stem: 80 }, { scope: 'typo' }), /scope/)
  half.replace((p) => p.stem / 4)
  assert.equal(f.get('I').bounds.left, -20)
  assert.equal(f.get('L').bounds.left, -30)
  assert.equal(f.get('H').bounds.left, -30)
})
test('binding boundaries include explicit local context in memo keys and stop at registered glyphs', () => {
  const f = family('Boundary', { w: 10 })
  const a = f.part('a', (p) => p.w)
  const self = f.part('self', (p) => a() + p.w).with({ w: 2 }, { scope: 'self' })
  const b = f.part('b', () => self())
  assert.equal(b.with({ w: 6 })(), 8)
  assert.equal(b.with({ w: 3 })(), 5)
  assert.equal(b(), 12)
  f.letter('base', () => rect(0, 0, a(), 5), 0)
  const copy = f.part('copy', () => f.get('base').advance + a())
  f.letter('copy', () => glyph(copy.with({ w: 3 })()))
  assert.equal(f.get('copy').advance, 13)
  assert.equal(f.set({ w: 20 }).get('copy').advance, 23)
  assert.deepEqual(f.explain('copy').dependsOn, ['base'])
})
test('group registration is complete and ordered, declarative sources lead back to actual declarations', () => {
  const f = family('Portico', { w: 80 })
  const stem = f.part('post', (p) => rect(-20, 0, p.w, 600))
  assert.throws(() => f.group('stems', 'HI', (letter) => letter('H', () => stem())), /missing I/)
  assert.throws(() => f.group('stems', 'H', (letter) => letter('I', () => stem())), /Unexpected glyph/)
  assert.throws(() => f.group('stems', 'HH', () => {}), /unique/)
  assert.deepEqual(f.keys, [])
  f.group('stems', 'HI', (letter) => {
    letter('I', () => stem.with({ w: 90 })(), [20, 30])
    letter(
      'H',
      () => [stem(), stem().translate(380, 0), rect(0, 310, 400, 30)],
      (p) => p.w / 2,
    )
  })
  assert.deepEqual(f.keys, ['H', 'I'])
  assert.equal(f.get('I').advance, 140)
  assert.equal(f.get('I').bounds.left, 20)
  assert.equal(f.get('H').advance, 540)
  assert.throws(() => f.group('other', 'I', () => {}), /already registered by stems/)
  assert.throws(() => f.group('stems', 'A', () => {}), /Duplicate group/)
  const { nodes } = f.trace('I')
  assert.equal(nodes[0].owner, 'stems')
  assert.equal(nodes[0].source.file, import.meta.url)
  assert.ok(nodes[0].source.line > nodes[1].source.line)
  assert.equal(nodes[nodes[0].reads[0]].bindings.w, 90)
  assert.equal(nodes[1].name, 'post')
  assert.equal(nodes[1].source.file, import.meta.url)
  assert.deepEqual(f.users('w'), ['H'])
})
test('redraw accepts the same ink and spacing as letter and updates derived drawings', () => {
  const f = family('Revisions', { weight: 60, margin: 40 })
  const stem = f.part('post', (p) => rect(-10, 0, p.weight, 700))
  f.group('stems', 'I', (letter) => letter('I', () => stem(), 60))
  f.letter('copy', () => f.get('I'))
  assert.equal(f.get('copy').advance, 180)
  assert.deepEqual(f.users('post'), ['I', 'copy'])
  f.redraw(
    'I',
    () => [rect(-10, 0, 64, 700), rect(-30, 0, 110, 20)],
    (p) => [p.margin, 20],
  )
  assert.equal(f.owner('I'), 'stems')
  assert.equal(f.get('copy').advance, 170)
  assert.equal(f.get('copy').bounds.left, 40)
  assert.deepEqual(f.users('post'), [])
  assert.deepEqual(f.users('margin'), ['I', 'copy'])
  assert.equal(f.set({ margin: 30 }).get('copy').advance, 160)
  assert.equal(f.redraw('I', () => stem()).get('copy').advance, 108)
  assert.deepEqual(f.users('margin'), [])
  assert.equal(f.redraw('I', () => glyph(212, stem())).get('copy').advance, 212)
  assert.throws(() => f.redraw('J', () => stem()), /Unknown glyph/)
  assert.throws(() => f.redraw('I', () => glyph(212), 30).get('copy'), /metrics/)
})
test('group adapter and single-family bearings use the same placement math', () => {
  const shapes = [rect(-12, 0, 60, 700), rect(0, 350, 250, 30)]
  const g = withBearings(shapes, [28, 40])
  const single = family('Test', {}).letter('L', () => shapes, [28, 40])
  const rig = project({ name: 'L', keys: 'L', groups: { stem: 'L' } })
  const out = rig.render({ stem: ({ letter }) => letter('L', shapes, 28, 40) })
  assert.deepEqual(g, single.get('L'))
  assert.deepEqual(g, out.font.get('L'))
  assert.throws(() => withBearings([], 20), /blank/)
  assert.throws(() => withBearings(shapes, [20, NaN]), /bearing/)
  single.letter(' ', () => glyph(200), 20)
  assert.throws(() => single.get(' '), /metrics/)
})
test('diff measures real output separately from invalidation, including anchor and pair changes, and rolls back on errors', () => {
  const f = family('Diff', { w: 70 })
  f.letter('I', (p) => glyph(200, rect(0, 0, p.w, 700)))
    .letter('same', (p) => glyph(p.w - p.w + 200))
    .letter('dot', (p) => glyph(0).anchor('mark', p.w, 120))
  f.spacing((a, b, left, right) => (left === 'I' && right === 'I' ? { required: a.bounds.right } : undefined))
  const delta = changes(f, { w: 88 })
  assert.equal(delta.rebuilt, 3)
  assert.deepEqual(
    delta.glyphs.map((g) => [g.key, g.ink, g.anchors]),
    [
      ['I', true, false],
      ['dot', false, true],
    ],
  )
  assert.deepEqual(delta.pairs, [{ left: 'I', right: 'I', before: 70, after: 88 }])
  assert.equal(f.values.w, 70)
  assert.throws(() => changes(f, { w: -10 }), /Rectangle/)
  assert.equal(f.get('I').bounds.right, 70)
  assert.deepEqual(changes(f, {}).glyphs, [])
})
test('long-form and compact instructions have identical curves and errors identify a region and edge', () => {
  const a = outline(
    point(0, 0),
    line(0, 500),
    bow(200, 700, 35),
    cubic(310, 700, 400, 610, 400, 500),
    horizontal(500, 450),
    vertical(600, 400),
    line(600, 0),
  )
  assert.equal(
    a.d,
    D([0, 0], [0, 500], [200, 700, 35], [310, 700, 400, 610, 400, 500], H(500, 450), V(600, 400), [600, 0]).d,
  )
  assert.equal(stroke([0, 0], bow(300, 0, 30)).bounds.bottom, -30)
  assert.throws(
    () =>
      route([0, 0], {
        bowl: [
          [0, 500],
          [30, 100, 'half', 1],
        ],
      }),
    /Region bowl → Edge 2 from \[0, 500\]/,
  )
  assert.throws(() => D([0, 0], [0, 1, '100']), /bow depth/)
  assert.throws(() => cubic(1, 2, 3, 4, 5, NaN), /finite/)
  assert.ok(Object.isFrozen(point(1, 2)))
})
test('interpolation, zones and elliptical weights are explicit, inspectable decisions', () => {
  const stops = { 100: 32, 400: 90, 900: 216 }
  assert.equal(interpolate(400, stops), 90)
  assert.equal(interpolate(250, stops), 61)
  assert.equal(interpolate(650, stops), 153)
  assert.equal(interpolate(900, stops), 216)
  assert.throws(() => interpolate(1000, stops), /outside/)
  assert.throws(() => interpolate(100, { 100: 32, '1e2': 44 }), /Repeated/)
  assert.throws(() => interpolate(100, { 100: 32, 900: NaN }), /finite/)
  const z = zones(0, 700, [12, 16])
  assert.equal(z.roundBottom, -12)
  assert.equal(z.roundTop, 716)
  const shape = oval(0, z.center, 250, z.radius)
  assert.equal(shape.bounds.top, 716)
  assert.equal(section(shape, [0, z.center]).ink.length, 1)
  const pen = { vertical: 88, horizontal: 37, diagonal: -3 }
  assert.equal(strokeWidth([0, 0], [0, 700], pen), 88)
  assert.equal(strokeWidth([0, 0], [100, 0], pen), 37)
  assert.ok(Math.abs(strokeWidth([0, 0], [200, 200], pen) - Math.hypot(88, 37) / Math.SQRT2 + 3) < 1e-9)
  assert.throws(() => strokeWidth([0, 0], [0, 0], pen), /distinct/)
  const f = family('Brief', {}).letter('O', () => shape, 20)
  assert.ok(review(f, contracts({ defaults: { top: 716, bottom: -12, bodies: 1 } })(f.keys)).ok)
})

test('misspelled intent and invalid values cannot silently pass a strict review', () => {
  const f = family('Integrity').letter('I', () => rect(0, 0, 60, 700))
  const reject = (policy, match) => assert.throws(() => review(f, { strict: true, ...policy }), match)
  reject({ expect: { I: { counter: 1 } } }, /counter/)
  reject({ expect: null }, /glyph-to-expectations/)
  reject({ required: [null] }, /nonempty/)
  reject({ connections: 'all' }, /connections/)
  for (const expect of [{ X: { counters: 0 } }, () => ({ X: { counters: 0 } })]) {
    const r = review(f, { expect, strict: true })
    assert.equal(r.ok, false)
    assert.equal(r.findings[0].key, 'X')
    assert.equal(r.findings[0].rule, 'missing_glyph')
  }
  reject({ expect: { I: { minInk: NaN } } }, /minInk/)
  reject({ expect: { I: { maxInk: -55 } } }, /maxInk/)
  reject(
    { expect: { I: { probes: [{ name: 'thin', at: [22, 20], direction: [1, 0], mode: 'oops' }] } } },
    /mode/,
  )
  reject({ rules: [({ check }) => check('I', 'bad', 1, 10, { severity: 'errror' })] }, /severity/)
  reject({ rules: [({ check }) => check('I', 'bad', 1, [0, 1, 2])] }, /target/)
  reject({ rules: [() => false] }, /false/)
  reject({ strict: 'yes' }, /boolean/)
  reject({ seperated: true }, /seperated/)
  assert.throws(() => review(f, contracts()), /Apply contracts/)
  assert.throws(() => contracts({ defaults: { rows: [{ y: 350, inks: [111] }] } }), /inks/)
  assert.throws(() => contracts({ default: { minInk: 90000 } }), /default/)
  assert.throws(() => contracts({ defaults: { rows: [{ y: 20 }] } }), /row/)
  f.spacing(() => ({ required: NaN })).kern('I', 'I', -20)
  assert.throws(() => f.pair('I', 'I'), /finite required/)
  assert.throws(() => f.pairs, /finite required/)
})

test('a control and a part can share a name without attributing pinned drawings to global edits', () => {
  const font = family('Serif', { stem: 80 })
  const stem = font.part('stem', (p) => rect(0, 0, p.stem, 700))
  font.letter('I', () => stem.with({ stem: 64 })())
  font.letter('H', () => stem())
  assert.deepEqual(font.users('stem'), ['H'])
  assert.deepEqual(font.users('stem', 'part'), ['I', 'H'])
  assert.deepEqual(font.users('stem', 'control'), ['H'])
  assert.throws(() => font.users('stem', 'parts'), /control or part/)
})
test('source tracing respects custom host stack formatters', () => {
  const original = Error.prepareStackTrace
  try {
    Error.prepareStackTrace = (_, frames) => frames
    const f = family('Stack').letter('I', () => rect(0, 0, 80, 700))
    assert.equal(f.trace('I').nodes[0].name, 'I')
  } finally {
    Error.prepareStackTrace = original
  }
})
test('standalone factory validates scalar defaults before use', async () => {
  const { part } = await import('runery-lang')
  assert.throws(() => part({ w: NaN }, (p) => p.w), /finite/)
  assert.throws(() => part({ w: [] }, (p) => p.w), /number/)
  const base = part({ w: 25 }, (p) => p.w)
  assert.throws(() => base.with(null), /plain object/)
})

test('local part calls reject invalid arguments and binding options rather than dropping them', () => {
  const font = family('Accent', { width: 75 })
  const arm = font.part('arm', (p) => p.width)
  assert.throws(() => arm.with({ width: 80 }, { scop: 'self' }), /scop/)
  assert.throws(() => arm({}, {}), /one argument/)
  assert.throws(() => arm(null), /one argument/)
  assert.equal(arm.with({ width: 81 })(), 81)
})
