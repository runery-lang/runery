import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compile } from 'runery-lang/export'
import { latin } from '../compose/letters.mjs'
import { humanist } from '../compose/humanist-foundation.mjs'
import { western } from '../compose/latin.mjs'

// Kept apart from humanist-font.test.mjs so the runner can compile both files side by side.
for (const [name, values] of [
  ['light', { weight: 50 }],
  ['steep oblique', { slant: 14 }],
  ['every alternate', { aForm: 'single', gForm: 'double', yForm: 'swept', uForm: 'round', lForm: 'hooked', legForm: 'swept', zeroForm: 'dotted', fourForm: 'open', sevenBar: 'crossed', dotForm: 'diamond' }],
]) test(name + ' compiles strictly', () => {
  const L = latin(humanist(values), { cache: false })
  assert.deepEqual(L.errors, [])
  for (const k of western) assert.ok(L.font.keys.includes(k), 'no ' + k)
  const result = compile(L.font, { policy: L.policy, opentype: L.opentype, strict: true })
  assert.equal(result.verification.compiled.errors, 0)
})
