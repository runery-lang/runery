import test from 'node:test'
import assert from 'node:assert/strict'
import { drawings } from '../compose/foundation-drawings.mjs'
import { letters, latin } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

for (const [family, rows] of Object.entries(drawings)) {
  test(family + ' uses the authored outlines and bearings in the installed foundation', () => {
    const face = letters('foundation ' + family, { unspaced: true })
    assert.deepEqual(face.errors, [])
    const keys = Object.keys(rows)
    assert.deepEqual(face.missing(keys), [])
    assert.deepEqual(inspectKeys(face, keys), [])
    for (const [key, row] of Object.entries(rows)) {
      const g = face.raw.get(key)
      assert.equal(g.advance, row.advance, key)
      assert.equal(g.layers[0].contours.length, row.commands.match(/M/g).length, key)
      for (const axis of ['min', 'max', 'light', 'bold', 'black'])
        if (row[axis]) assert.equal(row[axis].length, row.regular.length, key)
    }
    const western = latin(face)
    assert.deepEqual(western.errors, [])
    assert.deepEqual(western.review().findings, [])
  })
}

test('redrawing a letter preserves its named parts for other letters', () => {
  const rows = drawings.Tilney
  const previous = rows.n
  const draw = () => letters('foundation Tilney', { only: 'nhmru', unspaced: true })
  const initial = draw()
  try {
    rows.n = rows.S
    const edited = draw()
    assert.deepEqual(edited.errors, [])
    assert.notEqual(edited.outline('n'), initial.outline('n'))
    for (const key of 'hmru') assert.equal(edited.outline(key), initial.outline(key), key)
  } finally {
    if (previous) rows.n = previous
    else delete rows.n
  }
})

test('the heel and both flags of Ferrars u follow the lip control together', async () => {
  const { reviewRoman } = await import('../compose/roman-review.mjs')
  for (const lip of [.75, 1, 1.35]) for (const hair of [17, 28, 40]) {
    const face = letters('foundation Ferrars lip=' + lip + ' hair=' + hair, { only: 'u', unspaced: true })
    assert.deepEqual(face.errors, [])
    assert.deepEqual(inspectKeys(face, ['u']), [])
    assert.deepEqual(reviewRoman(face, face.source.foundation.values).findings, [])
  }
})
