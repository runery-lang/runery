import assert from 'node:assert/strict'
import { test } from 'node:test'
import { letters, latin } from '../compose/letters.mjs'
import { ops } from '../compose/index.mjs'
import { blocks, bases, area } from './blocks.mjs'

test('72 drawings become 271 characters, and none of the 72 is altered', () => {
  const L = letters(blocks()),
    X = latin(L)
  assert.deepEqual(X.errors, [])
  assert.equal(X.font.keys.filter((k) => k.length === 1).length, 271)
  for (const k of bases)
    assert.ok(
      Math.abs(area(ops.union(...X.font.get(k).layers)) - area(ops.union(...L.raw.get(k).layers))) < 1,
      k,
    )
  assert.deepEqual(
    X.review().findings.filter((h) => h.severity === 'error'),
    [],
  )
})

test('a missing drawing is asked for, never invented', () => {
  const X = latin(blocks('gQ'))
  assert.match(X.errors.join(), /still to draw/)
  for (const k of 'gQ') assert.ok(X.errors.join().includes(k))
})

test('cedillas and ogoneks grow out of the letter', () => {
  const X = latin(blocks())
  for (const k of 'ÇçŞşĄąĘę') {
    const outline = ops.union(...X.font.get(k).layers),
      plain = ops.union(
        ...X.font.get({ Ç: 'C', ç: 'c', Ş: 'S', ş: 's', Ą: 'A', ą: 'a', Ę: 'E', ę: 'e' }[k]).layers,
      )
    assert.equal(outline.contours.length, plain.contours.length, k)
    assert.ok(outline.bounds.bottom < plain.bounds.bottom - 40, k)
  }
})

test('an accent drawn by hand is used everywhere it belongs', () => {
  const plain = latin(blocks()),
    own = latin(blocks() + '_acute: a=-60,0,40 60,120,40\n')
  for (const k of 'éÁ') assert.notDeepEqual(own.font.get(k).layers, plain.font.get(k).layers)
  assert.equal(own.font.get('è').layers.length, plain.font.get('è').layers.length)
})

test('a fixed cell holds every character of the full set', () => {
  const X = latin(blocks() + 'mono 600\n')
  assert.deepEqual(X.errors, [])
  for (const k of X.font.keys) assert.equal(X.font.get(k).advance, 600, k)
})

test('key letters guide the fit while individual bearings stay local', () => {
  const at = (more) => letters(blocks() + more),
    a = at(''),
    b = at('sides n=90,90 o=90,90 H=90,90 O=90,90\n')
  assert.ok(b.font.get('u').advance > a.font.get('u').advance + 40)
  const local = at('sides g=20,22\n')
  assert.deepEqual(local.errors, [])
  const g = local.font.get('g')
  assert.equal(g.bounds.left, 20)
  assert.equal(g.advance - g.bounds.right, 22)
  assert.deepEqual(local.spacing.targets, a.spacing.targets)
})
