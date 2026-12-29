import test from 'node:test'
import assert from 'node:assert/strict'
import { section, split } from '../dist/index.js'
import { brush } from '../compose/brush.mjs'
import { letters, outline } from '../compose/letters.mjs'

const draw = (s) => brush(s, outline).path
const near = (x, y, eps = 0.25) => assert.ok(Math.abs(x - y) < eps, x + ' vs ' + y)
const slice = (shape, x) => section(shape, [x, 0], [0, 1]).ink[0]

test('brush width peaks follow arc length even with nonuniform cubic speed', () => {
  for (const path of ['M0 0 H400', 'M0 0 C10 0 360 0 400 0', 'M0 0 H100 H400']) {
    const s = draw(path + ' W 8 35:100 12')
    const [lo, hi] = slice(s, 140)
    near(lo, -50)
    near(hi, 50)
    near(s.bounds.left, -4)
    near(s.bounds.right, 406)
  }
})

test('splitting a cubic preserves its width distribution', () => {
  const edge = [
    [0, 0],
    [150, 230],
    [240, -150],
    [400, 0],
  ]
  const d = (edges) =>
    'M0 0 ' + edges.map((e) => 'C' + e.slice(1).flat().join(' ')).join(' ') + ' W 18 30:73 55:14 88 10'
  const a = draw(d([edge])),
    b = draw(d(split(edge, 0.37)))
  for (let x = 10; x < 400; x += 10) {
    const first = slice(a, x),
      second = slice(b, x)
    near(first[0], second[0], 0.45)
    near(first[1], second[1], 0.45)
  }
})

test('side distances, mixed stops, independent caps and short events', () => {
  const s = draw('M0 0 H400 W 12 35:90/20 6 20 s=cut')
  near(s.bounds.left, 0)
  near(s.bounds.right, 410)
  near(slice(s, 140)[0], -20)
  near(slice(s, 140)[1], 90)
  const t = draw('M0 0 H400 W 0 0.5:80 0')
  near(t.bounds.left, 0)
  near(t.bounds.right, 400)
  near(t.bounds.top, 40)
})

test('bad brush commands are rejected rather than silently expanding as fills', () => {
  for (const src of [
    'M0 0 H400 W 0',
    'M0 0 V20 W 6 0 6',
    'M0 0 H400 W 8 70:20 45:40 6',
    'M0 0 L20 0 V30 W 20',
    'M0 0 V20 Z W 10',
    'M0 0 M20 0 L30 0 W 2',
    'M0 0 L0 200 W -3',
    'M0 0 L0 700',
  ]) {
    assert.throws(() => draw(src))
    assert.ok(letters('S: brush ' + src).errors.length)
  }
})

test('explicit brush widths ignore legacy pen settings and remain reusable', () => {
  const src = 'let peak=70\n_piece: brush M0,0 Q200,200 400,0 W 0 $peak 0\nS: _piece\nX: _piece fx=200'
  const a = letters(src),
    b = letters('thick 140 thin 16\npen down\nsoft 30\n' + src)
  for (const d of [a, b]) assert.deepEqual(d.errors, [])
  for (const k of 'SX') assert.equal(a.outline(k), b.outline(k))
  assert.notEqual(a.outline('S'), letters(src.replace('70', '94')).outline('S'))
})

test('sheet detects pen reversals on reflected brush trajectories', () => {
  const d = letters(
    '_wave: brush M0,0 C70,20 130,-20 200,0 S330,-20 400,0 S530,-20 600,0 S730,-20 800,0 W 12\nS: _wave\nX: _wave fy=0 +0,300',
  )
  assert.deepEqual(d.errors, [])
  const a = d.penWobbles('S'),
    b = d.penWobbles('X')
  assert.ok(a.length > 0)
  assert.equal(a.length, b.length)
  near(a[0].at[1] + b[0].at[1], 300)
})
