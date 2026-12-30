import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import init from 'pathkit-wasm'
import { Shape, area, booleans, glyph, path, rect, section } from '../dist/index.js'
import { missingInk } from '../dist/ink.js'
import { weld } from '../compose/weld.mjs'
import { ops } from '../scripts/runtime.mjs'
import { sourceForRecipe } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

const kit = await init({ wasmBinary: readFileSync(new URL(import.meta.resolve('pathkit-wasm/bin/pathkit.wasm'))) })
const cursive = JSON.parse(readFileSync(new URL('./cursive-u.json', import.meta.url), 'utf8'))

// A straight stem overlapping a nearly vertical cubic by 13.6 units.
// All orders of the input shapes could make the boolean drop the hook.
const hook =
  'J: stem=post(176.8,661,weight=94.08); tail=0,190.4,94.08@S 0,115.6,94.08@S -150,-136,39.6@200 s=0 e=100 soft=22 segments=3\n'

test('a close overlap retains the ink of the stem and the tail', () => {
  for (const source of [hook, sourceForRecipe({ name: 'oldstyle' })]) {
    const L = letters(source, { only: 'J', unspaced: true, cache: false })
    assert.deepEqual(L.errors, [])
    const tail = L.layers('J').find((layer) => layer.name === 'tail')
    const merged = L.raw.get('J').layers[0]
    assert.ok(Math.abs(merged.bounds.bottom - tail.bounds.bottom) < 0.01)
    assert.ok(merged.bounds.top >= 660)
    assert.equal(merged.contours.length, 1)
    assert.ok(area(merged.contours[0]) > 60000)
    for (const y of [-100, 0, 180, 400]) assert.equal(section(merged, [0, y]).ink.length, 1)
    assert.deepEqual(inspectKeys(L, ['J']), [])
  }
})

// The kit drops the second shape on the first attempt, as PathKit can.
const forgetful = (times, crashes = 0) => {
  let n = 0
  return booleans({
    PathOp: kit.PathOp,
    FromCmds(rows) {
      const p = kit.FromCmds(rows)
      return {
        simplify: () => p.simplify(),
        toCmds: () => p.toCmds(),
        delete: () => p.delete(),
        native: p,
        op: (other, how) => {
          n++
          if (n <= times) return true
          return n > times + crashes && p.op(other.native, how)
        },
      }
    },
  })
}
const ring = rect(0, 0, 150, 200).compound(rect(30, 40, 90, 120).reverse())
const arm = rect(130, 150, 100, 50)

test('a verified retry preserves counter form and reads each layer with its own winding', () => {
  for (const shape of [forgetful(1).union(ring, arm), forgetful(1).outline(glyph(260, ring, arm))]) {
    assert.deepEqual(section(shape, [0, 80]).ink, [
      [0, 30],
      [120, 150],
    ])
    assert.deepEqual(section(shape, [0, 175]).ink, [[0, 230]])
  }
})

test('a retry that fails outright does not hide the next one or the first result', () => {
  assert.deepEqual(section(forgetful(1, 1).union(ring, arm), [0, 175]).ink, [[0, 230]])
  const first = forgetful(1, 99).union(ring, arm)
  assert.deepEqual(section(first, [0, 175]).ink, [[0, 150]])
})

test('weld refuses lost ink or a filled counter even when the outer dimensions match', (t) => {
  const union = t.mock.method(ops, 'union')
  union.mock.mockImplementationOnce(() => ring)
  assert.throws(() => weld(ring, arm), /lost ink near/)
  union.mock.mockImplementationOnce(() => rect(0, 0, 150, 200))
  assert.throws(() => weld(ring, rect(0, 150, 150, 50)), /lost ink near/)
})

// The second upstroke and downstroke of a school cursive u nearly coincide.
// PathKit kept the outer dimensions and dropped most of the stem.
test('nearly coincident strokes keep their full weight in every position and as layers', () => {
  const strokes = cursive.map((edges) => Shape.from(edges, true))
  for (const [x, y] of [
    [0, 0],
    [-193, -29],
    [37, 0],
    [1000, 0],
  ]) {
    const placed = strokes.map((s) => s.translate(x, y))
    for (const shape of [weld(...placed), ops.outline(glyph(700, ...placed))]) {
      assert.equal(missingInk(placed, shape, 0.5), undefined)
      const { ink } = section(shape, [545 + x, 300 + y])
      const stem = ink.find(([a, b]) => a <= 0 && b >= 0)
      assert.ok(stem && stem[1] - stem[0] >= 58, JSON.stringify(ink))
    }
  }
})

test('a thin sliver is measured across, not along, before it counts as lost', () => {
  const stem = path(0, 0).line(60, 0).line(160, 700).line(100, 700).close()
  const shaved = path(0.4, 0).line(60, 0).line(160, 700).line(100.4, 700).close()
  assert.ok(missingInk([stem], shaved))
  assert.equal(missingInk([stem], shaved, 1), undefined)
  assert.ok(missingInk([stem], path(5, 0).line(60, 0).line(160, 700).line(105, 700).close(), 1))
  assert.ok(missingInk([shaved], rect(-20, 0, 300, 700), 1))
})

test('zero-area projections and explicit cuts may reduce bounds', (t) => {
  const body = rect(0, 0, 90, 160)
  const retraced = path(10, 10).line(70, 10).line(70, 20).line(230, 20).line(70, 20).line(10, 20).close()
  const union = t.mock.method(ops, 'union')
  union.mock.mockImplementationOnce(() => body)
  assert.equal(weld(body, retraced).bounds.right, 90)
  assert.equal(union.mock.callCount(), 1)
  const source = 'I: post(0,700,weight=80); trim=cut fill -100,600 100,600 100,800 -100,800\n'
  const L = letters(source, { cache: false, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.equal(L.raw.get('I').layers[0].bounds.top, 600)
})

test('each foundation retains the uncut extremities of its authored parts after merging', () => {
  for (const name of ['geometric', 'roman', 'editorial', 'mono', 'humanist', 'oldstyle']) {
    const L = letters(sourceForRecipe({ name }), { unspaced: true, cache: false })
    assert.deepEqual(L.errors, [], name)
    for (const key of L.keys) {
      const layers = L.layers(key)
      if (layers.length < 2 || layers.some((p) => p.cut)) continue
      const bounds = L.raw.get(key).layers[0].bounds
      const top = Math.max(...layers.map((p) => p.bounds.top))
      const bottom = Math.min(...layers.map((p) => p.bounds.bottom))
      const left = Math.min(...layers.map((p) => p.bounds.left))
      const right = Math.max(...layers.map((p) => p.bounds.right))
      const id = name + ' ' + key
      // Sidebearing placement translates the finished glyph horizontally.
      assert.ok(bounds.top >= top - 0.25, id)
      assert.ok(bounds.bottom <= bottom + 0.25, id)
      assert.ok(bounds.right - bounds.left >= right - left - 0.5, id)
    }
  }
})
