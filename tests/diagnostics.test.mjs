import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { rect, glyph, inspect } from 'runery-lang'
import { ops } from 'runery-lang/compose'

test('short-edge diagnostics identify the measured boundary and the source layer when available', () => {
  const base = rect(0, 0, 50, 120)
  const stub = rect(49, 35, 1.6, 15)
  const report = inspect('a', glyph(100, base, stub), { ops })
  const cut = report.findings.find((h) => h.rule === 'micro_segment')
  assert.equal(cut.layer, undefined)
  assert.equal(cut.evidence.boundary, 'outline')
  assert.match(cut.detail, /merged outline/)
  for (const [w, rule] of [
    [1, 'micro_segment'],
    [0.006, 'zero_segment'],
  ]) {
    const draft = inspect('a', glyph(100, base, rect(65, 10, w, 70)), { ops })
    const hit = draft.findings.find((h) => h.rule === rule)
    assert.equal(hit.evidence.boundary, 'layer')
    assert.equal(hit.layer, 1)
    assert.equal(hit.evidence.length, w)
    assert.match(hit.detail, /source layer 1/)
  }
})

function design(t, source) {
  const root = mkdtempSync(join(tmpdir(), 'runery-group-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const name = join(root, 'draft.mjs')
  writeFileSync(
    name,
    "import {family,range,glyph,rect} from '" + import.meta.resolve('runery-lang') + "'\n" + source,
  )
  return (...flags) => {
    const result = spawnSync(process.execPath, ['runery.mjs', 'check', name, ...flags], { encoding: 'utf8' })
    assert.equal(result.status, 1, result.stderr)
    return flags.includes('--json') ? JSON.parse(result.stdout) : result.stdout
  }
}

test('check --group retains the raw findings, names shared inputs and puts errors first', (t) => {
  const check = design(
    t,
    `
  const font=family('Small edges',{weight:range(50,40,60)})
  const post=font.part('post',p=>rect(0,0,p.weight,500))
  for (const k of 'HI')font.glyph(k,()=>glyph(120,post(),rect(49,35,1.6,15)))
  font.glyph('X',()=>glyph(400,rect(0,0,200,600)))
  export default {font,policy:{expect:{X:{bodies:2}}}}
 `,
  )
  const plain = check('--json')
  const detailed = check('--json', '--group')
  const text = check('--group')
  assert.equal(detailed.ok, false)
  assert.equal(detailed.findings[0].rule, 'body_count')
  assert.deepEqual(plain.findings, detailed.findings)
  assert.equal(plain.groups, undefined)
  const group = detailed.groups.find((g) => g.rule === 'micro_segment')
  assert.deepEqual(group.keys, ['H', 'I'])
  assert.deepEqual(group.parts, ['post'])
  assert.deepEqual(group.controls, ['weight'])
  assert.equal(group.hits.length, detailed.findings.filter((f) => f.rule === 'micro_segment').length)
  assert.equal(detailed.groups[0].level, 'error')
  assert.match(text, /Uses post\(\), weight/)
  assert.match(text, /H I/)
  assert.match(text, /BLOCKED/)
})

test('check catches a misplaced fixed cell before compiling', (t) => {
  const check = design(
    t,
    `
  const font=family('Grid',{})
  font.glyph('I',()=>glyph(570,rect(100,0,90,700)))
  export default {font,opentype:{metadata:{fixedPitch:600}}}
 `,
  )
  const result = check('--json')
  const cell = result.findings.find((f) => f.rule === 'fixedPitch')
  assert.equal(cell.key, 'I')
  assert.equal(cell.evidence.actual, 570)
  assert.match(cell.detail, /Expected advance 600/)
})
