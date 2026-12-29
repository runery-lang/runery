import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { section } from '../dist/index.js'
import { editorial } from '../compose/editorial-foundation.mjs'
import { createLetterSession, letters } from '../compose/letters.mjs'

// D has a hole, H has three overlapping polygons, O uses the native ring,
// and T mixes a fixed outline with a stroked spine.
const sample = (
  slant,
  extra = '',
) => `cap 700 x 500 thick 90 thin 56 gap 70 minimum 26 slant ${slant} ${extra}
_bowl: ink=path M0 0 L230 0 C420 0 520 125 520 350 C520 575 420 700 230 700 L0 700 Z
D: bowl=_bowl; counter=cut path M85 64 L222 64 C359 64 430 144 430 350 C430 556 359 636 222 636 L85 636 Z; anchor top 230,700
H: left=fill 0,0 85,0 85,700 0,700; right=fill 440,0 525,0 525,700 440,700; bridge=fill 0,306 525,306 525,372 0,372
O: bowl=ring(250,350,250,360,weight=84,thin=66)
T: bar=path M0 625 L520 625 L520 700 L0 700 Z; stem=260,0 260,660 t=91
`
const slope = (angle) => Math.tan((angle * Math.PI) / 180)
const close = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, `${a} vs ${b}`)
const boundary = (drawing, key) => drawing.raw.get(key).layers[0]

// Raw placement measures bearings in the writing frame, halfway up the x-height.
function checkShear(upright, tilted, keys) {
  const m = slope(tilted.settings.slant)
  assert.deepEqual(tilted.errors, [])
  for (const key of keys) {
    const expected = boundary(upright, key).transform([1, 0, m, 1, (-m * tilted.settings.x) / 2, 0])
    const actual = boundary(tilted, key)
    assert.equal(actual.contours.length, expected.contours.length, key)
    expected.contours.forEach((c, i) => {
      const edges = actual.contours[i].edges
      assert.deepEqual(
        edges.map((e) => e.length),
        c.edges.map((e) => e.length),
        key,
      )
      c.edges.forEach((e, j) =>
        e.forEach(([x, y], k) => {
          close(edges[j][k][0], x)
          close(edges[j][k][1], y)
        }),
      )
    })
  }
}

test('Editorial inflections and shared parts retain ordered cubic controls at both slant limits', async () => {
  const source = await editorial({})
  const only = '0123456789JRacdfjpryæ'
  const draw = (angle) => letters(source.replace('slant 0', 'slant ' + angle), { only, unspaced: true })
  const upright = draw(0)
  for (const angle of [-10, -1, 1, 14]) {
    const tilted = draw(angle)
    assert.equal(tilted.settings.slant, angle)
    checkShear(upright, tilted, only)
  }
})

test('fixed fills, holes and named points lean once while a mixed pen keeps its normal width', () => {
  const upright = letters(sample(0))
  for (const angle of [-10, 14]) {
    const tilted = letters(sample(angle))
    checkShear(upright, tilted, 'DHO')
    const m = slope(angle)
    assert.equal(section(boundary(tilted, 'D'), [0, 350]).ink.length, 2)
    const counter = tilted.layers('D').find((q) => q.cut)
    close(counter.bounds.left, 85 + m * (m < 0 ? 636 : 64))
    const [x, y] = tilted.font.get('D').get('top')
    const picked = tilted.origin('D', [x + (430 - 230) + m * (350 - y), 350])
    assert.equal(picked.from, 'D.counter')
    close(picked.at[0], 430)
    close(picked.at[1], 350)
    const [[left, right]] = section(boundary(tilted, 'T'), [0, 240]).ink
    close((right - left) / Math.hypot(1, m), 91, 0.001)
  }
})

function compareSpacing(warm, cold) {
  assert.deepEqual(warm.errors, [])
  assert.deepEqual(cold.errors, [])
  assert.deepEqual(warm.keys, cold.keys)
  assert.deepEqual(warm.font.pairs, cold.font.pairs)
  for (const key of cold.keys) {
    assert.equal(warm.outline(key), cold.outline(key))
    assert.equal(warm.font.get(key).advance, cold.font.get(key).advance)
    assert.equal(warm.font.get(key).layers[0].d, cold.font.get(key).layers[0].d)
    assert.deepEqual(warm.font.get(key).anchors, cold.font.get(key).anchors)
  }
}

test('a session reuses upright ink while recomputing profiles and pair spacing on a slant edit', () => {
  const edit = createLetterSession()
  const upright = edit(sample(0))
  for (const angle of [14, -10, 0]) {
    const next = edit(sample(angle))
    assert.equal(next.report.reused, 3)
    assert.equal(next.spacing.profilesReused, 0)
    compareSpacing(next, letters(sample(angle), { cache: false }))
    if (angle) assert.notDeepEqual(next.font.pairs, upright.font.pairs)
  }
  const repeated = edit(sample(0))
  assert.equal(repeated.report.reused, 4)
  assert.equal(repeated.spacing.profilesReused, 4)
})

test('a disk cache seeded at a nonzero angle stores upright fixed parts only', (t) => {
  const cache = mkdtempSync(join(tmpdir(), 'runery-affine-'))
  t.after(() => rmSync(cache, { recursive: true, force: true }))
  for (const [angle, expected] of [
    [14, 0],
    [-10, 3],
    [0, 3],
    [14, 4],
  ]) {
    const disk = letters(sample(angle), { cache })
    assert.equal(disk.report.reused, expected)
    compareSpacing(disk, letters(sample(angle), { cache: false }))
  }
})

test('corner and web radii are applied in the tilted drawing, never reused across slants', () => {
  for (const effect of ['corner 18', 'web 18']) {
    const edit = createLetterSession()
    const upright = edit(sample(0, effect))
    const next = edit(sample(14, effect))
    assert.equal(next.report.reused, 0)
    compareSpacing(next, letters(sample(14, effect)))
    // A fixed radius tangent to a horizontal bar and a sloped post reaches
    // different heights at the acute and obtuse joins. A sheared upright arc
    // would keep every vertical span at 18 units.
    const rises = (drawing) =>
      boundary(drawing, 'H')
        .contours[0].edges.filter((e) => e.length === 4)
        .map((e) => Math.abs(e.at(-1)[1] - e[0][1]))
    for (const span of rises(upright)) close(span, 18)
    const delta = 18 * Math.sin((14 * Math.PI) / 180)
    close(Math.min(...rises(next)), 18 - delta, 0.001)
    close(Math.max(...rises(next)), 18 + delta, 0.001)
  }
})
