import test from 'node:test'
import assert from 'node:assert/strict'
import { letters } from 'runery-lang/letters'
import { registry } from 'runery-lang/foundation'

test('Tilney Black keeps its counters open from condensed to expanded', () => {
  assert.equal(registry.geometric.weight.max, 132)
  for (const settings of ['', 'width=.96', 'width=1.15', 'width=.78',
    'width=.78 xHeight=460 capHeight=660 contrast=0 serif=60 cup=10']) {
    const design = letters('foundation Tilney weight=132 ' + settings)
    assert.deepEqual(design.errors, [])
    assert.deepEqual(design.review().findings, [])
  }
})
