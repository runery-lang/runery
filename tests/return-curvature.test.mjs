import { test } from 'node:test'
import assert from 'node:assert/strict'
import { curvature } from '../dist/geometry.js'
import { scoop } from '../compose/numeral-return.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

const section = 'U: base=scoop(430,185,206,weight=94,inset=65,thin=17,neckRadius=146)'
const draw = (source) => letters(source + '\n', { unspaced: true })
const body = (L, k) => L.raw.get(k).layers[0]
const radius = (edge, t) => Math.abs(1 / curvature(edge, t))
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} should equal ${b}`)

test('scoop matches independent radii at the neck and the inside floor', () => {
  for (const balance of [0.8, 1, 1.1]) {
    const options = { inset: 65, weight: 94, thin: 17, neckRadius: 146, balance }
    const { path } = scoop(430, 185, 206, options)
    const [, , , right, left] = path.contours[0].edges
    close(radius(left, 1), 146)
    close(radius(left, 0) / radius(right, 1), balance)
    const original = scoop(430, 185, 206, { ...options, blend: 0 })
    const middle = scoop(430, 185, 206, { ...options, blend: 0.5 })
    assert.equal(original.path.d, scoop(430, 185, 206, { inset: 65, weight: 94, thin: 17 }).path.d)
    for (const h of [1, 2]) {
      const control = (d) => d.path.contours[0].edges[4][h]
      for (const i of [0, 1]) close(control(middle)[i], (control(original)[i] + left[h][i]) / 2)
    }
  }
})

test('a local radius edit preserves the floor and all six landing points', () => {
  const old = draw(section),
    fresh = draw(section + '\nreplace U.base: with(neckRadius=115)')
  assert.deepEqual([...old.errors, ...fresh.errors], [])
  assert.notEqual(body(old, 'U').d, body(fresh, 'U').d)
  const edges = (L) => body(L, 'U').contours[0].edges
  assert.deepEqual(
    edges(old).map((e) => e[0]),
    edges(fresh).map((e) => e[0]),
  )
  for (const [draft, r] of [
    [old, 146],
    [fresh, 115],
  ]) {
    const arm = edges(draft).find((e) => e.length === 4 && e[0][1] === 17 && e[3][1] === 185)
    close(radius(arm, 1), r)
  }
})
test('invalid or incompatible scoop constraints have an actionable error', () => {
  for (const [options, message] of [
    ['balance=.9', /need neckRadius/],
    ['neckRadius=-5', /neckRadius must be positive/],
    ['neckRadius=146,balance=0', /balance must be positive/],
    ['neckRadius=146,blend=1.5', /blend must be between/],
    ['neckRadius=23000', /cannot fit this counter/],
  ]) {
    const result = draw(section.replace('neckRadius=146', options))
    assert.equal(result.errors.length, 1)
    assert.match(result.errors[0], message)
  }
})

test('a single return edit reaches both open numerals but leaves the crossed return independent', () => {
  const source = 'foundation editorial stem=126 hair=18 width=1.04 capHeight=710'
  const before = draw(source),
    one = draw(source + '\nreplace _three.lower: with(neckRadius=22)')
  const both = draw(source + '\nreplace _figureReturn.ink: with(neckRadius=22)')
  assert.deepEqual([...before.errors, ...one.errors, ...both.errors], [])
  const moved = (L) => [...'358'].filter((k) => body(L, k).d !== body(before, k).d)
  assert.deepEqual(moved(one), ['3'])
  assert.deepEqual(moved(both), ['3', '5'])
  for (const k of '358') {
    const isolated = draw(before.extract(k))
    assert.deepEqual(isolated.errors, [])
    assert.equal(body(isolated, k).d, body(before, k).d)
  }
})

test('the ball, elbow and crossing stay continuous through changes in stroke, slant and aspect', () => {
  for (const [width, capHeight, stem, hair, slant] of [
    [0.9, 742, 94, 15, -4],
    [1.11, 712, 121, 26, 4],
    [1.08, 724, 128, 13, -8],
    [0.85, 699, 131, 13, 13],
    [0.9, 721, 131, 15, -5],
    [1.06, 681, 131, 21, -10],
  ]) {
    const source = `foundation editorial width=${width} capHeight=${capHeight} stem=${stem} hair=${hair} slant=${slant}`
    const L = letters(source + '\n', { unspaced: true, only: '358' })
    assert.deepEqual(L.errors, [], source)
    assert.deepEqual(inspectKeys(L, [...'358']), [], source)
    assert.deepEqual(
      [...'358'].map((k) => body(L, k).contours.map((c) => c.edges.length)),
      [[21], [17], [8, 4, 4]],
    )
  }
})

test('the crossing of 8 stays continuous when the tallest and widest cuts tilt in opposite directions', () => {
  for (const [width, capHeight, slant] of [
    [1.12, 660, -10],
    [0.85, 750, 14],
  ]) {
    for (const hair of [13, 28]) {
      const source = `foundation editorial width=${width} capHeight=${capHeight} stem=132 hair=${hair} slant=${slant}`
      const L = letters(source + '\n', { unspaced: true, only: '8' })
      assert.deepEqual(L.errors, [], source)
      assert.deepEqual(inspectKeys(L, ['8']), [], source)
      assert.deepEqual(
        body(L, '8').contours.map((c) => c.edges.length),
        [8, 4, 4],
      )
    }
  }
})
