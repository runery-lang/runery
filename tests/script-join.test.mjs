import test from 'node:test'
import assert from 'node:assert/strict'
import { rect, glyph, section } from '../dist/index.js'
import { ops } from '../scripts/runtime.mjs'
import { reviewJoin, reviewPlacedJoin, repairJoin, scriptWordReview } from '../compose/script-join.mjs'

const port = { center: [0, 0], angle: 0, width: 30, reach: 25, range: 30 }
const original = rect(-100, -15, 200, 30)
test('script review requires a declared joining pair and measures actual placement', () => {
  const a = glyph(100, rect(0, -15, 102, 30)).anchor('exit', 100, 0)
  const b = glyph(100, rect(-2, -15, 102, 30)).anchor('entry', 0, 0)
  const d = {
    joins: new Map([['n', true]]),
    policy: { connections: () => [{ left: ['n'], right: ['u'], geometry: { width: 30, direction: [1, 0] } }] },
  }
  const items = [
    { key: 'n', glyph: a, x: 30 },
    { key: 'u', glyph: b, x: 130 },
  ]
  assert.deepEqual(scriptWordReview(d, items), [])
  items[1].x += 10
  assert.deepEqual(scriptWordReview({}, items), [])
  const [hit] = scriptWordReview(d, items)
  assert.equal(hit.rule, 'join_contact')
  assert.deepEqual(hit.at, [130, 0])
  items[1].key = 'o'
  assert.deepEqual(scriptWordReview(d, items), [])
})
test('a lifted join can still intersect', () => {
  const left = rect(-100, -15, 103, 30),
    right = rect(-3, -7, 103, 30)
  assert.ok(ops.intersect(left, right))
  assert.ok(reviewPlacedJoin(left, right, port).findings.includes('join_weight'))
})
test('off-center join damage survives rotation and clears after a tangent-matched bridge', () => {
  for (const [kind, shape] of [
    ['join_gap', ops.subtract(original, rect(9, -20, 4, 40))],
    ['join_split', ops.subtract(original, rect(-12, -2, 10, 4))],
    ['join_blob', ops.union(original, rect(-12, 12, 7, 11))],
    ['join_pinch', ops.subtract(original, rect(9, 8, 6, 12))],
  ]) {
    const contract = { ...port, angle: 39, center: [350, 120] }
    const tilted = shape.rotate(39).translate(350, 120)
    assert.ok(reviewJoin(tilted, contract).findings.includes(kind), kind)
    const repaired = repairJoin(tilted, contract)
    assert.ok(repaired, kind)
    assert.deepEqual(reviewJoin(repaired, contract).findings, [])
    const back = repaired.translate(-350, -120).rotate(-39)
    for (let x = -30; x <= 30; x++) {
      const rows = section(back, [x, 0], [0, 1]).ink
      assert.equal(rows.length, 1)
      assert.ok(Math.abs(rows[0][0] + 15) < 0.002 && Math.abs(rows[0][1] - 15) < 0.002)
    }
  }
})

test('script review flags a flattened arc with a tiny turn at each end', async () => {
  const { Shape, portion, at } = await import('../dist/index.js')
  const { scriptOutlineReview } = await import('../compose/script-join.mjs')
  const arc = [
    [0, 0],
    [100, 0.2],
    [200, 0.2],
    [300, 0],
  ]
  const clipped = Shape.from(
    [
      portion(arc, 0, 0.3),
      [at(arc, 0.3), at(arc, 0.7)],
      portion(arc, 0.7, 1),
      [
        [300, 0],
        [300, -100],
      ],
      [
        [300, -100],
        [0, -100],
      ],
    ],
    true,
  )
  assert.ok(scriptOutlineReview(clipped).some((h) => h.rule === 'flattened_sweep'))
  assert.deepEqual(scriptOutlineReview(original), [])
})

test('word review picks up a defect away from the nominal port in connected outlines', async () => {
  const { letters } = await import('../compose/letters.mjs')
  const { wordReview } = await import('../compose/word-review.mjs')
  const d = letters(
    'join 110@0,44\na: adv=450; ports out; path M0 88 H453 V132 H0 Z\nb: adv=450; ports in; path M-3 88 H450 V132 H22 V117 H10 V132 H-3 Z',
  )
  assert.deepEqual(d.errors, [])
  assert.ok(wordReview(d, 'ab').rawObservations.some((h) => h.pair === 'ab' && h.rule === 'join_pinch'))
})

test('connector turn checks scale with ink and distinguish a step, reversal and spike', async () => {
  const { Shape } = await import('../dist/index.js')
  const { connectorFindings } = await import('../dist/section.js')
  for (const w of [12, 36, 72]) {
    function rules(f) {
      const points = Array.from({ length: 33 }, (_, i) => (i - 16) / 8)
      const ring = [-0.5, 0.5].flatMap((side, i) =>
        (i ? [...points].reverse() : points).map((x) => [x * w, (f(x) + side) * w]),
      )
      const shape = Shape.from(
        ring.map((p, i) => [p, ring[(i + 1) % ring.length]]),
        true,
      )
      return new Set(connectorFindings(shape, [0, 0], [1, 0], w).map((h) => h.rule))
    }
    assert.equal(rules((x) => 0.03 * x * x).size, 0)
    assert.ok(rules((x) => (x > 0 ? 0.075 * x * x : 0)).has('join_curvature_step'))
    assert.ok(rules((x) => 0.03 * x * Math.abs(x)).has('join_inflection'))
    assert.ok(rules((x) => 0.015 * Math.exp(-20 * x * x)).has('join_curvature_spike'))
    assert.ok(rules((x) => 0.02 * Math.exp(-20 * (x - 0.15) ** 2)).has('join_curvature_spike'))
  }
})

test('shared script handles are repaired together without changing advance or join width', async () => {
  const { letters } = await import('../compose/letters.mjs')
  const { smoothJoins } = await import('../compose/smooth-joins.mjs')
  const { wordReview } = await import('../compose/word-review.mjs')
  const source = `slant 17
join 120@45,24
a: adv=355; ports out; path M107 360 H186 V124 C186 66 201 42 232 42 C273 42 exit(top,355,69) exit(top,355) Lexit(bottom,355) Cexit(bottom,355,79.5) 259 -7 198 -7 C137 -7 107 33 107 116 Z
b: adv=355; ports in; path Mentry(top) Centry(top,102) 88 332 107 480 L186 500 V330 H107 V348 C89 230 entry(bottom,93) entry(bottom) Z`
  const d = letters(source)
  assert.ok(d.review().findings.some((h) => h.rule === 'join_curvature_step'))
  assert.ok(wordReview(d, 'ab').rawObservations.some((h) => h.rule === 'join_inflection'))
  const fit = smoothJoins(source)
  assert.equal(fit.changed, true)
  const fixed = letters(fit.source)
  assert.deepEqual(fixed.review().findings, [])
  assert.equal(fixed.font.get('a').advance, 355)
  assert.equal(fixed.policy.connections()[0].geometry.width, 24)
  assert.equal(smoothJoins(fit.source).changed, false)
})

test('a continuous sweep splits both edges into identical overlaps at different slants', async () => {
  const { letters } = await import('../compose/letters.mjs')
  const { smoothJoins } = await import('../compose/smooth-joins.mjs')
  const source = `let pitch=212
slant 35
join sweep top(-43,4,13,4,72,206,72,336) bottom(-43,-7,8,-7,50,129,72,267)
_in: path sweepIn V377 L124 394 V243 H72 sweepBack Z
_out: path sweepOut(pitch) C(pitch-76) -7 72 48 72 111 V265 H124 V97 C124 40 (pitch-67) 4 (pitch-43) 4 Z
i: ports both; adv=pitch; _in; _out
n: ports both; adv=2*pitch; _in; _out +pitch,0`
  for (const angle of [27, 31, 35]) {
    const d = letters(source.replace('slant 35', 'slant ' + angle), { cache: false })
    assert.deepEqual(d.errors, [])
    const { incoming, outgoing } = d.source.join.sweep
    for (let i = 0; i < 2; i++) assert.deepEqual(incoming[i].slice(0, 4), outgoing[i].slice(-4))
    assert.equal(d.review().summary.connected, 4)
    assert.deepEqual(
      d.review().findings.filter((h) => h.key.length === 2),
      [],
    )
  }
  const one = source.split('\nn:')[0]
  assert.equal(smoothJoins(one).changed, false)
  for (const broken of ['43,4,13', '-43,4', '-43,4,9000']) {
    assert.ok(letters(one.replace('-43,4,13', broken)).errors.some((e) => /sweep/i.test(e)))
  }
})

test('a locally smooth port can still kink on its approach to the next stem', async () => {
  const { letters } = await import('../compose/letters.mjs')
  const d = letters(`slant 17
join 124.876@51.75,24
a: adv=355; ports out; path M107 360 H186 V124 C186 66 201 42 232 42 C273 42 exit(top,355,41.4) exit(top,355) Lexit(bottom,355) Cexit(bottom,355,110.307) 259 -7 198 -7 C137 -7 107 33 107 116 Z
b: adv=355; ports in; path Mentry(top) Centry(top,138) 88 332 107 480 L186 500 V330 H107 V348 C89 230 entry(bottom,129) entry(bottom) Z`)
  const hit = d.review().findings.find((h) => h.rule === 'join_approach_bend')
  assert.equal(hit.key, 'ab')
  assert.equal(hit.evidence.side, 'lower')
  assert.ok(hit.at[1] > 200 && hit.at[1] < 250)
})
