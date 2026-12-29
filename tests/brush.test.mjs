import test from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { shortParts } from '../compose/short-parts.mjs'

test('round brush parts compose and link under slant', () => {
  const d = letters(`thick 170 thin 96 x 490 asc 740 cap 700 desc -225 gap 42 minimum 14 ends round slant 14 soft 36
o: ~ loop 320 490
d: ~ o;ink 355 80 355 650
i: ~ flick 0 405 135 154;dab 0 405;dab 20 660 180
v: ~ dip 320 408
u: ~ scoop 320 410;dab 0 410;dab 320 410
counters od`)
  assert.deepEqual(d.errors, [])
  assert.deepEqual(inspectKeys(d, d.keys), [])
  assert.equal(shortParts('~ bow 0 100 130 90 270 130 86', {}), '0,100 130,90 270,130 t=86')
  assert.throws(() => shortParts('~ ink 0 100 130', {}), /needs 4 dimensions/)
})
