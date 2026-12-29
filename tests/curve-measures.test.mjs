import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

const draw = (s, values) => letters(s, { values, unspaced: true, cache: false })
test('a tangent handle can keep the same curvature on unequal turns', () => {
  const src = [
    'let start=80 leftDrop=100 drop=156.25',
    'let end=$(matchHandle(start,leftDrop,drop))',
    'n: path M0 0 V240 C0 400 $(160-start) 500 160 500 C$(160+end) 500 360 $(500-drop) 360 200 V0 H280 V200 C280 312 226 410 160 410 X70 240 .6 .6 V0 Z',
  ].join('\n')
  const n = draw(src)
  assert.deepEqual(n.errors, [])
  assert.equal(n.values.end, 100)
  assert.deepEqual(inspectKeys(n, n.keys), [])
  for (const drop of [25, 50, 100, 250]) {
    const L = draw(src, { drop })
    assert.deepEqual(L.errors, [])
    assert.deepEqual(inspectKeys(L, L.keys), [])
    assert.ok(Math.abs(L.values.end ** 2 / drop - 80 ** 2 / 100) < 1e-6)
    const portable = draw(L.extract('n'), { drop })
    assert.equal(portable.outline('n'), L.outline('n'))
  }
})
test('ovalPull gives the two complementary tangent distances between extrema of a leaning ellipse', () => {
  const src =
    'let lean=0 outside=$(ovalPull(lean)) inside=$(ovalPull(-lean))\no: ring(250,250,207,262,weight=86,thin=37,k=$outside,inner=$inside)\n'
  const regular = draw(src)
  assert.deepEqual(regular.errors, [])
  assert.ok(Math.abs(regular.values.outside - (4 * (Math.SQRT2 - 1)) / 3) < 1e-7)
  assert.deepEqual(inspectKeys(regular, regular.keys), [])
  for (const lean of [-0.28, -0.1, 0.08, 0.23, 0.32]) {
    const L = draw(src, { lean })
    assert.deepEqual(L.errors, [])
    const { outside, inside } = L.values
    const debias = (t) => 4 * Math.atan((0.75 * t) / Math.sqrt(1 - lean * lean))
    assert.ok(Math.abs(debias(outside) + debias(inside) - Math.PI) < 1e-6)
    assert.equal(outside > inside, lean > 0)
  }
})
test('invalid normal distances or a collapsed ellipse fail before drawing', () => {
  for (const spec of [
    'matchHandle(10,-3,2)',
    'matchHandle(10,2,-3)',
    'matchHandle(10,0,2)',
    'matchHandle(0,2,2)',
    'ovalPull(-1)',
    'ovalPull(1)',
    'ovalPull(1.2)',
  ]) {
    const L = draw('let w=$(' + spec + ')\nI: post(0,500,weight=$w)\n')
    assert.ok(L.errors.length, spec)
  }
})
