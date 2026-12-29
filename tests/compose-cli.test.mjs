import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { sketchFile } from './fixtures/sketch.js'
import { recipes, workerEnd } from './fixtures/recipes.js'
import * as CF from '../compose/draw.mjs'
import { repairGlyph } from '../compose/index.mjs'
import { loadDesign } from './fixtures/geometry.mjs'
import { ops } from '../scripts/runtime.mjs'

test('independent partial group, shared control change, strict export and no overwrite on failure', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'counterform-program-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const out = join(temp, 'Program.otf'),
    design = join(temp, 'design.mjs')
  const call = (verb, args = [], status = 0) => {
    const run = spawnSync(process.execPath, ['compose/cli.mjs', verb, design, ...args, '--json'], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf8',
    })
    assert.equal(run.status, status, run.stdout + run.stderr)
    return JSON.parse(run.stdout)
  }
  writeFileSync(
    design,
    "export default {name:'Modular',keys:'IO',groups:{flat:'I',round:'O'},controls:{weight:72},policy:{expect:{O:{counters:1}},separated:true},spacing:{minimum:22}}",
  )
  assert.equal(call('plan').controls.weight, 72)
  writeFileSync(join(temp, 'flat.mjs'), "export default ({G,rect,p})=>G('I',rect(0,0,p.weight,700))")
  assert.equal(call('check', ['--group', 'flat']).summary.glyphs, 1)
  assert.match(call('check', ['--group', 'absent'], 2).error, /Choose/)
  assert.match(call('check', ['--group', 'flat', '--pair', 'I', 'O'], 2).error, /full/)
  assert.match(call('check', ['--set', 'foo=30', '--group', 'flat'], 2).error, /Unknown/)
  assert.match(call('check', ['--set', 'weight=oops'], 2).error, /number/)
  const circle = join(temp, 'round.mjs')
  writeFileSync(circle, "export default ({G,C,O,p})=>G('O',C(O(0,350,296,360),O(0,350,296-p.weight,310)))")
  const result = call('build', ['--out', out, '--pair', 'I', 'O', '--set', 'weight=84'])
  assert.equal(result.verified.compiled.pairs, 4)
  assert.equal(result.controls.weight, 84)
  assert.equal(result.pair.left, 'I')
  const bytes = readFileSync(out)
  assert.equal(bytes.subarray(0, 4).toString(), 'OTTO')
  writeFileSync(circle, "export default ({G,O})=>G('O',O(0,350,296,360))")
  const failed = call('build', ['--out', out], 1)
  assert.equal(failed.ok, false)
  assert.equal(failed.groups[0].owner, 'round')
  assert.equal(failed.groups[0].rule, 'counter_count')
  assert.deepEqual(readFileSync(out), bytes)
})

test('Worker and saved modules agree on sketch geometry and repairs', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const temp = mkdtempSync(join(root, 'tests/fixtures/.sketch-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const license = readFileSync(join(root, 'LICENSE'), 'utf8')
  let id = 0
  for (const name of ['Book', 'Display']) {
    const controls = loadDesign(name).font.values
    for (const [recipe, lines] of Object.entries(recipes)) {
      const text = lines.join('\n')
      const worker = new Function(
        'CF',
        'self',
        'postMessage',
        workerEnd + '\nfunction draw(p){\n"use strict";\n' + text + '\n}',
      )
      let data
      const scope = {}
      worker(CF, scope, (message) => {
        data = message
      })
      scope.onmessage({ data: controls })
      assert.equal(typeof data, 'string', name + ' / ' + recipe + ' ' + data?.error)
      async function loadSketch(repaired) {
        const file = join(temp, 'Sketch' + ++id + '.mjs')
        const source = sketchFile(text, controls, repaired, { version: 'test', license })
        assert.ok(source.includes(license) && !source.includes(root))
        writeFileSync(file, source)
        const { default: font } = await import(pathToFileURL(file))
        assert.deepEqual(font.values, controls)
        return font.get('x')
      }
      const g = await loadSketch(false)
      assert.deepEqual(JSON.parse(data), [g.advance, g.layers.map((s) => s.contours.map((c) => c.edges))])
      const report = CF.inspect('sample', g, { ops })
      if (recipe === 'Broken outline') {
        assert.ok(report.findings.some((h) => h.rule === 'self_intersection'))
        assert.equal(repairGlyph('sample', g).glyph, g)
      } else if (recipe === 'Repair a kink') {
        assert.deepEqual(
          report.findings.map((h) => h.rule),
          ['tangent_break'],
        )
        const corrected = repairGlyph('sample', g, { expect: { counters: 1 } })
        assert.ok(corrected.record.accepted)
        const saved = await loadSketch(true)
        assert.deepEqual(
          saved.layers.map((s) => s.d),
          corrected.glyph.layers.map((s) => s.d),
        )
        assert.ok(corrected.record.bound < 4)
        assert.equal(CF.inspect('sample', corrected.glyph, { ops }).findings.length, 0)
      } else assert.deepEqual(report.findings, [], name + ' / ' + recipe)
    }
  }
})
