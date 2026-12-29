import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { letters } from '../compose/letters.mjs'
import { regions, spiralCubic, trials } from '../compose/regional.mjs'
import { curvature } from '../dist/geometry.js'
const source = (k) => readFileSync(new URL('./fixtures/fairness/' + k + '.letters', import.meta.url), 'utf8')
test('Euler trial reproduces the symmetric quarter circle and rejects singular tangents', () => {
  const e = spiralCubic([
    [0, 0],
    [40, 0],
    [100, 60],
    [100, 100],
  ])
  assert.ok(Math.abs(e[1][0] - ((100 * 4) / 3) * Math.tan(Math.PI / 8)) < 0.001)
  assert.equal(e[1][1], 0)
  assert.equal(e[2][0], 100)
  assert.equal(
    spiralCubic([
      [0, 0],
      [10, 0],
      [20, 0],
      [30, 0],
    ]),
    undefined,
  )
})
test('affine curvature gives zero second energy, oscillations register', () => {
  const metric = (f) => regions({ length: 240, read: (t, g) => (g ? f(t) : [t, 0]) }, []).bowl
  assert.ok(metric((t) => 0.003 * t + 0.00001 * t * t).secondEnergy < 1e-20)
  assert.ok(metric((t) => 0.003 * t + 0.03 * Math.cos(t / 20)).secondEnergy > 1e-8)
})
test('constrained terminal trials preserve both entering curvatures', () => {
  const edges = [
    [
      [0, 0],
      [0, 25],
      [9, 60],
      [60, 60],
    ],
    [
      [60, 60],
      [111, 60],
      [120, 25],
      [120, 0],
    ],
  ]
  let count = 0
  for (const [kind, q] of trials(edges, [{ i: 1 }], false, false)) {
    if (kind !== 'crown') continue
    count++
    assert.deepEqual(q[0][3], q[1][0])
    for (const i of [0, 1]) assert.ok(Math.abs(curvature(q[i], i) - curvature(edges[i], i)) < 1e-10)
  }
  assert.ok(count > 1)
})
for (const k of ['italic', 'round'])
  test('regional and spiral modes on ' + k, () => {
    const input = source(k),
      classic = letters(input)
    assert.equal(classic.fairReports.S.experiment, undefined)
    assert.equal(classic.outline('S'), letters('fairMode classic\n' + input).outline('S'))
    for (const mode of ['regional', 'spiral']) {
      const d = letters('fairMode ' + mode + '\n' + input)
      assert.deepEqual(d.errors, [])
      assert.deepEqual(d.review().findings, [])
      for (const key of ['&', 'S']) {
        const r = d.fairReports[key],
          e = r.experiment
        assert.equal(e.mode, mode)
        assert.equal(Boolean(e.attempts.spiral), mode === 'spiral')
        assert.ok(r.travel > 0 && r.travel <= 6)
        assert.ok(r.weight.error <= r.weightBefore + e.tolerance + 1e-8)
        assert.equal(r.weight.rows.length, classic.fairReports[key].weight.rows.length)
        assert.ok(r.after.variation[1] < classic.fairReports[key].after.variation[1])
        assert.deepEqual(r.before.coverage, r.after.coverage)
        assert.ok(e.runs.every((a) => a.final.cost <= a.classic.cost))
      }
      const runs = d.fairReports.S.experiment.runs
      if (k === 'round') {
        const [a] = runs
        assert.equal(a.finalTips.length, 2)
        assert.ok(a.finalTips.every((t, i) => t.drop < a.classicTips[i].drop))
        assert.ok(a.final.byRegion.crown.secondEnergy < a.classic.byRegion.crown.secondEnergy)
      } else {
        assert.ok(runs.every((a) => a.classic.uprightExcess != null))
        assert.ok(runs[0].final.uprightExcess < runs[0].classic.uprightExcess)
      }
    }
  })
