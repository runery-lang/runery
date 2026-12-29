import test from 'node:test'
import assert from 'node:assert/strict'
import { hook } from '../compose/hook.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { distance } from '../dist/index.js'

test('Geometric j eases into the return across descender depths and terminal styles', () => {
  for (const settings of [
    'width=1.15 slant=-10 weight=104 contrast=0 hookLift=.36',
    'width=1.15 slant=-10 weight=104 contrast=0 hookLift=.36 descender=245',
    'width=.78 slant=14 weight=104 contrast=0 hookLift=.12 hookCut=-6 descender=180 serif=60',
    'width=.78 weight=104 contrast=.11 hookLift=.12 hookCut=-6 roundness=.9 descender=261 serif=60',
    'width=1.05 slant=-5 weight=104 contrast=.01 hookLift=.12 roundness=1.1 descender=181',
    'width=1.07 slant=-3 weight=104 contrast=0 hookLift=.12 roundness=1.1 descender=180',
  ]) {
    for (const cap of ['cut', 'round', 'hollow']) {
      const src = 'foundation geometric lForm=hooked ' + settings + ' hookEnd=' + cap
      const L = letters(src, { only: 'fgjlt', unspaced: true, cache: false })
      assert.deepEqual(L.errors, [], src)
      assert.deepEqual(inspectKeys(L, L.keys), [], src)
    }
  }
})

test('the heavy turn opens inside while keeping the outside, tip width and shared tangent', () => {
  const turn = (thin) =>
    hook(-214, 120, 150.65, 82.8, { turn: 'left', half: 52, depth: 190, thin, lift: 0.36, cut: 24 })
  const plain = turn(75).path.contours[0].edges
  assert.equal(plain[5][0][1], -214 + 75)
  for (const thin of [80, 85, 90, 95, 100, 104]) {
    const { path, landmarks } = turn(thin)
    const edges = path.contours[0].edges
    assert.deepEqual(edges.map((e) => e.length), plain.map((e) => e.length))
    assert.deepEqual(edges.slice(0, 2), plain.slice(0, 2))
    const [blade, exit, entry] = edges.slice(3, 6)
    assert.ok(Math.abs(distance(...blade) - thin) < 1e-6)
    const floor = entry[0][1]
    assert.equal(entry[1][1], floor)
    assert.equal(exit[2][1], floor)
    // For two horizontal tangents, the neighboring control heights
    // divided by the squared tangent lengths measure the two curvatures.
    const incoming = (entry[2][1] - floor) / (entry[1][0] - entry[0][0]) ** 2
    const outgoing = (exit[1][1] - floor) / (exit[2][0] - exit[3][0]) ** 2
    assert.ok(Math.abs(incoming - outgoing) < 1e-8)
    if (thin === 104) {
      assert.ok(entry[3][1] > landmarks.turn[1])
      const thickness = floor - landmarks.floor[1]
      assert.ok(thickness > thin * 0.75 && thickness < thin * 0.9)
    }
  }
})
