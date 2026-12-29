import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { letters, createLetterSession } from '../compose/letters.mjs'
import { parse } from '../compose/notation.mjs'
import { sourceForRecipe, program } from '../compose/foundation.mjs'
import { createFoundationSession } from '../compose/foundation-session.mjs'
import { dimensions, reviseExpression } from '../compose/part-options.mjs'
import { read } from '../compose/sources.mjs'
import { save } from '../scripts/letters.mjs'

const ink = (L, key) => L.outline(key)
const short = readFileSync('examples/foundations/short.letters', 'utf8')
const dir = (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'runery-fields-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

test('the positional names for editing match the entire agent guide', () => {
  const index = readFileSync('docs/drawing-parts.md', 'utf8') + readFileSync('docs/brush.md', 'utf8')
  const fields = [...index.matchAll(/^\| \x60(\w+)\((.*?)\)\x60 \|/gm)].map(([, name, signature]) => [
    name,
    signature,
  ])
  assert.deepEqual(Object.fromEntries(fields), dimensions)
  for (const [name, signature] of fields) {
    const keys = signature ? signature.split(',') : []
    if (!keys.length) continue
    const from = name + '(' + keys.map(() => 1).join(',') + ')'
    const patch =
      'with(' +
      keys
        .map((key, i) => key + '=' + (i + 3))
        .reverse()
        .join(',') +
      ')'
    assert.equal(reviseExpression(from, patch), name + '(' + keys.map((_, i) => i + 3).join(',') + ')')
  }
})

test('edit optional positions, call parameters and nested measurements before substitution', () => {
  assert.equal(
    reviseExpression('arch($span,join=.45)', 'with(height=$(max(x,502)),entry=.7)'),
    'arch($span,$(max(x,502)),join=.45,entry=.7)',
  )
  assert.equal(
    reviseExpression('post(0,$cap,head=none) +54', 'with(x1=12,y0=-3)'),
    'post(0,-3,12,$cap,head=none) +54',
  )
  assert.equal(reviseExpression('post(40,0,72,$cap)', 'with(y1=$x)'), 'post(40,0,72,$x)')
  assert.equal(reviseExpression('_bow fx +146', 'with(span=287)'), '_bow(span=287) fx +146')
  assert.equal(reviseExpression('beak()', 'with(side=left)'), 'beak(side=left)')
  const trial = parse(
    'R: leg=bend($(max(180,min(195,cap/3))),$cap,k=.62) pin 0,0 at 47,700\nreplace R.leg: with(k=.66,straight=$(max(thin,55)))',
  )
  assert.deepEqual(trial.errors, [])
  assert.equal(
    trial.source.get('R'),
    'leg=bend($(max(180,min(195,cap/3))),$cap,k=.66,straight=$(max(thin,55))) pin 0,0 at 47,700',
  )
})

test('the same small adjustment redraws identical ink from a recipe, a program or expanded source', async () => {
  for (const [name, values, id, fields, key] of [
    ['geometric', { legForm: 'curved' }, 'R.leg', 'run=215,k=.65', 'R'],
    ['geometric', { aForm: 'double' }, '_aArch.stroke', 'tip=428', 'a'],
    ['editorial', {}, '_fineArch.bend', 'k=.98', 'n'],
    ['editorial', {}, '_lowerPost.ink', 'lipPull=.78', 'h'],
    ['roman', {}, '_romanLowerN.head', 'drop=17', 'n'],
  ]) {
    const active = { name, values }
    const change = 'with(' + fields + ')'
    const updated = { ...active, parts: { [id]: change } }
    const starting = sourceForRecipe(active)
    const source = sourceForRecipe(updated)
    const original = letters(starting, { unspaced: true })
    const expected = letters(source, { unspaced: true })
    assert.deepEqual(expected.errors, [], id)
    assert.notEqual(ink(original, key), ink(expected, key), id)
    for (const text of [program(updated), starting + '\nreplace ' + id + ': ' + change + '\n']) {
      const L = letters(text, { unspaced: true })
      assert.deepEqual(L.errors, [], id)
      assert.equal(ink(L, key), ink(expected, key))
      assert.equal(L.extract(id), expected.extract(id))
    }
  }
})

test('partial overrides stay small and track changes to unedited dimensions', async (t) => {
  const folder = dir(t)
  const draw = createLetterSession()
  await save(folder, 'base', 'foundation geometric legForm=curved')
  const start = draw(folder, { unspaced: true })
  await save(folder, 'tune', 'replace R.leg: with(k=.65,overlap=13)')
  const now = draw(folder, { unspaced: true })
  assert.equal(now.report.reused, start.keys.length - 1)
  assert.match(now.extract('R.leg'), /bend\(203,\$pBar,overlap=13,k=\.65\) pin/)
  await save(folder, 'edit', 'replace R.leg: with(k=.67) # latest')
  await save(folder, 'base', 'foundation geometric legForm=curved width=.83')
  const small = read(folder).text
  assert.ok(small.includes('replace R.leg: with(k=.67,overlap=13) # latest'))
  assert.ok(!small.includes('bend('))
  await assert.rejects(save(folder, 'base', 'foundation geometric legForm=straight'))
  assert.equal(read(folder).text, small)
  const after = draw(folder, { unspaced: true })
  assert.doesNotMatch(after.extract('R.leg'), /bend\(203,/)
  assert.match(after.extract('R.leg'), /,\$pBar,overlap=13,k=\.67\) pin 0,0 at &bowl\[waist\]/)
  const editor = createFoundationSession({ name: 'geometric', values: { legForm: 'curved' } })
  editor.replace('R.leg', 'with(k=.65,overlap=13)')
  editor.replace('R.leg', 'with(k=.67)')
  editor.set({ width: 0.83 })
  assert.equal(ink((await editor.render()).drawing, 'R'), ink(after, 'R'))
  editor.undo()
  editor.undo()
  assert.equal(ink((await editor.render()).drawing, 'R'), ink(now, 'R'))
  await save(folder, 'clear', 'replace R.leg: default')
  assert.doesNotMatch(read(folder).text, /replace/)
})

test('changing a hand-drawn replacement keeps its live formula and named pin', async (t) => {
  const folder = dir(t)
  await save(folder, 'study', short)
  await save(folder, 'other', 'replace R.leg: with(k=.655)')
  assert.match(read(folder).text, /bend\(\$\(230\*w\),\$pBar,overlap=14,k=\.655\) pin 0,0 at &bowl\[waist\]/)
  await save(folder, 'other', 'replace R.leg: with(run=$(max(225,240*w)))')
  await save(folder, 'width', 'let w=1.1')
  const L = letters(folder, { unspaced: true })
  assert.deepEqual(L.errors, [])
  assert.match(L.extract('R.leg'), /bend\(\$\(max\(225,240\*w\)\),\$pBar,overlap=14,k=\.655\)/)
})

test('bad edits never displace the working drawing', async (t) => {
  const folder = dir(t)
  await save(folder, 'study', short)
  const before = read(folder).text
  for (const fields of [
    'with()',
    'with(k=)',
    'with(.61)',
    'with(k=.6,k=.61)',
    'with(k=$(max(1,2))',
    'with(k=4)',
    'with(missing=23)',
    'with(run=oops)',
    'with(run=$who)',
    'with(k=.67) +0',
    'with(k=.61); test',
  ]) {
    await assert.rejects(save(folder, 'other', 'replace R.leg: ' + fields), undefined, fields)
    assert.equal(read(folder).text, before, fields)
  }
  await save(folder, 'orig', 'Z: line=0,0 240,240')
  await assert.rejects(save(folder, 'other', 'replace Z.line: with(k=.4)'), /construction/)
  assert.equal(letters(folder, { unspaced: true }).extract('Z.line'), 'replace Z.line: 0,0 240,240\n')
})
