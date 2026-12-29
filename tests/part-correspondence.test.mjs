import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

const compare = (...texts) => partCorrespondence(texts.map((source, i) => ({ at: { step: i }, source })))
const has = (report, stage, rule) => report.findings.find((f) => f.stage === stage && f.rule === rule)

test('named parts survive width changes across six real foundations', () => {
  for (const name of ['geometric', 'roman', 'editorial', 'mono', 'humanist', 'oldstyle']) {
    const samples = [0.96, 1, 1.04].map((width) => ({
      at: { width },
      source: 'foundation ' + name + ' width=' + width,
    }))
    const report = partCorrespondence(samples, { only: 'oI' })
    assert.deepEqual(report.findings, [], name)
    assert.equal(report.ok, true)
    assert.deepEqual(
      report.samples,
      samples.map(({ at }) => at),
    )
    assert.deepEqual(report.keys, ['o', 'I'])
  }
})

test('report the actual changed owner, edge and interval in a nested borrower', () => {
  const sample = (width, side) => ({
    at: { width },
    values: { width },
    source: [
      'let width=70',
      '_leg: face=path M0 0 L$width 0 ' + side + ' L0 190 Z',
      '_structure: stem=_leg; foot=path M-20 0L110 0L110 32L-20 32Z',
      'R: body=_structure',
    ].join('\n'),
  })
  const line = 'L$width 190'
  const report = partCorrespondence([sample(70, line), sample(84, line), sample(96, 'C96 64 96 128 96 190')])
  assert.equal(report.ok, false)
  assert.equal(report.findings.length, 1)
  const f = has(report, 'part', 'edge_kind')
  assert.deepEqual([f.key, f.part, f.owner, f.index], ['R', 'body', '_leg.face', 0])
  assert.deepEqual([f.sample, f.from, f.to], [2, { width: 84 }, { width: 96 }])
  assert.deepEqual([f.contour, f.edge, f.point, f.before, f.after], [0, 1, [96, 0], 'line', 'cubic'])
  assert.equal(report.notes.length, 0)
})

test('a changed merge can introduce edge splits without changing the authored parts', () => {
  const source = [
    'let footLift=0',
    'R: stem=path M0 0L90 0L90 240L0 240Z; foot=path M60 0L180 0L180 40L60 40Z +0,$footLift',
  ].join('\n')
  const a = letters(source, { unspaced: true, cache: false })
  const report = partCorrespondence([{ source: a }, { source, values: { footLift: 10 } }])
  assert.deepEqual(report.findings, [])
  assert.equal(report.ok, true)
  assert.equal(report.notes.length, 1)
  const [split] = report.notes
  assert.deepEqual(
    [split.key, split.stage, split.rule, split.before, split.after],
    ['R', 'ink', 'edge_count', 6, 8],
  )
})

test('a lost counter is a real finished topology change even with matching native layers', () => {
  const source = (dx) =>
    'O: block=path M0 0L160 0L160 220L0 220Z; eye=cut path M40 40L120 40L120 180L40 180Z +' + dx + ',0'
  const report = compare(source(0), source(60))
  const f = has(report, 'ink', 'contour_count')
  assert.deepEqual([f.before, f.after], [2, 1])
  assert.ok(report.findings.every((q) => q.stage === 'ink'))
  assert.equal(report.ok, false)
})

test('anonymous starts, direction, missing and reordered parts and cuts remain observable', () => {
  const path = 'path M0 0L100 0L100 200L0 200Z'
  const eye = 'path M30 50L70 50L70 150L30 150Z'
  const base = 'I: ' + path
  const shifted = compare(base, 'I: path M0 200L0 0L100 0L100 200Z')
  assert.equal(has(shifted, 'part', 'contour_start').owner, 'I.part')
  assert.ok(has(compare(base, 'I: path M0 0L0 200L100 200L100 0Z'), 'part', 'winding'))
  const named = 'I: solid=' + path + '; inner=' + eye
  assert.equal(has(compare(named, 'I: solid=' + path), 'part', 'part_removed').owner, 'I.inner')
  assert.ok(has(compare(named, 'I: inner=' + eye + '; solid=' + path), 'part', 'part_order'))
  assert.ok(has(compare(named, 'I: solid=' + path + '; inner=cut ' + eye), 'part', 'part_polarity'))
})

test('separate one skeleton from discrete choices even if geometry alone cannot disambiguate them', () => {
  const call = (form) => '_mark: params form=left|right; shape=dot(60)\ni: head=_mark(form=' + form + ')'
  const f = has(compare(call('left'), call('right')), 'part', 'part_choice')
  assert.deepEqual([f.owner, f.field, f.before, f.after], ['i.head', 'form', 'left', 'right'])
  const options = compare('I: dot(100,form=square)', 'I: dot(100,form=diamond)')
  assert.equal(has(options, 'part', 'part_choice').field, 'form')
  const changed = partCorrespondence(
    ['single', 'double'].map((aForm) => ({
      source: 'foundation roman aForm=' + aForm,
    })),
    { only: 'a' },
  )
  assert.equal(has(changed, 'source', 'construction_choice').field, 'aForm')
})

test('malformed or empty input and missing glyphs never count as successful comparisons', () => {
  assert.throws(() => partCorrespondence([]), /two drawing samples/)
  const report = compare('I: post(0,700)', 'I: _notDrawn', 'I: dot(75)')
  assert.equal(report.findings.length, 1)
  assert.equal(has(report, 'source', 'invalid_source').sample, 1)
  assert.ok(has(compare('I: post(0,700)', 'X: dot(75)'), 'source', 'missing_glyph'))
  assert.ok(has(compare('I: post(0,700)', ''), 'source', 'empty_drawing'))
  assert.equal(
    partCorrespondence([{ source: 'I: post(0,700)' }, { source: 'I: post(0,650)' }], { only: 'R' }).ok,
    false,
  )
  assert.ok(has(compare('I: post(0,700)', 'malformed text'), 'source', 'invalid_source'))
})

test('a new island cannot disguise a lost counter at the same contour count', () => {
  const source = (dx) =>
    [
      'O: outer=path M0 0L140 0L140 200L0 200Z',
      'eye=cut path M40 40L100 40L100 160L40 160Z +' + dx + ',0',
      'mark=path M4 50L18 50L18 120L4 120Z +' + dx + ',0',
    ].join('; ')
  const report = compare(source(0), source(200))
  const f = has(report, 'ink', 'winding')
  assert.deepEqual([f.before.bodies, f.before.counters, f.after.bodies, f.after.counters], [1, 1, 2, 0])
  assert.equal(report.notes.length, 0)
})

test('parameter defaults and selective borrowing preserve the active construction', () => {
  const source = (form, other) =>
    [
      '_core: params side=west|east; top=dot(80); unused=dot(40,form=' + other + ')',
      'I: body=_core' + form,
    ].join('\n')
  const changed = compare(source('', 'square'), source('(side=east)', 'square'))
  const choice = has(changed, 'part', 'part_choice')
  assert.deepEqual(
    [choice.owner, choice.field, choice.before, choice.after],
    ['I.body', 'side', 'west', 'east'],
  )
  const select = (other) => source('', other).replace('I: body=_core', 'I: body=_core.top')
  assert.equal(compare(select('round'), select('diamond')).ok, true)
})

test('unrelated foundations get a single diagnostic instead of spurious differences for every glyph', () => {
  const changed = partCorrespondence(
    ['geometric', 'roman'].map((name) => ({ source: 'foundation ' + name })),
    { only: 'rIo' },
  )
  assert.equal(changed.findings.length, 1)
  assert.equal(has(changed, 'source', 'construction_choice').field, 'foundation')
})

test('a replacement by a flattened path changes the construction even if its edges match', () => {
  const L = letters('I: shaft=post(0,700)', { unspaced: true, cache: false })
  const flat = 'I: shaft=path ' + L.layers('I')[0].path
  const f = has(compare(L, flat), 'part', 'part_choice')
  assert.deepEqual([f.owner, f.before, f.after], ['I.shaft', 'post', 'path'])
})
