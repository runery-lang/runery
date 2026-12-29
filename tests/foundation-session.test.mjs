import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { recipe, registry, renderRecipe, parameters } from 'runery-lang/foundation'
import { createFoundationSession } from 'runery-lang/foundation-session'
import { geometric } from '../compose/geometric.mjs'

const preset = 'examples/foundations/custom-leg.json'
const design = JSON.parse(readFileSync(preset, 'utf8'))
const signature = (drawing) =>
  drawing.keys.map((k) => {
    const g = drawing.font.get(k)
    return [k, g.advance, ...g.layers.map((layer) => layer.d)]
  })
test('a local leg follows the live bowl, with reversible edits and exact spacing on replay', async () => {
  const editor = createFoundationSession(design)
  const before = await editor.render()
  editor.lock('width')
  assert.throws(() => editor.set({ width: 0.8 }), /locked/)
  editor.set({ xHeight: 515, capHeight: 720, weight: 92 })
  const after = await editor.render()
  assert.match(after.source, /R: P; leg=&bowl\[waist\] 475,0 e=flat/)
  assert.notEqual(after.drawing.font.get('R').layers[0].d, before.drawing.font.get('R').layers[0].d)
  assert.equal(editor.undo(), true)
  assert.deepEqual(editor.snapshot(), before.recipe)
  editor.redo()
  const loaded = await createFoundationSession(JSON.parse(JSON.stringify(editor.snapshot()))).render()
  assert.deepEqual(signature(loaded.drawing), signature(after.drawing))
  assert.deepEqual([...loaded.drawing.font.pairs], [...after.drawing.font.pairs])
  editor.replace('R.leg', null)
  assert.doesNotMatch((await editor.render()).source, /475,0 e=flat/)
  assert.equal(editor.redo(), false)
  editor.replace('R.leg', design.parts['R.leg'])
  assert.equal((await editor.render()).source, after.source)
})
test('schema and recipes reject unknown controls, invalid forms and missing or multi-line overrides', async () => {
  assert.throws(() => recipe({ ...design, version: 999 }), /version/)
  assert.throws(() => recipe({ ...design, values: { aForm: 'triple' } }), /single/)
  assert.throws(() => recipe({ ...design, parts: { 'R.leg': 'P; H' } }), /one drawing/)
  await assert.rejects(renderRecipe({ ...design, parts: { 'R.lge': 'P' } }), /R.lge/)
  assert.equal(parameters('editorial', { xHeight: 515 }).xHeight, 515)
  assert.throws(() => parameters('editorial', { xHieght: 515 }), /Unknown/)
  const test = spawnSync(process.execPath, ['runery.mjs', 'foundation', '--schema', '--json'], {
    encoding: 'utf8',
  })
  assert.deepEqual(JSON.parse(test.stdout), registry)
})
test('CLI reopens a preset and a legacy drawing without pinning generated rows', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'runery-recipe-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const run = (...args) => {
    const r = spawnSync(process.execPath, ['runery.mjs', 'foundation', folder, ...args, '--json'], {
      encoding: 'utf8',
    })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    return JSON.parse(r.stdout)
  }
  const values = { width: 1, weight: 86, bar: 325, serif: 0, cup: 0, slant: 0 }
  const path = join(folder, 'foundation.letters')
  writeFileSync(
    path,
    '# Runery foundation v1 ' +
      JSON.stringify({ name: 'geometric', values }) +
      '\n' +
      geometric(values, { legacy: true }),
  )
  const updated = run('--preset', preset, '--set', 'aForm=single')
  assert.deepEqual(updated.pinned, [])
  assert.equal(updated.values.aForm, 'single')
  const reopened = run('--set', 'weight=94,aForm=double')
  assert.deepEqual(reopened.pinned, [])
  assert.deepEqual(reopened.recipe.parts, design.parts)
  assert.match(readFileSync(path, 'utf8'), /leg=&bowl\[waist\] 475,0 e=flat/)
})

test('moving the x-height reuses untouched capitals and keeps cold spacing', async () => {
  const session = createFoundationSession({ name: 'geometric', values: { slant: 8 } })
  await session.render()
  session.set({ xHeight: 525 })
  const warm = await session.render()
  const cold = await createFoundationSession(warm.recipe).render()
  assert.ok(warm.drawing.report.reused >= 26)
  assert.deepEqual(signature(warm.drawing), signature(cold.drawing))
  assert.deepEqual(warm.drawing.font.pairs, cold.drawing.font.pairs)
})

test('shared posts can be selected, overridden once, and restored without losing the family', async () => {
  const { namedParts } = await import('runery-lang/foundation')
  const s = createFoundationSession({ name: 'geometric' })
  const before = await s.render()
  const parts = namedParts(before.source)
  assert.ok(parts['G.bowl'])
  assert.ok(parts['R.leg'])
  assert.equal(parts['_cap.post'], '_post')
  assert.equal(parts['_post.ink'], '0,$low 0,$high')
  s.replace('_cap.post', '0,0 0,707')
  const after = await s.render()
  for (const key of 'HI') assert.equal(after.drawing.raw.get(key).bounds.top, 707)
  s.set({ xHeight: 540 })
  s.replace('_cap.post', null)
  const restored = await s.render()
  for (const key of 'HI') assert.equal(restored.drawing.raw.get(key).bounds.top, 700)
})

test('condensed ogonek stays connected without a tangent break', async () => {
  const { characters } = await import('runery-lang/letters')
  const { inspect } = await import('../dist/index.js')
  const { ops } = await import('../scripts/runtime.mjs')
  const source = await renderRecipe({
    name: 'geometric',
    values: { width: 0.78, weight: 104, xHeight: 460, capHeight: 660, contrast: 0, aperture: -15 },
  })
  const g = characters(source, 'ę').font.get('ę')
  const r = inspect('ę', g, { ops })
  assert.equal(r.bodies, 1)
  assert.equal(r.counters, 1)
  assert.deepEqual(
    r.findings.filter((f) => f.severity !== 'note'),
    [],
  )
})

test('generator upgrade refreshes only managed rows and preserves a hand-edited row and named part', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'runery-upgrade-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'foundation.letters')
  const old = recipe({ ...design, values: { serif: 53, width: 0.8 } })
  const previous = await renderRecipe(old, { previous: true })
  const manual = 'Z: H'
  writeFileSync(
    path,
    '# Runery foundation v1 ' + JSON.stringify(old) + '\n' + previous.replace(/^Z:.*$/m, manual),
  )
  const result = spawnSync(process.execPath, ['runery.mjs', 'foundation', folder, '--json'], {
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.migrated, true)
  assert.deepEqual(report.pinned, ['Z'])
  assert.deepEqual(report.recipe.parts, old.parts)
  const text = readFileSync(path, 'utf8')
  assert.ok(text.includes(manual))
  assert.ok(text.includes((await renderRecipe(old)).match(/^r:.*$/m)[0]))
  assert.match(text, /"generator":6/)
})

for (const name of ['roman', 'geometric'])
  test(name + ' upgrades generator 3 joins and keeps a manually drawn letter', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'runery-upgrade3-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const old = recipe({ name, values: name === 'roman' ? {} : { serif: 48 } })
    const path = join(dir, 'foundation.letters')
    const text = await renderRecipe(old, { beforeShoulders: true })
    const current = await renderRecipe(old)
    const row = (s) => s.match(/^n:.*$/m)[0]
    assert.notEqual(row(text), row(current))
    writeFileSync(
      path,
      '# Runery foundation v1 ' +
        JSON.stringify({ ...old, generator: 3 }) +
        '\n' +
        text.replace(/^Z:.*$/m, 'Z: H'),
    )
    for (const migrated of [true, false]) {
      const r = spawnSync(process.execPath, ['runery.mjs', 'foundation', dir, '--json'], { encoding: 'utf8' })
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const report = JSON.parse(r.stdout)
      assert.equal(report.migrated, migrated)
      assert.deepEqual(report.pinned, ['Z'])
      assert.equal(row(readFileSync(path, 'utf8')), row(current))
    }
  })

test('generator 4 migrates bowls and figures and preserves manual overrides on rerun', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'runery-upgrade4-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const old = recipe({ name: 'geometric', values: { aForm: 'double' } })
  const path = join(dir, 'foundation.letters')
  const original = await renderRecipe(old, { beforeAnatomy: true })
  const current = await renderRecipe(old)
  const row = (s, key) => s.split('\n').find((line) => line.startsWith(key + ': '))
  writeFileSync(
    path,
    '# Runery foundation v1 ' +
      JSON.stringify({ ...old, generator: 4 }) +
      '\n' +
      original.replace(/^Z:.*$/m, 'Z: H'),
  )
  for (const migrated of [true, false]) {
    const r = spawnSync(process.execPath, ['runery.mjs', 'foundation', dir, '--json'], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stdout + r.stderr)
    const report = JSON.parse(r.stdout)
    assert.equal(report.migrated, migrated)
    assert.deepEqual(report.pinned, ['Z'])
    const text = readFileSync(path, 'utf8')
    for (const key of 'abdpq5') {
      assert.notEqual(row(original, key), row(current, key))
      assert.equal(row(text, key), row(current, key))
    }
  }
})
