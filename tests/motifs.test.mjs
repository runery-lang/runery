import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { letters } from '../compose/letters.mjs'
import { plan } from '../compose/derive.mjs'
import { wordReview } from '../compose/word-review.mjs'
import { motifs } from '../compose/motifs.mjs'
const source = readFileSync('tests/fixtures/tuscan.letters', 'utf8')
test('motif plans and shared curves survive changes of weight and spread', () => {
  assert.deepEqual(plan('Hamburgevons', 'tuscan').manual, [])
  for (const form of motifs) {
    const d = letters(source.replace('split', form))
    assert.deepEqual(d.errors, [])
    assert.deepEqual(d.review().findings, [])
    const q = wordReview(d, 'Hamburgevons')
    assert.equal(q.counters.e.holes.length, 1)
    assert.ok(q.observations.some((o) => o.scope === 'shared'))
    assert.equal(
      q.observations.reduce((s, o) => s + o.count, 0),
      q.rawObservations.length,
    )
  }
  for (const weight of [115, 122, 138, 148]) {
    const d = letters(source.replace('132', weight).replace('326', weight < 132 ? '316' : '336'))
    assert.deepEqual(d.errors, [])
    assert.deepEqual(d.review().findings, [])
  }
})
test('recognize missing, obstructed, collapsed and extra holes in final ink', () => {
  const rect = 'e: path M0,0 L400,0 400,400 0,400 Z'
  const rules = (s) =>
    letters(s)
      .counters('e')
      .findings.map((f) => f.rule)
  assert.ok(rules(rect + ' M100,100 L300,100 300,300 100,300 Z').includes('counter_missing'))
  assert.ok(rules('counters e\n' + rect).includes('counter_missing'))
  const cut = rect + '; cut path M100,100 L'
  assert.ok(rules(cut + '105,100 105,300 100,300 Z').includes('counter_collapsed'))
  assert.ok(
    rules(cut + '300,100 300,195 105,195 105,205 300,205 300,300 100,300 Z').includes('counter_obstructed'),
  )
  assert.ok(rules('counters e 0\n' + cut + '300,100 300,300 100,300 Z').includes('counter_split'))
})
test('T keeps the specified landmarks and reports related scaled parts', () => {
  const d = letters('A: path M0,0 T12 90 80,120,0 160,0,-90 Z\nB: post(0,480)\nC: post(0,600)')
  assert.deepEqual(d.errors, [])
  assert.equal(d.font.get('A').bounds.top, 120)
  assert.ok(d.relatedParts().some((m) => m.sy === 1.25))
})

import { assemble } from '../compose/assemble.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'

test('motif checks reject a floating bar and duplicate foot in fast and strict review', () => {
  const d = letters(source.replace(/^H:.*$/m, 'H: beam(450,350)').replace('end=.foot +$w,0', 'end=finial()'))
  assert.deepEqual(d.errors, [])
  for (const issues of [inspectKeys(d, d.keys), d.review().findings]) {
    assert.ok(issues.some((f) => f.rule === 'missing_uprights' && f.key === 'H'))
    assert.ok(issues.some((f) => f.rule === 'stacked_feet' && f.key === 'n'))
  }
})
test('assembly uses only requested dependencies and tunes the scroll without changing weight', () => {
  for (const style of motifs) {
    const d = letters(assemble('Haven', style))
    assert.deepEqual(d.errors, [])
    assert.deepEqual(inspectKeys(d, d.keys), [])
    assert.deepEqual(d.review().findings, [])
    assert.ok(!d.keys.includes('g') && d.keys.includes('b'))
  }
  const s = assemble('Hamburgevons', 'split', { thick: 148, thin: 58 })
  assert.match(s, /scroll\(440,budget=/)
  const d = letters(s)
  assert.equal(d.settings.thick, 148)
  assert.equal(d.settings.thin, 58)
  assert.deepEqual(inspectKeys(d, d.keys), [])
  assert.deepEqual(d.review().findings, [])
  assert.throws(() => assemble('Hi', 'split'), /manually/)
  assert.throws(() => assemble('H', 'split', { typo: 124 }), /--set/)
})
