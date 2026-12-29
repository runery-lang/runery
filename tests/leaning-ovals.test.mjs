import { test } from 'node:test'
import assert from 'node:assert/strict'
import { at } from '../dist/index.js'
import { letters } from '../compose/letters.mjs'
import { expand, parse } from '../compose/notation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

const src = (more = '') => 'o: bowl=ring(200,300,200,250,weight=80,thin=43' + more + ')\n'
function draw(source) {
  const L = letters(source, { unspaced: true, cache: false })
  assert.deepEqual(L.errors, [])
  return L
}
const shape = (s) => expand('o', parse(s)).items[0]

test('the bowl and its counter can lean independently while all extrema stay put', () => {
  const text = src(',lean=.08,innerLean=.25')
  const L = draw(text)
  assert.deepEqual(inspectKeys(L, L.keys), [])
  const { path, landmarks } = shape(text)
  const [outside, inside] = path.contours
  assert.deepEqual(
    outside.edges.map((e) => e[0]),
    [
      [400, 280],
      [184, 550],
      [0, 320],
      [216, 50],
    ],
  )
  assert.deepEqual(
    inside.edges.map((e) => e[0]),
    [
      [320, 248.25],
      [230, 93],
      [80, 351.75],
      [170, 507],
    ],
  )
  for (const [index, name] of ['ne', 'nw', 'sw', 'se'].entries()) {
    const a = at(outside.edges[index], 0.5)
    const b = at(inside.edges[3 - index], 0.5)
    assert.deepEqual(landmarks[name], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
  }
  assert.equal(L.fields('o.bowl').fields.lean.value, 0.08)
  assert.equal(L.fields('o.bowl').fields.innerLean.value, 0.25)
  const edit = draw(text + 'replace o.bowl: with(innerLean=.21)\n')
  assert.equal(edit.outline('o'), draw(src(',lean=.08,innerLean=.21')).outline('o'))
})

test('an ellipse uses the same extrema and pins as the outside of a ring', () => {
  const disk = shape('o: disk=ellipse(200,300,200,250,lean=-.32,k=.545,ky=.558)\n')
  assert.deepEqual(disk.path.contours[0].edges, shape(src(',lean=-.32,k=.545,ky=.558')).path.contours[0].edges)
  assert.deepEqual(disk.landmarks.ne, at(disk.path.contours[0].edges[0], 0.5))
})

test('the same four turns carry a bowl across both signs of its axis', () => {
  assert.equal(draw(src()).outline('o'), draw(src(',lean=0,innerLean=0')).outline('o'))
  const samples = [-0.32, -0.1, 0, 0.12, 0.32].map((lean) => ({ at: { lean }, source: src(',lean=' + lean) }))
  for (const { source } of samples) assert.deepEqual(inspectKeys(draw(source), ['o']), [])
  const report = partCorrespondence(samples, { only: 'o' })
  assert.deepEqual(report.findings, [])
  assert.deepEqual(report.notes, [])
  for (const opt of [',lean=1', ',lean=-1', ',innerLean=1.02', ',lean=.7,k=.98'])
    assert.ok(letters(src(opt)).errors.length, opt)
})
