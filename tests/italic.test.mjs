import test from 'node:test'
import assert from 'node:assert/strict'
import { family, glyph, rect, oval, reviewer } from '../dist/index.js'
import { createSpacer, fitSpacing, project, rhythmRule, diskClearance } from '../compose/index.mjs'
import { ops } from '../scripts/runtime.mjs'

const keys = 'HIJKLMOijklmno'
const style = { xHeight: 480, capHeight: 700, minimum: 20 }
const raw = (s, bearing = 24) => {
  const f = family('Lean', {})
  for (const k of keys) {
    const h = k === k.toUpperCase() ? 700 : 480
    const shape = (k.toLowerCase() === 'o' ? oval(196, h / 2, 196, h / 2) : rect(0, 0, 176, h)).transform([
      1,
      0,
      s,
      1,
      0,
      0,
    ])
    const { left, right } = shape.bounds
    const g = glyph(Math.round(right - left + 2 * bearing), shape.translate(bearing - left, 0)).anchor(
      'tip',
      17,
      h,
    )
    f.glyph(k, () => g)
  }
  return f
}
const close = (a, b, epsilon = 1.2) => assert.ok(Math.abs(a - b) <= epsilon, a + ' / ' + b)
const alerts = (f, options = {}) =>
  reviewer({ ops, rules: [rhythmRule({ ...style, ...options })] })(f).findings.filter((h) =>
    h.rule.startsWith('spacing_loose_'),
  )

test('only the measuring axis changes, for both directions of shear', () => {
  const upright = fitSpacing(raw(0), style)
  for (const slant of [0.38, -0.38, 0.15, -0.15, 0.6]) {
    const f = raw(slant)
    const r = fitSpacing(f, { ...style, slant })
    const safety = diskClearance(style.minimum)
    for (const group of ['CC', 'Cl', 'lC', 'll']) close(r.report.targets[group], upright.report.targets[group])
    assert.deepEqual(alerts(r.font, { slant }), [])
    assert.equal(r.report.triples.failures, 0)
    for (const a of keys) {
      const old = f.get(a),
        now = r.font.get(a)
      const dx = r.report.sides[a].left
      assert.equal(now.layers[0].d, old.layers[0].translate(dx, 0).d)
      assert.deepEqual(now.get('tip'), [17 + dx, old.get('tip')[1]])
      assert.deepEqual(old.get('tip'), [17, old.bounds.top])
      for (const b of keys) {
        assert.ok(r.font.pair(a, b) >= safety(now, r.font.get(b)).required)
        const e = r.explain(a, b)
        close(e.before + e.total, e.after, 1e-6)
      }
    }
  }
})

test('reused profiles invalidate when the slant or bearing convention changes', () => {
  const f = raw(0.38),
    run = createSpacer()
  const first = run(f, style)
  const next = run(f, { ...style, slant: 0.38 })
  assert.equal(next.report.profilesReused, 0)
  assert.equal(run(f, { ...style, slant: 0.38 }).report.profilesReused, keys.length)
  assert.ok(first.report.targets.Cl > next.report.targets.Cl + 160)
  assert.equal(run(f, { ...style, slant: 0.38, bearingFrame: 'writing' }).explain('H', 'n').frameChange, 0)
  assert.equal(run(f, { ...style, slant: 0.38, mode: 'guard' }).font.get('H'), f.get('H'))
  assert.equal(run(f, { ...style, slant: 0.38, mode: 'refine' }).font.get('H'), f.get('H'))
  assert.throws(() => run(f, { slant: NaN }), /slant/)
  assert.throws(() => run(f, { bearingFrame: 'inkbox' }), /bearingFrame/)
})

test('manual exceptions still pin the distance from the actual input origin', () => {
  const f = raw(0.38)
  const r = fitSpacing(f, { ...style, slant: 0.38, exceptions: [['H', 'n', -100]] })
  assert.equal(r.explain('H', 'n').total, -100)
  assert.throws(() => fitSpacing(f, { ...style, slant: 0.38, exceptions: [['H', 'n', -330]] }), /Locked pair/)
})

test('rhythm check detects an inflated reference and a mixed-case jump independently of fitting', () => {
  const f = raw(0.38)
  const inflated = fitSpacing(f, style)
  assert.ok(alerts(inflated.font, { slant: 0.38 }).some((h) => h.rule === 'spacing_loose_Cl'))
  const loose = raw(0, 100)
  assert.ok(alerts(loose).some((h) => h.rule === 'spacing_loose_ll'))
  const mixed = raw(0)
  for (const a of 'HIJKLMO') for (const b of 'ijklmno') mixed.kern(a, b, 90)
  assert.deepEqual(
    alerts(mixed).map((h) => h.rule),
    ['spacing_loose_Cl'],
  )
  assert.deepEqual(alerts(mixed, { rhythm: { max: { Cl: 160 } } }), [])
})

test('registration checks the final family and allows deliberately wide design limits', () => {
  const run = (spacing) =>
    project({ name: 'Wide', keys, groups: { sample: keys }, spacing }).render({
      sample: ({ G }) => {
        for (const k of keys) G(k, raw(0, 100).get(k))
      },
    })
  assert.ok(
    run(style)
      .review()
      .findings.some((h) => h.rule === 'spacing_loose_ll'),
  )
  const wide = run({ ...style, rhythm: { max: { Cl: 380, CC: 380, lC: 380, ll: 380 } } })
  assert.equal(
    wide.review().findings.some((h) => h.rule.startsWith('spacing_loose_')),
    false,
  )
})
