import test from 'node:test'
import assert from 'node:assert/strict'
import { optimizeSpine } from '../compose/optimize-spine.mjs'
import { brush } from '../compose/brush.mjs'
import { outline } from '../compose/letters.mjs'
const draw = (src) => brush(src + ' W 20', outline).brushEdges
const energy = (m) => m.energy + 24 * m.jumps
test('optimizer preserves straight and locked cubic paths', () => {
  const e = draw('M0,0 C40,0 200,0 300,0')
  assert.deepEqual(optimizeSpine(e).edges, e)
  assert.deepEqual(optimizeSpine(e, 0).edges, e)
  assert.throws(() => optimizeSpine(e, -1))
})
test('optimizer lowers curvature cost before inking, pins anchors, and keeps joint tangents aligned', () => {
  const e = draw(
    'M430,484 C619,668 400,830 182,590 C34,427 519,351 422,140 C322,-78 -46,4 33,152 C83,245 213,231 253,166',
  )
  const src = JSON.stringify(e)
  for (const budget of [3, 10]) {
    const r = optimizeSpine(e, budget)
    assert.ok(r.motion <= budget && r.motion > 0)
    assert.ok(r.added > 0)
    assert.ok(energy(r.after) < energy(r.before))
    assert.ok(r.after.worst < r.before.worst)
    for (const [p] of e) assert.ok(r.edges.some(([q]) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-7))
    assert.deepEqual(r.edges.at(-1)[3], e.at(-1)[3])
    for (let i = 1; i < r.edges.length; i++) {
      const [, , a, b] = r.edges[i - 1],
        [c, d] = r.edges[i]
      assert.deepEqual(b, c)
      assert.ok(Math.abs((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])) < 1e-6)
    }
    assert.equal(JSON.stringify(e), src)
  }
})
