import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

function draw(settings, keys) {
  const L = letters('foundation oldstyle ' + settings + '\n', { only: keys, unspaced: true, cache: false })
  assert.deepEqual(L.errors, [], settings)
  assert.deepEqual(inspectKeys(L, L.keys), [], settings)
  return L
}
test('the o counter stays round at the wide low-contrast extreme', () => {
  draw('width=1.14 stem=112 hair=46 xHeight=405 stress=8 roundness=.95 slant=12', 'o')
})
test('the thin face of a lining zero keeps its turn smooth', () => {
  draw('zeroForm=dotted stem=85 hair=25 width=1.01 stress=26 roundness=.96 capHeight=724 slant=5', '0')
})
test('a short slash crosses the walls of a narrow high zero without a tangent break', () => {
  for (const p of [
    'width=.86 stem=87 hair=27 stress=8 roundness=.99 capHeight=723 slant=3',
    'width=.87 stem=90 hair=26 stress=24 roundness=.97 capHeight=727 slant=2',
  ]) {
    const L = draw('zeroForm=slashed ' + p, '0')
    assert.equal(L.raw.get('0').layers[0].contours.length, 3)
  }
})
test('the two native lean controls are shared by every Old Style bowl', () => {
  const only = 'oOQ0œðg'
  const samples = [8, 15, 24, 32].map((stress) => {
    const L = draw('stress=' + stress, only)
    assert.match(L.source.source.get('_bowl'), /ring\(.*lean=\$po,innerLean=\$pi/)
    for (const key of only) assert.ok(L.affected(['_bowl']).includes(key), key)
    return { at: { stress }, source: L }
  })
  assert.deepEqual(partCorrespondence(samples, { only }).findings, [])
})
