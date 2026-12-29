import assert from 'node:assert/strict'
import { test } from 'node:test'
import { program, parameters, registry } from '../compose/foundation.mjs'
import { letters } from '../compose/letters.mjs'
import { reviewFoundation } from '../compose/base-review.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { uprightCuts } from './fixtures/uprights.mjs'
import { rubric, rubricOptions } from './fixtures/anatomy.mjs'
import { stress } from './fixtures/foundation-cases.mjs'
import { ops } from '../scripts/runtime.mjs'

const ink = (L, k) => ops.outline(L.raw.get(k)).d
const draft = (src, only) => letters(src, { unspaced: true, only })

test('deliberately mismatched weights, endings, and heights fail in each posture', () => {
  const cuts = uprightCuts()
  assert.equal(
    cuts.reduce((n, row) => n + row[2].length, 0),
    44,
  )
  for (const [name, family, text, values, _, parts] of cuts) {
    const L = draft(program({ name: family, values, parts }), text)
    assert.deepEqual(L.errors, [], name)
    const review = reviewFoundation(family, L, values)
    const variant = name.split(' ').at(-1)
    const has = (k, rule) => review.findings.some((f) => f.key === k && f.rule === rule)
    if (['Reference', 'Continuous'].includes(variant)) assert.deepEqual(review.findings, [], name)
    else if (['Light', 'Heavy'].includes(variant)) {
      for (const k of text) assert.ok(has(k, 'uneven_uprights'), name + k)
    } else {
      assert.ok(has('u', 'uneven_u_heads'), name)
      assert.ok(has('n', 'uneven_arch_feet') || has('n', 'serif_underside'), name)
    }
  }
})

test('round u fits the actual stems on every foundation while sharing the original tops', () => {
  for (const [name, schema] of Object.entries(registry)) {
    if (!schema.uForm) continue
    for (const patch of [
      {},
      { slant: Math.max(-9, schema.slant.min) },
      { width: schema.width.min, slant: schema.slant.max },
      { width: schema.width.max },
      ...(name === 'geometric' ? Object.values(stress) : []),
    ]) {
      const values = parameters(name, { ...patch, uForm: 'round' })
      const src = program({ name, values })
      const current = draft(src, 'un')
      const prior = draft(program({ name, values: { ...patch, uForm: 'stem' } }), 'un')
      assert.deepEqual(current.errors, [])
      assert.notEqual(ink(current, 'u'), ink(prior, 'u'))
      assert.equal(ink(current, 'n'), ink(prior, 'n'))
      assert.deepEqual(inspectKeys(current, ['u']), [])
      const result = reviewFoundation(name, current, values)
      assert.deepEqual(result.findings, [])
      const evidence = result.measurements.uprights.u
      assert.equal(evidence.widths[0], evidence.widths[1])
      assert.equal(evidence.head.offset, 0)
      const only = current.extract('u')
      if (name === 'humanist' || name === 'oldstyle') {
        // Angled stress moves the thinnest part off the centerline.
        assert.equal(evidence.floor.strokes, 1)
        assert.ok(Math.abs(evidence.floor.thickness - current.settings.thin) <= current.settings.thin * .12)
      } else {
        assert.equal(evidence.floor.thickness, +current.settings.thin.toFixed(2))
        assert.match(only, /turn=cup\(/)
      }
      assert.equal(ink(draft(only, 'u'), 'u'), ink(current, 'u'))
    }
  }
})

test('a repaired Roman stemmed u does not flatten the shared pieces needed by the alternate', () => {
  const name = 'roman'
  const max = Object.fromEntries(
    Object.entries(registry[name]).map(([k, d]) => [k, d.choices?.at(-1) ?? d.max]),
  )
  const L = draft(program({ name, values: max }), 'u')
  assert.deepEqual(L.errors, [])
  assert.match(L.extract('u'), /_romanLowerU:/)
  assert.deepEqual(reviewFoundation(name, L, max).findings, [])
  assert.deepEqual(inspectKeys(L, ['u']), [])
})

test('a round bottom must have a real floor and be judged with the appropriate rubric', () => {
  const L = draft('foundation geometric uForm=round\nreplace u.turn: cup(378,210,thin=30)', 'u')
  assert.deepEqual(L.errors, [])
  assert.ok(
    reviewFoundation('geometric', L, { uForm: 'round' }).findings.some((f) => f.rule === 'round_u_floor'),
  )
  for (const uForm of ['stem', 'round']) {
    const questions = rubric({ letter: 'u', ...rubricOptions('roman', { uForm }, 'u') }).map(([name]) => name)
    assert.equal(questions.includes('Foot'), uForm === 'stem')
    assert.equal(questions.includes('Floor'), uForm === 'round')
  }
})
