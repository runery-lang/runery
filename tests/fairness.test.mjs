import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { letters, outline, fairness } from '../compose/letters.mjs'
import { analyzeBends, landmarks } from '../compose/fairness.mjs'
const fixture = (k) => readFileSync(new URL('./fixtures/fairness/' + k + '.letters', import.meta.url), 'utf8')
test('a natural S has two lobes and a clean reversal, a wobble adds excess', () => {
  const a = analyzeBends([1, 3, 1, 0, -2, -3, -1], 1)
  assert.equal(a.excess, 0)
  assert.equal(a.inflections, 1)
  assert.equal(a.turns.length, 2)
  const b = analyzeBends([1, 4, 2, 3, 1], 1)
  assert.equal(b.excess, 2)
  assert.equal(b.turns[1].drop, 1 - 2 / 3)
  assert.equal(b.normalizedEnergy, analyzeBends([0.5, 2, 1, 1.5, 0.5], 2).normalizedEnergy)
})
test('missing windows and widths are explicit', () => {
  const a = fairness(outline('M0,0 C3,3 6,3 9,0 Z'))
  assert.deepEqual(a.coverage, [0, 0, 0])
  assert.deepEqual(a.variation, [null, null, null])
  assert.deepEqual(a.runs[0].scales, [null, null, null])
  const d = letters('S: path M0,0H30V90H0Z')
  assert.equal(d.measureFairness('S').weight.error, null)
  assert.equal(d.measureFairness('X'), undefined)
})
test('F interpolates nonuniform landmarks with matching first and second derivatives', () => {
  const points = [
    [0, 0],
    [40, 60],
    [150, 40],
    [210, 90],
  ]
  const edges = landmarks(points)
  assert.deepEqual(
    edges.map((e) => e[3]),
    points.slice(1),
  )
  for (let i = 1; i < edges.length; i++)
    for (const j of [0, 1]) {
      const deriv = (e) => {
        const [a, b, c, d] = e.map((p) => p[j]),
          l = Math.hypot(...e[0].map((x, k) => x - e[3][k]))
        return [(b - a) / l, (d - c) / l, (a - 2 * b + c) / l ** 2, (d - 2 * c + b) / l ** 2]
      }
      const a = deriv(edges[i - 1]),
        b = deriv(edges[i])
      assert.ok(Math.abs(a[1] - b[0]) < 1e-9 && Math.abs(a[3] - b[2]) < 1e-9)
    }
  assert.throws(() => outline('M0,0 F2,3 Z'), /F needs/)
  assert.throws(() => outline('M0,0 F2,3 2,3 Z'), /distinct/)
})
test('pair settings preserve legacy scope and unrelated drawings', () => {
  const s = fixture('stress').split('\n').slice(1).join('\n') + 'A: path M0,0H50V500H0Z'
  const d = letters(s),
    l = letters('ampFair 6\n' + s),
    p = letters('fair 6\n' + s)
  assert.deepEqual(d.fairReports, {})
  assert.equal(l.fairReports.S, undefined)
  assert.equal(d.outline('S'), l.outline('S'))
  assert.equal(d.outline('A'), p.outline('A'))
  assert.equal(p.fairReports['&'], p.ampReport)
  assert.ok(letters('fair 25\nS: path M0,0H30V90H0Z').errors.length)
})
for (const k of ['stress', 'roman', 'compact', 'italic', 'round'])
  test('checked &S ' + k, () => {
    const src = fixture(k),
      raw = letters(src.slice(src.indexOf('\n') + 1)),
      d = letters(src)
    for (const item of [raw, d]) {
      assert.deepEqual(item.errors, [])
      assert.deepEqual(item.review().findings, [])
    }
    for (const key of ['&', 'S']) {
      const r = d.fairReports[key]
      assert.ok(r.weight.rows.length > 30)
      assert.ok(r.travel <= Number(src.split(' ')[1].split('\n')[0]))
      assert.ok(r.after.cubics <= r.before.cubics)
      assert.deepEqual(r.before.coverage, r.after.coverage)
      assert.ok(Math.abs(d.measureFairness(key).after.variation[1] - r.after.variation[1]) < 0.02)
      assert.ok(r.after.variation[1] <= r.before.variation[1])
      if (k === 'stress' || k === 'compact' || k === 'roman')
        assert.ok(r.after.variation[1] < r.before.variation[1] * 0.95)
    }
  })
