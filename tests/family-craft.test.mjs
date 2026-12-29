import test from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { damageTrial } from './fixtures/serif-validation.mjs'
import { improvement, candidates, optimize } from '../compose/craft.mjs'
import { familyScore } from '../compose/family-score.mjs'
import { compact, equivalent } from '../compose/compact.mjs'

test('all eight kinds of damage reduce group and family scores', () => {
  const d = letters('foundation oldstyle\n')
  const results = damageTrial(d)
  assert.equal(results.length, 8)
  assert.deepEqual(
    results.filter((q) => !q.detected),
    [],
  )
  const initial = familyScore(d)
  assert.equal(initial.total, 1097)
  const next = structuredClone(initial)
  next.raw++
  next.score++
  assert.ok(improvement(initial, next))
  next.categories.weight.score--
  assert.ok(!improvement(initial, next))
  next.categories.weight.score++
  next.gates.push({ limit: 49 })
  assert.ok(!improvement(initial, next))
})
test('scratch tuning protects links, locks and formulas and rejects foundations', () => {
  assert.throws(() => optimize('foundation oldstyle\n'), /from-scratch/)
  const changes = [...candidates('thick 100 thin 38 reach $(thick*.4)\nH: post(0,700)\n', ['thick'])]
  assert.deepEqual(
    changes.map((x) => x.key),
    ['thin', 'thin'],
  )
})
test('packing checks placed geometry', () => {
  const src =
    'thick 100 thin 38 reach 48 lip 23 rise 52 upstroke 47\nV: chevron(230,700)\nK: post(0,700); branch(392,700,278,352,430)\nL: post(0,700);yard(360,700) fy=350\n\n'
  const d = letters(src)
  assert.deepEqual(d.errors, [])
  const r = compact(src)
  assert.ok(r.tokens <= r.original)
  assert.ok(equivalent(d, letters(r.source)))
  assert.ok(!equivalent(d, letters(src.replace('upstroke 47', 'upstroke 61'))))
})

import { save } from '../scripts/letters.mjs'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('draw replaces counter declarations without accumulating duplicates or losing siblings', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-redraw-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const src = 'O: ring(0,350,305,360)\ncounters OB 1\n'
  await save(dir, 'design', src)
  await save(dir, 'design', src)
  const get = () => readFileSync(join(dir, 'design.letters'), 'utf8')
  assert.equal(get(), src)
  await save(dir, 'design', 'counters B 2\n')
  assert.ok(get().endsWith('counters O 1\ncounters B 2\n'))
})
