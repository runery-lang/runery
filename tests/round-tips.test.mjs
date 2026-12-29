import test from 'node:test'
import assert from 'node:assert/strict'
import { roundCapJoins } from '../dist/flow.js'
import { continuity } from '../dist/continuity.js'
import { curveChecks, Shape, distance, split } from '../dist/index.js'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { ops } from '../scripts/runtime.mjs'
import { controlActive } from '../compose/variation.mjs'
import { registry } from '../compose/foundation.mjs'
const draw = (src, only) => {
  const L = letters(src, { only, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, L.keys), [])
  return L
}
const issues = (shape) =>
  [...curveChecks(shape), ...continuity(shape.contours, 't').filter((h) => h.evidence.ratio >= 1)]
    .map((h) => h.rule)
    .filter((x) => x.startsWith('curve_'))
const edgeList = (L, key) => ops.outline(L.raw.get(key)).contours[0].edges
test('a verified round tip separates two sweeps without hiding a fault on either side', () => {
  const L = draw('foundation geometric slant=-9 serif=56 hookEnd=round', 't')
  const edges = edgeList(L, 't')
  const [start, finish] = roundCapJoins(edges)
  assert.equal(finish - start, 2)
  for (let i = 0; i < edges.length; i++) {
    const shape = Shape.from(edges.slice(i).concat(edges.slice(0, i)), true)
    for (const s of [shape, shape.reverse()]) {
      assert.equal(roundCapJoins(s.contours[0].edges).size, 2)
      assert.deepEqual(issues(s), [])
    }
  }
  for (const [at, multiplier, rule] of [
    [start - 2, 0.55, 'curve_step'],
    [finish + 1, 2.2, 'curve_sweep'],
  ]) {
    const q = structuredClone(edges)
    // Scale the handle along its existing tangent. The cap remains
    // circular and both joins remain tangent, but the rail develops a dip.
    q[at][2] = q[at][3].map((p, axis) => p + multiplier * (q[at][2][axis] - p))
    assert.equal(roundCapJoins(q).size, 2)
    assert.ok(issues(Shape.from(q, true)).includes(rule))
  }
  for (const at of [start - 1, start, start + 1]) {
    const q = structuredClone(edges)
    q[at][2][1] += 15
    assert.equal(roundCapJoins(q).size, 0)
    assert.ok(issues(Shape.from(q, true)).includes('curve_step'))
  }
})
test('round caps are semicircles at actual stroke width in the finished oblique', () => {
  for (const settings of [
    'weight=104 contrast=0 width=.78 slant=14 hookLift=.22',
    'width=1.15 slant=-10 weight=104 contrast=0 hookLift=.36',
    'width=.87 slant=9 serif=54',
  ]) {
    const source = 'foundation geometric lForm=hooked ' + settings
    const inks = ['cut', 'round', 'hollow'].map((hookEnd) => {
      assert.equal(controlActive(registry.geometric.hookCut, { hookEnd }), hookEnd !== 'round')
      return draw(source + ' hookEnd=' + hookEnd, 'ftjly')
    })
    const L = inks[1]
    for (const key of 'ftjly') {
      assert.equal(new Set(inks.map((s) => s.outline(key))).size, 3)
      const e = edgeList(L, key)
      const joins = roundCapJoins(e)
      assert.equal(joins.size, 2, key)
      const [first, last] = [...joins]
      const expected = L.settings.thin * (key === 'y' ? 0.93 : 1)
      assert.ok(Math.abs(distance(e[first][0], e[last][0]) - expected) < 0.003, key)
    }
  }
})
test('a chevron can be shared, continued and redrawn without path data', () => {
  const src =
    'thick 94 thin 82 slant 12 reach 48 lip 32 rise 40\nv: chevron(225)\ny: v.left; arm=chevron(225,side=right,tail=swept,cap=round)'
  const a = draw(src),
    b = draw(src + '\nreplace y.arm: with(exit=140,lift=.44)')
  assert.equal(a.outline('v'), b.outline('v'))
  assert.notEqual(a.outline('y'), b.outline('y'))
  assert.equal(a.layers('v')[0].path, b.layers('y')[0].path)
  const family = draw(
    'foundation geometric vWidth=1.07 width=1.15 weight=103 slant=14 serif=58 serifTension=.71 serifBracket=.5 xHeight=492 vWeight=.92',
    'vwxy',
  )
  const saved = family.extract('vwxy')
  assert.doesNotMatch(saved, /\bpath\b/)
  const replay = draw(saved)
  for (const k of 'vwxy') assert.equal(family.outline(k), replay.outline(k))
  for (const call of [
    'chevron(34)',
    'chevron(209,side=left,tail=swept)',
    'chevron(200,tail=straight,depth=9)',
    'chevron(209,tail=swept,cap=bad)',
  ])
    assert.ok(letters('v: ' + call).errors.length, call)
})
test('the upper turn of a compressed spine leaves room for the counter', () => {
  draw('foundation geometric width=.78 weight=68 contrast=.23 capHeight=733 slant=4', 'S')
})
test('a free shoulder keeps its own cut, width and live join at extremes of slant and pressure', () => {
  const keys = 'nrvy'
  for (const settings of [
    'width=1.11 rWidth=1.13 slant=-8 xHeight=465 rJoin=.52 rDrop=.98 weight=104 contrast=.03 serifStyle=flare serif=56 serifWeight=.52 serifBracket=.37 serifTension=.76 cup=10',
    'width=1.15 rWidth=1.22 slant=-10 xHeight=460 rJoin=.54 rDrop=.8 weight=104 contrast=0',
    'width=.78 rWidth=.88 slant=14 xHeight=540 rJoin=.36 weight=104 contrast=0 serif=6',
    'width=.78 rWidth=.88 slant=0 xHeight=540 rJoin=.36 weight=104 contrast=.24 serif=6',
  ]) {
    const family = ['cut', 'round', 'beak'].map((rEnd) =>
      draw('foundation geometric rEnd=' + rEnd + ' ' + settings, keys),
    )
    assert.equal(new Set(family.map((l) => l.outline('r'))).size, 3)
    const L = family[1]
    const edges = edgeList(L, 'r'),
      joins = roundCapJoins(edges)
    assert.equal(joins.size, 2)
    const [a, b] = [...joins]
    assert.ok(Math.abs(distance(edges[a][0], edges[b][0]) - L.settings.thin) < 0.003)
    const src = L.extract(keys)
    assert.doesNotMatch(src, /\bpath\b/)
    const edited = draw(src + 'replace r.shoulder: with(drop=1.1)\nreplace y.right: with(exit=117)')
    for (const k of 'ry') assert.notEqual(edited.outline(k), L.outline(k))
    for (const k of 'nv') assert.equal(edited.outline(k), L.outline(k))
  }
})
test('a free shoulder rejects impossible tips and options for another construction', () => {
  const draw = 'r: stem=post(0,$x); shoulder=arch(275,end=free,'
  for (const opt of [
    'cap=wrong',
    'cap=round,radius=14',
    'cap=round,lean=.1',
    'radius=171',
    'cap=round,drop=60',
    'drop=-.1',
    'join=323',
    'inside=260',
    'innerPull=1.12',
    'turn=548',
  ]) {
    assert.ok(letters(draw + opt + ')', { unspaced: true }).errors.length, opt)
  }
})

test('two independent turns on a straight rail are each checked at full size', () => {
  const source =
    'foundation geometric width=1.15 rWidth=1.22 rJoin=.54 xHeight=460 slant=-10 weight=104 contrast=0 serif=60 serifWeight=.64 serifBracket=.36 serifTension=.79'
  const L = draw(source, 'r')
  const e = edgeList(L, 'r')
  const rail = e.findIndex(
    (edge, i) =>
      edge.length === 2 && edge[1][1] > edge[0][1] + 100 && e[i - 1]?.length === 4 && e[i + 1]?.length === 4,
  )
  assert.ok(rail > 0)
  const both = (edges) => {
    const s = Shape.from(edges, true)
    return [s, s.reverse()]
  }
  for (const index of [rail - 1, rail, rail + 1]) {
    const q = e.slice()
    q.splice(index, 1, ...split(q[index], 0.43))
    for (const s of both(q)) assert.deepEqual(issues(s), [])
  }
  // Pull the two handles independently along their existing tangents.
  // Both defects must still be visible and located on the right turn.
  for (const [index, j, k, scale] of [
    [rail - 1, 2, 3, 1.9],
    [rail + 1, 1, 0, 0.6],
  ]) {
    const q = structuredClone(e)
    q[index][j] = q[index][k].map((v, i) => v + scale * (q[index][j][i] - v))
    for (const s of both(q)) {
      const h = continuity(s.contours, 'r').find((h) => h.rule === 'curve_sweep')
      assert.ok(h?.evidence.ratio > 1)
      if (index < rail) assert.ok(h.at[1] < e[rail][0][1] + 0.1)
      else assert.ok(h.at[1] > e[rail][1][1] - 0.1)
    }
  }
})

test('a deep foot leaves headroom under the lowest shoulder without flattening the join control', () => {
  const source =
    'foundation geometric serif=60 weight=104 serifWeight=.64 serifBracket=.65 xHeight=460 contrast=0 width=1.15 rWidth=1.22'
  const drawings = [0.36, 0.37, 0.45, 0.54].map((join) => draw(source + ' rJoin=' + join, 'r'))
  const heights = drawings.map((l) =>
    Math.max(
      ...edgeList(l, 'r')
        .filter(
          (e) => e.length === 2 && e[1][1] > e[0][1] && e[0][1] > 100 && Math.abs(e[1][0] - e[0][0]) < 0.001,
        )
        .map((e) => e[1][1] - e[0][1]),
    ),
  )
  assert.ok(heights[0] >= 0.79 * 104)
  assert.ok(heights.every((h, i) => !i || h > heights[i - 1]))
})
