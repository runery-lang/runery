import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLetterSession, letters } from '../compose/letters.mjs'
import { ops } from '../scripts/runtime.mjs'

const read = (s, values) => letters(s, { unspaced: true, values })
const d = (L, k) => ops.outline(L.raw.get(k)).d

test('length, position and thickness follow earlier pieces and cross-glyph edits', () => {
  const src = `let rail=78
I: main=post(15,0,15,$cap,weight=$rail)
O: bowl=ring(220,250,218,252)
i: stem=I.main below=$x; dot=dot($(&stem[row60%].thickness)) pin center at $(&stem[row60%].x),$(&I.main[end].y-15)
U: turn=cup($(&O.bowl[east50%].x-&O.bowl[west50%].x),208,weight=$(&I.main[row50%].thickness))
X: bar=0,0 180,0 t=$(&O.bowl[north50%].thickness)`
  const draw = createLetterSession()
  const a = draw(src, { unspaced: true })
  const b = draw(src, { unspaced: true, values: { rail: 90 } })
  assert.deepEqual([...a.errors, ...b.errors], [])
  assert.deepEqual(a.layers('i')[1].bounds, { left: -24, right: 54, top: 724, bottom: 646 })
  assert.equal(b.layers('i')[1].bounds.right, 60)
  assert.equal(b.report.reused, 2)
  for (const k of 'IiU') assert.notEqual(d(a, k), d(b, k))
  assert.equal(d(a, 'O'), d(b, 'O'))
  assert.ok(a.affected(['I']).includes('U'))
  const minimal = b.extract('U')
  assert.equal(d(read(minimal), 'U'), d(b, 'U'))
})

test('measurements inside parameterized pieces use the local ink and the caller dimensions', () => {
  const src = `_mark: params depth=80; stem=post(0,$x,weight=$depth); ball=dot($(&stem[row30%].thickness*.9)) pin center at 0,$(&stem[end].y+depth)
i: _mark(depth=100)
j: _mark(depth=75)`
  const L = read(src)
  assert.deepEqual(L.errors, [])
  assert.equal(L.layers('i')[1].bounds.right, 45)
  assert.equal(L.layers('j')[1].bounds.right, 33.75)
})

test('side probes attach to the two edges even where a counter leaves the section', () => {
  const src = `let weight=80
O: bowl=ring(220,250,212,245,weight=$weight,thin=32)
i: dot(10) pin center at $(&O.bowl[east50%].outer),$(&O.bowl[north50%].inner)
j: dot(10) pin center at $(&O.bowl[west50%].inner),$(&O.bowl[south50%].outer)
g: dot(10) pin center at $(&O.bowl[west50%].outer),$(&O.bowl[south28%].outer)
k: dot(10) pin center at $(&O.bowl[east50%].inner),$(&O.bowl[north50%].outer)`
  const draw = createLetterSession()
  const a = draw(src, { unspaced: true })
  const b = draw(src, { unspaced: true, values: { weight: 140 } })
  const center = (L, k) => {
    const { left, bottom } = L.layers(k)[0].bounds
    return [left + 5, bottom + 5]
  }
  assert.deepEqual([...a.errors, ...b.errors], [])
  assert.deepEqual(center(a, 'i'), [432, 463])
  assert.deepEqual(center(a, 'j'), [88, 5])
  assert.deepEqual(center(b, 'j'), [148, 5])
  assert.deepEqual(center(b, 'k'), [292, 495])
  assert.deepEqual(center(a, 'g'), center(b, 'g'))
  assert.equal(center(a, 'g')[0], 8)
  assert.ok(center(a, 'g')[1] < 45)
})

test('probe errors stay local and unknown numeric properties cannot be read', () => {
  for (const [src, failure] of [
    ['I: dot($(&late[head].x)); late=post(0,700)', /nothing here/],
    ['I: stem=post(0,700); dot($(&stem[end].thickness))', /on a section/],
    ['I: stem=post(0,700); dot($(&stem[end].outer))', /on a side/],
    ['I: stem=post(0,700); dot($(&stem[row40%].inner))', /on a side/],
    ['I: stem=post(0,700); dot($(&stem[end].constructor))', /part\[point\]/],
    ['let bad=$(&I[end].x)\nI: post(0,700)', /inside a drawing/],
    ['I: stem=post(0,700); dot($(&stem[row100%].thickness))', /between 0% and 100%/],
  ])
    assert.match(read(src + '\n').errors.join(), failure)
})
