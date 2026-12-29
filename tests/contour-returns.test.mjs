import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters, outline } from '../compose/letters.mjs'

function near(actual, expected, tolerance = 1e-8) {
  assert.equal(actual.length, expected.length)
  for (const [i, x] of actual.entries())
    assert.ok(Math.abs(x - expected[i]) < tolerance, `${actual} expected ${expected}`)
}

test('U returns from a line or curve along the opposite tangent with a signed radius', () => {
  const k = (4 / 3) * Math.tan(Math.PI / 8)
  for (const [start, r, mid, end] of [
    ['M105 40H70', 20, [50, 20], [70, 0]],
    ['M105 40C92 21 85 40 70 40', -20, [50, 60], [70, 80]],
    ['M70 -20V40', 20, [50, 60], [30, 40]],
    ['M70 -20V40', -20, [90, 60], [110, 40]],
  ]) {
    const [, first, last] = outline(start + 'U' + r + ' 0Z').contours[0].edges
    near(first[0], [70, 40])
    near(first[3], mid)
    near(last[3], end)
    near(first[1], start.endsWith('V40') ? [70, 40 + k * 20] : [70 - k * 20, 40])
  }
})

test('U stays round in the slanted writing plane along arbitrary tangents', () => {
  for (const degrees of [-10, 0, 12])
    for (const r of [-31, 43]) {
      const m = Math.tan((degrees * Math.PI) / 180)
      const project = ([x, y]) => [x + m * y, y]
      const [, a, b] = outline('M-40 -30L0 0U' + r + ' ' + degrees + 'Z').contours[0].edges
      const dx = 40 + m * 30,
        dy = 30,
        h = Math.hypot(dx, dy),
        x = dx / h,
        y = dy / h
      near(project(a[3]), [-y * r + x * Math.abs(r), x * r + y * Math.abs(r)])
      near(project(b[3]), [-2 * y * r, 2 * x * r])
    }
})

test('native return takes live measurements and survives path modifiers', () => {
  const L = letters('slant 10\nlet r=24\nJ: foot=path M150 48H0 U $r $slant H150 Z +30,0\n', { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.equal((L.layers('J')[0].path.match(/C/g) ?? []).length, 2)
  assert.doesNotMatch(L.outline('J'), /U/)
})
test('reject an undefined tangent, radius or slant', () => {
  for (const code of ['M0 0U20 0', 'M0 0H1U0 0', 'M0 0H1U2 90', 'M0 0H1U2', 'M0 0C0 0 2 0 2 0U8 0'])
    assert.throws(() => outline(code), /tangent|radius|slant|missing a number/)
})
