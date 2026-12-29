import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { namedParts, sourceForRecipe, registry } from '../compose/foundation.mjs'
import { editField, partialFields, reviseExpression } from '../compose/part-options.mjs'

const draw = (s) => letters(s, { unspaced: true })
test('fields report the active shape, live measurements, choices and default bounds', () => {
  const L = draw('foundation geometric legForm=curved')
  assert.deepEqual(L.errors, [])
  const before = L.outline('R')
  const result = L.fields('R.leg')
  assert.equal(result.kind, 'bend')
  assert.equal(result.fields.drop.source, '$pBar')
  assert.equal(result.fields.drop.value, L.values.pBar)
  assert.deepEqual(result.fields.k, { value: 0.631, min: 0.34, max: 0.78 })
  assert.deepEqual(result.fields.turn.choices, ['down', 'out'])
  assert.equal(result.fields.lip, undefined)
  assert.equal(result.fields.cup, undefined)
  assert.ok(!Object.hasOwn(result.fields, 'tension'))
  assert.match(result.expression, /pin 0,0 at &bowl\[waist\]/)
  assert.equal(before, L.outline('R'))
  assert.deepEqual(draw('foundation geometric').fields('R.leg').fields, {})
  assert.throws(() => L.fields('R.none'), /No named clause/)
  assert.throws(() => L.fields('R'), /Choose one part/)
})

test('inspect a nested piece in its own scope or as called, without stale results', () => {
  const src =
    'let span=80\n_limb: params width=$span height=$(width*2); shaft=post(0,$height)\nH: bar=_limb(width=$(span+10)) cw'
  const session = createLetterSession()
  for (const span of [80, 112, 61, 80]) {
    const L = session(src, { unspaced: true, values: { span } })
    assert.deepEqual(L.errors, [])
    assert.equal(L.fields('_limb.shaft').fields.y1.value, 2 * span)
    const { fields, kind } = L.fields('H.bar')
    assert.equal(kind, '_limb')
    assert.deepEqual(fields.width, { value: span + 10, source: '$(span+10)' })
    assert.equal(fields.height.value, 2 * (span + 10))
  }
})

test('a project can edit and restore one override without dropping other formulas or pins', () => {
  let edit
  assert.deepEqual(partialFields(edit), {})
  edit = editField(edit, 'k', 0.7)
  edit = editField(edit, 'run', '$(max(210,cap/3))')
  edit = editField(edit, 'k', 0.66)
  assert.equal(edit, 'with(k=0.66,run=$(max(210,cap/3)))')
  assert.deepEqual(partialFields(edit), { k: '0.66', run: '$(max(210,cap/3))' })
  assert.equal(
    reviseExpression('bend(203,$pBar) pin 0,0 at &bowl[waist]', edit),
    'bend($(max(210,cap/3)),$pBar,k=0.66) pin 0,0 at &bowl[waist]',
  )
  edit = editField(edit, 'run')
  assert.equal(edit, 'with(k=0.66)')
  assert.equal(editField(edit, 'k'), undefined)
  assert.equal(partialFields('post(0,400)'), undefined)
  assert.throws(() => editField('post(0,400)', 'k', 0.6), /complete replacement/)
  for (const value of ['5,k=9', '1; fill', '5,8', '(1', '8)', ''])
    assert.throws(() => editField(edit, 'k', value))
})

test('all foundation programs can inspect every named top-level call without editing the source', () => {
  for (const name of Object.keys(registry)) {
    const source = sourceForRecipe({ name })
    const L = draw(source)
    assert.deepEqual(L.errors, [])
    const ids = Object.keys(namedParts(source))
    assert.ok(ids.length > 50)
    let count = 0
    for (const id of ids) {
      const { fields } = L.fields(id)
      if (Object.keys(fields).length) count++
      for (const [k, spec] of Object.entries(fields)) {
        assert.notEqual(k, 'undefined', id)
        assert.ok(spec.choices?.includes(spec.value) || Number.isFinite(spec.value), id + '.' + k)
      }
    }
    assert.ok(count > 30, name)
  }
})
test('the links command returns agent-readable fields for one part', () => {
  const command = (...args) =>
    execFileSync(
      process.execPath,
      ['runery.mjs', 'links', 'examples/foundations/short.letters', 'R.leg', 'fields', ...args],
      { encoding: 'utf8' },
    )
  const human = command()
  assert.match(human, /R\.leg · bend/)
  assert.match(human, /k=0\.631/)
  assert.match(human, /replace R\.leg: with\(name=value\)/)
  const json = JSON.parse(command('--json'))
  assert.equal(json.fields.run.source, '$(230*w)')
  assert.equal(json.fields.run.value, 207)
  assert.equal(json.fields.k.value, 0.631)
})
