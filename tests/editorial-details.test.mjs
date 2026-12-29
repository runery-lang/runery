import assert from 'node:assert/strict'
import { test } from 'node:test'
import { curvature, glyph, inspect, section } from '../dist/index.js'
import { renderRecipe } from '../compose/foundation.mjs'
import { refineEditorial } from '../compose/editorial-details.mjs'
import { bases, shear } from '../compose/latin.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../scripts/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const draw = async (values, beforeRefinement = false) => {
  const source = await renderRecipe({ name: 'editorial', values }, { beforeRefinement })
  const L = letters(source, { only: bases, unspaced: true })
  assert.deepEqual(L.errors, [])
  return L
}
const shape = (L, key) => L.raw.get(key).layers[0]

test('Editorial keeps unrelated letter rows and all counter counts intact', async () => {
  const current = await draw({})
  const original = await draw({}, true)
  for (const key of bases) {
    const next = shape(current, key)
    const old = shape(original, key)
    assert.equal(next.contours.length, old.contours.length, key)
    if (!'ABEFJKPRSTUVWXYacghmnsuxyz1235689&ÆŒæßÐÞ'.includes(key)) {
      assert.equal(refineEditorial(key, old, {}), old, key)
      if ('DHIOQbdijklopqrþ0'.includes(key)) {
        // Layered components can rotate the start point of a closed contour.
        for (let y = -220.1; y < 750; y += 3) {
          const a = section(old, [0, y]).ink.flat()
          const b = section(next, [0, y]).ink.flat()
          assert.equal(a.length, b.length, key)
          assert.ok(
            a.every((x, i) => Math.abs(x - b[i]) < 0.001),
            key,
          )
        }
      } else assert.equal(next.d, old.d, key)
    }
  }
  const g = shape(current, 'g')
  const mid = (g.bounds.left + g.bounds.right) / 2
  const [, [low, high], [bowl]] = section(g, [mid, 0], [0, 1]).ink
  assert.ok(high - low >= 70 && high - low < 80)
  assert.ok(bowl - high > 95)
  // The join under the æ eye shares a continuous bar with the a bowl.
  const bar = section(shape(current, 'æ'), [0, 261]).ink
  assert.equal(bar.length, 1)
  assert.ok(bar[0][1] - bar[0][0] > 460)
})

test('the shoulder family preserves fine returns and continuous curvature', async () => {
  const L = await draw({})
  for (const key of 'nhmu') {
    const d = shape(L, key)
    const edges = d.contours[0].edges
    const crowns = edges.filter(
      (e) => e.length === 4 && e[0][1] === (key === 'u' ? 15 : 455) && e[3][1] === (key === 'u' ? 111 : 353),
    )
    assert.equal(crowns.length, key === 'm' ? 2 : 1, key)
    for (const right of crowns) {
      const left = edges.at(edges.indexOf(right) - 1)
      assert.ok(Math.abs(curvature(left, 1) - curvature(right, 0)) < 1e-5, key)
    }
    const upright = key === 'u' ? d.scale(-1, -1).translate(0, 470) : d
    const stems = section(upright, [0, 190]).ink
    for (let i = 1; i < stems.length; i++) {
      const start = stems[i - 1][1],
        end = stems[i][0]
      const [lower, upper] = section(upright, [start + 0.4 * (end - start), 0], [0, 1]).ink.at(-1)
      assert.ok(upper - lower >= 11 && upper - lower < 18, key)
    }
  }
})

test('Editorial base outlines survive forward, reverse and condensed settings', async () => {
  for (const values of [
    { width: 0.85, slant: -10, cup: 10 },
    { width: 1.12, slant: 14, cup: 5 },
    { width: 0.85, slant: 14, cup: 10 },
    { width: 1.12, slant: -10 },
    { width: 0.97, slant: 11 },
    { width: 1, slant: -8, cup: 7 },
    { width: 0.87, cup: 3 },
    { width: 1.12, cup: 5 },
  ]) {
    const L = await draw(values)
    assert.deepEqual(inspectKeys(L, L.keys), [], JSON.stringify(values))
  }
})

test('Editorial 3 keeps both turns smooth between the preset extremes', async () => {
  // The upper curl and the waist can flatten at intermediate slants. Exercise
  // every supported step on the native numeral, which has no cupped serifs.
  const three = shape(await draw({}), '3')
  for (let i = 85; i <= 112; i++) {
    const width = i / 100
    const scaled = three.scale(width, 1)
    for (let slant = -10; slant <= 14; slant++) {
      const d = shear(scaled, Math.tan((slant * Math.PI) / 180))
      const { findings } = inspect('3', glyph(0, d), { ops })
      assert.deepEqual(findings, [], JSON.stringify({ width, slant }))
    }
  }
})

test('the shared upper and middle spurs keep their sweep across narrow and slanted cuts', async () => {
  const L = await draw({ cup: 9 })
  for (const key of 'EFTÆŒ') {
    const drawing = shape(L, key)
    for (const [width, slant] of [
      [0.85, 3],
      [0.87, 9],
      [0.89, 14],
      [0.91, 0],
      [1.04, 4],
      [1.05, -4],
    ]) {
      const d = shear(drawing.scale(width, 1), Math.tan((slant * Math.PI) / 180))
      const { findings } = inspect(key, glyph(0, d), { ops })
      assert.deepEqual(findings, [], JSON.stringify({ key, width, slant }))
    }
  }
})

test('pressure changes keep the shared 6 and 9 counter open and smoothly turning', async () => {
  for (const p of [
    { hair: 20, stem: 102 },
    { width: 1.09, hair: 20 },
    { width: 0.88, stem: 120, hair: 15, slant: 11 },
    { width: 1.08, stem: 128, hair: 13, capHeight: 728 },
  ]) {
    const L = await draw(p)
    assert.deepEqual(inspectKeys(L, ['6', '9']), [], JSON.stringify(p))
    const six = shape(L, '6'),
      nine = shape(L, '9')
    assert.equal(six.contours.length, 2)
    assert.equal(nine.contours.length, 2)
    assert.equal(six.contours[1].edges.length, 4)
    assert.equal(nine.contours[1].edges.length, 4)
  }
})
