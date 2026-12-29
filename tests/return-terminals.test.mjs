import { test } from 'node:test'
import assert from 'node:assert/strict'
import { area } from '../dist/index.js'
import { ball } from '../compose/numeral-return.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

const draw = (src, only) => letters(src + '\n', { only, unspaced: true })
const body = (L, key) => L.raw.get(key).layers[0]

test('a reflected ball retains the outside winding and all landing coordinates', () => {
  for (const [left, start, top] of [
    [143, 75, 206],
    [263, 331, 200],
  ]) {
    const { path, landmarks } = ball(109, left, start, top)
    assert.deepEqual(landmarks, {
      start: [0.68 * 109, start],
      left: [0, left],
      side: [109, start + 0.58 * (top - start)],
      tip: [0.5 * 109, top],
    })
    assert.equal(path.contours.length, 1)
    const contour = path.contours[0]
    assert.ok(area(contour) > 0)
    assert.equal(contour.edges.filter((e) => e.length === 4).length, 3)
    const L = draw(`U: end=ball(109,${left},${start},${top})`, 'U')
    assert.deepEqual(L.errors, [])
    assert.equal(body(L, 'U').contours.length, 1)
  }
})

test('ball reports inverted landings and oversized handles at the call site', () => {
  for (const [call, message] of [
    ['ball(109,143,75,100)', /between start and top/],
    ['ball(109,143,75,206,inset=111)', /inside the span/],
    ['ball(109,143,75,206,center=0)', /inside the span/],
    ['ball(109,143,75,206,neck=160)', /handle lengths/],
    ['ball(109,143,75,206,fall=0)', /handle lengths/],
    ['ball(109,143,75,206,fade=1)', /Unknown ball option/],
  ]) {
    const L = draw('U: end=' + call, 'U')
    assert.equal(L.errors.length, 1)
    assert.match(L.errors[0], message)
  }
})

test('a live ball on a J follows both scoop landings after a single edit', () => {
  const src =
    'J: curl=scoop(190,80,185,weight=45,thin=16,inset=48,start=42,base=-15,center=95); tip=ball(70,$(&curl[left].y),$(&curl[start].y),106,inset=$(&curl[start].x))'
  for (const [change, x, y] of [
    ['', 48, 42],
    ['\nreplace J.curl: with(inset=43,start=48)', 43, 48],
  ]) {
    const L = draw(src + change, 'J')
    assert.deepEqual(L.errors, [])
    assert.deepEqual(
      body(L, 'J').contours.map((c) => c.edges.length),
      [8],
    )
    const { parts } = L.catalog().drawings.find((d) => d.key === 'J')
    assert.equal(parts.length, 2)
    for (const { points } of parts)
      for (const [name, X, Y] of [
        ['start', x, y],
        ['left', 0, 80],
      ]) {
        const p = points.find((p) => p.name === name)
        assert.deepEqual([p.x, p.y], [X, Y])
      }
  }
})

test('three and five reuse a single ball with a separately adjustable crown', () => {
  const src = 'foundation editorial width=.85 stem=132 capHeight=750 slant=-10'
  const before = draw(src, '358')
  const edit = (change) => draw(src + '\nreplace ' + change, '358')
  const both = edit('_figureBall.ink: with(neck=22)')
  const crown = edit('_three.crown: with(neck=22)')
  assert.deepEqual([...before.errors, ...both.errors, ...crown.errors], [])
  const changed = (L) => [...'358'].filter((k) => body(L, k).d !== body(before, k).d)
  assert.deepEqual(changed(both), ['3', '5'])
  assert.deepEqual(changed(crown), ['3'])
  const extracted = before.extract('3')
  assert.match(extracted, /ink=ball\(/)
  assert.match(extracted, /crown=_figureBall\(/)
  assert.match(extracted, /terminal=_figureBall/)
  assert.equal(body(draw(extracted, '3'), '3').d, body(before, '3').d)
})

test('open numeral sweeps stay connected and smooth at both extremes of projection and pressure', () => {
  for (const [width, stem, hair, capHeight, slant] of [
    [0.85, 88, 13, 750, -10],
    [0.85, 88, 13, 750, 14],
    [0.85, 132, 13, 660, -10],
    [0.85, 132, 13, 750, -10],
    [0.85, 132, 28, 660, -10],
    [0.85, 132, 28, 750, -10],
    [1.12, 88, 28, 660, 14],
    [1.12, 132, 28, 660, -10],
  ]) {
    const src = `foundation editorial width=${width} stem=${stem} hair=${hair} capHeight=${capHeight} slant=${slant}`
    const L = draw(src, '35')
    assert.deepEqual(L.errors, [], src)
    assert.deepEqual(inspectKeys(L, ['3', '5']), [], src)
    assert.deepEqual(
      [...'35'].map((k) => body(L, k).contours.map((c) => c.edges.length)),
      [[21], [17]],
    )
  }
})
