import test from 'node:test'
import assert from 'node:assert/strict'
import { area, section } from '../dist/index.js'
import { ampersand } from '../compose/ampersand.mjs'
import { parameters } from '../compose/foundation.mjs'
import { geometric } from '../compose/geometric.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { letters, outline } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

function draw(source) {
  const L = letters(source, { only: '&', cache: false, unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.deepEqual(inspectKeys(L, ['&']), [])
  return L
}
const cuts = [
  {},
  { width: 0.78, slant: -10, capHeight: 660, weight: 104, contrast: 0 },
  { width: 1.15, slant: 14, capHeight: 750, weight: 66, contrast: 0.24 },
]
const recipe = (values) => geometric(parameters('geometric', values))

test('the slash and return keep their own arcs as the ampersand crossing moves', () => {
  const axes = {
    width: [0.78, 0.94, 1, 1.03, 1.04, 1.15],
    capHeight: [660, 700, 750],
    weight: [66, 86, 104],
    contrast: [0, 0.08, 0.24],
    slant: [-10, -3, 0, 7, 14],
  }
  for (const cut of cuts) {
    for (const [field, values] of Object.entries(axes)) {
      const samples = values.map((at) => ({ at, source: draw(recipe({ ...cut, [field]: at })) }))
      const report = partCorrespondence(samples, { only: '&' })
      assert.deepEqual(report.findings, [])
      for (const { source: L } of samples) {
        const pieces = L.layers('&')
        assert.deepEqual(pieces.map((p) => p.from), ['_ampersand.slash', '_ampersand.return'])
        assert.deepEqual(pieces.map((p) => outline(p.path).contours[0].edges.length), [8, 16])
        const ink = L.raw.get('&').layers[0]
        assert.deepEqual(ink.contours.map((c) => Math.sign(area(c))).sort(), [-1, -1, 1])
      }
    }
  }
})

test('the native strokes preserve the original solved ink on both sides of the crossing', () => {
  for (const values of [...cuts, { width: 1.03 }, { width: 1.04 }]) {
    const { width, capHeight: cap, weight: w, contrast, slant } = parameters('geometric', values)
    const h = Math.round(w * (1 - contrast))
    const welded = ampersand({ width, cap, w, h, slant })
    const src = recipe(values)
    const current = draw(src)
    const previous = draw(src.replace(/^&: .+$/m, '&: spine=path ' + welded.d))
    const pair = [current, previous].map((l) => l.raw.get('&').layers[0])
    for (let y = 0; y < cap; y += 5) {
      const [a, b] = pair.map((shape) => section(shape, [0, y]).ink.flat())
      assert.equal(a.length, b.length)
      a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 0.01))
    }
  }
  const replay = geometric(parameters('geometric', {}), { beforeRefinement: true })
  assert.doesNotMatch(replay, /_ampersand/)
  assert.equal(
    replay.split('\n').find((s) => s.startsWith('&:')),
    '&: spine=489,0@135 134,408@135 77,540@N 226,670.5@E 364,548@S 201,364@213 0,170@S 171,29.5@E 494,341@57',
  )
})

test('the extracted ampersand lets a designer move either end independently', () => {
  for (const cut of cuts) {
    const original = draw(recipe(cut))
    const working = original.extract('&')
    assert.match(working, /_ampersand: params leg=0 arm=0/)
    assert.equal(draw(working).outline('&'), original.outline('&'))
    for (const [index, param] of ['leg', 'arm'].entries()) {
      const patch = draw(working + '\nreplace &.spine: with(' + param + '=14)')
      const [a, b] = [original, patch].map((l) => l.layers('&'))
      assert.equal(a[1 - index].path, b[1 - index].path)
      assert.notEqual(original.outline('&'), patch.outline('&'))
      // The two corners of the cut move together along the finished
      // tangent. Nothing else in the rail moves, even under shear.
      const [before, after] = [a, b].map((parts) => outline(parts[index].path).contours[0].edges)
      const moved = before.flatMap(([[x, y]], i) => {
        const [[u, v]] = after[i]
        return x === u && y === v ? [] : [[u - x, v - y]]
      })
      const { width, capHeight, slant } = parameters('geometric', cut)
      const dy = (14 * capHeight * (index ? 0.35 / 165 : -0.61 / 368)) / width
      const dx = 14 + Math.tan((slant * Math.PI) / 180) * dy
      assert.equal(moved.length, 2)
      for (const [x, y] of moved) assert.ok(Math.hypot(x - dx, y - dy) < 0.001)
    }
  }
})
