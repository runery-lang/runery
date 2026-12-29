import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { family, range, rect } from 'runery-lang'
import { studioModel } from '../compose/studio.mjs'
import { loadProject, variableDesign } from '../scripts/studio.mjs'
import { inspectVariable } from 'runery-lang/variable'
import { letters } from 'runery-lang/letters'
import { save } from '../scripts/letters.mjs'
import { registry, sourceForRecipe } from 'runery-lang/foundation'
import { foundationNames, foundationId } from '../compose/foundation-names.mjs'
import { directions } from '../compose/directions.mjs'
import { inspectKeys } from '../compose/inspect-keys.mjs'
import { bases } from '../compose/latin.mjs'
import portico from '../examples/portico.mjs'

const text = `# @control melt {"min":40,"max":120,"step":2,"label":"Melt","group":"Movement"}
let melt=80
let end=$(melt*2)
_bar: path M0 0 H$melt V700 H0 Z
I: _bar
L: _bar; foot=path M0 0 H$end V60 H0 Z
`
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'Runery editor '))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
test('a local control reaches nested parts and derived letters without changing a sibling', () => {
  const f = family('Local', { melt: range(60, 40, 120) })
  const post = f.part('post', (p) => rect(0, 0, p.melt, 700))
  f.letter('I', () => post(), 40)
  f.letter('l', () => post(), 40)
  f.glyph('Í', () => f.get('I'))
  const original = f.get('l')
  f.bindGlyph('I', { melt: 70 })
  assert.equal(f.get('Í').advance, 150)
  assert.equal(f.get('l'), original)
  f.set({ melt: 90 })
  assert.equal(f.get('I').advance, 150)
  assert.equal(f.get('l').advance, 170)
  assert.throws(() => f.bindGlyph('I', { melt: 500 }))
  assert.equal(f.get('I').advance, 150)
  f.bindGlyph('I', {})
  assert.equal(f.get('Í').advance, 170)
})
test('notation exposes only chosen inputs, preserves formulas and rejects invalid declarations', async (t) => {
  const model = studioModel({ text })
  assert.deepEqual(Object.keys(model.schema), ['melt'])
  assert.equal(model.schema.melt.label, 'Melt')
  const a = model.preview({})
  const b = model.preview({ values: { melt: 96 }, pins: { I: { melt: 80 } } })
  assert.equal(a.glyphs.I.d, b.glyphs.I.d)
  assert.notEqual(a.glyphs.L.d, b.glyphs.L.d)
  const source = model.source({ melt: 96 })
  assert.match(source, /let end=\$\(melt\*2\)/)
  assert.equal(studioModel({ text: source }).defaults.melt, 96)
  assert.throws(() => model.preview({ values: { melt: 121 } }))
  assert.throws(() => studioModel({ text: text.replace('melt=80', 'melt=130') }))
  const dir = temp(t)
  await save(dir, 'main', text)
  await save(dir, 'main', '# @control melt {"min":10,"max":100}')
  await assert.rejects(save(dir, 'main', 'let melt=130'), /Control/)
  assert.equal(studioModel({ text: readFileSync(join(dir, 'main.letters'), 'utf8') }).schema.melt.min, 10)
})
test('a linked project keeps edits while its original drawing evolves', async (t) => {
  const dir = temp(t)
  const file = join(dir, 'source.letters'),
    project = join(dir, 'cut.runery.json')
  writeFileSync(file, text)
  writeFileSync(
    project,
    JSON.stringify({
      format: 'runery-studio/1',
      source: 'source.letters',
      values: { melt: 70 },
      pins: { I: { melt: 50 } },
    }),
  )
  const expected = await loadProject(project)
  assert.equal(expected.font.get('I').bounds.right - expected.font.get('I').bounds.left, 50)
  assert.equal(readFileSync(file, 'utf8'), text)
  writeFileSync(file, text.replace('V700', 'V680'))
  assert.equal((await loadProject(project)).font.get('I').bounds.top, 680)
  const result = spawnSync(process.execPath, ['runery.mjs', 'check', project, '--strict', '--json'], {
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})
test('a continuous parameter can drive an OpenType axis after compatibility checks', () => {
  const model = studioModel(portico)
  const plan = variableDesign(model, { values: model.defaults }, 'reach=SREF')
  assert.equal(inspectVariable(plan).ok, true)
  assert.notEqual(plan.draw({ SREF: 42 }).get('H').advance, plan.draw({ SREF: 82 }).get('H').advance)
  assert.throws(() => variableDesign(model, { values: model.defaults }, 'reach=bad'))
})
test('all Studio examples expose their own control labels and ranges', () => {
  for (const name of Object.keys(registry)) {
    const model = studioModel({text:'foundation '+name+'\n'})
    assert.deepEqual(Object.keys(model.defaults), Object.keys(registry[name]))
    for (const field of Object.values(model.schema)) assert.ok(field.label && field.group)
  }
})
test('Annesley has descending figures and linked book proportions, and legacy projects still open', () => {
  assert.ok(Object.keys(registry).includes('octavo'))
  assert.ok(!Object.keys(registry).includes('oldstyle'))
  assert.deepEqual(letters('foundation oldstyle\n').errors, [])
  const book = studioModel({ text: 'foundation octavo\n' })
  const normal = book.design()
  const lining = book.design({ values: { figureForm: 'lining' } })
  assert.ok(normal.font.get('3').bounds.bottom < -140)
  assert.ok(lining.font.get('3').bounds.bottom > -20)
  assert.ok(normal.font.get('0').bounds.top < normal.font.get('6').bounds.top - 100)
  // Optical fitting can move a sidebearing. The actual capital must keep the same contour.
  assert.deepEqual(
    normal.raw.get('H').layers.map((l) => l.d),
    lining.raw.get('H').layers.map((l) => l.d),
  )
  for (const [key, value] of [
    ['width', 1.24],
    ['xHeight', 400],
    ['figureWidth', 0.84],
    ['figureWidth', 1.1],
  ]) {
    const L = book.design({ values: { [key]: value } })
    assert.deepEqual(
      inspectKeys(L, ['1', '7']).filter((f) => f.severity !== 'note'),
      [],
      key,
    )
  }
  for (const [label, values] of [['Book', {}], ...directions.octavo]) {
    const L = letters(sourceForRecipe({ name: 'octavo', values }))
    assert.deepEqual([...L.errors, ...L.missing(bases)], [], label)
    assert.deepEqual(
      inspectKeys(L, L.keys).filter((f) => f.severity !== 'note'),
      [],
      label,
    )
  }
})

test('a linked foundation formula remains editable even when its input shares the control name', () => {
  const source =
    '# @control width {"min":0.8,"max":1.1}\nlet width=1\nfoundation geometric width=$width serif=$(width * 42)\n'
  const model = studioModel({ text: source })
  const saved = model.source({ ...model.defaults, width: 0.93 })
  assert.match(saved, /let width=0.93/)
  assert.match(saved, /width=\$width serif=\$\(width\*42\)/)
  assert.deepEqual(letters(saved).errors, [])
  assert.notEqual(model.preview({}).glyphs.H.d, model.preview({ values: { width: 0.93 } }).glyphs.H.d)
})

test('Austen names resolve to the same constructions and keep existing project IDs', () => {
  assert.deepEqual(Object.keys(foundationNames).sort(), Object.keys(registry).sort())
  assert.deepEqual(Object.values(foundationNames).sort(), [
    'Annesley', 'Ferrars', 'Harville', 'Musgrove', 'Tilney', 'Woodhouse', 'Yates', 'Younge',
  ])
  for (const [id, name] of Object.entries(foundationNames)) {
    assert.equal(foundationId(name.toLowerCase()), id)
    assert.equal(foundationId(id), id)
    const drawing = letters('foundation ' + name + '\n')
    assert.deepEqual(drawing.errors, [])
    assert.equal(drawing.source.foundation.name, id)
    assert.equal(drawing.font.name, name)
    assert.equal(sourceForRecipe({ name }), sourceForRecipe({ name: id }))
  }
})
