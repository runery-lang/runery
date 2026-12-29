import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letters } from '../compose/letters.mjs'
import { registry } from '../compose/foundation.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { partCorrespondence } from '../compose/part-correspondence.mjs'

function source(name, settings = {}, edits = '') {
  return (
    'foundation ' +
    name +
    ' ' +
    Object.entries(settings)
      .map((a) => a.join('='))
      .join(' ') +
    '\n' +
    edits
  )
}
function draw(text, only = 'g') {
  const L = letters(text, { only, unspaced: true, cache: false })
  assert.deepEqual(L.errors, [], text)
  return L
}
const clean = (text) => {
  const L = draw(text)
  assert.deepEqual(inspectKeys(L, L.keys), [], text)
  return L
}
const axes = ['gEyeHeight', 'gLoopWidth', 'gLoopWeight', 'gLinkWeight', 'earLength', 'earLift']
for (const name of ['roman', 'editorial']) {
  const fields = registry[name]
  const limits =
    'width stem hair slant xHeight descender roundness gEyeHeight gLinkWeight gLoopWidth gLoopWeight earLength earLift'.split(
      ' ',
    )
  const sample = (high) =>
    Object.fromEntries(limits.map((key) => [key, fields[key][high.includes(key) ? 'max' : 'min']]))
  test(name + ' keeps the ear apart from its bowl even at the narrowest and lowest settings', () => {
    clean(source(name, sample([])))
    for (const reach of [0.4, 0.55]) {
      const damaged = draw(source(name, {}, 'replace g.body: with(reach=' + reach + ')\n'))
      assert.deepEqual(
        inspectKeys(damaged, ['g']).map((f) => f.rule),
        ['crowded_ear'],
      )
    }
  })
  for (const [label, high] of [
    ['a tall gap', ['xHeight']],
    ['a wide loop under a tall bowl', ['stem', 'gEyeHeight', 'gLinkWeight', 'gLoopWidth']],
    ['a heavy sloping join', ['slant', 'width', 'roundness', 'gLinkWeight']],
    ['a low ear at maximum reach', ['slant', 'width', 'earLength']],
    ['a deep narrow loop', ['xHeight', 'slant', 'gEyeHeight', 'descender', 'gLinkWeight']],
    ['a heavy lower counter', ['stem', 'slant', 'descender', 'gLoopWeight']],
    ['a wide, tall gap', ['xHeight', 'width']],
  ])
    test(name + ' g link clears ' + label, () => clean(source(name, sample(high))))
  test(name + ' exposes three ear shapes and continuous measurements on editable layers', () => {
    const original = clean(source(name))
    assert.deepEqual(original.affected(['_ear']), ['_twoStorey', 'g'])
    const parts = (L) => L.layers('g').map((row) => row.path)
    assert.deepEqual(
      original.layers('g').map((l) => l.from),
      ['_twoStorey.bowl', '_lowerLoop.ink', '_ear.stroke'],
    )
    assert.deepEqual(Object.keys(original.fields('g.body').fields), [
      'wd',
      'height',
      'span',
      'pressure',
      'bridge',
      'reach',
      'lift',
    ])
    const ears = new Set()
    for (const earForm of fields.earForm.choices) {
      const ink = parts(clean(source(name, { earForm })))
      assert.deepEqual(ink.slice(0, 2), parts(original).slice(0, 2))
      ears.add(ink[2])
    }
    assert.equal(ears.size, 3)
    const edited = clean(source(name, {}, 'replace g.body: with(reach=1.2,lift=7)\n'))
    assert.deepEqual(parts(edited), parts(clean(source(name, { earLength: 1.2, earLift: 7 }))))
    assert.deepEqual(parts(original), parts(clean(original.extract('g'))))
    const onlySingle = parts(clean(source(name, { gForm: 'single' })))
    for (const key of [...axes, 'earForm']) {
      const f = fields[key]
      assert.equal(f.dependsOn, 'gForm')
      assert.equal(f.when, 'double')
      const value = f.choices?.at(-1) ?? f.max
      assert.deepEqual(parts(clean(source(name, { gForm: 'single', [key]: value }))), onlySingle)
    }
  })
  test(name + ' g retains corresponding curves for each continuous control', () => {
    for (const key of [...axes, 'width', 'stem', 'xHeight', 'descender', 'slant']) {
      const field = fields[key]
      const samples = [field.min, field.default, field.max].map((v) => ({
        at: { [key]: v },
        source: source(name, { [key]: v }),
      }))
      const outlines = samples.map((s) =>
        clean(s.source)
          .layers('g')
          .map((row) => row.path)
          .join(' '),
      )
      if (key !== 'slant') assert.equal(new Set(outlines).size, 3, key)
      const report = partCorrespondence(samples, { only: 'g' })
      assert.deepEqual(report.findings, [], key)
      assert.deepEqual(report.notes, [], key)
    }
  })
}
