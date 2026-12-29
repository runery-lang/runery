import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { parse, expand } from '../compose/notation.mjs'
import { construction } from '../compose/constructions.mjs'
const draw = (s) => letters(s, { unspaced: true })
const arm =
  'arch(132,500,end=free,cap=none,thin=66,inside=99,entry=312,join=236,overlap=8,approach=20,rise=416,pull=66,innerPull=.475,turn=339)'
test('rotate a detached terminal and follow the crest of an open shoulder', () => {
  const src = 'r: branch=' + arm + '; tip=ball(109,143,75,206) cw pin left at &branch[crest]'
  for (const span of [132, 148, 165]) {
    const text = src + '\nreplace r.branch: with(span=' + span + ')'
    const L = draw(text)
    assert.deepEqual(L.errors, [])
    const {
      items: [branch, tip],
    } = expand('r', parse(text))
    assert.deepEqual(branch.landmarks.crest, [span, 500])
    assert.deepEqual(tip.landmarks.left, branch.landmarks.crest)
    assert.deepEqual(branch.landmarks.counter, [99, 434])
    assert.deepEqual(branch.landmarks.join, [0, 236])
    assert.equal(L.fields('r.branch').fields.span.value, span)
  }
  for (const issue of ['join=355', 'innerPull=2', 'inside=200', 'rise=180', 'approach=90']) {
    assert.match(draw(src + '\nreplace r.branch: with(' + issue + ')').errors.join(' '), /bare arch/)
  }
})
test('quarter turns preserve a pinned counter, stroke angles and a common pivot', () => {
  const source =
    'let mid=200\nA: arm=0,10@90 0,80@90 cw\nB: mirror=A fx=$mid fy=0\nC: bowl=ring(12,34,110,150) ccw\nD: body=C cw\nE: bowl=ring(12,34,110,150)\nF: back=A ccw'
  const parsed = parse(source)
  const item = (k) => expand(k, parsed).items[0]
  const xy = (k) => item(k).k.map((t) => t.slice(0, 2))
  assert.deepEqual(xy('A'), [
    [-35, 45],
    [35, 45],
  ])
  assert.ok(Math.abs(item('A').k[0][3].d) < 1e-8)
  assert.deepEqual(xy('B'), [
    [435, -45],
    [365, -45],
  ])
  assert.deepEqual(xy('F'), [
    [0, 10],
    [0, 80],
  ])
  assert.deepEqual(item('C').landmarks.center, [12, 34])
  assert.equal(item('C').path.contours.length, 2)
  assert.equal(item('D').path.d, item('E').path.d)
  const mixed = parse('_pair: a=post(0,150); b=post(0,150) +200\nH: body=_pair cw')
  const [a, b] = expand('H', mixed).items
  assert.equal(a.landmarks.start[1] - b.landmarks.start[1], 200)
  for (const op of ['fx=no', 'fy=', 'fx=Infinity'])
    assert.match(draw('R: post(0,400) ' + op).errors.join(' '), /mirror axis/)
})
test('asymmetric post handles change only the requested side and keep the flat master compatible', () => {
  const H = parse('thick 90 thin 20\nreach 46 lip 16 rise 30').head
  const post = (suffix) => construction('post(0,500' + suffix + ')', H).path.contours[0].edges
  const common = ',lipPull=.65,stemPull=.6'
  const a = post(common),
    b = post(common + ',rightStemPull=.7')
  assert.deepEqual(
    a.filter((e) => e[0][0] < 0),
    b.filter((e) => e[0][0] < 0),
  )
  assert.notDeepEqual(a, b)
  assert.deepEqual(b, post(common + ',rightStemPull=.7,rightLipPull=.65'))
  assert.deepEqual(
    a.map((e) => e.length),
    post(common + ',cup=8').map((e) => e.length),
  )
  assert.equal(post('')[2].length, 2)
  assert.equal(a[2].length, 4)
  assert.throws(() => post(common + ',rightStemPull=2'), /right stem pull/)
  assert.throws(() => post(',profile=slab,rightLipPull=.5'), /bracketed/)
})
