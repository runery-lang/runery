import { test } from 'node:test'
import assert from 'node:assert/strict'
import { area, section } from '../dist/index.js'
import { scoop } from '../compose/numeral-return.mjs'
import { editorial } from '../compose/editorial-foundation.mjs'
import { namedParts } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

const compile = (source) => letters(source, { unspaced: true })
const blank = (call) => compile('cap 700 x 470\nthick 86 thin 16\nU: base=' + call + '\n')
const body = (L, k) => L.raw.get(k).layers[0]

test('scoop places independent unequal joins and a horizontal floor', () => {
  const { path, landmarks } = scoop(430, 185, 206, {
    base: -8,
    center: 202,
    weight: 94,
    inset: 65,
    thin: 17,
    offset: -18,
    start: 154,
    end: 186,
    inner: 0.6,
  })
  assert.deepEqual(landmarks, {
    left: [0, 185],
    right: [430, 206],
    start: [65, 154],
    end: [336, 186],
    floor: [202, -8],
    inside: [184, 9],
  })
  assert.equal(path.contours.length, 1)
  assert.ok(area(path.contours[0]) > 0)
  for (const [x, y] of [landmarks.floor, landmarks.inside]) {
    const edges = path.contours[0].edges
    const i = edges.findIndex(([p]) => p[0] === x && p[1] === y)
    assert.ok(i >= 0)
    assert.equal(edges.at(i - 1).at(-2)[1], y)
    assert.equal(edges[i][1][1], y)
  }
  const U = blank('scoop(430,185,206)')
  assert.deepEqual(U.errors, [])
  const shape = body(U, 'U')
  const center = (shape.bounds.left + shape.bounds.right) / 2
  const { ink } = section(shape, [center, 0], [0, 1])
  assert.equal(ink.length, 1)
  const [[start, stop]] = ink
  assert.ok(Math.abs(start) < 1e-8 && Math.abs(stop - 16) < 1e-8)
})

test('scoop reports a collapsed opening, unusable handle, or unknown option at the call site', () => {
  for (const [option, why] of [
    ['inset=220', /room for its counter/],
    ['base=190', /floor below/],
    ['start=10', /floor below/],
    ['offset=-150', /counter/],
    ['iry=1.2', /handle fractions/],
    ['insetX=2', /Unknown scoop option/],
  ]) {
    const L = blank('scoop(430,185,206,' + option + ')')
    assert.equal(L.errors.length, 1)
    assert.match(L.errors[0], why)
  }
})

test('one live return changes 3, 5 and 8 while keeping the open figures’ terminal separate', async () => {
  const source = await editorial({})
  const L = compile(source),
    parts = namedParts(source)
  assert.deepEqual(L.errors, [])
  assert.equal(
    L.affected(['_figureReturn'])
      .filter((k) => /^\d$/.test(k))
      .sort()
      .join(''),
    '358',
  )
  assert.equal(
    L.affected(['_figureBall'])
      .filter((k) => /^\d$/.test(k))
      .sort()
      .join(''),
    '35',
  )
  assert.match(parts['_figureReturn.ink'], /^scoop\(/)
  assert.equal(parts['_three.terminal'], '_figureBall')
  assert.equal(parts['_five.terminal'], '_figureBall(trim=1)')
  const moved = compile(source.replace('fullness=1; ink=scoop', 'fullness=.98; ink=scoop'))
  assert.deepEqual(moved.errors, [])
  for (const [key, edges] of [
    ['3', [21]],
    ['5', [17]],
    ['8', [8, 4, 4]],
  ]) {
    const a = body(L, key),
      b = body(moved, key)
    assert.notEqual(a.d, b.d)
    for (const shape of [a, b])
      assert.deepEqual(
        shape.contours.map((c) => c.edges.length),
        edges,
      )
    assert.equal(a.bounds.bottom, b.bounds.bottom)
    assert.equal(a.bounds.top, b.bounds.top)
  }
  for (const k of '69') assert.equal(body(L, k).d, body(moved, k).d)
})

test('heavily inclined and condensed lower returns keep their original attachments', async () => {
  for (const values of [
    { width: 0.85, capHeight: 660, stem: 88, hair: 13, slant: -10 },
    { width: 1.12, capHeight: 750, stem: 132, hair: 28, slant: 14 },
    { width: 1.12, capHeight: 750, stem: 132, hair: 28, slant: -10 },
    { width: 1.08, capHeight: 675, stem: 128, hair: 25, slant: -9 },
  ]) {
    const L = compile(await editorial(values))
    assert.deepEqual(L.errors, [])
    const keys = [...'358']
    for (const k of keys) assert.equal(body(L, k).contours.length, k === '8' ? 3 : 1)
    assert.deepEqual(
      inspectKeys(L, keys).filter(
        (f) => f.severity === 'error' || f.rule === 'tangent_break' || f.rule === 'stroke_continuation',
      ),
      [],
    )
  }
})
